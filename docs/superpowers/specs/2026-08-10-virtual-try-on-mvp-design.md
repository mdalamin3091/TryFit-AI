# Virtual Try-On MVP — Design

**Date:** 2026-08-10
**Status:** Approved
**Scope:** Two features on the existing `frontend/` + `backend/` scaffold.

## 1. Goal

Prove that a shopper can see a garment on their own body, in two entry points:

- **Feature 1 — Product modal.** Click a product in the storefront grid. A modal opens with the product image and details, plus a person-photo input. Generate, and the product image is replaced in place by the try-on result.
- **Feature 2 — Try-on page (`/try-on`).** A standalone page where the user supplies *both* inputs: a person photo (preset or upload) and a garment (catalog pick or upload). Generate, and the result renders in a large canvas.

Both features call the same backend endpoint. They differ only in which inputs the UI collects.

## 2. Decisions and rationale

| # | Decision | Why |
|---|---|---|
| 1 | Single demo storefront, not multi-tenant | MVP proves the engine. No merchant accounts, API keys, embed widget, or usage metering. Multi-tenancy is a later project. |
| 2 | Provider abstraction: `mock` / `gradio` / `fal` | No production try-on API is free for a week of development. `mock` gives unlimited free local iteration; `fal` is flipped on for production without a rewrite. |
| 3 | Ephemeral storage, 24h auto-delete | Uploads are photos of real people's bodies. Smallest privacy surface, no cloud account, matches the existing `uploads/` dir. |
| 4 | Prisma-seeded catalog, 8-12 garments | Real DB + real API from day one. Swapping in a merchant's catalog later is a data change, not a code change. |
| 4b | Catalog and preset images live in `backend/uploads/`, not `frontend/public/` | The provider reads garment and person images off disk from the **Express** process. Files under `frontend/public/` are unreachable to it, and having the backend HTTP-fetch them from Next would be circular. Serving them through the existing `/uploads/*` rewrite makes one path work as both a filesystem path and a browser URL. |
| 5 | Job + polling, not synchronous | Providers take 3-8s and fal queues can spike past 30s. Polling handles any latency, survives refresh, and matches the already-scaffolded `POST /` + `GET /:id`. |
| 6 | Cheap validation only, no AI pre-check | Type/size/dimension checks are free. An AI gatekeeper means a second provider and a second bill for marginal benefit. |
| 7 | No automated tests in this MVP | Explicit user decision. Verification is manual. Do not add a test runner during implementation. |

### Provider selection (research, 2026-08-10)

The linked Hugging Face Space (`fashn-ai/fashn-vton-1.5`) is a demo UI, not a commercial API. The same model is reachable three ways:

- **fal.ai** — fronts `fashn/tryon` v1.5 and v1.6 plus Kolors behind one key and one Node client. ~$0.075/image. **Chosen for production** because swapping models is a string change, not a new integration.
- **FASHN direct** — same model, $0.075/image on-demand, under $0.04 on volume commitment, 10 free credits. Rejected only because it locks the integration to one vendor.
- **Gemini 2.5 Flash Image ("nano banana")** — rated highest on overall image quality and cheaper, but it reconstructs the scene and can alter garment logos and prints. Unacceptable when the image shown must match the product sold.
- **Self-hosting on a GPU** — wrong trade for an MVP (idle GPU cost, cold starts, scaling, licence review).

## 3. Architecture

```
Browser                Next.js :3000            Express :5000              Provider
   │                        │                        │                        │
   ├─ POST /api/v1/try-on ─▶│─ rewrite ─────────────▶│                        │
   │  (multipart)           │                        ├─ multer → uploads/     │
   │                        │                        ├─ validate type/size/dims
   │                        │                        ├─ INSERT TryOnJob:pending
   │◀── 202 { id, pending } ┤◀───────────────────────┤                        │
   │                        │                        └─ fire-and-forget ─────▶│
   │                        │                             (3-8s)              │
   ├─ GET /try-on/:id ─────▶│───────────────────────▶│  processing            │
   │◀── { processing } ─────┤                        │◀── result buffer ──────┤
   │      poll every 1.5s   │                        ├─ write uploads/results/
   ├─ GET /try-on/:id ─────▶│───────────────────────▶│─ status: completed     │
   │◀── { completed, resultUrl } ───────────────────┤                        │
```

Processing runs in-process in the Express server (a fire-and-forget async function), not in a queue worker. BullMQ and Redis stay out of the MVP; the job row *is* the state.

Because processing is in-process, a server restart abandons any in-flight job. On startup, `server.ts` marks every job still in `pending` or `processing` as `failed` with `errorMessage: 'Interrupted by server restart'`, so no job can poll forever.

`next.config.ts` gains a second rewrite, `/uploads/*` → `:5000/uploads/*`, so `resultUrl` is a same-origin relative path. No CORS on images, no absolute-URL config in the frontend.

## 4. Data model

Three new Prisma models. Existing scaffold conventions apply (client generated to `src/generated`, imported as `../generated/client`).

```prisma
model Product {
  id              String   @id @default(uuid())
  name            String
  slug            String   @unique
  description     String
  price           Decimal  @db.Decimal(10, 2)
  category        String
  imageUrl        String
  garmentCategory GarmentCategory
  active          Boolean  @default(true)
  createdAt       DateTime @default(now())
  tryOnJobs       TryOnJob[]
}

model PresetModel {
  id        String   @id @default(uuid())
  label     String
  imageUrl  String
  sortOrder Int      @default(0)
  tryOnJobs TryOnJob[]
}

model TryOnJob {
  id               String        @id @default(uuid())
  status           TryOnStatus   @default(pending)
  personSource     PersonSource
  personImagePath  String?
  presetModelId    String?
  garmentSource    GarmentSource
  productId        String?
  garmentImagePath String?
  resultPath       String?
  provider         String
  errorMessage     String?
  createdAt        DateTime      @default(now())
  completedAt      DateTime?
  expiresAt        DateTime

  presetModel PresetModel? @relation(fields: [presetModelId], references: [id])
  product     Product?     @relation(fields: [productId], references: [id])
}

enum GarmentCategory { tops bottoms one_pieces }
enum TryOnStatus     { pending processing completed failed }
enum PersonSource    { upload preset }
enum GarmentSource   { upload catalog }
```

`garmentCategory` is required by the FASHN API, not decoration — it must be seeded correctly per product. Verified against the live Space API on 2026-08-10: `/try_on` takes `category: 'tops' | 'bottoms' | 'one-pieces'` and `garment_photo_type: 'model' | 'flat-lay'`. The Prisma enum value `one_pieces` maps to the API's `one-pieces` string; the provider does that translation, and nothing else in the app uses the hyphenated form.

`imageUrl` on both `Product` and `PresetModel` is a path under the backend's own uploads dir — `/uploads/products/wool-coat.jpg`, `/uploads/presets/model-01.jpg`. Seed images are committed to `backend/uploads/products/` and `backend/uploads/presets/` (both tracked in git, unlike `uploads/files/` and `uploads/results/`, which are ignored and swept). That single string resolves to a real file for the Express process and, via the `/uploads/*` rewrite, to a same-origin URL for the browser.

`expiresAt = createdAt + 24h`. An in-process sweeper runs hourly (`setInterval`, started in `server.ts`), deleting expired job rows and their files from disk. No cron dependency.

## 5. API surface

All routes under `/api/v1`, all responses in the existing `{ success, message, meta, data }` envelope.

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/products` | catalog grid |
| `GET` | `/products/:slug` | modal detail |
| `GET` | `/preset-models` | preset person gallery |
| `POST` | `/try-on` | create job → `202 { id, status }` |
| `GET` | `/try-on/:id` | poll status |

Three backend modules, each following the existing 5-file convention (`.routes`, `.controller`, `.service`, `.types`, `.validation`): `product/`, `preset-model/`, `try-on/`. The scaffold's placeholder `try-on` module is replaced, not extended.

`POST /try-on` accepts `multipart/form-data`:

- `personSource`: `upload` | `preset` — with either a `personImage` file or a `presetModelId`
- `garmentSource`: `upload` | `catalog` — with either a `garmentImage` file or a `productId`
- `garmentCategory`: `tops` | `bottoms` | `one_pieces` — **required when `garmentSource=upload`**, rejected when `garmentSource=catalog` (the product row is the source of truth there)
- `garmentPhotoType`: `flat_lay` | `model` — optional, defaults to `flat_lay`

Feature 1 always sends `garmentSource=catalog` with the clicked product's id, so it never sends a category.

Feature 2's upload path must collect the category, because nothing else can supply it: a user-uploaded garment has no product row behind it. The UI does this with a three-option segmented control (`Tops | Bottoms | Full body`) shown directly under the garment dropzone, and `Generate` stays disabled until one is picked. This is deliberately not auto-detected — the provider requires the value, and guessing it wrong produces a wrong result at full cost.

An IP rate limit of 10 requests/hour applies to `POST /try-on` only. The endpoint is unauthenticated and, on `fal`, every request costs real money. The counter is in-memory (resets on restart) — acceptable for a single-instance MVP, and the reason this is a cost guard rather than a security control.

`GET /try-on/:id` is also unauthenticated: anyone holding a job id can see that result. Job ids are v4 UUIDs, so they are unguessable, and results self-delete after 24 hours. Acceptable at MVP; it stops being acceptable the moment results become permanent or shareable.

## 6. Provider layer

```ts
interface TryOnProvider {
  generate(input: {
    personPath: string;       // absolute path on the backend filesystem
    garmentPath: string;      // absolute path on the backend filesystem
    category: GarmentCategory;
    photoType: GarmentPhotoType;
  }): Promise<Buffer>;
}
```

| `TRYON_PROVIDER` | Implementation | Cost | Use |
|---|---|---|---|
| `mock` | `sharp` composites person + garment thumbnail + "MOCK" watermark | free | default in development |
| `gradio` | `@gradio/client` → `fashn-ai/fashn-vton-1.5`, endpoint `/try_on` | free, quota-limited | eyeballing real output |
| `fal` | `@fal-ai/client` → `fal-ai/fashn/tryon/v1.6` | ~$0.075/image | production |

The `gradio` path was verified live on 2026-08-10: the Space is public, not gated, `stage: RUNNING` on `zero-a10g` hardware, and exposes a named `/try_on` endpoint taking `person_image`, `garment_image`, `category`, `garment_photo_type`, `num_timesteps`, `guidance_scale`, `seed`, and `segmentation_free`. Caveats that make it dev-only: it runs on ZeroGPU, so an unauthenticated caller shares a small pooled quota and can be refused under load, and the Space can be paused or changed by its owner at any time. Setting `HF_TOKEN` improves the quota. Nothing in the product may depend on it staying up.

A factory in `src/modules/try-on/providers/index.ts` reads `config.TRYON_PROVIDER` and returns one implementation. The service imports only the factory — never a concrete provider.

`mock` returns in roughly 50ms, works offline, and is deterministic. All UI, upload, polling, and error-state work is built against it at zero cost.

## 7. Frontend structure

Follows the existing feature-slice convention. Cross-feature imports go through `index.ts` only.

```
app/
  page.tsx              storefront grid (thin — renders catalog feature)
  try-on/page.tsx       Feature 2 (thin — renders try-on feature)

features/try-on/        the shared engine UI
  components/  SourceTabs, PresetGallery, UploadDropzone, CategorySelect,
               ResultCanvas, TryOnPanel, TryOnPageView
  hooks/       useTryOnJob (create + poll), usePresetModels
  api.ts  types.ts  validation.ts  store.ts  index.ts

features/catalog/       Feature 1
  components/  ProductGrid, ProductCard, ProductModal
  hooks/       useProducts, useProduct
  api.ts  types.ts  store.ts  index.ts
```

`ProductModal` composes try-on components imported from `features/try-on`. The modal is client state (zustand), not a route — product detail pages are out of scope.

Polling lives in `useTryOnJob`: a TanStack Query `useQuery` on `queryKeys.tryOn.detail(id)` with `refetchInterval` of 1500ms, stopping when status is `completed` or `failed`.

### Layout

Derived from the supplied Kling AI reference — structure only, not content.

**Feature 1 — modal.** Two panes. Left: product image, replaced in place by the result after generation, with an `Original | On you` toggle that appears only once a result exists. Right: name, price, description, then a `Preset | Upload` tab pair for the person photo, a guideline line ("full body, front-facing, plain background"), and a primary `Try it on` button.

**Feature 2 — page.** Split screen. Left rail (scrollable): step 1 person photo with `Preset | Upload` tabs over a preset thumbnail grid or a dropzone; step 2 garment with `Catalog | Upload` tabs over a product grid or a dropzone — the upload tab additionally shows the `Tops | Bottoms | Full body` segmented control from §5; a sticky `Generate` button pinned to the rail bottom, disabled until both inputs (and, on the upload path, a category) are set. Right canvas (large): empty state with icon and prompt → processing skeleton with elapsed timer → result with `Download` and `Try another`.

Dark UI, zinc base, single accent color. Tokens go in `app/globals.css` under `@theme inline` (Tailwind v4 is CSS-first — there is no JS config). The existing `body { font-family: Arial… }` override in `globals.css` is removed so the Geist font variables take effect.

## 8. Failure handling

| Case | Response | UI |
|---|---|---|
| File > 8MB | `413` | inline "Keep it under 8MB" |
| Not jpeg/png/webp | `415` | inline "Use a JPG, PNG, or WebP" |
| Short edge < 512px | `422` | inline "Image is too small" |
| > 10 requests/hour per IP | `429` | "Try again in N minutes" |
| Provider error or timeout | job `failed` + `errorMessage` | message + Retry |
| Polling exceeds 90s | client stops polling | message + Retry |

Uploaded files are deleted immediately on validation failure and on job failure — a failed job must not leave someone's body photo on disk for 24 hours.

Validation is intentionally shallow: anything that passes the type/size/dimension checks goes to the provider. Garbage in produces garbage out, and the user retries. On-screen guidelines reduce the rate; they do not gate submission.

## 9. Environment

Backend (`backend/.env`):

```
TRYON_PROVIDER=mock          # mock | gradio | fal
FAL_KEY=                     # required only when TRYON_PROVIDER=fal
HF_TOKEN=                    # optional, better rate limits when =gradio
TRYON_JOB_TTL_HOURS=24
TRYON_RATE_LIMIT_PER_HOUR=10
```

Frontend needs no new variables — both rewrites are configured in `next.config.ts`.

New backend dependencies: `sharp`, `@fal-ai/client`, `@gradio/client`, an Express rate limiter. `multer` is already installed.

## 10. Out of scope

Merchant accounts, API keys, usage metering, embeddable widget, user accounts, try-on history, saved results, sharing, product detail pages, payments, cloud storage, background job queue (BullMQ/Redis), AI input validation, automated tests.

## 11. Deferred decision

The design document lives at the repository root, which is not a git repository (only `frontend/` is). Committing this spec requires either `git init` at the root or relocating docs into an existing repo. Raised, not resolved.
