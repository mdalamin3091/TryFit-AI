# Setup Guide

How to run the project locally, backend first, then frontend.

## Prerequisites

| Tool | Version | Notes |
|---|---|---|
| Node.js | 20+ (22 LTS recommended) | `@types/node` is on 25.x; Next 16 requires 20.9+ |
| npm | 10+ | ships with Node |
| Docker | any recent | only used to run PostgreSQL |

`sharp` ships prebuilt binaries for macOS/Linux/Windows — no native toolchain needed in the normal case.

## Repository layout

```
virtual-try-on/
├── frontend/   Next.js 16 App Router
├── backend/    Express 5 + Prisma 7 + PostgreSQL
└── docs/       this guide, project summary
```

The root is **not** a workspace or monorepo — there is no root `package.json`. Run every command from inside `frontend/` or `backend/`, never from the root.

You need **two terminals** running at once: backend on `:5000`, frontend on `:3000`.

---

## 1. Backend

All commands run from `backend/`.

```bash
cd backend
```

### 1.1 Install dependencies

```bash
npm install
```

### 1.2 Start PostgreSQL

```bash
docker compose up -d
```

Brings up `postgres:16-alpine` on `localhost:5432` with user `postgres`, password `postgres`, database `virtual_try_on`, and a named volume so data survives restarts. Check it:

```bash
docker compose ps
```

Already have a Postgres on 5432? Either stop it, or change the port mapping in `docker-compose.yml` and match `DATABASE_URL`.

### 1.3 Configure environment

```bash
cp .env.example .env
```

Full variable list:

| Variable | Default | What it does |
|---|---|---|
| `NODE_ENV` | `development` | `development` leaks stack traces and Prisma `meta` in error responses |
| `PORT` | `5000` | Express listen port |
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5432/virtual_try_on` | **required** — the server throws at import time without it |
| `BACKEND_URL` | `http://localhost:5000` | used to build absolute URLs |
| `FRONTEND_URL` | `http://localhost:3000` | CORS origin |
| `TRYON_PROVIDER` | `gradio` in `.env.example` (`mock` if unset) | one of `gradio` \| `fal` \| `mock`; invalid values fail at startup |
| `HF_TOKEN` | empty | optional Hugging Face token for the `gradio` provider — lifts the anonymous ZeroGPU quota and gets queue priority |
| `FAL_KEY` | empty | **required** when `TRYON_PROVIDER=fal` |
| `TRYON_JOB_TTL_HOURS` | `24` | how long results and uploads survive before the hourly sweeper deletes them |
| `TRYON_RATE_LIMIT_PER_HOUR` | `10` | ceiling on `POST /api/v1/try-on` — **global, not per-visitor** |
| `TRYON_TIMEOUT_MS` | `75000` | generation timeout; **must stay below** the client's 90s `GIVE_UP_MS` in `frontend/features/try-on/hooks/useTryOnJob.ts` |

**Which provider to pick:**

- Working on UI, don't need a real result → `TRYON_PROVIDER=mock`. Offline, deterministic, ~1s.
- Want real try-on output → `TRYON_PROVIDER=gradio`. Free, ~22–43s. Get a token at <https://huggingface.co/settings/tokens> (read scope is enough) and set `HF_TOKEN` — without it you share the anonymous quota and may be throttled.
- Production → `TRYON_PROVIDER=fal` with `FAL_KEY` from <https://fal.ai/dashboard/keys>. ~$0.075 per image. **Verify the request field names against <https://fal.ai/models/fal-ai/fashn/tryon/v1.6/api> first — this path has never been run against a live response.**

### 1.4 Generate the Prisma client, migrate, seed

```bash
npm run db:generate      # REQUIRED — the client is generated to src/generated/ and is gitignored
npm run db:migrate       # applies prisma/migrations
npm run db:seed          # 8 products + 7 presets
```

`db:generate` is not optional on a fresh clone: `src/generated/` is gitignored, so nothing compiles until you run it. Re-run it after **any** edit to `prisma/schema.prisma`.

The seed **replaces** rather than upserts (`deleteMany` then `create`), so it is safe to re-run. Past `TryOnJob` rows survive because their foreign keys are `ON DELETE SET NULL`.

### 1.5 Run

```bash
npm run dev              # ts-node-dev on :5000
```

Verify:

```bash
curl http://localhost:5000/api/v1/health
curl http://localhost:5000/api/v1/products
```

### 1.6 Backend command reference

```bash
npm run dev              # ts-node-dev, watch mode
npm run build            # tsc -> dist/
npm start                # node dist/server.js
npm run type-check       # tsc --noEmit
npm run lint             # eslint src
npm run lint:fix
npm run format           # prettier --write src/**/*.ts
npm run db:generate      # prisma generate
npm run db:migrate       # prisma migrate dev
npm run db:migrate:deploy
npm run db:studio        # Prisma Studio GUI
npm run db:seed
```

Smoke-test the configured provider without touching the UI:

```bash
npx tsx scripts/try-provider.ts
```

Runs one real generation against a preset + a catalog garment and writes `uploads/results/provider-smoke.png`. It deliberately uses a `.webp` garment shot on a model — the combination most likely to expose a provider bug. Prefix with `TRYON_PROVIDER=mock` to skip the network.

---

## 2. Frontend

All commands run from `frontend/`, in a second terminal.

```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

Open <http://localhost:3000>.

### Environment

| Variable | Default | What it does |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | `http://localhost:5000` | used by `next.config.ts` rewrites and by SSR fetches |

**How requests reach the backend.** In the browser, `API_BASE` is `''` and requests go to `/api/*`, which `next.config.ts` `rewrites()` proxies to the Express origin — so the browser sees same-origin requests and cookies work without CORS credential juggling. During SSR there is no origin, so `NEXT_PUBLIC_API_URL` is used directly. `lib/api.ts` and `next.config.ts` are **a pair**: changing one without the other breaks every browser fetch.

`/uploads/*` is rewritten the same way. Product, preset, and result images all live on the backend disk and are referenced as `/uploads/...` — without that rewrite they all 404.

### Frontend command reference

```bash
npm run dev              # next dev (Turbopack), :3000
npm run build
npm start                # serve the production build
npm run lint
npx tsc --noEmit
```

---

## 3. Verify end to end

1. Both servers running: backend `:5000`, frontend `:3000`, Postgres container up.
2. Open <http://localhost:3000> — the product grid should render images (if they 404, the `/uploads` rewrite or the seed is the problem).
3. Click a product → pick a preset person → **Generate**. On `mock` the result appears in ~1s; on `gradio` expect 22–43s.
4. Open <http://localhost:3000/try-on> and repeat with an uploaded photo and a catalog garment.
5. Watch the backend terminal — Winston logs each job transition, and provider errors surface there first.

Manual API check:

```bash
curl -X POST http://localhost:5000/api/v1/try-on \
  -F personSource=preset \
  -F presetModelId=<uuid from /api/v1/preset-models> \
  -F garmentSource=catalog \
  -F productId=<uuid from /api/v1/products>
# -> 202 { data: { id, status: "pending", ... } }

curl http://localhost:5000/api/v1/try-on/<id>
# poll until status is "completed" (resultUrl set) or "failed" (errorMessage set)
```

---

## 4. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Backend exits at startup, `DATABASE_URL` complaint | no `.env`, or Postgres not up | `cp .env.example .env`, `docker compose up -d` |
| `Cannot find module '../generated/client'` | Prisma client not generated | `npm run db:generate` |
| `Invalid TRYON_PROVIDER: "..."` | typo in the env var | one of `gradio`, `fal`, `mock` |
| Product grid empty | database not seeded | `npm run db:seed` |
| Images 404 in the browser | `/uploads` rewrite missing, or backend down | check `next.config.ts` rewrites and that `:5000` is up |
| Every fetch 404s or hits CORS | `NEXT_PUBLIC_API_URL` mismatch, or the `/api` rewrite was edited | keep `lib/api.ts` and `next.config.ts` in sync |
| `429 Too many try-ons` | the global hourly rate limit | raise `TRYON_RATE_LIMIT_PER_HOUR` and restart the backend |
| Job stuck `pending`, then `failed` after restart | in-process work dies with the process | restart is expected to fail in-flight jobs; re-run the try-on |
| Client says "taking longer than expected" but the job later succeeds | `TRYON_TIMEOUT_MS` raised above the client's 90s | keep the server timeout below `GIVE_UP_MS` |
| `gradio` provider errors or hangs | the public HF Space is paused, busy, or changed | set `HF_TOKEN`, retry, or fall back to `mock` |
| Port 5432 already in use | another Postgres | stop it, or remap the port in `docker-compose.yml` **and** `DATABASE_URL` |

---

## 5. Conventions to know before editing

- **Backend module layout.** Every domain lives in `src/modules/<name>/` as `.routes.ts` / `.controller.ts` / `.service.ts` / `.types.ts` / `.validation.ts`. Layering is strict: controllers never import `prisma`, services never touch `req`/`res`. A new module is only reachable once registered in `src/routes/index.ts`.
- **Responses.** Always `sendResponse` — `{ success, message, meta, data }`. Never `res.json()` a raw payload.
- **Async controllers.** Always wrap in `catchAsync`, or rejections bypass `errorHandler`.
- **Frontend imports.** Outside code imports a feature through `features/<name>/index.ts` only — never reach into its `components/` or `hooks/`.
- **State split.** Server state → TanStack Query, always. Zustand is UI state only. Every cache key lives in `lib/query-keys.ts`.
- **The API contract is duplicated by hand** in `backend/src/modules/<name>/<name>.types.ts` and `frontend/features/<name>/types.ts` (likewise the Zod schemas). There is no codegen — change one side, change the other.
- **Next.js 16 diverges from training data.** Read the relevant guide in `frontend/node_modules/next/dist/docs/` before writing App Router code; `frontend/AGENTS.md` says the same.
- **No test runner** is installed in either project — a deliberate MVP decision. Verification is manual.

See [PROJECT_SUMMARY.md](./PROJECT_SUMMARY.md) for the architecture and provider details.
