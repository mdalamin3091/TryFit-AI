# Virtual Try-On — Backend

Express 5 + TypeScript + Prisma 7 + PostgreSQL. The API half of the [Virtual Try-On](../README.md) project. Full setup for both halves: [../docs/SETUP.md](../docs/SETUP.md).

## Run

```bash
npm install
docker compose up -d       # PostgreSQL 16 on :5432
cp .env.example .env
npm run db:generate        # required — src/generated/ is gitignored
npm run db:migrate
npm run db:seed            # 8 products + 7 presets (replaces, not upserts)
npm run dev                # :5000
```

`npm run dev` fails at import time without `DATABASE_URL` — `src/lib/prisma.ts` throws on a missing connection string.

## Commands

```bash
npm run dev                # ts-node-dev, watch mode
npm run build && npm start
npm run type-check         # tsc --noEmit
npm run lint               # eslint src
npm run db:generate        # prisma generate — REQUIRED after any schema edit
npm run db:migrate
npm run db:studio
npm run db:seed

npx tsx scripts/try-provider.ts     # one real generation -> uploads/results/provider-smoke.png
```

`try-provider.ts` is the fastest way to check a provider without the UI. Prefix with `TRYON_PROVIDER=mock` to skip the network.

## API

Everything mounts under `/api/v1` via `src/routes/index.ts`.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | liveness |
| `GET` | `/products`, `/products/:slug` | garment catalog |
| `GET` | `/preset-models` | stock person photos |
| `POST` | `/try-on` | create a job (multipart) → `202` |
| `GET` | `/try-on/:id` | poll job status |
| `GET` | `/uploads/*` | static images (served outside `/api/v1`) |

Generation is **in-process fire-and-forget** — no queue, no Redis; the `TryOnJob` row is the entire job state. On startup, any job left `pending`/`processing` is marked `failed`.

## Providers

Image generation sits behind `TryOnProvider` (`src/modules/try-on/providers/`), selected by `TRYON_PROVIDER`:

| value | model | cost | latency |
|---|---|---|---|
| `gradio` | `fashn-ai/fashn-vton-1.5` HF Space — development default. `HF_TOKEN` optional but lifts the ZeroGPU quota. Someone else's Space, so not for production. | free | ~22–43s |
| `mock` | local `sharp` composite with a MOCK watermark. Offline, deterministic. | free | ~1s |
| `fal` | `fal-ai/fashn/tryon/v1.6`. Production. Needs `FAL_KEY`. Field names never verified against a live response. | ~$0.075/image | untested |

## Module convention

Every domain lives in `src/modules/<name>/` with dot-suffixed files:

```
<name>.routes.ts       Router; wires validate() + controller. No logic.
<name>.controller.ts   catchAsync + req/res parsing + sendResponse. No Prisma.
<name>.service.ts      All business logic and Prisma access.
<name>.types.ts        Domain types; the frontend mirrors these by hand.
<name>.validation.ts   Zod schemas.
```

Layering is strict: **controllers never import `prisma`**, services never touch `req`/`res`. A new module is only reachable once registered in `src/routes/index.ts`.

## Gotchas

- **Prisma 7** generates to `src/generated/` (gitignored) and is imported as `../generated/client` — **not** from `@prisma/client`. `prisma.config.ts` supplies the datasource URL, so `schema.prisma` has no `url` field.
- **Middleware order in `src/app.ts` matters**: cors → helmet → json/urlencoded → morgan → static `/uploads` → `/api/v1` → `notFound` → `errorHandler`. The last two must stay last.
- **Always `sendResponse`** — every success body is `{ success, message, meta, data }`; the frontend unwraps `.data`.
- **Always `catchAsync`** around async controllers, or rejections bypass `errorHandler`.
- **`TRYON_TIMEOUT_MS` (75s) must stay below the client's 90s `GIVE_UP_MS`.** Change one, change the other.
- **`noUnusedLocals` / `noUnusedParameters` / `noImplicitReturns` are on** — prefix intentionally-unused params with `_`.
- **`garmentPhotoType` accuracy matters**: seeding a model-worn garment as `flat_lay` measurably degrades output.
- **`imageUrl` carries the real file extension** — the catalog is deliberately mixed (`.png`, `.jpeg`, `.webp`, `.jpg`). Don't assume `.png`.
