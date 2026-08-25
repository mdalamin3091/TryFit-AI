# TryFit — manual end-to-end test guide

Everything here needs a human. The automated suites (**68 backend + 110
frontend**) already cover routing, contracts, credit arithmetic, capability
logic, landmark maths, layout geometry and the mock provider path. They run
against a **fake camera** and a **mock try-on provider** — so real diffusion
output, a real face, a real phone and the real demo choreography are yours.

Legend: **[P0]** blocks the demo · **[P1]** a judge will see it · **[P2]** polish.

---

## 0. Start here, every time

```bash
# terminal 1
cd backend && docker compose up -d && npm run db:seed && npm run dev

# terminal 2
cd frontend && npm run dev
```

Expected seed line:

```
products: 14 presets: 7 events: 240 user: demo@tryfit.ai
```

**Check which engine you are on before judging any result:**

```bash
curl -s localhost:5000/api/v1/health | jq .data.provider
```

| value | meaning |
|---|---|
| `gradio` | real diffusion, ~25-45s, spends ZeroGPU quota |
| `mock` | sharp composite with a MOCK watermark, ~1s, free |

> A try-on that returns in one second with a watermark is `mock`, not a bug.

**Quota, because it constrains everything below.** The free ZeroGPU tier is
**5 minutes/day**, roughly 12 generations. **Rehearse on `mock`** — the credit
path, the counter and the paywall behave identically and only the image
differs. Spend real quota on output checks and the demo itself.

---

## 1. The demo path, end to end — **[P0]**

Do this one first and in order. It is the actual script, and every later
section is a detail of it.

| # | Step | Pass |
|---|---|---|
| 1.1 | Open `/` signed out | Storefront renders with TryFit's nav above it: `Trial Room`, `Integrations`, `Sign in` |
| 1.2 | Nav → `Sign in`, enter any email, `Continue` | Lands on `/dashboard`. No password asked. Caption reads *"Lightweight account flow for this demo…"* |
| 1.3 | Read the nav | `3 credits` |
| 1.4 | Read the dashboard | Credits 3, plan Free, history empty, *"No try-ons yet."* |
| 1.5 | `Trial Room` → upload a badly framed photo | The crop modal opens **before** anything is sent |
| 1.6 | Crop to the person, `Use this photo` | Preview shows the cropped image, not the original |
| 1.7 | Pick a catalog garment → **See it on me** | Nav drops to `2 credits` **immediately**, not after the result |
| 1.8 | While it generates, open a sunglasses product on the phone → `Try live` | Glasses track your face. This fills the ~25s wait — it is the point |
| 1.9 | Back to the laptop | Result rendered, compare slider drags, share card downloads |
| 1.10 | `/dashboard` | History now shows the try-on |
| 1.11 | Generate twice more | `1 credit` → `0 credits`, each dropping on click |
| 1.12 | Try once more at zero | Paywall dialog, not a generic error. `See plans` → `/pricing` |
| 1.13 | `/pricing`, click any plan | *"Payments are not wired up for this demo."* |
| 1.14 | `/integrations` | Four cards, each stating **"Your products stay in your store."** |
| 1.15 | `Connect Shopify` | An API key `tf_live_…` appears, card reads *Connected*, `Store dashboard` link appears |
| 1.16 | `Store dashboard` → `/merchant` | Header reads `Connected store` and names Shopify + the store |
| 1.17 | On `/merchant`, find a clothing product's live toggle | Disabled, tooltip explains diffusion cannot run at 30fps |

**If 1.7 or 1.11 does not drop the counter on click, stop and tell me** — the
credit is spent at request time by design, and the whole demo beat depends on
it.

---

## 2. Real diffusion output quality — **[P0]**

The automated tests only ever see the mock composite. Nobody has judged real
output since the catalog changed.

| # | Steps | Pass |
|---|---|---|
| 2.1 | `TRYON_PROVIDER=gradio`, run one preset + one garment | A real garment on a real person within ~45s |
| 2.2 | Repeat with a **model-worn** garment (`Ruched Puff-Sleeve Mini Dress`, `Sequin Off-Shoulder Gown`) | Not a double-exposure of two people. If it is, that row's `garmentPhotoType` is mislabelled |
| 2.3 | Repeat with a `.webp` garment | No format error — extensions are deliberately mixed |
| 2.4 | Run all 8 garments once against one preset | ≥ 6 presentable. **Pick your two demo garments from the winners** |
| 2.5 | `npx tsx scripts/try-provider.ts` from `backend/` | Writes `uploads/results/provider-smoke.png`. Fastest provider check, no UI |

**Save the two winning results.** If the Space is down on the day, they are
your only fallback.

---

## 3. Credits and the paywall — **[P0]**

The tests cover the arithmetic. These cover the things a judge might try.

| # | Steps | Pass |
|---|---|---|
| 3.1 | Sign in as a **new** email | Exactly 3 credits |
| 3.2 | Sign in again with the **same** email | Same account, still the same balance — not a fresh 3 |
| 3.3 | Spend to zero, then reload | Still 0. The balance is server-side, not localStorage |
| 3.4 | At zero, open a product page and try photo try-on there | Paywall appears there too, not only in the Trial Room |
| 3.5 | Upload a tiny image (under 512px) while signed in | Rejected **and the credit is not spent** — check the nav |
| 3.6 | Try a **sunglasses** product through photo try-on | Instant, browser-side, **costs no credit** |
| 3.7 | Open `/` in a private window, try on from the storefront modal | Works signed-out and costs nothing |
| 3.8 | Stop the backend, reload a page | Nav shows an error state, **not** "Sign in" as if logged out |

3.5 and 3.8 are the two that were broken and fixed during the build. Worth
confirming they stayed fixed.

---

## 4. Photo crop — **[P0]**

| # | Steps | Pass |
|---|---|---|
| 4.1 | Upload a wide screenshot with the person off to one side | Crop opens; you can frame just the person |
| 4.2 | Cancel the crop | No photo selected. The button still reads `Choose your photo` |
| 4.3 | Pick the **same file again** after cancelling | Crop re-opens (it must not silently ignore a repeat pick) |
| 4.4 | Crop, then generate | The result uses the cropped framing, not the original |
| 4.5 | **On the Android phone**, pinch-zoom and drag inside the cropper | Smooth, and `Use this photo` is reachable without scrolling |
| 4.6 | Upload a **rotated / EXIF-sideways** phone photo | Not automated anywhere — check the crop is not 90° off |
| 4.7 | Upload a garment on the garment slot | **No** crop step — deliberate, flat-lays gain nothing |

---

## 5. Live eyewear on Android — **[P0]**

The demo's only camera path.

```bash
ngrok http 3000        # port 3000 ONLY — Next proxies /api and /uploads server-side
```

| # | Steps | Pass |
|---|---|---|
| 5.1 | Open the ngrok HTTPS URL on the phone | Storefront loads, product images appear (proves the `/uploads` rewrite survives the tunnel) |
| 5.2 | Sunglasses product → `Try live` → Allow | Front camera opens **portrait**, not a letterboxed strip |
| 5.3 | Look at the camera | Glasses land on the eyes within ~1s; *"Look at the camera"* disappears |
| 5.4 | Turn head ±30°, tilt, move closer | Tracks. Some drift at extremes is fine; a **180° flip is not** |
| 5.5 | Switch overlay style mid-session | Swaps within a frame or two |
| 5.6 | Raise your right hand | Appears on the right, like a mirror |
| 5.7 | `Capture` | The saved frame **includes the glasses** |
| 5.8 | First load, cold cache | The model is 3.6MB — time it, and **pre-load before the demo** |
| 5.9 | Lock the phone, unlock, return | Resumes or says why. Not a frozen frame pretending to be live |
| 5.10 | Deny camera permission | *"Camera access was blocked…"* — no blank box |
| 5.11 | Open over plain `http://192.168.x.x:3000` | *"needs a secure context"* — this is why the demo uses ngrok HTTPS |
| 5.12 | Navigate away from a running camera | Browser recording indicator goes **off** |

---

## 6. Both themes — **[P1]**

The toggle is in the nav. Check each page in **both**.

| # | Page | Watch for |
|---|---|---|
| 6.1 | `/` | Cream page, full-bleed cards. The six eyewear cards are bone with the frame centred; check they do not vanish into the page in the light theme |
| 6.2 | `/signin` | Field and button legible; brass button, not grey |
| 6.3 | `/dashboard` | Tiles readable; history images not washed out |
| 6.4 | `/integrations` | Code snippets scroll **inside** their box, never widening the page |
| 6.5 | `/pricing` | Recommended plans stand out in brass in both themes |
| 6.6 | `/merchant` | **Chart bars visible** — they were once invisible while all tests passed |
| 6.7 | `/try-on` | Mirror pane's shadow soft in light, not a smudge |

---

## 7. Mobile beyond the camera — **[P1]**

Automated on Pixel 7, but the real device is the one that matters.

| # | Steps | Pass |
|---|---|---|
| 7.1 | Every page on the phone | No sideways scrolling |
| 7.2 | The nav | One row. Both `Trial Room` and `Integrations` visible and tappable |
| 7.3 | `/pricing` | Columns stack, prices legible |
| 7.4 | `/dashboard` | History readable at two columns |
| 7.5 | Rotate to landscape mid-session | Does not crash. (Not tuned for landscape — avoid it on stage) |

---

## 8. Merchant and integrations — **[P1]**

| # | Steps | Pass |
|---|---|---|
| 8.1 | `/merchant` chart, hover each bar | Tooltip appears, does not clip at either end |
| 8.2 | Header line | `240 seeded demo events · N from live use` — the honesty line |
| 8.3 | Toggle live off for a sunglasses product, open its product page | `Try live` gone. **Toggle it back on** — manual toggling does not self-restore |
| 8.4 | Run a live try-on on the phone while `/merchant` is open on the laptop | Live sessions counter ticks without a reload. **This is a scripted beat — rehearse it** |
| 8.5 | `/integrations`, read the REST API card | *"The endpoint is live. API-key verification is not part of this build."* Say this out loud if asked |
| 8.6 | Connect a **second** platform | The API key does **not** change — a merchant must not silently lose a key they pasted |

---

## 9. Demo day — **[P0]**

| # | Check |
|---|---|
| 9.1 | **Rotate `HF_TOKEN`.** It has appeared in a chat transcript and briefly in a tracked file |
| 9.2 | Raise `TRYON_RATE_LIMIT_PER_HOUR` — it is **global, not per-visitor**; every request shares one address through the proxy |
| 9.3 | Confirm the Gradio Space is alive that morning. It is someone else's Space |
| 9.4 | `npm run db:seed` immediately before demoing — `demo@tryfit.ai` must show **3 credits, empty history** |
| 9.5 | Record a **20-second screen capture of the live try-on**. The phone reaches the app *through* ngrok, so no network means no demo |
| 9.6 | Decide how the phone screen reaches the judges. `scrcpy` over USB — test it before the room |
| 9.7 | Two timed run-throughs on the real devices, on `mock` |
| 9.8 | One full run on `gradio` to confirm timing and that the Space responds |
| 9.9 | Keep the Mac awake (`caffeinate -di`) — sleep killed two long operations during the build |

---

## 10. Known and deliberate — do not report these as bugs

- **Identity is not authentication.** A user id in a header is the whole login. Anyone with an id can read that account. Stated on the sign-in screen, and the intended answer to "is this secure?" is *"lightweight for the demo; production is standard auth."*
- **The API key is never verified.** Minted, shown, copied — not checked. The REST card says so.
- **Shopify and WooCommerce cards are configuration previews.** Each is labelled.
- **Payments do nothing.** The modal says so.
- **Live try-on is eyewear only.** Diffusion cannot run at 30fps, and `/merchant` shows the toggle disabled with that reason.
- **The storefront is a reference implementation**, not the product. The product is the engine router beneath it.
- **Try-on history caps at 24 entries**, and the dashboard "Try-ons" tile counts those, not a lifetime total.
- **Neither modal traps focus or closes on Escape.** Known, deferred.
- **Eyewear cards are flat bone, not photography.** The six frames are cutouts composited onto a card by `scripts/import-overlay-cutouts.ts`, so they sit lighter than the garment photography beside them. Deliberate: most of the set is black, and the cards this replaced read as empty rectangles in the light theme.
