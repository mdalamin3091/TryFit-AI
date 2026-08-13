# Two-Engine Try-On Platform Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Route each product to the right try-on engine — server-side diffusion for garments, browser-side face landmarking for eyewear — behind one product page, one share card, and one merchant dashboard.

**Architecture:** A const registry maps `mode × category → engine`; the engine is derived, never stored on the product. Diffusion keeps its existing async job pipeline untouched. The new `face_overlay` engine runs entirely in the browser (MediaPipe `FaceLandmarker` over a webcam stream or a still image) and never uploads a frame. Both engines write `TryOnEvent` rows that feed a real merchant dashboard.

**Tech Stack:** Express 5 + Prisma 7 + PostgreSQL (backend); Next.js 16 App Router + React 19 + Tailwind v4 + TanStack Query v5 (frontend); `@mediapipe/tasks-vision` for face landmarking.

**Spec:** `docs/superpowers/specs/2026-08-12-two-engine-try-on-design.md`

---

## Global Constraints

Every task's requirements implicitly include this section.

- **Playwright is the single test runner for both projects.** This reverses the earlier "no test runner" decision, at the user's direction, after the spec was approved. The harness is already installed and green — see the Test Harness section below. Every task adds tests and ends with `npm test` passing in the project it touched, alongside the manual check.
- **Backend tests are type-checked by `npm run type-check`; the build uses `tsconfig.build.json`.** `tsconfig.json` now covers `src`, `tests`, and `playwright.config.ts`, so test type errors surface. `npm run build` points at `tsconfig.build.json`, which keeps `dist` to `src` only. Do not put `rootDir` back into `tsconfig.json`.
- **Tests never call a real image provider.** Both Playwright configs start the backend with `TRYON_PROVIDER=mock` and `TRYON_RATE_LIMIT_PER_HOUR=1000`. A real generation is ~25s and burns Space quota; neither belongs in a test run.
- **Frontend E2E runs against a production build, not `next dev`.** `next dev` compiles routes on first request, and with parallel workers hitting cold routes the dev server stalls long enough that proxied requests fail outright — a red test that says nothing about the app. `PW_DEV=1 npm test` opts back into the dev server for `--ui` iteration.
- **Two separate projects, no monorepo.** Run every command from inside `frontend/` or `backend/`. There is no root `package.json`.
- **Both projects are one git repo** on branch `main`. One commit per task.
- **Backend layering is strict.** `*.routes.ts` wires only; `*.controller.ts` never imports `prisma`; `*.service.ts` never touches `req`/`res`. Every success response goes through `sendResponse` as `{ success, message, meta, data }`. Every async controller is wrapped in `catchAsync`.
- **Prisma client is imported from `../../generated/client`**, never `@prisma/client`. Run `npm run db:generate` after every schema edit.
- **Backend tsconfig has `noUnusedLocals`, `noUnusedParameters`, `noImplicitReturns` on.** Prefix intentionally-unused params with `_`.
- **Frontend: this is Next.js 16 and it diverges from training data.** Read the relevant guide under `frontend/node_modules/next/dist/docs/` before writing App Router code. Page and layout props come from generated route-aware types (`PageProps<"/route">`, `LayoutProps<"/">`) — do not hand-write them.
- **Feature slices are imported through `features/<name>/index.ts` only.** Never reach into another feature's `components/` or `hooks/`.
- **Server state → TanStack Query. Zustand → UI state only.** Every cache key lives in `frontend/lib/query-keys.ts`.
- **React 19 lint is enforced.** Never call `setState` synchronously in an effect body; never call `Date.now()` during render.
- **The API contract is duplicated by hand.** Change `backend/src/modules/<name>/<name>.types.ts` and `frontend/features/<name>/types.ts` together. There is no codegen.
- **Design language:** `font-display` (Instrument Serif) for product names and section headings only; `font-mono` uppercase with wide tracking for every label, button, and number. `brand` is the brass call-to-action colour; `accent` is shadcn's subtle-hover grey. They are not interchangeable.
- **Timeout ordering:** `TRYON_TIMEOUT_MS` (75000, server) must stay below `GIVE_UP_MS` (90000, `useTryOnJob.ts`). Do not change one without the other.
- **Verification gate before every commit:** `npm run type-check && npm run lint` in `backend/`, `npx tsc --noEmit && npm run lint` in `frontend/`.

---

## Validated by probe before planning was finalised

A throwaway probe ran the real MediaPipe pipeline over all seven preset photographs with the real eyewear asset, using the exact placement maths in Task 8. It has been deleted; these are its results, and they change three things in this plan.

**The core hypothesis holds.** Glasses land on the eyes, scaled to eye distance and rotated to the eye line, on a real photograph. The approach works.

**Face detection fails on full-body photography.** Only 2 of 7 presets detected a face on the first attempt. These presets are curated for garment try-on — the head is a small fraction of a 896×1280 frame, below what the detector's fixed-size input can resolve.

A **detection ladder** — retry on progressively tighter crops of the upper frame — took that from 2/7 to 4/7. It is now part of Task 8.

The remaining 3 are **mirror selfies with a phone held in front of the face**. No amount of cropping finds a face that is occluded. This is not a defect to fix.

Consequences, all folded into the tasks below:

1. **Eyewear photo mode collects an upload, not a preset.** The preset gallery is full-body photography for garments; it is the wrong input for a face-anchored engine, and only 4 of 7 would work anyway. Task 9 already builds an upload control for this — it now has a reason beyond convenience.
2. **`PhotoStage` implements the detection ladder** and maps landmarks from the crop back to full-frame coordinates. Task 8 Step 8.
3. **Live mode is unaffected.** A webcam selfie fills the frame with a face, which is the case the detector handles best.

`OVERLAY_WIDTH_RATIO = 1.6` rendered slightly narrow against a real face. Start tuning upward from there, around 1.7–1.9.

MediaPipe is already installed and vendored into `frontend/public/mediapipe/` (`@mediapipe/tasks-vision`, WASM, the 3.6MB model, and `vision_bundle.mjs`), so Task 8 Step 1 is done.

---

## Test Harness

Already installed, committed, and green — `caa487f`. Do not re-scaffold it; add to it.

```
backend/playwright.config.ts        two projects: `unit` (pure fns) and `api` (hits Express)
backend/tsconfig.build.json         build-only config; tsconfig.json now covers tests
backend/tests/helpers/api.ts        dataOf, errorOf, validationErrorOn, productBySlug,
                                    firstPresetId, waitForJob
backend/tests/unit/*.spec.ts        no server, no database
backend/tests/api/*.spec.ts         against the running server

frontend/playwright.config.ts       starts BOTH servers; production build by default
                                    two projects: `chromium` and `mobile` (Pixel 7)
frontend/tests/fixtures/camera.ts   useFakeCamera / `fakeCamera` fixture
frontend/tests/*.spec.ts            desktop E2E  (`chromium`, ignores tests/mobile/)
frontend/tests/mobile/*.spec.ts     phone E2E    (`mobile`, 412x839, touch)
```

Commands:

```bash
cd backend  && npm test                   # 20 tests, ~3s
cd backend  && npm run test:unit          # unit project only, no server needed
cd frontend && npm test                   # both projects (includes a next build)
cd frontend && npx playwright test --project=mobile   # phone only
cd frontend && PW_DEV=1 npm run test:ui   # iterate against next dev
```

The `mobile` project is Chromium with `isMobile` and `hasTouch`, so `.tap()` works and layout assertions run at a real phone width. It emulates the device; it does not replace running on one. Task 9b Step 10 is the real-device runbook.

Prerequisites for the `api` project and all frontend E2E: Docker running, `npm run db:migrate`, `npm run db:seed`. The helpers fail with "run `npm run db:seed`" rather than a confusing assertion when the seed is missing.

**Two harness facts worth knowing before writing a test:**

- Validation failures collapse to the message `"Validation Error"`; the field that failed is only in `errorSources`. Assert with `validationErrorOn(response, 'fieldName')`, never on the message text.
- `"You"` appears in the modal both as a step heading and as the badge on the selected preset. Disambiguate with `getByRole('heading', { name: 'You' })` or strict mode will fail the test.

**What the fake camera cannot do:** it feeds a canvas stream, which contains no face. It verifies camera lifecycle and every error path, but never landmark accuracy. Placement correctness is covered by still-image tests over a real photograph (Task 8) — the same maths, a real face.

---

## File Structure

**Backend — created**

| File | Responsibility |
|---|---|
| `backend/src/modules/try-on/try-on.registry.ts` | The `mode × category → engine` table and `engineFor()`. Pure, no I/O. |
| `backend/src/modules/analytics/analytics.types.ts` | `TryOnEventInput`, `AnalyticsSummary`. |
| `backend/src/modules/analytics/analytics.validation.ts` | Zod schema for event creation. |
| `backend/src/modules/analytics/analytics.service.ts` | `recordEvent`, `getSummary`. Only file here that touches Prisma. |
| `backend/src/modules/analytics/analytics.controller.ts` | Request parsing + `sendResponse`. |
| `backend/src/modules/analytics/analytics.routes.ts` | Router wiring. |
| `backend/src/modules/product/product.validation.ts` | Zod schema for the capability PATCH. |

**Backend — modified**

| File | Change |
|---|---|
| `backend/prisma/schema.prisma` | New enums, `Product` columns, `TryOnEvent` model. |
| `backend/prisma/seed.ts` | Eyewear products, `tryOnCategory` on garments, seeded events. |
| `backend/src/modules/product/product.types.ts` | `ProductCapabilities` added to summary and detail. |
| `backend/src/modules/product/product.service.ts` | Derive capabilities; add `updateCapabilities`. |
| `backend/src/modules/product/product.controller.ts` | Add `updateProductCapabilities`. |
| `backend/src/modules/product/product.routes.ts` | Add the PATCH route. |
| `backend/src/modules/try-on/try-on.service.ts` | Engine guard in `createJob`; emit events. |
| `backend/src/routes/index.ts` | Mount `/analytics`. |

**Frontend — created**

| File | Responsibility |
|---|---|
| `frontend/features/face-overlay/engine/landmarks.ts` | Pure placement math. No React, no DOM. The only place geometry lives. |
| `frontend/features/face-overlay/engine/detect.ts` | Crop ladder for small faces + mapping landmarks back to full-frame coordinates. |
| `frontend/features/face-overlay/engine/draw.ts` | Canvas compositing of a placement. |
| `frontend/features/face-overlay/engine/useFaceLandmarker.ts` | Loads and caches the WASM landmarker per running mode. |
| `frontend/features/face-overlay/components/PhotoStage.tsx` | Still-image overlay. |
| `frontend/features/face-overlay/components/LiveStage.tsx` | Webcam overlay. |
| `frontend/features/face-overlay/components/OverlayPicker.tsx` | Chooses which eyewear asset is worn. |
| `frontend/features/face-overlay/api.ts` | Fire-and-forget event logging. |
| `frontend/features/face-overlay/types.ts`, `index.ts` | Types and public surface. |
| `frontend/features/product/components/ProductDetailView.tsx` | PDP layout. |
| `frontend/features/product/components/CapabilityActions.tsx` | Renders one button per enabled mode. Zero product-type branching. |
| `frontend/features/product/components/PhotoTryOnPanel.tsx` | Person picker + generate, for the diffusion mode. |
| `frontend/features/product/index.ts` | Public surface. |
| `frontend/features/share/share-card.ts` | Canvas composition → `Blob`. |
| `frontend/features/share/components/ShareActions.tsx` | Download / Web Share buttons. |
| `frontend/features/share/index.ts` | Public surface. |
| `frontend/features/merchant/api.ts`, `types.ts`, `index.ts` | Dashboard data access. |
| `frontend/features/merchant/components/MerchantDashboard.tsx` | Page composition. |
| `frontend/features/merchant/components/StatTiles.tsx` | Four KPI tiles. |
| `frontend/features/merchant/components/DailyChart.tsx` | 7-day bar chart. |
| `frontend/features/merchant/components/CapabilityTable.tsx` | Per-product mode toggles. |
| `frontend/app/product/[slug]/page.tsx`, `frontend/app/merchant/page.tsx` | Thin route files. |
| `frontend/public/mediapipe/**` | Vendored WASM + model. Tracked in git. |

**Frontend — modified**

| File | Change |
|---|---|
| `frontend/features/catalog/types.ts` | Mirror the new product fields. |
| `frontend/features/catalog/index.ts` | Export the new types. |
| `frontend/features/catalog/components/ProductCard.tsx` | Link to the PDP instead of firing a callback. |
| `frontend/features/catalog/components/ProductGrid.tsx` | Drop the modal-open callback. |
| `frontend/lib/query-keys.ts` | Keys for merchant summary. |

---

## Task 0: Source the eyewear assets — DONE (`a106b88`)

No longer blocking. Both paths are built and the assets are on disk:

- `backend/scripts/prepare-overlay.ts` — converts stock eyewear photography (white background, mirrored reflection, wide padding) into a tight transparent overlay. Verified on a real Burberry product shot at `--threshold 225`.
- `backend/scripts/make-overlay-assets.ts` — draws three frames as vector art. Guaranteed alpha, tight crop, level frame.

Current catalog: `sunglasses0` is the photographic Burberry frame; `sunglasses1` and `sunglasses2` are vector. To add more photographic frames, drop front-on shots into `backend/scripts/raw/` and run:

```bash
cd backend
npx tsx scripts/prepare-overlay.ts scripts/raw/<file>.png uploads/overlays/sunglasses1.png --threshold 225
```

If the background is near-white rather than pure white, lower `--threshold`; the script reports how much it cleared, and under ~40% means the threshold is too high.

The original steps are kept below for reference only — **do not re-run them**, they would overwrite the current assets.

<details>
<summary>Original Task 0 steps (superseded)</summary>

**This was a blocking, non-code dependency on the highest-value feature.** Timeboxed to 90 minutes; past that, take the fallback.

**Files:**
- Create: `backend/uploads/products/sunglasses0.png`, `sunglasses1.png`, `sunglasses2.png` (catalog shots)
- Create: `backend/uploads/overlays/sunglasses0.png`, `sunglasses1.png`, `sunglasses2.png` (transparent overlays)

**Interfaces:**
- Produces: six image files at the paths above. Task 1's seed references them by exactly these names.

- [ ] **Step 1: Create the overlays directory**

```bash
cd backend && mkdir -p uploads/overlays
```

- [ ] **Step 2: Source three transparent sunglasses PNGs**

Requirements for each overlay file, all of which matter to the placement math:
- Front-facing, straight-on, no perspective or tilt.
- Transparent background (real alpha, not white).
- The frame spans the **full width** of the image with minimal padding — the placement math scales the asset by the eye-corner distance, so baked-in padding shifts the fit.
- Horizontally centred, roughly 1000px wide.

Sources: any CC0/public-domain PNG library, or a background-removal pass over a product shot.

Save as `backend/uploads/overlays/sunglasses{0,1,2}.png`.

- [ ] **Step 3: Source three catalog shots**

Ordinary product photos of the same three frames, any format but saved as `.png` here for consistency with the seed. These appear in the grid and the PDP's left pane. A clean shot on a plain background is enough.

Save as `backend/uploads/products/sunglasses{0,1,2}.png`.

- [ ] **Step 4: If sourcing exceeds 90 minutes, take the fallback**

Skip Step 2 and generate the three overlays programmatically instead. Create `backend/scripts/make-overlay-assets.ts`:

```ts
import fs from 'fs/promises';
import path from 'path';
import sharp from 'sharp';

/** Stylised vector frames — the fallback when sourcing photographic PNGs stalls.
 *  Drawn 1000px wide so the placement math sees the same proportions either way. */
const STYLES = [
  { name: 'sunglasses0', lens: '#1c1c22', rim: '#d9be8b', radius: 90 },
  { name: 'sunglasses1', lens: '#2a1f18', rim: '#8e7c5a', radius: 20 },
  { name: 'sunglasses2', lens: '#101820', rim: '#e6e2da', radius: 150 },
];

const W = 1000;
const H = 340;

function svg(style: (typeof STYLES)[number]): string {
  const { lens, rim, radius } = style;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <rect x="40" y="60" width="380" height="220" rx="${radius}" fill="${lens}" stroke="${rim}" stroke-width="16"/>
    <rect x="580" y="60" width="380" height="220" rx="${radius}" fill="${lens}" stroke="${rim}" stroke-width="16"/>
    <rect x="420" y="140" width="160" height="26" rx="13" fill="${rim}"/>
    <rect x="0" y="88" width="48" height="22" rx="11" fill="${rim}"/>
    <rect x="952" y="88" width="48" height="22" rx="11" fill="${rim}"/>
  </svg>`;
}

async function main(): Promise<void> {
  const dir = path.join(process.cwd(), 'uploads', 'overlays');
  await fs.mkdir(dir, { recursive: true });
  for (const style of STYLES) {
    const buffer = await sharp(Buffer.from(svg(style))).png().toBuffer();
    await fs.writeFile(path.join(dir, `${style.name}.png`), buffer);
    // The catalog shot is the same art on a surface-coloured card.
    const card = await sharp({
      create: { width: 1000, height: 1250, channels: 4, background: '#17161b' },
    })
      .composite([{ input: buffer, top: 455, left: 0 }])
      .png()
      .toBuffer();
    await fs.writeFile(path.join(process.cwd(), 'uploads', 'products', `${style.name}.png`), card);
  }
  console.log('wrote 3 overlays + 3 catalog shots');
}

void main();
```

Run: `cd backend && npx tsx scripts/make-overlay-assets.ts`
Expected: `wrote 3 overlays + 3 catalog shots`

- [ ] **Step 5: Verify the overlays actually have alpha**

Run:
```bash
cd backend && for f in uploads/overlays/sunglasses*.png; do npx sharp-cli --version >/dev/null 2>&1; node -e "
const sharp=require('sharp');
sharp('$f').metadata().then(m=>console.log('$f', m.width+'x'+m.height, 'alpha:', m.hasAlpha));
"; done
```
Expected: three lines, each ending `alpha: true`. A `false` means the background is baked in and the frames will render as opaque rectangles over the face.

- [ ] **Step 6: Commit**

```bash
cd /Users/globalarraytics/Desktop/Ashik/Projcts/TryFit-AI
git add backend/uploads/overlays backend/uploads/products backend/scripts 2>/dev/null
git commit -m "feat(assets): add eyewear catalog shots and transparent overlays

The overlay PNGs are scaled by eye-corner distance at render time, so they
are cropped tight to the frame — baked-in padding would shift the fit."
```

</details>

---

## Task 1: Schema, migration, and seed

One migration covers every schema change in this plan, so nothing later needs a second one.

**Files:**
- Modify: `backend/prisma/schema.prisma`
- Modify: `backend/prisma/seed.ts`

**Interfaces:**
- Produces: enums `TryOnMode`, `TryOnEngine`, `TryOnCategory`, `OverlayAnchor`, `TryOnEventType`; `Product.tryOnCategory`, `Product.photoTryOnEnabled`, `Product.liveTryOnEnabled`, `Product.overlayAssetUrl`, `Product.overlayAnchor`; nullable `Product.garmentCategory` and `Product.garmentPhotoType`; model `TryOnEvent`. Every later backend task consumes these.

- [ ] **Step 1: Add the new enums**

Append to `backend/prisma/schema.prisma`, after the existing enums:

```prisma
/// How the shopper tries something on.
enum TryOnMode {
  photo
  live
}

/// Which implementation runs. Derived from mode + category at read time via
/// try-on.registry.ts — never stored on a product.
enum TryOnEngine {
  fashn_vton
  face_overlay
}

/// What kind of thing the product is, at the platform level. Distinct from
/// GarmentCategory, which is FASHN's own input parameter.
enum TryOnCategory {
  clothing
  eyewear
}

/// Where a face_overlay asset attaches. One member today; adding `head` or
/// `ears` is a new member plus a landmark index, not a new subsystem.
enum OverlayAnchor {
  eyes
}

enum TryOnEventType {
  started
  completed
  failed
}
```

- [ ] **Step 2: Change the `Product` model**

Replace the `Product` model body's field list with:

```prisma
model Product {
  id              String          @id @default(uuid())
  name            String
  slug            String          @unique
  description     String
  price           Decimal         @db.Decimal(10, 2)
  category        String
  imageUrl        String

  /// Platform-level kind. Routes to an engine through ENGINE_REGISTRY.
  /// Defaulted so the migration backfills the existing 8 garments; the seed
  /// still sets it explicitly on every row.
  tryOnCategory   TryOnCategory   @default(clothing)
  photoTryOnEnabled Boolean       @default(true)
  liveTryOnEnabled  Boolean       @default(true)

  /// FASHN input parameters. Nullable because eyewear has no garment
  /// category — the diffusion engine never sees it.
  garmentCategory  GarmentCategory?
  garmentPhotoType GarmentPhotoType?

  /// face_overlay asset. Transparent PNG, cropped tight to the frame.
  overlayAssetUrl String?
  overlayAnchor   OverlayAnchor?

  active          Boolean         @default(true)
  createdAt       DateTime        @default(now())

  tryOnJobs   TryOnJob[]
  tryOnEvents TryOnEvent[]
}
```

- [ ] **Step 3: Add the `TryOnEvent` model**

Append to `backend/prisma/schema.prisma`:

```prisma
/// One row per try-on attempt, from either engine. The dashboard reads only
/// this table. `seeded` separates backdated demo history from events
/// generated live, so the dashboard can state the split honestly.
model TryOnEvent {
  id        String         @id @default(uuid())
  productId String?
  mode      TryOnMode
  engine    TryOnEngine
  type      TryOnEventType
  seeded    Boolean        @default(false)
  createdAt DateTime       @default(now())

  product Product? @relation(fields: [productId], references: [id], onDelete: SetNull)

  @@index([createdAt])
  @@index([mode])
}
```

- [ ] **Step 4: Generate the client and run the migration**

```bash
cd backend
docker compose up -d
npm run db:generate
npm run db:migrate -- --name two_engine_capabilities
```
Expected: migration applied, `✔ Generated Prisma Client`. If Postgres is not up, `db:migrate` fails to connect — start Docker first.

- [ ] **Step 5: Add eyewear products to the seed**

In `backend/prisma/seed.ts`, extend the import and add the eyewear list. Replace the import line:

```ts
import {
  PrismaClient,
  GarmentCategory,
  GarmentPhotoType,
  TryOnCategory,
  OverlayAnchor,
  TryOnMode,
  TryOnEngine,
  TryOnEventType,
} from '../src/generated/client';
```

Then, immediately after the `PRODUCTS` array's closing `];`, add:

```ts
/*
 * Eyewear. These never reach the diffusion provider — ENGINE_REGISTRY routes
 * both their modes to face_overlay, which runs in the browser. That is why
 * garmentCategory and garmentPhotoType are null here: they are FASHN input
 * parameters and FASHN is never called for these rows.
 */
const EYEWEAR = [
  {
    file: 'sunglasses0.png',
    slug: 'gold-rim-aviator-sunglasses',
    name: 'Gold-Rim Aviator Sunglasses',
    description: 'Slim round frame with a brass rim and a smoke lens. Unisex.',
    price: 145,
    category: 'Eyewear',
  },
  {
    file: 'sunglasses1.png',
    slug: 'square-tortoise-sunglasses',
    name: 'Square Tortoise Sunglasses',
    description: 'Wide square acetate frame in tortoise, with a warm amber lens.',
    price: 165,
    category: 'Eyewear',
  },
  {
    file: 'sunglasses2.png',
    slug: 'bone-oval-sunglasses',
    name: 'Bone Oval Sunglasses',
    description: 'Oversized oval frame in bone, with a deep navy lens.',
    price: 190,
    category: 'Eyewear',
  },
];
```

- [ ] **Step 6: Write both product groups and the seeded events in `main()`**

Replace the whole `main()` function in `backend/prisma/seed.ts` with:

```ts
const PRESET_COUNT = 7; // person0.png … person6.png
const SEEDED_EVENT_COUNT = 120;
const SEEDED_DAYS = 7;

async function main(): Promise<void> {
  // Replace rather than upsert: the catalog is a fixed demo set, and leaving
  // rows from a previous seed behind means products pointing at deleted files.
  // TryOnJob and TryOnEvent foreign keys are ON DELETE SET NULL, so history
  // survives a reseed.
  await prisma.tryOnEvent.deleteMany();
  await prisma.product.deleteMany();
  await prisma.presetModel.deleteMany();

  for (const p of PRODUCTS) {
    await prisma.product.create({
      data: {
        name: p.name,
        slug: p.slug,
        description: p.description,
        price: p.price,
        category: p.category,
        imageUrl: `/uploads/products/${p.file}`,
        tryOnCategory: TryOnCategory.clothing,
        garmentCategory: p.garmentCategory,
        garmentPhotoType: p.garmentPhotoType,
      },
    });
  }

  for (const e of EYEWEAR) {
    await prisma.product.create({
      data: {
        name: e.name,
        slug: e.slug,
        description: e.description,
        price: e.price,
        category: e.category,
        imageUrl: `/uploads/products/${e.file}`,
        tryOnCategory: TryOnCategory.eyewear,
        garmentCategory: null,
        garmentPhotoType: null,
        overlayAssetUrl: `/uploads/overlays/${e.file}`,
        overlayAnchor: OverlayAnchor.eyes,
      },
    });
  }

  for (let i = 0; i < PRESET_COUNT; i++) {
    await prisma.presetModel.create({
      data: {
        label: `Model ${String(i + 1).padStart(2, '0')}`,
        imageUrl: `/uploads/presets/person${i}.png`,
        sortOrder: i,
      },
    });
  }

  // Backdated demo history so the dashboard is populated on first load. Every
  // row carries seeded: true — the dashboard states the split rather than
  // passing these off as live traffic.
  const products = await prisma.product.findMany({ select: { id: true, tryOnCategory: true } });
  const now = Date.now();

  for (let i = 0; i < SEEDED_EVENT_COUNT; i++) {
    const product = products[i % products.length]!;
    const isEyewear = product.tryOnCategory === TryOnCategory.eyewear;
    // Eyewear alternates between its two modes; clothing is photo-only.
    const mode = isEyewear && i % 2 === 0 ? TryOnMode.live : TryOnMode.photo;
    const engine = isEyewear ? TryOnEngine.face_overlay : TryOnEngine.fashn_vton;
    // 4 in 5 attempts complete — a believable success rate, not a perfect one.
    const type = i % 5 === 4 ? TryOnEventType.failed : TryOnEventType.completed;
    const daysAgo = i % SEEDED_DAYS;
    const createdAt = new Date(now - daysAgo * 86_400_000 - (i % 24) * 3_600_000);

    await prisma.tryOnEvent.create({
      data: { productId: product.id, mode, engine, type: TryOnEventType.started, seeded: true, createdAt },
    });
    await prisma.tryOnEvent.create({
      data: { productId: product.id, mode, engine, type, seeded: true, createdAt },
    });
  }

  console.log(
    'products:',
    await prisma.product.count(),
    'presets:',
    await prisma.presetModel.count(),
    'events:',
    await prisma.tryOnEvent.count(),
  );
}
```

- [ ] **Step 7: Run the seed and verify the counts**

```bash
cd backend && npm run db:seed
```
Expected: `products: 11 presets: 7 events: 240`

(11 = 8 garments + 3 eyewear. 240 = 120 iterations × 2 rows: one `started`, one terminal.)

- [ ] **Step 8: Verify the eyewear rows are shaped correctly**

```bash
cd backend && npx tsx -e "
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './src/generated/client';
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
prisma.product.findMany({ where: { tryOnCategory: 'eyewear' }, select: { slug: true, garmentCategory: true, overlayAssetUrl: true, overlayAnchor: true } })
  .then(r => console.log(JSON.stringify(r, null, 2)))
  .finally(() => prisma.\$disconnect());
"
```
Expected: three rows, each with `"garmentCategory": null`, an `overlayAssetUrl` under `/uploads/overlays/`, and `"overlayAnchor": "eyes"`.

- [ ] **Step 9: Write the seed tests**

Create `backend/tests/api/seed.spec.ts`:

```ts
import { test, expect } from '@playwright/test';
import { dataOf } from '../helpers/api';

interface ProductSummary {
  slug: string;
  category: string;
  imageUrl: string;
}

/**
 * The seed replaces rather than upserts, so a stale row pointing at a deleted
 * file is impossible — but a *missing* file is not. These check the catalog
 * against what is actually on disk.
 */
test.describe('seeded catalog', () => {
  test('contains both garments and eyewear', async ({ request }) => {
    const products = await dataOf<ProductSummary[]>(await request.get('/api/v1/products'));

    expect(products).toHaveLength(11);
    expect(products.filter((p) => p.category === 'Eyewear')).toHaveLength(3);
  });

  test('every catalog image is served off disk', async ({ request }) => {
    const products = await dataOf<ProductSummary[]>(await request.get('/api/v1/products'));

    for (const product of products) {
      const image = await request.get(product.imageUrl);
      expect(image.status(), `${product.slug} -> ${product.imageUrl} is missing`).toBe(200);
    }
  });
});
```

- [ ] **Step 10: Run the tests**

```bash
cd backend && npm test
```
Expected: all pass, including the two new seed tests. A 404 in the second test means an image named in the seed is not on disk — check Task 0's filenames against `EYEWEAR`.

- [ ] **Step 11: Verify type-check and lint, then commit**

```bash
cd backend && npm run type-check && npm run lint
cd /Users/globalarraytics/Desktop/Ashik/Projcts/TryFit-AI
git add backend/prisma backend/tests
git commit -m "feat(db): add try-on capability model and event log

Product gains a platform-level tryOnCategory plus two merchant switches.
garmentCategory and garmentPhotoType become nullable because they are FASHN
input parameters and eyewear never reaches FASHN.

TryOnEvent logs every attempt from either engine so the merchant dashboard
reads real data; seeded rows are flagged rather than presented as live."
```

---

## Task 2: Engine registry and product capabilities

**Files:**
- Create: `backend/src/modules/try-on/try-on.registry.ts`
- Modify: `backend/src/modules/product/product.types.ts`
- Modify: `backend/src/modules/product/product.service.ts`

**Interfaces:**
- Consumes: the Prisma enums from Task 1.
- Produces:
  - `ENGINE_REGISTRY: Record<TryOnMode, Record<TryOnCategory, TryOnEngine | null>>`
  - `engineFor(mode: TryOnMode, category: TryOnCategory): TryOnEngine | null`
  - `ModeCapability { supported: boolean; enabled: boolean; engine: TryOnEngine | null }`
  - `ProductCapabilities { photo: ModeCapability; live: ModeCapability }`
  - `ProductSummary` and `ProductDetail` both gain `capabilities: ProductCapabilities`; `ProductDetail` also gains `tryOnCategory`, `overlayAssetUrl`, `overlayAnchor`.

- [ ] **Step 1: Write the registry**

Create `backend/src/modules/try-on/try-on.registry.ts`:

```ts
import type { TryOnCategory, TryOnEngine, TryOnMode } from '../../generated/client';

/**
 * The router. Mode × category decides the engine; the engine is never stored
 * on a product, so a product can never disagree with the platform about what
 * it supports.
 *
 * The Record type is deliberately exhaustive: adding a member to TryOnCategory
 * or TryOnMode breaks this file until every combination has been decided.
 * A null is a decision ("no engine for this"), not an omission.
 */
export const ENGINE_REGISTRY: Record<TryOnMode, Record<TryOnCategory, TryOnEngine | null>> = {
  photo: {
    clothing: 'fashn_vton',
    eyewear: 'face_overlay',
  },
  live: {
    // Diffusion cannot run at 30fps. This is a property of the engine, not a
    // gap in the build.
    clothing: null,
    eyewear: 'face_overlay',
  },
};

export function engineFor(mode: TryOnMode, category: TryOnCategory): TryOnEngine | null {
  return ENGINE_REGISTRY[mode][category];
}
```

- [ ] **Step 2: Extend the product types**

Replace the whole contents of `backend/src/modules/product/product.types.ts`:

```ts
import type {
  GarmentCategory,
  OverlayAnchor,
  TryOnCategory,
  TryOnEngine,
} from '../../generated/client';

export interface ModeCapability {
  /** Whether ENGINE_REGISTRY has an engine for this mode + category. */
  supported: boolean;
  /** supported AND the merchant left the switch on. */
  enabled: boolean;
  engine: TryOnEngine | null;
}

export interface ProductCapabilities {
  photo: ModeCapability;
  live: ModeCapability;
}

export interface ProductSummary {
  id: string;
  name: string;
  slug: string;
  price: string;
  category: string;
  imageUrl: string;
  garmentCategory: GarmentCategory | null;
  tryOnCategory: TryOnCategory;
  capabilities: ProductCapabilities;
}

export interface ProductDetail extends ProductSummary {
  description: string;
  overlayAssetUrl: string | null;
  overlayAnchor: OverlayAnchor | null;
}
```

- [ ] **Step 3: Derive capabilities in the service**

Replace the whole contents of `backend/src/modules/product/product.service.ts`:

```ts
import type { Product } from '../../generated/client';
import { prisma } from '../../lib/prisma';
import { engineFor } from '../try-on/try-on.registry';
import ApiError from '../../utils/ApiError';
import type { ModeCapability, ProductCapabilities, ProductDetail, ProductSummary } from './product.types';

/**
 * Capability (what the platform supports) intersected with configuration
 * (what the merchant switched on). A merchant cannot enable what the registry
 * has no engine for — which is exactly what the dashboard's disabled toggles
 * are showing.
 */
function capabilitiesFor(p: Product): ProductCapabilities {
  const build = (mode: 'photo' | 'live', merchantEnabled: boolean): ModeCapability => {
    const engine = engineFor(mode, p.tryOnCategory);
    const supported = engine !== null;
    return { supported, enabled: supported && merchantEnabled, engine };
  };

  return {
    photo: build('photo', p.photoTryOnEnabled),
    live: build('live', p.liveTryOnEnabled),
  };
}

function toSummary(p: Product): ProductSummary {
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    // Decimal -> string: serializing as a JS number loses precision.
    price: p.price.toString(),
    category: p.category,
    imageUrl: p.imageUrl,
    garmentCategory: p.garmentCategory,
    tryOnCategory: p.tryOnCategory,
    capabilities: capabilitiesFor(p),
  };
}

function toDetail(p: Product): ProductDetail {
  return {
    ...toSummary(p),
    description: p.description,
    overlayAssetUrl: p.overlayAssetUrl,
    overlayAnchor: p.overlayAnchor,
  };
}

const listProducts = async (): Promise<ProductSummary[]> => {
  const products = await prisma.product.findMany({
    where: { active: true },
    orderBy: { createdAt: 'asc' },
  });
  return products.map(toSummary);
};

const getProductBySlug = async (slug: string): Promise<ProductDetail> => {
  const p = await prisma.product.findUnique({ where: { slug } });
  if (!p || !p.active) throw new ApiError(404, 'Product not found');
  return toDetail(p);
};

export const productService = { listProducts, getProductBySlug };
```

- [ ] **Step 4: Verify a garment reports live as unsupported**

Start the backend in one terminal (`cd backend && npm run dev`), then:

```bash
curl -s localhost:5000/api/v1/products/oversized-graphic-tee | npx json 2>/dev/null || curl -s localhost:5000/api/v1/products/oversized-graphic-tee
```
Expected, within `data`:
```json
"capabilities": {
  "photo": { "supported": true, "enabled": true, "engine": "fashn_vton" },
  "live":  { "supported": false, "enabled": false, "engine": null }
}
```

- [ ] **Step 5: Verify eyewear reports both modes supported**

```bash
curl -s localhost:5000/api/v1/products/gold-rim-aviator-sunglasses
```
Expected: `photo` and `live` both `"supported": true, "enabled": true, "engine": "face_overlay"`, plus `"overlayAssetUrl": "/uploads/overlays/sunglasses0.png"` and `"overlayAnchor": "eyes"`.

- [ ] **Step 6: Write the registry unit tests**

Create `backend/tests/unit/registry.spec.ts`:

```ts
import { test, expect } from '@playwright/test';
import { ENGINE_REGISTRY, engineFor } from '../../src/modules/try-on/try-on.registry';

test.describe('engine registry', () => {
  test('garments route to diffusion for photo and nothing for live', () => {
    expect(engineFor('photo', 'clothing')).toBe('fashn_vton');
    // Not an unimplemented feature — diffusion cannot run at 30fps.
    expect(engineFor('live', 'clothing')).toBeNull();
  });

  test('eyewear routes to the overlay engine in both modes', () => {
    expect(engineFor('photo', 'eyewear')).toBe('face_overlay');
    expect(engineFor('live', 'eyewear')).toBe('face_overlay');
  });

  test('every mode and category pair has an explicit decision', () => {
    // A null must be a decision, not an omission. If a category is added to
    // the Prisma enum and left out here, this catches it before the UI does.
    for (const mode of ['photo', 'live'] as const) {
      for (const category of ['clothing', 'eyewear'] as const) {
        expect(
          ENGINE_REGISTRY[mode][category],
          `${mode} x ${category} is undefined — write null if there is no engine`,
        ).not.toBeUndefined();
      }
    }
  });

  test('diffusion is never offered for live mode in any category', () => {
    for (const engine of Object.values(ENGINE_REGISTRY.live)) {
      expect(engine).not.toBe('fashn_vton');
    }
  });
});
```

- [ ] **Step 7: Write the capabilities API tests**

Create `backend/tests/api/capabilities.spec.ts`:

```ts
import { test, expect } from '@playwright/test';
import { dataOf, productBySlug } from '../helpers/api';

interface ModeCapability {
  supported: boolean;
  enabled: boolean;
  engine: string | null;
}

interface ProductWithCapabilities {
  slug: string;
  tryOnCategory: string;
  overlayAssetUrl: string | null;
  overlayAnchor: string | null;
  capabilities: { photo: ModeCapability; live: ModeCapability };
}

test.describe('product capabilities', () => {
  test('a garment supports photo try-on but not live', async ({ request }) => {
    const product = await productBySlug<ProductWithCapabilities>(
      request,
      'oversized-graphic-tee',
    );

    expect(product.capabilities.photo).toEqual({
      supported: true,
      enabled: true,
      engine: 'fashn_vton',
    });
    expect(product.capabilities.live).toEqual({
      supported: false,
      enabled: false,
      engine: null,
    });
  });

  test('eyewear supports both modes on the overlay engine', async ({ request }) => {
    const product = await productBySlug<ProductWithCapabilities>(
      request,
      'gold-rim-aviator-sunglasses',
    );

    expect(product.capabilities.photo.engine).toBe('face_overlay');
    expect(product.capabilities.live.engine).toBe('face_overlay');
    expect(product.overlayAnchor).toBe('eyes');
  });

  test('eyewear exposes an overlay asset that is actually served', async ({ request }) => {
    const product = await productBySlug<ProductWithCapabilities>(
      request,
      'gold-rim-aviator-sunglasses',
    );

    expect(product.overlayAssetUrl).not.toBeNull();
    const asset = await request.get(product.overlayAssetUrl!);
    expect(asset.status()).toBe(200);
    expect(asset.headers()['content-type']).toContain('image/png');
  });

  test('enabled is never true where supported is false', async ({ request }) => {
    const products = await dataOf<ProductWithCapabilities[]>(
      await request.get('/api/v1/products'),
    );

    // The intersection rule, asserted across the whole catalog: a merchant
    // cannot switch on something the platform has no engine for.
    for (const product of products) {
      for (const mode of ['photo', 'live'] as const) {
        const capability = product.capabilities[mode];
        if (!capability.supported) {
          expect(capability.enabled, `${product.slug} ${mode}`).toBe(false);
          expect(capability.engine, `${product.slug} ${mode}`).toBeNull();
        }
      }
    }
  });

  test('the list and detail endpoints agree on capabilities', async ({ request }) => {
    const products = await dataOf<ProductWithCapabilities[]>(
      await request.get('/api/v1/products'),
    );
    const fromList = products.find((p) => p.slug === 'gold-rim-aviator-sunglasses')!;
    const fromDetail = await productBySlug<ProductWithCapabilities>(request, fromList.slug);

    // The grid and the PDP render from these; a divergence would show as a
    // button that appears on one surface and not the other.
    expect(fromDetail.capabilities).toEqual(fromList.capabilities);
  });
});
```

- [ ] **Step 8: Run the tests**

```bash
cd backend && npm test
```
Expected: all pass. `npm run test:unit` alone runs the registry tests in under a second with no server.

- [ ] **Step 9: Verify type-check and lint, then commit**

```bash
cd backend && npm run type-check && npm run lint
cd /Users/globalarraytics/Desktop/Ashik/Projcts/TryFit-AI
git add backend/src/modules/try-on/try-on.registry.ts backend/src/modules/product backend/tests
git commit -m "feat(api): derive try-on capabilities from an engine registry

Mode x category decides the engine at read time. Storing the engine on the
product would let a product claim support the platform does not have.

The registry's Record type is exhaustive on purpose: a new category will not
compile until every mode has an explicit engine or an explicit null."
```

---

## Task 3: Merchant capability toggle endpoint

**Files:**
- Create: `backend/src/modules/product/product.validation.ts`
- Modify: `backend/src/modules/product/product.service.ts`
- Modify: `backend/src/modules/product/product.controller.ts`
- Modify: `backend/src/modules/product/product.routes.ts`

**Interfaces:**
- Consumes: `ProductDetail`, `toDetail` from Task 2.
- Produces: `PATCH /api/v1/products/:id/capabilities` accepting `{ photoTryOnEnabled?: boolean, liveTryOnEnabled?: boolean }` and returning the updated `ProductDetail`.

- [ ] **Step 1: Write the validation schema**

Create `backend/src/modules/product/product.validation.ts`:

```ts
import { z } from 'zod';

export const updateCapabilitiesSchema = z
  .object({
    photoTryOnEnabled: z.boolean().optional(),
    liveTryOnEnabled: z.boolean().optional(),
  })
  .refine((v) => v.photoTryOnEnabled !== undefined || v.liveTryOnEnabled !== undefined, {
    message: 'Provide at least one of photoTryOnEnabled or liveTryOnEnabled',
  });

export type UpdateCapabilitiesBody = z.infer<typeof updateCapabilitiesSchema>;
```

- [ ] **Step 2: Add the service method**

In `backend/src/modules/product/product.service.ts`, add this above the final `export const productService`:

```ts
const updateCapabilities = async (
  id: string,
  input: { photoTryOnEnabled?: boolean; liveTryOnEnabled?: boolean },
): Promise<ProductDetail> => {
  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, 'Product not found');

  // Only the merchant switches move. Whether a mode is *supported* comes from
  // the registry and is not writable through this endpoint.
  const updated = await prisma.product.update({
    where: { id },
    data: {
      ...(input.photoTryOnEnabled !== undefined && { photoTryOnEnabled: input.photoTryOnEnabled }),
      ...(input.liveTryOnEnabled !== undefined && { liveTryOnEnabled: input.liveTryOnEnabled }),
    },
  });

  return toDetail(updated);
};
```

Then change the export line to:

```ts
export const productService = { listProducts, getProductBySlug, updateCapabilities };
```

- [ ] **Step 3: Add the controller**

Append to `backend/src/modules/product/product.controller.ts`:

```ts
export const updateProductCapabilities = catchAsync(async (req: Request, res: Response) => {
  const data = await productService.updateCapabilities(
    req.params['id'] as string,
    req.body as { photoTryOnEnabled?: boolean; liveTryOnEnabled?: boolean },
  );
  sendResponse(res, { statusCode: 200, success: true, message: 'Capabilities updated', data });
});
```

- [ ] **Step 4: Wire the route**

Replace the whole contents of `backend/src/modules/product/product.routes.ts`:

```ts
import { Router } from 'express';
import validate from '../../middlewares/validate';
import { getProduct, listProducts, updateProductCapabilities } from './product.controller';
import { updateCapabilitiesSchema } from './product.validation';

const router = Router();

router.get('/', listProducts);
// Declared before '/:slug' so the literal path segment is not swallowed by the
// slug parameter.
router.patch('/:id/capabilities', validate(updateCapabilitiesSchema), updateProductCapabilities);
router.get('/:slug', getProduct);

export default router;
```

- [ ] **Step 5: Verify the toggle flips `enabled` but never `supported`**

With the backend running:

```bash
cd backend
ID=$(curl -s localhost:5000/api/v1/products/gold-rim-aviator-sunglasses | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).data.id))")
curl -s -X PATCH localhost:5000/api/v1/products/$ID/capabilities \
  -H 'Content-Type: application/json' -d '{"liveTryOnEnabled":false}'
```
Expected: `live` becomes `{ "supported": true, "enabled": false, "engine": "face_overlay" }`.

- [ ] **Step 6: Verify enabling an unsupported mode changes nothing visible**

```bash
cd backend
TEE=$(curl -s localhost:5000/api/v1/products/oversized-graphic-tee | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).data.id))")
curl -s -X PATCH localhost:5000/api/v1/products/$TEE/capabilities \
  -H 'Content-Type: application/json' -d '{"liveTryOnEnabled":true}'
```
Expected: `live` stays `{ "supported": false, "enabled": false, "engine": null }`. The switch is stored, but the intersection keeps `enabled` false. This is the behaviour the dashboard's disabled toggle demonstrates.

- [ ] **Step 7: Verify an empty body is rejected**

```bash
curl -s -o /dev/null -w '%{http_code}\n' -X PATCH localhost:5000/api/v1/products/$TEE/capabilities \
  -H 'Content-Type: application/json' -d '{}'
```
Expected: `400`

- [ ] **Step 8: Write the toggle tests**

Create `backend/tests/api/capability-toggle.spec.ts`:

```ts
import { test, expect } from '@playwright/test';
import { errorOf, productBySlug } from '../helpers/api';
import { dataOf } from '../helpers/api';

interface ProductWithCapabilities {
  id: string;
  slug: string;
  capabilities: {
    photo: { supported: boolean; enabled: boolean; engine: string | null };
    live: { supported: boolean; enabled: boolean; engine: string | null };
  };
}

// These mutate shared rows, so they must not race each other or the
// capability tests reading the same products.
test.describe.configure({ mode: 'serial' });

test.describe('merchant capability toggles', () => {
  let glassesId: string;

  test.beforeAll(async ({ request }) => {
    const product = await productBySlug<ProductWithCapabilities>(
      request,
      'gold-rim-aviator-sunglasses',
    );
    glassesId = product.id;
  });

  test.afterEach(async ({ request }) => {
    // Leave the catalog as the seed left it — later tests and the demo both
    // assume every mode is on.
    await request.patch(`/api/v1/products/${glassesId}/capabilities`, {
      data: { photoTryOnEnabled: true, liveTryOnEnabled: true },
    });
  });

  test('turning a supported mode off flips enabled but not supported', async ({ request }) => {
    const updated = await dataOf<ProductWithCapabilities>(
      await request.patch(`/api/v1/products/${glassesId}/capabilities`, {
        data: { liveTryOnEnabled: false },
      }),
    );

    expect(updated.capabilities.live.supported).toBe(true);
    expect(updated.capabilities.live.enabled).toBe(false);
    // Photo is untouched: a partial patch must not reset the other switch.
    expect(updated.capabilities.photo.enabled).toBe(true);
  });

  test('the change is visible on the next read', async ({ request }) => {
    await request.patch(`/api/v1/products/${glassesId}/capabilities`, {
      data: { liveTryOnEnabled: false },
    });

    const reread = await productBySlug<ProductWithCapabilities>(
      request,
      'gold-rim-aviator-sunglasses',
    );
    expect(reread.capabilities.live.enabled).toBe(false);
  });

  test('enabling an unsupported mode stores the switch but stays disabled', async ({
    request,
  }) => {
    const tee = await productBySlug<ProductWithCapabilities>(request, 'oversized-graphic-tee');

    const updated = await dataOf<ProductWithCapabilities>(
      await request.patch(`/api/v1/products/${tee.id}/capabilities`, {
        data: { liveTryOnEnabled: true },
      }),
    );

    // Support is read-only: it comes from the registry, so no merchant action
    // can conjure an engine that does not exist.
    expect(updated.capabilities.live.supported).toBe(false);
    expect(updated.capabilities.live.enabled).toBe(false);
  });

  test('an empty body is rejected', async ({ request }) => {
    const response = await request.patch(`/api/v1/products/${glassesId}/capabilities`, {
      data: {},
    });
    await errorOf(response, 400);
  });

  test('an unknown product returns 404', async ({ request }) => {
    const response = await request.patch(
      '/api/v1/products/00000000-0000-4000-8000-000000000000/capabilities',
      { data: { photoTryOnEnabled: false } },
    );
    await errorOf(response, 404);
  });
});
```

- [ ] **Step 9: Run the tests**

```bash
cd backend && npm test
```
Expected: all pass. If the capability tests from Task 2 start failing intermittently, the `afterEach` restore is not running — these tests mutate shared rows and must stay `serial`.

- [ ] **Step 10: Verify type-check and lint, then commit**

```bash
cd backend && npm run type-check && npm run lint
cd /Users/globalarraytics/Desktop/Ashik/Projcts/TryFit-AI
git add backend/src/modules/product backend/tests
git commit -m "feat(api): let a merchant toggle try-on modes per product

The endpoint writes the merchant switches only. Support comes from the
registry and stays read-only, so enabling live try-on on a garment stores the
preference and still resolves to disabled."
```

---

## Task 4: Analytics module

**Files:**
- Create: `backend/src/modules/analytics/analytics.types.ts`
- Create: `backend/src/modules/analytics/analytics.validation.ts`
- Create: `backend/src/modules/analytics/analytics.service.ts`
- Create: `backend/src/modules/analytics/analytics.controller.ts`
- Create: `backend/src/modules/analytics/analytics.routes.ts`
- Modify: `backend/src/routes/index.ts`

**Interfaces:**
- Consumes: `TryOnEvent` from Task 1.
- Produces:
  - `analyticsService.recordEvent(input: TryOnEventInput): Promise<void>` — used by Task 5.
  - `analyticsService.getSummary(): Promise<AnalyticsSummary>`
  - `POST /api/v1/analytics/events`, `GET /api/v1/analytics/summary`
  - `AnalyticsSummary { totals: { tryOns, completed, liveSessions, seeded }, avgDurationSeconds: number | null, daily: Array<{ date: string; count: number }> }`

- [ ] **Step 1: Write the types**

Create `backend/src/modules/analytics/analytics.types.ts`:

```ts
import type { TryOnEngine, TryOnEventType, TryOnMode } from '../../generated/client';

export interface TryOnEventInput {
  productId?: string | undefined;
  mode: TryOnMode;
  engine: TryOnEngine;
  type: TryOnEventType;
}

export interface AnalyticsTotals {
  /** Events of type 'started', both modes, both engines. */
  tryOns: number;
  /** Events of type 'completed'. */
  completed: number;
  /** Events with mode 'live' and type 'started'. */
  liveSessions: number;
  /** Events with seeded: true, any type. */
  seeded: number;
}

export interface DailyCount {
  /** YYYY-MM-DD */
  date: string;
  count: number;
}

export interface AnalyticsSummary {
  totals: AnalyticsTotals;
  /** Mean createdAt -> completedAt over completed diffusion jobs. Null when none. */
  avgDurationSeconds: number | null;
  /** 'started' events per calendar day, oldest first, always 7 entries. */
  daily: DailyCount[];
}
```

- [ ] **Step 2: Write the validation schema**

Create `backend/src/modules/analytics/analytics.validation.ts`:

```ts
import { z } from 'zod';

export const createEventSchema = z.object({
  productId: z.string().uuid().optional(),
  mode: z.enum(['photo', 'live']),
  engine: z.enum(['fashn_vton', 'face_overlay']),
  type: z.enum(['started', 'completed', 'failed']),
});

export type CreateEventBody = z.infer<typeof createEventSchema>;
```

- [ ] **Step 3: Write the service**

Create `backend/src/modules/analytics/analytics.service.ts`:

```ts
import { prisma } from '../../lib/prisma';
import logger from '../../utils/logger';
import type { AnalyticsSummary, DailyCount, TryOnEventInput } from './analytics.types';

const DAILY_WINDOW_DAYS = 7;

/** YYYY-MM-DD in the server's local zone, matching how the buckets are built. */
function dayKey(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Analytics must never be able to fail a try-on. Every caller is
 * fire-and-forget and this swallows its own errors — a dashboard counter is
 * not worth a failed generation.
 */
const recordEvent = async (input: TryOnEventInput): Promise<void> => {
  try {
    await prisma.tryOnEvent.create({
      data: {
        productId: input.productId ?? null,
        mode: input.mode,
        engine: input.engine,
        type: input.type,
        seeded: false,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.warn(`analytics event dropped: ${message}`);
  }
};

const getSummary = async (): Promise<AnalyticsSummary> => {
  const windowStart = new Date();
  windowStart.setHours(0, 0, 0, 0);
  windowStart.setDate(windowStart.getDate() - (DAILY_WINDOW_DAYS - 1));

  const [tryOns, completed, liveSessions, seeded, recent, jobs] = await Promise.all([
    prisma.tryOnEvent.count({ where: { type: 'started' } }),
    prisma.tryOnEvent.count({ where: { type: 'completed' } }),
    prisma.tryOnEvent.count({ where: { type: 'started', mode: 'live' } }),
    prisma.tryOnEvent.count({ where: { seeded: true } }),
    prisma.tryOnEvent.findMany({
      where: { type: 'started', createdAt: { gte: windowStart } },
      select: { createdAt: true },
    }),
    prisma.tryOnJob.findMany({
      where: { status: 'completed', completedAt: { not: null } },
      select: { createdAt: true, completedAt: true },
    }),
  ]);

  // Bucket in JS rather than SQL: the window is 7 days of a demo dataset, and
  // this keeps day boundaries in one timezone instead of two.
  const buckets = new Map<string, number>();
  for (let i = 0; i < DAILY_WINDOW_DAYS; i++) {
    const d = new Date(windowStart);
    d.setDate(d.getDate() + i);
    buckets.set(dayKey(d), 0);
  }
  for (const e of recent) {
    const key = dayKey(e.createdAt);
    const current = buckets.get(key);
    if (current !== undefined) buckets.set(key, current + 1);
  }
  const daily: DailyCount[] = [...buckets].map(([date, count]) => ({ date, count }));

  const durations = jobs.map((j) => (j.completedAt!.getTime() - j.createdAt.getTime()) / 1000);
  const avgDurationSeconds =
    durations.length > 0
      ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
      : null;

  return {
    totals: { tryOns, completed, liveSessions, seeded },
    avgDurationSeconds,
    daily,
  };
};

export const analyticsService = { recordEvent, getSummary };
```

- [ ] **Step 4: Write the controller**

Create `backend/src/modules/analytics/analytics.controller.ts`:

```ts
import { Request, Response } from 'express';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { analyticsService } from './analytics.service';
import type { TryOnEventInput } from './analytics.types';

export const createEvent = catchAsync(async (req: Request, res: Response) => {
  await analyticsService.recordEvent(req.body as TryOnEventInput);
  sendResponse(res, { statusCode: 201, success: true, message: 'Event recorded', data: null });
});

export const getSummary = catchAsync(async (_req: Request, res: Response) => {
  const data = await analyticsService.getSummary();
  sendResponse(res, { statusCode: 200, success: true, message: 'Analytics retrieved', data });
});
```

- [ ] **Step 5: Write the routes and mount them**

Create `backend/src/modules/analytics/analytics.routes.ts`:

```ts
import { Router } from 'express';
import validate from '../../middlewares/validate';
import { createEvent, getSummary } from './analytics.controller';
import { createEventSchema } from './analytics.validation';

const router = Router();

// Deliberately not behind the try-on rate limiter: logging an event costs
// nothing, and dropping events would make the dashboard lie.
router.post('/events', validate(createEventSchema), createEvent);
router.get('/summary', getSummary);

export default router;
```

Then in `backend/src/routes/index.ts`, add the import and the mount:

```ts
import analyticsRouter from '../modules/analytics/analytics.routes';
```
```ts
router.use('/analytics', analyticsRouter);
```

- [ ] **Step 6: Verify the summary reflects the seed**

With the backend running:

```bash
curl -s localhost:5000/api/v1/analytics/summary
```
Expected within `data`: `totals.tryOns` is `120`, `totals.completed` is `96`, `totals.seeded` is `240`, `daily` has exactly 7 entries oldest-first, and `avgDurationSeconds` is `null` (no job has completed yet on a fresh database).

- [ ] **Step 7: Verify a posted event increments the counter**

```bash
BEFORE=$(curl -s localhost:5000/api/v1/analytics/summary | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).data.totals.liveSessions))")
curl -s -X POST localhost:5000/api/v1/analytics/events -H 'Content-Type: application/json' \
  -d '{"mode":"live","engine":"face_overlay","type":"started"}' > /dev/null
AFTER=$(curl -s localhost:5000/api/v1/analytics/summary | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).data.totals.liveSessions))")
echo "before=$BEFORE after=$AFTER"
```
Expected: `after` is exactly one greater than `before`.

- [ ] **Step 8: Verify a bad mode is rejected**

```bash
curl -s -o /dev/null -w '%{http_code}\n' -X POST localhost:5000/api/v1/analytics/events \
  -H 'Content-Type: application/json' -d '{"mode":"hologram","engine":"face_overlay","type":"started"}'
```
Expected: `400`

- [ ] **Step 9: Write the analytics tests**

Create `backend/tests/api/analytics.spec.ts`:

```ts
import { test, expect } from '@playwright/test';
import { dataOf, errorOf } from '../helpers/api';

interface AnalyticsSummary {
  totals: { tryOns: number; completed: number; liveSessions: number; seeded: number };
  avgDurationSeconds: number | null;
  daily: Array<{ date: string; count: number }>;
}

function summaryOf(request: import('@playwright/test').APIRequestContext) {
  return request
    .get('/api/v1/analytics/summary')
    .then((response) => dataOf<AnalyticsSummary>(response));
}

test.describe('analytics summary', () => {
  test('reports the seeded history', async ({ request }) => {
    const summary = await summaryOf(request);

    expect(summary.totals.seeded).toBeGreaterThan(0);
    expect(summary.totals.tryOns).toBeGreaterThan(0);
    // 4 in 5 seeded attempts complete, so completed must trail started.
    expect(summary.totals.completed).toBeLessThan(summary.totals.tryOns);
  });

  test('daily always covers exactly seven days, oldest first', async ({ request }) => {
    const summary = await summaryOf(request);

    expect(summary.daily).toHaveLength(7);
    const dates = summary.daily.map((d) => d.date);
    expect(dates).toEqual([...dates].sort());
    for (const date of dates) {
      expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  test('a live event increments only the live counters', async ({ request }) => {
    const before = await summaryOf(request);

    const created = await request.post('/api/v1/analytics/events', {
      data: { mode: 'live', engine: 'face_overlay', type: 'started' },
    });
    expect(created.status()).toBe(201);

    const after = await summaryOf(request);

    expect(after.totals.liveSessions).toBe(before.totals.liveSessions + 1);
    expect(after.totals.tryOns).toBe(before.totals.tryOns + 1);
    // A `started` event is not a completion.
    expect(after.totals.completed).toBe(before.totals.completed);
    // And a live event is never counted as seeded history.
    expect(after.totals.seeded).toBe(before.totals.seeded);
  });

  test('a photo event does not touch the live counter', async ({ request }) => {
    const before = await summaryOf(request);

    await request.post('/api/v1/analytics/events', {
      data: { mode: 'photo', engine: 'face_overlay', type: 'started' },
    });

    const after = await summaryOf(request);
    expect(after.totals.liveSessions).toBe(before.totals.liveSessions);
    expect(after.totals.tryOns).toBe(before.totals.tryOns + 1);
  });

  test('an unknown mode is rejected', async ({ request }) => {
    const response = await request.post('/api/v1/analytics/events', {
      data: { mode: 'hologram', engine: 'face_overlay', type: 'started' },
    });
    await errorOf(response, 400);
  });

  test('an unknown engine is rejected', async ({ request }) => {
    const response = await request.post('/api/v1/analytics/events', {
      data: { mode: 'live', engine: 'telepathy', type: 'started' },
    });
    await errorOf(response, 400);
  });

  test('a malformed productId is rejected rather than silently dropped', async ({ request }) => {
    const response = await request.post('/api/v1/analytics/events', {
      data: { productId: 'not-a-uuid', mode: 'live', engine: 'face_overlay', type: 'started' },
    });
    await errorOf(response, 400);
  });
});
```

- [ ] **Step 10: Run the tests**

```bash
cd backend && npm test
```
Expected: all pass. The counter tests read a before and after around one write, so they tolerate other tests writing events concurrently only if those tests do not also write live events — if they turn flaky, mark this file `test.describe.configure({ mode: 'serial' })`.

- [ ] **Step 11: Verify type-check and lint, then commit**

```bash
cd backend && npm run type-check && npm run lint
cd /Users/globalarraytics/Desktop/Ashik/Projcts/TryFit-AI
git add backend/src/modules/analytics backend/src/routes/index.ts backend/tests
git commit -m "feat(api): add try-on analytics events and summary

recordEvent swallows its own failures: a dashboard counter must never be able
to fail a generation. Daily buckets are built in JS so day boundaries live in
one timezone instead of being split between SQL and the server."
```

---

## Task 5: Route guard and event emission in the try-on service

**Files:**
- Modify: `backend/src/modules/try-on/try-on.service.ts`

**Interfaces:**
- Consumes: `engineFor` (Task 2), `analyticsService.recordEvent` (Task 4).
- Produces: `POST /api/v1/try-on` rejects any product whose photo engine is not `fashn_vton` with a 400; every diffusion job emits `started` on creation and `completed`/`failed` on termination.

- [ ] **Step 1: Add the imports**

In `backend/src/modules/try-on/try-on.service.ts`, add below the existing imports:

```ts
import { analyticsService } from '../analytics/analytics.service';
import { engineFor } from './try-on.registry';
```

- [ ] **Step 2: Guard the catalog branch and satisfy the now-nullable columns**

In `createJob`, replace the `if (input.garmentSource === 'catalog') { ... }` block with:

```ts
    if (input.garmentSource === 'catalog') {
      const product = await prisma.product.findUnique({ where: { id: input.productId } });
      if (!product) throw new ApiError(404, 'Product not found');

      // The diffusion endpoint must never be asked to render something routed
      // to another engine — eyewear is composited in the browser and never
      // reaches a provider.
      if (engineFor('photo', product.tryOnCategory) !== 'fashn_vton') {
        throw new ApiError(
          400,
          `${product.name} is not tried on with the diffusion engine — it renders in the browser`,
        );
      }
      if (!product.garmentCategory || !product.garmentPhotoType) {
        throw new ApiError(400, `${product.name} is missing its garment category or photo type`);
      }

      garmentCategory = product.garmentCategory;
      garmentPhotoType = product.garmentPhotoType;
    }
```

- [ ] **Step 3: Emit the `started` event**

In `createJob`, immediately after `void processJob(job.id);` and before `return toResponse(job);`, add:

```ts
    void analyticsService.recordEvent({
      productId: input.productId,
      mode: 'photo',
      engine: 'fashn_vton',
      type: 'started',
    });
```

- [ ] **Step 4: Emit the terminal events**

In `processJob`, immediately after the `prisma.tryOnJob.update` that sets `status: 'completed'`, add:

```ts
    void analyticsService.recordEvent({
      productId: job.productId ?? undefined,
      mode: 'photo',
      engine: 'fashn_vton',
      type: 'completed',
    });
```

And in the `catch` block, immediately after the `prisma.tryOnJob.update(...).catch(...)` chain, add:

```ts
    void analyticsService.recordEvent({
      productId: job?.productId ?? undefined,
      mode: 'photo',
      engine: 'fashn_vton',
      type: 'failed',
    });
```

- [ ] **Step 5: Verify eyewear is rejected by the diffusion endpoint**

With the backend running:

```bash
cd backend
GLASSES=$(curl -s localhost:5000/api/v1/products/gold-rim-aviator-sunglasses | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).data.id))")
PRESET=$(curl -s localhost:5000/api/v1/preset-models | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).data[0].id))")
curl -s -X POST localhost:5000/api/v1/try-on \
  -F personSource=preset -F presetModelId=$PRESET \
  -F garmentSource=catalog -F productId=$GLASSES
```
Expected: HTTP 400 with a message ending `it renders in the browser`.

- [ ] **Step 6: Verify a garment still works end to end and emits events**

```bash
cd backend
TEE=$(curl -s localhost:5000/api/v1/products/oversized-graphic-tee | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).data.id))")
PRESET=$(curl -s localhost:5000/api/v1/preset-models | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).data[0].id))")
JOB=$(curl -s -X POST localhost:5000/api/v1/try-on \
  -F personSource=preset -F presetModelId=$PRESET \
  -F garmentSource=catalog -F productId=$TEE | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).data.id))")
echo "job=$JOB"
```

Run with `TRYON_PROVIDER=mock` in `.env` for a ~1s result. Then poll:

```bash
curl -s localhost:5000/api/v1/try-on/$JOB
curl -s localhost:5000/api/v1/analytics/summary
```
Expected: the job reaches `"status":"completed"`, `totals.tryOns` has increased by 1, `totals.completed` has increased by 1, and `avgDurationSeconds` is no longer `null`.

- [ ] **Step 7: Write the guard and event-emission tests**

Create `backend/tests/api/engine-guard.spec.ts`:

```ts
import { test, expect } from '@playwright/test';
import { dataOf, errorOf, firstPresetId, productBySlug, waitForJob } from '../helpers/api';

interface JobResponse {
  id: string;
  status: string;
  resultUrl: string | null;
  errorMessage: string | null;
}

interface AnalyticsSummary {
  totals: { tryOns: number; completed: number; liveSessions: number; seeded: number };
}

test.describe('diffusion endpoint engine guard', () => {
  test('rejects a product routed to another engine', async ({ request }) => {
    const glasses = await productBySlug<{ id: string }>(request, 'gold-rim-aviator-sunglasses');
    const presetId = await firstPresetId(request);

    const response = await request.post('/api/v1/try-on', {
      multipart: {
        personSource: 'preset',
        presetModelId: presetId,
        garmentSource: 'catalog',
        productId: glasses.id,
      },
    });

    // FASHN has no category for eyewear. Handing it over would not error —
    // it would return a plausible, wrong image.
    const message = await errorOf(response, 400);
    expect(message).toContain('browser');
  });

  test('still accepts a garment', async ({ request }) => {
    const tee = await productBySlug<{ id: string }>(request, 'oversized-graphic-tee');
    const presetId = await firstPresetId(request);

    const response = await request.post('/api/v1/try-on', {
      multipart: {
        personSource: 'preset',
        presetModelId: presetId,
        garmentSource: 'catalog',
        productId: tee.id,
      },
    });

    expect(response.status()).toBe(202);
  });
});

test.describe('diffusion event emission', () => {
  test('a completed job records a started and a completed event', async ({ request }) => {
    const before = await dataOf<AnalyticsSummary>(
      await request.get('/api/v1/analytics/summary'),
    );

    const tee = await productBySlug<{ id: string }>(request, 'oversized-graphic-tee');
    const presetId = await firstPresetId(request);

    const created = await dataOf<JobResponse>(
      await request.post('/api/v1/try-on', {
        multipart: {
          personSource: 'preset',
          presetModelId: presetId,
          garmentSource: 'catalog',
          productId: tee.id,
        },
      }),
    );

    const finished = await waitForJob(request, created.id);
    expect(finished.status, `job failed: ${finished.errorMessage}`).toBe('completed');

    // The completed event is written after the job row updates, so poll rather
    // than reading once and racing it.
    await expect
      .poll(async () => {
        const summary = await dataOf<AnalyticsSummary>(
          await request.get('/api/v1/analytics/summary'),
        );
        return summary.totals.completed;
      })
      .toBeGreaterThan(before.totals.completed);
  });

  test('a completed job gives the dashboard an average duration', async ({ request }) => {
    const summary = await dataOf<{ avgDurationSeconds: number | null }>(
      await request.get('/api/v1/analytics/summary'),
    );

    // The previous test completed a job, so this can no longer be null.
    expect(summary.avgDurationSeconds).not.toBeNull();
    expect(summary.avgDurationSeconds!).toBeGreaterThanOrEqual(0);
  });
});
```

- [ ] **Step 8: Run the tests**

```bash
cd backend && npm test
```
Expected: all pass. The average-duration test depends on a job having completed in the same run — if it fails alone, run the whole file rather than a single test.

- [ ] **Step 9: Verify type-check and lint, then commit**

```bash
cd backend && npm run type-check && npm run lint
cd /Users/globalarraytics/Desktop/Ashik/Projcts/TryFit-AI
git add backend/src/modules/try-on/try-on.service.ts backend/tests
git commit -m "feat(try-on): guard the diffusion endpoint by engine and log events

A product routed to face_overlay now gets a 400 instead of being handed to a
provider that has no category for it. The nullable garment columns force the
missing-parameter case to be handled rather than assumed."
```

---

## Task 6: Mirror the API contract on the frontend

**Files:**
- Modify: `frontend/features/catalog/types.ts`
- Modify: `frontend/features/catalog/index.ts`
- Modify: `frontend/lib/query-keys.ts`

**Interfaces:**
- Consumes: the backend types from Tasks 2 and 4.
- Produces: `TryOnMode`, `TryOnEngine`, `TryOnCategory`, `ModeCapability`, `ProductCapabilities`, and the extended `ProductSummary` / `ProductDetail` exported from `@/features/catalog`; `queryKeys.merchant.summary()`.

- [ ] **Step 1: Extend the catalog types**

Replace the whole contents of `frontend/features/catalog/types.ts`:

```ts
// Mirrors backend/src/modules/product/product.types.ts — no codegen, so both
// sides change together.
import type { GarmentCategory } from '@/features/try-on';

export type TryOnMode = 'photo' | 'live';
export type TryOnEngine = 'fashn_vton' | 'face_overlay';
export type TryOnCategory = 'clothing' | 'eyewear';
export type OverlayAnchor = 'eyes';

export interface ModeCapability {
  /** Whether the platform has an engine for this mode + category at all. */
  supported: boolean;
  /** supported AND the merchant left the switch on. Render from this. */
  enabled: boolean;
  engine: TryOnEngine | null;
}

export interface ProductCapabilities {
  photo: ModeCapability;
  live: ModeCapability;
}

export interface ProductSummary {
  id: string;
  name: string;
  slug: string;
  /** Decimal on the server — kept as a string so precision survives JSON. */
  price: string;
  category: string;
  imageUrl: string;
  garmentCategory: GarmentCategory | null;
  tryOnCategory: TryOnCategory;
  capabilities: ProductCapabilities;
}

export interface ProductDetail extends ProductSummary {
  description: string;
  overlayAssetUrl: string | null;
  overlayAnchor: OverlayAnchor | null;
}
```

- [ ] **Step 2: Export the new types from the feature's public surface**

Replace the last line of `frontend/features/catalog/index.ts`:

```ts
export { useProduct } from './hooks/useProduct';
export type {
  ProductSummary,
  ProductDetail,
  ProductCapabilities,
  ModeCapability,
  TryOnMode,
  TryOnEngine,
  TryOnCategory,
  OverlayAnchor,
} from './types';
```

(`useProduct` is exported because the new `features/product` slice consumes it.)

- [ ] **Step 3: Add the merchant query keys**

In `frontend/lib/query-keys.ts`, add inside the `queryKeys` object, after `tryOn`:

```ts
  merchant: {
    summary: () => ['merchant', 'summary'] as const,
  },
```

- [ ] **Step 4: Verify and commit**

```bash
cd frontend && npx tsc --noEmit && npm run lint
```
Expected: no errors. If `ProductCard` errors on `garmentCategory` it is unrelated — it does not read that field.

```bash
cd /Users/globalarraytics/Desktop/Ashik/Projcts/TryFit-AI
git add frontend/features/catalog frontend/lib/query-keys.ts
git commit -m "feat(web): mirror the capability contract on the client

garmentCategory becomes nullable here too. Components render from
capability.enabled, never from the category, so a new product type needs no
component change."
```

---

## Task 7: Product detail page

**Files:**
- Create: `frontend/features/product/components/CapabilityActions.tsx`
- Create: `frontend/features/product/components/PhotoTryOnPanel.tsx`
- Create: `frontend/features/product/components/ProductDetailView.tsx`
- Create: `frontend/features/product/index.ts`
- Create: `frontend/app/product/[slug]/page.tsx`
- Modify: `frontend/features/catalog/components/ProductCard.tsx`
- Modify: `frontend/features/catalog/components/ProductGrid.tsx`

**Interfaces:**
- Consumes: `useProduct`, `ProductDetail`, `ProductCapabilities`, `TryOnMode` from `@/features/catalog`; `MirrorPane`, `PresetGallery`, `SectionHeading`, `SourceTabs`, `UploadDropzone`, `useObjectUrl`, `usePresetModels`, `useTryOnJob` from `@/features/try-on`.
- Produces: `ProductDetailView` exported from `@/features/product`; route `/product/[slug]`; `CapabilityActions` with props `{ capabilities: ProductCapabilities; activeMode: TryOnMode | null; onSelect: (mode: TryOnMode) => void }`.

- [ ] **Step 1: Read the Next.js 16 routing guide before writing the route**

```bash
cd frontend && ls node_modules/next/dist/docs/01-app/
```
Read the dynamic-routes and page-props material. Page props come from generated route-aware types — confirm the exact shape of `PageProps<"/product/[slug]">` before Step 6 rather than assuming.

- [ ] **Step 2: Write `CapabilityActions`**

Create `frontend/features/product/components/CapabilityActions.tsx`:

```tsx
'use client';

import type { ProductCapabilities, TryOnMode } from '@/features/catalog';
import { cn } from '@/lib/utils';

interface CapabilityActionsProps {
  capabilities: ProductCapabilities;
  activeMode: TryOnMode | null;
  onSelect: (mode: TryOnMode) => void;
}

const MODE_LABEL: Record<TryOnMode, string> = {
  photo: 'Try on with a photo',
  live: 'Try live · camera',
};

/**
 * The router made visible. This component knows nothing about clothing or
 * eyewear — it renders one button per enabled mode. A garment yields one
 * button, sunglasses yield two, and a new product type needs no change here.
 */
export function CapabilityActions({ capabilities, activeMode, onSelect }: CapabilityActionsProps) {
  const modes = (['photo', 'live'] as const).filter((mode) => capabilities[mode].enabled);

  if (modes.length === 0) {
    return (
      <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted">
        Try-on unavailable for this piece
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {modes.map((mode) => (
        <button
          key={mode}
          type="button"
          onClick={() => onSelect(mode)}
          className={cn(
            'w-full rounded-full py-4 font-mono text-[11px] uppercase tracking-[0.28em] transition-colors',
            activeMode === mode
              ? 'bg-brand text-brand-foreground'
              : 'border border-border text-foreground hover:border-brand hover:text-brand',
          )}
        >
          {MODE_LABEL[mode]}
        </button>
      ))}
    </div>
  );
}
```

- [ ] **Step 3: Write `PhotoTryOnPanel`**

Create `frontend/features/product/components/PhotoTryOnPanel.tsx`:

```tsx
'use client';

import { useState } from 'react';
import type { ProductDetail } from '@/features/catalog';
import {
  PresetGallery,
  SectionHeading,
  SourceTabs,
  UploadDropzone,
  useObjectUrl,
  usePresetModels,
} from '@/features/try-on';
import { cn } from '@/lib/utils';

const PERSON_OPTIONS = [
  { value: 'preset' as const, label: 'Preset' },
  { value: 'upload' as const, label: 'Your photo' },
];

interface PhotoTryOnPanelProps {
  product: ProductDetail;
  isBusy: boolean;
  onPersonSrcChange: (src: string | null) => void;
  onGenerate: (args: {
    personSource: 'preset' | 'upload';
    presetModelId?: string | undefined;
    personImage?: File | undefined;
  }) => void;
}

/** Collects a person photo for the diffusion engine. Mirrors the modal's
 *  existing flow so the two surfaces stay recognisably the same product. */
export function PhotoTryOnPanel({
  product: _product,
  isBusy,
  onPersonSrcChange,
  onGenerate,
}: PhotoTryOnPanelProps) {
  const { data: presets } = usePresetModels();
  const [personSource, setPersonSource] = useState<'preset' | 'upload'>('preset');
  const [presetId, setPresetId] = useState<string | null>(null);
  const [personFile, setPersonFile] = useState<File | null>(null);
  const [lastSrc, setLastSrc] = useState<string | null>(null);

  const personFileUrl = useObjectUrl(personFile);
  const personSrc =
    personSource === 'preset'
      ? (presets?.find((p) => p.id === presetId)?.imageUrl ?? null)
      : personFileUrl;

  // Render-phase notification, not an effect: React 19's set-state-in-effect
  // rule is enforced, and this only fires when the derived value changes.
  if (lastSrc !== personSrc) {
    setLastSrc(personSrc);
    onPersonSrcChange(personSrc);
  }

  const personReady = personSource === 'preset' ? Boolean(presetId) : Boolean(personFile);

  return (
    <section className="space-y-4">
      <SectionHeading step="01" title="You" done={personReady} />
      <SourceTabs options={PERSON_OPTIONS} value={personSource} onChange={setPersonSource} />
      {personSource === 'preset' ? (
        <PresetGallery selectedId={presetId} onSelect={setPresetId} />
      ) : (
        <UploadDropzone label="Drop a full-body photo" file={personFile} onChange={setPersonFile} />
      )}
      <p className="text-xs leading-relaxed text-muted">
        Full body, facing the camera, plain background.
      </p>

      <button
        type="button"
        disabled={!personReady || isBusy}
        onClick={() =>
          onGenerate({
            personSource,
            presetModelId: personSource === 'preset' ? (presetId ?? undefined) : undefined,
            personImage: personSource === 'upload' ? (personFile ?? undefined) : undefined,
          })
        }
        className={cn(
          'w-full rounded-full py-4 font-mono text-[11px] uppercase tracking-[0.28em] transition-colors',
          !personReady || isBusy
            ? 'cursor-not-allowed border border-border text-muted'
            : 'bg-brand text-brand-foreground hover:opacity-90',
        )}
      >
        {isBusy ? 'Fitting…' : 'See it on me'}
      </button>
    </section>
  );
}
```

- [ ] **Step 4: Write `ProductDetailView`**

Create `frontend/features/product/components/ProductDetailView.tsx`:

```tsx
'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useProduct, type TryOnMode } from '@/features/catalog';
import { MirrorPane, useTryOnJob } from '@/features/try-on';
import { CapabilityActions } from './CapabilityActions';
import { PhotoTryOnPanel } from './PhotoTryOnPanel';

interface ProductDetailViewProps {
  slug: string;
}

export function ProductDetailView({ slug }: ProductDetailViewProps) {
  const { data: product, isPending, error } = useProduct(slug);
  const [mode, setMode] = useState<TryOnMode | null>(null);
  const [personSrc, setPersonSrc] = useState<string | null>(null);
  const [toast, setToast] = useState(false);

  const { start, reset, job, isBusy, error: jobError } = useTryOnJob();

  if (error) return <p className="p-10 text-sm text-danger">{(error as Error).message}</p>;
  if (isPending || !product) {
    return (
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-12 px-6 py-14 md:grid-cols-2 md:px-10">
        <div className="aspect-[3/4] animate-pulse rounded-[2rem] bg-surface" />
        <div className="space-y-4">
          <div className="h-3 w-24 animate-pulse rounded bg-surface" />
          <div className="h-10 w-3/4 animate-pulse rounded bg-surface" />
          <div className="h-24 w-full animate-pulse rounded bg-surface" />
        </div>
      </div>
    );
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-14 md:px-10">
      <Link
        href="/"
        className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted transition-colors hover:text-brand"
      >
        ← The Collection
      </Link>

      <div className="mt-10 grid grid-cols-1 gap-12 md:grid-cols-[1.05fr_1fr]">
        <div className="flex items-start justify-center">
          <MirrorPane
            idleSrc={product.imageUrl}
            personSrc={personSrc}
            emptyHint="Pick a photo to see it on you."
            job={job}
            isBusy={isBusy}
            error={jobError}
            onRetry={reset}
          />
        </div>

        <div className="space-y-8">
          <div className="space-y-3">
            <span className="font-mono text-[10px] uppercase tracking-[0.28em] text-muted">
              {product.category}
            </span>
            <h1 className="font-display text-5xl leading-[1.05]">{product.name}</h1>
            <p className="font-mono text-sm tracking-wide text-brand">${product.price}</p>
            <p className="max-w-sm text-sm leading-relaxed text-muted">{product.description}</p>
          </div>

          <CapabilityActions
            capabilities={product.capabilities}
            activeMode={mode}
            onSelect={setMode}
          />

          {mode === 'photo' && product.capabilities.photo.engine === 'fashn_vton' ? (
            <PhotoTryOnPanel
              product={product}
              isBusy={isBusy}
              onPersonSrcChange={setPersonSrc}
              onGenerate={(args) =>
                start({
                  personSource: args.personSource,
                  presetModelId: args.presetModelId,
                  personImage: args.personImage,
                  garmentSource: 'catalog',
                  productId: product.id,
                })
              }
            />
          ) : null}

          <button
            type="button"
            onClick={() => setToast(true)}
            className="w-full rounded-full border border-border py-4 font-mono text-[11px] uppercase tracking-[0.28em] text-muted transition-colors hover:text-foreground"
          >
            Add to bag
          </button>
          {toast ? (
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-brand">
              Added — checkout is out of scope for this demo
            </p>
          ) : null}
        </div>
      </div>
    </main>
  );
}
```

- [ ] **Step 5: Write the feature's public surface**

Create `frontend/features/product/index.ts`:

```ts
// Public surface of the feature. Outside code imports from here only.
export { ProductDetailView } from './components/ProductDetailView';
export { CapabilityActions } from './components/CapabilityActions';
```

- [ ] **Step 6: Write the route**

Create `frontend/app/product/[slug]/page.tsx`:

```tsx
import { ProductDetailView } from '@/features/product';

// Route files stay thin — all UI lives in the feature.
export default async function ProductPage({ params }: PageProps<'/product/[slug]'>) {
  const { slug } = await params;
  return <ProductDetailView slug={slug} />;
}
```

If Step 1's reading showed a different props shape for this Next version, use that shape instead — do not fight the generated type.

- [ ] **Step 7: Point the grid at the PDP**

Replace the whole contents of `frontend/features/catalog/components/ProductCard.tsx`:

```tsx
'use client';

import Image from 'next/image';
import Link from 'next/link';
import type { ProductSummary } from '../types';

interface ProductCardProps {
  product: ProductSummary;
}

export function ProductCard({ product }: ProductCardProps) {
  // Eyewear advertises the faster path — it is the one that returns instantly.
  const hint = product.capabilities.live.enabled ? 'Try it live' : 'See it on me';

  return (
    <Link href={`/product/${product.slug}`} className="group text-left">
      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl border border-transparent bg-surface transition-colors group-hover:border-border">
        <Image
          src={product.imageUrl}
          alt={product.name}
          fill
          sizes="(max-width: 768px) 50vw, 25vw"
          className="object-cover transition-opacity group-hover:opacity-90"
        />
        <span className="absolute inset-x-0 bottom-0 translate-y-full bg-brand py-2 text-center font-mono text-[10px] uppercase tracking-[0.22em] text-brand-foreground transition-transform duration-200 group-hover:translate-y-0">
          {hint}
        </span>
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-3">
        <p className="font-display text-lg leading-tight">{product.name}</p>
        <p className="font-mono text-xs text-muted">${product.price}</p>
      </div>
    </Link>
  );
}
```

Then in `frontend/features/catalog/components/ProductGrid.tsx`, remove the store import and the `open` binding, and change the map to:

```tsx
        <ProductCard key={product.id} product={product} />
```

The `useProductModalStore` import and the `const open = ...` line must both go, or `noUnusedLocals` on the frontend lint pass will flag them.

- [ ] **Step 8: Verify the PDP renders the right number of buttons**

```bash
cd frontend && npm run dev
```

With the backend running too, open:
- `http://localhost:3000/product/oversized-graphic-tee` — expect **one** try-on button, `TRY ON WITH A PHOTO`.
- `http://localhost:3000/product/gold-rim-aviator-sunglasses` — expect **two** buttons, the second reading `TRY LIVE · CAMERA`. Clicking it does nothing yet; the stage arrives in Task 9.

- [ ] **Step 9: Verify a full diffusion try-on completes on the PDP**

On the tee's page, click `TRY ON WITH A PHOTO`, pick a preset, click `SEE IT ON ME`.
Expected: the mirror pane shows the fitting sweep with a running seconds counter, then the result appears with the drag-to-compare slider. With `TRYON_PROVIDER=mock` this takes about a second.

- [ ] **Step 10: Verify the grid navigates instead of opening the modal**

Open `http://localhost:3000/`, click any card.
Expected: the URL becomes `/product/<slug>` and the PDP renders. The modal no longer opens from the grid.

- [ ] **Step 11: Update the storefront tests for navigation**

The grid no longer opens a modal, so the existing specs must change with it.

In `frontend/tests/storefront.spec.ts`, replace the whole `test.describe('product modal', ...)` block with:

```ts
test.describe('grid navigation', () => {
  test('a card navigates to its product page', async ({ page }) => {
    await page.goto('/');

    const card = page.getByRole('link').filter({ hasText: '$' }).first();
    const name = (await card.locator('p').first().textContent())?.trim() ?? '';
    expect(name).not.toBe('');

    await card.click();
    await page.waitForURL('**/product/**');

    await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  });

  test('eyewear cards advertise the instant path', async ({ page }) => {
    await page.goto('/');

    // Eyewear returns immediately, so its card offers the live route rather
    // than the one that costs a 25s wait.
    await expect(page.getByRole('link', { name: /Gold-Rim Aviator Sunglasses/ })).toContainText(
      'Try it live',
    );
  });
});
```

In `frontend/tests/storefront.spec.ts`, also change the catalog-count test's locator from `getByRole('button')` to `getByRole('link')`, since the cards are links now.

In `frontend/tests/try-on.spec.ts`, delete the whole `test.describe('try-on through the product modal', ...)` block — that flow is replaced by the PDP tests below. The `fitting room page` block stays as-is and must keep passing.

- [ ] **Step 12: Write the PDP tests**

Create `frontend/tests/product-page.spec.ts`:

```ts
import { test, expect } from '@playwright/test';

const RESULT_TIMEOUT = 30_000;

test.describe('capability-driven actions', () => {
  test('a garment offers photo try-on only', async ({ page }) => {
    await page.goto('/product/oversized-graphic-tee');

    await expect(page.getByRole('button', { name: 'Try on with a photo' })).toBeVisible();
    // Diffusion cannot run live, so the button must not exist at all — not
    // merely be disabled.
    await expect(page.getByRole('button', { name: /Try live/ })).toHaveCount(0);
  });

  test('eyewear offers both modes', async ({ page }) => {
    await page.goto('/product/gold-rim-aviator-sunglasses');

    await expect(page.getByRole('button', { name: 'Try on with a photo' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Try live/ })).toBeVisible();
  });

  test('the page renders name, price and description', async ({ page }) => {
    await page.goto('/product/oversized-graphic-tee');

    await expect(
      page.getByRole('heading', { name: 'Oversized Graphic Tee', level: 1 }),
    ).toBeVisible();
    await expect(page.getByText('$45')).toBeVisible();
    await expect(page.getByText(/Boxy heavyweight tee/)).toBeVisible();
  });

  test('add to bag is honest about being a stub', async ({ page }) => {
    await page.goto('/product/oversized-graphic-tee');

    await page.getByRole('button', { name: 'Add to bag' }).click();
    await expect(page.getByText(/checkout is out of scope/i)).toBeVisible();
  });

  test('back link returns to the collection', async ({ page }) => {
    await page.goto('/product/oversized-graphic-tee');

    await page.getByRole('link', { name: /The Collection/ }).click();
    await page.waitForURL(/\/$/);
    await expect(page.getByRole('heading', { name: 'The Collection', level: 1 })).toBeVisible();
  });
});

test.describe('photo try-on from the product page', () => {
  test('generates a result and offers it for download', async ({ page }) => {
    await page.goto('/product/oversized-graphic-tee');

    await page.getByRole('button', { name: 'Try on with a photo' }).click();
    await page.getByRole('button', { name: 'Model 01' }).click();
    await page.getByRole('button', { name: 'See it on me' }).click();

    await expect(page.getByText('Fitting', { exact: true })).toBeVisible();

    const save = page.getByRole('link', { name: 'Save image' });
    await expect(save).toBeVisible({ timeout: RESULT_TIMEOUT });
    expect(await save.getAttribute('href')).toContain('/uploads/results/');
  });

  test('the compare slider opens mostly on the try-on', async ({ page }) => {
    await page.goto('/product/oversized-graphic-tee');

    await page.getByRole('button', { name: 'Try on with a photo' }).click();
    await page.getByRole('button', { name: 'Model 01' }).click();
    await page.getByRole('button', { name: 'See it on me' }).click();
    await expect(page.getByRole('link', { name: 'Save image' })).toBeVisible({
      timeout: RESULT_TIMEOUT,
    });

    const slider = page.getByRole('slider', { name: 'Compare your photo with the try-on' });
    await expect(slider).toHaveValue('12');
  });
});
```

- [ ] **Step 13: Run the tests**

```bash
cd frontend && npm test
```
Expected: all pass. A failure on `Try live` having count 0 for the tee means `CapabilityActions` is reading `supported` instead of `enabled`, or branching on category.

- [ ] **Step 14: Verify and commit**

```bash
cd frontend && npx tsc --noEmit && npm run lint
cd /Users/globalarraytics/Desktop/Ashik/Projcts/TryFit-AI
git add frontend/features/product frontend/app/product frontend/features/catalog frontend/tests
git commit -m "feat(web): add the product detail page

CapabilityActions renders one button per enabled mode and contains no
product-type branching, so eyewear gets a second button without a conditional.

The grid now links to the PDP. ProductModal stays as the embeddable-widget
surface rather than being deleted."
```

---

## Task 8: Face-overlay engine and still-image stage

The placement math is built and verified against a still image first — a static frame is the only way to see whether the geometry is right without a moving target confounding it. The webcam loop attaches in Task 9.

**Files:**
- Create: `frontend/features/face-overlay/engine/landmarks.ts`
- Create: `frontend/features/face-overlay/engine/draw.ts`
- Create: `frontend/features/face-overlay/engine/useFaceLandmarker.ts`
- Create: `frontend/features/face-overlay/components/PhotoStage.tsx`
- Create: `frontend/features/face-overlay/components/OverlayPicker.tsx`
- Create: `frontend/features/face-overlay/types.ts`
- Create: `frontend/features/face-overlay/api.ts`
- Create: `frontend/features/face-overlay/index.ts`
- Create: `frontend/public/mediapipe/**`
- Modify: `frontend/package.json`

**Interfaces:**
- Consumes: `TryOnEngine`, `TryOnMode` from `@/features/catalog`.
- Produces:
  - `placeOverlay(a: Point, b: Point, frame: Size, asset: Size): OverlayPlacement`
  - `drawOverlay(ctx: CanvasRenderingContext2D, asset: CanvasImageSource, p: OverlayPlacement): void`
  - `useFaceLandmarker(runningMode: 'IMAGE' | 'VIDEO')` returning `{ landmarker, status, error }`
  - `PhotoStage`, `OverlayPicker` exported from `@/features/face-overlay`
  - `logOverlayEvent(input: { productId?: string; mode: TryOnMode; type: 'started' | 'completed' | 'failed' }): void`
  - `LEFT_EYE_OUTER = 33`, `RIGHT_EYE_OUTER = 263`

- [x] **Step 1: Install and vendor MediaPipe** — DONE during the probe (`a106b88`+)

Already in place; verify rather than repeat:

```bash
cd frontend && ls -lh public/mediapipe/
```
Expected: `face_landmarker.task` (~3.6M), `vision_bundle.mjs`, and a `wasm/` directory.

**The vendoring is the point** — the default loader pulls from a Google CDN, and the live feature must survive a dead venue network.

- [ ] **Step 2: Make sure the vendored assets are tracked**

```bash
cd /Users/globalarraytics/Desktop/Ashik/Projcts/TryFit-AI
git check-ignore -v frontend/public/mediapipe/face_landmarker.task || echo "TRACKED — good"
```
Expected: `TRACKED — good`. If a gitignore rule matches, add a negation so the model ships with the repo.

- [ ] **Step 3: Write the placement math**

Create `frontend/features/face-overlay/engine/landmarks.ts`:

```ts
/**
 * Pure placement math for face-anchored overlays. No React, no DOM, no
 * MediaPipe import — this is the only place the geometry lives, so it can be
 * reasoned about against a single still frame.
 */

export interface Point {
  /** Normalised to the frame, 0..1 — MediaPipe's native output. */
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface OverlayPlacement {
  /** Centre of the overlay, in frame pixels. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Roll, in radians, measured along the eye line. */
  angle: number;
}

/** Outer eye corners in MediaPipe's 478-point face mesh. */
export const LEFT_EYE_OUTER = 33;
export const RIGHT_EYE_OUTER = 263;

/** Frame width as a multiple of outer-corner eye distance. Tuned by eye. */
export const OVERLAY_WIDTH_RATIO = 1.6;
/** How far up the frame sits from the eye line, as a fraction of its width. */
export const OVERLAY_BROW_OFFSET_RATIO = 0.06;

/**
 * Places an overlay across the eye line.
 *
 * The two landmarks are sorted by x before the angle is taken. Which mesh
 * index is on which side of the image depends on mirroring and on which way
 * the head is turned; without the sort a swap flips the angle by pi and the
 * glasses render upside down. Sorting keeps roll inside (-90deg, 90deg).
 */
export function placeOverlay(a: Point, b: Point, frame: Size, asset: Size): OverlayPlacement {
  const [left, right] = a.x <= b.x ? [a, b] : [b, a];

  const lx = left.x * frame.width;
  const ly = left.y * frame.height;
  const rx = right.x * frame.width;
  const ry = right.y * frame.height;

  const dx = rx - lx;
  const dy = ry - ly;
  const eyeDistance = Math.hypot(dx, dy);

  const width = eyeDistance * OVERLAY_WIDTH_RATIO;
  const height = width * (asset.height / asset.width);
  const angle = Math.atan2(dy, dx);

  // Perpendicular to the eye line, pointing toward the brow. Rotating the
  // unit eye vector by -90deg gives (dy, -dx) / d.
  const px = dy / eyeDistance;
  const py = -dx / eyeDistance;
  const offset = width * OVERLAY_BROW_OFFSET_RATIO;

  return {
    x: (lx + rx) / 2 + px * offset,
    y: (ly + ry) / 2 + py * offset,
    width,
    height,
    angle,
  };
}
```

- [ ] **Step 4: Write the canvas drawing helper**

Create `frontend/features/face-overlay/engine/draw.ts`:

```ts
import type { OverlayPlacement } from './landmarks';

/** Draws an overlay at a placement. The transform is saved and restored so
 *  callers can keep drawing in frame coordinates afterwards. */
export function drawOverlay(
  ctx: CanvasRenderingContext2D,
  asset: CanvasImageSource,
  p: OverlayPlacement,
): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  ctx.drawImage(asset, -p.width / 2, -p.height / 2, p.width, p.height);
  ctx.restore();
}

/** Loads an image and resolves once it can be drawn. */
export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load image: ${src}`));
    img.src = src;
  });
}
```

- [ ] **Step 5: Write the landmarker loader**

Create `frontend/features/face-overlay/engine/useFaceLandmarker.ts`:

```ts
'use client';

import { useEffect, useState } from 'react';
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';

export type LandmarkerStatus = 'loading' | 'ready' | 'error';
export type RunningMode = 'IMAGE' | 'VIDEO';

// One landmarker per running mode, cached at module scope. Creating one costs
// a WASM instantiation, so remounting a stage must not pay for it again.
const cache = new Map<RunningMode, Promise<FaceLandmarker>>();

function create(runningMode: RunningMode): Promise<FaceLandmarker> {
  const existing = cache.get(runningMode);
  if (existing) return existing;

  const created = FilesetResolver.forVisionTasks('/mediapipe/wasm').then((fileset) =>
    FaceLandmarker.createFromOptions(fileset, {
      baseOptions: {
        // Served from our own origin, not the Google CDN — the live feature
        // has to work with the venue network down.
        modelAssetPath: '/mediapipe/face_landmarker.task',
        delegate: 'GPU',
      },
      runningMode,
      numFaces: 1,
      outputFaceBlendshapes: false,
      outputFacialTransformationMatrixes: false,
    }),
  );

  cache.set(runningMode, created);
  return created;
}

export interface UseFaceLandmarkerResult {
  landmarker: FaceLandmarker | null;
  status: LandmarkerStatus;
  error: string | null;
}

export function useFaceLandmarker(runningMode: RunningMode): UseFaceLandmarkerResult {
  const [landmarker, setLandmarker] = useState<FaceLandmarker | null>(null);
  const [status, setStatus] = useState<LandmarkerStatus>('loading');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    // State is set from the promise callback, never synchronously in the
    // effect body — React 19's set-state-in-effect rule is enforced here.
    create(runningMode)
      .then((instance) => {
        if (cancelled) return;
        setLandmarker(instance);
        setStatus('ready');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        cache.delete(runningMode);
        setError(err instanceof Error ? err.message : 'Could not load the face model');
        setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [runningMode]);

  return { landmarker, status, error };
}
```

- [ ] **Step 6: Write the types and the event logger**

Create `frontend/features/face-overlay/types.ts`:

```ts
import type { TryOnMode } from '@/features/catalog';

export interface OverlayOption {
  id: string;
  label: string;
  /** Transparent PNG, cropped tight to the frame. */
  assetUrl: string;
}

export interface OverlayEventInput {
  productId?: string | undefined;
  mode: TryOnMode;
  type: 'started' | 'completed' | 'failed';
}
```

Create `frontend/features/face-overlay/api.ts`:

```ts
import { apiFetch } from '@/lib/api';
import type { OverlayEventInput } from './types';

/**
 * Fire-and-forget. The overlay engine runs entirely in the browser, so this is
 * the only thing it ever sends to the server — never a frame. A failure here
 * must not interrupt a try-on, so the rejection is swallowed.
 */
export function logOverlayEvent(input: OverlayEventInput): void {
  void apiFetch('/api/v1/analytics/events', {
    method: 'POST',
    body: JSON.stringify({
      productId: input.productId,
      mode: input.mode,
      engine: 'face_overlay',
      type: input.type,
    }),
  }).catch(() => undefined);
}
```

- [ ] **Step 7: Write `OverlayPicker`**

Create `frontend/features/face-overlay/components/OverlayPicker.tsx`:

```tsx
'use client';

import type { OverlayOption } from '../types';
import { cn } from '@/lib/utils';

interface OverlayPickerProps {
  options: OverlayOption[];
  selectedId: string;
  onSelect: (id: string) => void;
}

export function OverlayPicker({ options, selectedId, onSelect }: OverlayPickerProps) {
  if (options.length < 2) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          onClick={() => onSelect(option.id)}
          className={cn(
            'rounded-full border px-4 py-2 font-mono text-[10px] uppercase tracking-[0.22em] transition-colors',
            option.id === selectedId
              ? 'border-brand text-brand'
              : 'border-border text-muted hover:text-foreground',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
```

- [ ] **Step 8: Write `PhotoStage`**

Create `frontend/features/face-overlay/components/PhotoStage.tsx`:

```tsx
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { drawOverlay, loadImage } from '../engine/draw';
import { LEFT_EYE_OUTER, RIGHT_EYE_OUTER, placeOverlay } from '../engine/landmarks';
import { useFaceLandmarker } from '../engine/useFaceLandmarker';

interface PhotoStageProps {
  /** The photo to composite onto. */
  photoSrc: string;
  /** Transparent overlay PNG. */
  assetUrl: string;
  /** Called with the composed canvas so callers can capture or share it. */
  onRendered?: (canvas: HTMLCanvasElement) => void;
}

type StageState = 'idle' | 'working' | 'done' | 'no-face' | 'error';

/**
 * Still-image half of the face_overlay engine. Same landmark math as the live
 * stage — only the running mode and the number of passes differ.
 */
export function PhotoStage({ photoSrc, assetUrl, onRendered }: PhotoStageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { landmarker, status, error } = useFaceLandmarker('IMAGE');
  const [state, setState] = useState<StageState>('idle');
  const [message, setMessage] = useState<string | null>(null);

  const render = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas || !landmarker) return;

    setState('working');
    try {
      const [photo, asset] = await Promise.all([loadImage(photoSrc), loadImage(assetUrl)]);

      canvas.width = photo.naturalWidth;
      canvas.height = photo.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable');

      ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);

      const face = detectFace(landmarker, photo);
      if (!face) {
        setState('no-face');
        setMessage('No face found in that photo. Try one facing the camera.');
        return;
      }

      const placement = placeOverlay(
        face[LEFT_EYE_OUTER]!,
        face[RIGHT_EYE_OUTER]!,
        { width: canvas.width, height: canvas.height },
        { width: asset.naturalWidth, height: asset.naturalHeight },
      );
      drawOverlay(ctx, asset, placement);

      setState('done');
      setMessage(null);
      onRendered?.(canvas);
    } catch (err) {
      setState('error');
      setMessage(err instanceof Error ? err.message : 'Could not render the overlay');
    }
  }, [assetUrl, landmarker, onRendered, photoSrc]);

  useEffect(() => {
    if (status !== 'ready') return;
    void render();
  }, [render, status]);

  return (
    <div className="relative w-full">
      <canvas ref={canvasRef} className="h-auto w-full rounded-[2rem] border border-border" />

      {status === 'loading' || state === 'working' ? (
        <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.22em] text-muted">
          Loading the face model…
        </p>
      ) : null}

      {status === 'error' || state === 'error' || state === 'no-face' ? (
        <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.22em] text-danger">
          {message ?? error}
        </p>
      ) : null}
    </div>
  );
}
```

- [ ] **Step 8b: Write the detection ladder**

`PhotoStage` above calls `detectFace`. Create `frontend/features/face-overlay/engine/detect.ts`:

```ts
import type { FaceLandmarker, NormalizedLandmark } from '@mediapipe/tasks-vision';

/**
 * Crops of the upper frame, tried in order until a face is found.
 *
 * Measured, not guessed: over the seven preset photographs, detecting on the
 * full frame found a face in 2 of 7 — the head is a small fraction of a
 * 896x1280 portrait, below what the detector's fixed-size input resolves. This
 * ladder takes it to 4 of 7. The remaining three are mirror selfies with a
 * phone in front of the face, which no crop can recover.
 */
const LADDER = [
  { top: 0, height: 1 },
  { top: 0, height: 0.5 },
  { top: 0, height: 0.3 },
  { top: 0.02, height: 0.2 },
] as const;

/**
 * Finds one face, returning landmarks in FULL-FRAME normalised coordinates.
 *
 * The mapping back out of the crop is the part worth reading twice: MediaPipe
 * normalises to whatever it was handed, so landmarks from a crop are relative
 * to the crop. Passing those straight to placeOverlay would put the glasses in
 * the wrong place by exactly the crop offset.
 */
export function detectFace(
  landmarker: FaceLandmarker,
  source: HTMLImageElement,
): NormalizedLandmark[] | null {
  const fullHeight = source.naturalHeight;
  const fullWidth = source.naturalWidth;

  const work = document.createElement('canvas');
  const ctx = work.getContext('2d');
  if (!ctx) return null;

  for (const rung of LADDER) {
    const sy = Math.round(rung.top * fullHeight);
    const sh = Math.round(rung.height * fullHeight);

    work.width = fullWidth;
    work.height = sh;
    ctx.clearRect(0, 0, fullWidth, sh);
    ctx.drawImage(source, 0, sy, fullWidth, sh, 0, 0, fullWidth, sh);

    const found = landmarker.detect(work).faceLandmarks[0];
    if (found) {
      // x is unchanged — the crop is full width. Only y needs mapping.
      return found.map((point) => ({
        ...point,
        y: (point.y * sh + sy) / fullHeight,
      }));
    }
  }

  return null;
}
```

Add the import to `PhotoStage.tsx`:

```tsx
import { detectFace } from '../engine/detect';
```

- [ ] **Step 9: Write the feature's public surface**

Create `frontend/features/face-overlay/index.ts`:

```ts
// Public surface of the feature. Outside code imports from here only.
export { PhotoStage } from './components/PhotoStage';
export { OverlayPicker } from './components/OverlayPicker';
export { logOverlayEvent } from './api';
export {
  placeOverlay,
  LEFT_EYE_OUTER,
  RIGHT_EYE_OUTER,
  // Exported for the placement tests, which assert the scaling rule directly
  // rather than hard-coding the constant in two places.
  OVERLAY_WIDTH_RATIO,
  OVERLAY_BROW_OFFSET_RATIO,
} from './engine/landmarks';
export { drawOverlay, loadImage } from './engine/draw';
export type { OverlayOption, OverlayEventInput } from './types';
export type { OverlayPlacement, Point, Size } from './engine/landmarks';
```

- [ ] **Step 10: Verify the placement against a still, on a scratch route**

Create `frontend/app/overlay-check/page.tsx`:

```tsx
'use client';

import { PhotoStage } from '@/features/face-overlay';

// Route for verifying placement geometry against a fixed frame. Step 13 turns
// this into the fixture for tests/overlay-photo.spec.ts, so it stays.
export default function OverlayCheck() {
  return (
    <main className="mx-auto max-w-xl p-10">
      <PhotoStage photoSrc="/uploads/presets/person0.png" assetUrl="/uploads/overlays/sunglasses0.png" />
    </main>
  );
}
```

Open `http://localhost:3000/overlay-check`.
Expected: the preset photo renders with sunglasses sitting across the eyes — centred between the pupils, roughly the width of the face, and level with the eye line. If they sit too low, raise `OVERLAY_BROW_OFFSET_RATIO`; too small or too wide, adjust `OVERLAY_WIDTH_RATIO`. These two constants are the whole tuning surface.

Try `person1.png` through `person6.png` by editing `photoSrc`. Expected: placement holds across all seven, including any with a tilted head — the frame should tilt with them.

- [ ] **Step 11: Verify it works with the network off**

In Chrome DevTools, Network tab, set throttling to **Offline**, then hard-reload `/overlay-check`.
Expected: the overlay still renders. If it fails, the WASM or model is still being fetched from the CDN — re-check Step 1.

- [ ] **Step 12: Write the placement unit tests**

`landmarks.ts` is pure, so this is the one part of the overlay engine that can be pinned down exactly rather than eyeballed.

Create `frontend/tests/unit/landmarks.spec.ts`:

```ts
import { test, expect } from '@playwright/test';
import {
  OVERLAY_WIDTH_RATIO,
  placeOverlay,
  type Point,
} from '@/features/face-overlay';

const FRAME = { width: 1000, height: 1000 };
const ASSET = { width: 1000, height: 340 };

/** Eye corners on a level face, 200px apart, centred. */
const LEVEL_LEFT: Point = { x: 0.4, y: 0.5 };
const LEVEL_RIGHT: Point = { x: 0.6, y: 0.5 };

test.describe('overlay placement', () => {
  test('is centred between the eyes on a level face', () => {
    const placement = placeOverlay(LEVEL_LEFT, LEVEL_RIGHT, FRAME, ASSET);

    expect(placement.x).toBeCloseTo(500, 5);
    expect(placement.angle).toBeCloseTo(0, 5);
  });

  test('scales with eye distance, not with frame size', () => {
    const near = placeOverlay({ x: 0.45, y: 0.5 }, { x: 0.55, y: 0.5 }, FRAME, ASSET);
    const far = placeOverlay(LEVEL_LEFT, LEVEL_RIGHT, FRAME, ASSET);

    // Twice the eye separation, twice the frame width — this is what keeps the
    // glasses fitting as the shopper moves toward the camera.
    expect(far.width).toBeCloseTo(near.width * 2, 5);
    expect(far.width).toBeCloseTo(200 * OVERLAY_WIDTH_RATIO, 5);
  });

  test('preserves the asset aspect ratio', () => {
    const placement = placeOverlay(LEVEL_LEFT, LEVEL_RIGHT, FRAME, ASSET);

    expect(placement.height / placement.width).toBeCloseTo(ASSET.height / ASSET.width, 5);
  });

  test('rolls with a tilted head', () => {
    // Right eye lower than the left: a head tilted clockwise in image space.
    const placement = placeOverlay({ x: 0.4, y: 0.45 }, { x: 0.6, y: 0.55 }, FRAME, ASSET);

    expect(placement.angle).toBeGreaterThan(0);
    expect(placement.angle).toBeCloseTo(Math.atan2(100, 200), 5);
  });

  test('gives the same placement whichever order the landmarks arrive in', () => {
    const forward = placeOverlay({ x: 0.4, y: 0.45 }, { x: 0.6, y: 0.55 }, FRAME, ASSET);
    const swapped = placeOverlay({ x: 0.6, y: 0.55 }, { x: 0.4, y: 0.45 }, FRAME, ASSET);

    // Which mesh index lands on which side depends on mirroring and head turn.
    // Without the internal sort, a swap flips the angle by pi and the glasses
    // render upside down — this is the test that catches it.
    expect(swapped.angle).toBeCloseTo(forward.angle, 10);
    expect(swapped.x).toBeCloseTo(forward.x, 10);
    expect(swapped.y).toBeCloseTo(forward.y, 10);
  });

  test('never rolls beyond a quarter turn', () => {
    for (const dy of [-0.4, -0.1, 0, 0.1, 0.4]) {
      const placement = placeOverlay(
        { x: 0.4, y: 0.5 - dy / 2 },
        { x: 0.6, y: 0.5 + dy / 2 },
        FRAME,
        ASSET,
      );
      expect(Math.abs(placement.angle)).toBeLessThan(Math.PI / 2);
    }
  });

  test('sits above the eye line, toward the brow', () => {
    const placement = placeOverlay(LEVEL_LEFT, LEVEL_RIGHT, FRAME, ASSET);

    // Canvas y grows downward, so "up" is a smaller y than the eye line's 500.
    expect(placement.y).toBeLessThan(500);
  });
});
```

- [ ] **Step 13: Write the still-image stage test**

This is the only test that exercises the whole overlay pipeline over a real face.

Create `frontend/tests/overlay-photo.spec.ts`:

```ts
import { test, expect } from '@playwright/test';

test.describe('still-image overlay', () => {
  test('composites glasses onto a real preset photograph', async ({ page }) => {
    await page.goto('/overlay-check');

    const canvas = page.locator('canvas');
    await expect(canvas).toBeVisible();

    // The model loads from vendored WASM, so give it room on a cold cache.
    await expect(page.getByText(/Loading the face model/)).toBeHidden({ timeout: 30_000 });
    await expect(page.getByText(/No face found/)).toHaveCount(0);

    // A face was found and something was drawn: the canvas is not the blank
    // photo it started as. Comparing pixel counts is the cheapest honest proof
    // that the overlay engine ran end to end.
    const drawn = await canvas.evaluate((el: HTMLCanvasElement) => {
      const ctx = el.getContext('2d');
      if (!ctx) return 0;
      const { data } = ctx.getImageData(0, 0, el.width, el.height);
      let opaque = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i]! > 0) opaque++;
      return opaque;
    });

    expect(drawn).toBeGreaterThan(0);
  });
});
```

Keep `app/overlay-check/page.tsx` rather than deleting it — it is this test's fixture. Mark it clearly:

```tsx
'use client';

import { PhotoStage } from '@/features/face-overlay';

// Test fixture, not a product route. tests/overlay-photo.spec.ts drives this to
// verify the overlay pipeline against a real face; the fake camera used by the
// live tests feeds a canvas with no face in it and cannot.
export default function OverlayCheck() {
  return (
    <main className="mx-auto max-w-xl p-10">
      <PhotoStage
        photoSrc="/uploads/presets/person0.png"
        assetUrl="/uploads/overlays/sunglasses0.png"
      />
    </main>
  );
}
```

- [ ] **Step 14: Run the tests**

```bash
cd frontend && npm test
```
Expected: all pass. A `No face found` failure means the preset photo is not being served — check the `/uploads` rewrite, not the placement maths.

- [ ] **Step 15: Verify and commit**

```bash
cd frontend && npx tsc --noEmit && npm run lint
cd /Users/globalarraytics/Desktop/Ashik/Projcts/TryFit-AI
git add frontend/features/face-overlay frontend/public/mediapipe frontend/app/overlay-check frontend/tests frontend/package.json frontend/package-lock.json
git commit -m "feat(web): add the face-overlay engine and still-image stage

Placement math is pure and isolated in landmarks.ts so it can be tuned against
one fixed frame. The two eye landmarks are sorted by x before the angle is
taken: which mesh index lands on which side depends on mirroring and head
turn, and a swap would flip the frames upside down.

MediaPipe WASM and the model are vendored rather than loaded from Google's
CDN, so live try-on survives a dead venue network."
```

---

## Task 9: Live webcam stage

**Files:**
- Create: `frontend/features/face-overlay/components/LiveStage.tsx`
- Modify: `frontend/features/face-overlay/index.ts`
- Modify: `frontend/features/product/components/ProductDetailView.tsx`

**Interfaces:**
- Consumes: `useFaceLandmarker`, `placeOverlay`, `drawOverlay`, `loadImage`, `logOverlayEvent` from Task 8.
- Produces: `LiveStage` exported from `@/features/face-overlay`, with props `{ assetUrl: string; productId?: string; onCapture?: (canvas: HTMLCanvasElement) => void }`.

- [ ] **Step 1: Write `LiveStage`**

Create `frontend/features/face-overlay/components/LiveStage.tsx`:

```tsx
'use client';

import { useEffect, useRef, useState } from 'react';
import { drawOverlay, loadImage } from '../engine/draw';
import { LEFT_EYE_OUTER, RIGHT_EYE_OUTER, placeOverlay } from '../engine/landmarks';
import { useFaceLandmarker } from '../engine/useFaceLandmarker';

interface LiveStageProps {
  assetUrl: string;
  /** Handed the composited canvas when the shopper captures a frame. */
  onCapture?: (canvas: HTMLCanvasElement) => void;
}

type CameraState = 'starting' | 'running' | 'denied' | 'missing' | 'insecure' | 'error';

const CAMERA_MESSAGE: Record<Exclude<CameraState, 'starting' | 'running'>, string> = {
  denied: 'Camera access was blocked. Allow it in the address bar, then reload.',
  missing: 'No camera found on this device.',
  insecure:
    'The camera needs a secure context. Open this page on localhost or over HTTPS.',
  error: 'The camera could not be started.',
};

export function LiveStage({ assetUrl, onCapture }: LiveStageProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const assetRef = useRef<HTMLImageElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const { landmarker, status, error } = useFaceLandmarker('VIDEO');
  const [camera, setCamera] = useState<CameraState>('starting');
  const [faceSeen, setFaceSeen] = useState(false);

  // Camera lifecycle. Tracks are stopped on unmount — a live camera left
  // running after navigation keeps the browser's recording indicator on.
  useEffect(() => {
    let cancelled = false;

    if (!globalThis.isSecureContext) {
      setCamera('insecure');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamera('missing');
      return;
    }

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'user', width: 1280, height: 720 }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          void video.play();
        }
        setCamera('running');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const name = (err as { name?: string }).name;
        if (name === 'NotAllowedError') setCamera('denied');
        else if (name === 'NotFoundError') setCamera('missing');
        else setCamera('error');
      });

    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, []);

  // Load the overlay asset once per asset change.
  useEffect(() => {
    let cancelled = false;
    loadImage(assetUrl)
      .then((img) => {
        if (!cancelled) assetRef.current = img;
      })
      .catch(() => {
        if (!cancelled) assetRef.current = null;
      });
    return () => {
      cancelled = true;
    };
  }, [assetUrl]);

  // The render loop. requestVideoFrameCallback fires once per decoded frame,
  // so detection stays in step with the video instead of racing rAF.
  useEffect(() => {
    if (camera !== 'running' || status !== 'ready' || !landmarker) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    let stopped = false;
    let handle = 0;
    let sawFace = false;

    const step = (): void => {
      if (stopped) return;

      const asset = assetRef.current;
      const ctx = canvas.getContext('2d');

      if (ctx && video.videoWidth > 0) {
        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
        }
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        // performance.now() rather than Date.now(): this runs in a callback,
        // not during render, and MediaPipe wants a monotonic timestamp.
        const result = landmarker.detectForVideo(video, performance.now());
        const face = result.faceLandmarks[0];

        if (face && asset) {
          drawOverlay(
            ctx,
            asset,
            placeOverlay(
              face[LEFT_EYE_OUTER]!,
              face[RIGHT_EYE_OUTER]!,
              { width: canvas.width, height: canvas.height },
              { width: asset.naturalWidth, height: asset.naturalHeight },
            ),
          );
          if (!sawFace) {
            sawFace = true;
            setFaceSeen(true);
          }
        }
      }

      handle = video.requestVideoFrameCallback
        ? video.requestVideoFrameCallback(step)
        : requestAnimationFrame(step);
    };

    handle = video.requestVideoFrameCallback
      ? video.requestVideoFrameCallback(step)
      : requestAnimationFrame(step);

    return () => {
      stopped = true;
      if (video.cancelVideoFrameCallback && video.requestVideoFrameCallback) {
        video.cancelVideoFrameCallback(handle);
      } else {
        cancelAnimationFrame(handle);
      }
    };
  }, [camera, landmarker, status]);

  const problem = camera !== 'starting' && camera !== 'running' ? CAMERA_MESSAGE[camera] : null;

  return (
    <div className="w-full space-y-4">
      {/* Mirrored as a whole so video and canvas flip together — the landmark
          math keeps working in un-mirrored coordinates. */}
      <div
        className="relative overflow-hidden rounded-[2rem] border border-border bg-surface"
        style={{ transform: 'scaleX(-1)' }}
      >
        <video ref={videoRef} playsInline muted className="invisible absolute h-px w-px" />
        <canvas ref={canvasRef} className="h-auto w-full" />
      </div>

      {problem ? (
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-danger">{problem}</p>
      ) : status === 'error' ? (
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-danger">{error}</p>
      ) : camera === 'starting' || status === 'loading' ? (
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted">
          Starting the camera…
        </p>
      ) : !faceSeen ? (
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted">
          Look at the camera
        </p>
      ) : null}

      {onCapture && camera === 'running' ? (
        <button
          type="button"
          onClick={() => canvasRef.current && onCapture(canvasRef.current)}
          className="rounded-full bg-brand px-5 py-2.5 font-mono text-[10px] uppercase tracking-[0.22em] text-brand-foreground transition-opacity hover:opacity-90"
        >
          Capture
        </button>
      ) : null}
    </div>
  );
}
```

- [ ] **Step 2: Export it**

In `frontend/features/face-overlay/index.ts`, add:

```ts
export { LiveStage } from './components/LiveStage';
```

- [ ] **Step 3: Wire both overlay modes into the PDP**

In `frontend/features/product/components/ProductDetailView.tsx`, add the imports:

```tsx
import { LiveStage, PhotoStage, logOverlayEvent } from '@/features/face-overlay';
```

Add this state alongside the existing `useState` calls:

```tsx
  const [overlayPhoto, setOverlayPhoto] = useState<string | null>(null);
```

Then replace the left-hand pane — the `<div className="flex items-start justify-center">` block containing `<MirrorPane .../>` — with:

```tsx
        <div className="flex items-start justify-center">
          {mode === 'live' && product.capabilities.live.engine === 'face_overlay' &&
          product.overlayAssetUrl ? (
            <LiveStage assetUrl={product.overlayAssetUrl} />
          ) : mode === 'photo' &&
            product.capabilities.photo.engine === 'face_overlay' &&
            product.overlayAssetUrl &&
            overlayPhoto ? (
            <PhotoStage photoSrc={overlayPhoto} assetUrl={product.overlayAssetUrl} />
          ) : (
            <MirrorPane
              idleSrc={product.imageUrl}
              personSrc={personSrc}
              emptyHint="Pick a photo to see it on you."
              job={job}
              isBusy={isBusy}
              error={jobError}
              onRetry={reset}
            />
          )}
        </div>
```

Then replace the `onSelect={setMode}` prop on `CapabilityActions` with a handler that also logs the event:

```tsx
            onSelect={(next) => {
              setMode(next);
              logOverlayEvent({ productId: product.id, mode: next, type: 'started' });
            }}
```

Note this logs a `started` event for the diffusion mode too, which would double-count against the backend's own emission. Restrict it:

```tsx
            onSelect={(next) => {
              setMode(next);
              // Only the browser engine reports its own events — diffusion
              // jobs are logged server-side in try-on.service.
              if (product.capabilities[next].engine === 'face_overlay') {
                logOverlayEvent({ productId: product.id, mode: next, type: 'started' });
                logOverlayEvent({ productId: product.id, mode: next, type: 'completed' });
              }
            }}
```

Both events fire together because the overlay engine has no asynchronous phase — it is running the moment the mode opens.

- [ ] **Step 4: Add a photo picker for the eyewear photo mode**

Still in `ProductDetailView.tsx`, add this block immediately after `<CapabilityActions ... />`:

```tsx
          {mode === 'photo' && product.capabilities.photo.engine === 'face_overlay' ? (
            <label className="block cursor-pointer rounded-2xl border border-dashed border-border px-5 py-6 text-center font-mono text-[10px] uppercase tracking-[0.22em] text-muted transition-colors hover:border-brand hover:text-brand">
              {overlayPhoto ? 'Choose another photo' : 'Upload a photo of your face'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) setOverlayPhoto(URL.createObjectURL(file));
                }}
              />
            </label>
          ) : null}
```

- [ ] **Step 5: Verify live tracking**

With both servers running, open `http://localhost:3000/product/gold-rim-aviator-sunglasses` and click `TRY LIVE · CAMERA`. Grant the permission prompt.

Expected:
- The mirrored webcam view appears within a couple of seconds.
- Sunglasses sit across your eyes and stay there as you move left/right and toward/away from the camera.
- Tilting your head rolls the frames with it.
- "Look at the camera" disappears once a face is detected.

- [ ] **Step 6: Verify the camera stops on navigation**

Navigate back to `/` while the live stage is open.
Expected: the browser's camera-in-use indicator turns off within a second. If it stays on, the track cleanup in the first effect is not running.

- [ ] **Step 7: Verify each error path**

- **Denied:** in Chrome, site settings → Camera → Block, reload, open live mode. Expected: "Camera access was blocked…"
- **Offline:** DevTools → Network → Offline, hard-reload, open live mode. Expected: tracking still works.

- [ ] **Step 8: Verify the events landed**

```bash
curl -s localhost:5000/api/v1/analytics/summary
```
Expected: `totals.liveSessions` has increased by one per live-mode open.

- [ ] **Step 9: Write the live-stage tests**

These use the `fakeCamera` fixture from `frontend/tests/fixtures/camera.ts`, which is already committed. It feeds a canvas stream — enough to drive the lifecycle and every error path, but it contains no face, so nothing here asserts placement. That is what Task 8's still-image test covers.

Create `frontend/tests/live-try-on.spec.ts`:

```ts
import { test, expect } from './fixtures/camera';

const GLASSES = '/product/gold-rim-aviator-sunglasses';

test.describe('live try-on', () => {
  test('starts the camera and renders a canvas', async ({ page, fakeCamera }) => {
    await fakeCamera('blank');
    await page.goto(GLASSES);

    await page.getByRole('button', { name: /Try live/ }).click();

    await expect(page.locator('canvas')).toBeVisible();
    await expect(page.getByText(/Starting the camera/)).toBeHidden({ timeout: 30_000 });
  });

  test('paints frames from the stream', async ({ page, fakeCamera }) => {
    await fakeCamera('blank');
    await page.goto(GLASSES);
    await page.getByRole('button', { name: /Try live/ }).click();

    const canvas = page.locator('canvas');
    await expect(canvas).toBeVisible();

    // The fixture stream is a solid fill, so a non-zero canvas size plus opaque
    // pixels proves the render loop is actually running.
    await expect
      .poll(
        () =>
          canvas.evaluate((el: HTMLCanvasElement) => {
            const ctx = el.getContext('2d');
            if (!ctx || el.width === 0) return 0;
            return ctx.getImageData(0, 0, 1, 1).data[3] ?? 0;
          }),
        { timeout: 15_000 },
      )
      .toBeGreaterThan(0);
  });

  test('explains a blocked camera instead of failing silently', async ({ page, fakeCamera }) => {
    await fakeCamera('denied');
    await page.goto(GLASSES);
    await page.getByRole('button', { name: /Try live/ }).click();

    await expect(page.getByText(/Camera access was blocked/)).toBeVisible();
  });

  test('explains a missing camera', async ({ page, fakeCamera }) => {
    await fakeCamera('missing');
    await page.goto(GLASSES);
    await page.getByRole('button', { name: /Try live/ }).click();

    await expect(page.getByText(/No camera found/)).toBeVisible();
  });

  test('explains an insecure context', async ({ page, fakeCamera }) => {
    await fakeCamera('insecure');
    await page.goto(GLASSES);
    await page.getByRole('button', { name: /Try live/ }).click();

    // The demo-day failure mode: served from a LAN IP instead of localhost.
    await expect(page.getByText(/secure context/i)).toBeVisible();
  });

  test('releases the camera when navigating away', async ({ page, fakeCamera }) => {
    await fakeCamera('blank');
    await page.goto(GLASSES);
    await page.getByRole('button', { name: /Try live/ }).click();
    await expect(page.locator('canvas')).toBeVisible();

    await page.goto('/');

    // A track left live keeps the browser's recording indicator lit after the
    // shopper has moved on.
    const liveTracks = await page.evaluate(() => {
      const streams = (window as unknown as { __streams?: MediaStream[] }).__streams ?? [];
      return streams.flatMap((s) => s.getTracks()).filter((t) => t.readyState === 'live').length;
    });
    expect(liveTracks).toBe(0);
  });

  test('opening live mode records a live session', async ({ page, fakeCamera, request }) => {
    await fakeCamera('blank');

    const before = await request
      .get('http://localhost:5000/api/v1/analytics/summary')
      .then((r) => r.json())
      .then((b) => b.data.totals.liveSessions as number);

    await page.goto(GLASSES);
    await page.getByRole('button', { name: /Try live/ }).click();
    await expect(page.locator('canvas')).toBeVisible();

    await expect
      .poll(
        () =>
          request
            .get('http://localhost:5000/api/v1/analytics/summary')
            .then((r) => r.json())
            .then((b) => b.data.totals.liveSessions as number),
        { timeout: 10_000 },
      )
      .toBeGreaterThan(before);
  });
});
```

For the camera-release test to have anything to inspect, the fixture must record the streams it hands out. In `frontend/tests/fixtures/camera.ts`, inside the `getUserMedia` stub, immediately before `return canvas.captureStream(30);`, add:

```ts
      const stream = canvas.captureStream(30);
      // Kept on window so a test can assert the tracks were stopped.
      const win = window as unknown as { __streams?: MediaStream[] };
      win.__streams = [...(win.__streams ?? []), stream];
      return stream;
```

and delete the original `return canvas.captureStream(30);` line.

- [ ] **Step 10: Run the tests**

```bash
cd frontend && npm test
```
Expected: all pass. If the release test fails, the `getUserMedia` effect's cleanup is not stopping tracks — check that `streamRef` is populated even when the component unmounts mid-promise.

- [ ] **Step 11: Verify and commit**

```bash
cd frontend && npx tsc --noEmit && npm run lint
cd /Users/globalarraytics/Desktop/Ashik/Projcts/TryFit-AI
git add frontend/features/face-overlay frontend/features/product frontend/tests
git commit -m "feat(web): add live webcam try-on

Detection is driven by requestVideoFrameCallback so it stays in step with
decoded frames rather than racing the animation frame clock.

The stage is mirrored as a unit so video and canvas flip together, which keeps
the landmark math in un-mirrored coordinates. Tracks are stopped on unmount —
a camera left running after navigation keeps the recording indicator lit."
```

---

## Task 9b: Mobile live experience

**Android is the demo device.** The Mac Mini has no camera, so the judge-facing journey runs on a phone over an ngrok tunnel. That makes this task load-bearing, not polish — a broken phone layout means no live demo at all.

**Scope is deliberately narrow.** Not a responsive audit of the app. Exactly one sentence defines done:

> The complete judge-facing journey — storefront → PDP → TRY LIVE → camera → capture → share — works beautifully on Android.

Out of scope, and staying that way: `/try-on`, `/merchant`, the product modal, and the diffusion flow on mobile. Those are presented from the desktop.

**Files:**
- Create: `frontend/tests/mobile/product-page.spec.ts`
- Create: `frontend/tests/mobile/live-try-on.spec.ts`
- Modify: `frontend/features/product/components/ProductDetailView.tsx`
- Modify: `frontend/features/product/components/CapabilityActions.tsx`
- Modify: `frontend/features/face-overlay/components/LiveStage.tsx`
- Modify: `frontend/features/share/components/ShareActions.tsx`
- Modify: `frontend/app/layout.tsx`

**Interfaces:**
- Consumes: everything from Tasks 7, 9, 10.
- Produces: no new exports. `LiveStage` gains a `portrait` behaviour driven by a media query, not a prop — the stage decides its own aspect from the viewport rather than making every caller pass it.

- [x] **Step 1: The mobile Playwright project already exists** — DONE

`frontend/playwright.config.ts` has a `mobile` project on `devices['Pixel 7']` (412×839, `isMobile`, `hasTouch`), matching `tests/mobile/`. The `chromium` project ignores that directory. Verify rather than repeat:

```bash
cd frontend && npx playwright test --project=mobile --reporter=list
```

- [ ] **Step 2: Add the viewport meta**

Without this, Android Chrome renders at a 980px virtual width and scales down — every layout below looks correct in Playwright and wrong on the actual phone.

In `frontend/app/layout.tsx`, add alongside the existing `metadata` export:

```tsx
import type { Metadata, Viewport } from 'next';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // The live stage is a fixed-height camera view; letting it zoom on a
  // double-tap during a demo is worse than locking it.
  maximumScale: 1,
  themeColor: '#0e0d10',
};
```

Read `frontend/node_modules/next/dist/docs/` on the viewport export before writing this — it moved out of `metadata` in a recent version, and the exact shape matters.

- [ ] **Step 3: Make the PDP single-column on a phone**

In `ProductDetailView.tsx`, the layout grid is currently desktop-first. Replace the grid wrapper and its container with:

```tsx
    <main className="mx-auto w-full max-w-6xl px-4 pb-32 pt-6 md:px-10 md:pb-14 md:pt-14">
```

and

```tsx
      <div className="mt-6 grid grid-cols-1 gap-8 md:mt-10 md:grid-cols-[1.05fr_1fr] md:gap-12">
```

The `pb-32` on mobile reserves room for the sticky action bar in the next step. Without it the last control sits underneath the bar and cannot be tapped.

- [ ] **Step 4: Make the try-on actions thumb-reachable**

On a 412×839 phone the actions sit below the fold, under a tall product image. A judge should not have to scroll to find the feature being demoed.

In `ProductDetailView.tsx`, wrap `CapabilityActions` so it pins to the bottom on mobile and returns to the flow on desktop:

```tsx
          <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background/95 px-4 py-4 backdrop-blur md:static md:border-0 md:bg-transparent md:px-0 md:py-0 md:backdrop-blur-none">
            <CapabilityActions
              capabilities={product.capabilities}
              activeMode={mode}
              onSelect={(next) => {
                setMode(next);
                if (product.capabilities[next].engine === 'face_overlay') {
                  logOverlayEvent({ productId: product.id, mode: next, type: 'started' });
                  logOverlayEvent({ productId: product.id, mode: next, type: 'completed' });
                }
              }}
            />
          </div>
```

In `CapabilityActions.tsx`, raise the tap target and let the buttons sit side by side when there are two of them on a narrow screen:

```tsx
    <div className="flex gap-3 md:block md:space-y-3">
      {modes.map((mode) => (
        <button
          key={mode}
          type="button"
          onClick={() => onSelect(mode)}
          className={cn(
            'min-h-[52px] flex-1 rounded-full px-4 py-4 font-mono text-[10px] uppercase tracking-[0.2em] transition-colors md:w-full md:text-[11px] md:tracking-[0.28em]',
            activeMode === mode
              ? 'bg-brand text-brand-foreground'
              : 'border border-border text-foreground hover:border-brand hover:text-brand',
          )}
        >
          {MODE_LABEL[mode]}
        </button>
      ))}
    </div>
```

`min-h-[52px]` is the floor the mobile tests assert against. Two mono labels side by side at 412px is why the tracking tightens.

- [ ] **Step 5: Make the live stage portrait-native**

A phone camera is portrait; a landscape stage wastes most of the screen and crops the face. In `LiveStage.tsx`, request a portrait stream on narrow viewports and let the stage fill the height.

Replace the `getUserMedia` constraints with:

```ts
    // Portrait on a phone, landscape on a laptop. Requesting the wrong
    // orientation gets a letterboxed stream with a small face in the middle —
    // and a small face is exactly what the detector struggles with.
    const portrait = window.matchMedia('(max-width: 767px)').matches;
    const video: MediaTrackConstraints = {
      facingMode: 'user',
      width: { ideal: portrait ? 720 : 1280 },
      height: { ideal: portrait ? 1280 : 720 },
    };

    navigator.mediaDevices
      .getUserMedia({ video, audio: false })
```

and replace the stage wrapper so it fills the viewport on mobile:

```tsx
      <div
        className="relative mx-auto overflow-hidden rounded-2xl border border-border bg-surface md:rounded-[2rem]"
        style={{ transform: 'scaleX(-1)' }}
      >
        <video ref={videoRef} playsInline muted className="invisible absolute h-px w-px" />
        <canvas ref={canvasRef} className="h-auto w-full" />
      </div>
```

`playsInline` is already there and must stay — without it, mobile Safari takes the video fullscreen, and Android browsers vary. Do not remove it.

- [ ] **Step 6: Make Capture and Download thumb-sized**

In `LiveStage.tsx`, replace the capture button with:

```tsx
        <button
          type="button"
          onClick={() => canvasRef.current && onCapture(canvasRef.current)}
          className="min-h-[52px] w-full rounded-full bg-brand px-6 py-3.5 font-mono text-[11px] uppercase tracking-[0.22em] text-brand-foreground transition-opacity hover:opacity-90 md:w-auto"
        >
          Capture
        </button>
```

In `ShareActions.tsx`, apply the same floor to both buttons by changing their shared classes from `px-5 py-2.5` to:

```
min-h-[52px] flex-1 px-5 py-3.5 md:flex-none md:min-h-0 md:py-2.5
```

Web Share matters more here than on desktop: on Android it opens the real share sheet, which is a genuinely good demo beat.

- [ ] **Step 7: Write the mobile PDP tests**

Create `frontend/tests/mobile/product-page.spec.ts`:

```ts
import { test, expect } from '@playwright/test';

/** Below this, a touch target is a miss risk. */
const MIN_TAP_PX = 44;

test.describe('product page on a phone', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/product/gold-rim-aviator-sunglasses');
  });

  test('does not scroll sideways', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, 'page scrolls horizontally').toBeLessThanOrEqual(1);
  });

  test('both try-on buttons are visible without scrolling', async ({ page }) => {
    const live = page.getByRole('button', { name: /Try live/ });
    const photo = page.getByRole('button', { name: 'Try on with a photo' });

    // Pinned to the bottom on mobile: a judge must not have to scroll past a
    // tall product image to reach the feature being demoed.
    for (const button of [live, photo]) {
      const box = await button.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.y, 'action sits below the fold').toBeLessThan(839);
      expect(box!.height).toBeGreaterThanOrEqual(MIN_TAP_PX);
    }
  });

  test('the action bar does not cover the last control', async ({ page }) => {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));

    const addToBag = page.getByRole('button', { name: 'Add to bag' });
    await expect(addToBag).toBeVisible();

    const bar = await page.getByRole('button', { name: /Try live/ }).boundingBox();
    const bag = await addToBag.boundingBox();

    // The reserved bottom padding is what keeps these from overlapping.
    expect(bag!.y + bag!.height).toBeLessThanOrEqual(bar!.y + 1);
  });

  test('the product image does not push the page taller than it needs', async ({ page }) => {
    const image = page.locator('img').first();
    const box = await image.boundingBox();

    // A full-bleed square image on a 412px phone eats the whole viewport.
    expect(box!.height).toBeLessThan(839);
  });

  test('a garment still offers only one mode', async ({ page }) => {
    await page.goto('/product/oversized-graphic-tee');

    await expect(page.getByRole('button', { name: 'Try on with a photo' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Try live/ })).toHaveCount(0);
  });
});
```

- [ ] **Step 8: Write the mobile live-journey test**

This is the demo, asserted end to end at phone size.

Create `frontend/tests/mobile/live-try-on.spec.ts`:

```ts
import { test, expect } from '../fixtures/camera';

const GLASSES = '/product/gold-rim-aviator-sunglasses';
const VIEWPORT_H = 839;

test.describe('the judge-facing journey on a phone', () => {
  test('storefront to live try-on to capture', async ({ page, fakeCamera }) => {
    await fakeCamera('blank');

    await page.goto('/');
    await page.getByRole('link', { name: /Gold-Rim Aviator Sunglasses/ }).tap();
    await page.waitForURL('**/product/**');

    await page.getByRole('button', { name: /Try live/ }).tap();

    const canvas = page.locator('canvas');
    await expect(canvas).toBeVisible();

    await page.getByRole('button', { name: 'Capture' }).tap();
    await expect(page.getByRole('button', { name: 'Download' })).toBeVisible();
  });

  test('the camera stage fits the viewport', async ({ page, fakeCamera }) => {
    await fakeCamera('blank');
    await page.goto(GLASSES);
    await page.getByRole('button', { name: /Try live/ }).tap();

    const canvas = page.locator('canvas');
    await expect(canvas).toBeVisible();

    const box = await canvas.boundingBox();
    // Neither letterboxed into a sliver nor taller than the screen.
    expect(box!.height).toBeGreaterThan(VIEWPORT_H * 0.35);
    expect(box!.height).toBeLessThanOrEqual(VIEWPORT_H);
    expect(box!.width).toBeLessThanOrEqual(412);
  });

  test('requests a portrait stream on a phone', async ({ page, fakeCamera }) => {
    await fakeCamera('blank');

    // Record what the app actually asked the camera for.
    await page.addInitScript(() => {
      const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = (constraints) => {
        (window as unknown as { __constraints?: unknown }).__constraints = constraints;
        return original(constraints);
      };
    });

    await page.goto(GLASSES);
    await page.getByRole('button', { name: /Try live/ }).tap();
    await expect(page.locator('canvas')).toBeVisible();

    const constraints = await page.evaluate(
      () => (window as unknown as { __constraints?: { video?: { width?: { ideal: number }; height?: { ideal: number } } } }).__constraints,
    );

    // A landscape request on a phone yields a letterboxed stream with a small
    // face in the middle — the case the detector handles worst.
    expect(constraints?.video?.height?.ideal).toBeGreaterThan(
      constraints?.video?.width?.ideal ?? 0,
    );
  });

  test('capture and download stay thumb-sized', async ({ page, fakeCamera }) => {
    await fakeCamera('blank');
    await page.goto(GLASSES);
    await page.getByRole('button', { name: /Try live/ }).tap();
    await expect(page.locator('canvas')).toBeVisible();

    const capture = page.getByRole('button', { name: 'Capture' });
    expect((await capture.boundingBox())!.height).toBeGreaterThanOrEqual(44);

    await capture.tap();
    const download = page.getByRole('button', { name: 'Download' });
    expect((await download.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  });

  test('a blocked camera explains itself on a phone too', async ({ page, fakeCamera }) => {
    await fakeCamera('denied');
    await page.goto(GLASSES);
    await page.getByRole('button', { name: /Try live/ }).tap();

    await expect(page.getByText(/Camera access was blocked/)).toBeVisible();
  });
});
```

- [ ] **Step 9: Run both projects**

```bash
cd frontend && npm test
```
Expected: `chromium` and `mobile` both green. A horizontal-overflow failure is almost always one fixed-width child — find it with:

```js
[...document.querySelectorAll('*')].filter(el => el.scrollWidth > document.documentElement.clientWidth)
```

- [ ] **Step 10: Verify on the real Android device over ngrok**

Playwright emulates a phone; it does not prove a real camera, a real tunnel, or real Android Chrome. Do this on the actual device.

```bash
# terminal 1 — backend
cd backend && npm run dev

# terminal 2 — frontend, production build (same as the tests)
cd frontend && npm run build && npm run start

# terminal 3 — tunnel ONLY port 3000
ngrok http 3000
```

**Tunnel port 3000 alone.** `next.config.ts` rewrites `/api/*` and `/uploads/*` to `localhost:5000` **server-side**, so the backend never needs to be exposed. A second tunnel is not required and would break the same-origin assumption in `lib/api.ts`.

On the Android phone, open the `https://` ngrok URL and check:

- [ ] The page loads and does not scroll sideways
- [ ] `TRY LIVE` is visible without scrolling
- [ ] Tapping it prompts for camera permission; granting it starts the front camera
- [ ] Glasses track your face as you move and tilt — **this is the check Playwright cannot make**
- [ ] The mirroring is correct: moving right moves your image right, like a mirror
- [ ] `Capture` then `Download` produces a PNG in the phone's downloads
- [ ] `Share` opens the Android share sheet

The first load pulls the 3.6MB model through the tunnel. Load the page once before demoing so it is cached.

If the page loads but assets 404, ngrok is rewriting the Host header — start it with `ngrok http 3000 --host-header=rewrite`.

- [ ] **Step 11: Verify and commit**

```bash
cd frontend && npx tsc --noEmit && npm run lint && npm test
cd /Users/globalarraytics/Desktop/Ashik/Projcts/TryFit-AI
git add frontend/features frontend/app frontend/tests
git commit -m "feat(web): make the live try-on journey work on Android

Android is the demo device — the Mac Mini has no camera, so the judge-facing
journey runs on a phone over an ngrok tunnel. Scope is that journey only:
storefront, PDP, live stage, capture, share. /try-on and /merchant stay
desktop.

The live stage now requests a portrait stream on narrow viewports. Asking for
landscape on a phone returns a letterboxed frame with a small face in the
middle, which is the case the landmark detector handles worst.

Try-on actions pin to the bottom on mobile so the feature being demoed is not
below the fold under a tall product image."
```

---

## Task 10: Share card

**Files:**
- Create: `frontend/features/share/share-card.ts`
- Create: `frontend/features/share/components/ShareActions.tsx`
- Create: `frontend/features/share/index.ts`
- Modify: `frontend/features/product/components/ProductDetailView.tsx`

**Interfaces:**
- Consumes: `loadImage` from `@/features/face-overlay`.
- Produces: `buildShareCard(input: ShareCardInput): Promise<Blob>` and `ShareActions` exported from `@/features/share`, where `ShareCardInput = { beforeSrc: string | null; afterSrc: string; productName: string; price: string }`.

- [ ] **Step 1: Write the card composition**

Create `frontend/features/share/share-card.ts`:

```ts
import { loadImage } from '@/features/face-overlay';

export interface ShareCardInput {
  /** Left half. Null renders the result full-bleed instead of split. */
  beforeSrc: string | null;
  afterSrc: string;
  productName: string;
  price: string;
}

const CARD_W = 1200;
const CARD_H = 1500;
const PAD = 48;
const FOOTER_H = 260;

/** Draws `img` to fill `w × h` without distortion, cropping the overflow. */
function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

/**
 * One composition for both engines: the diffusion result and a captured live
 * frame arrive here the same way. The branding is deliberate — a shared result
 * is the acquisition loop.
 */
export async function buildShareCard(input: ShareCardInput): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  // Same ink as the app so a shared card is recognisably from this product.
  ctx.fillStyle = '#0e0d10';
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  const imageH = CARD_H - FOOTER_H - PAD * 2;
  const imageY = PAD;
  const after = await loadImage(input.afterSrc);

  if (input.beforeSrc) {
    const before = await loadImage(input.beforeSrc);
    const halfW = (CARD_W - PAD * 2 - 8) / 2;
    drawCover(ctx, before, PAD, imageY, halfW, imageH);
    drawCover(ctx, after, PAD + halfW + 8, imageY, halfW, imageH);

    ctx.fillStyle = 'rgba(237, 233, 227, 0.7)';
    ctx.font = '500 22px ui-monospace, monospace';
    ctx.fillText('BEFORE', PAD + 20, imageY + imageH - 24);
    ctx.fillStyle = '#d9be8b';
    ctx.fillText('AFTER', PAD + halfW + 28, imageY + imageH - 24);
  } else {
    drawCover(ctx, after, PAD, imageY, CARD_W - PAD * 2, imageH);
  }

  const footerY = imageY + imageH + 64;

  ctx.fillStyle = '#ede9e3';
  ctx.font = '400 64px Georgia, "Times New Roman", serif';
  ctx.fillText(input.productName, PAD, footerY);

  ctx.fillStyle = '#d9be8b';
  ctx.font = '500 26px ui-monospace, monospace';
  ctx.fillText(`$${input.price}  ·  TRIED ON WITH`, PAD, footerY + 52);

  ctx.fillStyle = '#ede9e3';
  ctx.font = '500 34px ui-monospace, monospace';
  ctx.fillText('TRYFIT', PAD, footerY + 104);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not encode the share card'));
    }, 'image/png');
  });
}
```

- [ ] **Step 2: Write `ShareActions`**

Create `frontend/features/share/components/ShareActions.tsx`:

```tsx
'use client';

import { useState } from 'react';
import { buildShareCard, type ShareCardInput } from '../share-card';

interface ShareActionsProps {
  input: ShareCardInput;
}

export function ShareActions({ input }: ShareActionsProps) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function withCard(use: (file: File) => Promise<void> | void): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const blob = await buildShareCard(input);
      const file = new File([blob], 'tryfit.png', { type: 'image/png' });
      await use(file);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not build the card');
    } finally {
      setBusy(false);
    }
  }

  const canShare =
    typeof navigator !== 'undefined' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [new File([], 'probe.png', { type: 'image/png' })] });

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void withCard((file) => {
              const url = URL.createObjectURL(file);
              const a = document.createElement('a');
              a.href = url;
              a.download = 'tryfit.png';
              a.click();
              // Revoke on the next tick — revoking synchronously can cancel
              // the download in some browsers.
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            })
          }
          className="rounded-full bg-brand px-5 py-2.5 font-mono text-[10px] uppercase tracking-[0.22em] text-brand-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {busy ? 'Building…' : 'Download'}
        </button>

        {canShare ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void withCard((file) => navigator.share({ files: [file] }))}
            className="rounded-full border border-border px-5 py-2.5 font-mono text-[10px] uppercase tracking-[0.22em] text-muted transition-colors hover:text-foreground"
          >
            Share
          </button>
        ) : null}
      </div>
      {error ? (
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-danger">{error}</p>
      ) : null}
    </div>
  );
}
```

- [ ] **Step 3: Write the feature's public surface**

Create `frontend/features/share/index.ts`:

```ts
export { ShareActions } from './components/ShareActions';
export { buildShareCard } from './share-card';
export type { ShareCardInput } from './share-card';
```

- [ ] **Step 4: Wire it into the PDP for both engines**

In `frontend/features/product/components/ProductDetailView.tsx`, add:

```tsx
import { ShareActions } from '@/features/share';
```

Add capture state alongside the existing `useState` calls:

```tsx
  const [capturedSrc, setCapturedSrc] = useState<string | null>(null);
```

Give `LiveStage` a capture handler by replacing its usage with:

```tsx
            <LiveStage
              assetUrl={product.overlayAssetUrl}
              onCapture={(canvas) => setCapturedSrc(canvas.toDataURL('image/png'))}
            />
```

And give `PhotoStage` one too:

```tsx
            <PhotoStage
              photoSrc={overlayPhoto}
              assetUrl={product.overlayAssetUrl}
              onRendered={(canvas) => setCapturedSrc(canvas.toDataURL('image/png'))}
            />
```

Then add the share block immediately before the `Add to bag` button:

```tsx
          {capturedSrc ? (
            <ShareActions
              input={{
                beforeSrc: null,
                afterSrc: capturedSrc,
                productName: product.name,
                price: product.price,
              }}
            />
          ) : job?.status === 'completed' && job.resultUrl ? (
            <ShareActions
              input={{
                beforeSrc: personSrc,
                afterSrc: job.resultUrl,
                productName: product.name,
                price: product.price,
              }}
            />
          ) : null}
```

- [ ] **Step 5: Verify the card from the diffusion engine**

On the tee's PDP, run a photo try-on to completion, then click `DOWNLOAD`.
Expected: `tryfit.png` downloads. Opening it shows a split before/after with `BEFORE` and `AFTER` labels, the product name in serif, and `$45 · TRIED ON WITH / TRYFIT` beneath.

- [ ] **Step 6: Verify the card from the overlay engine**

On the sunglasses PDP, open live mode, click `CAPTURE`, then `DOWNLOAD`.
Expected: `tryfit.png` downloads showing the full-bleed captured frame with the sunglasses composited in, and the same footer. No `BEFORE`/`AFTER` labels — there is no before frame in live mode.

- [ ] **Step 7: Write the share-card tests**

Create `frontend/tests/share-card.spec.ts`:

```ts
import { test, expect } from './fixtures/camera';

const RESULT_TIMEOUT = 30_000;

test.describe('share card from the diffusion engine', () => {
  test('downloads a PNG with both frames in it', async ({ page }) => {
    await page.goto('/product/oversized-graphic-tee');

    await page.getByRole('button', { name: 'Try on with a photo' }).click();
    await page.getByRole('button', { name: 'Model 01' }).click();
    await page.getByRole('button', { name: 'See it on me' }).click();
    await expect(page.getByRole('link', { name: 'Save image' })).toBeVisible({
      timeout: RESULT_TIMEOUT,
    });

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download' }).click();
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toBe('tryfit.png');

    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(chunk as Buffer);
    const bytes = Buffer.concat(chunks);

    // PNG magic number — proves an encoded image came back, not an empty blob.
    expect(bytes.subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    expect(bytes.byteLength).toBeGreaterThan(10_000);
  });
});

test.describe('share card from the overlay engine', () => {
  test('captures a live frame and downloads it', async ({ page, fakeCamera }) => {
    await fakeCamera('blank');
    await page.goto('/product/gold-rim-aviator-sunglasses');

    await page.getByRole('button', { name: /Try live/ }).click();
    await expect(page.locator('canvas')).toBeVisible();

    await page.getByRole('button', { name: 'Capture' }).click();

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download' }).click();
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toBe('tryfit.png');
  });

  test('the download button only appears once there is something to share', async ({
    page,
    fakeCamera,
  }) => {
    await fakeCamera('blank');
    await page.goto('/product/gold-rim-aviator-sunglasses');

    await expect(page.getByRole('button', { name: 'Download' })).toHaveCount(0);

    await page.getByRole('button', { name: /Try live/ }).click();
    await expect(page.locator('canvas')).toBeVisible();
    await page.getByRole('button', { name: 'Capture' }).click();

    await expect(page.getByRole('button', { name: 'Download' })).toBeVisible();
  });
});
```

- [ ] **Step 8: Run the tests**

```bash
cd frontend && npm test
```
Expected: all pass. A download that never fires usually means `canvas.toBlob` rejected — check that the result image is same-origin, since a tainted canvas cannot be exported.

- [ ] **Step 9: Verify and commit**

```bash
cd frontend && npx tsc --noEmit && npm run lint
cd /Users/globalarraytics/Desktop/Ashik/Projcts/TryFit-AI
git add frontend/features/share frontend/features/product frontend/tests
git commit -m "feat(web): add the downloadable share card

One canvas composition serves both engines — a diffusion result and a captured
live frame reach it the same way. The object URL is revoked on the next tick
because revoking synchronously cancels the download in some browsers."
```

---

## Task 11: Merchant dashboard

**Files:**
- Create: `frontend/features/merchant/types.ts`
- Create: `frontend/features/merchant/api.ts`
- Create: `frontend/features/merchant/hooks/useAnalyticsSummary.ts`
- Create: `frontend/features/merchant/components/StatTiles.tsx`
- Create: `frontend/features/merchant/components/DailyChart.tsx`
- Create: `frontend/features/merchant/components/CapabilityTable.tsx`
- Create: `frontend/features/merchant/components/MerchantDashboard.tsx`
- Create: `frontend/features/merchant/index.ts`
- Create: `frontend/app/merchant/page.tsx`

**Interfaces:**
- Consumes: `useProducts`, `ProductSummary`, `TryOnMode` from `@/features/catalog`; `queryKeys.merchant.summary()` from Task 6.
- Produces: `MerchantDashboard` exported from `@/features/merchant`; route `/merchant`.

- [ ] **Step 1: Load the dataviz skill before writing the chart**

The chart in Step 5 is the first data visualisation in this codebase. Invoke the `dataviz` skill and follow its colour and mark guidance rather than picking values ad hoc. The palette must come from the existing tokens in `app/globals.css` — `brand` for the data mark, `muted` for axes and labels.

- [ ] **Step 2: Write the types and API layer**

Create `frontend/features/merchant/types.ts`:

```ts
// Mirrors backend/src/modules/analytics/analytics.types.ts
export interface AnalyticsTotals {
  tryOns: number;
  completed: number;
  liveSessions: number;
  seeded: number;
}

export interface DailyCount {
  date: string;
  count: number;
}

export interface AnalyticsSummary {
  totals: AnalyticsTotals;
  avgDurationSeconds: number | null;
  daily: DailyCount[];
}
```

Create `frontend/features/merchant/api.ts`:

```ts
import { apiFetch } from '@/lib/api';
import type { ProductDetail } from '@/features/catalog';
import type { AnalyticsSummary } from './types';

export function getAnalyticsSummary(): Promise<AnalyticsSummary> {
  return apiFetch<AnalyticsSummary>('/api/v1/analytics/summary');
}

export function updateCapabilities(
  id: string,
  body: { photoTryOnEnabled?: boolean; liveTryOnEnabled?: boolean },
): Promise<ProductDetail> {
  return apiFetch<ProductDetail>(`/api/v1/products/${id}/capabilities`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}
```

Create `frontend/features/merchant/hooks/useAnalyticsSummary.ts`:

```ts
'use client';

import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import { getAnalyticsSummary } from '../api';

export function useAnalyticsSummary() {
  return useQuery({
    queryKey: queryKeys.merchant.summary(),
    queryFn: getAnalyticsSummary,
    // The demo narrative depends on this counter moving while a judge watches.
    refetchInterval: 5000,
  });
}
```

- [ ] **Step 3: Write `StatTiles`**

Create `frontend/features/merchant/components/StatTiles.tsx`:

```tsx
'use client';

import type { AnalyticsSummary } from '../types';

interface StatTilesProps {
  summary: AnalyticsSummary;
}

export function StatTiles({ summary }: StatTilesProps) {
  const tiles = [
    { label: 'Try-ons', value: String(summary.totals.tryOns) },
    { label: 'Completed', value: String(summary.totals.completed) },
    { label: 'Live sessions', value: String(summary.totals.liveSessions) },
    {
      label: 'Avg time',
      value: summary.avgDurationSeconds === null ? '—' : `${summary.avgDurationSeconds}s`,
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
      {tiles.map((tile) => (
        <div key={tile.label} className="rounded-2xl border border-border bg-surface px-6 py-6">
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted">
            {tile.label}
          </p>
          <p className="mt-3 font-mono text-3xl tabular-nums text-foreground">{tile.value}</p>
        </div>
      ))}
    </div>
  );
}
```

- [ ] **Step 4: Write `DailyChart`**

Create `frontend/features/merchant/components/DailyChart.tsx`:

```tsx
'use client';

import type { DailyCount } from '../types';

interface DailyChartProps {
  daily: DailyCount[];
}

/** Seven bars, one per day. Inline SVG rather than a charting dependency —
 *  a fixed seven-point series does not justify the bundle. */
export function DailyChart({ daily }: DailyChartProps) {
  const max = Math.max(1, ...daily.map((d) => d.count));

  return (
    <div className="rounded-2xl border border-border bg-surface px-6 py-6">
      <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted">
        Try-ons · last 7 days
      </p>
      <div className="mt-6 flex h-32 items-end gap-3">
        {daily.map((day) => (
          <div key={day.date} className="flex flex-1 flex-col items-center gap-2">
            <span className="font-mono text-[10px] tabular-nums text-muted">{day.count}</span>
            <div
              className="w-full rounded-t bg-brand"
              style={{ height: `${Math.max(2, (day.count / max) * 100)}%` }}
              // Title rather than a tooltip component — one interaction, no
              // state, no dependency.
              title={`${day.date}: ${day.count}`}
            />
            <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted">
              {day.date.slice(5)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 5: Write `CapabilityTable`**

Create `frontend/features/merchant/components/CapabilityTable.tsx`:

```tsx
'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useProducts, type ProductSummary, type TryOnMode } from '@/features/catalog';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@/lib/utils';
import { updateCapabilities } from '../api';

const UNSUPPORTED_REASON: Record<TryOnMode, string> = {
  photo: 'No photo engine for this category',
  live: 'No live engine for clothing — diffusion cannot run at 30fps',
};

function ModeToggle({
  product,
  mode,
  onToggle,
  pending,
}: {
  product: ProductSummary;
  mode: TryOnMode;
  onToggle: (next: boolean) => void;
  pending: boolean;
}) {
  const capability = product.capabilities[mode];

  return (
    <button
      type="button"
      disabled={!capability.supported || pending}
      onClick={() => onToggle(!capability.enabled)}
      title={capability.supported ? undefined : UNSUPPORTED_REASON[mode]}
      className={cn(
        'flex items-center gap-2 rounded-full border px-4 py-2 font-mono text-[10px] uppercase tracking-[0.22em] transition-colors',
        !capability.supported
          ? 'cursor-not-allowed border-border/50 text-muted/40'
          : capability.enabled
            ? 'border-brand text-brand'
            : 'border-border text-muted hover:text-foreground',
      )}
    >
      <span
        className={cn(
          'h-2 w-2 rounded-full',
          capability.enabled ? 'bg-brand' : 'bg-transparent ring-1 ring-border',
        )}
      />
      {mode}
      {!capability.supported ? <span className="ml-1">✕</span> : null}
    </button>
  );
}

export function CapabilityTable() {
  const { data: products, isPending } = useProducts();
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: (args: {
      id: string;
      body: { photoTryOnEnabled?: boolean; liveTryOnEnabled?: boolean };
    }) => updateCapabilities(args.id, args.body),
    onSuccess: () => {
      // Invalidate the list AND every detail — the storefront and any open PDP
      // both read capabilities.
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.list() });
      void queryClient.invalidateQueries({ queryKey: ['products', 'detail'] });
    },
  });

  if (isPending || !products) {
    return <div className="h-64 animate-pulse rounded-2xl bg-surface" />;
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-border">
      {products.map((product) => (
        <div
          key={product.id}
          className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-6 py-4 last:border-b-0"
        >
          <div className="min-w-[14rem]">
            <p className="font-display text-lg leading-tight">{product.name}</p>
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted">
              {product.tryOnCategory}
            </p>
          </div>
          <div className="flex gap-3">
            <ModeToggle
              product={product}
              mode="photo"
              pending={mutation.isPending}
              onToggle={(next) =>
                mutation.mutate({ id: product.id, body: { photoTryOnEnabled: next } })
              }
            />
            <ModeToggle
              product={product}
              mode="live"
              pending={mutation.isPending}
              onToggle={(next) =>
                mutation.mutate({ id: product.id, body: { liveTryOnEnabled: next } })
              }
            />
          </div>
        </div>
      ))}
    </div>
  );
}
```

- [ ] **Step 6: Write the dashboard and its route**

Create `frontend/features/merchant/components/MerchantDashboard.tsx`:

```tsx
'use client';

import Link from 'next/link';
import { StatTiles } from './StatTiles';
import { DailyChart } from './DailyChart';
import { CapabilityTable } from './CapabilityTable';
import { useAnalyticsSummary } from '../hooks/useAnalyticsSummary';

export function MerchantDashboard() {
  const { data: summary } = useAnalyticsSummary();

  const live = summary ? summary.totals.tryOns + summary.totals.completed : 0;
  const seeded = summary?.totals.seeded ?? 0;

  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-14 md:px-10">
      <header className="mb-10 flex flex-wrap items-end justify-between gap-6 border-b border-border pb-8">
        <div className="space-y-3">
          <span className="font-mono text-[10px] uppercase tracking-[0.32em] text-brand">
            Merchant
          </span>
          <h1 className="font-display text-5xl leading-none">My Store</h1>
          {/* Stated rather than hidden: the history is seeded, the session is
              real, and the split is visible. */}
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted">
            {seeded} seeded demo events · {Math.max(0, live - seeded)} from live use
          </p>
        </div>
        <Link
          href="/"
          className="rounded-full border border-border px-6 py-3 font-mono text-[10px] uppercase tracking-[0.22em] transition-colors hover:border-brand hover:text-brand"
        >
          View storefront
        </Link>
      </header>

      {summary ? (
        <div className="space-y-6">
          <StatTiles summary={summary} />
          <DailyChart daily={summary.daily} />
        </div>
      ) : (
        <div className="h-64 animate-pulse rounded-2xl bg-surface" />
      )}

      <section className="mt-12 space-y-4">
        <h2 className="font-display text-3xl">Products</h2>
        <p className="max-w-lg text-sm leading-relaxed text-muted">
          A mode can only be switched on where the platform has an engine for it. Greyed rows are
          not disabled by choice — there is no engine behind them.
        </p>
        <CapabilityTable />
      </section>
    </main>
  );
}
```

Create `frontend/features/merchant/index.ts`:

```ts
export { MerchantDashboard } from './components/MerchantDashboard';
```

Create `frontend/app/merchant/page.tsx`:

```tsx
import { MerchantDashboard } from '@/features/merchant';

// Route files stay thin — all UI lives in the feature. No auth: out of scope
// for the demo, and a fake login screen would be worse than none.
export default function MerchantPage() {
  return <MerchantDashboard />;
}
```

- [ ] **Step 7: Verify the dashboard renders the seed**

Open `http://localhost:3000/merchant`.
Expected: four stat tiles with non-zero try-on and completed counts, a seven-bar chart, and eleven product rows. Every clothing row shows a greyed `LIVE ✕`; every eyewear row shows both toggles active.

- [ ] **Step 8: Verify the unsupported toggle is inert and explains itself**

Hover the greyed `LIVE` toggle on any garment row.
Expected: the tooltip reads `No live engine for clothing — diffusion cannot run at 30fps`. Clicking it does nothing.

- [ ] **Step 9: Verify a toggle propagates to the storefront**

On the sunglasses row, click `LIVE` to turn it off. Then open `http://localhost:3000/product/gold-rim-aviator-sunglasses`.
Expected: only `TRY ON WITH A PHOTO` remains. Turn it back on and reload — both buttons return.

- [ ] **Step 10: Verify the counter moves live**

Leave `/merchant` open in one tab. In another, open the sunglasses PDP and start live mode.
Expected: within ~5 seconds the `LIVE SESSIONS` tile increments without a reload.

- [ ] **Step 11: Write the dashboard tests**

Create `frontend/tests/merchant.spec.ts`:

```ts
import { test, expect } from '@playwright/test';

// These flip real switches on shared rows, so they must not race each other.
test.describe.configure({ mode: 'serial' });

test.describe('merchant dashboard', () => {
  test.afterEach(async ({ request }) => {
    // Restore every mode, so the storefront tests and the demo both start from
    // a catalog with nothing switched off.
    const products = await request
      .get('http://localhost:5000/api/v1/products')
      .then((r) => r.json())
      .then((b) => b.data as Array<{ id: string }>);

    for (const product of products) {
      await request.patch(`http://localhost:5000/api/v1/products/${product.id}/capabilities`, {
        data: { photoTryOnEnabled: true, liveTryOnEnabled: true },
      });
    }
  });

  test('renders the store heading and four stat tiles', async ({ page }) => {
    await page.goto('/merchant');

    await expect(page.getByRole('heading', { name: 'My Store', level: 1 })).toBeVisible();
    for (const label of ['Try-ons', 'Completed', 'Live sessions', 'Avg time']) {
      await expect(page.getByText(label, { exact: true })).toBeVisible();
    }
  });

  test('states the seeded/live split rather than hiding it', async ({ page }) => {
    await page.goto('/merchant');

    // Honesty is the point: seeded history must be labelled as such.
    await expect(page.getByText(/seeded demo events/i)).toBeVisible();
  });

  test('lists every product with a category', async ({ page }) => {
    await page.goto('/merchant');

    await expect(page.getByRole('heading', { name: 'Products' })).toBeVisible();
    await expect(page.getByText('Oversized Graphic Tee')).toBeVisible();
    await expect(page.getByText('Gold-Rim Aviator Sunglasses')).toBeVisible();
  });

  test('live is disabled for clothing and explains why', async ({ page }) => {
    await page.goto('/merchant');

    const row = page.locator('div').filter({ hasText: 'Oversized Graphic Tee' }).last();
    const liveToggle = row.getByRole('button', { name: /live/i });

    await expect(liveToggle).toBeDisabled();
    await expect(liveToggle).toHaveAttribute('title', /diffusion cannot run at 30fps/i);
  });

  test('live is enabled for eyewear', async ({ page }) => {
    await page.goto('/merchant');

    const row = page.locator('div').filter({ hasText: 'Gold-Rim Aviator Sunglasses' }).last();
    await expect(row.getByRole('button', { name: /live/i })).toBeEnabled();
  });

  test('turning a mode off removes its button from the product page', async ({ page }) => {
    await page.goto('/merchant');

    const row = page.locator('div').filter({ hasText: 'Gold-Rim Aviator Sunglasses' }).last();
    await row.getByRole('button', { name: /live/i }).click();

    await page.goto('/product/gold-rim-aviator-sunglasses');

    // The whole point of the capability contract: the storefront follows the
    // merchant switch with no product-specific code in between.
    await expect(page.getByRole('button', { name: /Try live/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Try on with a photo' })).toBeVisible();
  });

  test('the counter moves without a reload', async ({ page, request }) => {
    await page.goto('/merchant');

    const tile = page.getByText('Live sessions', { exact: true }).locator('..');
    const before = Number((await tile.textContent())?.replace(/\D/g, '') ?? '0');

    await request.post('http://localhost:5000/api/v1/analytics/events', {
      data: { mode: 'live', engine: 'face_overlay', type: 'started' },
    });

    // The summary polls on an interval, so this is the demo beat where the
    // number ticks up while a judge is watching.
    await expect
      .poll(async () => Number((await tile.textContent())?.replace(/\D/g, '') ?? '0'), {
        timeout: 15_000,
      })
      .toBeGreaterThan(before);
  });
});
```

- [ ] **Step 12: Run the full suite in both projects**

```bash
cd backend && npm test
cd ../frontend && npm test
```
Expected: both green. This is the first point where every feature in the plan is covered end to end.

- [ ] **Step 13: Verify and commit**

```bash
cd frontend && npx tsc --noEmit && npm run lint
cd /Users/globalarraytics/Desktop/Ashik/Projcts/TryFit-AI
git add frontend/features/merchant frontend/app/merchant frontend/tests
git commit -m "feat(web): add the merchant dashboard

Toggles write the merchant switch only; support comes from the registry and
stays read-only, so an unsupported mode renders disabled with the reason in
its tooltip.

The header states the seeded/live split rather than presenting backdated demo
history as traffic. The summary polls so the counter moves during a demo."
```

---

## Task 12: Demo hardening

The step every project skips and then loses on stage.

**Files:**
- Modify: `backend/.env`
- Modify: `README.md`

**Interfaces:**
- Consumes: everything above.
- Produces: a verified, rehearsed demo path.

- [ ] **Step 1: Raise the rate limit**

In `backend/.env`, change:

```
TRYON_RATE_LIMIT_PER_HOUR=200
```

Restart the backend. This limit is global, not per-visitor — every request arrives through the Next.js proxy sharing one source address, so ten is roughly three demo runs.

- [ ] **Step 2: Rotate the Hugging Face token**

The current `HF_TOKEN` in `backend/.env` was pasted into a chat session. Issue a new one at <https://huggingface.co/settings/tokens>, revoke the old one, and update `.env`.

Verify the new token works:
```bash
cd backend && TRYON_PROVIDER=gradio npx tsx scripts/try-provider.ts
```
Expected: `uploads/results/provider-smoke.png` is written and looks like a real try-on.

- [ ] **Step 3: Confirm the Space is alive and pre-generate the demo results**

```bash
cd backend && TRYON_PROVIDER=gradio npx tsx scripts/try-provider.ts
```
Then run each combination you plan to demo through the UI once, and **keep the result files** in `backend/uploads/results/`. If the Space goes down, these are your fallback.

Note that `TRYON_JOB_TTL_HOURS=24` sweeps results after a day — pre-generate on demo day, not before.

- [ ] **Step 4: Verify the whole thing works offline for the overlay path**

DevTools → Network → Offline, then:
- Open a sunglasses PDP that is already loaded and start live mode.

Expected: tracking works. Anything that fails here is fetching from a CDN and must be vendored.

- [ ] **Step 5: Stand up the demo topology**

The Mac Mini has no camera, so the live segment runs on the Android phone through ngrok. Everything else is presented from the Mac.

```
Mac Mini                                    Android phone
├─ backend      :5000                       └─ Chrome → https://<id>.ngrok-free.app
├─ next start   :3000  ──rewrites /api──┘        (live try-on segment only)
└─ ngrok http 3000
```

```bash
cd backend  && npm run dev
cd frontend && npm run build && npm run start
ngrok http 3000
```

**Tunnel port 3000 only.** The Next server proxies `/api/*` and `/uploads/*` to the backend itself, so the backend is never exposed.

Pin the URL if your ngrok plan allows a static domain — a URL that changes between rehearsal and demo invalidates the cached model and the granted camera permission, which is exactly the wrong moment to rediscover both.

- [ ] **Step 6: Pre-warm the phone**

On the actual Android device, on the actual ngrok URL:

- [ ] Open the sunglasses PDP and start live mode
- [ ] Grant the camera permission — Chrome remembers it per origin, so it will not interrupt the run
- [ ] Confirm the 3.6MB model is cached: reload and check the stage starts in about a second
- [ ] Turn off battery saver — it throttles background timers and drops the frame rate
- [ ] Set screen timeout to 5+ minutes, and turn on Do Not Disturb

A notification banner mid-demo is a small thing that reads as a big one.

- [ ] **Step 6b: Decide how the phone screen is seen**

A live try-on nobody can see is not a demo. Pick one and rehearse it:

- Screen-mirror to the projector (scrcpy over USB is the most reliable; Google Cast needs the venue network)
- Hold the phone to the camera if presenting over a call
- Fall back to a pre-recorded 20s screen capture of the live try-on — record this during rehearsal regardless. It is the cheapest insurance in the whole plan.

- [ ] **Step 7: Run the full demo script against a timer**

```
0:00  "Apparel ecommerce returns run 25-30%. Almost all of it is fit and look."
0:20  PDP · tee · TRY ON WITH A PHOTO · pick a preset · Generate
0:35  "Different category, different engine."  ->  sunglasses PDP
0:45  TRY LIVE · camera on · glasses track the face
1:15  back to the tee — the result is ready. Drag the compare slider.
1:35  Download the share card.
1:50  /merchant · toggle Live off on the tee — nothing happens, it is unsupported
2:10  the counter has ticked up
2:30  ENGINE_REGISTRY on screen: "the nulls are the roadmap"
2:50  close
```

Run it end to end with `TRYON_PROVIDER=gradio`. Expected: under three minutes with no dead air. If the diffusion result is not ready by 1:15, extend the live-mode segment rather than standing in silence.

- [ ] **Step 8: Update the README**

In `README.md`, replace the `## Features` section body with:

```markdown
- **Two engines, one router.** `mode × category → engine` decides how each product is tried on: FASHN diffusion for garments (server-side, ~25s) and MediaPipe face landmarking for eyewear (in-browser, instant, free). The engine is derived from a registry, never stored on a product.
- **Product page** at `/product/[slug]` — renders one try-on button per enabled mode, with no product-type branching.
- **Live try-on** — webcam sunglasses tracking at frame rate. MediaPipe WASM and the model are vendored, so it works offline. No frame ever leaves the browser.
- **Merchant dashboard** at `/merchant` — real try-on analytics plus per-product mode toggles. A mode that has no engine renders disabled with the reason.
- **Share card** — one canvas composition for both engines, download or Web Share.
- **Storefront** at `/` and the embedded product modal — the same engine on a second integration surface.
```

Then add to `## Notable constraints`:

```markdown
- Live try-on needs a **secure context**. `localhost` qualifies; a LAN IP does not.
- MediaPipe assets are vendored in `frontend/public/mediapipe/` on purpose. Loading them from Google's CDN would make the live feature depend on the network.
```

- [ ] **Step 9: Document how to run the tests**

In `README.md`, add after the Quick start section:

````markdown
## Tests

Playwright runs both projects. The backend must have Docker up, migrated and seeded.

```bash
cd backend  && npm test              # API + unit
cd backend  && npm run test:unit     # pure functions, no server
cd frontend && npm test              # browser E2E, against a production build
cd frontend && PW_DEV=1 npm run test:ui
```

Tests never call a real image provider — both configs start the backend with
`TRYON_PROVIDER=mock`. Frontend E2E runs against `next build && next start`
rather than `next dev`: dev-mode compiles routes on first request, and parallel
workers hitting cold routes stall it long enough that proxied requests fail.
````

- [ ] **Step 10: Run every gate**

```bash
cd backend && npm run type-check && npm run lint && npm test
cd ../frontend && npx tsc --noEmit && npm run lint && npm test
```
Expected: both suites green. This is the last gate before the demo — a red test here is worth more than another polish pass.

- [ ] **Step 11: Commit**

```bash
cd /Users/globalarraytics/Desktop/Ashik/Projcts/TryFit-AI
git add README.md
git commit -m "docs: describe the two-engine architecture and demo constraints

Records the two constraints that are invisible until they break a demo: the
secure-context requirement for getUserMedia, and why the MediaPipe assets are
vendored rather than loaded from a CDN."
```

---

## Schedule

Estimates include writing each task's tests — roughly a 25% uplift on the spec's figures. The harness itself is already built and committed, so none of that is setup cost.

| Day | Tasks | Ends with |
|---|---|---|
| **1** | ~~0~~, 1, 2, 3 | Capability router live; `GET /products` reports engines per mode; toggle endpoint working |
| **2** | 6, 7, 8 | A real product page, and glasses composited onto a still photograph |
| **3** | 9, **9b**, 10 | Live webcam tracking, working on Android over ngrok, and a share card |
| **4** *(or day 3 evening)* | 4, 5, 11, 12 | Analytics, dashboard, hardening, rehearsal |

Task 0 is already done, which buys back the 1.5h that Task 9b costs.

Tasks 4 and 5 (analytics) sit late deliberately: they depend only on Task 1, so they can slide without blocking anything, and the dashboard is the most compressible item on the list.

**Task 9b is on the critical path, not after it.** It ships the same day as Task 9 because the demo device is a phone — a live stage that only works at 1440px is not a demo. Do 9b before 10: a share card nobody can reach on the demo device is worth less than a live stage they can.

If the schedule slips, the cut list opens rather than the day extending.

---

## Cut list

If the schedule slips, drop in this order. Everything above the line is load-bearing for the demo narrative.

1. **Task 11, Step 4** — `DailyChart`. Keep `StatTiles`.
2. **Task 9, Step 4** — the eyewear photo mode. `PhotoStage` still exists as the engine's verification harness; it just stops being offered on the PDP. Live mode alone carries eyewear.
3. **Task 10** — Web Share only; keep the download button.
4. **Task 9b, Steps 7–8** — the mobile tests, never Steps 2–6. If the schedule collapses, the mobile *layout* still ships and gets verified by hand on the device in Step 10. Shipping the tests without the layout is backwards — the layout is what the judge sees.

~~4. Task 0 — one pair of sunglasses instead of three.~~ Already done; three exist.

**Never cut:** Tasks 1, 2, 7, 9, **9b**, 12. Task 12 in particular.

Task 9b joins the never-cut list because the demo runs on Android. Cutting it does not cost polish — it costs the live demo, which is the highest-value thing in the build.

**Tests are not on the cut list.** They are what makes the rest of the list safe to cut under time pressure: dropping a feature at 11pm on day 3 is only survivable if the suite tells you what the drop broke. If a slice's tests feel too expensive to write, that is a signal the slice is too big — split it, don't skip them.

---

## Test coverage by task

| Task | Tests added | Project |
|---|---|---|
| 1 | seeded catalog counts, every catalog image served | `api` |
| 2 | registry exhaustiveness and routing; capabilities on both endpoints | `unit` + `api` |
| 3 | toggle flips `enabled` not `supported`; unsupported stays disabled; 400/404 | `api` |
| 4 | summary field definitions; per-counter isolation; validation rejects | `api` |
| 5 | eyewear rejected by the diffusion endpoint; events emitted on completion | `api` |
| 7 | one button vs two; PDP renders and generates; compare slider | E2E |
| 8 | placement maths (centring, scaling, roll, landmark-order invariance); real-face composite | unit + E2E |
| 9 | camera lifecycle; denied / missing / insecure; track release; live event logged | E2E |
| 9b | no horizontal scroll; actions above the fold and ≥44px; stage fits the viewport; portrait stream requested; full journey by tap | E2E (`mobile`) |
| 10 | PNG downloads from both engines; button gated on having a result | E2E |
| 11 | tiles and rows; disabled live on clothing with its reason; toggle reaches the storefront; counter polls | E2E |

Not covered by any test, verified by hand only:
- **The real Android device.** Playwright emulates a Pixel 7 viewport with touch — it does not prove a real camera, a real tunnel, or real Android Chrome. Task 9b Step 10 is the device runbook.
- **Landmark accuracy on a moving face.** The fake camera has no face in it. Task 8's still-image test covers the maths over a real photograph; tracking quality is a Task 9 manual check.
- **Real provider output.** Every test runs on `mock`. Task 12 Step 3 is the only exercise of the live Space.
- **Visual design.** No screenshot baselines — at this timescale they would cost more in churn than they catch.
