# TryFit AI — pitch deck content

Final copy for every slide. This is what goes into `deck.pptx` and therefore
into Canva.

**Slot:** 10 minutes. **Video:** ~90 seconds (teammate is producing it).
**Presented slides:** 14. **Appendix slides:** 3, never shown.

Structure is locked from `PRESENTATION-PLAN.md`. This document adds the exact
words.

## Conventions

- **ON SLIDE** — the literal text that appears. Keep it short; the deck is
  visual-first.
- **VISUAL** — what art or screenshot fills the slide.
- **SAY** — speaker notes. These go into the `.pptx` notes pane verbatim.
- **TIME** — cumulative clock.

## Design

Derived from `docs/ppt-template.pptx` and the infographic references you sent,
then repointed at TryFit. `docs/build_deck.py` is the source — edit that, not
the `.pptx`, or the next build discards the change.

| | |
|---|---|
| **Kept from your template** | 20×11.25in canvas · Poppins + League Spartan · two-tone headings (light first line, bold coloured second) · full-height side panels · thick rounded image frames · bottom-left accent bar |
| **Changed** | The template's corporate blue `#004AAD` for **plum `#5B3A72` + brass `#C08A3E`** on warm bone `#F7F3EC`. Blue is every deck; plum and brass are the product's own palette, so the slides and the app read as the same thing |
| **From the infographics** | Pastel tint cards for the six capabilities and the four limitations · the concept-map hub for revenue · the connected timeline for the roadmap. Four tints, cycled — enough to read as a set, few enough that it does not become a colour chart |
| **Signature** | Every photograph sits in a **mirror frame** — plum outer edge, brass inner hairline. A fitting-room mirror, and it makes the before/after pair read as one object rather than two loose pictures |

**Fonts:** Poppins and League Spartan both come from your template. Canva has
both, so the import will be right. If they are not installed locally,
PowerPoint will substitute and the deck will look wrong on this machine but
correct in Canva.

**Numbering:** the six capability cards and the four limitation cards carry a
coloured chip, not `01`–`06`. Those are sets, not sequences. The roadmap keeps
its numbers, because that one genuinely is an order.

## Rulings made without you

You said build it, so nothing waited. Each of these is one edit to reverse.

| # | Open item | Ruling | Reverse by |
|---|---|---|---|
| 1 | Engine-router slide: appendix or presented? | **Presented**, as slide 8. A 10-minute slot affords one real technical slide, and it shows the `$0` eyewear claim instead of asserting it | Delete slide 8, restore as appendix A2 |
| 2 | Banglish: Bangla script or Latin on screen? | **Latin on the slide.** It renders in any font, in PowerPoint, Canva and PDF alike. Bangla script is in the notes for every line | Swap the three lines in Canva |
| 3 | Competitor matrix with "limited" in their row | **Reframed.** Rows now describe what *we* built, not what they lack. Competitors are named without a judgement cell | Restore the old matrix once claims are verified |
| 4 | Licensing on the limitations slide | **Stated as an open question, not a finding** — "needs validation before commercial use", which is true and checkable. Slide 12 now pairs it with the next move, and the notes forbid the stronger claim that FASHN cannot be used commercially | Sharpen once verified |
| 5 | Team names | **Placeholders.** Marked `[NAME]` / `[ROLE]` | Send me four names and roles |
| 6 | Submission format | **Assumed PPTX/Canva.** Notes are written for every slide; the three appendix slides also stand alone in case it goes out as PDF | Tell me if it is PDF and I will thicken the appendix |
| 7 | Which try-on image | **Male model**, as you asked. Blue graphic tee → black tee, generated for this deck | Send a garment photo and I regenerate in one command |
| 8 | Slide 9 repeating slide 7's four segments | **Kept, in a different register.** Slide 7 is how we charge them; slide 9 is who they are and why the category grows. Pricing language is kept off slide 9 on purpose | Merge the two if the pitch runs long — see the cut list |

**One thing to look at on the hero image.** Every male top in the catalogue
carries FASHN's own logo — they are the try-on model's example garments, and
there is no plain men's top in the set. So the "after" photo shows a tee with
`FASHNAI` across the chest. It is legible at full screen. It reads as a random
brand rather than as ours, which is a small own-goal on the two slides that
carry it (3 and 14) plus the before/after on slide 4.

Drop any flat-lay garment photo into `backend/uploads/products/` and I will
regenerate all three in one pass. That is the fix; nothing else changes.

---

# Presented slides

## 1 · Team — 0:00

**ON SLIDE**

> **TryFit AI**
>
> [NAME] — [ROLE]
> [NAME] — [ROLE]
> [NAME] — [ROLE]
> [NAME] — [ROLE]

**VISUAL** Logo, four photos in a row.

**SAY** "We're [team name]. I'm [name]. Rather than describe what we built,
we'd like to just show you."

**TIME** 10 seconds. Do not explain the project here.

---

## 2 · Video — 0:10

**ON SLIDE** Nothing. Full-bleed video, no title, no caption.

**VISUAL** The 90-second cut.

**SAY** Nothing at all. Do not narrate over it. If the room laughs at the
live try-on, let them.

**TIME** to 1:40.

---

## 3 · The hook — 1:40

**ON SLIDE**

> **TryFit AI**
>
> *Try it on before you buy it.*
>
> **"Ager pora dekhen, tarpor ponno kinen."**

**VISUAL** Logo lockup on an empty field. Nothing else competes.

**SAY** "Ager pora dekhen, tarpor ponno kinen. That's the whole product in one
line."

*Bangla script, if you swap it in Canva:* আগে পরে দেখেন, তারপর পণ্য কিনেন।

**TIME** 15 seconds.

---

## 4 · The question online shopping never answers — 1:55

**ON SLIDE** — split. Left, three lines:

> Online e product **dekhte** pari
> Kintu **nijer upor kemon lagbe** jani na
> hesitation → returns → lost sales

Right, one flow:

> Product image  +  Your photo
> ↓
> **TRYFIT AI**
> ↓
> "See it on you"

Beneath, full width:

> **"Customer ke ar imagination-er upor depend korte hobe na."**

**VISUAL** Left: a product page with a question mark over a mirror. Right: the
real try-on result image.

**SAY** "Every online store shows you the product. None of them show you
yourself. So the customer guesses — and a guess is what turns into a return,
or into a cart that never gets finished. Customer ke ar imagination-er upor
depend korte hobe na."

*Bangla script:* কাস্টমারকে আর ইমাজিনেশনের উপর ডিপেন্ড করতে হবে না।

**TIME** 25 seconds. You are naming what the room just watched, not teaching
it. Do not slow down here.

**Careful:** no return-rate percentage. If someone asks for a number in Q&A,
say you did not want to quote one you could not source.

---

## 5 · What it does — 2:20

**ON SLIDE** Six cards, icon and label only:

| | |
|---|---|
| **Photo try-on** | **Live try-on** |
| **Capture & share** | **Two AI engines** |
| **Store integration** | **Merchant analytics** |

**VISUAL** Six cards, generous spacing, no body text.

**SAY** "Photo try-on, live try-on, share, two engines underneath, store
integration, and analytics for the merchant. That's the surface. What matters
is what's under it."

**TIME** 15 seconds. Read, do not narrate.

---

## 6 · It's not a store — 2:35

**ON SLIDE**

> We don't want to build another ecommerce store.
>
> **We want to become the try-on layer for ecommerce.**

> Shopify · WooCommerce · Custom store
> ↓
> **TRYFIT AI**
> ↓
> Customer sees themselves

**VISUAL** The layer diagram, large. This is the picture of the business.

**SAY** "The store you saw in the video is ours, but that's not the product.
That's a reference implementation. The product is the layer underneath — the
part that any store can put on top of its own catalogue. We don't want your
customers to come to us. We want to sit inside where they already shop."

**TIME** 35 seconds. **Slow down.** This is the slide that makes a
non-technical judge understand the business in one look.

---

## 7 · How we make money — 3:10

**ON SLIDE** Tree, then four cards.

> **TRYFIT AI**
> ├── Consumer → Credits → B2C revenue
> ├── Merchant → Integrations → SaaS revenue
> └── Developers → SDK / API → Usage revenue

| | Customer | What they get | Model |
|---|---|---|---|
| **01** | Consumer | AI try-on | Free credits → paid credits / subscription |
| **02** | Shopify / WooCommerce merchant | Store integration | SaaS subscription |
| **03** | Custom ecommerce site | SDK / widget | API key + usage |
| **04** | Enterprise | Raw API | Usage-based / enterprise |

**VISUAL** Tree animates first. Then the four cards land one at a time.

**SAY** "One AI infrastructure, four revenue channels. A shopper buys credits.
A Shopify merchant pays a subscription to put try-on on their product pages. A
custom store takes the SDK and an API key. And a large business that wants it
built into their own system takes the raw API. Same engine underneath all
four."

**TIME** 50 seconds. Give this slide the most animation budget in the deck.

---

## 8 · Two engines, one router — 4:00

**ON SLIDE**

> **Not every try-on needs a GPU.**

| | Garment | Eyewear |
|---|---|---|
| Engine | FASHN diffusion | Face landmarking |
| Runs on | Our server | The customer's browser |
| Time | ~25 seconds | Instant |
| Cost per try-on | Real money | **$0** |
| Photo leaves the device | Yes | **Never** |

**VISUAL** Side-by-side timing bar — one long, one instant.

**SAY** "There are two engines behind those buttons, and the product picks
between them per category. Clothing goes to a diffusion model on our server —
about 25 seconds, and it costs us money every time. Eyewear never touches our
server at all. It runs in the browser at frame rate, it costs us nothing, and
the customer's camera frames never leave their phone. That's a margin
argument and a privacy argument in the same design decision."

**TIME** 45 seconds.

---

## 9 · The market this actually sits in — 4:45

**ON SLIDE** Two columns.

*Left — the category ladder*, three cards each wider than the last:

> **Virtual try-on** — the feature we ship
> ↓
> **Fashion tech** — the industry it belongs to
> ↓
> **Ecommerce enablement** — the market it scales into

*Right — who buys it*:

> **B2C** — consumers who want confidence before paying
> **B2B SaaS** — merchants who want conversion and fewer returns
> **Developer / API** — platforms that want try-on without building the AI
> **Enterprise** — retailers who need it inside their own systems

Full-width plum band across the bottom:

> **We're not building another fashion store. We're building infrastructure for
> visual commerce.**

**VISUAL** Ladder left, segment list right, band underneath both.

**SAY** "Left to right, this is the category we're actually in. Virtual try-on
is the feature. Fashion tech is the industry. Ecommerce enablement is the
market it scales into — and that's the one worth building for, because the same
engine serves four different buyers. Consumers who want confidence before
paying. Merchants who want conversion. Platforms that want try-on without
building the AI. And retailers who need it inside their own systems. We're not
building another fashion store. We're building infrastructure for visual
commerce."

**TIME** 40 seconds. **No market-size number** — you have no source you can name
out loud, and a judge will ask. If pressed: say you deliberately did not quote
one you could not source, and that the segment structure is the argument.

**Note on the overlap with slide 7.** The same four buyers appear on both
slides, deliberately, in two different registers: slide 7 is **how we charge
them**, this slide is **who they are and why the category grows**. Keep the
wording as written — if this slide drifts back into pricing language it becomes
a second revenue slide and the judge notices.

---

## 10 · Who else is doing this — 5:25

**ON SLIDE**

> **Virtual try-on already exists. That's good news — the market is
> validated.**

Named, without judgement cells: **Perfect Corp / YouCam · FASHN · Vue.ai ·
Zeekit (Walmart)**

> **What we optimised for**
> Integration-first — built to sit on someone else's store
> Two engines, routed per product category
> Eyewear at zero marginal cost, fully on-device
> One account serving both the shopper and the merchant

**VISUAL** Logo row on top, our four points below.

**SAY** "We're not claiming an empty market. Perfect Corp, FASHN, Vue.ai,
Walmart's Zeekit — this space is real, and that's a validation, not a threat.
Our focus is integration-first: make virtual try-on something a merchant, a
platform or a developer can switch on without building the AI infrastructure
themselves."

**TIME** 40 seconds.

**Note:** say nothing about competitor **pricing** or who their products are
"shaped for" — neither is verified, and it is exactly the claim a knowledgeable
judge challenges. The earlier draft said "most of these are priced and shaped
for large retailers"; that has been cut from both the slide and the script.
Every sentence here is now about **our** positioning, which a stranger cannot
falsify. Restore a comparison matrix only once each cell is verified.

---

## 11 · Hackathon MVP: what we proved — 6:05

**ON SLIDE** One plum panel, six items, brass marks:

> AI photo try-on · Multi-engine routing · Merchant controls & analytics
> Real-time eyewear try-on · Consumer credits & history · Integration concept

Small grey footer under the panel:

> Production hardening comes next: authentication, billing, integrations and
> scalable inference.

**VISUAL** One panel, three columns × two rows. Deliberately short.

**SAY** "In a hackathon window we proved the whole loop: photo try-on, live
eyewear try-on, the router that picks between them, consumer credits and
history, merchant controls and analytics, and the integration concept.
Production hardening comes next."

**TIME** 25 seconds. Keep it brisk.

**Say out loud only if asked — do not put on the slide.** Payments are not
wired, the API key is issued but never verified, the Shopify and WooCommerce
screens are configuration previews rather than a real OAuth app, and sign-in is
an identity header rather than authentication. Answer plainly if a judge asks;
do not volunteer it.

**Why this changed.** The earlier version was a two-column *running / staged*
split. Honesty is right, but a wall of caveats in a hackathon room reads as a
weaker product, and the caveats are safer as spoken answers than as projected
text. The footer keeps the honesty without conceding the slide to it.

---

## 12 · From MVP to production — 6:30

**ON SLIDE** A two-column table:

| Today's challenge | Our next move |
|---|---|
| AI quality varies | Better models, engines tuned per category |
| Generation takes time | Faster inference, queueing, optimised models |
| Live try-on is eyewear only | More lightweight in-browser vision engines |
| Hosted model dependency | Dedicated or self-hosted inference |
| Licensing needs validation | Validate model licence before we ship |
| Cost scales with usage | Provider routing and optimised infrastructure |

Below, in plum:

> *"Our MVP runs on FASHN VTON. For production we'll validate licensing,
> inference economics and self-hosted deployment before committing to a final
> engine."*

**VISUAL** Table, plum header row, footer line underneath.

**SAY** "Six things we know are not solved, and what we do about each. Quality
varies — better models, and engines tuned per category. Generation takes time —
faster inference and queueing. Live try-on is eyewear only — more lightweight
vision engines. And our MVP runs on FASHN VTON, hosted. For production we'll
validate licensing, inference economics and self-hosted deployment before we
commit to a final engine."

**TIME** 40 seconds.

**Do not say FASHN cannot be used commercially.** That is not supported. VTON
1.5 is Apache-2.0 with publicly downloadable weights, so self-hosting is
technically possible; the open questions are inference economics and the final
licence terms — which is exactly what the footer claims and nothing more.

**If asked for a cost benchmark.** FASHN's hosted API is around **$0.075 per
output credit** on demand, and their higher-quality Try-On Max costs **4 credits
an image**. Useful, because it frames the business: their infrastructure cost is
our optimisation opportunity, and that gap is the SaaS margin. Verify both
numbers at help.fashn.ai before quoting them on stage — they are the kind of
figure that moves.

**Why this changed.** The earlier version was four *limitation* cards with no
answers. Same facts, but a challenge with no next move beside it reads as a
dead end rather than a plan.

---

## 13 · What's next — 7:10

**ON SLIDE**

> **TODAY** — Photo + live try-on
> **NEXT** — More categories, better accuracy
> **PLATFORM** — Shopify + WooCommerce + SDK + API
> **SCALE** — More AI engines, 3D, richer live experiences

**VISUAL** Four stacked bands, each wider than the last.

**SAY** "Near term, more categories and better accuracy. Then the platform
work — the real Shopify app, the WooCommerce plugin, the SDK. After that, more
engines: 3D garments, full-body live try-on, fit and sizing intelligence."

**TIME** 30 seconds.

---

## 14 · The close — 7:40

**ON SLIDE**

> Ecommerce shows you the product.
>
> **TryFit shows you yourself in the product.**
>
> *Try it on before you buy it.*
>
> **TryFit AI** · Thank you

**VISUAL** Full bleed, minimal text, the best try-on result behind it.

**SAY** "Ecommerce shows you the product. TryFit shows you yourself in the
product. Try it on before you buy it. Thank you — happy to take questions."

**TIME** 25 seconds. Ends around 8:05, leaving ~2 minutes of Q&A inside a
10-minute slot.

---

# Appendix — never presented

These sit after the close. They exist for whoever opens the file later.

## A1 · The problem, in full

**ON SLIDE**

> A shopper finds a jacket they like. The photo shows a model who is not them,
> in a size that may not be theirs, in lighting they will never stand in. So
> they do one of two things: they leave, or they buy two sizes and send one
> back.
>
> Both cost the store money. The first costs a sale that never appears in any
> report. The second costs shipping twice, handling, and a customer who is now
> less likely to order again.
>
> The gap is not information. Size charts, measurements and reviews already
> exist. The gap is **seeing yourself in it** — and that is the one thing a
> product page has never been able to show.

## A2 · How the engine router works

**ON SLIDE**

> Every product declares a **category**. Every try-on requests a **mode**.
> Together they select an engine:
>
> `mode × category → engine`
>
> | | photo | live |
> |---|---|---|
> | clothing | FASHN diffusion (server) | not supported |
> | eyewear | face landmarking (browser) | face landmarking (browser) |
>
> The engine is derived from that table, never stored on the product. Adding a
> category — footwear, jewellery, cosmetics — means adding a row, not
> rewriting the product page. A mode with no engine renders as a disabled
> control that explains why, which is how the merchant dashboard can honestly
> say diffusion cannot run at 30 frames per second.

## A3 · Stack and architecture

**ON SLIDE**

> **Frontend** — Next.js 16 (App Router), React 19, Tailwind v4, TanStack
> Query, Zustand
> **Backend** — Express 5, TypeScript, Prisma 7, PostgreSQL 16, Zod
> **AI** — FASHN VTON 1.5 / 1.6 behind a swappable provider interface;
> MediaPipe face landmarking in the browser
>
> ```
> browser ──/api/*──> Next.js rewrite ──> Express ──> PostgreSQL
>                                            │
>                                            └──> TryOnProvider ──> FASHN VTON
> ```
>
> Generation is asynchronous: the request returns `202` immediately and the
> client polls for the result. The provider is selected by configuration, so
> the hosted development model and a paid production endpoint are the same
> code path.

---

# Cut list — if the slot shrinks

In order. Each cut is independent.

| Cut | Saves | Lands at |
|---|---|---|
| 1. Slide 5 (feature cards — the video showed them) | 15s | 13 slides |
| 2. Slide 9 drops its right column, keeping only the category ladder | 20s | 13 slides |
| 3. Slide 12 keeps three table rows instead of six | 20s | 13 slides |
| 4. Slide 13 shrinks to two bands | 15s | 13 slides |
| 5. Slide 9 goes entirely, its closing line moving onto slide 7 | 40s | 12 slides |

At 5 minutes, take all five and cut the video to 60 seconds.

**Never cut:** slide 6 (the layer thesis), slide 7 (revenue), slide 11 (what we
proved). Those three carry the whole argument.

Slide 9 is now the market slide rather than a "why now" list, so it is no longer
the first thing to go — but it is still the most compressible, because its
argument survives as one line on slide 7.
