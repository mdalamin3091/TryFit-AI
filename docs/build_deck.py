"""Builds docs/deck.pptx from the agreed content.

Styled in the product's own palette so it is presentable as-is, but built from
plain text boxes, tables and rectangles only — so a Canva template applies
cleanly instead of fighting exotic shapes.
"""
import os
from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE
from pptx.oxml.ns import qn

ROOT = "/Users/globalarraytics/Desktop/Ashik/Projcts/TryFit-AI"
SHOTS = f"{ROOT}/docs/deck-assets"
PRESETS = f"{ROOT}/backend/uploads/presets"

INK = RGBColor(0x0E, 0x0D, 0x10)
SURFACE = RGBColor(0x17, 0x16, 0x1B)
SURFACE2 = RGBColor(0x20, 0x1E, 0x26)
BONE = RGBColor(0xF4, 0xEF, 0xE7)
MUTED = RGBColor(0x9A, 0x94, 0xA4)
BRASS = RGBColor(0xD9, 0xBE, 0x8B)
GREEN = RGBColor(0x7F, 0xC2, 0x9B)

DISPLAY = "Georgia"
BODY = "Arial"

W, H = Inches(13.333), Inches(7.5)
M = Inches(0.85)

prs = Presentation()
prs.slide_width, prs.slide_height = W, H
BLANK = prs.slide_layouts[6]


def slide(notes=""):
    s = prs.slides.add_slide(BLANK)
    bg = s.background.fill
    bg.solid()
    bg.fore_color.rgb = INK
    if notes:
        s.notes_slide.notes_text_frame.text = notes
    return s


def box(s, x, y, w, h, text, size=18, color=BONE, font=BODY, bold=False,
        align=PP_ALIGN.LEFT, italic=False, spacing=1.25, caps=False):
    tb = s.shapes.add_textbox(x, y, w, h)
    tf = tb.text_frame
    tf.word_wrap = True
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    lines = text.split("\n")
    for i, line in enumerate(lines):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = align
        p.line_spacing = spacing
        r = p.add_run()
        r.text = line.upper() if caps else line
        f = r.font
        f.size, f.name, f.bold, f.italic = Pt(size), font, bold, italic
        f.color.rgb = color
    return tb


def eyebrow(s, text, y=None):
    return box(s, M, y or Inches(0.62), Inches(8), Inches(0.3), text,
               size=11, color=BRASS, bold=True, caps=True)


def title(s, text, y=Inches(1.05), size=42, color=BONE, w=None):
    return box(s, M, y, w or (W - 2 * M), Inches(1.5), text,
               size=size, color=color, font=DISPLAY, spacing=1.1)


def rule(s, y, x=None, w=None, color=BRASS, thick=Pt(1.25)):
    ln = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, x or M, y, w or Inches(1.6), thick)
    ln.fill.solid()
    ln.fill.fore_color.rgb = color
    ln.line.fill.background()
    ln.shadow.inherit = False
    return ln


def card(s, x, y, w, h, fill=SURFACE, line=None, rounded=True):
    shape = MSO_SHAPE.ROUNDED_RECTANGLE if rounded else MSO_SHAPE.RECTANGLE
    c = s.shapes.add_shape(shape, x, y, w, h)
    c.fill.solid()
    c.fill.fore_color.rgb = fill
    if line:
        c.line.color.rgb = line
        c.line.width = Pt(1)
    else:
        c.line.fill.background()
    c.shadow.inherit = False
    if rounded:
        c.adjustments[0] = 0.06
    c.text_frame.text = ""
    return c


def table(s, x, y, w, h, rows, col_w=None, header=True, size=14):
    n_r, n_c = len(rows), len(rows[0])
    g = s.shapes.add_table(n_r, n_c, x, y, w, h).table
    if col_w:
        for i, cw in enumerate(col_w):
            g.columns[i].width = cw
    for ri, row in enumerate(rows):
        g.rows[ri].height = Inches(0.52)
        for ci, val in enumerate(row):
            cell = g.cell(ri, ci)
            cell.text = str(val)
            cell.fill.solid()
            cell.fill.fore_color.rgb = SURFACE2 if (header and ri == 0) else SURFACE
            cell.margin_left = Inches(0.18)
            cell.margin_top = Inches(0.06)
            cell.vertical_anchor = MSO_ANCHOR.MIDDLE
            p = cell.text_frame.paragraphs[0]
            r = p.runs[0] if p.runs else p.add_run()
            r.font.size = Pt(size)
            r.font.name = BODY
            r.font.bold = header and ri == 0
            r.font.color.rgb = BRASS if (header and ri == 0) else BONE
            cell_border(cell)
    return g


LINE = RGBColor(0x2A, 0x28, 0x31)


def cell_border(cell, color=LINE, width=Pt(0.75)):
    """python-pptx has no border API, and PowerPoint's default grid is a light
    hairline that shouts on a dark slide. Injected in schema order — lnL, lnR,
    lnT, lnB must precede the fill element already on tcPr."""
    tcPr = cell._tc.get_or_add_tcPr()
    for tag in ("a:lnB", "a:lnT", "a:lnR", "a:lnL"):
        for existing in tcPr.findall(qn(tag)):
            tcPr.remove(existing)
        ln = tcPr.makeelement(qn(tag), {"w": str(int(width)), "cap": "flat",
                                        "cmpd": "sng", "algn": "ctr"})
        fill = ln.makeelement(qn("a:solidFill"), {})
        fill.append(fill.makeelement(qn("a:srgbClr"), {"val": str(color)}))
        ln.append(fill)
        tcPr.insert(0, ln)


def pic(s, path, x, y, w=None, h=None):
    if not os.path.exists(path):
        return None
    return s.shapes.add_picture(path, x, y, width=w, height=h)


def banglish(s, latin, y):
    box(s, M, y, W - 2 * M, Inches(0.6), f'"{latin}"',
        size=24, color=BRASS, font=DISPLAY, italic=True)


# ───────────────────────────── 1 · Team
s = slide("10 seconds. Do not explain the project here.\n\n"
          "\"We're [team name]. I'm [name]. Rather than describe what we built, "
          "we'd like to just show you.\"")
eyebrow(s, "Hackathon 2026")
title(s, "TryFit AI", y=Inches(2.3), size=72)
rule(s, Inches(3.68))
box(s, M, Inches(3.95), Inches(9), Inches(2),
    "[NAME]  —  [ROLE]\n[NAME]  —  [ROLE]\n[NAME]  —  [ROLE]\n[NAME]  —  [ROLE]",
    size=18, color=MUTED, spacing=1.6)
box(s, M, Inches(6.6), Inches(9), Inches(0.4), "Try it on before you buy it.",
    size=16, color=BRASS, italic=True, font=DISPLAY)

# ───────────────────────────── 2 · Video
s = slide("Say NOTHING. Do not narrate over the video. If the room laughs at the "
          "live try-on, let them.\n\nRuns to 1:40.")
ph = card(s, Inches(0), Inches(0), W, H, fill=RGBColor(0x05, 0x05, 0x06), rounded=False)
box(s, M, Inches(3.2), W - 2 * M, Inches(1.2),
    "[  REPLACE THIS SLIDE WITH THE 90-SECOND VIDEO  ]",
    size=22, color=MUTED, align=PP_ALIGN.CENTER, caps=True)
box(s, M, Inches(4.1), W - 2 * M, Inches(0.6),
    "Full bleed. No title, no caption, no narration.",
    size=15, color=RGBColor(0x55, 0x51, 0x5C), align=PP_ALIGN.CENTER, italic=True)

# ───────────────────────────── 3 · Hook
s = slide('"Ager pora dekhen, tarpor ponno kinen. That\'s the whole product in '
          'one line."\n\n15 seconds.\n\nBangla script if you swap it in Canva: '
          'আগে পরে দেখেন, তারপর পণ্য কিনেন।')
title(s, "TryFit AI", y=Inches(2.5), size=80)
rule(s, Inches(4.02), w=Inches(2.2))
box(s, M, Inches(4.25), Inches(10), Inches(0.6), "Try it on before you buy it.",
    size=26, color=BONE, font=DISPLAY, italic=True)
banglish(s, "Ager pora dekhen, tarpor ponno kinen.", Inches(5.3))

# ───────────────────────────── 4 · Problem + answer
s = slide("25 seconds. You are NAMING what the room just watched, not teaching it. "
          "Do not slow down.\n\n"
          "\"Every online store shows you the product. None of them show you "
          "yourself. So the customer guesses — and a guess is what turns into a "
          "return, or a cart that never gets finished. Customer ke ar "
          "imagination-er upor depend korte hobe na.\"\n\n"
          "CAREFUL: no return-rate percentage. If asked in Q&A, say you did not "
          "want to quote a number you could not source.\n\n"
          "Bangla script: কাস্টমারকে আর ইমাজিনেশনের উপর ডিপেন্ড করতে হবে না।")
eyebrow(s, "The problem")
title(s, "The question online\nshopping never answers", size=36, w=Inches(6.0))
rule(s, Inches(2.75))
box(s, M, Inches(3.15), Inches(5.4), Inches(2.2),
    "Online e product  dekhte  pari\n"
    "Kintu  nijer upor kemon lagbe  jani na\n"
    "hesitation  →  returns  →  lost sales",
    size=19, color=BONE, spacing=1.9)
# Portrait sources are 2:3, so h=4.2in makes each 2.8in wide. Laid out to
# leave a real gutter and still clear the right edge.
pic(s, f"{PRESETS}/person5.png", Inches(7.5), Inches(1.15), h=Inches(4.2))
pic(s, f"{SHOTS}/result-dress-rgb.png", Inches(10.5), Inches(1.15), h=Inches(4.2))
box(s, Inches(7.5), Inches(5.52), Inches(2.8), Inches(0.35), "Her photo",
    size=12, color=MUTED, caps=True, align=PP_ALIGN.CENTER)
box(s, Inches(10.5), Inches(5.52), Inches(2.8), Inches(0.35), "See it on you",
    size=12, color=BRASS, caps=True, align=PP_ALIGN.CENTER)
banglish(s, "Customer ke ar imagination-er upor depend korte hobe na.", Inches(6.45))

# ───────────────────────────── 5 · What it does
s = slide("15 seconds. The cards are READ, not narrated.\n\n"
          "\"Photo try-on, live try-on, share, two engines underneath, store "
          "integration, and analytics for the merchant. That's the surface. What "
          "matters is what's under it.\"")
eyebrow(s, "What it does")
title(s, "Six things, one product")
rule(s, Inches(2.5))
items = ["Photo try-on", "Live try-on", "Capture & share",
         "Two AI engines", "Store integration", "Merchant analytics"]
cw, ch, gap = Inches(3.45), Inches(1.65), Inches(0.3)
for i, label in enumerate(items):
    cx = M + (i % 3) * (cw + gap)
    cy = Inches(3.05) + (i // 3) * (ch + gap)
    card(s, cx, cy, cw, ch, line=RGBColor(0x2A, 0x28, 0x31))
    box(s, cx + Inches(0.3), cy + Inches(0.55), cw - Inches(0.6), Inches(0.6),
        label, size=19, color=BONE, font=DISPLAY)

# ───────────────────────────── 6 · It's not a store
s = slide("35 seconds. SLOW DOWN — this is the slide that makes a non-technical "
          "judge understand the business in one look.\n\n"
          "\"The store you saw in the video is ours, but that's not the product. "
          "That's a reference implementation. The product is the layer underneath "
          "— the part any store can put on top of its own catalogue. We don't want "
          "your customers to come to us. We want to sit inside where they already "
          "shop.\"")
eyebrow(s, "The thesis")
title(s, "It's not a store", size=46)
box(s, M, Inches(2.35), Inches(5.9), Inches(1.6),
    "We don't want to build another\necommerce store.",
    size=20, color=MUTED, spacing=1.4)
box(s, M, Inches(3.75), Inches(5.9), Inches(1.6),
    "We want to become the\ntry-on layer for ecommerce.",
    size=24, color=BRASS, font=DISPLAY, spacing=1.35)

dx, dw = Inches(7.3), Inches(5.15)
card(s, dx, Inches(1.5), dw, Inches(1.0), fill=SURFACE2)
box(s, dx, Inches(1.78), dw, Inches(0.5), "Shopify   ·   WooCommerce   ·   Custom store",
    size=14, color=BONE, align=PP_ALIGN.CENTER)
box(s, dx, Inches(2.62), dw, Inches(0.4), "↓", size=20, color=BRASS, align=PP_ALIGN.CENTER)
card(s, dx, Inches(3.15), dw, Inches(1.1), fill=BRASS)
box(s, dx, Inches(3.45), dw, Inches(0.6), "TRYFIT AI",
    size=22, color=INK, bold=True, align=PP_ALIGN.CENTER, font=DISPLAY)
box(s, dx, Inches(4.37), dw, Inches(0.4), "↓", size=20, color=BRASS, align=PP_ALIGN.CENTER)
card(s, dx, Inches(4.9), dw, Inches(1.0), fill=SURFACE2)
box(s, dx, Inches(5.18), dw, Inches(0.5), "Customer sees themselves",
    size=14, color=BONE, align=PP_ALIGN.CENTER)

# ───────────────────────────── 7 · Revenue
s = slide("50 seconds. Give this slide the MOST animation budget in the deck — "
          "tree first, then the four cards one at a time.\n\n"
          "\"One AI infrastructure, four revenue channels. A shopper buys credits. "
          "A Shopify merchant pays a subscription to put try-on on their product "
          "pages. A custom store takes the SDK and an API key. And a large business "
          "that wants it built into their own system takes the raw API. Same engine "
          "underneath all four.\"")
eyebrow(s, "Business model")
title(s, "One infrastructure. Four revenue channels.", size=38)
rule(s, Inches(2.45))
rows = [
    ["", "Customer", "What they get", "Model"],
    ["01", "Consumer", "AI try-on", "Free credits → paid credits / subscription"],
    ["02", "Shopify / WooCommerce merchant", "Store integration", "SaaS subscription"],
    ["03", "Custom ecommerce site", "SDK / widget", "API key + usage"],
    ["04", "Enterprise", "Raw API", "Usage-based / enterprise"],
]
table(s, M, Inches(2.95), W - 2 * M, Inches(3.0), rows,
      col_w=[Inches(0.7), Inches(3.9), Inches(2.7), Inches(4.35)], size=13)
box(s, M, Inches(6.35), W - 2 * M, Inches(0.5),
    "B2C credits   ·   SaaS subscriptions   ·   usage-based API   —   one engine underneath",
    size=14, color=MUTED, italic=True)

# ───────────────────────────── 8 · Two engines
s = slide("45 seconds.\n\n"
          "\"There are two engines behind those buttons, and the product picks "
          "between them per category. Clothing goes to a diffusion model on our "
          "server — about 25 seconds, and it costs us money every time. Eyewear "
          "never touches our server at all. It runs in the browser at frame rate, "
          "it costs us nothing, and the customer's camera frames never leave their "
          "phone. That's a margin argument and a privacy argument in the same "
          "design decision.\"")
eyebrow(s, "How it works")
title(s, "Not every try-on needs a GPU", size=42)
rule(s, Inches(2.5))
rows = [
    ["", "Garment", "Eyewear"],
    ["Engine", "FASHN diffusion", "Face landmarking"],
    ["Runs on", "Our server", "The customer's browser"],
    ["Time", "~25 seconds", "Instant"],
    ["Cost per try-on", "Real money", "$0"],
    ["Photo leaves the device", "Yes", "Never"],
]
g = table(s, M, Inches(2.95), W - 2 * M, Inches(3.3), rows,
          col_w=[Inches(3.3), Inches(4.15), Inches(4.2)], size=14)
for ri in (4, 5):
    cell = g.cell(ri, 2)
    r = cell.text_frame.paragraphs[0].runs[0]
    r.font.color.rgb = GREEN
    r.font.bold = True

# ───────────────────────────── 9 · Why now
s = slide("30 seconds. NO market-size numbers unless you have a source you can "
          "name out loud.\n\n"
          "\"None of this is new demand. What changed is the cost. Try-on used to "
          "mean a 3D pipeline and a studio shoot per garment. Now it's a model "
          "call — and for some categories, as we just showed, not even that.\"")
eyebrow(s, "Timing")
title(s, "Why now")
rule(s, Inches(2.5))
for i, line in enumerate([
    "Ecommerce is a visual medium",
    "Fashion, beauty and accessories are bought on appearance",
    "Customers want confidence before paying",
    "Merchants want higher conversion and fewer returns",
    "AI has made try-on cheap enough to put on every product page",
]):
    y = Inches(3.05) + i * Inches(0.68)
    box(s, M, y, Inches(0.5), Inches(0.5), f"0{i+1}", size=13, color=BRASS, bold=True)
    box(s, M + Inches(0.75), y - Inches(0.03), Inches(10), Inches(0.5), line,
        size=19, color=BONE)

# ───────────────────────────── 10 · Competition
s = slide("40 seconds.\n\n"
          "\"We're not claiming an empty market. Perfect Corp, FASHN, Vue.ai, "
          "Walmart's Zeekit — this space is real, and that's validation, not a "
          "threat. Where we're aiming is different: most of these are priced and "
          "shaped for large retailers. We're building the version a small merchant "
          "can switch on.\"\n\n"
          "NOTE: the original matrix put 'limited' in a competitor's row. That is a "
          "claim about someone else's product and it is the row a knowledgeable "
          "judge would challenge. Reframed to describe our own choices. Restore the "
          "matrix only once each cell is verified.")
eyebrow(s, "Landscape")
title(s, "Virtual try-on already exists.\nThat's good news.", size=38)
rule(s, Inches(2.85))
box(s, M, Inches(3.2), Inches(11.6), Inches(0.5),
    "Perfect Corp / YouCam     ·     FASHN     ·     Vue.ai     ·     Zeekit (Walmart)",
    size=17, color=MUTED)
box(s, M, Inches(4.05), Inches(11.6), Inches(0.4), "What we optimised for",
    size=12, color=BRASS, bold=True, caps=True)
for i, line in enumerate([
    "Integration-first — built to sit on someone else's store",
    "Two engines, routed per product category",
    "Eyewear at zero marginal cost, fully on-device",
    "One account serving both the shopper and the merchant",
]):
    box(s, M, Inches(4.5) + i * Inches(0.52), Inches(11.6), Inches(0.45),
        f"—   {line}", size=17, color=BONE)

# ───────────────────────────── 11 · What's real
s = slide("40 seconds. This slide buys the left column its credibility.\n\n"
          "\"This is a hackathon MVP, so here's the honest split. Everything on the "
          "left runs — you saw most of it in the video. Everything on the right is "
          "staged: payments do nothing, the API key we issue is never checked, and "
          "the Shopify screens are configuration previews rather than a real OAuth "
          "app. We'd rather tell you than have you find it.\"")
eyebrow(s, "Hackathon MVP")
title(s, "What's real today", size=42)
rule(s, Inches(2.5))
rows = [
    ["Running for real", "Staged for the demo"],
    ["Photo try-on — FASHN diffusion", "Payments — no billing wired"],
    ["Live eyewear try-on — in browser", "API key is issued, never verified"],
    ["Engine router", "Shopify / Woo screens are config previews"],
    ["Credits, paywall, history", "Sign-in is an identity header, not real auth"],
    ["Merchant controls + analytics", ""],
    ["Capture & share", ""],
]
g = table(s, M, Inches(2.95), W - 2 * M, Inches(3.6), rows,
          col_w=[Inches(5.8), Inches(5.83)], size=14)
g.cell(0, 0).text_frame.paragraphs[0].runs[0].font.color.rgb = GREEN

# ───────────────────────────── 12 · Limitations
s = slide("35 seconds.\n\n"
          "\"Four things we know aren't solved. Quality depends a lot on the input "
          "photo. Diffusion isn't instant and won't be. Live try-on is eyewear only, "
          "because a diffusion model can't run at 30 frames a second. And the "
          "infrastructure under this is a development setup, not a production one. "
          "Licensing is the fifth — which model we can use commercially is something "
          "we need to validate properly before we ship.\"")
eyebrow(s, "Reality check")
title(s, "What isn't solved", size=42)
rule(s, Inches(2.5))
cards = [
    ("AI quality", "Accuracy varies by garment\ntype and photo quality"),
    ("Latency", "Diffusion generation\nis not instant"),
    ("Coverage", "Live try-on is eyewear\ntoday, not full body"),
    ("Production", "Needs dedicated inference,\nqueues, storage, monitoring"),
]
cw2 = Inches(2.72)
for i, (head, body_t) in enumerate(cards):
    cx = M + i * (cw2 + Inches(0.22))
    card(s, cx, Inches(3.05), cw2, Inches(1.95), line=RGBColor(0x2A, 0x28, 0x31))
    box(s, cx + Inches(0.28), Inches(3.3), cw2 - Inches(0.5), Inches(0.4), head,
        size=18, color=BRASS, font=DISPLAY)
    box(s, cx + Inches(0.28), Inches(3.85), cw2 - Inches(0.5), Inches(1.2), body_t,
        size=13, color=MUTED, spacing=1.3)
box(s, M, Inches(5.5), W - 2 * M, Inches(0.9),
    "Today's MVP proves the product experience.\n"
    "Production means replacing the experimental infrastructure underneath it.",
    size=18, color=BONE, font=DISPLAY, italic=True, spacing=1.35)

# ───────────────────────────── 13 · Roadmap
s = slide("30 seconds.\n\n"
          "\"Near term, more categories and better accuracy. Then the platform work "
          "— the real Shopify app, the WooCommerce plugin, the SDK. After that, more "
          "engines: 3D garments, full-body live try-on, fit and sizing "
          "intelligence.\"")
eyebrow(s, "Roadmap")
title(s, "What's next")
rule(s, Inches(2.5))
bands = [
    ("TODAY", "Photo + live try-on", Inches(6.0)),
    ("NEXT", "More categories, better accuracy", Inches(7.8)),
    ("PLATFORM", "Shopify + WooCommerce + SDK + API", Inches(9.6)),
    ("SCALE", "More AI engines, 3D, richer live experiences", Inches(11.6)),
]
for i, (label, text, bw) in enumerate(bands):
    y = Inches(3.05) + i * Inches(0.92)
    shade = RGBColor(0x1A, 0x18, 0x1F) if i % 2 == 0 else SURFACE2
    card(s, M, y, bw, Inches(0.72), fill=shade)
    box(s, M + Inches(0.3), y + Inches(0.19), Inches(1.9), Inches(0.4), label,
        size=13, color=BRASS, bold=True, caps=True)
    box(s, M + Inches(2.3), y + Inches(0.17), bw - Inches(2.6), Inches(0.4), text,
        size=16, color=BONE)

# ───────────────────────────── 14 · Close
s = slide("25 seconds. Ends around 8:05, leaving ~2 minutes of Q&A in a 10-minute "
          "slot.\n\n"
          "\"Ecommerce shows you the product. TryFit shows you yourself in the "
          "product. Try it on before you buy it. Thank you — happy to take "
          "questions.\"")
pic(s, f"{SHOTS}/result-dress-rgb.png", Inches(9.1), Inches(0), h=H)
shade = card(s, Inches(0), Inches(0), Inches(9.25), H, fill=INK, rounded=False)
shade.line.fill.background()
box(s, M, Inches(2.35), Inches(8.0), Inches(1.0), "Ecommerce shows you the product.",
    size=26, color=MUTED, font=DISPLAY)
box(s, M, Inches(3.25), Inches(8.0), Inches(1.6),
    "TryFit shows you yourself\nin the product.",
    size=38, color=BONE, font=DISPLAY, spacing=1.2)
rule(s, Inches(5.05), w=Inches(2.2))
box(s, M, Inches(5.45), Inches(8.0), Inches(0.5), "Try it on before you buy it.",
    size=20, color=BRASS, italic=True, font=DISPLAY)
box(s, M, Inches(6.35), Inches(8.0), Inches(0.5), "TryFit AI   ·   Thank you",
    size=14, color=MUTED, caps=True)

# ───────────────────────────── Appendix
def appendix(head, eyebrow_text, body_lines, notes):
    s = slide(notes)
    eyebrow(s, f"Appendix — not presented   ·   {eyebrow_text}")
    title(s, head, size=36)
    rule(s, Inches(2.5))
    box(s, M, Inches(2.95), W - 2 * M, Inches(4.2), body_lines,
        size=14, color=BONE, spacing=1.45)
    return s


appendix(
    "The problem, in full", "A1",
    "A shopper finds a jacket they like. The photo shows a model who is not them,\n"
    "in a size that may not be theirs, in lighting they will never stand in.\n"
    "So they do one of two things: they leave, or they buy two sizes and send one back.\n"
    "\n"
    "Both cost the store money. The first costs a sale that never appears in any report.\n"
    "The second costs shipping twice, handling, and a customer less likely to order again.\n"
    "\n"
    "The gap is not information — size charts, measurements and reviews already exist.\n"
    "The gap is seeing yourself in it, and that is the one thing a product page\n"
    "has never been able to show.",
    "Appendix slide. Never presented. Exists so a judge who opens the file later "
    "gets the full problem statement without you in the room.")

appendix(
    "How the engine router works", "A2",
    "Every product declares a category. Every try-on requests a mode.\n"
    "Together they select an engine:      mode  ×  category  →  engine\n"
    "\n"
    "        clothing  ×  photo   →   FASHN diffusion, on the server\n"
    "        clothing  ×  live    →   not supported\n"
    "        eyewear   ×  photo   →   face landmarking, in the browser\n"
    "        eyewear   ×  live    →   face landmarking, in the browser\n"
    "\n"
    "The engine is derived from that table, never stored on the product. Adding a\n"
    "category — footwear, jewellery, cosmetics — means adding a row, not rewriting\n"
    "the product page. A mode with no engine renders as a disabled control that\n"
    "explains why, which is how the merchant dashboard can honestly say diffusion\n"
    "cannot run at 30 frames per second.",
    "Appendix slide. Never presented. The technical detail a judge may go looking "
    "for after the fact.")

appendix(
    "Stack and architecture", "A3",
    "Frontend    Next.js 16 (App Router), React 19, Tailwind v4, TanStack Query, Zustand\n"
    "Backend     Express 5, TypeScript, Prisma 7, PostgreSQL 16, Zod\n"
    "AI          FASHN VTON 1.5 / 1.6 behind a swappable provider interface;\n"
    "            MediaPipe face landmarking in the browser\n"
    "\n"
    "    browser  ──/api/*──>  Next.js rewrite  ──>  Express  ──>  PostgreSQL\n"
    "                                                   │\n"
    "                                                   └──>  TryOnProvider  ──>  FASHN VTON\n"
    "\n"
    "Generation is asynchronous: the request returns 202 immediately and the client\n"
    "polls for the result. The provider is selected by configuration, so the hosted\n"
    "development model and a paid production endpoint are the same code path.",
    "Appendix slide. Never presented.")

out = f"{ROOT}/docs/deck.pptx"
prs.save(out)
print(f"wrote {out} — {len(prs.slides.__iter__.__self__._sldIdLst)} slides")
