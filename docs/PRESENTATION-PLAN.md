# TryFit AI — presentation plan

Working document. Read, mark it up, reply with changes.

> **Superseded in four places.** `PITCH-DECK-CONTENT.md` is authoritative and
> `build_deck.py` is what actually builds. Since this plan was written, slide 9
> became **the market slide** rather than "why now", slide 10 became **"the
> market is already validated"** — sourced competitor pricing plus our
> positioning, rather than a list of who else exists — slide 11 became **what we
> proved** rather than a running/staged split, and slide 12 became **challenge →
> next move** rather than a list of limitations. Numbering here is one off from
> the final deck.

Rebuilt around your story flow. The goal sentence you gave drives everything:

> **"Ei jinishta ki, keno valuable, kake serve korbe, kivabe business hobe,
> and future e kothay niye jawa jabe."**

And the one sentence the room should leave with:

> **"TryFit isn't another online store. It's the AI try-on layer that can sit
> on top of ecommerce."**

Every slide below either builds that sentence or gets cut.

**13 presented slides + 3 appendix slides you never show.**

---

## What changed from your version

Your order is adopted as-is. Four merges, one promotion.

**1. "How do we make money" and "One platform, many businesses" are the same
diagram.**

Both are a three-branch tree: consumer / merchant / developer. One says
Credits / Integrations / SDK-API underneath, the other says Try-on / Store
plugin / SDK-Integration. A judge sees the same picture twice in ninety
seconds and reads it as padding. Merged into one money slide — the tree plus
the four cards. That is already the strongest slide in the deck; splitting it
weakens it.

**2. "What can it do" (6 cards) and "What we have built today" (8 ticks)
overlap almost completely.**

Photo try-on, live try-on, merchant analytics appear in both. The second one
was doing no new work, so it is repointed: instead of a second feature list,
it becomes **what is real vs what is staged**. Same credibility purpose, new
information, and it sets up the limitations slide that follows. It also
answers the question a sharp judge is already forming — *how much of this
actually runs?* — before they get to ask it.

**3. Differentiation folded into the competition slide.**

Your flow had "then explain your differentiation" inside the competitive
landscape beat. Kept there. A separate slide would repeat the matrix.

**4. Problem and solution collapsed into one slide — your call, with a
correction.**

You are right that the video already delivers both, and that re-explaining
them is dead air. But the video *shows the product working*; it never *states
the problem*. Someone watching a shirt appear on a person sees interesting
technology, not "shoppers hesitate, return, and the store loses the sale."
Most hackathon rubrics score problem clarity explicitly, and inference does
not earn that mark.

So it is one slide, roughly twenty seconds, carrying both halves — not two
slides, and not zero.

For the read-later case, the fix is **speaker notes plus an appendix**, not
more on-stage slides. See the appendix section at the end.

**5. Promoted: the eyewear engine costs nothing.**

In your version this is one card ("Multiple AI Engines") among six. It is
worth more than that. Garment try-on is diffusion — server, ~25 seconds, real
money per image. Eyewear runs in the browser — instant, **$0**, and no frame
ever leaves the device. That is a margin argument *and* a privacy argument,
and it is the single hardest thing for a competitor to copy quickly. It now
gets a line of its own on the differentiation slide instead of hiding in a
feature grid.

---

## The deck — 13 slides

Timings assume an **8-minute** slot with a 75-second video. Tell me the real
number and I will rebalance.

### 1 · Team — 0:00

Four names, four roles. Ten seconds. Do not explain the project yet.

**Visual:** logo + 4 photos.

---

### 2 · VIDEO — 0:10

No title, no text, no setup line. Full bleed, 60–90 seconds.

**Speaker:** say nothing. Let it run.

The cold open is the gamble of the whole deck. The room decides in the first
minute whether to pay attention, and a working product does that better than
any sentence you could say over it.

---

### 3 · The Hook — 1:25

> **TryFit AI**
> *Try it on before you buy it.*
>
> **"Ager pora dekhen, tarpor ponno kinen."**

**Visual:** logo lockup, nothing else.

---

### 4 · The question online shopping never answers — 1:40

One slide, both halves. Left side states it, right side answers it.

**Left — the problem, three lines:**

- Online e product **dekhte** pari
- Kintu **nijer upor kemon lagbe** jani na
- hesitation → returns → lost sales

**Right — the answer, one diagram:**

```
   Product image  +  Your photo
              |
          TRYFIT AI
              |
       "See it on you"
```

**The line to land it:**

> **"Customer ke ar imagination-er upor depend korte hobe na."**

That sentence is doing business work, not comedy work. It is the clearest
one-sentence statement of value in the whole deck.

**Speaker:** twenty seconds. The room has just watched it happen — you are
naming what they saw, not teaching it.

---

### 5 · What can it do? — 2:10

Six visual cards, icons and labels only. No paragraphs.

| | |
|---|---|
| Photo try-on | Live try-on |
| Capture & share | Multiple AI engines |
| Store integration | Merchant analytics |

**Speaker:** ten seconds total. The cards are read, not narrated.

---

### 6 · It's not a store — 2:35

**The thesis slide.** Everything before it is product; everything after it is
business.

> We don't want to build another ecommerce store.
> **We want to become the try-on layer for ecommerce.**

```
   Shopify / WooCommerce / Custom store
                  |
              TRYFIT AI
                  |
       Customer sees themselves
```

Slow down here. This is the slide that makes a non-technical judge understand
the business in one look.

---

### 7 · How do we make money? — 3:10

Tree first, then the four cards on the same slide.

```
               TRYFIT AI
                   |
     +-------------+-------------+
     |             |             |
  Consumer      Merchant     Developers
     |             |             |
  Credits     Integrations    SDK / API
     |             |             |
 B2C revenue   SaaS revenue   Usage revenue
```

| | Customer | Model |
|---|---|---|
| **01** | Consumer | Free credits → paid credits / subscription |
| **02** | Shopify / WooCommerce merchant | Store integration → subscription |
| **03** | Custom ecommerce site | API key + SDK |
| **04** | Enterprise | Fully custom → usage-based API |

**The line to say:** *"One AI infrastructure. Four revenue channels."*

This slide should get more attention than the feature slide. Give it the most
animation budget — tree builds first, then the four cards land one by one.

---

### 8 · Why now? — 4:00

No market-size numbers unless sourced. Five points, plain:

- Ecommerce is a visual medium
- Fashion, beauty and accessories are bought on appearance
- Customers want confidence before paying
- Merchants want higher conversion and fewer returns
- AI has made try-on cheap enough to put on every product page

**Visual:** five icons in a row, or one strong photograph with the points beside it.

---

### 9 · Competitive landscape — 4:30

Matrix, not a logo wall.

| | Photo AI | Live | Multiple engines | Merchant control |
|---|---|---|---|---|
| Existing tools | yes | some | limited | limited |
| **TryFit** | yes | yes | yes | yes |

Then, spoken, the differentiation — including the promoted point:

- **Integration-first**, not a destination site
- **Two engines**, routed per product category
- **Eyewear runs in the browser** — instant, costs us nothing, and no frame
  ever leaves the customer's device
- **One account** serves both the shopper and the merchant

**Risk, and it is real:** a matrix with "limited" in a competitor's row is a
claim about their product. If a judge works in this space, that is the row
they will challenge. Either the words get verified before demo day, or the row
header changes from a judgement to a statement about *us* — "what we chose to
optimise for". See open question 4.

---

### 10 · What's real today — 5:10

Label it **Hackathon MVP** on the slide, out loud, in the first sentence.

| Running for real | Staged for the demo |
|---|---|
| Photo try-on (FASHN diffusion) | Payments — no billing wired |
| Live eyewear try-on (in browser) | API key is issued, never verified |
| Engine router | Shopify / WooCommerce screens are config previews |
| Credits, paywall, history | Sign-in is an identity header, not real auth |
| Merchant controls + analytics | |
| Capture & share | |

Volunteering the right column is what makes this slide work. Judges find it in
Q&A anyway — better it is your slide than their gotcha, and it buys the left
column credibility it would not otherwise get.

---

### 11 · Current limitations — 5:50

Four cards:

- **AI quality** — accuracy varies by garment type and by photo quality
- **Latency** — diffusion generation is not instant
- **Coverage** — live try-on is eyewear today, not full-body
- **Production** — needs dedicated inference, queues, storage, monitoring

**Closing line:** *"Today's MVP proves the product experience. Production means
replacing the experimental infrastructure underneath it."*

**Licensing:** if a licensing claim goes on this slide, the exact FASHN model
licence and the Hugging Face Space terms must be checked first. Do not put a
definitive statement up unverified. See open question 5.

---

### 12 · What's next — 6:25

Product evolution, not a task list.

```
TODAY      Photo + live try-on
             |
NEXT       More categories, better accuracy
             |
PLATFORM   Shopify + WooCommerce + SDK + API
             |
SCALE      More AI engines, 3D, richer live experiences
```

---

### 13 · The close — 6:55

> Ecommerce shows you the product.
> **TryFit shows you yourself in the product.**
>
> *Try it on before you buy it.*

Then, and only then, Thank you / Questions.

Q&A from 7:15.

---

## Appendix — 3 slides, never presented

These sit after the thank-you slide. Nobody sees them on stage. They exist so
that a judge who opens the file afterwards, or anyone the deck is forwarded
to, gets the full story without you in the room.

This is the right place for the depth you wanted to preserve — not the
presented deck, which stays lean.

| # | Appendix slide | Carries |
|---|---|---|
| A1 | **The problem, in full** | The three-line version from slide 4, expanded into a paragraph a reader can follow cold. Where the hesitation happens, what it costs a store |
| A2 | **How it works** | The engine router: `mode x category -> engine`. Garment goes to diffusion on the server, eyewear to MediaPipe in the browser. One diagram, one paragraph |
| A3 | **Stack & architecture** | Next.js 16 / Express 5 / Prisma 7 / PostgreSQL, FASHN VTON behind a swappable provider. The slide a technical judge goes looking for |

Speaker notes carry the rest. Every presented slide gets its notes written out
in the `.pptx` notes pane, so the file explains itself even without the
appendix.

**One caveat:** if the deck is submitted as a **PDF**, speaker notes are
usually lost. If that is how it gets submitted, the appendix has to carry more
and I will write those three slides to stand fully alone. Tell me which format
the submission takes.

---

## Banglish moments — 3, placed deliberately

| Slide | Line | Job |
|---|---|---|
| 3 · Hook | *"Ager pora dekhen, tarpor ponno kinen."* | Comedy. Buys attention |
| 4 · Problem + answer | *"Customer ke ar imagination-er upor depend korte hobe na."* | Business. The value in one sentence |
| 13 · Close | *"Pore kemon lagbe?"* — optional, if the close needs a local landing | Memory |

Three is the ceiling. More and it reads as a bit rather than your voice.

Both spellings, so you can swap in Canva without asking me. Bangla script hits
harder on screen for this room but needs a font that renders — Noto Sans
Bengali or Hind Siliguri.

| Latin | Bangla script |
|---|---|
| Ager pora dekhen, tarpor ponno kinen. | আগে পরে দেখেন, তারপর পণ্য কিনেন। |
| Customer ke ar imagination-er upor depend korte hobe na. | কাস্টমারকে আর ইমাজিনেশনের উপর ডিপেন্ড করতে হবে না। |
| Pore kemon lagbe? | পরে কেমন লাগবে? |

---

## Assets to build

| Asset | Slide | Effort | Notes |
|---|---|---|---|
| **The video, 60–90s** | 2 | **Highest risk** | Everything depends on it. Shot, cut and embedded well before demo day |
| Money tree + 4 cards | 7 | Medium | Most animation budget in the deck |
| Try-on layer diagram | 6 | Medium | The thesis picture. Worth doing properly |
| Problem / answer split | 4 | Low | Three lines plus a three-box flow |
| Feature card icons | 5 | Low | Six icons |
| Real vs staged table | 10 | Low | Type only |
| Roadmap timeline | 12 | Low | Four stacked bands |
| Engine router diagram | A2 | Low | Appendix only |
| Screenshots | 4, 5, 10 | Low | The app runs — I can capture all of these |

---

## Decisions already made

- **Format:** this content doc (exact copy + speaker notes) plus a generated
  `.pptx` you import into Canva and restyle. You keep design control.
- **Tone:** engineer-confident. Plain claims backed by real numbers, no
  adjectives doing work that facts should do.

---

## Open questions — reply to these

**1. Pitch length.**
13 slides plus a 75-second video fits about 8 minutes. At 5 minutes the cuts
are, in order: slide 8 (why now), slide 5 (feature cards, since the video
covered them), slide 11 merges into slide 10. That lands at 10 slides. Tell me
the real number.

**2. The video — shot already, or still to make?**
If it is not shot, that is the first thing to build, not the deck. The whole
opening is designed around it, and it is the highest-risk asset in the plan.

**3. Bangla script or Latin as the default in the deck?**
Both variants go in either way. This is only about which one I set first.

**4. The competitor matrix.**
The "limited" cells are claims about other people's products. Either you
confirm them, or I research and cite each one, or the row header changes to
describe our own priorities instead. Pick one — do not present it unverified.

**5. Licensing on the limitations slide.**
Same problem. The exact FASHN model licence and the Hugging Face Space terms
need checking before any definitive sentence goes on screen. Want me to go
verify both, or drop licensing from that card?

**6. Team slide.**
I need four names and roles.

**7. Submission format — PPTX/Canva link, or PDF?**
Decides whether speaker notes survive, and therefore how much the three
appendix slides have to carry on their own.
