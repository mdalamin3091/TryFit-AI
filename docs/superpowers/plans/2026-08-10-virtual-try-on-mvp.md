# Virtual Try-On MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship two try-on entry points — a product modal on the storefront and a standalone `/try-on` page — both backed by one job-and-poll API and a swappable try-on provider.

**Architecture:** Express receives a multipart upload, validates it cheaply, writes a `TryOnJob` row, returns `202` immediately, and processes the job in-process (fire-and-forget). The browser polls `GET /api/v1/try-on/:id` every 1.5s until the job completes. The actual image generation sits behind a `TryOnProvider` interface with three implementations selected by one env var: `mock` (local `sharp` composite, free), `gradio` (the public Hugging Face Space, free but quota-limited), and `fal` (production, ~$0.075/image). Uploads and results live on the backend's local disk and are swept after 24 hours.

**Tech Stack:** Next.js 16.3 (App Router, Turbopack) · React 19 · Tailwind v4 · TanStack Query v5 · Zustand · shadcn/ui — Express 5 · Prisma 7 (`@prisma/adapter-pg`) · PostgreSQL 16 · Zod 4 · multer · sharp · `@gradio/client` · `@fal-ai/client`

**Spec:** `docs/superpowers/specs/2026-08-10-virtual-try-on-mvp-design.md`

## Global Constraints

- **No automated tests, and no test runner.** Explicit user decision (spec §2, decision 7). Every task is verified by running commands and reading the output. Do not add vitest, jest, supertest, or a `test` script.
- **No Redis, no BullMQ, no queue worker.** The `TryOnJob` row is the state (spec §3).
- **Backend module convention is mandatory:** every domain lives in `backend/src/modules/<name>/` as `<name>.routes.ts`, `<name>.controller.ts`, `<name>.service.ts`, `<name>.types.ts`, `<name>.validation.ts`. Controllers never import `prisma`; services never touch `req`/`res`.
- **Every success response uses the existing envelope** `{ success, message, meta, data }` via `sendResponse`. Never `res.json()` a raw payload — the frontend's `apiFetch` unwraps `.data`.
- **Prisma 7:** the client is generated to `backend/src/generated/` and imported as `../generated/client` (or `../../generated/client`), **never** from `@prisma/client`. Run `npm run db:generate` after every schema edit.
- **Backend tsconfig has `noUnusedLocals`, `noUnusedParameters`, `noImplicitReturns` on.** Unused params must be `_`-prefixed or the build fails.
- **Tailwind v4 is CSS-first.** There is no `tailwind.config.js`. Theme tokens go in `frontend/app/globals.css` under `@theme inline`.
- **Frontend feature imports cross boundaries only through `features/<name>/index.ts`.**
- **Catalog and preset images live under `backend/uploads/`,** never `frontend/public/`. `imageUrl` values are always of the form `/uploads/products/<file>` or `/uploads/presets/<file>`.
- **Enum value mapping is the provider's job:** Prisma `one_pieces` → API `one-pieces`; Prisma `flat_lay` → API `flat-lay`. Nothing outside `providers/` uses the hyphenated form.
- **File size cap: 8MB. Minimum short edge: 512px. Accepted types: `image/jpeg`, `image/png`, `image/webp`.**
- **Rate limit: 10 `POST /try-on` per IP per hour**, in-memory, tunable via `TRYON_RATE_LIMIT_PER_HOUR`.
- **Client poll interval 1500ms, client give-up 90s.**
- Commit after every task. Backend and frontend are separate git repos — commit in whichever one you changed. If a task changes both, make two commits.

---

### Task 0: Version control baseline

The frontend repo has an uncommitted scaffold sitting in it and the backend is not a git repo at all. The plan commits after every task, so this has to be fixed first.

**Files:**
- Create: `backend/.git/` (via `git init`)
- Modify: none

- [ ] **Step 1: Commit the existing frontend scaffold**

```bash
cd frontend
git add -A
git commit -m "chore: add feature-slice scaffold, providers, and API proxy rewrite"
```

- [ ] **Step 2: Initialize the backend repo**

```bash
cd backend
git init
git add -A
git commit -m "chore: initial backend scaffold (Express 5, Prisma 7, module convention)"
```

- [ ] **Step 2b: Create the feature branch in both repos**

All subsequent tasks commit to `feat/virtual-try-on-mvp`, never to `main`. The user explicitly chose branch isolation over committing to main.

```bash
cd frontend && git checkout -b feat/virtual-try-on-mvp && git branch --show-current
cd ../backend && git checkout -b feat/virtual-try-on-mvp && git branch --show-current
```
Expected: `feat/virtual-try-on-mvp` printed twice.

- [ ] **Step 3: Verify `.env` is not tracked**

Run: `cd backend && git ls-files | grep -c '^\.env$'`
Expected: `0`. If it prints `1`, run `git rm --cached .env && git commit -m "chore: untrack .env"`.

Note: the repository root itself stays unversioned, matching the user's decision. `docs/` is therefore not under version control.

---

### Task 1: Backend dependencies and configuration

**Files:**
- Modify: `backend/package.json`
- Modify: `backend/src/config/index.ts`
- Modify: `backend/.env`, `backend/.env.example`

**Interfaces:**
- Produces: `config.TRYON_PROVIDER`, `config.FAL_KEY`, `config.HF_TOKEN`, `config.TRYON_JOB_TTL_HOURS`, `config.TRYON_RATE_LIMIT_PER_HOUR`, `config.UPLOADS_ROOT` — consumed by Tasks 4, 5, 6.

- [ ] **Step 1: Install the new dependencies**

```bash
cd backend
npm install sharp @fal-ai/client @gradio/client express-rate-limit
```

- [ ] **Step 2: Add the new config keys**

In `backend/src/config/index.ts`, add the two validators above the exported object, then the new entries inside it (keep the existing entries unchanged):

```ts
import path from 'path';

const TRYON_PROVIDERS = ['mock', 'gradio', 'fal'] as const;
type TryOnProviderName = (typeof TRYON_PROVIDERS)[number];

/** Fail at startup with the offending variable named, not at first use. */
function requireProvider(raw: string): TryOnProviderName {
  if (!(TRYON_PROVIDERS as readonly string[]).includes(raw)) {
    throw new Error(
      `Invalid TRYON_PROVIDER: "${raw}". Expected one of: ${TRYON_PROVIDERS.join(', ')}`,
    );
  }
  return raw as TryOnProviderName;
}

function requirePositiveInt(name: string, raw: string): number {
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`Invalid ${name}: "${raw}". Expected a positive integer.`);
  }
  return parsed;
}

// ... inside the config object, after FRONTEND_URL:
  TRYON_PROVIDER: requireProvider(process.env['TRYON_PROVIDER'] ?? 'mock'),
  FAL_KEY: process.env['FAL_KEY'] ?? '',
  HF_TOKEN: process.env['HF_TOKEN'] ?? '',
  TRYON_JOB_TTL_HOURS: requirePositiveInt(
    'TRYON_JOB_TTL_HOURS',
    process.env['TRYON_JOB_TTL_HOURS'] ?? '24',
  ),
  TRYON_RATE_LIMIT_PER_HOUR: requirePositiveInt(
    'TRYON_RATE_LIMIT_PER_HOUR',
    process.env['TRYON_RATE_LIMIT_PER_HOUR'] ?? '10',
  ),
  TRYON_TIMEOUT_MS: requirePositiveInt('TRYON_TIMEOUT_MS', process.env['TRYON_TIMEOUT_MS'] ?? '60000'),
  UPLOADS_ROOT: path.join(process.cwd(), 'uploads'),
```

`config` is imported first by both `app.ts` and `server.ts`, so an invalid value crashes the process at startup with the variable named — instead of surfacing later as every try-on job failing with a misleading "timed out" (`setTimeout(fn, NaN)` fires immediately). The pre-existing `PORT` parse is deliberately left alone: it is not this task's key, and changing it is scope creep.

`UPLOADS_ROOT` is the single source of truth for where files live. `app.ts` already serves `path.join(process.cwd(), 'uploads')` at `/uploads` — leave that line alone, it resolves to the same directory.

- [ ] **Step 3: Add the same keys to both env files**

Append to `backend/.env` **and** `backend/.env.example`:

```
TRYON_PROVIDER=mock
FAL_KEY=
HF_TOKEN=
TRYON_JOB_TTL_HOURS=24
TRYON_RATE_LIMIT_PER_HOUR=10
TRYON_TIMEOUT_MS=60000
```

- [ ] **Step 4: Verify it compiles and boots**

Run: `cd backend && npm run type-check && npm run dev`
Expected: `type-check` exits 0; the server logs `Server running on port 5000 in development mode`. Stop it with Ctrl-C.

- [ ] **Step 5: Commit**

```bash
cd backend
git add package.json package-lock.json src/config/index.ts .env.example
git commit -m "feat: add try-on provider config and image dependencies"
```

---

### Task 2: Database schema

**Files:**
- Modify: `backend/prisma/schema.prisma`
- Modify: `backend/.gitignore`

**Interfaces:**
- Produces: Prisma models `Product`, `PresetModel`, `TryOnJob`; enums `GarmentCategory`, `GarmentPhotoType`, `TryOnStatus`, `PersonSource`, `GarmentSource` — imported from `../generated/client` by Tasks 3-6.

- [ ] **Step 1: Start PostgreSQL**

```bash
cd backend
docker compose up -d
docker compose ps
```
Expected: `virtual-try-on-postgres` shows `running`.

- [ ] **Step 2: Append the models to `backend/prisma/schema.prisma`**

Keep the existing `generator` and `datasource` blocks, add below them:

```prisma
enum GarmentCategory {
  tops
  bottoms
  one_pieces
}

enum GarmentPhotoType {
  flat_lay
  model
}

enum TryOnStatus {
  pending
  processing
  completed
  failed
}

enum PersonSource {
  upload
  preset
}

enum GarmentSource {
  upload
  catalog
}

model Product {
  id              String          @id @default(uuid())
  name            String
  slug            String          @unique
  description     String
  price           Decimal         @db.Decimal(10, 2)
  category        String
  imageUrl        String
  garmentCategory GarmentCategory
  active          Boolean         @default(true)
  createdAt       DateTime        @default(now())

  tryOnJobs TryOnJob[]
}

model PresetModel {
  id        String   @id @default(uuid())
  label     String
  imageUrl  String
  sortOrder Int      @default(0)
  createdAt DateTime @default(now())

  tryOnJobs TryOnJob[]
}

model TryOnJob {
  id               String           @id @default(uuid())
  status           TryOnStatus      @default(pending)
  personSource     PersonSource
  personImagePath  String?
  presetModelId    String?
  garmentSource    GarmentSource
  productId        String?
  garmentImagePath String?
  garmentCategory  GarmentCategory
  garmentPhotoType GarmentPhotoType @default(flat_lay)
  resultPath       String?
  provider         String
  errorMessage     String?
  createdAt        DateTime         @default(now())
  completedAt      DateTime?
  expiresAt        DateTime

  presetModel PresetModel? @relation(fields: [presetModelId], references: [id])
  product     Product?     @relation(fields: [productId], references: [id])

  @@index([expiresAt])
  @@index([status])
}
```

`garmentCategory` is stored on the job, not read from the product at generation time — an uploaded garment has no product row, and a later product edit must not retroactively change what a past job was generated with.

- [ ] **Step 3: Create the migration and regenerate the client**

```bash
cd backend
npm run db:migrate -- --name add_product_preset_tryon
npm run db:generate
```
Expected: a new folder under `prisma/migrations/`, and `✔ Generated Prisma Client`.

- [ ] **Step 4: Update `.gitignore` so seed assets are tracked but user files are not**

Replace the uploads block at the bottom of `backend/.gitignore` with:

```
# Uploaded and generated files — never tracked
uploads/files/*
uploads/results/*
!uploads/files/.gitkeep
!uploads/results/.gitkeep

# Seeded catalog and preset images ARE tracked (uploads/products, uploads/presets)
```

- [ ] **Step 5: Create the runtime directories**

```bash
cd backend
mkdir -p uploads/files uploads/results uploads/products uploads/presets
touch uploads/files/.gitkeep uploads/results/.gitkeep
```

- [ ] **Step 6: Verify the tables exist**

Run: `cd backend && npx prisma db execute --stdin <<< "\\d" 2>/dev/null || docker compose exec -T postgres psql -U postgres -d virtual_try_on -c '\dt'`
Expected: `Product`, `PresetModel`, `TryOnJob`, and `_prisma_migrations` are listed.

- [ ] **Step 7: Commit**

```bash
cd backend
git add prisma .gitignore uploads/files/.gitkeep uploads/results/.gitkeep
git commit -m "feat: add Product, PresetModel, and TryOnJob models"
```

---

### Task 3: Seed assets and seed data

Real garment flat-lays and person photos are not in the repo. This task generates labelled placeholder images so the whole pipeline runs today, and documents exactly how to swap in real photos later. `mock` output looks the same either way; `gradio`/`fal` output only looks good with real photos.

**Files:**
- Create: `backend/scripts/generate-placeholder-assets.ts`
- Create: `backend/prisma/seed.ts`
- Modify: `backend/package.json` (add `db:seed`, `assets:placeholder`)

**Interfaces:**
- Produces: 10 rows in `Product`, 8 rows in `PresetModel`, with `imageUrl` values `/uploads/products/<slug>.png` and `/uploads/presets/model-NN.png`.

- [ ] **Step 1: Write the placeholder generator**

Create `backend/scripts/generate-placeholder-assets.ts`:

```ts
import fs from 'fs/promises';
import path from 'path';
import sharp from 'sharp';

const UPLOADS = path.join(process.cwd(), 'uploads');

const PRODUCTS = [
  { slug: 'oversized-wool-coat', label: 'Wool Coat', bg: '#2f3640' },
  { slug: 'ribbed-knit-sweater', label: 'Knit Sweater', bg: '#57606f' },
  { slug: 'classic-white-tee', label: 'White Tee', bg: '#f1f2f6' },
  { slug: 'linen-shirt', label: 'Linen Shirt', bg: '#dfe4ea' },
  { slug: 'denim-jacket', label: 'Denim Jacket', bg: '#3d5a80' },
  { slug: 'straight-leg-jeans', label: 'Straight Jeans', bg: '#1e3799' },
  { slug: 'pleated-midi-skirt', label: 'Midi Skirt', bg: '#6d214f' },
  { slug: 'tailored-trousers', label: 'Trousers', bg: '#2c2c54' },
  { slug: 'slip-midi-dress', label: 'Slip Dress', bg: '#833471' },
  { slug: 'utility-jumpsuit', label: 'Jumpsuit', bg: '#218c74' },
];

function svgLabel(width: number, height: number, bg: string, text: string): Buffer {
  return Buffer.from(`
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <rect width="100%" height="100%" fill="${bg}"/>
      <text x="50%" y="50%" text-anchor="middle" dominant-baseline="middle"
            font-family="sans-serif" font-size="${Math.round(width / 12)}"
            fill="#ffffff" opacity="0.9">${text}</text>
    </svg>`);
}

async function main(): Promise<void> {
  await fs.mkdir(path.join(UPLOADS, 'products'), { recursive: true });
  await fs.mkdir(path.join(UPLOADS, 'presets'), { recursive: true });

  for (const p of PRODUCTS) {
    const out = path.join(UPLOADS, 'products', `${p.slug}.png`);
    await sharp(svgLabel(768, 1024, p.bg, p.label)).png().toFile(out);
    console.log('wrote', out);
  }

  for (let i = 1; i <= 8; i++) {
    const id = String(i).padStart(2, '0');
    const out = path.join(UPLOADS, 'presets', `model-${id}.png`);
    await sharp(svgLabel(768, 1152, '#4b4b4b', `Model ${id}`)).png().toFile(out);
    console.log('wrote', out);
  }
}

void main();
```

- [ ] **Step 2: Write the seed**

Create `backend/prisma/seed.ts`:

```ts
// Must be first: `tsx prisma/seed.ts` runs outside the Express app, so nothing
// else on this path calls dotenv.config() and DATABASE_URL would be undefined.
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, GarmentCategory } from '../src/generated/client';

const connectionString = process.env['DATABASE_URL'];
if (!connectionString) throw new Error('DATABASE_URL is not set');
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

const PRODUCTS = [
  { slug: 'oversized-wool-coat', name: 'Oversized Wool Coat',  price: 189, category: 'Outerwear', garmentCategory: GarmentCategory.tops },
  { slug: 'ribbed-knit-sweater', name: 'Ribbed Knit Sweater',  price: 89,  category: 'Knitwear',  garmentCategory: GarmentCategory.tops },
  { slug: 'classic-white-tee',   name: 'Classic White Tee',    price: 29,  category: 'Tops',      garmentCategory: GarmentCategory.tops },
  { slug: 'linen-shirt',         name: 'Linen Shirt',          price: 69,  category: 'Shirts',    garmentCategory: GarmentCategory.tops },
  { slug: 'denim-jacket',        name: 'Denim Jacket',         price: 119, category: 'Outerwear', garmentCategory: GarmentCategory.tops },
  { slug: 'straight-leg-jeans',  name: 'Straight Leg Jeans',   price: 95,  category: 'Denim',     garmentCategory: GarmentCategory.bottoms },
  { slug: 'pleated-midi-skirt',  name: 'Pleated Midi Skirt',   price: 79,  category: 'Skirts',    garmentCategory: GarmentCategory.bottoms },
  { slug: 'tailored-trousers',   name: 'Tailored Trousers',    price: 110, category: 'Trousers',  garmentCategory: GarmentCategory.bottoms },
  { slug: 'slip-midi-dress',     name: 'Slip Midi Dress',      price: 135, category: 'Dresses',   garmentCategory: GarmentCategory.one_pieces },
  { slug: 'utility-jumpsuit',    name: 'Utility Jumpsuit',     price: 149, category: 'Jumpsuits', garmentCategory: GarmentCategory.one_pieces },
];

async function main(): Promise<void> {
  for (const p of PRODUCTS) {
    await prisma.product.upsert({
      where: { slug: p.slug },
      update: {},
      create: {
        name: p.name,
        slug: p.slug,
        description: `${p.name} — relaxed cut, designed for everyday wear.`,
        price: p.price,
        category: p.category,
        imageUrl: `/uploads/products/${p.slug}.png`,
        garmentCategory: p.garmentCategory,
      },
    });
  }

  const existingPresets = await prisma.presetModel.count();
  if (existingPresets === 0) {
    for (let i = 1; i <= 8; i++) {
      const id = String(i).padStart(2, '0');
      await prisma.presetModel.create({
        data: { label: `Model ${id}`, imageUrl: `/uploads/presets/model-${id}.png`, sortOrder: i },
      });
    }
  }

  console.log('products:', await prisma.product.count(), 'presets:', await prisma.presetModel.count());
}

main().finally(() => void prisma.$disconnect());
```

- [ ] **Step 3: Wire the scripts**

In `backend/package.json`, replace the existing `db:seed` line and add one more:

```json
    "db:seed": "tsx prisma/seed.ts",
    "assets:placeholder": "tsx scripts/generate-placeholder-assets.ts",
```

- [ ] **Step 4: Generate assets and seed**

```bash
cd backend
npm run assets:placeholder
npm run db:seed
```
Expected: 18 `wrote …` lines, then `products: 10 presets: 8`.

- [ ] **Step 5: Verify the files are served over HTTP**

Run: `cd backend && (npm run dev &) ; sleep 6; curl -s -o /dev/null -w "%{http_code} %{content_type}\n" http://localhost:5000/uploads/products/denim-jacket.png; pkill -f "ts-node-dev.*src/server.ts"`
Expected: `200 image/png`

- [ ] **Step 6: Commit**

```bash
cd backend
git add package.json prisma/seed.ts scripts uploads/products uploads/presets
git commit -m "feat: seed catalog and preset models with placeholder assets"
```

**To use real photos later:** drop garment flat-lays into `backend/uploads/products/<slug>.png` and person photos into `backend/uploads/presets/model-NN.png`, keeping the filenames. No code or DB change is needed — the seed already points at those paths.

---

### Task 4: Provider layer

**Files:**
- Create: `backend/src/modules/try-on/providers/provider.types.ts`
- Create: `backend/src/modules/try-on/providers/mock.provider.ts`
- Create: `backend/src/modules/try-on/providers/gradio.provider.ts`
- Create: `backend/src/modules/try-on/providers/fal.provider.ts`
- Create: `backend/src/modules/try-on/providers/index.ts`
- Create: `backend/scripts/try-provider.ts`

**Interfaces:**
- Consumes: `config.TRYON_PROVIDER`, `config.FAL_KEY`, `config.HF_TOKEN` (Task 1); `GarmentCategory`, `GarmentPhotoType` from `../../../generated/client` (Task 2).
- Produces: `getTryOnProvider(): TryOnProvider` and `interface TryOnProvider { name: string; generate(input: TryOnInput): Promise<Buffer> }` where `TryOnInput = { personPath: string; garmentPath: string; category: GarmentCategory; photoType: GarmentPhotoType }` — consumed by Task 5.

- [ ] **Step 1: Define the interface and the enum mapping**

Create `backend/src/modules/try-on/providers/provider.types.ts`:

```ts
import type { GarmentCategory, GarmentPhotoType } from '../../../generated/client';

export interface TryOnInput {
  personPath: string;
  garmentPath: string;
  category: GarmentCategory;
  photoType: GarmentPhotoType;
}

export interface TryOnProvider {
  readonly name: string;
  generate(input: TryOnInput): Promise<Buffer>;
}

/** Prisma enum -> the string the external APIs expect. */
export const CATEGORY_API_VALUE: Record<GarmentCategory, 'tops' | 'bottoms' | 'one-pieces'> = {
  tops: 'tops',
  bottoms: 'bottoms',
  one_pieces: 'one-pieces',
};

export const PHOTO_TYPE_API_VALUE: Record<GarmentPhotoType, 'flat-lay' | 'model'> = {
  flat_lay: 'flat-lay',
  model: 'model',
};
```

- [ ] **Step 2: Write the mock provider**

Create `backend/src/modules/try-on/providers/mock.provider.ts`:

```ts
import sharp from 'sharp';
import type { TryOnInput, TryOnProvider } from './provider.types';

const WIDTH = 768;
const HEIGHT = 1152;
const INSET_W = 260;

const watermark = Buffer.from(`
  <svg width="${WIDTH}" height="${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
    <text x="24" y="${HEIGHT - 28}" font-family="sans-serif" font-size="34"
          fill="#ffffff" opacity="0.75">MOCK TRY-ON</text>
  </svg>`);

/**
 * Free, offline, deterministic stand-in: the person photo with the garment
 * pasted in the corner. Proves the whole pipeline without spending money.
 */
export const mockProvider: TryOnProvider = {
  name: 'mock',
  async generate(input: TryOnInput): Promise<Buffer> {
    const base = sharp(input.personPath).resize(WIDTH, HEIGHT, { fit: 'cover' });

    const inset = await sharp(input.garmentPath)
      .resize(INSET_W, Math.round((INSET_W * 4) / 3), { fit: 'cover' })
      .png()
      .toBuffer();

    return base
      .composite([
        { input: inset, top: HEIGHT - Math.round((INSET_W * 4) / 3) - 90, left: WIDTH - INSET_W - 24 },
        { input: watermark, top: 0, left: 0 },
      ])
      .png()
      .toBuffer();
  },
};
```

- [ ] **Step 3: Write the gradio provider**

Create `backend/src/modules/try-on/providers/gradio.provider.ts`. The endpoint name and parameter names below were verified against the live Space on 2026-08-10 (`/gradio_api/info`).

```ts
import fs from 'fs/promises';
import { Client, handle_file } from '@gradio/client';
import { config } from '../../../config';
import logger from '../../../utils/logger';
import {
  CATEGORY_API_VALUE,
  PHOTO_TYPE_API_VALUE,
  type TryOnInput,
  type TryOnProvider,
} from './provider.types';

const SPACE = 'fashn-ai/fashn-vton-1.5';

export const gradioProvider: TryOnProvider = {
  name: 'gradio',
  async generate(input: TryOnInput): Promise<Buffer> {
    const options = config.HF_TOKEN
      ? { hf_token: config.HF_TOKEN as `hf_${string}` }
      : undefined;
    const client = await Client.connect(SPACE, options);

    const personBlob = new Blob([await fs.readFile(input.personPath)]);
    const garmentBlob = new Blob([await fs.readFile(input.garmentPath)]);

    const result = await client.predict('/try_on', {
      person_image: handle_file(personBlob),
      garment_image: handle_file(garmentBlob),
      category: CATEGORY_API_VALUE[input.category],
      garment_photo_type: PHOTO_TYPE_API_VALUE[input.photoType],
      num_timesteps: 50,
      guidance_scale: 2,
      seed: 42,
      segmentation_free: true,
    });

    const payload = (result.data as Array<{ url?: string } | null>)[0];
    if (!payload?.url) {
      logger.error(`gradio provider returned no url: ${JSON.stringify(result.data).slice(0, 400)}`);
      throw new Error('Try-on service returned no image');
    }

    const res = await fetch(payload.url);
    if (!res.ok) throw new Error(`Failed to download result: ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  },
};
```

- [ ] **Step 4: Write the fal provider**

Create `backend/src/modules/try-on/providers/fal.provider.ts`:

```ts
import fs from 'fs/promises';
import path from 'path';
import { fal } from '@fal-ai/client';
import { config } from '../../../config';
import {
  CATEGORY_API_VALUE,
  PHOTO_TYPE_API_VALUE,
  type TryOnInput,
  type TryOnProvider,
} from './provider.types';

const MODEL = 'fal-ai/fashn/tryon/v1.6';

const MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

async function toDataUri(filePath: string): Promise<string> {
  const buf = await fs.readFile(filePath);
  const mime = MIME[path.extname(filePath).toLowerCase()] ?? 'image/png';
  return `data:${mime};base64,${buf.toString('base64')}`;
}

export const falProvider: TryOnProvider = {
  name: 'fal',
  async generate(input: TryOnInput): Promise<Buffer> {
    if (!config.FAL_KEY) throw new Error('FAL_KEY is not set');
    fal.config({ credentials: config.FAL_KEY });

    const result = await fal.subscribe(MODEL, {
      input: {
        model_image: await toDataUri(input.personPath),
        garment_image: await toDataUri(input.garmentPath),
        category: CATEGORY_API_VALUE[input.category],
        garment_photo_type: PHOTO_TYPE_API_VALUE[input.photoType],
        mode: 'balanced',
      },
    });

    const url = (result.data as { images?: Array<{ url: string }> }).images?.[0]?.url;
    if (!url) throw new Error('Try-on service returned no image');

    const res = await fetch(url);
    if (!res.ok) throw new Error(`Failed to download result: ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  },
};
```

**Before switching `TRYON_PROVIDER=fal` in production, check the current input field names at `https://fal.ai/models/fal-ai/fashn/tryon/v1.6/api`.** This provider is not exercised by any step in this plan — it costs money per call — so its field names are the one thing here that has not been verified against a live response.

- [ ] **Step 5: Write the factory**

Create `backend/src/modules/try-on/providers/index.ts`:

```ts
import { config } from '../../../config';
import { falProvider } from './fal.provider';
import { gradioProvider } from './gradio.provider';
import { mockProvider } from './mock.provider';
import type { TryOnProvider } from './provider.types';

export function getTryOnProvider(): TryOnProvider {
  switch (config.TRYON_PROVIDER) {
    case 'fal':
      return falProvider;
    case 'gradio':
      return gradioProvider;
    case 'mock':
      return mockProvider;
    default:
      throw new Error(`Unknown TRYON_PROVIDER: ${config.TRYON_PROVIDER}`);
  }
}

export type { TryOnProvider, TryOnInput } from './provider.types';
```

- [ ] **Step 6: Write a throwaway driver script so the provider can be run on its own**

Create `backend/scripts/try-provider.ts`:

```ts
import fs from 'fs/promises';
import path from 'path';
import { getTryOnProvider } from '../src/modules/try-on/providers';

async function main(): Promise<void> {
  const provider = getTryOnProvider();
  const uploads = path.join(process.cwd(), 'uploads');

  const out = await provider.generate({
    personPath: path.join(uploads, 'presets', 'model-01.png'),
    garmentPath: path.join(uploads, 'products', 'denim-jacket.png'),
    category: 'tops',
    photoType: 'flat_lay',
  });

  const dest = path.join(uploads, 'results', 'provider-smoke.png');
  await fs.writeFile(dest, out);
  console.log(`${provider.name} wrote ${dest} (${out.length} bytes)`);
}

void main();
```

- [ ] **Step 7: Run it and look at the image**

```bash
cd backend
npm run type-check
npx tsx scripts/try-provider.ts
open uploads/results/provider-smoke.png
```
Expected: `mock wrote …/provider-smoke.png (NNNNN bytes)` and an image showing "Model 01" with the "Denim Jacket" swatch in the lower right and a `MOCK TRY-ON` watermark.

- [ ] **Step 8: Commit**

```bash
cd backend
git add src/modules/try-on/providers scripts/try-provider.ts
git commit -m "feat: add swappable try-on provider layer (mock, gradio, fal)"
```

---

### Task 5: Try-on module

Replaces the scaffold's placeholder `try-on` module wholesale.

**Files:**
- Create: `backend/src/modules/try-on/try-on.upload.ts`
- Rewrite: `backend/src/modules/try-on/try-on.types.ts`, `try-on.validation.ts`, `try-on.service.ts`, `try-on.controller.ts`, `try-on.routes.ts`
- Modify: `backend/src/middlewares/errorHandler.ts` (map multer errors)
- Modify: `backend/src/server.ts` (startup recovery + sweeper)

**Interfaces:**
- Consumes: `getTryOnProvider()` (Task 4); Prisma models (Task 2); `config.*` (Task 1).
- Produces: `tryOnService.createJob(input)`, `tryOnService.getJob(id)`, `tryOnService.recoverInterruptedJobs()`, `tryOnService.startSweeper()`; response shape `{ id, status, resultUrl, errorMessage, createdAt }` consumed by Task 8.

- [ ] **Step 1: Define the module types**

Replace `backend/src/modules/try-on/try-on.types.ts`:

```ts
import type {
  GarmentCategory,
  GarmentPhotoType,
  GarmentSource,
  PersonSource,
  TryOnStatus,
} from '../../generated/client';

export interface CreateJobInput {
  personSource: PersonSource;
  presetModelId?: string | undefined;
  personImagePath?: string | undefined;
  garmentSource: GarmentSource;
  productId?: string | undefined;
  garmentImagePath?: string | undefined;
  garmentCategory?: GarmentCategory | undefined;
  garmentPhotoType: GarmentPhotoType;
}

export interface TryOnJobResponse {
  id: string;
  status: TryOnStatus;
  resultUrl: string | null;
  errorMessage: string | null;
  createdAt: string;
}
```

- [ ] **Step 2: Configure multer**

Create `backend/src/modules/try-on/try-on.upload.ts`:

```ts
import crypto from 'crypto';
import path from 'path';
import multer from 'multer';
import { config } from '../../config';

const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, path.join(config.UPLOADS_ROOT, 'files')),
  filename: (_req, file, cb) =>
    cb(null, `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
});

export const uploadTryOnImages = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024, files: 2 },
  fileFilter: (_req, file, cb) => {
    if (!ACCEPTED.includes(file.mimetype)) {
      cb(new Error('UNSUPPORTED_MEDIA_TYPE'));
      return;
    }
    cb(null, true);
  },
}).fields([
  { name: 'personImage', maxCount: 1 },
  { name: 'garmentImage', maxCount: 1 },
]);
```

- [ ] **Step 3: Write the validation**

Replace `backend/src/modules/try-on/try-on.validation.ts`:

```ts
import { z } from 'zod';

export const createTryOnSchema = z
  .object({
    personSource: z.enum(['upload', 'preset']),
    presetModelId: z.string().uuid().optional(),
    garmentSource: z.enum(['upload', 'catalog']),
    productId: z.string().uuid().optional(),
    garmentCategory: z.enum(['tops', 'bottoms', 'one_pieces']).optional(),
    garmentPhotoType: z.enum(['flat_lay', 'model']).default('flat_lay'),
  })
  .refine((v) => v.personSource !== 'preset' || Boolean(v.presetModelId), {
    message: 'presetModelId is required when personSource is preset',
    path: ['presetModelId'],
  })
  .refine((v) => v.garmentSource !== 'catalog' || Boolean(v.productId), {
    message: 'productId is required when garmentSource is catalog',
    path: ['productId'],
  })
  .refine((v) => v.garmentSource !== 'upload' || Boolean(v.garmentCategory), {
    message: 'garmentCategory is required when uploading your own garment',
    path: ['garmentCategory'],
  });

export type CreateTryOnBody = z.infer<typeof createTryOnSchema>;
```

- [ ] **Step 4: Write the service**

Replace `backend/src/modules/try-on/try-on.service.ts`:

```ts
import fs from 'fs/promises';
import path from 'path';
import sharp from 'sharp';
import { config } from '../../config';
import { prisma } from '../../lib/prisma';
import ApiError from '../../utils/ApiError';
import logger from '../../utils/logger';
import { getTryOnProvider } from './providers';
import type { CreateJobInput, TryOnJobResponse } from './try-on.types';

const MIN_EDGE = 512;

/** '/uploads/products/x.png' -> '<cwd>/uploads/products/x.png' */
function toAbsolute(publicPath: string): string {
  const relative = publicPath.replace(/^\/uploads\//, '');
  return path.join(config.UPLOADS_ROOT, relative);
}

function toPublic(absolutePath: string): string {
  return `/uploads/${path.relative(config.UPLOADS_ROOT, absolutePath).split(path.sep).join('/')}`;
}

async function safeUnlink(absolutePath?: string | null): Promise<void> {
  if (!absolutePath) return;
  await fs.unlink(absolutePath).catch(() => undefined);
}

async function assertLargeEnough(absolutePath: string): Promise<void> {
  const meta = await sharp(absolutePath).metadata();
  const shortEdge = Math.min(meta.width ?? 0, meta.height ?? 0);
  if (shortEdge < MIN_EDGE) {
    throw new ApiError(422, `Image is too small — needs at least ${MIN_EDGE}px on the short edge`);
  }
}

function toResponse(job: {
  id: string;
  status: TryOnJobResponse['status'];
  resultPath: string | null;
  errorMessage: string | null;
  createdAt: Date;
}): TryOnJobResponse {
  return {
    id: job.id,
    status: job.status,
    resultUrl: job.resultPath ? toPublic(job.resultPath) : null,
    errorMessage: job.errorMessage,
    createdAt: job.createdAt.toISOString(),
  };
}

const createJob = async (input: CreateJobInput): Promise<TryOnJobResponse> => {
  const uploaded = [input.personImagePath, input.garmentImagePath].filter(Boolean) as string[];

  try {
    for (const file of uploaded) await assertLargeEnough(file);

    let garmentCategory = input.garmentCategory;

    if (input.garmentSource === 'catalog') {
      const product = await prisma.product.findUnique({ where: { id: input.productId } });
      if (!product) throw new ApiError(404, 'Product not found');
      garmentCategory = product.garmentCategory;
    }

    if (input.personSource === 'preset') {
      const preset = await prisma.presetModel.findUnique({ where: { id: input.presetModelId } });
      if (!preset) throw new ApiError(404, 'Preset model not found');
    }

    if (!garmentCategory) throw new ApiError(400, 'garmentCategory could not be determined');

    const job = await prisma.tryOnJob.create({
      data: {
        personSource: input.personSource,
        presetModelId: input.presetModelId ?? null,
        personImagePath: input.personImagePath ?? null,
        garmentSource: input.garmentSource,
        productId: input.productId ?? null,
        garmentImagePath: input.garmentImagePath ?? null,
        garmentCategory,
        garmentPhotoType: input.garmentPhotoType,
        provider: config.TRYON_PROVIDER,
        expiresAt: new Date(Date.now() + config.TRYON_JOB_TTL_HOURS * 3600_000),
      },
    });

    void processJob(job.id);
    return toResponse(job);
  } catch (err) {
    for (const file of uploaded) await safeUnlink(file);
    throw err;
  }
};

async function resolveInputPaths(jobId: string): Promise<{
  personPath: string;
  garmentPath: string;
}> {
  const job = await prisma.tryOnJob.findUniqueOrThrow({
    where: { id: jobId },
    include: { presetModel: true, product: true },
  });

  const personPath =
    job.personSource === 'preset' ? toAbsolute(job.presetModel!.imageUrl) : job.personImagePath!;
  const garmentPath =
    job.garmentSource === 'catalog' ? toAbsolute(job.product!.imageUrl) : job.garmentImagePath!;

  return { personPath, garmentPath };
}

async function processJob(jobId: string): Promise<void> {
  try {
    await prisma.tryOnJob.update({ where: { id: jobId }, data: { status: 'processing' } });

    const job = await prisma.tryOnJob.findUniqueOrThrow({ where: { id: jobId } });
    const { personPath, garmentPath } = await resolveInputPaths(jobId);
    const provider = getTryOnProvider();

    const buffer = await Promise.race([
      provider.generate({
        personPath,
        garmentPath,
        category: job.garmentCategory,
        photoType: job.garmentPhotoType,
      }),
      new Promise<never>((_resolve, reject) =>
        setTimeout(() => reject(new Error('Try-on timed out')), config.TRYON_TIMEOUT_MS),
      ),
    ]);

    const resultPath = path.join(config.UPLOADS_ROOT, 'results', `${jobId}.png`);
    await fs.writeFile(resultPath, buffer);

    await prisma.tryOnJob.update({
      where: { id: jobId },
      data: { status: 'completed', resultPath, completedAt: new Date() },
    });

    // Stricter than the spec's 24h sweep: the source photo has served its
    // purpose the moment the result exists, so it goes now. The sweeper still
    // covers the result and any garment upload at expiry.
    await safeUnlink(job.personImagePath);
    logger.info(`try-on ${jobId} completed via ${provider.name}`);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Try-on failed';
    logger.error(`try-on ${jobId} failed: ${message}`);

    const job = await prisma.tryOnJob.findUnique({ where: { id: jobId } });
    await safeUnlink(job?.personImagePath);
    await safeUnlink(job?.garmentImagePath);

    await prisma.tryOnJob
      .update({
        where: { id: jobId },
        data: { status: 'failed', errorMessage: message, completedAt: new Date() },
      })
      .catch(() => undefined);
  }
}

const getJob = async (id: string): Promise<TryOnJobResponse> => {
  const job = await prisma.tryOnJob.findUnique({ where: { id } });
  if (!job) throw new ApiError(404, 'Try-on job not found');
  return toResponse(job);
};

/** In-process work dies with the process — never leave a job polling forever. */
const recoverInterruptedJobs = async (): Promise<void> => {
  const { count } = await prisma.tryOnJob.updateMany({
    where: { status: { in: ['pending', 'processing'] } },
    data: { status: 'failed', errorMessage: 'Interrupted by server restart' },
  });
  if (count > 0) logger.warn(`marked ${count} interrupted try-on job(s) as failed`);
};

const sweepExpired = async (): Promise<void> => {
  const expired = await prisma.tryOnJob.findMany({ where: { expiresAt: { lte: new Date() } } });
  for (const job of expired) {
    await safeUnlink(job.personImagePath);
    await safeUnlink(job.garmentImagePath);
    await safeUnlink(job.resultPath);
  }
  if (expired.length > 0) {
    await prisma.tryOnJob.deleteMany({ where: { id: { in: expired.map((j) => j.id) } } });
    logger.info(`swept ${expired.length} expired try-on job(s)`);
  }
};

const startSweeper = (): NodeJS.Timeout => {
  void sweepExpired();
  return setInterval(() => void sweepExpired(), 3600_000);
};

export const tryOnService = {
  createJob,
  getJob,
  recoverInterruptedJobs,
  startSweeper,
  sweepExpired,
};
```

- [ ] **Step 5: Write the controller**

Replace `backend/src/modules/try-on/try-on.controller.ts`:

```ts
import { Request, Response } from 'express';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { tryOnService } from './try-on.service';
import { createTryOnSchema } from './try-on.validation';
import ApiError from '../../utils/ApiError';

type UploadedFiles = Record<string, Express.Multer.File[] | undefined>;

export const createTryOn = catchAsync(async (req: Request, res: Response) => {
  const body = createTryOnSchema.parse(req.body);
  const files = (req.files ?? {}) as UploadedFiles;

  const personImagePath = files['personImage']?.[0]?.path;
  const garmentImagePath = files['garmentImage']?.[0]?.path;

  if (body.personSource === 'upload' && !personImagePath) {
    throw new ApiError(400, 'personImage file is required when personSource is upload');
  }
  if (body.garmentSource === 'upload' && !garmentImagePath) {
    throw new ApiError(400, 'garmentImage file is required when garmentSource is upload');
  }

  const job = await tryOnService.createJob({
    personSource: body.personSource,
    presetModelId: body.presetModelId,
    personImagePath,
    garmentSource: body.garmentSource,
    productId: body.productId,
    garmentImagePath,
    garmentCategory: body.garmentCategory,
    garmentPhotoType: body.garmentPhotoType,
  });

  sendResponse(res, {
    statusCode: 202,
    success: true,
    message: 'Try-on job accepted',
    data: job,
  });
});

export const getTryOn = catchAsync(async (req: Request, res: Response) => {
  const job = await tryOnService.getJob(req.params['id'] as string);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Try-on job retrieved',
    data: job,
  });
});
```

- [ ] **Step 6: Write the routes with the rate limit**

Replace `backend/src/modules/try-on/try-on.routes.ts`:

```ts
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { config } from '../../config';
import { createTryOn, getTryOn } from './try-on.controller';
import { uploadTryOnImages } from './try-on.upload';

const router = Router();

// Cost guard, not a security control: every request on the fal provider is real money.
const createLimiter = rateLimit({
  windowMs: 3600_000,
  limit: config.TRYON_RATE_LIMIT_PER_HOUR,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Too many try-ons from this address. Try again later.' },
});

router.post('/', createLimiter, uploadTryOnImages, createTryOn);
router.get('/:id', getTryOn);

export default router;
```

- [ ] **Step 7: Map multer failures to real status codes**

In `backend/src/middlewares/errorHandler.ts`, add this block immediately **before** the `if (err instanceof ZodError)` check, and add the import at the top:

```ts
import { MulterError } from 'multer';
```

```ts
  if (err instanceof MulterError) {
    const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    const message =
      err.code === 'LIMIT_FILE_SIZE' ? 'Keep it under 8MB' : `Upload rejected: ${err.code}`;
    res.status(status).json({ success: false, message });
    return;
  }

  if (err.message === 'UNSUPPORTED_MEDIA_TYPE') {
    res.status(415).json({ success: false, message: 'Use a JPG, PNG, or WebP image' });
    return;
  }
```

- [ ] **Step 8: Wire recovery and the sweeper into startup**

In `backend/src/server.ts`, add the import and call them inside the `listen` callback:

```ts
import { tryOnService } from './modules/try-on/try-on.service';
```

```ts
const server = app.listen(config.PORT, () => {
  logger.info(`Server running on port ${config.PORT} in ${config.NODE_ENV} mode`);
  void tryOnService.recoverInterruptedJobs();
  tryOnService.startSweeper();
});
```

- [ ] **Step 9: Verify the whole job lifecycle by hand**

```bash
cd backend
npm run type-check
(npm run dev &) ; sleep 8

PRESET=$(curl -s http://localhost:5000/api/v1/preset-models 2>/dev/null | head -c 80)
# preset-models does not exist yet (Task 6) — use psql to grab ids for now:
PRESET_ID=$(docker compose exec -T postgres psql -U postgres -d virtual_try_on -tAc 'select id from "PresetModel" order by "sortOrder" limit 1')
PRODUCT_ID=$(docker compose exec -T postgres psql -U postgres -d virtual_try_on -tAc "select id from \"Product\" where slug='denim-jacket'")

JOB=$(curl -s -X POST http://localhost:5000/api/v1/try-on \
  -F personSource=preset -F presetModelId=$PRESET_ID \
  -F garmentSource=catalog -F productId=$PRODUCT_ID)
echo "$JOB"
JOB_ID=$(echo "$JOB" | sed -n 's/.*"id":"\([^"]*\)".*/\1/p')

sleep 3
curl -s http://localhost:5000/api/v1/try-on/$JOB_ID; echo
pkill -f "ts-node-dev.*src/server.ts"
```
Expected: the POST returns `"success":true` with `"status":"pending"`, and the GET returns `"status":"completed"` with `"resultUrl":"/uploads/results/<id>.png"`.

- [ ] **Step 10: Verify the failure paths**

```bash
cd backend && (npm run dev &) ; sleep 8
# missing category on an upload garment -> 400 with a specific message
curl -s -X POST http://localhost:5000/api/v1/try-on \
  -F personSource=preset -F presetModelId=00000000-0000-4000-8000-000000000000 \
  -F garmentSource=upload -F garmentImage=@uploads/products/linen-shirt.png; echo
# unknown job -> 404
curl -s http://localhost:5000/api/v1/try-on/00000000-0000-4000-8000-000000000000; echo
pkill -f "ts-node-dev.*src/server.ts"
```
Expected: first returns `Validation Error` naming `garmentCategory`; second returns `"message":"Try-on job not found"`.

- [ ] **Step 11: Determine whether the rate limit is per-IP or global**

Every browser request reaches Express through the Next `rewrites()` proxy, so `req.ip` may be the proxy's address for *all* traffic — which would make the limit 10 try-ons/hour for the entire site, not per visitor. Find out which it is rather than assuming.

Temporarily add this line as the first middleware in `backend/src/app.ts`, above the CORS block:

```ts
app.use((req, _res, next) => {
  console.log('ip:', req.ip, 'xff:', req.headers['x-forwarded-for']);
  next();
});
```

```bash
cd backend && (npm run dev &) ; cd ../frontend && (npm run dev &) ; sleep 15
curl -s -o /dev/null http://localhost:3000/api/v1/products
pkill -f "ts-node-dev.*src/server.ts"; pkill -f "next dev"
```

Then act on what you saw, and **remove the logging middleware either way**:

- If `xff` is populated with the real client address: add `app.set('trust proxy', 1);` immediately after `const app: Application = express();` in `app.ts`. The limit is now genuinely per-IP.
- If `xff` is `undefined` and `ip` is the same for every caller: the limit is **global, not per-IP**. Leave the code as-is, and add this comment above `createLimiter` in `try-on.routes.ts`:

```ts
// NOTE: behind the Next.js proxy every request shares one source address, so
// this is a GLOBAL ceiling on try-ons per hour, not a per-visitor one. Raise
// TRYON_RATE_LIMIT_PER_HOUR before any demo with more than a couple of people.
```

- [ ] **Step 12: Commit**

```bash
cd backend
git add src/modules/try-on src/middlewares/errorHandler.ts src/server.ts src/app.ts
git commit -m "feat: implement try-on job pipeline with polling, sweeper, and rate limit"
```

---

### Task 6: Product and preset-model modules

**Files:**
- Create: `backend/src/modules/product/product.{types,service,controller,routes}.ts`
- Create: `backend/src/modules/preset-model/preset-model.{types,service,controller,routes}.ts`
- Modify: `backend/src/routes/index.ts`

**Interfaces:**
- Produces: `GET /api/v1/products` → `ProductSummary[]`, `GET /api/v1/products/:slug` → `ProductDetail`, `GET /api/v1/preset-models` → `PresetModelSummary[]` — consumed by Tasks 8 and 9.
- `ProductSummary = { id, name, slug, price: string, category, imageUrl, garmentCategory }`; `ProductDetail = ProductSummary & { description }`.

Neither module has a `.validation.ts` — neither route takes a body. That is the convention working as intended, not a shortcut.

- [ ] **Step 1: Product types**

Create `backend/src/modules/product/product.types.ts`:

```ts
import type { GarmentCategory } from '../../generated/client';

export interface ProductSummary {
  id: string;
  name: string;
  slug: string;
  price: string;
  category: string;
  imageUrl: string;
  garmentCategory: GarmentCategory;
}

export interface ProductDetail extends ProductSummary {
  description: string;
}
```

`price` is a string because Prisma returns `Decimal` — serializing it as a JS number silently loses precision on larger values.

- [ ] **Step 2: Product service**

Create `backend/src/modules/product/product.service.ts`:

```ts
import { prisma } from '../../lib/prisma';
import ApiError from '../../utils/ApiError';
import type { ProductDetail, ProductSummary } from './product.types';

const listProducts = async (): Promise<ProductSummary[]> => {
  const products = await prisma.product.findMany({
    where: { active: true },
    orderBy: { createdAt: 'asc' },
  });

  return products.map((p) => ({
    id: p.id,
    name: p.name,
    slug: p.slug,
    price: p.price.toString(),
    category: p.category,
    imageUrl: p.imageUrl,
    garmentCategory: p.garmentCategory,
  }));
};

const getProductBySlug = async (slug: string): Promise<ProductDetail> => {
  const p = await prisma.product.findUnique({ where: { slug } });
  if (!p || !p.active) throw new ApiError(404, 'Product not found');

  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    price: p.price.toString(),
    category: p.category,
    imageUrl: p.imageUrl,
    garmentCategory: p.garmentCategory,
    description: p.description,
  };
};

export const productService = { listProducts, getProductBySlug };
```

- [ ] **Step 3: Product controller and routes**

Create `backend/src/modules/product/product.controller.ts`:

```ts
import { Request, Response } from 'express';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { productService } from './product.service';

export const listProducts = catchAsync(async (_req: Request, res: Response) => {
  const data = await productService.listProducts();
  sendResponse(res, { statusCode: 200, success: true, message: 'Products retrieved', data });
});

export const getProduct = catchAsync(async (req: Request, res: Response) => {
  const data = await productService.getProductBySlug(req.params['slug'] as string);
  sendResponse(res, { statusCode: 200, success: true, message: 'Product retrieved', data });
});
```

Create `backend/src/modules/product/product.routes.ts`:

```ts
import { Router } from 'express';
import { getProduct, listProducts } from './product.controller';

const router = Router();

router.get('/', listProducts);
router.get('/:slug', getProduct);

export default router;
```

- [ ] **Step 4: Preset-model module**

Create `backend/src/modules/preset-model/preset-model.types.ts`:

```ts
export interface PresetModelSummary {
  id: string;
  label: string;
  imageUrl: string;
}
```

Create `backend/src/modules/preset-model/preset-model.service.ts`:

```ts
import { prisma } from '../../lib/prisma';
import type { PresetModelSummary } from './preset-model.types';

const listPresetModels = async (): Promise<PresetModelSummary[]> => {
  const presets = await prisma.presetModel.findMany({ orderBy: { sortOrder: 'asc' } });
  return presets.map((p) => ({ id: p.id, label: p.label, imageUrl: p.imageUrl }));
};

export const presetModelService = { listPresetModels };
```

Create `backend/src/modules/preset-model/preset-model.controller.ts`:

```ts
import { Request, Response } from 'express';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { presetModelService } from './preset-model.service';

export const listPresetModels = catchAsync(async (_req: Request, res: Response) => {
  const data = await presetModelService.listPresetModels();
  sendResponse(res, { statusCode: 200, success: true, message: 'Preset models retrieved', data });
});
```

Create `backend/src/modules/preset-model/preset-model.routes.ts`:

```ts
import { Router } from 'express';
import { listPresetModels } from './preset-model.controller';

const router = Router();

router.get('/', listPresetModels);

export default router;
```

- [ ] **Step 5: Register both routers**

Replace `backend/src/routes/index.ts`:

```ts
import { Router } from 'express';
import healthRouter from '../modules/health/health.routes';
import presetModelRouter from '../modules/preset-model/preset-model.routes';
import productRouter from '../modules/product/product.routes';
import tryOnRouter from '../modules/try-on/try-on.routes';

const router = Router();

router.use('/health', healthRouter);
router.use('/products', productRouter);
router.use('/preset-models', presetModelRouter);
router.use('/try-on', tryOnRouter);

export default router;
```

- [ ] **Step 6: Verify**

```bash
cd backend && npm run type-check && (npm run dev &) ; sleep 8
curl -s http://localhost:5000/api/v1/products | head -c 300; echo
curl -s http://localhost:5000/api/v1/products/denim-jacket | head -c 300; echo
curl -s http://localhost:5000/api/v1/preset-models | head -c 200; echo
curl -s -o /dev/null -w "missing-product=%{http_code}\n" http://localhost:5000/api/v1/products/nope
pkill -f "ts-node-dev.*src/server.ts"
```
Expected: 10 products, one detail object including `description`, 8 presets, and `missing-product=404`.

- [ ] **Step 7: Commit**

```bash
cd backend
git add src/modules/product src/modules/preset-model src/routes/index.ts
git commit -m "feat: add product and preset-model read APIs"
```

---

### Task 7: Frontend groundwork

**Files:**
- Modify: `frontend/next.config.ts` (add the `/uploads/*` rewrite)
- Modify: `frontend/app/globals.css` (dark tokens, remove the Arial override)
- Modify: `frontend/lib/query-keys.ts`
- Modify: `frontend/app/layout.tsx` (force dark)
- Add shadcn primitives

**Interfaces:**
- Produces: `queryKeys.products.list()`, `queryKeys.products.detail(slug)`, `queryKeys.presetModels.list()`, `queryKeys.tryOn.detail(id)` — consumed by Tasks 8 and 9.

- [ ] **Step 1: Add the uploads rewrite**

In `frontend/next.config.ts`, replace the `rewrites` function body:

```ts
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${API_URL}/api/:path*` },
      { source: "/uploads/:path*", destination: `${API_URL}/uploads/:path*` },
    ];
  },
```

Without this, every `imageUrl` and `resultUrl` in the app 404s — they are all `/uploads/...` paths.

- [ ] **Step 2: Install the shadcn primitives**

```bash
cd frontend
npx shadcn@latest add dialog
```
If prompted about existing config, keep `components.json` as-is.

Only `dialog` is installed, and it is the only one used — by `ProductModal` in Task 9, for Esc-to-close, focus trapping, and correct dialog semantics that a hand-rolled overlay does not get for free. Do not install primitives that no task consumes.

- [ ] **Step 3: Replace the theme tokens**

Replace the whole of `frontend/app/globals.css`:

```css
@import "tailwindcss";

:root {
  --background: #0b0b0d;
  --foreground: #ededed;
  --surface: #141418;
  --surface-hover: #1c1c22;
  --border: #26262e;
  --muted: #8b8b96;
  --accent: #b6ff3b;
  --accent-foreground: #10120a;
  --danger: #ff5c5c;
}

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-surface: var(--surface);
  --color-surface-hover: var(--surface-hover);
  --color-border: var(--border);
  --color-muted: var(--muted);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-foreground);
  --color-danger: var(--danger);
  --font-sans: var(--font-geist-sans);
  --font-mono: var(--font-geist-mono);
}

body {
  background: var(--background);
  color: var(--foreground);
}
```

The `font-family: Arial…` rule from the scaffold is deliberately gone — it was overriding the Geist variables set on `<html>`.

- [ ] **Step 4: Force the dark class**

In `frontend/app/layout.tsx`, change the `<html>` className to include `dark`:

```tsx
      className={`dark ${geistSans.variable} ${geistMono.variable} h-full antialiased`}
```

- [ ] **Step 5: Extend the query keys**

Replace `frontend/lib/query-keys.ts`:

```ts
/**
 * Central registry for all React Query cache keys.
 * Every feature reads keys from here — no inline key arrays anywhere else.
 */
export const queryKeys = {
  products: {
    list: () => ['products', 'list'] as const,
    detail: (slug: string) => ['products', 'detail', slug] as const,
  },
  presetModels: {
    list: () => ['preset-models', 'list'] as const,
  },
  tryOn: {
    detail: (id: string) => ['try-on', id] as const,
  },
} as const;
```

- [ ] **Step 6: Verify the rewrite and the theme**

```bash
cd backend && (npm run dev &) ; cd ../frontend && (npm run dev &) ; sleep 15
curl -s -o /dev/null -w "uploads=%{http_code}\n" http://localhost:3000/uploads/products/denim-jacket.png
curl -s -o /dev/null -w "api=%{http_code}\n" http://localhost:3000/api/v1/products
pkill -f "ts-node-dev.*src/server.ts"; pkill -f "next dev"
```
Expected: `uploads=200` and `api=200`.

- [ ] **Step 7: Commit**

```bash
cd frontend
git add -A
git commit -m "feat: add uploads proxy, dark theme tokens, and shadcn primitives"
```

---

### Task 8: Try-on feature slice

The shared engine both features use.

**Files:**
- Rewrite: `frontend/features/try-on/{types.ts,api.ts,index.ts,store.ts}`
- Delete: `frontend/features/try-on/validation.ts`, `frontend/features/try-on/hooks/useGetTryOn.ts`, `frontend/features/try-on/hooks/useCreateTryOn.ts`, `frontend/features/try-on/components/TryOnPage.tsx`
- Create: `frontend/features/try-on/hooks/useTryOnJob.ts`, `usePresetModels.ts`
- Create: `frontend/features/try-on/components/{SourceTabs,PresetGallery,UploadDropzone,CategorySelect,ResultCanvas}.tsx`

**Interfaces:**
- Consumes: `apiFetch` (`lib/api.ts`), `queryKeys` (Task 7), the backend contract from Tasks 5-6.
- Produces (exported from `features/try-on/index.ts`): `useTryOnJob`, `usePresetModels`, `SourceTabs`, `PresetGallery`, `UploadDropzone`, `CategorySelect`, `ResultCanvas`, and the types `TryOnJob`, `PresetModel`, `GarmentCategory`. Consumed by Tasks 9 and 10.

- [ ] **Step 1: Types**

Replace `frontend/features/try-on/types.ts`:

```ts
// Mirrors backend/src/modules/try-on/try-on.types.ts and preset-model.types.ts

export type TryOnStatus = 'pending' | 'processing' | 'completed' | 'failed';
export type GarmentCategory = 'tops' | 'bottoms' | 'one_pieces';
export type PersonSource = 'upload' | 'preset';
export type GarmentSource = 'upload' | 'catalog';

export interface TryOnJob {
  id: string;
  status: TryOnStatus;
  resultUrl: string | null;
  errorMessage: string | null;
  createdAt: string;
}

export interface PresetModel {
  id: string;
  label: string;
  imageUrl: string;
}

export interface CreateTryOnPayload {
  personSource: PersonSource;
  presetModelId?: string;
  personImage?: File;
  garmentSource: GarmentSource;
  productId?: string;
  garmentImage?: File;
  garmentCategory?: GarmentCategory;
}
```

- [ ] **Step 2: API layer**

Replace `frontend/features/try-on/api.ts`:

```ts
import { apiFetch } from '@/lib/api';
import type { CreateTryOnPayload, PresetModel, TryOnJob } from './types';

export function createTryOn(payload: CreateTryOnPayload): Promise<TryOnJob> {
  const form = new FormData();
  form.append('personSource', payload.personSource);
  form.append('garmentSource', payload.garmentSource);

  if (payload.presetModelId) form.append('presetModelId', payload.presetModelId);
  if (payload.personImage) form.append('personImage', payload.personImage);
  if (payload.productId) form.append('productId', payload.productId);
  if (payload.garmentImage) form.append('garmentImage', payload.garmentImage);
  if (payload.garmentCategory) form.append('garmentCategory', payload.garmentCategory);

  return apiFetch<TryOnJob>('/api/v1/try-on', { method: 'POST', body: form });
}

export function getTryOn(id: string): Promise<TryOnJob> {
  return apiFetch<TryOnJob>(`/api/v1/try-on/${id}`);
}

export function getPresetModels(): Promise<PresetModel[]> {
  return apiFetch<PresetModel[]>('/api/v1/preset-models');
}
```

`apiFetch` already skips the JSON `Content-Type` header for `FormData`, so the multipart boundary is set by the browser.

- [ ] **Step 3: The job hook — create plus poll in one place**

Create `frontend/features/try-on/hooks/useTryOnJob.ts`:

```ts
'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import { createTryOn, getTryOn } from '../api';
import type { CreateTryOnPayload, TryOnJob } from '../types';

const POLL_MS = 1500;
const GIVE_UP_MS = 90_000;

export interface UseTryOnJobResult {
  start: (payload: CreateTryOnPayload) => void;
  reset: () => void;
  job: TryOnJob | undefined;
  isBusy: boolean;
  error: string | null;
}

export function useTryOnJob(): UseTryOnJobResult {
  const [jobId, setJobId] = useState<string | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [gaveUp, setGaveUp] = useState(false);

  const mutation = useMutation({
    mutationFn: createTryOn,
    onSuccess: (job) => {
      setJobId(job.id);
      setStartedAt(Date.now());
      setGaveUp(false);
    },
  });

  const query = useQuery({
    queryKey: queryKeys.tryOn.detail(jobId ?? ''),
    queryFn: () => getTryOn(jobId as string),
    enabled: Boolean(jobId) && !gaveUp,
    refetchInterval: (q) => {
      const status = q.state.data?.status;
      return status === 'completed' || status === 'failed' ? false : POLL_MS;
    },
  });

  const status = query.data?.status;

  useEffect(() => {
    if (!startedAt || status === 'completed' || status === 'failed') return;
    const remaining = GIVE_UP_MS - (Date.now() - startedAt);
    const timer = setTimeout(() => setGaveUp(true), Math.max(remaining, 0));
    return () => clearTimeout(timer);
  }, [startedAt, status]);

  const error = useMemo(() => {
    if (gaveUp) return 'This is taking longer than expected. Try again.';
    if (mutation.error) return (mutation.error as Error).message;
    if (query.data?.status === 'failed') return query.data.errorMessage ?? 'Try-on failed';
    return null;
  }, [gaveUp, mutation.error, query.data]);

  // Both MUST be useCallback-stable: consumers put `reset` in effect dep arrays,
  // and a fresh identity each render turns that into a re-render loop.
  const start = useCallback(
    (payload: CreateTryOnPayload) => mutation.mutate(payload),
    [mutation],
  );

  const reset = useCallback(() => {
    setJobId(null);
    setStartedAt(null);
    setGaveUp(false);
    mutation.reset();
  }, [mutation]);

  return {
    start,
    reset,
    job: query.data,
    isBusy:
      mutation.isPending ||
      (Boolean(jobId) && !gaveUp && status !== 'completed' && status !== 'failed'),
    error,
  };
}
```

- [ ] **Step 4: The presets hook**

Create `frontend/features/try-on/hooks/usePresetModels.ts`:

```ts
'use client';

import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import { getPresetModels } from '../api';

export function usePresetModels() {
  return useQuery({
    queryKey: queryKeys.presetModels.list(),
    queryFn: getPresetModels,
    staleTime: 5 * 60 * 1000,
  });
}
```

- [ ] **Step 5: `SourceTabs`**

Create `frontend/features/try-on/components/SourceTabs.tsx`:

```tsx
'use client';

import { cn } from '@/lib/utils';

interface SourceTabsProps<T extends string> {
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
}

export function SourceTabs<T extends string>({ options, value, onChange }: SourceTabsProps<T>) {
  return (
    <div className="inline-flex rounded-lg bg-surface p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          className={cn(
            'rounded-md px-3 py-1.5 text-sm transition-colors',
            value === option.value
              ? 'bg-surface-hover text-foreground'
              : 'text-muted hover:text-foreground',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
```

- [ ] **Step 6: `PresetGallery`**

Create `frontend/features/try-on/components/PresetGallery.tsx`:

```tsx
'use client';

import Image from 'next/image';
import { cn } from '@/lib/utils';
import { usePresetModels } from '../hooks/usePresetModels';

interface PresetGalleryProps {
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function PresetGallery({ selectedId, onSelect }: PresetGalleryProps) {
  const { data, isPending } = usePresetModels();

  if (isPending) {
    return (
      <div className="grid grid-cols-4 gap-2">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="aspect-[2/3] animate-pulse rounded-lg bg-surface" />
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-4 gap-2">
      {(data ?? []).map((preset) => (
        <button
          key={preset.id}
          type="button"
          onClick={() => onSelect(preset.id)}
          aria-label={preset.label}
          className={cn(
            'relative aspect-[2/3] overflow-hidden rounded-lg ring-2 transition',
            selectedId === preset.id ? 'ring-accent' : 'ring-transparent hover:ring-border',
          )}
        >
          <Image src={preset.imageUrl} alt={preset.label} fill sizes="120px" className="object-cover" />
        </button>
      ))}
    </div>
  );
}
```

- [ ] **Step 7: `UploadDropzone`**

Create `frontend/features/try-on/components/UploadDropzone.tsx`:

```tsx
'use client';

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

const MAX_BYTES = 8 * 1024 * 1024;
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];

interface UploadDropzoneProps {
  label: string;
  file: File | null;
  onChange: (file: File | null) => void;
}

export function UploadDropzone({ label, file, onChange }: UploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function accept(next: File | undefined): void {
    if (!next) return;
    if (!ACCEPTED.includes(next.type)) {
      setError('Use a JPG, PNG, or WebP image');
      return;
    }
    if (next.size > MAX_BYTES) {
      setError('Keep it under 8MB');
      return;
    }
    setError(null);
    onChange(next);
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          accept(e.dataTransfer.files[0]);
        }}
        className={cn(
          'flex h-44 w-full items-center justify-center overflow-hidden rounded-xl border border-dashed border-border bg-surface text-sm text-muted transition hover:bg-surface-hover',
          error && 'border-danger',
        )}
      >
        {preview ? (
          // Object URL, not a remote host — plain <img> avoids next/image loader config.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="Selected" className="h-full w-full object-contain" />
        ) : (
          label
        )}
      </button>

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED.join(',')}
        className="hidden"
        onChange={(e) => accept(e.target.files?.[0])}
      />

      {error ? <p className="text-xs text-danger">{error}</p> : null}
      {file ? (
        <button type="button" onClick={() => onChange(null)} className="text-xs text-muted underline">
          Remove
        </button>
      ) : null}
    </div>
  );
}
```

- [ ] **Step 8: `CategorySelect`**

Create `frontend/features/try-on/components/CategorySelect.tsx`:

```tsx
'use client';

import { SourceTabs } from './SourceTabs';
import type { GarmentCategory } from '../types';

const OPTIONS = [
  { value: 'tops' as const, label: 'Tops' },
  { value: 'bottoms' as const, label: 'Bottoms' },
  { value: 'one_pieces' as const, label: 'Full body' },
];

interface CategorySelectProps {
  value: GarmentCategory | null;
  onChange: (value: GarmentCategory) => void;
}

/**
 * Required for uploaded garments — the API cannot infer it and there is no
 * product row to read it from.
 */
export function CategorySelect({ value, onChange }: CategorySelectProps) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs text-muted">What kind of garment is this?</p>
      <SourceTabs options={OPTIONS} value={value ?? ('' as GarmentCategory)} onChange={onChange} />
    </div>
  );
}
```

- [ ] **Step 9: `ResultCanvas`**

Create `frontend/features/try-on/components/ResultCanvas.tsx`:

```tsx
'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import type { TryOnJob } from '../types';

interface ResultCanvasProps {
  job: TryOnJob | undefined;
  isBusy: boolean;
  error: string | null;
  onRetry: () => void;
}

export function ResultCanvas({ job, isBusy, error, onRetry }: ResultCanvasProps) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!isBusy) {
      setElapsed(0);
      return;
    }
    const id = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [isBusy]);

  if (error) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
        <p className="max-w-sm text-sm text-danger">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="rounded-lg border border-border px-4 py-2 text-sm hover:bg-surface-hover"
        >
          Try again
        </button>
      </div>
    );
  }

  if (isBusy) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4">
        <div className="h-64 w-48 animate-pulse rounded-xl bg-surface" />
        <p className="text-sm text-muted">Generating… {elapsed}s</p>
      </div>
    );
  }

  if (job?.status === 'completed' && job.resultUrl) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4">
        <div className="relative h-[60vh] w-full max-w-md">
          <Image src={job.resultUrl} alt="Try-on result" fill className="object-contain" sizes="480px" />
        </div>
        <div className="flex gap-3">
          <a
            href={job.resultUrl}
            download
            className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-foreground"
          >
            Download
          </a>
          <button
            type="button"
            onClick={onRetry}
            className="rounded-lg border border-border px-4 py-2 text-sm hover:bg-surface-hover"
          >
            Try another
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
      <div className="text-4xl">✦</div>
      <p className="max-w-xs text-sm text-muted">
        Pick a photo and a garment to see it on you.
      </p>
    </div>
  );
}
```

- [ ] **Step 10: Clean up the scaffold placeholders and export the public API**

```bash
cd frontend
rm features/try-on/validation.ts features/try-on/store.ts \
   features/try-on/hooks/useGetTryOn.ts features/try-on/hooks/useCreateTryOn.ts \
   features/try-on/components/TryOnPage.tsx
```

Replace `frontend/features/try-on/index.ts`:

```ts
// Public surface of the feature. Everything outside features/try-on imports
// from here only — never reach into ./components or ./hooks directly.
export { useTryOnJob } from './hooks/useTryOnJob';
export { usePresetModels } from './hooks/usePresetModels';
export { SourceTabs } from './components/SourceTabs';
export { PresetGallery } from './components/PresetGallery';
export { UploadDropzone } from './components/UploadDropzone';
export { CategorySelect } from './components/CategorySelect';
export { ResultCanvas } from './components/ResultCanvas';
export type {
  TryOnJob,
  TryOnStatus,
  PresetModel,
  GarmentCategory,
  CreateTryOnPayload,
} from './types';
```

`app/page.tsx` imports the deleted `TryOnPage` and will not compile until Task 9 replaces it. That is expected — do not typecheck between here and Step 11.

- [ ] **Step 11: Point `app/page.tsx` at a placeholder so the build stays green**

Replace `frontend/app/page.tsx`:

```tsx
export default function Home() {
  return <main className="p-12">Storefront coming in the next task.</main>;
}
```

- [ ] **Step 12: Verify**

Run: `cd frontend && npx tsc --noEmit && npm run lint`
Expected: both exit 0.

- [ ] **Step 13: Commit**

```bash
cd frontend
git add -A
git commit -m "feat: add try-on engine hooks and shared components"
```

---

### Task 9: Catalog feature and storefront (Feature 1)

**Files:**
- Create: `frontend/features/catalog/{types.ts,api.ts,store.ts,index.ts}`
- Create: `frontend/features/catalog/hooks/{useProducts.ts,useProduct.ts}`
- Create: `frontend/features/catalog/components/{ProductCard.tsx,ProductGrid.tsx,ProductModal.tsx,StorefrontPage.tsx}`
- Modify: `frontend/app/page.tsx`

**Interfaces:**
- Consumes: `useTryOnJob`, `SourceTabs`, `PresetGallery`, `UploadDropzone`, `ResultCanvas` from `@/features/try-on` (Task 8); `GET /api/v1/products` (Task 6).
- Produces: `StorefrontPage` (default export target of `app/page.tsx`), `useProductModalStore`.

- [ ] **Step 1: Types and API**

Create `frontend/features/catalog/types.ts`:

```ts
import type { GarmentCategory } from '@/features/try-on';

export interface ProductSummary {
  id: string;
  name: string;
  slug: string;
  price: string;
  category: string;
  imageUrl: string;
  garmentCategory: GarmentCategory;
}

export interface ProductDetail extends ProductSummary {
  description: string;
}
```

Create `frontend/features/catalog/api.ts`:

```ts
import { apiFetch } from '@/lib/api';
import type { ProductDetail, ProductSummary } from './types';

export function getProducts(): Promise<ProductSummary[]> {
  return apiFetch<ProductSummary[]>('/api/v1/products');
}

export function getProduct(slug: string): Promise<ProductDetail> {
  return apiFetch<ProductDetail>(`/api/v1/products/${slug}`);
}
```

- [ ] **Step 2: Hooks**

Create `frontend/features/catalog/hooks/useProducts.ts`:

```ts
'use client';

import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import { getProducts } from '../api';

export function useProducts() {
  return useQuery({ queryKey: queryKeys.products.list(), queryFn: getProducts });
}
```

Create `frontend/features/catalog/hooks/useProduct.ts`:

```ts
'use client';

import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import { getProduct } from '../api';

export function useProduct(slug: string | null) {
  return useQuery({
    queryKey: queryKeys.products.detail(slug ?? ''),
    queryFn: () => getProduct(slug as string),
    enabled: Boolean(slug),
  });
}
```

- [ ] **Step 3: Modal store**

Create `frontend/features/catalog/store.ts`:

```ts
'use client';

import { create } from 'zustand';

/** Feature-local UI state. Server state lives in React Query, never here. */
interface ProductModalStore {
  openSlug: string | null;
  open: (slug: string) => void;
  close: () => void;
}

export const useProductModalStore = create<ProductModalStore>((set) => ({
  openSlug: null,
  open: (slug) => set({ openSlug: slug }),
  close: () => set({ openSlug: null }),
}));
```

- [ ] **Step 4: Card and grid**

Create `frontend/features/catalog/components/ProductCard.tsx`:

```tsx
'use client';

import Image from 'next/image';
import type { ProductSummary } from '../types';

interface ProductCardProps {
  product: ProductSummary;
  onClick: (slug: string) => void;
}

export function ProductCard({ product, onClick }: ProductCardProps) {
  return (
    <button
      type="button"
      onClick={() => onClick(product.slug)}
      className="group text-left transition hover:opacity-95"
    >
      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-surface">
        <Image
          src={product.imageUrl}
          alt={product.name}
          fill
          sizes="(max-width: 768px) 50vw, 25vw"
          className="object-cover transition group-hover:scale-[1.02]"
        />
      </div>
      <p className="mt-3 text-sm">{product.name}</p>
      <p className="text-sm text-muted">${product.price}</p>
    </button>
  );
}
```

Create `frontend/features/catalog/components/ProductGrid.tsx`:

```tsx
'use client';

import { useProductModalStore } from '../store';
import { useProducts } from '../hooks/useProducts';
import { ProductCard } from './ProductCard';

export function ProductGrid() {
  const { data, isPending, error } = useProducts();
  const open = useProductModalStore((s) => s.open);

  if (error) return <p className="text-sm text-danger">{(error as Error).message}</p>;

  if (isPending) {
    return (
      <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="aspect-[3/4] animate-pulse rounded-xl bg-surface" />
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
      {data.map((product) => (
        <ProductCard key={product.id} product={product} onClick={open} />
      ))}
    </div>
  );
}
```

- [ ] **Step 5: The modal — Feature 1**

Create `frontend/features/catalog/components/ProductModal.tsx`:

```tsx
'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { PresetGallery, SourceTabs, UploadDropzone, useTryOnJob } from '@/features/try-on';
import { cn } from '@/lib/utils';
import { useProduct } from '../hooks/useProduct';
import { useProductModalStore } from '../store';

const PERSON_OPTIONS = [
  { value: 'preset' as const, label: 'Preset' },
  { value: 'upload' as const, label: 'Upload' },
];

export function ProductModal() {
  const openSlug = useProductModalStore((s) => s.openSlug);
  const close = useProductModalStore((s) => s.close);
  const { data: product } = useProduct(openSlug);

  const [personSource, setPersonSource] = useState<'preset' | 'upload'>('preset');
  const [presetId, setPresetId] = useState<string | null>(null);
  const [personFile, setPersonFile] = useState<File | null>(null);
  const [showResult, setShowResult] = useState(true);

  const { start, reset, job, isBusy, error } = useTryOnJob();

  // `reset` is deliberately NOT in the dep array. It is useCallback-stable, but
  // listing it here would still re-run this effect on every mutation state
  // change while the modal is closed.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!openSlug) {
      reset();
      setPresetId(null);
      setPersonFile(null);
      setShowResult(true);
    }
  }, [openSlug]);

  const canGenerate =
    Boolean(product) && (personSource === 'preset' ? Boolean(presetId) : Boolean(personFile));

  const resultReady = job?.status === 'completed' && job.resultUrl;
  const leftImage = resultReady && showResult ? job.resultUrl! : product?.imageUrl;

  return (
    <Dialog open={Boolean(openSlug)} onOpenChange={(open) => !open && close()}>
      <DialogContent className="max-h-[90vh] w-full max-w-4xl overflow-y-auto">
        <DialogHeader className="sr-only">
          <DialogTitle>{product?.name ?? 'Product'}</DialogTitle>
          <DialogDescription>Try this product on with your own photo.</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="space-y-3">
          <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-surface">
            {isBusy ? (
              <div className="h-full w-full animate-pulse bg-surface" />
            ) : leftImage ? (
              <Image src={leftImage} alt={product?.name ?? ''} fill sizes="400px" className="object-cover" />
            ) : null}
          </div>

          {resultReady ? (
            <SourceTabs
              options={[
                { value: 'original', label: 'Original' },
                { value: 'result', label: 'On you' },
              ]}
              value={showResult ? 'result' : 'original'}
              onChange={(v) => setShowResult(v === 'result')}
            />
          ) : null}
        </div>

        <div className="space-y-5">
          <div>
            <h2 className="text-xl font-semibold">{product?.name}</h2>
            <p className="text-lg text-muted">${product?.price}</p>
            <p className="mt-2 text-sm text-muted">{product?.description}</p>
          </div>

          <div className="space-y-3">
            <p className="text-sm font-medium">Your photo</p>
            <SourceTabs options={PERSON_OPTIONS} value={personSource} onChange={setPersonSource} />

            {personSource === 'preset' ? (
              <PresetGallery selectedId={presetId} onSelect={setPresetId} />
            ) : (
              <UploadDropzone label="Upload your photo" file={personFile} onChange={setPersonFile} />
            )}

            <p className="text-xs text-muted">
              Full body, front-facing, plain background works best.
            </p>
          </div>

          {error ? <p className="text-sm text-danger">{error}</p> : null}

          <button
            type="button"
            disabled={!canGenerate || isBusy}
            onClick={() =>
              start({
                personSource,
                presetModelId: personSource === 'preset' ? (presetId ?? undefined) : undefined,
                personImage: personSource === 'upload' ? (personFile ?? undefined) : undefined,
                garmentSource: 'catalog',
                productId: product?.id,
              })
            }
            className={cn(
              'w-full rounded-lg bg-accent px-4 py-3 text-sm font-medium text-accent-foreground transition',
              (!canGenerate || isBusy) && 'cursor-not-allowed opacity-40',
            )}
          >
            {isBusy ? 'Generating…' : 'Try it on'}
          </button>
        </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
```

Two deliberate choices here:

- The modal renders through shadcn's `Dialog`, so Esc-to-close, focus trapping, scroll locking, and the backdrop come from Radix rather than hand-rolled divs. The visible heading is inside the right column, so `DialogHeader` is `sr-only` — present for screen readers, invisible on screen. Radix warns in the console if a `DialogContent` has no `DialogTitle`.
- `ResultCanvas` is **not** used here. The modal swaps the result into the left pane in place, per the spec's Feature 1 layout. `ResultCanvas` belongs to Task 10.

- [ ] **Step 6: Storefront page and the feature's public API**

Create `frontend/features/catalog/components/StorefrontPage.tsx`:

```tsx
'use client';

import Link from 'next/link';
import { ProductGrid } from './ProductGrid';
import { ProductModal } from './ProductModal';

export function StorefrontPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-12">
      <header className="mb-10 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">The Collection</h1>
        <Link
          href="/try-on"
          className="rounded-lg border border-border px-4 py-2 text-sm hover:bg-surface-hover"
        >
          Virtual Try-On
        </Link>
      </header>

      <ProductGrid />
      <ProductModal />
    </main>
  );
}
```

Create `frontend/features/catalog/index.ts`:

```ts
export { StorefrontPage } from './components/StorefrontPage';
export { useProductModalStore } from './store';
export type { ProductSummary, ProductDetail } from './types';
```

- [ ] **Step 7: Wire the route**

Replace `frontend/app/page.tsx`:

```tsx
import { StorefrontPage } from "@/features/catalog";

// Route files stay thin — all UI lives in the feature.
export default function Home() {
  return <StorefrontPage />;
}
```

- [ ] **Step 8: Verify Feature 1 end to end in a browser**

```bash
cd backend && (npm run dev &) ; cd ../frontend && (npm run dev &) ; sleep 15
open http://localhost:3000
```
Expected, by hand: 10 products in a dark grid → click one → modal opens with image, price, description, a preset gallery → pick a preset → `Try it on` → left pane goes to a pulsing skeleton → within a few seconds it becomes the mock composite → the `Original | On you` toggle appears and switches the left pane between the two. Then stop both servers.

- [ ] **Step 9: Verify types and lint**

Run: `cd frontend && npx tsc --noEmit && npm run lint`
Expected: both exit 0.

- [ ] **Step 10: Commit**

```bash
cd frontend
git add -A
git commit -m "feat: add storefront catalog and product try-on modal"
```

---

### Task 10: Try-on page (Feature 2)

**Files:**
- Create: `frontend/features/try-on/components/TryOnPageView.tsx`
- Modify: `frontend/features/try-on/index.ts` (export it)
- Create: `frontend/app/try-on/page.tsx`

**Interfaces:**
- Consumes: everything from Task 8, plus `useProducts` — imported from `@/features/catalog` through its public API.
- Produces: `TryOnPageView`, rendered by `app/try-on/page.tsx`.

- [ ] **Step 1: Export the products hook from the catalog feature**

Add to `frontend/features/catalog/index.ts`:

```ts
export { useProducts } from './hooks/useProducts';
```

- [ ] **Step 2: Build the page view**

Create `frontend/features/try-on/components/TryOnPageView.tsx`:

```tsx
'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { useProducts } from '@/features/catalog';
import { cn } from '@/lib/utils';
import { useTryOnJob } from '../hooks/useTryOnJob';
import type { GarmentCategory } from '../types';
import { CategorySelect } from './CategorySelect';
import { PresetGallery } from './PresetGallery';
import { ResultCanvas } from './ResultCanvas';
import { SourceTabs } from './SourceTabs';
import { UploadDropzone } from './UploadDropzone';

const PERSON_OPTIONS = [
  { value: 'preset' as const, label: 'Preset' },
  { value: 'upload' as const, label: 'Upload' },
];

const GARMENT_OPTIONS = [
  { value: 'catalog' as const, label: 'Catalog' },
  { value: 'upload' as const, label: 'Upload' },
];

export function TryOnPageView() {
  const [personSource, setPersonSource] = useState<'preset' | 'upload'>('preset');
  const [presetId, setPresetId] = useState<string | null>(null);
  const [personFile, setPersonFile] = useState<File | null>(null);

  const [garmentSource, setGarmentSource] = useState<'catalog' | 'upload'>('catalog');
  const [productId, setProductId] = useState<string | null>(null);
  const [garmentFile, setGarmentFile] = useState<File | null>(null);
  const [category, setCategory] = useState<GarmentCategory | null>(null);

  const { data: products } = useProducts();
  const { start, reset, job, isBusy, error } = useTryOnJob();

  const personReady = personSource === 'preset' ? Boolean(presetId) : Boolean(personFile);
  const garmentReady =
    garmentSource === 'catalog' ? Boolean(productId) : Boolean(garmentFile) && Boolean(category);
  const canGenerate = personReady && garmentReady && !isBusy;

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="flex w-full flex-col border-border md:w-[380px] md:border-r">
        <div className="flex-1 space-y-8 overflow-y-auto p-6">
          <Link href="/" className="text-sm text-muted hover:text-foreground">
            ← Virtual Try-On
          </Link>

          <section className="space-y-3">
            <p className="text-sm font-medium">1. Your photo</p>
            <SourceTabs options={PERSON_OPTIONS} value={personSource} onChange={setPersonSource} />
            {personSource === 'preset' ? (
              <PresetGallery selectedId={presetId} onSelect={setPresetId} />
            ) : (
              <UploadDropzone label="Upload your photo" file={personFile} onChange={setPersonFile} />
            )}
            <p className="text-xs text-muted">Full body, front-facing, plain background.</p>
          </section>

          <section className="space-y-3">
            <p className="text-sm font-medium">2. Garment</p>
            <SourceTabs options={GARMENT_OPTIONS} value={garmentSource} onChange={setGarmentSource} />

            {garmentSource === 'catalog' ? (
              <div className="grid grid-cols-4 gap-2">
                {(products ?? []).map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => setProductId(product.id)}
                    aria-label={product.name}
                    className={cn(
                      'relative aspect-[3/4] overflow-hidden rounded-lg ring-2 transition',
                      productId === product.id ? 'ring-accent' : 'ring-transparent hover:ring-border',
                    )}
                  >
                    <Image src={product.imageUrl} alt={product.name} fill sizes="120px" className="object-cover" />
                  </button>
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                <UploadDropzone label="Upload a garment" file={garmentFile} onChange={setGarmentFile} />
                <CategorySelect value={category} onChange={setCategory} />
              </div>
            )}
          </section>
        </div>

        <div className="border-t border-border p-6">
          <button
            type="button"
            disabled={!canGenerate}
            onClick={() =>
              start({
                personSource,
                presetModelId: personSource === 'preset' ? (presetId ?? undefined) : undefined,
                personImage: personSource === 'upload' ? (personFile ?? undefined) : undefined,
                garmentSource,
                productId: garmentSource === 'catalog' ? (productId ?? undefined) : undefined,
                garmentImage: garmentSource === 'upload' ? (garmentFile ?? undefined) : undefined,
                garmentCategory: garmentSource === 'upload' ? (category ?? undefined) : undefined,
              })
            }
            className={cn(
              'w-full rounded-lg bg-accent px-4 py-3 text-sm font-medium text-accent-foreground transition',
              !canGenerate && 'cursor-not-allowed opacity-40',
            )}
          >
            {isBusy ? 'Generating…' : 'Generate'}
          </button>
        </div>
      </aside>

      <section className="min-h-[60vh] flex-1 p-6">
        <ResultCanvas job={job} isBusy={isBusy} error={error} onRetry={reset} />
      </section>
    </div>
  );
}
```

- [ ] **Step 3: Export it**

Add to `frontend/features/try-on/index.ts`:

```ts
export { TryOnPageView } from './components/TryOnPageView';
```

- [ ] **Step 4: Add the route**

Create `frontend/app/try-on/page.tsx`:

```tsx
import { TryOnPageView } from "@/features/try-on";

export default function TryOnRoute() {
  return <TryOnPageView />;
}
```

- [ ] **Step 5: Verify Feature 2 by hand**

```bash
cd backend && (npm run dev &) ; cd ../frontend && (npm run dev &) ; sleep 15
open http://localhost:3000/try-on
```
Expected, by hand:
1. Preset person + catalog garment → `Generate` enables → result appears in the right canvas with `Download` and `Try another`.
2. Switch garment to `Upload`, drop in any image → `Generate` stays **disabled** until a category is picked → picking one enables it.
3. Upload a file over 8MB → inline "Keep it under 8MB", no request sent.
4. `Try another` clears back to the empty state.

Then stop both servers.

- [ ] **Step 6: Verify types, lint, and a production build**

Run: `cd frontend && npx tsc --noEmit && npm run lint && npm run build`
Expected: all three exit 0, and the build output lists routes `/` and `/try-on`.

- [ ] **Step 7: Commit**

```bash
cd frontend
git add -A
git commit -m "feat: add standalone virtual try-on page"
```

---

### Task 11: Provider switch check and documentation

**Files:**
- Modify: `CLAUDE.md` (repo root)
- Modify: `backend/.env.example`

- [ ] **Step 1: Confirm the free real-model path actually works**

```bash
cd backend
TRYON_PROVIDER=gradio npx tsx scripts/try-provider.ts
open uploads/results/provider-smoke.png
```
Expected: `gradio wrote …`. The output will look poor because the seeded assets are flat colour placeholders, not real photos — that is expected and is the point of the note in Task 3. If this step fails with a quota or connection error, record the exact error and move on; `mock` remains the development default and nothing else in the plan depends on it.

- [ ] **Step 2: Verify the sweeper deletes expired work**

```bash
cd backend
docker compose exec -T postgres psql -U postgres -d virtual_try_on \
  -c "update \"TryOnJob\" set \"expiresAt\" = now() - interval '1 hour'"
(npm run dev &) ; sleep 8
docker compose exec -T postgres psql -U postgres -d virtual_try_on -tAc 'select count(*) from "TryOnJob"'
ls uploads/results | wc -l
pkill -f "ts-node-dev.*src/server.ts"
```
Expected: the count is `0` and `uploads/results` holds only `.gitkeep` and `provider-smoke.png`. The server log shows `swept N expired try-on job(s)`.

- [ ] **Step 3: Verify restart recovery**

```bash
cd backend
docker compose exec -T postgres psql -U postgres -d virtual_try_on -c \
  "insert into \"TryOnJob\" (id, status, \"personSource\", \"garmentSource\", \"garmentCategory\", provider, \"expiresAt\") values (gen_random_uuid(), 'processing', 'preset', 'catalog', 'tops', 'mock', now() + interval '1 day')"
(npm run dev &) ; sleep 8
docker compose exec -T postgres psql -U postgres -d virtual_try_on -tAc \
  "select status, \"errorMessage\" from \"TryOnJob\""
pkill -f "ts-node-dev.*src/server.ts"
```
Expected: `failed|Interrupted by server restart`.

- [ ] **Step 4: Document the feature in the root `CLAUDE.md`**

Replace the "## Current State" section of `CLAUDE.md` with:

```markdown
## Current State

Both MVP try-on features are implemented: a product modal on the storefront (`/`) and a standalone try-on page (`/try-on`). Both post to `POST /api/v1/try-on` and poll `GET /api/v1/try-on/:id`.

Image generation sits behind `TryOnProvider` (`backend/src/modules/try-on/providers/`), selected by `TRYON_PROVIDER`:

- `mock` — local `sharp` composite. Free, offline, deterministic. **The development default.**
- `gradio` — the public `fashn-ai/fashn-vton-1.5` Space. Free, ZeroGPU-quota-limited, may be paused by its owner. Dev only.
- `fal` — `fal-ai/fashn/tryon/v1.6`, ~$0.075 per image. Production. Requires `FAL_KEY`. Its input field names have never been exercised against a live response — verify them at https://fal.ai/models/fal-ai/fashn/tryon/v1.6/api before first use.

Catalog and preset images live in `backend/uploads/{products,presets}/` and are tracked in git; user uploads and generated results live in `backend/uploads/{files,results}/` and are gitignored and swept after 24h. Both are served to the browser through the `/uploads/*` rewrite in `frontend/next.config.ts` — the images are NOT in `frontend/public/`.

The seeded product and preset images are generated placeholders (`npm run assets:placeholder`). Replace the files in place, keeping the filenames, to use real photos — no code or DB change needed.
```

- [ ] **Step 5: Reset the provider to the development default**

Confirm `backend/.env` still has `TRYON_PROVIDER=mock`. Step 1 set it only for one command, but check.

Run: `cd backend && grep TRYON_PROVIDER .env`
Expected: `TRYON_PROVIDER=mock`

- [ ] **Step 6: Commit anything still outstanding**

```bash
cd backend && git status --short
cd ../frontend && git status --short
```

Commit whatever either repo reports; if both are clean, there is nothing to commit and that is the expected outcome — Tasks 1-10 each committed their own work.

The root `CLAUDE.md` is not in any git repo, so it cannot be committed. That is the known consequence of leaving the repository root unversioned.

---

## Self-Review

**Spec coverage:**

| Spec section | Tasks |
|---|---|
| §1 Feature 1 (modal) | 9 |
| §1 Feature 2 (page) | 10 |
| §2 decision 2 (provider abstraction) | 4 |
| §2 decision 3 (ephemeral, 24h) | 2 (`expiresAt`), 5 (sweeper), 11 (verified) |
| §2 decision 4/4b (seeded catalog, backend-hosted images) | 3, 7 (rewrite) |
| §2 decision 5 (job + polling) | 5 (backend), 8 (`useTryOnJob`) |
| §2 decision 6 (cheap validation) | 5 (multer + `assertLargeEnough`), 8 (client-side pre-check) |
| §2 decision 7 (no tests) | Global Constraints |
| §3 restart recovery | 5 (step 8), 11 (step 3) |
| §3 `/uploads/*` rewrite | 7 |
| §4 data model | 2 |
| §5 API surface, category rules | 5, 6 |
| §5 rate limit | 5 |
| §6 provider table | 4 |
| §7 frontend structure and layout | 8, 9, 10 |
| §8 failure table | 5 (413/415/422/429/timeout), 8 (client 8MB + type), 10 (verified) |
| §9 environment | 1 |

**Placeholder scan:** No `TBD`/`TODO`/"handle errors appropriately". The one deliberately unverified item — fal's input field names — is called out explicitly in Task 4 Step 4 and again in the `CLAUDE.md` text in Task 11, rather than being silently assumed.

**Type consistency:** `TryOnJobResponse` (backend, Task 5) and `TryOnJob` (frontend, Task 8) carry the same five fields. `GarmentCategory` uses the Prisma spelling `one_pieces` everywhere in app code; the hyphenated `one-pieces` appears only inside `CATEGORY_API_VALUE` in Task 4. `getTryOnProvider()` is named identically in Tasks 4 and 5. `useTryOnJob()`'s `{ start, reset, job, isBusy, error }` shape is consumed unchanged in Tasks 9 and 10.

**Known ordering constraint:** `frontend` does not typecheck between Task 8 Step 10 and Step 11 — the placeholder `app/page.tsx` closes that window inside the same task.
