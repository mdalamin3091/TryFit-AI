# Virtual Try-On

A full-stack virtual try-on demo. Pick a garment, supply a photo of yourself, get back an AI-generated image of you wearing it.

Generation runs on **FASHN VTON 1.5 / 1.6**, a diffusion-based virtual try-on model, behind a swappable provider interface — a free Hugging Face Space for development, fal.ai for production, and a local `sharp` composite for offline UI work.

| | |
|---|---|
| **Frontend** | Next.js 16 (App Router, Turbopack), React 19, Tailwind v4, TanStack Query v5, Zustand, shadcn/ui |
| **Backend** | Express 5, TypeScript, Prisma 7, PostgreSQL 16, Zod 4, Multer, sharp, Winston |
| **AI** | FASHN VTON via `@gradio/client` (dev) or `@fal-ai/client` (prod) |

## Features

- **Product modal** at `/` — click a product, pick a preset person or upload a photo, generate; the result replaces the product image in place.
- **Try-on page** at `/try-on` — split layout: a left rail collects a person photo and a garment, a right canvas shows the result.
- Both post to `POST /api/v1/try-on`, get a `202` immediately, and poll `GET /api/v1/try-on/:id` every 1.5s. Processing is in-process fire-and-forget — no queue, no Redis.
- Results are presented in a mirror pane with a drag-to-compare before/after slider.

## Quick start

Two terminals. PostgreSQL runs in Docker.

```bash
# terminal 1 — backend on :5000
cd backend
npm install
docker compose up -d          # PostgreSQL 16 on :5432
cp .env.example .env
npm run db:generate           # required — the Prisma client is gitignored
npm run db:migrate
npm run db:seed               # 8 products + 7 presets
npm run dev
```

```bash
# terminal 2 — frontend on :3000
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

Open <http://localhost:3000>.

Out of the box `.env.example` sets `TRYON_PROVIDER=gradio`, which calls the free public Space and takes ~22–43s per image. For instant offline results while working on UI, set `TRYON_PROVIDER=mock`. Full walkthrough, every environment variable, and troubleshooting: **[docs/SETUP.md](docs/SETUP.md)**.

## Project layout

```
virtual-try-on/
├── frontend/   Next.js 16 App Router
├── backend/    Express 5 + Prisma 7 + PostgreSQL
└── docs/       project summary + setup guide
```

The root is **not** a workspace or monorepo — there is no root `package.json`. Run every command from inside `frontend/` or `backend/`.

## Documentation

- **[docs/PROJECT_SUMMARY.md](docs/PROJECT_SUMMARY.md)** — what the project is, which AI model it uses, architecture, API surface, known limitations.
- **[docs/SETUP.md](docs/SETUP.md)** — prerequisites, environment variables, provider selection, commands, end-to-end verification, troubleshooting.
- **[CLAUDE.md](CLAUDE.md)** — conventions and gotchas for anyone (or any agent) editing the code.

## Notable constraints

- `TRYON_TIMEOUT_MS` (75s, server) must stay **below** `GIVE_UP_MS` (90s, `useTryOnJob.ts`). Invert them and a slow job shows "taking longer than expected" while the generation is still about to succeed.
- `TRYON_RATE_LIMIT_PER_HOUR` (default 10) is **global, not per-visitor** — every request arrives through the Next.js proxy sharing one source address. Raise it before a demo.
- The `fal` provider's request field names have never been exercised against a live response. Verify at <https://fal.ai/models/fal-ai/fashn/tryon/v1.6/api> before first use.
- No test runner is installed in either project — a deliberate MVP decision. Verification is manual.
