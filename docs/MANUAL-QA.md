# Manual QA checklist

The Playwright suite (107 cases: 50 backend, 57 frontend) covers routing, contracts,
capability logic, landmark math, layout geometry and the mock provider path. It runs
against a **fake camera**, a **mock try-on provider** and a **desktop Chromium /
emulated Pixel 7**.

This file lists only what a machine cannot verify. Everything here needs a human,
a real face, a real network or a real phone.

Legend: **[P0]** blocks the demo · **[P1]** visible to a judge · **[P2]** nice to have.

---

## 0. Setup before any of this

```bash
# terminal 1
cd backend && docker compose up -d && npm run db:seed && npm run dev

# terminal 2
cd frontend && npm run dev
```

Expected seed output: `products: 14 presets: 7 events: 240`.

Confirm the provider before you judge any result quality:

```bash
curl -s localhost:5000/api/v1/health | jq .data.provider
```

- `gradio` → real diffusion, ~22–43s, needs network + a live Space.
- `mock`   → sharp composite with a MOCK watermark, ~1s. Results will look wrong **by design**.

> If a try-on returns in one second with a watermark, the server is on `mock`. Not a bug.

---

## 1. Real diffusion output quality — **[P0]**

Automation only ever sees the mock composite. Nobody has looked at real output since
the catalog changed. This is the single highest-value manual pass.

| # | Steps | Pass |
|---|---|---|
| 1.1 | `TRYON_PROVIDER=gradio`. Home page `/` → click **Logo Crew Tee** → pick preset 1 → Generate. | A real garment on a real person inside ~45s. Not a smear, not the original photo unchanged. |
| 1.2 | Repeat for a **model-worn** garment (`Ruched Puff-Sleeve Mini Dress`, `Sequin Off-Shoulder Gown`). | Output is not a double-exposure of two people. This is what `garmentPhotoType: on_model` exists to prevent — if it looks wrong, the seed row is mislabelled. |
| 1.3 | Repeat for a `.webp` garment. | No format error. Extension handling is mixed on purpose. |
| 1.4 | Run all 8 garments × 2 presets once, note failures. | ≥ 6/8 garments produce a presentable result. Pick your 2 demo garments from the winners. |
| 1.5 | `npx tsx scripts/try-provider.ts` from `backend/`. | Writes `uploads/results/provider-smoke.png`. Open it. Fastest provider check with no UI. |

**Then pre-generate and save the 2 winning results.** If the Space is down on demo day
this is the only fallback.

---

## 2. Live camera try-on, desktop — **[P0]**

Mac Mini has no camera, so on desktop only the failure paths are checkable. That is
still worth doing — they are what a judge sees if permission goes wrong.

| # | Steps | Pass |
|---|---|---|
| 2.1 | `/product/gold-rim-aviator-sunglasses` → **Try live · camera** on a machine with no camera. | Message: *"No camera found on this device."* No blank frozen box, no console spew. |
| 2.2 | Same page over plain `http://` on a non-localhost host (e.g. `http://192.168.x.x:3000`). | Message: *"The camera needs a secure context…"*. This is exactly why the demo must go through ngrok HTTPS, not LAN IP. |
| 2.3 | On a camera-equipped machine: deny the permission prompt. | Message: *"Camera access was blocked. Allow it in the address bar, then reload."* |
| 2.4 | Navigate away from a running live page. | Browser camera indicator turns **off**. A stuck recording light in front of judges is bad. |

---

## 3. Live camera try-on, Android via ngrok — **[P0]**

The actual demo path. Nothing else in this file matters if this fails.

```bash
ngrok http 3000        # port 3000 ONLY — Next proxies /api/* and /uploads/* server-side
```

| # | Steps | Pass |
|---|---|---|
| 3.1 | Open the ngrok HTTPS URL on the Android phone, `/`. | Storefront renders, product images load (proves the `/uploads` rewrite survives the tunnel). |
| 3.2 | Tap a sunglasses product → **Try live · camera** → Allow. | Front camera opens **portrait**, not a letterboxed landscape strip. |
| 3.3 | Look at the camera. | Glasses land on the eyes within ~1s. *"Look at the camera"* hint disappears. |
| 3.4 | Turn head left/right ~30°, tilt, move closer/further. | Glasses track. Some drift at extreme angles is acceptable (2D overlay); a 180° flip is **not** — that was the bug the landmark sort fixes. |
| 3.5 | Switch overlay style in the picker while live. | Swaps within a frame or two. No black frame, no crash. |
| 3.6 | Check the mirror direction: raise your right hand. | It appears on the right side of the screen, like a mirror. Wrong mirroring reads as broken to everyone watching. |
| 3.7 | Tap **Capture**. | Freezes/hands off the composited frame with glasses **included**, not the bare camera frame. |
| 3.8 | First load timing on the phone, cold cache. | Model is 3.6MB. Time it. **Pre-load once before the demo** so the judge never waits on this. |
| 3.9 | Rotate the phone to landscape mid-session. | Doesn't crash. (Layout is not tuned for landscape — just don't do it on stage.) |
| 3.10 | Lock the phone, unlock, return to the tab. | Camera resumes or shows a clear message. Not a frozen last frame pretending to be live. |
| 3.11 | Disable battery saver + enable DND on the phone. | Thermal/CPU throttling visibly drops the frame rate. |

---

## 4. Eyewear photo try-on — **[P1]**

| # | Steps | Pass |
|---|---|---|
| 4.1 | `/product/black-gloss-wayfarer-sunglasses` → **Try on with a photo** → upload a clear front-facing selfie. | Glasses placed on the eyes, correct scale, right way up. Instant — no spinner, no server call. |
| 4.2 | Upload a photo with **no face** (a landscape, a garment shot). | *"No face found in that photo. Try one facing the camera."* No crash. |
| 4.3 | Upload a photo where the face is **small / far away** (full-body shot). | Crop ladder should still find it. Known limit: mirror selfies with a phone covering the face will fail — that is expected, not a regression. |
| 4.4 | Upload a **rotated / EXIF-sideways** phone photo. | Not automated anywhere. Check the overlay isn't 90° off. |

---

## 5. Share card — **[P1]**

| # | Steps | Pass |
|---|---|---|
| 5.1 | After any successful try-on, click **Download**. | A 1200×1500 PNG lands. Open it: the result image is not stretched, not cropped through the face, branding legible. |
| 5.2 | Same on Android. | Either **Share** (native sheet, image attaches to WhatsApp) or **Download** appears — never a broken button. `canShare({files})` gates which. |
| 5.3 | Download from a **live capture** rather than a diffusion result. | Card builds from the canvas frame, glasses included. |

---

## 6. Merchant dashboard — **[P1]**

Geometry and the seeded/live split are automated. What is not:

| # | Steps | Pass |
|---|---|---|
| 6.1 | `/merchant`, eyeball the chart. | Seven bars, peak labelled, no collisions, bars actually visible. (A green suite once shipped a chart with zero-height bars.) |
| 6.2 | Hover each bar. | Tooltip appears above the bar, does not clip at the figure edge on the first or last bar. |
| 6.3 | Run one live try-on on the phone, watch `/merchant` on the laptop **at the same time**. | "Live sessions" ticks up without a reload. **This is a scripted demo beat — rehearse it.** |
| 6.4 | Read the header line. | `240 seeded demo events · N from live use`. The honesty line. Confirm N is small and plausible, not 0 and not absurd. |
| 6.5 | Toggle live off for a sunglasses product, then open its product page in another tab. | The **Try live** button is gone. Toggle back on afterwards — Playwright restores this automatically, a manual toggle does not. |
| 6.6 | Try to toggle live on a clothing row. | Disabled, tooltip explains diffusion cannot run at 30fps. This is the capability-vs-configuration story the whole architecture exists to tell. |

---

## 7. Cross-cutting / demo-day — **[P0]**

| # | Check |
|---|---|
| 7.1 | **Rotate `HF_TOKEN`** at https://huggingface.co/settings/tokens. It was pasted into a chat transcript. Still outstanding. |
| 7.2 | Raise `TRYON_RATE_LIMIT_PER_HOUR` — the limit is **global, not per-visitor**; every request shares one source address through the Next proxy. Default 10 will 429 mid-demo. |
| 7.3 | Confirm the Gradio Space is alive the morning of. It is someone else's Space and can be paused without notice. |
| 7.4 | Time the full 3-minute script end to end, on the real devices, at least twice. |
| 7.5 | Record a **20-second screen capture of the live try-on**. The phone reaches the app *through* ngrok — no network means no demo, vendored MediaPipe or not. This clip is the only insurance. |
| 7.6 | Decide how the phone screen reaches the judges. `scrcpy` over USB recommended; test it before the room. |
| 7.7 | Run the diffusion beat and the live beat **back to back** as scripted: start a garment generation, switch to sunglasses while it runs, switch back to the finished result. The 25s wait must never be dead air. |
