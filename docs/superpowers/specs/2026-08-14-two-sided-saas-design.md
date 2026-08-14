# TryFit as one account, two sides — design

**Date:** 2026-08-14 (rev. 2)
**Status:** proposed
**Extends** `2026-08-12-two-engine-try-on-design.md`, which remains the
authority on the engine layer and does not change.

**Revision 2 supersedes rev. 1.** Rev. 1 modelled consumers and merchants as two
independent systems and proposed a working SDK on a separate `/demo-store`. That
was wrong about the product: a merchant is not a different kind of person, it is
a user who connected a store. `/demo-store`, `public/sdk/tryfit.js`, `/embed`
and `garmentSource: 'url'` are **cut**. The ~10h that frees pays for the
consumer product below.

---

## 1. The product model

**One account.** A person signs up, uses the fitting room like anyone else, and
— if they happen to run a store and like what they used — goes to
`/integrations` and connects it. Same account, same credits, more capability.

```
User account
    ↓
Integrations          ← they connect a store here
    ↓
Connected store
    ↓
Store configuration + analytics   ← the existing /merchant page
```

There is no merchant registration, no second login, no separate ecosystem. This
matters beyond tidiness: the funnel *is* the pitch. A consumer who becomes a
merchant is a customer acquisition story, and it only reads as one if the demo
shows a single account crossing over.

### What TryFit is

> Not another ecommerce store. A virtual try-on **infrastructure layer**.
> Consumers can come to TryFit directly. The same engines integrate into an
> existing business through Shopify, WooCommerce, a custom SDK, or an API. The
> merchant keeps their products, inventory and storefront. TryFit provides the
> try-on layer.

Consequences for what we already built:

| Existing surface | What it becomes |
|---|---|
| Storefront + product pages | **Reference implementation** — what the layer looks like embedded in a store |
| `/merchant` | **Connected-store configuration** — what a merchant manages *after* connecting |
| Engines + router | Unchanged. The actual product. |

---

## 2. Constraints

- **~3 days**, roughly 27 working hours before rehearsal.
- **ZeroGPU free tier: 5 minutes/day** — about 12 real generations, shared
  between development, rehearsal and the demo. A hard design input.
- Demo runs on **Android over ngrok**; the Mac Mini has no camera.
- Playwright only; no CI.

---

## 3. The one new business rule

**Credits are charged per engine, not per try-on.**

| Engine | Runs on | Marginal cost | Charged |
|---|---|---|---|
| `fashn_vton` | server GPU | real money | **1 credit** |
| `face_overlay` | the user's browser | $0 | **free** |

Honest unit economics — charging for inference that runs on the user's own
device would be a lie — and it gives the router a second justification beyond
latency: *diffusion costs money, overlay does not*. Margin is the language the
business-case rubric is scored in.

Practically, it means the demo reaches the paywall after **one** GPU generation
instead of three, which is the difference between fitting inside the daily quota
and not.

---

## 4. Page map

| Route | Purpose | Status |
|---|---|---|
| `/` | Reference storefront | **unchanged** |
| `/product/[slug]` | Reference product page | **unchanged** |
| `/signin` | Email-only sign in / sign up | **NEW**, light mock |
| `/dashboard` | Profile + plan + credits + try-on history | **NEW** |
| `/try-on` | **Trial Room** — fitting room + crop + credits | EXTEND |
| `/integrations` | Four integration paths + API key | **NEW** |
| `/merchant` | Connected-store configuration + analytics | REFRAME |
| `/pricing` | Plans + upgrade | **NEW**, P1, UI only |

**Eight routes, four new.** Three deliberate compressions keep it that small:

- **`/dashboard` carries profile, plan, credits and history on one screen.**
  Three P0 items, one route. It demos better too — a judge sees the whole
  account state without navigating.
- **`/integrations` carries all four paths plus the API key and snippets**, with
  detail expanding in place rather than on `/integrations/[kind]`.
- **No landing page and no `/store` move.** `/` stays the reference storefront.

### The framing problem, and the cheap fix

Dropping the landing page leaves the first screen looking like a shop, which is
the misread the whole repositioning exists to prevent. A **global nav shell**
solves it for half the cost:

```
TryFit    Trial Room   Integrations            ◐  3 credits   ▢ Profile
```

Rendered on every route including `/`. A judge landing on the storefront sees
instantly that it is one surface of a larger product, and the crossover from
consumer to merchant is one click away at all times rather than a place you
navigate to. ~2h against ~4h for a landing page plus the route move, and it
leaves the storefront's role exactly as locked.

**Naming:** "Trial Room" is the product name for the consumer side and is what
the nav and headings say. The route stays `/try-on` — renaming it buys nothing a
judge can see and churns every existing test.

---

## 5. What stays, what changes, what is new

### Stays untouched
Both engines · the `mode × category → engine` router · capability toggles ·
`PhotoTryOnPanel` · `LiveStage` · `MirrorPane` · `CompareSlider` ·
`ShareActions` · `useTryOnJob` · analytics + seeded/live split · mobile live
flow · the light/dark palette

### Changes
| Thing | Change |
|---|---|
| Storefront `/` | stays exactly where it is; gains the global nav |
| `/try-on` | becomes **Trial Room** — gains a crop step and a credit meter |
| `/merchant` | reframed as connected-store config; reached *through* `/integrations`; header states which platform is connected |
| `TryOnJob` | gains a nullable `userId` |

### New
Landing · sign-in · dashboard (profile/credits/history) · crop · integrations ·
`User` model + credit gate · pricing (P1)

### Cut from rev. 1
`/demo-store` · `public/sdk/tryfit.js` · `/embed` · `garmentSource: 'url'` ·
separate `Merchant` model

---

## 6. Data model

One new model. Merchant state is **fields on the user**, not a second entity —
that is the whole point of the correction.

```prisma
model User {
  id        String     @id @default(uuid())
  email     String     @unique
  name      String?
  credits   Int        @default(3)
  plan      String     @default("free")

  // Set when they connect a store. Null for a plain consumer.
  storePlatform String?            // 'shopify' | 'woocommerce' | 'custom'
  storeName     String?
  apiKey        String?  @unique   // tf_live_...

  createdAt DateTime   @default(now())
  jobs      TryOnJob[]
}
```

`TryOnJob` gains a **nullable** `userId`, `ON DELETE SET NULL`, matching the
existing `productId` treatment. Nullable is load-bearing: every existing job row
and every current test keeps working with no backfill, and a job without a user
is a job from the reference storefront — which is exactly what those are.

No `Session`, no password, no `Subscription`, no separate merchant table.

**Designed to be replaced.** Identity is resolved by one middleware reading one
header. Swapping in real auth later means rewriting `resolveUser` and nothing
else — no call site changes, because every consumer of identity receives a
`User` row either way.

---

## 7. Functional vs presentational

The line: **anything a judge might reach out and test is real; anything they
would accept as a spoken sentence is presentational.**

### Genuinely functional [REAL]

| Thing | Why it must be real |
|---|---|
| Try-on generation (both engines) | the strongest asset |
| **Photo crop** | changes what the engine receives; fake crop = wrong output |
| Credit decrement + 402 at zero | "is that enforced server-side?" gets asked |
| Try-on history | rows already exist; querying them is nearly free |
| Sign-in creating a real account | the account is the product model |
| Credits/plan on the dashboard | read from the same row the gate uses |
| Connect-a-store state change | one column; makes `/integrations → /merchant` feel wired |
| `/merchant` config + analytics | already built and already real |

### Presentational [LIGHT MOCK / UI ONLY]

| Thing | Treatment |
|---|---|
| Password / sessions | none. Email only. |
| Shopify app | config mockup + explanation |
| WooCommerce plugin | config mockup, modelled on the real YouCam plugin in-repo |
| Custom SDK | copyable snippet, not a running script |
| REST API | endpoint + `curl` example |
| API key | **generated for real** (random, stored), never validated |
| Payments | modal saying payments aren't wired up |

Two of those deserve a note.

**The API key is generated and stored, but never checked.** Generating it costs
one line and makes the integrations page feel alive — a real key appears, it is
copyable, it persists. Validating it would need a request path that no longer
exists once the SDK is cut. Real where it is cheap, absent where it is not.

**Crop is the sleeper P0.** It is listed as a UX nicety but it is really quality
insurance: badly framed photos are the largest cause of poor diffusion output,
and every judge who uploads their own photo will upload a badly framed one. It
protects the demo's strongest asset, on the device most likely to produce a bad
frame.

---

## 8. Consumer flow

```
/                landing
  └ "Try it free"
     └ /signin          email → user created, 3 credits
        └ /dashboard    credits · plan · history · CTA
           └ /try-on
              ├ upload photo → CROP → confirm
              ├ pick garment (catalog or upload)
              ├ generate → 1 credit → ~25s → result
              │    └ compare slider → share card → appears in history
              ├ live eyewear → free, instant, no credit
              └ credits 0 → paywall → /pricing
```

### Crop

Inserted between file selection and everything downstream: `UploadDropzone`
raises the chosen file, a crop modal opens, and the cropped output — a `File`
produced from a canvas — becomes the `personFile` the existing pipeline already
knows how to handle. Nothing downstream changes.

Use `react-easy-crop`. Hand-rolling pinch-zoom that behaves on Android is a
half-day trap, and the demo device is Android.

### Sign-in

One field: email. Submit creates or loads the user; the id goes to
`localStorage`. No password, no verification, no "check your inbox". Nobody
types a password in front of judges, and nothing here blocks swapping in real
auth later.

---

## 9. B2B flow

`/integrations` — one page, four cards, each expanding in place.

| Card | Shows | Kind |
|---|---|---|
| **Shopify** | install → connect store → configure products → storefront preview | UI ONLY |
| **WooCommerce** | plugin settings screen with an API-key field | UI ONLY |
| **Custom site** | API key + copyable `<script>` snippet | UI ONLY |
| **REST API** | endpoint, `curl`, response shape | UI ONLY |

The custom-site snippet, shown as an example rather than executed:

```html
<script src="https://cdn.tryfit.ai/widget.js"
        data-api-key="tf_live_xxxxx"></script>
```

Every card carries the same caption, which is the actual B2B argument:

> **Your products stay in your store.** The plugin reads the product already on
> the page — ID, image, category. You never re-upload your catalog.

**Connecting is a real state change.** "Connect store" sets `storePlatform` and
`storeName` on the user and mints an API key. `/integrations` then shows
*Connected · Shopify*, and `/merchant` becomes reachable with a header naming
the connected platform. One column, one PATCH — and it converts the integrations
page from a brochure into something that responds.

### `/merchant` reframed

Everything stays: product list, capability toggles, analytics, the seeded/live
honesty line. What changes is the framing.

- Reached **from `/integrations`**, not from a separate merchant world
- Header: *"Connected store · Shopify · My Store"*
- Caption: *"This is what the Shopify app's admin screen shows."*

That caption is doing real work. It makes one built page stand in for all four
channels, which is what lets the four-channel revenue story cohere without
building four things.

### The near-free credibility option [P1, optional]

Cut in rev. 1 but worth one line: the reference storefront's try-on button could
be mounted by a small script reading `data-` attributes, rather than imported as
a React component. Same page, no demo store, no new route — but the snippet on
`/integrations` would then be **the real one**, and you could say "that is the
code running on the page you just saw." Roughly 2h. Take it only if Day 3 has
room; skip it without regret.

---

## 10. Priorities

### P0 — must demonstrate (~25h)

| # | Feature | Route | Kind | Cost | Depends on |
|---|---|---|---|---|---|
| 1 | `User` model + migration + seed | backend | REAL | 2h | — |
| 2 | `resolveUser` + credit gate + 402 | backend | REAL | 2.5h | 1 |
| 3 | Sign in / sign up | `/signin` | LIGHT MOCK | 2h | 1 |
| 4 | Credit meter + paywall modal | `/try-on` | REAL | 2h | 2 |
| 5 | **Photo crop** | `/try-on` | REAL | 3h | — |
| 6 | Dashboard: profile · plan · credits · history | `/dashboard` | REAL | 4h | 1, 2 |
| 7 | Global nav shell (all routes) | layout | REAL | 2h | 1 |
| 8 | Integrations: 4 cards, key, snippets, connect | `/integrations` | MIXED | 4h | 1 |
| 9 | `/merchant` reframe + connected header | `/merchant` | REAL | 1.5h | 8 |

Total ~23h against ~27h available, leaving roughly 4h for rehearsal and
overrun — a genuine buffer rather than an optimistic one, which is what dropping
the landing page bought.

### P1 — if the schedule holds
`/pricing` (1.5h) · API documentation preview (1h) · richer history cards (1h) ·
connected-store empty/connected states (1h) · real script-tag mount (2h, §9)

### P2 — explicitly not this week
Real Shopify OAuth or App Store listing · real WooCommerce plugin ·
production SDK on a CDN · Stripe · production auth · full multi-tenancy ·
external product sync · merchant onboarding · outfit stacking · 3D

---

## 11. Error handling

| Condition | Response | UI |
|---|---|---|
| Credits exhausted | **402** + remaining balance | paywall modal → `/pricing` |
| Unknown user id in header | new user created silently | invisible |
| Email already exists | sign in as that user | invisible — it is not a password system |
| Crop produces an empty canvas | blocked client-side | "Select an area first" |
| Generation fails | existing behaviour | **credit refunded** |

That last row matters and is easy to miss: a failed generation must **not**
consume a credit. Charge on success, or charge on start and refund on failure —
either is fine, but silently eating a credit on a provider timeout is the kind
of thing a judge notices and remembers.

---

## 12. Demo script — 4 minutes, one GPU generation

| Time | Beat |
|---|---|
| 0:00 | `/` — the storefront, with TryFit's nav above it. "This is a shop using TryFit. We're not the shop — we're the layer." |
| 0:20 | Nav → `/signin` → `/dashboard` — 3 credits, empty history |
| 0:35 | `/try-on` → upload a badly framed photo → **crop it** → generate (~25s starts) |
| 0:50 | **While it runs** — phone: live eyewear. "Different engine, runs in the browser, costs us nothing — which is why it's free." |
| 1:20 | Laptop: result. Compare slider. Share card. |
| 1:35 | `/dashboard` — history has it; credits went 3 → 2 |
| 1:50 | Fire the last two. The credit is spent at request time, so the counter falls **2 → 1 → 0** immediately — no waiting on results → paywall → `/pricing` |
| 2:05 | "Now — say you own a store. Same account." |
| 2:15 | `/integrations` — four paths. "Your products stay in your store." |
| 2:40 | Connect Shopify → API key appears → snippet |
| 3:00 | `/merchant` — *Connected store · Shopify*. Toggles, analytics. "This is the app's admin screen." |
| 3:30 | Live greyed out for clothing — and why. |
| 3:45 | Close: the router. One engine layer, four channels. |

**The crossover at 2:05 is the demo's thesis** — the same account, no second
login, no separate world. Do not rush it.

**Seeding:** the demo user starts with the **full 3 credits and an empty
history**, so a judge watches both move — credits down, history up. Showing
history fill live is more convincing than showing seeded rows, and costs
nothing extra.

**Quota:** three generations is ~75s of GPU, about a quarter of the 5 min/day
free tier per run-through. **Rehearse on `TRYON_PROVIDER=mock`** — the credit
path, counter and paywall behave identically and only the returned image
differs — so rehearsals cost nothing. Spend real quota on one `gradio` run to
confirm the Space is alive, and on the demo itself.

---

## 13. Cut strategy

Cut in this order. The first four are invisible to a judge.

1. `/pricing` — fold the plans into the paywall modal
2. Shopify + WooCommerce config mockups — keep the cards, drop the screens
3. Connect-store state change — show a static "Connected"
4. Dashboard history — keep credits and profile only
5. Sign-in screen — create the user silently on first try-on
6. **Server-side credits** — last resort only: fall back to `localStorage`.
   Keeps the paywall visible but forfeits the "yes, it's enforced" answer.

**Never cut:** diffusion try-on · live eyewear · **crop** · credits + paywall ·
the integrations page.

Crop stays on that list because it protects the try-on quality every other beat
depends on. If a judge's own photo produces a bad result, nothing else in the
demo recovers it.

---

## 14. Testing

**Backend** — credits decrement on `fashn_vton`, unchanged on `face_overlay` ·
402 at zero with balance · failed generation refunds · history scoped to the
user · connect-store PATCH mints a key · existing job and analytics specs still
pass with the nullable column

**Frontend** — sign-in creates an account and lands on the dashboard · meter
decrements · paywall at zero · **crop output differs from the original file** ·
history shows a completed job · integrations connect flips `/merchant`'s header ·
`/store` passes the assertions that previously ran against `/`

**Beyond green tests:** open `/`, `/dashboard`, `/integrations` and *look* at
them, in both themes, and crop a photo **on the actual Android phone**. Two real
bugs this session — invisible chart bars, a below-the-fold required control —
passed a green suite and were caught only by rendering the page.

---

## 15. Risks

| Risk | Mitigation |
|---|---|
| ZeroGPU exhaustion mid-demo | per-engine credits; one generation per run-through; pre-generated fallbacks |
| Crop unusable on touch | `react-easy-crop`; test on the phone, not an emulator |
| B2B reads as vapour now the SDK is cut | every card carries the "your products stay in your store" caption; `/merchant` is real and reachable from `/integrations` |
| Five new routes in three days | two merges (§4); cut list ordered in advance |
| Credit lost on a failed generation | refund on failure (§11) |
| `HF_TOKEN` still unrotated | **outstanding** — rotate before any screen-share |
| 18 unmerged commits on the branch | review and merge before stacking this on top |

---

## 16. Order of work

**Day 1 (~9h) — the account is real**
`User` + migration + seed → `resolveUser` → credit gate + 402 + refund-on-fail →
`/signin` → credit meter + paywall → tests

**Day 2 (~9h) — the consumer product**
Crop (modal, `react-easy-crop`, wired into `UploadDropzone`) → `/dashboard`
(profile, plan, credits, history) → history endpoint → tests. Crop first: it is
the riskiest of the two on a touch device.

**Day 3 (~7h) — the story**
Global nav shell → `/integrations` (cards, key, snippets, connect) →
`/merchant` reframe → `/pricing` only if time survives → full suite green →
**two timed run-throughs on the real devices**

Protect the final two hours for rehearsal. An unrehearsed demo of ten features
loses to a rehearsed demo of five.

---

## 17. Files

**Backend**
`prisma/schema.prisma` (`User`, nullable `TryOnJob.userId`) ·
`src/modules/user/` (new module, existing dot-suffix convention) ·
`src/middlewares/resolveUser.ts` ·
`src/modules/try-on/try-on.service.ts` (credit gate, refund, history query) ·
`prisma/seed.ts` (demo user at 1 of 3 credits, two history rows)

**Frontend**
`app/layout.tsx` (global nav shell) · `shared/components/AppNav.tsx` ·
`app/signin/`, `app/dashboard/`, `app/integrations/`, `app/pricing/` ·
`features/account/` (user hook, credit meter, paywall) ·
`features/crop/` (crop modal) · `features/integrations/` ·
`features/try-on/components/UploadDropzone.tsx` (raise file → crop) ·
`features/merchant/` (connected-store header)

**Reuse, do not rebuild:** `PhotoTryOnPanel` · `LiveStage` · `MirrorPane` ·
`CompareSlider` · `ShareActions` · `CapabilityTable` · `useTryOnJob` ·
`engineFor` · `GuidanceList` · `ThemeToggle`
