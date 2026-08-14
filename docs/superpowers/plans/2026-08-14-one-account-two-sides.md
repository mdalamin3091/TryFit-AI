# One Account, Two Sides — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the working two-engine try-on demo into a coherent SaaS story — one account with credits, a Trial Room with photo cropping, a history dashboard, and an integrations page that positions the existing `/merchant` page as connected-store configuration.

**Architecture:** Two thin bands wrap the untouched engine layer: identity (`resolveUser`, one header, one middleware) and entitlement (a credit gate inside `createJob`). Merchant state is fields on the user row, not a second entity. Everything the judge sees is either genuinely functional or an honestly-labelled mock.

**Tech Stack:** Express 5 · Prisma 7 (driver adapter, client at `src/generated/client`) · Zod 4 · Next.js 16 App Router · React 19 · Tailwind v4 · TanStack Query v5 · Playwright.

**Spec:** `docs/superpowers/specs/2026-08-14-two-sided-saas-design.md`

## Global Constraints

- **Do not touch the engine layer.** `try-on.registry.ts`, `providers/`, `features/face-overlay/engine/` stay as they are.
- **Backend module convention:** every domain is `src/modules/<name>/<name>.{routes,controller,service,types,validation}.ts`. Controllers never import `prisma`; services never touch `req`/`res`. Register in `src/routes/index.ts`.
- **Every success response** goes through `sendResponse` → `{ success, message, meta, data }`. Every async controller is wrapped in `catchAsync`.
- **Prisma client** imports from `../../generated/client`, never `@prisma/client`. Run `npm run db:generate` after every schema edit.
- **tsconfig:** `noUnusedLocals`, `noUnusedParameters`, `noImplicitReturns` are on. Prefix unused params with `_`.
- **React 19 lint:** never `setState` synchronously in an effect body; never `Date.now()` during render.
- **Next 16:** page props come from generated types (`PageProps<'/route'>`). Read `node_modules/next/dist/docs/` before writing App Router code.
- **Design language:** `font-display` (Instrument Serif) for headings only; `font-mono` uppercase with `tracking-[0.22em]` for every label, button and number; `bg-brand` (brass) for CTAs — **never** `bg-accent`, which is shadcn's dark hover grey.
- **Themes:** define colours as tokens in `app/globals.css`; light on `:root`, dark under `.dark`. Never a bare hex in a component.
- **Contract duplication is manual:** backend `<name>.types.ts` and frontend `features/<name>/types.ts` must be changed together. No codegen.
- **Frontend tests run against a production build** (`next build && next start`). `PW_DEV=1` opts into dev.
- **Backend tests need port 5000 free.** A stray `npm run dev` on `gradio` silently voids `TRYON_PROVIDER=mock` and every try-on test times out.
- **Credits are charged once per `POST /api/v1/try-on`.** That endpoint is the diffusion path by construction — `face_overlay` composites in the browser and never reaches the server — so no per-engine branching is needed anywhere.

**A note on the UI steps.** Backend tasks and shared utilities carry full code.
Presentational components are specified by their exact user-visible copy, their
Tailwind classes and their structure, rather than complete JSX — every one of
them has a close sibling already in the repo to pattern-match (`MerchantDashboard`,
`StatTiles`, `PhotoTryOnPanel`, `CapabilityTable`). Copy the strings **verbatim**:
the tests assert them, and `3 credits`, `Trial Room`, `Store dashboard` and
`Your products stay in your store` each appear in more than one place.

---

## Before Task 1

The branch `feat/two-engine-try-on` is 18 commits ahead of `main` with nothing merged. Review and merge it before stacking three days of new work on top, or accept that this plan lands on the same branch.

`HF_TOKEN` is still unrotated and has appeared in a chat transcript and (briefly) in a tracked file. Rotate at https://huggingface.co/settings/tokens before any screen-share.

---

## Task 1: User model

**Files:**
- Modify: `backend/prisma/schema.prisma`
- Modify: `backend/prisma/seed.ts`
- Test: `backend/tests/api/user.spec.ts`

**Interfaces:**
- Produces: `User` model with `id, email, name?, credits, plan, storePlatform?, storeName?, apiKey?`; `TryOnJob.userId` (nullable).

- [ ] **Step 1: Add the model to `schema.prisma`**

Append after `Product`:

```prisma
/// One account. A consumer and a merchant are the same person at different
/// stages — merchant state is fields here, not a second table.
model User {
  id    String  @id @default(uuid())
  email String  @unique
  name  String?

  credits Int    @default(3)
  plan    String @default("free")

  /// Set when they connect a store from /integrations. Null for a plain consumer.
  storePlatform String?
  storeName     String?
  apiKey        String? @unique

  createdAt DateTime @default(now())

  tryOnJobs TryOnJob[]
}
```

- [ ] **Step 2: Add the nullable FK to `TryOnJob`**

Inside `model TryOnJob`, add the column beside `productId` and the relation beside `product`:

```prisma
  userId String?
```

```prisma
  user User? @relation(fields: [userId], references: [id], onDelete: SetNull)
```

Nullable is load-bearing: every existing job row and every current test keeps working with no backfill, and a job with no user is a job from the reference storefront.

- [ ] **Step 3: Generate and migrate**

```bash
cd backend && npm run db:generate && npm run db:migrate -- --name add_user_account
```

- [ ] **Step 4: Seed the demo user**

In `prisma/seed.ts`, before the final count log, add:

```ts
  // The demo account starts with the full free allowance and an empty history,
  // so a judge watches both move: credits count down and history fills up.
  // Seeding spent history instead would show fixtures where live behaviour is
  // more convincing and costs nothing extra.
  await prisma.user.deleteMany({ where: { email: 'demo@tryfit.ai' } });
  await prisma.user.create({
    data: { email: 'demo@tryfit.ai', name: 'Ashik', credits: 3 },
  });
```

Log the user alongside the existing counts.

**Why three and not one, given the GPU ceiling.** The credit is spent in
`createJob` — at request time, before the job runs — so the balance falls the
instant Generate is clicked. The demo shows `3 → 2 → 1 → 0` in about ten
seconds: the first generation runs on camera with the live-eyewear beat filling
its ~25s, and the other two are fired back-to-back while talking. One visible
wait, three visible decrements.

That costs three generations (~75s GPU) per full run-through, about a quarter of
the 5 min/day free tier. **Rehearse with `TRYON_PROVIDER=mock`** — the credit
path, the counter and the paywall are byte-identical, only the returned image
differs — so rehearsals cost nothing. Spend real quota on one `gradio` run to
confirm the Space is alive, and on the demo itself.

- [ ] **Step 5: Re-seed and verify**

```bash
cd backend && npm run db:seed
```
Expected: the existing `products: 11 presets: 7 events: 240` line, plus a user line.

- [ ] **Step 6: Commit**

```bash
git add backend/prisma
git commit -m "feat(db): add the user account and link it to try-on jobs"
```

---

## Task 2: Identity — resolveUser and the user module

**Files:**
- Create: `backend/src/modules/user/user.types.ts`, `user.validation.ts`, `user.service.ts`, `user.controller.ts`, `user.routes.ts`
- Create: `backend/src/middlewares/resolveUser.ts`
- Modify: `backend/src/routes/index.ts`
- Test: `backend/tests/api/user.spec.ts`

**Interfaces:**
- Consumes: `User` (Task 1).
- Produces: `userService.signIn(email, name?) → UserResponse` · `userService.getById(id) → UserResponse | null` · `userService.connectStore(id, platform, storeName) → UserResponse` · `resolveUser` middleware setting `req.userId` from `x-tryfit-user` · `GET /api/v1/users/me` · `POST /api/v1/users/sign-in` · `PATCH /api/v1/users/me/store`.

- [ ] **Step 1: Write the failing tests**

`backend/tests/api/user.spec.ts`:

```ts
import { test, expect } from '@playwright/test';
import { dataOf, errorOf } from '../helpers/api';

interface UserResponse {
  id: string;
  email: string;
  name: string | null;
  credits: number;
  plan: string;
  storePlatform: string | null;
  storeName: string | null;
  apiKey: string | null;
}

test.describe('user account', () => {
  test('signing in with a new email creates an account with 3 credits', async ({ request }) => {
    const email = `new-${Date.now()}@example.com`;
    const response = await request.post('/api/v1/users/sign-in', { data: { email } });
    expect(response.status()).toBe(200);

    const user = await dataOf<UserResponse>(response);
    expect(user.email).toBe(email);
    expect(user.credits).toBe(3);
    expect(user.plan).toBe('free');
    // A plain consumer has connected nothing.
    expect(user.storePlatform).toBeNull();
  });

  test('signing in again returns the same account, not a duplicate', async ({ request }) => {
    const email = `repeat-${Date.now()}@example.com`;
    const first = await dataOf<UserResponse>(
      await request.post('/api/v1/users/sign-in', { data: { email } }),
    );
    const second = await dataOf<UserResponse>(
      await request.post('/api/v1/users/sign-in', { data: { email } }),
    );

    // No passwords: signing in and signing up are the same action.
    expect(second.id).toBe(first.id);
  });

  test('a malformed email is rejected', async ({ request }) => {
    const response = await request.post('/api/v1/users/sign-in', { data: { email: 'nope' } });
    await errorOf(response, 400);
  });

  test('me returns the account named by the header', async ({ request }) => {
    const email = `me-${Date.now()}@example.com`;
    const created = await dataOf<UserResponse>(
      await request.post('/api/v1/users/sign-in', { data: { email } }),
    );

    const me = await dataOf<UserResponse>(
      await request.get('/api/v1/users/me', { headers: { 'x-tryfit-user': created.id } }),
    );
    expect(me.id).toBe(created.id);
  });

  test('me without a header is a 401, not a crash', async ({ request }) => {
    const response = await request.get('/api/v1/users/me');
    await errorOf(response, 401);
  });

  test('connecting a store mints an API key and records the platform', async ({ request }) => {
    const email = `store-${Date.now()}@example.com`;
    const user = await dataOf<UserResponse>(
      await request.post('/api/v1/users/sign-in', { data: { email } }),
    );
    expect(user.apiKey).toBeNull();

    const connected = await dataOf<UserResponse>(
      await request.patch('/api/v1/users/me/store', {
        headers: { 'x-tryfit-user': user.id },
        data: { platform: 'shopify', storeName: 'My Store' },
      }),
    );

    expect(connected.storePlatform).toBe('shopify');
    expect(connected.storeName).toBe('My Store');
    // Generated for real so the integrations page has something to copy. It is
    // never validated — nothing in the MVP authenticates with it.
    // randomBytes(8).toString('hex') — 16 hex characters.
    expect(connected.apiKey).toMatch(/^tf_live_[a-f0-9]{16}$/);
  });

  test('an unknown platform is rejected', async ({ request }) => {
    const user = await dataOf<UserResponse>(
      await request.post('/api/v1/users/sign-in', { data: { email: `bad-${Date.now()}@example.com` } }),
    );
    const response = await request.patch('/api/v1/users/me/store', {
      headers: { 'x-tryfit-user': user.id },
      data: { platform: 'geocities', storeName: 'x' },
    });
    await errorOf(response, 400);
  });
});
```

- [ ] **Step 2: Run and watch it fail**

```bash
cd backend && npx playwright test tests/api/user.spec.ts --reporter=list
```
Expected: every test fails with 404 — the routes do not exist.

- [ ] **Step 3: Write the types**

`backend/src/modules/user/user.types.ts`:

```ts
export interface UserResponse {
  id: string;
  email: string;
  name: string | null;
  credits: number;
  plan: string;
  storePlatform: string | null;
  storeName: string | null;
  apiKey: string | null;
}

export type StorePlatform = 'shopify' | 'woocommerce' | 'custom';
```

- [ ] **Step 4: Write the validation**

`backend/src/modules/user/user.validation.ts`:

```ts
import { z } from 'zod';

export const signInSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(80).optional(),
});

export const connectStoreSchema = z.object({
  platform: z.enum(['shopify', 'woocommerce', 'custom']),
  storeName: z.string().min(1).max(80),
});

export type SignInBody = z.infer<typeof signInSchema>;
export type ConnectStoreBody = z.infer<typeof connectStoreSchema>;
```

- [ ] **Step 5: Write the service**

`backend/src/modules/user/user.service.ts`:

```ts
import { randomBytes } from 'node:crypto';
import type { User } from '../../generated/client';
import prisma from '../../lib/prisma';
import ApiError from '../../utils/ApiError';
import type { StorePlatform, UserResponse } from './user.types';

const toResponse = (user: User): UserResponse => ({
  id: user.id,
  email: user.email,
  name: user.name,
  credits: user.credits,
  plan: user.plan,
  storePlatform: user.storePlatform,
  storeName: user.storeName,
  apiKey: user.apiKey,
});

/** tf_live_ + 16 hex-ish chars. Shown and copied, never verified. */
const mintApiKey = (): string => `tf_live_${randomBytes(8).toString('hex')}`;

/**
 * Sign-in and sign-up are the same action. There is no password, so there is
 * nothing to check — an email either names an existing account or creates one.
 */
const signIn = async (email: string, name?: string): Promise<UserResponse> => {
  const user = await prisma.user.upsert({
    where: { email },
    update: name ? { name } : {},
    create: { email, ...(name ? { name } : {}) },
  });
  return toResponse(user);
};

const getById = async (id: string): Promise<UserResponse> => {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw new ApiError(401, 'Not signed in');
  return toResponse(user);
};

const connectStore = async (
  id: string,
  platform: StorePlatform,
  storeName: string,
): Promise<UserResponse> => {
  const existing = await prisma.user.findUnique({ where: { id } });
  if (!existing) throw new ApiError(401, 'Not signed in');

  const user = await prisma.user.update({
    where: { id },
    // Keep the key stable across reconnects, so a merchant who switches
    // platform does not silently invalidate a key they already pasted.
    data: { storePlatform: platform, storeName, apiKey: existing.apiKey ?? mintApiKey() },
  });
  return toResponse(user);
};

export const userService = { signIn, getById, connectStore };
```

- [ ] **Step 6: Write the middleware**

`backend/src/middlewares/resolveUser.ts`:

```ts
import { NextFunction, Request, Response } from 'express';
import ApiError from '../utils/ApiError';

declare module 'express-serve-static-core' {
  interface Request {
    userId?: string;
  }
}

/**
 * Identity is one header. There is no session and no password — swapping in
 * real auth later means rewriting this file and nothing else, because every
 * call site receives a user id either way.
 */
export const requireUser = (req: Request, _res: Response, next: NextFunction): void => {
  const id = req.header('x-tryfit-user');
  if (!id) {
    next(new ApiError(401, 'Not signed in'));
    return;
  }
  req.userId = id;
  next();
};

/** Same, but a missing header is allowed — used by the try-on endpoint, which
 *  still serves the reference storefront anonymously. */
export const optionalUser = (req: Request, _res: Response, next: NextFunction): void => {
  const id = req.header('x-tryfit-user');
  if (id) req.userId = id;
  next();
};
```

- [ ] **Step 7: Write the controller and routes**

`backend/src/modules/user/user.controller.ts`:

```ts
import { Request, Response } from 'express';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { userService } from './user.service';
import { connectStoreSchema, signInSchema } from './user.validation';

export const signIn = catchAsync(async (req: Request, res: Response) => {
  const body = signInSchema.parse(req.body);
  const user = await userService.signIn(body.email, body.name);
  sendResponse(res, { statusCode: 200, success: true, message: 'Signed in', data: user });
});

export const getMe = catchAsync(async (req: Request, res: Response) => {
  const user = await userService.getById(req.userId as string);
  sendResponse(res, { statusCode: 200, success: true, message: 'Account', data: user });
});

export const connectStore = catchAsync(async (req: Request, res: Response) => {
  const body = connectStoreSchema.parse(req.body);
  const user = await userService.connectStore(req.userId as string, body.platform, body.storeName);
  sendResponse(res, { statusCode: 200, success: true, message: 'Store connected', data: user });
});
```

`backend/src/modules/user/user.routes.ts`:

```ts
import { Router } from 'express';
import { requireUser } from '../../middlewares/resolveUser';
import { connectStore, getMe, signIn } from './user.controller';

const router = Router();

router.post('/sign-in', signIn);
router.get('/me', requireUser, getMe);
router.patch('/me/store', requireUser, connectStore);

export default router;
```

Register in `backend/src/routes/index.ts` as `router.use('/users', userRouter);`.

- [ ] **Step 8: Run the tests**

```bash
cd backend && npx playwright test tests/api/user.spec.ts --reporter=list
```
Expected: 7 passed.

- [ ] **Step 9: Type-check, lint, commit**

```bash
cd backend && npm run type-check && npm run lint
git add backend/src backend/tests
git commit -m "feat(api): add the one-account user model and store connection"
```

---

## Task 3: Credit gate

**Files:**
- Modify: `backend/src/modules/try-on/try-on.service.ts`
- Modify: `backend/src/modules/try-on/try-on.types.ts`
- Modify: `backend/src/modules/try-on/try-on.controller.ts`
- Modify: `backend/src/modules/try-on/try-on.routes.ts`
- Test: `backend/tests/api/credits.spec.ts`

**Interfaces:**
- Consumes: `optionalUser` (Task 2), `CreateJobInput`.
- Produces: `CreateJobInput.userId?: string` · `402` with `{ credits: 0 }` in `meta` · a credit refunded when a job fails.

- [ ] **Step 1: Write the failing tests**

`backend/tests/api/credits.spec.ts`:

```ts
import { test, expect, type APIRequestContext } from '@playwright/test';
import { dataOf } from '../helpers/api';

// Credits are a per-user counter; parallel jobs for one user would race.
test.describe.configure({ mode: 'serial' });

interface UserResponse { id: string; credits: number }

async function newUser(request: APIRequestContext): Promise<UserResponse> {
  return dataOf<UserResponse>(
    await request.post('/api/v1/users/sign-in', { data: { email: `c-${Date.now()}-${Math.random()}@e.com` } }),
  );
}

async function creditsOf(request: APIRequestContext, id: string): Promise<number> {
  const user = await dataOf<UserResponse>(
    await request.get('/api/v1/users/me', { headers: { 'x-tryfit-user': id } }),
  );
  return user.credits;
}

/** A minimal valid try-on: preset person + catalog garment. */
async function startTryOn(request: APIRequestContext, userId: string) {
  const presets = await dataOf<Array<{ id: string }>>(await request.get('/api/v1/preset-models'));
  const products = await dataOf<Array<{ id: string; tryOnCategory: string }>>(
    await request.get('/api/v1/products'),
  );
  const garment = products.find((p) => p.tryOnCategory === 'clothing')!;

  return request.post('/api/v1/try-on', {
    headers: { 'x-tryfit-user': userId },
    multipart: {
      personSource: 'preset',
      presetModelId: presets[0]!.id,
      garmentSource: 'catalog',
      productId: garment.id,
    },
  });
}

test.describe('credits', () => {
  test('a try-on spends exactly one credit', async ({ request }) => {
    const user = await newUser(request);
    expect(await creditsOf(request, user.id)).toBe(3);

    const response = await startTryOn(request, user.id);
    expect(response.status()).toBe(202);

    expect(await creditsOf(request, user.id)).toBe(2);
  });

  test('an anonymous try-on still works and spends nothing', async ({ request }) => {
    const presets = await dataOf<Array<{ id: string }>>(await request.get('/api/v1/preset-models'));
    const products = await dataOf<Array<{ id: string; tryOnCategory: string }>>(
      await request.get('/api/v1/products'),
    );
    const garment = products.find((p) => p.tryOnCategory === 'clothing')!;

    // The reference storefront has no account behind it and must keep working.
    const response = await request.post('/api/v1/try-on', {
      multipart: {
        personSource: 'preset',
        presetModelId: presets[0]!.id,
        garmentSource: 'catalog',
        productId: garment.id,
      },
    });
    expect(response.status()).toBe(202);
  });

  test('a user at zero credits is refused with 402', async ({ request }) => {
    const user = await newUser(request);
    for (let i = 0; i < 3; i += 1) {
      expect((await startTryOn(request, user.id)).status()).toBe(202);
    }
    expect(await creditsOf(request, user.id)).toBe(0);

    const refused = await startTryOn(request, user.id);
    // 402 Payment Required, not 403: the request is well-formed and the user is
    // known — they have simply run out of what they bought.
    expect(refused.status()).toBe(402);

    const body = (await refused.json()) as { message: string };
    expect(body.message).toMatch(/credit/i);
  });

  test('an unknown user id is refused rather than silently granted', async ({ request }) => {
    const presets = await dataOf<Array<{ id: string }>>(await request.get('/api/v1/preset-models'));
    const products = await dataOf<Array<{ id: string; tryOnCategory: string }>>(
      await request.get('/api/v1/products'),
    );
    const garment = products.find((p) => p.tryOnCategory === 'clothing')!;

    const response = await request.post('/api/v1/try-on', {
      headers: { 'x-tryfit-user': '00000000-0000-0000-0000-000000000000' },
      multipart: {
        personSource: 'preset',
        presetModelId: presets[0]!.id,
        garmentSource: 'catalog',
        productId: garment.id,
      },
    });
    expect(response.status()).toBe(401);
  });
});
```

- [ ] **Step 2: Run and watch it fail**

```bash
cd backend && npx playwright test tests/api/credits.spec.ts --reporter=list
```
Expected: the spend and 402 tests fail — credits never move.

- [ ] **Step 3: Thread `userId` through the input type**

In `try-on.types.ts`, add to `CreateJobInput`:

```ts
  userId?: string | undefined;
```

- [ ] **Step 4: Charge inside `createJob`**

In `try-on.service.ts`, immediately inside the `try {` block of `createJob`, before `assertLargeEnough`:

```ts
    // Every request that reaches this endpoint is the diffusion path — eyewear
    // composites in the browser and never arrives here — so one request is one
    // credit, with no per-engine branching anywhere.
    //
    // Anonymous requests are free: the reference storefront has no account
    // behind it, and a shop demoing the layer should not need one.
    if (input.userId) {
      const user = await prisma.user.findUnique({ where: { id: input.userId } });
      if (!user) throw new ApiError(401, 'Not signed in');
      if (user.credits <= 0) {
        throw new ApiError(402, 'You have used all your free try-ons. Upgrade to continue.');
      }
      await prisma.user.update({
        where: { id: input.userId },
        data: { credits: { decrement: 1 } },
      });
    }
```

Then add `userId: input.userId ?? null,` to the `prisma.tryOnJob.create` data block.

- [ ] **Step 5: Refund a failed generation**

Find the failure branch of `processJob` — where the job is marked `failed` — and add immediately after the status update:

```ts
    // Charging for a generation that never arrived is the kind of thing a user
    // notices once and never forgets. Refund on the way out.
    if (job.userId) {
      await prisma.user
        .update({ where: { id: job.userId }, data: { credits: { increment: 1 } } })
        .catch(() => undefined);
    }
```

If the failure path does not already load the job row with `userId`, select it.

- [ ] **Step 6: Pass the header through the controller and route**

In `try-on.routes.ts`, insert `optionalUser` before the limiter:

```ts
router.post('/', optionalUser, createLimiter, uploadTryOnImages, createTryOn);
```

In `try-on.controller.ts`, add `userId: req.userId,` to the `tryOnService.createJob({ ... })` call.

- [ ] **Step 7: Run the tests**

```bash
cd backend && npx playwright test tests/api/credits.spec.ts tests/api/try-on.spec.ts --reporter=list
```
Expected: all pass. The existing try-on specs send no header, so they exercise the anonymous path unchanged.

- [ ] **Step 8: Full backend suite, then commit**

```bash
cd backend && npx playwright test --reporter=line && npm run type-check && npm run lint
git add backend/src backend/tests
git commit -m "feat(try-on): spend a credit per generation and refund on failure"
```

---

## Task 4: Try-on history endpoint

**Files:**
- Modify: `backend/src/modules/try-on/try-on.service.ts`, `try-on.controller.ts`, `try-on.routes.ts`
- Test: `backend/tests/api/history.spec.ts`

**Interfaces:**
- Consumes: `requireUser` (Task 2), `TryOnJob.userId` (Task 1).
- Produces: `GET /api/v1/try-on/history` → `HistoryEntry[]` where `HistoryEntry = { id, status, resultUrl, productName, createdAt }`.

- [ ] **Step 1: Write the failing test**

`backend/tests/api/history.spec.ts`:

```ts
import { test, expect } from '@playwright/test';
import { dataOf, errorOf } from '../helpers/api';

interface HistoryEntry {
  id: string;
  status: string;
  resultUrl: string | null;
  productName: string | null;
  createdAt: string;
}

test.describe('try-on history', () => {
  test('is empty for a brand-new account', async ({ request }) => {
    const user = await dataOf<{ id: string }>(
      await request.post('/api/v1/users/sign-in', { data: { email: `h-${Date.now()}@e.com` } }),
    );

    const history = await dataOf<HistoryEntry[]>(
      await request.get('/api/v1/try-on/history', { headers: { 'x-tryfit-user': user.id } }),
    );
    expect(history).toEqual([]);
  });

  test('lists a job started by that account, newest first', async ({ request }) => {
    const user = await dataOf<{ id: string }>(
      await request.post('/api/v1/users/sign-in', { data: { email: `h2-${Date.now()}@e.com` } }),
    );
    const presets = await dataOf<Array<{ id: string }>>(await request.get('/api/v1/preset-models'));
    const products = await dataOf<Array<{ id: string; tryOnCategory: string; name: string }>>(
      await request.get('/api/v1/products'),
    );
    const garment = products.find((p) => p.tryOnCategory === 'clothing')!;

    await request.post('/api/v1/try-on', {
      headers: { 'x-tryfit-user': user.id },
      multipart: {
        personSource: 'preset',
        presetModelId: presets[0]!.id,
        garmentSource: 'catalog',
        productId: garment.id,
      },
    });

    const history = await dataOf<HistoryEntry[]>(
      await request.get('/api/v1/try-on/history', { headers: { 'x-tryfit-user': user.id } }),
    );
    expect(history).toHaveLength(1);
    // The card needs something to label the result with.
    expect(history[0]!.productName).toBe(garment.name);
  });

  test('never leaks another account history', async ({ request }) => {
    const a = await dataOf<{ id: string }>(
      await request.post('/api/v1/users/sign-in', { data: { email: `h3-${Date.now()}@e.com` } }),
    );
    const history = await dataOf<HistoryEntry[]>(
      await request.get('/api/v1/try-on/history', { headers: { 'x-tryfit-user': a.id } }),
    );
    // The seeded demo account has jobs; a fresh account must not see them.
    expect(history).toEqual([]);
  });

  test('requires a signed-in account', async ({ request }) => {
    await errorOf(await request.get('/api/v1/try-on/history'), 401);
  });
});
```

- [ ] **Step 2: Run and watch it fail**

```bash
cd backend && npx playwright test tests/api/history.spec.ts --reporter=list
```
Expected: 404 — `/history` is swallowed by `/:id` or missing.

- [ ] **Step 3: Add the service function**

In `try-on.service.ts`:

```ts
export interface HistoryEntry {
  id: string;
  status: string;
  resultUrl: string | null;
  productName: string | null;
  createdAt: string;
}

const listHistory = async (userId: string): Promise<HistoryEntry[]> => {
  const jobs = await prisma.tryOnJob.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 24,
    include: { product: { select: { name: true } } },
  });

  return jobs.map((job) => ({
    id: job.id,
    status: job.status,
    resultUrl: job.resultPath ? toPublicUrl(job.resultPath) : null,
    productName: job.product?.name ?? null,
    createdAt: job.createdAt.toISOString(),
  }));
};
```

Add `listHistory` to the exported `tryOnService` object.

- [ ] **Step 4: Add the controller and route**

Controller:

```ts
export const getHistory = catchAsync(async (req: Request, res: Response) => {
  const history = await tryOnService.listHistory(req.userId as string);
  sendResponse(res, { statusCode: 200, success: true, message: 'History', data: history });
});
```

Route — **must be declared before `/:id`**, exactly as `/:id/capabilities` is in the product router, or the literal segment is swallowed by the parameter:

```ts
router.get('/history', requireUser, getHistory);
router.get('/:id', getTryOn);
```

- [ ] **Step 5: Run the tests, then commit**

```bash
cd backend && npx playwright test tests/api/history.spec.ts --reporter=list
npm run type-check && npm run lint
git add backend/src backend/tests
git commit -m "feat(api): list a user's try-on history"
```

---

## Task 5: Frontend account plumbing

**Files:**
- Create: `frontend/features/account/types.ts`, `api.ts`, `hooks/useUser.ts`, `index.ts`
- Modify: `frontend/lib/query-keys.ts`, `frontend/lib/api.ts`
- Test: covered by Tasks 6–8

**Interfaces:**
- Consumes: `GET /users/me`, `POST /users/sign-in`, `PATCH /users/me/store` (Task 2).
- Produces: `useUser() → { user, isLoading }` · `useSignIn()` · `useConnectStore()` · `getUserId()` / `setUserId()` (localStorage) · `queryKeys.user`, `queryKeys.history`.

- [ ] **Step 1: Mirror the backend types**

`frontend/features/account/types.ts` — copy `UserResponse` and `StorePlatform` from `backend/src/modules/user/user.types.ts` verbatim as `User` and `StorePlatform`. The contract is duplicated by hand; changing one side means changing the other.

- [ ] **Step 2: Send the header on every request**

In `frontend/lib/api.ts`, inside `apiFetch`, merge the stored id into the headers:

```ts
// Identity is one header, read from localStorage. Server-side there is no
// localStorage and no user — SSR renders the signed-out view and the client
// refetches, which is correct rather than a limitation.
const userId = typeof window === 'undefined' ? null : localStorage.getItem('tryfit.userId');
```

Then spread `...(userId ? { 'x-tryfit-user': userId } : {})` into the request headers.

- [ ] **Step 3: Add the query keys**

In `frontend/lib/query-keys.ts`, add `user: ['user'] as const` and `history: ['try-on', 'history'] as const`. No inline key arrays anywhere else, or invalidation misses.

- [ ] **Step 4: Write the hooks**

`frontend/features/account/hooks/useUser.ts`:

```ts
'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import type { StorePlatform, User } from '../types';

const STORAGE_KEY = 'tryfit.userId';

export const getUserId = (): string | null =>
  typeof window === 'undefined' ? null : localStorage.getItem(STORAGE_KEY);

export const setUserId = (id: string): void => localStorage.setItem(STORAGE_KEY, id);

export function useUser() {
  const query = useQuery({
    queryKey: queryKeys.user,
    // Returns null rather than throwing when signed out: "no account" is a
    // normal state on the storefront, not an error.
    queryFn: () => apiFetch<User>('/api/v1/users/me').catch(() => null),
    enabled: typeof window !== 'undefined' && Boolean(getUserId()),
  });

  return { user: query.data ?? null, isLoading: query.isLoading };
}

export function useSignIn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (email: string) =>
      apiFetch<User>('/api/v1/users/sign-in', {
        method: 'POST',
        body: JSON.stringify({ email }),
        headers: { 'Content-Type': 'application/json' },
      }),
    onSuccess: (user) => {
      setUserId(user.id);
      queryClient.setQueryData(queryKeys.user, user);
    },
  });
}

export function useConnectStore() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { platform: StorePlatform; storeName: string }) =>
      apiFetch<User>('/api/v1/users/me/store', {
        method: 'PATCH',
        body: JSON.stringify(input),
        headers: { 'Content-Type': 'application/json' },
      }),
    onSuccess: (user) => queryClient.setQueryData(queryKeys.user, user),
  });
}
```

Export all four plus the `User` type from `features/account/index.ts`.

- [ ] **Step 5: Type-check and commit**

```bash
cd frontend && ./node_modules/.bin/tsc --noEmit && npm run lint
git add frontend/features/account frontend/lib
git commit -m "feat(web): add account state and the identity header"
```

---

## Task 6: Sign-in page and the global nav

**Files:**
- Create: `frontend/app/signin/page.tsx`, `frontend/features/account/components/SignInForm.tsx`
- Create: `frontend/shared/components/AppNav.tsx`
- Modify: `frontend/app/layout.tsx`
- Test: `frontend/tests/account.spec.ts`

**Interfaces:**
- Consumes: `useUser`, `useSignIn` (Task 5).
- Produces: `AppNav` rendered on every route; `/signin` writing `tryfit.userId`.

- [ ] **Step 1: Write the failing tests**

`frontend/tests/account.spec.ts`:

```ts
import { test, expect } from '@playwright/test';

test.describe('account', () => {
  test('the nav is on every route, including the storefront', async ({ page }) => {
    // The nav is the framing device: it tells a judge that the storefront is
    // one surface of a product, not the product.
    for (const url of ['/', '/try-on', '/product/oversized-graphic-tee']) {
      await page.goto(url);
      await expect(page.getByRole('link', { name: 'Trial Room' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Integrations' })).toBeVisible();
    }
  });

  test('signed out, the nav offers sign in', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
  });

  test('signing in stores the account and shows the credit balance', async ({ page }) => {
    await page.goto('/signin');
    await page.getByLabel('Email').fill(`ui-${Date.now()}@example.com`);
    await page.getByRole('button', { name: 'Continue' }).click();

    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText('3 credits')).toBeVisible();
  });

  test('the balance survives a reload', async ({ page }) => {
    await page.goto('/signin');
    await page.getByLabel('Email').fill(`ui2-${Date.now()}@example.com`);
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    await page.reload();
    await expect(page.getByText('3 credits')).toBeVisible();
  });

  test('an invalid email does not submit', async ({ page }) => {
    await page.goto('/signin');
    await page.getByLabel('Email').fill('nope');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page).toHaveURL(/\/signin/);
  });
});
```

- [ ] **Step 2: Run and watch it fail**

```bash
cd frontend && npx playwright test tests/account.spec.ts --project=chromium --reporter=list
```

- [ ] **Step 3: Build `AppNav`**

`frontend/shared/components/AppNav.tsx`:

```tsx
'use client';

import Link from 'next/link';
import { useUser } from '@/features/account';
import { ThemeToggle } from './ThemeToggle';

/**
 * The framing device. Rendered on every route including the storefront, so a
 * judge landing on `/` sees immediately that the shop is one surface of a
 * product rather than the product itself — the job a landing page would have
 * done, at half the cost and without moving the storefront.
 */
export function AppNav() {
  const { user } = useUser();

  return (
    <header className="flex items-center justify-between gap-4 border-b border-border px-6 py-3 md:px-10">
      <div className="flex items-center gap-6">
        <Link href="/" className="font-display text-xl leading-none">
          TryFit
        </Link>
        <nav className="flex items-center gap-5">
          <Link
            href="/try-on"
            className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted transition-colors hover:text-foreground"
          >
            Trial Room
          </Link>
          <Link
            href="/integrations"
            className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted transition-colors hover:text-foreground"
          >
            Integrations
          </Link>
        </nav>
      </div>

      <div className="flex items-center gap-3">
        <ThemeToggle />
        {user ? (
          <>
            {/* Exact copy — several specs assert this single string. */}
            <span className="rounded-full border border-border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.22em] text-brand">
              {user.credits} credits
            </span>
            <Link
              href="/dashboard"
              className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted transition-colors hover:text-foreground"
            >
              Profile
            </Link>
          </>
        ) : (
          <Link
            href="/signin"
            className="rounded-full bg-brand px-5 py-2 font-mono text-[10px] uppercase tracking-[0.22em] text-brand-foreground transition-opacity hover:opacity-90"
          >
            Sign in
          </Link>
        )}
      </div>
    </header>
  );
}
```

On a phone the two nav links may crowd the credit chip. If they do, hide the
link labels below `sm:` rather than wrapping the bar to two rows — the demo
device is a phone and a two-row header eats the camera viewport.

- [ ] **Step 4: Mount it**

In `app/layout.tsx`, render `<AppNav />` inside `<Providers>` above `{children}`.

**`/embed` does not exist in this plan**, so there is no route needing to opt out of the shell.

- [ ] **Step 5: Build `/signin`**

A centred card: `font-display` heading "Welcome to TryFit", one labelled email input (`<label htmlFor>` so `getByLabel('Email')` resolves), a brass `Continue` button. On success, `router.push('/dashboard')`.

Below the button, in muted mono:

> Lightweight account flow for this demo. In production this is standard authentication.

Honest, it stops a judge waiting for a verification email, and it is the exact
sentence to say out loud when the sign-in screen appears.

Use `type="email"` and `required` so an invalid address is blocked by the browser without custom validation.

- [ ] **Step 6: Run the tests, then commit**

```bash
cd frontend && npx playwright test tests/account.spec.ts --project=chromium --reporter=list
./node_modules/.bin/tsc --noEmit && npm run lint
git add frontend/app frontend/shared frontend/features frontend/tests
git commit -m "feat(web): add sign-in and the global product nav"
```

---

## Task 7: Photo crop

**Files:**
- Create: `frontend/features/crop/CropModal.tsx`, `frontend/features/crop/crop-image.ts`, `frontend/features/crop/index.ts`
- Modify: `frontend/features/try-on/components/UploadDropzone.tsx`
- Test: `frontend/tests/crop.spec.ts`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: `<CropModal file open onCancel onDone />` where `onDone(file: File)` · `cropToFile(src, area, name) → Promise<File>`.

- [ ] **Step 1: Install the cropper**

```bash
cd frontend && npm install react-easy-crop
```

Hand-rolling pinch-zoom that behaves on Android is a half-day trap, and Android is the demo device.

- [ ] **Step 2: Write the failing test**

`frontend/tests/crop.spec.ts`:

```ts
import { test, expect } from '@playwright/test';

// A 4:3 red PNG, big enough that a crop provably changes its dimensions.
const WIDE_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAMgAAACWCAYAAACb3McZAAAAaklEQVR42u3QMQEAAAjAILV/51nBzwci0CmXBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBD4LrAAB6QABm0mE4wAAAABJRU5ErkJggg==';

test.describe('photo crop', () => {
  test('an uploaded photo opens the cropper before it is accepted', async ({ page }) => {
    await page.goto('/try-on');
    await page.getByRole('button', { name: 'Your photo', exact: true }).click();

    await page.setInputFiles('input[type="file"]', {
      name: 'wide.png',
      mimeType: 'image/png',
      buffer: Buffer.from(WIDE_PNG, 'base64'),
    });

    // Badly framed photos are the largest cause of poor diffusion output, and
    // the user finds out ~25s later. The crop happens before that.
    await expect(page.getByRole('dialog', { name: /crop/i })).toBeVisible();
  });

  test('cancelling leaves no photo selected', async ({ page }) => {
    await page.goto('/try-on');
    await page.getByRole('button', { name: 'Your photo', exact: true }).click();
    await page.setInputFiles('input[type="file"]', {
      name: 'wide.png',
      mimeType: 'image/png',
      buffer: Buffer.from(WIDE_PNG, 'base64'),
    });

    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByTestId('generate')).toHaveText('Choose your photo');
  });

  test('confirming a crop accepts the photo and closes the cropper', async ({ page }) => {
    await page.goto('/try-on');
    await page.getByRole('button', { name: 'Your photo', exact: true }).click();
    await page.setInputFiles('input[type="file"]', {
      name: 'wide.png',
      mimeType: 'image/png',
      buffer: Buffer.from(WIDE_PNG, 'base64'),
    });

    await page.getByRole('button', { name: 'Use this photo' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // The dropzone now shows a preview, so the step reads as done.
    await expect(page.getByRole('button', { name: 'Remove' })).toBeVisible();
  });

  test('the cropper is usable at phone width', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/try-on');
    await page.getByRole('button', { name: 'Your photo', exact: true }).click();
    await page.setInputFiles('input[type="file"]', {
      name: 'wide.png',
      mimeType: 'image/png',
      buffer: Buffer.from(WIDE_PNG, 'base64'),
    });

    const confirm = page.getByRole('button', { name: 'Use this photo' });
    await expect(confirm).toBeVisible();
    const box = await confirm.boundingBox();
    // Thumb-sized, and inside the viewport rather than under the fold.
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.y + box!.height).toBeLessThanOrEqual(844);
  });
});
```

- [ ] **Step 3: Run and watch it fail**

```bash
cd frontend && npx playwright test tests/crop.spec.ts --project=chromium --reporter=list
```

- [ ] **Step 4: Write `crop-image.ts`**

```ts
/** Pixel rectangle in the source image's own coordinates, as react-easy-crop reports it. */
export interface CropArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Renders the chosen rectangle to a canvas and hands back a File, so
 * everything downstream — the dropzone, the multipart POST, the engine — keeps
 * treating it as an ordinary upload.
 */
export async function cropToFile(src: string, area: CropArea, name: string): Promise<File> {
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read that image'));
    img.src = src;
  });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(area.width));
  canvas.height = Math.max(1, Math.round(area.height));

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.drawImage(
    image,
    area.x, area.y, area.width, area.height,
    0, 0, canvas.width, canvas.height,
  );

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png'),
  );
  if (!blob) throw new Error('Could not produce a cropped image');

  return new File([blob], name.replace(/\.\w+$/, '') + '-cropped.png', { type: 'image/png' });
}
```

- [ ] **Step 5: Write `CropModal.tsx`**

A client component: `role="dialog"`, `aria-label="Crop your photo"`, fixed overlay over `bg-background/90`. Inside, a `relative h-[60vh]` container holding `<Cropper>` from `react-easy-crop` with `aspect={3/4}` (portrait, matching what the engine expects), a zoom `<input type="range">`, and two buttons: `Cancel` (bordered) and `Use this photo` (brass, `min-h-[52px]`).

State: `crop`, `zoom`, and `areaPixels` set from `onCropComplete`. On confirm, call `cropToFile` and pass the result to `onDone`.

Create the object URL with `useObjectUrl` from `features/try-on` — it already handles revocation.

**React 19:** all state changes must sit inside the async continuation after `await cropToFile(...)`, never synchronously in an effect body.

- [ ] **Step 6: Wire it into `UploadDropzone`**

`UploadDropzone` currently calls `onChange(next)` at the end of `accept()`. Change it to stash the file in local state and open the modal instead:

```tsx
  // The crop sits between choosing a file and accepting it, so nothing
  // downstream needs to know a crop happened.
  const [pending, setPending] = useState<File | null>(null);
```

`accept()` sets `setPending(next)` after its existing type and size checks. The modal's `onDone` calls `onChange(cropped)` then `setPending(null)`; `onCancel` just clears `pending`.

Gate the whole thing behind a new optional prop `crop?: boolean` defaulting to `true`, so the garment dropzone can opt out — cropping a flat-lay garment adds a step with no benefit.

Pass `crop={false}` at the garment `UploadDropzone` in `TryOnPageView`.

- [ ] **Step 7: Run the tests, then commit**

```bash
cd frontend && npx playwright test tests/crop.spec.ts --project=chromium --reporter=list
./node_modules/.bin/tsc --noEmit && npm run lint
git add frontend/features frontend/tests frontend/package.json frontend/package-lock.json
git commit -m "feat(try-on): crop an uploaded photo before it reaches the engine"
```

---

## Task 8: Credit meter and paywall

**Files:**
- Create: `frontend/features/account/components/PaywallModal.tsx`
- Modify: `frontend/features/try-on/hooks/useTryOnJob.ts`
- Modify: `frontend/features/try-on/components/TryOnPageView.tsx`
- Modify: `frontend/features/product/components/PhotoTryOnPanel.tsx`
- Test: `frontend/tests/paywall.spec.ts`

**Interfaces:**
- Consumes: `useUser` (Task 5), the 402 from Task 3.
- Produces: `<PaywallModal open onClose />`; `useTryOnJob` exposing `isOutOfCredits: boolean`.

- [ ] **Step 1: Write the failing test**

`frontend/tests/paywall.spec.ts`:

```ts
import { test, expect } from '@playwright/test';

const API = 'http://localhost:5000';

test.describe('paywall', () => {
  test('an account at zero credits sees the upgrade prompt, not a silent failure', async ({
    page,
    request,
  }) => {
    const email = `pw-${Date.now()}@example.com`;
    const user = await request
      .post(`${API}/api/v1/users/sign-in`, { data: { email } })
      .then((r) => r.json())
      .then((b: { data: { id: string } }) => b.data);

    // Spend the free credits through the API so the UI starts at zero.
    const presets = await request
      .get(`${API}/api/v1/preset-models`)
      .then((r) => r.json())
      .then((b: { data: Array<{ id: string }> }) => b.data);
    const products = await request
      .get(`${API}/api/v1/products`)
      .then((r) => r.json())
      .then((b: { data: Array<{ id: string; tryOnCategory: string }> }) => b.data);
    const garment = products.find((p) => p.tryOnCategory === 'clothing')!;

    for (let i = 0; i < 3; i += 1) {
      await request.post(`${API}/api/v1/try-on`, {
        headers: { 'x-tryfit-user': user.id },
        multipart: {
          personSource: 'preset',
          presetModelId: presets[0]!.id,
          garmentSource: 'catalog',
          productId: garment.id,
        },
      });
    }

    await page.addInitScript(
      (id) => localStorage.setItem('tryfit.userId', id),
      user.id,
    );
    await page.goto('/try-on');

    await expect(page.getByText('0 credits')).toBeVisible();

    await page.getByRole('button', { name: 'Model 01' }).click();
    await page.getByRole('button', { name: 'Logo Crew Tee' }).click();
    await page.getByTestId('generate').click();

    await expect(page.getByRole('dialog', { name: /out of credits/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /see plans/i })).toBeVisible();
  });

  test('the meter drops after a generation', async ({ page, request }) => {
    const email = `pw2-${Date.now()}@example.com`;
    const user = await request
      .post(`${API}/api/v1/users/sign-in`, { data: { email } })
      .then((r) => r.json())
      .then((b: { data: { id: string } }) => b.data);

    await page.addInitScript((id) => localStorage.setItem('tryfit.userId', id), user.id);
    await page.goto('/try-on');
    await expect(page.getByText('3 credits')).toBeVisible();

    await page.getByRole('button', { name: 'Model 01' }).click();
    await page.getByRole('button', { name: 'Logo Crew Tee' }).click();
    await page.getByTestId('generate').click();

    await expect(page.getByText('2 credits')).toBeVisible({ timeout: 30_000 });
  });
});
```

- [ ] **Step 2: Run and watch it fail**

```bash
cd frontend && npx playwright test tests/paywall.spec.ts --project=chromium --reporter=list
```

- [ ] **Step 3: Surface the 402 in `useTryOnJob`**

`apiFetch` throws on a non-2xx. Catch it in the mutation's error path, detect status 402, and expose `isOutOfCredits`. If the thrown error does not carry a status, add one in `lib/api.ts` — an error class with a `status` field — because the UI cannot distinguish a paywall from a network failure otherwise, and showing "something went wrong" at the paywall is the single most confusing outcome available.

On success, invalidate `queryKeys.user` so the meter re-reads the balance.

- [ ] **Step 4: Build `PaywallModal`**

`role="dialog"`, `aria-label="Out of credits"`. `font-display` heading *"You've used your free try-ons"*, a short line, a brass link to `/pricing` labelled `See plans`, and a bordered `Not now`. Keep it to one screen on a phone.

- [ ] **Step 5: Mount it**

Render from `TryOnPageView` and `PhotoTryOnPanel` when `isOutOfCredits` is true.

- [ ] **Step 6: Run, then commit**

```bash
cd frontend && npx playwright test tests/paywall.spec.ts --project=chromium --reporter=list
./node_modules/.bin/tsc --noEmit && npm run lint
git add frontend/features frontend/lib frontend/tests
git commit -m "feat(web): show the credit balance and the upgrade prompt at zero"
```

---

## Task 9: Dashboard

**Files:**
- Create: `frontend/app/dashboard/page.tsx`
- Create: `frontend/features/account/components/AccountSummary.tsx`, `HistoryGrid.tsx`
- Create: `frontend/features/account/hooks/useHistory.ts`
- Test: `frontend/tests/dashboard.spec.ts`

**Interfaces:**
- Consumes: `useUser` (Task 5), `GET /try-on/history` (Task 4).
- Produces: `/dashboard` showing profile, plan, credits and history.

- [ ] **Step 1: Write the failing test**

`frontend/tests/dashboard.spec.ts`:

```ts
import { test, expect } from '@playwright/test';

const API = 'http://localhost:5000';

async function signedInPage(page: import('@playwright/test').Page, request: import('@playwright/test').APIRequestContext) {
  const user = await request
    .post(`${API}/api/v1/users/sign-in`, { data: { email: `d-${Date.now()}-${Math.random()}@e.com` } })
    .then((r) => r.json())
    .then((b: { data: { id: string } }) => b.data);
  await page.addInitScript((id) => localStorage.setItem('tryfit.userId', id), user.id);
  return user;
}

test.describe('dashboard', () => {
  test('shows the account, the plan and the balance on one screen', async ({ page, request }) => {
    const user = await signedInPage(page, request);
    await page.goto('/dashboard');

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByText(user.email ?? '', { exact: false })).toBeVisible();
    await expect(page.getByText('Free', { exact: false })).toBeVisible();
    await expect(page.getByText('3 credits')).toBeVisible();
  });

  test('an empty history says so and points at the Trial Room', async ({ page, request }) => {
    await signedInPage(page, request);
    await page.goto('/dashboard');

    await expect(page.getByText(/no try-ons yet/i)).toBeVisible();
    await expect(page.getByRole('link', { name: /trial room/i }).first()).toBeVisible();
  });

  test('signed out, it sends you to sign in rather than rendering an empty shell', async ({
    page,
  }) => {
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/signin/);
  });
});
```

- [ ] **Step 2: Run and watch it fail**

```bash
cd frontend && npx playwright test tests/dashboard.spec.ts --project=chromium --reporter=list
```

- [ ] **Step 3: Write `useHistory`**

A `useQuery` on `queryKeys.history` calling `apiFetch<HistoryEntry[]>('/api/v1/try-on/history')`, enabled only when `getUserId()` is set. Mirror `HistoryEntry` into `features/account/types.ts`.

- [ ] **Step 4: Build the page**

One route, three stacked sections, matching `/merchant`'s shell (`mx-auto w-full max-w-5xl px-6 py-14`):

1. **Header** — mono eyebrow `Account`, `font-display text-5xl` name or email, and a row of three tiles reusing `/merchant`'s `StatTiles` styling: `Credits`, `Plan`, `Try-ons`.
2. **History** — `HistoryGrid`: `grid-cols-2 md:grid-cols-4`, each card an `aspect-[3/4]` result image with the product name and date in mono beneath. Empty state: *"No try-ons yet."* plus a link to the Trial Room.
3. **Profile** — email, plan, member-since, all read-only. Do not build profile editing.

Redirect to `/signin` when `getUserId()` is null. Do this in an effect with `router.replace`, guarding on `isLoading` so a signed-in user is never bounced during the first fetch.

- [ ] **Step 5: Run, then commit**

```bash
cd frontend && npx playwright test tests/dashboard.spec.ts --project=chromium --reporter=list
./node_modules/.bin/tsc --noEmit && npm run lint
git add frontend/app frontend/features frontend/tests
git commit -m "feat(web): add the account dashboard with credits and history"
```

---

## Task 10: Integrations

**Files:**
- Create: `frontend/app/integrations/page.tsx`
- Create: `frontend/features/integrations/components/IntegrationCard.tsx`, `ConnectPanel.tsx`, `SnippetBlock.tsx`
- Create: `frontend/features/integrations/constants.ts`, `index.ts`
- Test: `frontend/tests/integrations.spec.ts`

**Interfaces:**
- Consumes: `useUser`, `useConnectStore` (Task 5).
- Produces: `/integrations` with four cards; connecting sets `storePlatform` and reveals the API key.

- [ ] **Step 1: Write the failing test**

`frontend/tests/integrations.spec.ts`:

```ts
import { test, expect } from '@playwright/test';

const API = 'http://localhost:5000';

async function signIn(page: import('@playwright/test').Page, request: import('@playwright/test').APIRequestContext) {
  const user = await request
    .post(`${API}/api/v1/users/sign-in`, { data: { email: `i-${Date.now()}-${Math.random()}@e.com` } })
    .then((r) => r.json())
    .then((b: { data: { id: string } }) => b.data);
  await page.addInitScript((id) => localStorage.setItem('tryfit.userId', id), user.id);
  return user;
}

test.describe('integrations', () => {
  test('offers all four paths', async ({ page, request }) => {
    await signIn(page, request);
    await page.goto('/integrations');

    for (const name of ['Shopify', 'WooCommerce', 'Custom website', 'REST API']) {
      await expect(page.getByRole('heading', { name })).toBeVisible();
    }
  });

  test('states that the merchant keeps their catalog', async ({ page, request }) => {
    await signIn(page, request);
    await page.goto('/integrations');

    // This sentence is the entire B2B argument.
    await expect(page.getByText(/your products stay in your store/i).first()).toBeVisible();
  });

  test('connecting a store reveals an API key', async ({ page, request }) => {
    await signIn(page, request);
    await page.goto('/integrations');

    await expect(page.getByText(/tf_live_/)).toHaveCount(0);

    await page.getByRole('button', { name: 'Connect Shopify' }).click();
    await expect(page.getByText(/^tf_live_[a-f0-9]{16}$/)).toBeVisible();
    await expect(page.getByText(/connected/i).first()).toBeVisible();
  });

  test('a connected store unlocks the store dashboard link', async ({ page, request }) => {
    await signIn(page, request);
    await page.goto('/integrations');

    await expect(page.getByRole('link', { name: /store dashboard/i })).toHaveCount(0);

    await page.getByRole('button', { name: 'Connect Shopify' }).click();
    await expect(page.getByRole('link', { name: /store dashboard/i })).toBeVisible();
  });

  test('the custom-site card shows a copyable script tag', async ({ page, request }) => {
    await signIn(page, request);
    await page.goto('/integrations');

    await expect(page.getByText(/cdn\.tryfit\.ai\/widget\.js/)).toBeVisible();
  });
});
```

- [ ] **Step 2: Run and watch it fail**

```bash
cd frontend && npx playwright test tests/integrations.spec.ts --project=chromium --reporter=list
```

- [ ] **Step 3: Write the constants**

`features/integrations/constants.ts` — one entry per path with `id`, `name`, `tagline`, `steps: string[]`, and an optional `snippet`. The custom-site snippet:

```ts
export const WIDGET_SNIPPET = `<script
  src="https://cdn.tryfit.ai/widget.js"
  data-api-key="{API_KEY}">
</script>`;
```

Substitute the real key at render time when one exists, otherwise `tf_live_xxxxx`.

The REST API snippet is a `curl` against the real shape of `POST /api/v1/try-on`, so the documented contract matches the one that exists.

- [ ] **Step 4: Build the page**

Header: mono eyebrow `Integrations`, `font-display` heading *"Add TryFit to your store"*, and one paragraph of positioning.

Then a `grid md:grid-cols-2` of `IntegrationCard`s. Each card: platform name as a `font-display` heading, tagline, numbered steps in mono, and either a `Connect {platform}` button (Shopify, WooCommerce, Custom) or a `SnippetBlock` (REST API).

Every card carries the caption, in muted text:

> **Your products stay in your store.** The plugin reads the product already on the page — ID, image, category. You never re-upload your catalog.

Once `user.storePlatform` is set, the matching card shows `Connected · {storeName}`, the API key in mono with a copy button, and a link to `/merchant` labelled **Store dashboard**.

Label the mocked parts honestly in small muted text — *"Configuration preview. The published app is not part of this build."* An unlabelled mock that a judge discovers is worse than a labelled one they accept.

- [ ] **Step 5: Run, then commit**

```bash
cd frontend && npx playwright test tests/integrations.spec.ts --project=chromium --reporter=list
./node_modules/.bin/tsc --noEmit && npm run lint
git add frontend/app frontend/features frontend/tests
git commit -m "feat(web): add the integrations page and store connection"
```

---

## Task 11: Reframe /merchant

**Files:**
- Modify: `frontend/features/merchant/components/MerchantDashboard.tsx`
- Modify: `frontend/tests/merchant.spec.ts`
- Test: `frontend/tests/merchant.spec.ts`

**Interfaces:**
- Consumes: `useUser` (Task 5).
- Produces: `/merchant` headed by the connected platform.

- [ ] **Step 1: Write the failing test**

Append to `frontend/tests/merchant.spec.ts`:

```ts
test('names the connected platform rather than presenting a separate world', async ({
  page,
  request,
}) => {
  const user = await request
    .post('http://localhost:5000/api/v1/users/sign-in', {
      data: { email: `m-${Date.now()}@e.com` },
    })
    .then((r) => r.json())
    .then((b: { data: { id: string } }) => b.data);

  await request.patch('http://localhost:5000/api/v1/users/me/store', {
    headers: { 'x-tryfit-user': user.id },
    data: { platform: 'shopify', storeName: 'Aurora Apparel' },
  });

  await page.addInitScript((id) => localStorage.setItem('tryfit.userId', id), user.id);
  await page.goto('/merchant');

  // Same account, more capability — not a second dashboard.
  await expect(page.getByText(/connected store/i)).toBeVisible();
  await expect(page.getByText('Aurora Apparel')).toBeVisible();
});

test('explains that this screen stands in for the platform app', async ({ page }) => {
  await page.goto('/merchant');
  await expect(page.getByText(/what the .* app's admin screen shows/i)).toBeVisible();
});
```

- [ ] **Step 2: Run and watch it fail**

```bash
cd frontend && npx playwright test tests/merchant.spec.ts --project=chromium --reporter=list
```

- [ ] **Step 3: Change the header only**

In `MerchantDashboard.tsx`, replace the `Merchant` eyebrow with `Connected store`, and when `user?.storePlatform` is set render `{platform} · {storeName}` beneath the `My Store` heading. Keep the heading, the tiles, the chart, the capability table and the seeded/live line exactly as they are.

Add under the header, in muted text:

> This is what the Shopify app's admin screen shows. Products come from the connected store — nothing is re-uploaded here.

Substitute the connected platform's name when there is one.

- [ ] **Step 4: Run the whole merchant spec, then commit**

```bash
cd frontend && npx playwright test tests/merchant.spec.ts --project=chromium --reporter=list
git add frontend/features frontend/tests
git commit -m "feat(web): frame /merchant as connected-store configuration"
```

---

## Task 12: Pricing (P1 — cut first if time is short)

**Files:**
- Create: `frontend/app/pricing/page.tsx`
- Test: `frontend/tests/pricing.spec.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { test, expect } from '@playwright/test';

test.describe('pricing', () => {
  test('shows both sides of the business', async ({ page }) => {
    await page.goto('/pricing');
    await expect(page.getByRole('heading', { name: /shoppers/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /businesses/i })).toBeVisible();
  });

  test('is honest that payments are not wired up', async ({ page }) => {
    await page.goto('/pricing');
    await page.getByRole('button', { name: /choose plus/i }).click();
    await expect(page.getByText(/not wired up for this demo/i)).toBeVisible();
  });
});
```

- [ ] **Step 2: Build it**

Two columns. **Shoppers:** Free (3 try-ons) · Plus $9/mo (100) · Unlimited $29/mo. **Businesses:** Starter $49/mo (1,000) · Growth $199/mo (10,000) · Enterprise (usage-based).

Any plan button opens a modal: *"Payments are not wired up for this demo."* Two seconds to say out loud, and it costs nothing in credibility — a fake checkout that a judge pokes costs a great deal.

- [ ] **Step 3: Run, then commit**

```bash
cd frontend && npx playwright test tests/pricing.spec.ts --project=chromium --reporter=list
git add frontend/app frontend/tests
git commit -m "feat(web): add the pricing page"
```

---

## Task 13: Full verification and demo preparation

- [ ] **Step 1: Confirm no stray dev server**

```bash
curl -s localhost:5000/api/v1/health | grep -o '"provider":"[a-z]*"'
```
If anything answers, stop it. A `gradio` server on port 5000 silently voids `TRYON_PROVIDER=mock` and every try-on test times out at 30s.

- [ ] **Step 2: Backend green**

```bash
cd backend && npm run type-check && npm run lint && npm run build && npx playwright test --reporter=line
```

- [ ] **Step 3: Frontend green**

```bash
cd frontend && ./node_modules/.bin/tsc --noEmit && npm run lint && npx playwright test --reporter=line
```

- [ ] **Step 4: Look at it**

Open `/`, `/signin`, `/dashboard`, `/integrations`, `/merchant`, `/try-on` in **both themes**. Two real bugs this session — invisible chart bars and a below-the-fold required control — passed a green suite and were caught only by rendering the page.

- [ ] **Step 5: Crop on the real phone**

Through ngrok on the Android device, upload a photo and crop it. Emulated touch is not evidence.

- [ ] **Step 6: Re-seed and check the demo account**

```bash
cd backend && npm run db:seed
```
`demo@tryfit.ai` must show **3 credits** and an empty history — both move
during the demo.

- [ ] **Step 7: Two timed run-throughs**

Follow §12 of the spec. Track GPU spend against the 5 min/day ZeroGPU ceiling — one generation per run-through.

- [ ] **Step 8: Commit any fixes**

---

## Cut order if time runs short

1. Task 12 (pricing) — fold the plans into the paywall modal
2. Task 10's Shopify/Woo step lists — keep the cards and the caption
3. Task 10's connect flow — show a static "Connected"
4. Task 9's history grid — keep credits and profile
5. Task 6's sign-in page — create the user silently on first try-on

**Never cut:** the engines · Task 7 (crop) · Task 3 + 8 (credits and paywall) ·
Task 10 (integrations). Crop stays because it protects the try-on quality every
other beat depends on: if a judge's own photo produces a bad result, nothing
later in the demo recovers it.

**Last resort only:** replace Task 3's server-side credits with a `localStorage`
counter. The paywall stays visible, but the answer to "is that enforced?"
becomes no.
