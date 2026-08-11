# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Structure

Two independent projects. The root is **not** a workspace/monorepo — no root `package.json`, no turbo/pnpm config. Run every command from inside `frontend/` or `backend/`, never the root.

```
virtual-try-on/
├── frontend/   Next.js 16 App Router (its own git repo)
└── backend/    Express 5 + Prisma 7 + PostgreSQL (its own git repo)
```

Each project is a **separate** git repo; the root directory is deliberately unversioned (so `docs/` is not tracked anywhere). Both repos are on branch `feat/virtual-try-on-mvp`, branched from `main`. A change spanning both makes two commits.

The architecture mirrors the `clarivo-latest` project (`~/Desktop/Al amin/clarivo-latest`) — same conventions, minus its multi-tenant auth/portal layer. Consult it when a structural question comes up. Deliberately **not** ported: better-auth (`authTeam`/`authPortal`), `portalContext` AsyncLocalStorage tenancy, permissions/roles middleware, BullMQ + Redis job queue, Bull Board, subdomain routing (`proxy.ts`). Those are features, not architecture.

## Current State

Both MVP features are implemented and verified end to end:

- **Feature 1 — product modal** at `/`. Click a product, pick a preset or upload a photo, generate; the result replaces the product image in place with an `Original | On you` toggle.
- **Feature 2 — try-on page** at `/try-on`. Split layout: left rail collects a person photo (preset or upload) and a garment (catalog or upload), right canvas shows the result.

Both post to `POST /api/v1/try-on` (multipart, returns `202` immediately) and poll `GET /api/v1/try-on/:id` every 1.5s. Processing is **in-process fire-and-forget** — no queue, no Redis; the `TryOnJob` row is the state.

### Provider switching

Image generation sits behind `TryOnProvider` (`backend/src/modules/try-on/providers/`), selected by `TRYON_PROVIDER`:

| value | what it does | cost | latency |
|---|---|---|---|
| `gradio` | the public `fashn-ai/fashn-vton-1.5` Space via `@gradio/client`. Real VTON inference. **Development default.** Authenticated with `HF_TOKEN`, which lifts the anonymous ZeroGPU quota and gets queue priority. Still someone else's Space — it can be paused or changed at any time, so **not for production**. | free | ~22-43s measured |
| `mock` | local `sharp` composite with a MOCK watermark. Offline, deterministic, no quota. Use when iterating on UI and you don't need a real result. | free | ~1s |
| `fal` | `fal-ai/fashn/tryon/v1.6`. Production. Needs `FAL_KEY`. | ~$0.075/image | untested |

**Timeout budget — the two ends must stay ordered.** `TRYON_TIMEOUT_MS` (75s, server) sits below `GIVE_UP_MS` (90s, `useTryOnJob.ts`) on purpose. Invert them and a slow job makes the client show "taking longer than expected" while the generation is still running and about to succeed — the user hits Retry and pays for a second one. Change one, change the other.

**`fal`'s input field names have never been exercised against a live response** — verify them at https://fal.ai/models/fal-ai/fashn/tryon/v1.6/api before first use. Nothing in this repo has ever called it.

### Images and retention

Catalog and preset images live in `backend/uploads/{products,presets}/` and **are tracked in git**. They are NOT in `frontend/public/` — the Express process must read them off disk to send to the provider, and it cannot see the frontend's public dir. Both reach the browser through the `/uploads/*` rewrite in `frontend/next.config.ts`.

User uploads (`uploads/files/`) and results (`uploads/results/`) are gitignored. A job's source photo is deleted the moment its result exists; everything else is swept 24h after creation by an hourly in-process sweeper. On startup, any job left `pending`/`processing` is marked `failed` — in-process work dies with the process.

The catalog is **real photography** — 8 garments and 7 full-body person photos taken from the try-on model's own example set (`huggingface.co/spaces/fashn-ai/fashn-vton-1.5`, Apache-2.0), about 13MB tracked in the backend repo. They are curated for this model, which is why output looks like a real try-on. Two of the garments carry FASHN's own branding and one is a licensed cartoon print — fine for a demo, worth swapping before anything public-facing.

`garmentPhotoType` on `Product` records whether each garment photo is a flat-lay or shot **on a model** — half the catalog is the latter, and the provider needs the hint. `createJob` reads it from the product for catalog garments, exactly as it reads `garmentCategory`; uploads keep the `flat_lay` default because the UI collects no photo type for them. Seeding a model-worn garment as `flat_lay` measurably degrades output, so keep these accurate when adding products.

`imageUrl` carries the real file extension — the set is deliberately mixed (`.png`, `.jpeg`, `.webp`, `.jpg`). Don't assume `.png`.

The seed **replaces** rather than upserts (`deleteMany` then `create`), so re-seeding after changing the product list cannot leave rows pointing at deleted files. `TryOnJob`'s foreign keys are `ON DELETE SET NULL`, so past jobs survive a reseed.

### Known limitation

The rate limit on `POST /api/v1/try-on` (`TRYON_RATE_LIMIT_PER_HOUR`, default 10) is **global, not per-visitor** — every request arrives through the Next.js proxy sharing one source address. Raise it before demoing to more than a couple of people.

## Backend

### Stack
Express 5, TypeScript (CommonJS), Prisma 7 with the `@prisma/adapter-pg` driver adapter, Zod 4 validation, Winston logging, Multer for uploads.

### Commands (from `backend/`)
```bash
docker compose up -d      # Postgres on :5432 — required before dev
npm run dev               # ts-node-dev, :5000
npm run build && npm start
npm run type-check        # tsc --noEmit
npm run lint              # eslint src
npm run db:generate       # prisma generate — REQUIRED after any schema edit
npm run db:migrate        # prisma migrate dev
npm run db:studio
npm run db:seed           # 8 real products + 7 presets (replaces, not upserts)
```

`npx tsx scripts/try-provider.ts` runs the configured provider once against a real preset + garment and writes `uploads/results/provider-smoke.png` — the fastest way to check a provider without the UI. It deliberately uses a `.webp` garment shot on a model, the combination most likely to expose a provider bug. Prefix with `TRYON_PROVIDER=mock` to skip the network.

`npm run dev` fails at import time without `DATABASE_URL` (`src/lib/prisma.ts` throws on a missing connection string). A local `.env` already exists, matching `.env.example`.

### Module convention
Every domain lives in `src/modules/<name>/` with dot-suffixed files. Full set:

```
<name>.routes.ts       Router; wires validate() + controller. No logic.
<name>.controller.ts   catchAsync + req/res parsing + sendResponse. No Prisma.
<name>.service.ts      All business logic and Prisma access. Exported as one `<name>Service` object.
<name>.types.ts        Domain types; the frontend mirrors these.
<name>.validation.ts   Zod schemas; `z.infer` for input types.
<name>.constant.ts     Optional.
```

Layering is strict: **controllers never import `prisma`**, services never touch `req`/`res`. A new module is only reachable once registered in `src/routes/index.ts`, which mounts everything under `/api/v1`.

### Key files
- `src/app.ts` — middleware order matters: cors → helmet → json/urlencoded → morgan → static `/uploads` → `/api/v1` routes → `notFound` → `errorHandler`. The two handlers must stay last.
- `src/server.ts` — listen + SIGTERM/SIGINT graceful shutdown. `config` is imported first in both `app.ts` and `server.ts` so dotenv loads before any other module.
- `src/config/index.ts` — the canonical place to read env; app code imports `config` rather than touching `process.env`. Two deliberate exceptions read `process.env` directly to stay import-order-independent: `lib/prisma.ts` (`DATABASE_URL`, `NODE_ENV`) and `middlewares/errorHandler.ts` (`NODE_ENV`). Don't "fix" them into `config` imports.
- `src/middlewares/errorHandler.ts` — maps ZodError and each Prisma error class to a status code (P2002 → 409, P2025 → 404, P2003 → 400). Extra detail (stack, Prisma `meta`) leaks only when `NODE_ENV=development`.
- `src/utils/sendResponse.ts` — every success response is `{ success, message, meta, data }`. Never `res.json()` a raw payload; the frontend's `apiFetch` unwraps `.data`.
- `src/utils/catchAsync.ts` — wrap every async controller, otherwise rejections bypass `errorHandler`.

### Prisma 7 notes
The client is generated to `src/generated/` (gitignored) and imported as `../generated/client` — **not** from `@prisma/client`. `prisma.config.ts` supplies the datasource URL, so `schema.prisma` has no `url` field. `src/lib/prisma.ts` caches a singleton on `globalThis` outside production to survive dev reloads.

### tsconfig gotcha
`noUnusedLocals`, `noUnusedParameters`, and `noImplicitReturns` are on. Stub files with unused imports or params fail `type-check`; prefix intentionally-unused params with `_`, or `void x;` a placeholder argument.

## Frontend

### Stack
Next.js 16.3.0 (App Router, Turbopack), React 19, Tailwind v4, TanStack Query v5 (server state), Zustand (client state), Zod + shadcn/ui conventions.

### Commands (from `frontend/`)
```bash
npm run dev
npm run build
npm run lint
npx tsc --noEmit
```

### Next.js 16 — do not write from memory
`frontend/AGENTS.md` (auto-generated, re-added by `next dev`) warns this Next version diverges from training data. Read the relevant guide in `frontend/node_modules/next/dist/docs/` (`01-app/`, `03-architecture/`) before writing App Router code. `frontend/CLAUDE.md` is just `@AGENTS.md`, so those rules load automatically there.

Concrete divergence already in use: `app/layout.tsx` types its props as `LayoutProps<"/">` — a generated, route-aware global type. Page/layout props come from `.next/types/`; don't replace them with hand-written interfaces.

### Directory roles
```
app/         Routing only. Route files are thin — they render a feature component.
features/    Vertical slices. Each owns api.ts, types.ts, validation.ts, store.ts, components/, hooks/, index.ts
components/  shadcn/ui generated primitives ONLY (components/ui/)
shared/      Hand-written cross-feature components/hooks/utils
lib/         App-wide infrastructure (fetch, query client, query keys, cn)
store/       Global cross-feature Zustand state (feature-local state stays in the feature)
```

Import rule: outside code imports a feature through `features/<name>/index.ts` only — never reach into its `components/` or `hooks/` directly. A feature's `index.ts` is its public API.

### State split
Server state → TanStack Query, always. Zustand holds UI state only (open/closed, selection, sidebar). Never cache API responses in a Zustand store.

### Key files
- `lib/api.ts` + `next.config.ts` `rewrites()` — **a pair; changing one without the other breaks every browser fetch.** In the browser `API_BASE` is `''` and requests go to `/api/*`, which the rewrite proxies to `http://localhost:5000` so cookies stay same-origin. In SSR there is no origin, so `NEXT_PUBLIC_API_URL` is used directly.
- `lib/query-keys.ts` — every cache key lives here. No inline key arrays anywhere else, or invalidation silently misses.
- `lib/get-query-client.ts` — single QueryClient factory: fresh per request on the server, singleton in the browser. All query defaults live here, **not** in `providers.tsx`.
- `app/providers.tsx` — context wiring only (ThemeProvider + QueryClientProvider), mounted in `app/layout.tsx`.

### Styling
Tailwind v4, CSS-first — there is no `tailwind.config.js`. Theme tokens are declared in `app/globals.css` via `@import "tailwindcss"` + `@theme inline`. Add tokens there. `components.json` (shadcn, zinc base, `rsc: true`) points at that same CSS file; add primitives with `npx shadcn@latest add <component>`.

`app/globals.css` carries a single dark palette — the product is dark-only, so there is no light variant and no `.dark` class gate. Two token groups live there: our product tokens (`surface`, `brand`, `glow`, `danger`) and the shadcn/ui tokens (`background`, `border`, `ring`, `accent`, `muted-foreground`) that `components/ui/dialog.tsx` requires. **`brand` is the brass accent used for calls to action; `accent` is shadcn's subtle-hover grey.** They are not interchangeable — using `bg-accent` for a button gets you a near-invisible dark surface.

### Design language

"Fitting room": violet-leaning ink rather than neutral zinc, warm bone text, and brass as the only accent (mirror trim, garment hardware). Deliberately *not* the near-black-plus-acid-green look it started with.

Three type roles, and they don't mix: **Instrument Serif** (`font-display`) for product names and section headings only; **Geist** for body; **Geist Mono** uppercase with wide tracking for every label, eyebrow, button, and number. A mono button next to a serif product name is the signature pairing — keep it.

The result is presented as a **mirror pane** (`MirrorPane`) with warm light spilling behind it, and before/after is a **drag-to-compare slider** (`CompareSlider`), not two toggle buttons. The slider opens at 12% — mostly showing the try-on, because that is what the shopper waited for; dragging reveals their original photo. It is a range input styled invisibly over the pane, so pointer, touch, and arrow keys all work.

`01 / 02` step numbers are kept because this flow genuinely is a sequence. Don't add numbering elsewhere.

Path alias `@/*` → `frontend/`.

## Cross-cutting

The API contract is duplicated by hand in two places: `backend/src/modules/<name>/<name>.types.ts` and `frontend/features/<name>/types.ts`, likewise for the Zod schemas in `<name>.validation.ts`. There is no codegen — change one side, change the other.

Route paths are `/api/v1/<resource>`; the frontend calls the full path (`/api/v1/try-on`) and the rewrite strips nothing.

No test runner is installed in either project — a deliberate user decision for the MVP, not an oversight. Adding one is a decision to raise, not to make silently. Verification so far has been manual: running the servers and exercising the endpoints.

React 19's lint rules (`react-hooks/set-state-in-effect`, `react-hooks/purity`) are enforced and will fail `npm run lint`. Two consequences worth knowing: never call `setState` synchronously in an effect body (use the render-phase reset pattern or derive with `useMemo`), and never call `Date.now()` during render.
