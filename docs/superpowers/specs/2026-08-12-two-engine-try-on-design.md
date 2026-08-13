# Two-Engine Try-On Platform — Design

**Date:** 2026-08-12
**Status:** Approved, ready for implementation planning
**Context:** Hackathon submission, 3–4 working days. Live demo, presenter-driven.

---

## 1. Thesis

TryFit is not "an app that calls a try-on model." It is a **try-on layer that routes each
product to the right engine**:

- **Diffusion** for anything that drapes — fabric, folds, body shape. Server-side, ~25s.
- **Real-time face tracking** for anything rigid that sits on the face. Browser-side, 0ms, $0.

Both engines sit behind one storefront, one product page, and one merchant dashboard.

The business case is return rate: apparel ecommerce runs ~25–30% returns, dominated by fit
and look. Try-before-buy is the only lever that acts *before* the purchase.

The demo case is latency. The diffusion engine takes ~25s, which is dead air on stage. The
overlay engine is instant. Presenting them together converts the wait into the transition
that proves the platform has two engines.

### Constraint carried from the user

**No new AI models.** This design adds one new *engine* (MediaPipe face landmarking — a
solved, free, on-device model, not a generative one) and otherwise extracts more use cases
from what already works.

---

## 2. Scope

### In scope

| # | Feature | Priority |
|---|---|---|
| 1 | AI clothing try-on (photo) — **already built**, wired into the new router | P0 |
| 2 | Live sunglasses try-on (webcam) | P0 |
| 3 | Ecommerce product page `/product/[slug]` | P1 |
| 4 | Merchant dashboard `/merchant` | P1 |
| 5 | Capability / mode router | P1 |
| 6 | Download + share card | P2 |
| 7 | Static (photo) eyewear try-on — same engine as live, still image input | P2 |
| 8 | Mobile layout for the judge-facing journey (storefront → PDP → live → capture → share) | P0 |

Item 8 was added after the spec was approved: the presenting Mac Mini has no camera, so the
live demo runs on an Android phone over ngrok. That makes a working phone layout a
precondition for the P0 live feature rather than polish. It is deliberately scoped to the
demo journey — `/try-on` and `/merchant` remain desktop-only.

### Explicitly out of scope

- **Multiple garments / outfit stacking.** Cut deliberately. It doubles generation latency
  (the demo's worst weakness) and a judge cannot perceive that stacking is harder than one
  garment. Worst value-per-hour item on the original list.
- **Makeup try-on, accessories try-on.** Present in the registry as `null` — they are the
  roadmap, not the build.
- **Authentication.** `/merchant` is open. "Auth is out of scope for the demo" is a better
  answer to a judge than a fake login screen.
- **Checkout.** `Add to bag` shows a toast and does nothing else.
- **New AI providers.** The existing `gradio` / `fal` / `mock` provider set is unchanged.
- **A full responsive pass.** Only the judge-facing journey is made to work on a phone.
  `/try-on`, `/merchant`, and the product modal stay desktop-only and are presented from the
  Mac.

---

## 3. Architecture: Mode × Category → Engine

Three concepts that must not be collapsed:

- **Mode** — *how* the shopper tries on: `photo` (still image) or `live` (webcam stream).
- **Category** — *what kind of thing* the product is: `clothing`, `eyewear` (later: makeup,
  accessories).
- **Engine** — *which implementation* runs: `fashn_vton` or `face_overlay`.

The engine is **derived**, never stored on the product.

### 3.1 The registry

`backend/src/modules/try-on/try-on.registry.ts` — a single const table, the router:

```ts
export const ENGINE_REGISTRY = {
  photo: {
    clothing: 'fashn_vton',    // built
    eyewear:  'face_overlay',  // built — landmarks on a still image
    makeup:   null,            // roadmap
  },
  live: {
    clothing: null,            // diffusion cannot run at 30fps — a real constraint
    eyewear:  'face_overlay',  // built
    accessories: null,         // roadmap
  },
} as const;
```

The `null` entries are load-bearing. They are the roadmap, expressed in code, and they are
what makes an unsupported toggle in the dashboard legible.

### 3.2 Capability vs. configuration

Two independent layers, intersected at read time:

| Layer | Source | Question it answers |
|---|---|---|
| **Capability** | `ENGINE_REGISTRY` | What the *platform* can do |
| **Configuration** | `Product.photoTryOnEnabled` / `liveTryOnEnabled` | What the *merchant* turned on |

A merchant cannot enable what the platform does not support. That asymmetry is visible in
the dashboard and is the clearest single expression of the architecture.

### 3.3 Two engines, three pipelines

```
                        Try-On Request
                              │
                   ┌──────────┴──────────┐
                 photo                 live
                   │                     │
        ┌──────────┴──────────┐          │
     clothing              eyewear     eyewear
        │                     │          │
   fashn_vton           face_overlay  face_overlay
   (server, ~25s)       (browser, IMAGE) (browser, VIDEO)
        │                     └────┬─────┘
   TryOnJob row                 no server round-trip
```

---

## 4. Data model

### 4.1 New enums

```prisma
enum TryOnMode     { photo, live }
enum TryOnEngine   { fashn_vton, face_overlay }
enum TryOnCategory { clothing, eyewear }
enum OverlayAnchor { eyes }
enum TryOnEventType { started, completed, failed }
```

`OverlayAnchor` has one member today. It exists so that adding hats or earrings is a new
enum member plus a landmark index, not a new subsystem — and so that question has a concrete
answer when a judge asks it.

### 4.2 `Product` changes

```prisma
model Product {
  // existing fields unchanged: id, name, slug, description, price, category,
  // imageUrl, active, createdAt

  tryOnCategory     TryOnCategory                      // NEW, required
  photoTryOnEnabled Boolean          @default(true)    // NEW — merchant switch
  liveTryOnEnabled  Boolean          @default(true)    // NEW — merchant switch

  garmentCategory   GarmentCategory?                   // CHANGED: now nullable
  garmentPhotoType  GarmentPhotoType?                  // CHANGED: now nullable

  overlayAssetUrl   String?                            // NEW — face_overlay PNG
  overlayAnchor     OverlayAnchor?                     // NEW
}
```

`tryOnCategory` (platform-level, routes to an engine) and `garmentCategory` (FASHN's own
`tops | bottoms | one-pieces` input parameter) are different concepts at different layers.
Both must exist. Collapsing them breaks the moment eyewear enters the catalog.

**Migration:** `garmentCategory` and `garmentPhotoType` become nullable. Every existing row
already holds a value, so the change is non-destructive. The migration backfills
`tryOnCategory = 'clothing'` for all 8 existing products.

### 4.3 `TryOnEvent` (new)

```prisma
model TryOnEvent {
  id        String         @id @default(uuid())
  productId String?
  mode      TryOnMode
  engine    TryOnEngine
  type      TryOnEventType
  seeded    Boolean        @default(false)
  createdAt DateTime       @default(now())

  product   Product?       @relation(fields: [productId], references: [id], onDelete: SetNull)

  @@index([createdAt])
  @@index([mode])
}
```

`onDelete: SetNull` matches the existing `TryOnJob` behaviour so events survive a reseed.

The `seeded` flag keeps the dashboard honest: seeded rows are backdated demo history, unset
rows are real events generated during the demo. The dashboard displays the split rather than
labelling the whole panel as mock. This is cheaper than it looks (~2h) and buys a live
counter that ticks up while a judge watches.

### 4.4 `TryOnJob`

Unchanged. Diffusion jobs continue to work exactly as they do today. The service
additionally writes a `TryOnEvent` on job creation (`started`) and on terminal status
(`completed` / `failed`).

---

## 5. Seed data

### 5.1 Existing products

All 8 garments keep their current values, plus `tryOnCategory: clothing`,
`photoTryOnEnabled: true`, `liveTryOnEnabled: true` (the latter has no effect — `live ×
clothing` is unsupported, which is exactly the case the dashboard demonstrates).

### 5.2 New eyewear products

Three sunglasses products, seeded with:

```ts
{
  tryOnCategory: 'eyewear',
  garmentCategory: null,
  garmentPhotoType: null,
  overlayAssetUrl: '/uploads/overlays/<file>.png',
  overlayAnchor: 'eyes',
  photoTryOnEnabled: true,
  liveTryOnEnabled: true,
}
```

Each needs two images: a catalog `imageUrl` (product shot, for the grid and PDP) and an
`overlayAssetUrl` (transparent PNG, front-facing, straight-on, for compositing).

Assets live in `backend/uploads/overlays/` and are **tracked in git**, matching the existing
convention for `products/` and `presets/`. They reach the browser through the existing
`/uploads/*` rewrite.

### 5.3 Seeded events

~120 `TryOnEvent` rows with `seeded: true`, backdated across the previous 7 days, spread
across modes and products, so the dashboard is populated on first load.

The seed continues to `deleteMany` then `create`, per the existing convention.

---

## 6. Backend

### 6.1 Product API

`ProductSummary` and `ProductDetail` gain a derived `capabilities` object:

```ts
export interface ModeCapability {
  supported: boolean;                       // from ENGINE_REGISTRY
  enabled: boolean;                         // supported && merchant switch
  engine: 'fashn_vton' | 'face_overlay' | null;
}

export interface ProductCapabilities {
  photo: ModeCapability;
  live: ModeCapability;
}
```

Computed in `product.service.ts` from `ENGINE_REGISTRY[mode][product.tryOnCategory]`
intersected with the corresponding `*TryOnEnabled` column. `enabled` is false whenever
`supported` is false, regardless of the switch.

`ProductDetail` additionally exposes `overlayAssetUrl` and `overlayAnchor` so the client
overlay engine can load its asset.

### 6.2 Merchant capability toggle

`PATCH /api/v1/products/:id/capabilities` — body `{ photoTryOnEnabled?, liveTryOnEnabled? }`,
Zod-validated, updates the two boolean columns, returns the updated `ProductDetail`. No
auth. Lives in the existing `product` module.

### 6.3 Analytics module

New module `backend/src/modules/analytics/`, following the standard dot-suffixed file
convention, registered in `src/routes/index.ts`.

- `POST /api/v1/analytics/events` — body `{ productId?, mode, engine, type }`, Zod-validated.
  Writes one `TryOnEvent` with `seeded: false`. Returns `201` with the created event id.
  Called fire-and-forget by the browser for `face_overlay` try-ons.
- `GET /api/v1/analytics/summary` — returns:

```ts
{
  totals: { tryOns: number; completed: number; liveSessions: number; seeded: number };
  avgDurationSeconds: number | null;        // completed diffusion jobs only
  daily: Array<{ date: string; count: number }>;   // last 7 days
}
```

Each field has exactly one definition, so the dashboard and the seed cannot drift:

| Field | Definition |
|---|---|
| `totals.tryOns` | count of events with `type: 'started'` (both modes, both engines) |
| `totals.completed` | count of events with `type: 'completed'` |
| `totals.liveSessions` | count of events with `mode: 'live'` and `type: 'started'` |
| `totals.seeded` | count of events with `seeded: true` (any type) |
| `daily[].count` | events with `type: 'started'`, grouped by calendar day, last 7 days |

`avgDurationSeconds` is computed from `TryOnJob.createdAt` → `completedAt` on completed jobs.
It is `null` when no job has completed.

### 6.4 Try-on service

`createJob` additionally reads `tryOnCategory` from the product and rejects a request whose
resolved engine is not `fashn_vton` with a `400` — the diffusion endpoint must not be asked
to render eyewear. Emits `TryOnEvent` rows as described in §4.4.

### 6.5 Rate limit

`TRYON_RATE_LIMIT_PER_HOUR` remains global (a known limitation). Demo-day value: `200`.
The analytics endpoint is not rate-limited by the try-on limiter.

---

## 7. Frontend

### 7.1 New feature slices

```
frontend/features/face-overlay/       the overlay engine
  engine/landmarks.ts                 pure math — no React, no DOM
  engine/useFaceLandmarker.ts         loads + caches the WASM landmarker
  components/LiveStage.tsx            webcam + canvas, VIDEO running mode
  components/PhotoStage.tsx           still image + canvas, IMAGE running mode
  api.ts                              event logging
  types.ts · index.ts

frontend/features/product/            the PDP
  components/ProductDetailView.tsx
  components/CapabilityActions.tsx
  hooks/useProductDetail.ts
  index.ts

frontend/features/merchant/           the dashboard
  components/MerchantDashboard.tsx
  components/CapabilityTable.tsx
  components/StatTiles.tsx
  api.ts · hooks/ · index.ts
```

Routes: `app/product/[slug]/page.tsx`, `app/merchant/page.tsx` — thin, each renders its
feature component. Existing `features/try-on/` and `features/catalog/` keep their current
public APIs; `MirrorPane`, `CompareSlider`, `PresetGallery`, and `UploadDropzone` are reused
through `features/try-on/index.ts`, not reimplemented.

### 7.2 Overlay engine

Package: `@mediapipe/tasks-vision`, `FaceLandmarker`, `numFaces: 1`,
`outputFaceBlendshapes: false`.

```
video / <img>
  └─ FaceLandmarker
       └─ outer eye-corner landmarks (33, 263)
            ├─ width  = distance(33, 263) × k        (k ≈ 1.6, tuned during S3)
            ├─ roll   = atan2(dy, dx)
            └─ center = midpoint, offset toward the brow
  canvas: save → translate(center) → rotate(roll) → drawImage(png, -w/2, -h/2) → restore
```

`landmarks.ts` is pure: it takes landmark coordinates plus asset dimensions and returns
`{ x, y, width, height, angle }`. All geometry lives there and nowhere else. The width
multiplier and brow offset are empirical constants tuned against real frames during
implementation; the initial values are starting points, not measurements.

| Mode | Input | `runningMode` | Loop |
|---|---|---|---|
| live | `<video>` from `getUserMedia` | `VIDEO` | `requestVideoFrameCallback`, `requestAnimationFrame` fallback |
| photo | uploaded still | `IMAGE` | single pass |

**The WASM bundle and `face_landmarker.task` model (~3.8MB) are vendored into
`frontend/public/mediapipe/` and loaded from there.** The library's default is a Google CDN.
The live feature must work with the network off; this is verified explicitly in S6.

**`getUserMedia` requires a secure context.** `localhost` qualifies; a LAN IP does not.
Development runs from `localhost`; the demo runs on an Android phone over an ngrok HTTPS
tunnel, because the presenting Mac Mini has no camera. Only port 3000 is tunnelled — the
Next server proxies `/api/*` and `/uploads/*` to the backend itself.

Because the demo device is a phone, the judge-facing journey (storefront, product page,
live stage, capture, share) must work at a 412px viewport. That is a scoped requirement,
not a full responsive pass: `/try-on` and `/merchant` stay desktop-only and are presented
from the Mac.

The webcam stage is mirrored (selfie view) with a CSS `scaleX(-1)` on the stage wrapper so
video and canvas flip together and the landmark math stays in un-mirrored coordinates.

Error states, each with visible copy: camera permission denied, no camera present, no face
detected, model failed to load.

### 7.3 Product page

```
┌──────────────────────┬─────────────────────────────┐
│                      │  TOPS                       │
│    product image     │  Oversized Graphic Tee      │
│    → becomes the     │  $45                        │
│      MirrorPane      │                             │
│      after try-on    │  Boxy heavyweight tee...    │
│                      │                             │
│                      │  [ TRY ON WITH A PHOTO ]    │  ← rendered from
│                      │  [ TRY LIVE  ▸ camera  ]    │     capabilities
│                      │  [ ADD TO BAG          ]    │
└──────────────────────┴─────────────────────────────┘
```

`CapabilityActions` maps over `capabilities` and renders one button per `enabled` mode.
There is no product-type branching anywhere in the component tree. A tee renders one try-on
button; sunglasses render two; a product with both modes disabled renders none.

The result replaces the left pane in place, using the existing `MirrorPane` +
`CompareSlider`. `Add to bag` shows a toast.

`ProductGrid` cards link to the PDP. The existing `ProductModal` stays alive and is
positioned in the pitch as the embeddable-widget integration surface — same engine, two
integration surfaces.

### 7.4 Share card

One canvas composition used by both engines:

```
┌────────────────────────────┐
│  ┌──────────┬───────────┐  │
│  │  before  │   after   │  │
│  └──────────┴───────────┘  │
│  Oversized Graphic Tee     │
│  $45 · tried on with       │
│  TRYFIT                    │
└────────────────────────────┘
```

`canvas.toBlob()` → object URL → `<a download>`. Web Share API used when
`navigator.canShare` is available, download-only otherwise. In live mode the current video
frame is captured with the overlay already drawn, so the same composition applies.

### 7.5 Merchant dashboard

```
MY STORE                       seeded demo history + this session

TRY-ONS      COMPLETED     LIVE SESSIONS    AVG TIME
   127           103             24            26s

PRODUCTS
──────────────────────────────────────────────────────────
Oversized Graphic Tee   clothing   [●] Photo   [ ] Live  ✕
Ruched Mini Dress       clothing   [●] Photo   [ ] Live  ✕
Aviator Sunglasses      eyewear    [●] Photo   [●] Live
```

Unsupported toggles are disabled and greyed, with a title explaining why — *"no live engine
for clothing — diffusion cannot run at 30fps."* That row is the architecture made visible in
one screenshot.

Toggling writes through `PATCH /api/v1/products/:id/capabilities` and invalidates the product
queries, so the storefront reflects the change immediately.

A header line states the seeded/live split explicitly. Stat tiles plus one 7-day bar chart;
the `dataviz` skill is loaded before the chart is written.

### 7.6 State and conventions

Server state through TanStack Query with keys added to `lib/query-keys.ts`. Zustand holds
only UI state (which mode is open, which overlay asset is selected). Types are duplicated by
hand between `<name>.types.ts` on each side, per the existing no-codegen convention.
`frontend/node_modules/next/dist/docs/` is consulted before writing App Router code.

---

## 8. Build order

Each slice is independently demoable and lands as its own commit. No horizontal
"all backend then all frontend" phase — if the schedule slips, the result is fewer finished
features rather than several half-wired ones.

| # | Slice | Est | Depends on |
|---|---|---|---|
| **S0** | Source 3 transparent sunglasses PNGs + 3 catalog shots | 1.5h | — |
| **S1** | Schema, migration, `ENGINE_REGISTRY`, capabilities in the product API, eyewear seed | 4h | S0 |
| **S2** | PDP `/product/[slug]`, capability-driven actions, grid links | 4h | S1 |
| **S3** | Overlay engine: vendored MediaPipe, `landmarks.ts`, `LiveStage`, camera lifecycle | 7h | S0 |
| **S4a** | `PhotoStage` — static eyewear try-on reusing the overlay engine | 1.5h | S3 |
| **S4b** | Share card — canvas composition, download, Web Share | 2.5h | S3 |
| **S5** | `TryOnEvent`, analytics module, `/merchant`, toggles | 5h | S1 |
| **S6** | Demo hardening + rehearsal | 3h | all |

**S0 is a blocking, non-code dependency on the highest-value feature and runs first.**
Timeboxed to 90 minutes; the fallback is drawing the frames as canvas vector paths, which
guarantees transparency and costs no sourcing time at the price of a stylized rather than
photographic look.

### Days

- **Day 1** — S0, S1, S2. Ends with a real product page and working photo try-on.
- **Day 2** — S3, entire day. Ends with sunglasses tracking a face live.
- **Day 3** — S4a + S4b (morning), S5 (afternoon). Feature-complete.
- **Day 4 / buffer** — S6, visual polish (`frontend-design` skill on the PDP and dashboard),
  timed rehearsal.

On a 3-day schedule, day 4's work compresses into day 3 evening and the cut list opens.

### Cut list, in the order items are dropped

1. Dashboard chart → stat tiles only
2. S4a entirely → live mode alone carries eyewear; S4b (the share card) survives
3. Web Share API → download button only
4. Three sunglasses variants → one

**Never cut:** the capability router, the PDP, the live overlay, S6.

---

## 9. Demo (3 minutes)

```
0:00  "Apparel ecommerce returns run 25–30%. Almost all of it is fit and look."
0:20  PDP · tee · TRY ON WITH A PHOTO · pick a preset · Generate     ← starts the ~25s clock
0:35  "Different category, different engine."  →  sunglasses PDP
0:45  TRY LIVE · camera on · glasses track the face                  ← fills the wait
1:15  back to the tee — the result is ready. Drag the compare slider.
1:35  Download the share card. "Every share is an ad."
1:50  /merchant · toggle Live off on the tee — nothing happens, it is unsupported
2:10  the counter has ticked up. Those are real events, not fixtures.
2:30  ENGINE_REGISTRY on screen: "the nulls are the roadmap. Makeup is one line."
2:50  close
```

The diffusion wait is scripted as the transition that demonstrates the second engine, rather
than being hidden or apologised for.

---

## 10. Risks

| Risk | Mitigation |
|---|---|
| Gradio Space paused or changed on demo day | Pre-generate every demo combination and keep the results. Verify the Space the morning of. `TRYON_PROVIDER=mock` as a last resort. |
| Venue network fails | MediaPipe assets vendored locally. But the phone reaches the app through ngrok, so a dead network kills the live segment regardless of vendoring — the recorded fallback clip is the real mitigation. |
| `getUserMedia` blocked by an insecure context | ngrok serves HTTPS, which satisfies it. Never demo over a LAN IP. |
| Phone screen not visible to judges | Screen mirroring rehearsed, plus a pre-recorded clip of the live try-on. |
| ngrok URL changes between rehearsal and demo | Pin a static domain if the plan allows; otherwise re-warm the phone, since the cached model and the camera permission are both per-origin. |
| Battery saver throttles the frame rate on the phone | Disabled before the demo. |
| Camera permission prompt interrupts the demo | Granted during rehearsal on the same phone and the same origin. |
| `429` from the global rate limit | `TRYON_RATE_LIMIT_PER_HOUR=200` before presenting. |
| Landmark tuning consumes day 2 | `landmarks.ts` is pure and is built against a still image first; the video loop attaches afterwards. |
| Asset sourcing stalls | 90-minute timebox on S0, then the vector-frame fallback. |
| `HF_TOKEN` exposure | The token in `backend/.env` was pasted into a chat session; rotate it at huggingface.co/settings/tokens before publishing or screen-sharing. |

---

## 11. Verification

**Superseded:** the no-test-runner decision was reversed at the user's direction after
approval. Playwright is now the single runner for both projects, with three projects —
backend `unit` and `api`, frontend `chromium` and `mobile` (Pixel 7). The manual checks
below still apply as the *additional* verification each slice needs; they are no longer the
only verification.

- **S1** — `npm run db:migrate && npm run db:seed` succeeds; `GET /api/v1/products` returns
  `capabilities` with `live.supported: false` for garments and `true` for eyewear.
- **S2** — a tee PDP shows one try-on button, a sunglasses PDP shows two; a full photo
  try-on completes and renders in the mirror pane.
- **S3** — glasses track a face at a usable frame rate through head roll and translation;
  the page works with the network disabled; permission-denied renders its error state.
- **S4** — a downloaded card contains both the before and after frames and the product name,
  from both engines.
- **S5** — a live try-on increments the dashboard counter without a page reload; toggling
  photo off removes the button from the PDP; unsupported toggles are disabled.
- **S6** — a full timed run-through of §9 with the network off for the overlay segment.

`npm run type-check` and `npm run lint` (backend) and `npx tsc --noEmit` and `npm run lint`
(frontend) pass before each commit.
