# Project Summary

## What it is

A full-stack virtual try-on demo: a shopper picks a garment, supplies a photo of themselves, and gets back an AI-generated image of them wearing it.

The AI model doing the work is **FASHN VTON 1.5 / 1.6**, a diffusion-based virtual try-on model — no Claude or general-purpose LLM is involved anywhere in the product path. Image generation sits behind a `TryOnProvider` interface with three interchangeable backends selected by the `TRYON_PROVIDER` env var: `gradio` (the public `fashn-ai/fashn-vton-1.5` Hugging Face Space via `@gradio/client`, free, ~22–43s, the development default), `fal` (`fal-ai/fashn/tryon/v1.6` on fal.ai, ~$0.075/image, the production path), and `mock` (a local `sharp` composite with a watermark for offline UI work).

The frontend is **Next.js 16** (App Router, Turbopack) with React 19, Tailwind v4, TanStack Query v5 for server state, Zustand for UI state, and shadcn/ui primitives. The backend is **Express 5** on TypeScript with **Prisma 7** over **PostgreSQL** (Docker Compose locally), Zod 4 for validation, Multer for uploads, and Winston for logging. The two talk over a `/api/v1` contract proxied through a Next.js rewrite so requests stay same-origin.

There are two user-facing flows: a product modal on `/` where the result replaces the product image in place, and a dedicated split-layout try-on page at `/try-on`. Both `POST /api/v1/try-on` as multipart, get a `202` immediately, and poll `GET /api/v1/try-on/:id` every 1.5s. Processing is in-process fire-and-forget — no Redis, no queue; the `TryOnJob` database row is the entire job state.

The catalog is real photography — 8 garments and 7 person presets curated from the try-on model's own Apache-2.0 example set, so output quality reflects what the model was tuned for. Uploads and results are swept 24h after creation by an hourly in-process sweeper, and a job's source photo is deleted as soon as its result exists. Visually the app runs a dark-only "fitting room" design language: violet-leaning ink, brass accent, Instrument Serif headings paired with wide-tracked mono labels, results presented in a mirror pane with a drag-to-compare before/after slider.

## AI model / providers

| `TRYON_PROVIDER` | Model | Transport | Cost | Latency | Use for |
|---|---|---|---|---|---|
| `gradio` | `fashn-ai/fashn-vton-1.5` (HF Space) | `@gradio/client` | free | ~22–43s measured | development default |
| `fal` | `fal-ai/fashn/tryon/v1.6` | `@fal-ai/client` | ~$0.075 / image | untested | production |
| `mock` | none — local `sharp` composite + MOCK watermark | n/a | free | ~1s | offline UI iteration |

Provider code: `backend/src/modules/try-on/providers/`. The interface is `TryOnProvider` in `provider.types.ts`; `index.ts` picks the implementation from config at call time.

Inference parameters used on the `gradio` path: `num_timesteps: 50`, `guidance_scale: 2`, `seed: 42`, `segmentation_free: true`, plus a `category` (`tops` / `bottoms` / `one_pieces`) and a `garment_photo_type` (`flat-lay` / `model`) hint derived from the product record.

Caveats:

- **`gradio` is someone else's Space.** It can be paused or changed without notice — fine for development, not for production. `HF_TOKEN` is optional but recommended: it lifts the anonymous ZeroGPU quota and gets queue priority.
- **`fal`'s input field names have never been exercised against a live response.** Verify at <https://fal.ai/models/fal-ai/fashn/tryon/v1.6/api> before first use.

## Stack

**Frontend** — Next.js 16.3.0 (App Router, Turbopack), React 19.2, TypeScript, Tailwind v4 (CSS-first, no `tailwind.config.js`), TanStack Query v5, Zustand 5, Zod 4, Radix Dialog + shadcn/ui conventions, next-themes, lucide-react.

**Backend** — Express 5, TypeScript (CommonJS), Prisma 7 with the `@prisma/adapter-pg` driver adapter, PostgreSQL 16, Zod 4, Multer 2, sharp, Winston, helmet, cors, morgan, express-rate-limit.

**Providers** — `@gradio/client`, `@fal-ai/client`.

**Infra** — PostgreSQL via Docker Compose. No Redis, no queue, no test runner (deliberate for the MVP).

## Architecture

```
browser ──/api/*──> Next.js rewrite ──> Express :5000 ──> Postgres :5432
                                              │
                                              └──> TryOnProvider ──> FASHN VTON
        <──/uploads/*── Next.js rewrite <── Express static uploads/
```

Request lifecycle:

1. `POST /api/v1/try-on` (multipart) — validated by Zod, files written to disk by Multer, a `TryOnJob` row is created, `202` returns immediately.
2. Generation runs **in-process, fire-and-forget**. `TRYON_TIMEOUT_MS` (75s) bounds it.
3. The client polls `GET /api/v1/try-on/:id` every 1.5s until `completed` or `failed`, giving up at `GIVE_UP_MS` (90s, `useTryOnJob.ts`).

**The two timeouts must stay ordered** — server 75s below client 90s. Invert them and a slow job shows "taking longer than expected" while the generation is still about to succeed; the user hits Retry and pays for a second one. Change one, change the other.

On startup, any job left `pending`/`processing` is marked `failed` — in-process work dies with the process.

## API surface

All routes are mounted under `/api/v1` by `backend/src/routes/index.ts`.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/v1/health` | liveness |
| `GET` | `/api/v1/products` | garment catalog |
| `GET` | `/api/v1/products/:slug` | one product |
| `GET` | `/api/v1/preset-models` | stock person photos |
| `POST` | `/api/v1/try-on` | create a job (multipart) → `202` |
| `GET` | `/api/v1/try-on/:id` | poll job status |
| `GET` | `/uploads/*` | static images (products, presets, results) |

`POST /api/v1/try-on` fields: `personSource` (`upload` \| `preset`), `presetModelId`, `garmentSource` (`upload` \| `catalog`), `productId`, `garmentCategory` (`tops` \| `bottoms` \| `one_pieces`), `garmentPhotoType` (`flat_lay` \| `model`, default `flat_lay`), plus the image files themselves. `presetModelId` is required when the person is a preset; `productId` when the garment is from the catalog; `garmentCategory` when the garment is an upload.

Every success response is `{ success, message, meta, data }` — the frontend's `apiFetch` unwraps `.data`.

## Data and retention

- Catalog and preset images live in `backend/uploads/{products,presets}/` and **are tracked in git** (~13MB). The Express process must read them off disk to send to the provider, so they cannot live in `frontend/public/`.
- User uploads (`uploads/files/`) and results (`uploads/results/`) are gitignored.
- A job's source photo is deleted the moment its result exists; everything else is swept `TRYON_JOB_TTL_HOURS` (24h) after creation by an hourly in-process sweeper.
- The seed **replaces** rather than upserts, so re-seeding after changing the product list cannot leave rows pointing at deleted files. `TryOnJob` foreign keys are `ON DELETE SET NULL`, so past jobs survive a reseed.

## Known limitations

- **Rate limit is global, not per-visitor.** Every request reaches Express through the Next.js proxy sharing one source address, so `TRYON_RATE_LIMIT_PER_HOUR` (default 10) is a ceiling for *everyone combined*. Raise it before demoing to more than a couple of people.
- **No queue.** Generation is in-process; a restart kills in-flight jobs (they are marked `failed` on the next boot).
- **No test runner** in either project — verification has been manual.
- **`fal` provider unverified** against a live response (see above).
- **Two catalog garments carry FASHN branding** and one is a licensed cartoon print — fine for a demo, worth swapping before anything public-facing.

See [SETUP.md](./SETUP.md) to run it locally.
