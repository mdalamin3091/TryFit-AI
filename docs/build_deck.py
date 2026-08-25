"""Builds docs/deck.pptx.

Design direction — derived from docs/ppt-template.pptx and the infographic
references, then repointed at TryFit:

  Kept        20x11.25in canvas, Poppins + League Spartan, two-tone headings
              (light first line, bold coloured second), full-height side
              panels, thick rounded image frames, bottom-left accent bar.
  Changed     the template's corporate blue for plum + brass on warm bone.
              Blue is every deck; plum and brass are the product's own
              palette, so the slides and the app read as the same thing.
  Signature   every photograph sits in a mirror frame — plum outer edge,
              brass inner hairline. A fitting-room mirror, and it makes the
              before/after pair read as one object rather than two pictures.

Edit this file, not the .pptx — the next build overwrites the deck.
"""
import os
from PIL import Image, ImageDraw

from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE
from pptx.oxml.ns import qn

ROOT = "/Users/globalarraytics/Desktop/Ashik/Projcts/TryFit-AI"
ASSETS = f"{ROOT}/docs/deck-assets"
DERIVED = f"{ASSETS}/derived"
PRESETS = f"{ROOT}/backend/uploads/presets"
os.makedirs(DERIVED, exist_ok=True)

# ── palette ───────────────────────────────────────────────────────────────
INK = RGBColor(0x22, 0x1A, 0x2B)        # aubergine-black, all body copy
PLUM = RGBColor(0x5B, 0x3A, 0x72)       # primary, replaces the template blue
PLUM_DEEP = RGBColor(0x3C, 0x24, 0x50)  # panels that carry white text
BRASS = RGBColor(0xC0, 0x8A, 0x3E)      # accent: mirror trim, hardware
BONE = RGBColor(0xF7, 0xF3, 0xEC)       # page
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
GREY = RGBColor(0x7A, 0x72, 0x82)       # secondary text
HAIR = RGBColor(0xE2, 0xDA, 0xD0)       # hairlines on bone
NEAR_BLACK = RGBColor(0x14, 0x10, 0x19)

# Tints for the infographic cards. Four, cycled — enough variety to read as a
# set, few enough that it does not turn into a colour chart.
MIST = RGBColor(0xE9, 0xE2, 0xF2)
BLUSH = RGBColor(0xF5, 0xDC, 0xD5)
SAGE = RGBColor(0xD8, 0xE5, 0xDB)
SAND = RGBColor(0xF3, 0xE6, 0xCB)
TINTS = [MIST, BLUSH, SAGE, SAND]
TINT_MARKS = [PLUM, RGBColor(0xB5, 0x5B, 0x4A), RGBColor(0x4A, 0x7A, 0x5C), BRASS]

DISPLAY = "League Spartan"
BODY = "Poppins"

W, H = Inches(20), Inches(11.25)
M = Inches(1.15)

prs = Presentation()
prs.slide_width, prs.slide_height = W, H
BLANK = prs.slide_layouts[6]


# ── image preparation ─────────────────────────────────────────────────────
def rounded(src, name, w, h, radius=64):
    """Cover-crops to w:h and rounds the corners, so the frame reads as one
    object instead of a photo sitting inside a box."""
    out = f"{DERIVED}/{name}.png"
    img = Image.open(src).convert("RGBA")
    scale = max(w / img.width, h / img.height)
    img = img.resize((round(img.width * scale), round(img.height * scale)), Image.LANCZOS)
    left, top = (img.width - w) // 2, (img.height - h) // 2
    img = img.crop((left, top, left + w, top + h))
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, w - 1, h - 1], radius=radius, fill=255)
    img.putalpha(mask)
    img.save(out)
    return out


# ── slide primitives ──────────────────────────────────────────────────────
def slide(fill=BONE, notes=""):
    s = prs.slides.add_slide(BLANK)
    bg = s.background.fill
    bg.solid()
    bg.fore_color.rgb = fill
    if notes:
        s.notes_slide.notes_text_frame.text = notes
    return s


def track(run, hundredths_pt):
    run.font._rPr.set("spc", str(hundredths_pt))


def box(s, x, y, w, h, text, size=20, color=INK, font=BODY, bold=False,
        align=PP_ALIGN.LEFT, italic=False, spacing=1.3, caps=False, spc=None):
    tb = s.shapes.add_textbox(x, y, w, h)
    tf = tb.text_frame
    tf.word_wrap = True
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    for i, line in enumerate(text.split("\n")):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = align
        p.line_spacing = spacing
        r = p.add_run()
        r.text = line.upper() if caps else line
        r.font.size, r.font.name = Pt(size), font
        r.font.bold, r.font.italic = bold, italic
        r.font.color.rgb = color
        if spc:
            track(r, spc)
    return tb


def shape(s, kind, x, y, w, h, fill=None, line=None, line_w=Pt(1), radius=None):
    sh = s.shapes.add_shape(kind, x, y, w, h)
    if fill is None:
        sh.fill.background()
    else:
        sh.fill.solid()
        sh.fill.fore_color.rgb = fill
    if line is None:
        sh.line.fill.background()
    else:
        sh.line.color.rgb = line
        sh.line.width = line_w
    sh.shadow.inherit = False
    if radius is not None and kind == MSO_SHAPE.ROUNDED_RECTANGLE:
        sh.adjustments[0] = radius
    sh.text_frame.text = ""
    return sh


def heading(s, x, y, line1, line2, size=54, tone=PLUM, on_dark=False, w=Inches(11)):
    """The template's signature: a light first line, then the point in bold
    colour underneath. Carried over so the deck matches the chosen template."""
    box(s, x, y, w, Inches(1.0), line1, size=size, font=DISPLAY,
        color=(WHITE if on_dark else INK), spacing=1.0, caps=True, spc=20)
    box(s, x, y + Inches(size / 62), w, Inches(1.2), line2, size=size, font=DISPLAY,
        color=(BRASS if on_dark else tone), bold=True, spacing=1.0, caps=True, spc=20)


def accent_bar(s, x=None, y=None, color=PLUM):
    """Bottom-left marker from the template. Keeps every slide anchored."""
    shape(s, MSO_SHAPE.RECTANGLE, x or M, y or (H - Inches(1.25)),
          Inches(2.4), Inches(0.16), fill=color)


def tag(s, n, total=14, color=GREY):
    box(s, W - Inches(2.6), H - Inches(1.05), Inches(1.5), Inches(0.4),
        f"{n:02d} / {total}", size=13, color=color, font=BODY,
        align=PP_ALIGN.RIGHT, spc=60)


def mirror(s, src, x, y, w, h, caption=None, cap_color=GREY, on_dark=False):
    """The signature frame: plum edge, brass hairline inside it, photo within.
    A fitting-room mirror — and it makes a before/after pair read as one
    object rather than two loose pictures."""
    pad = Inches(0.13)
    shape(s, MSO_SHAPE.ROUNDED_RECTANGLE, x, y, w, h,
          fill=(PLUM_DEEP if on_dark else PLUM), radius=0.055)
    shape(s, MSO_SHAPE.ROUNDED_RECTANGLE, x + pad / 2, y + pad / 2,
          w - pad, h - pad, fill=None, line=BRASS, line_w=Pt(1.25), radius=0.055)
    px = int((w - pad * 2) / 914400 * 150)
    py = int((h - pad * 2) / 914400 * 150)
    img = rounded(src, os.path.basename(src).split(".")[0] + f"_{px}x{py}", px, py, radius=42)
    s.shapes.add_picture(img, x + pad, y + pad, width=w - pad * 2, height=h - pad * 2)
    if caption:
        box(s, x, y + h + Inches(0.22), w, Inches(0.4), caption, size=14,
            color=cap_color, caps=True, align=PP_ALIGN.CENTER, spc=120)


def tint_card(s, i, x, y, w, h, title, body, size_t=22, size_b=15):
    """The pastel card from the infographic references. The coloured chip on
    the left edge is the marker — no numbering, because these are a set, not
    a sequence."""
    fill = TINTS[i % len(TINTS)]
    mark = TINT_MARKS[i % len(TINT_MARKS)]
    shape(s, MSO_SHAPE.ROUNDED_RECTANGLE, x, y, w, h, fill=fill, radius=0.12)
    shape(s, MSO_SHAPE.ROUNDED_RECTANGLE, x, y + h * 0.22, Inches(0.11), h * 0.56,
          fill=mark, radius=0.5)
    box(s, x + Inches(0.55), y + Inches(0.42), w - Inches(1.0), Inches(0.5), title,
        size=size_t, color=INK, font=DISPLAY, bold=True, spacing=1.0)
    if body:
        box(s, x + Inches(0.55), y + Inches(1.05), w - Inches(1.0), h - Inches(1.3),
            body, size=size_b, color=RGBColor(0x4A, 0x42, 0x52), spacing=1.45)


def dotted(s, x1, y1, x2, y2, color=RGBColor(0xB9, 0xB0, 0xC2)):
    conn = s.shapes.add_connector(2, x1, y1, x2, y2)  # 2 = straight
    conn.line.color.rgb = color
    conn.line.width = Pt(1.5)
    conn.line._get_or_add_ln().append(
        conn.line._get_or_add_ln().makeelement(qn("a:prstDash"), {"val": "sysDash"}))
    return conn


def cell_border(cell, color=HAIR, width=Pt(0.75)):
    tcPr = cell._tc.get_or_add_tcPr()
    for t in ("a:lnB", "a:lnT", "a:lnR", "a:lnL"):
        for old in tcPr.findall(qn(t)):
            tcPr.remove(old)
        ln = tcPr.makeelement(qn(t), {"w": str(int(width)), "cap": "flat",
                                      "cmpd": "sng", "algn": "ctr"})
        f = ln.makeelement(qn("a:solidFill"), {})
        f.append(f.makeelement(qn("a:srgbClr"), {"val": str(color)}))
        ln.append(f)
        tcPr.insert(0, ln)


def table(s, x, y, w, h, rows, col_w=None, size=17, head_fill=PLUM,
          body_fill=WHITE, head_color=WHITE, body_color=INK, border=HAIR,
          row_h=Inches(0.78)):
    g = s.shapes.add_table(len(rows), len(rows[0]), x, y, w, h).table
    if col_w:
        for i, cw in enumerate(col_w):
            g.columns[i].width = cw
    for ri, row in enumerate(rows):
        g.rows[ri].height = row_h
        for ci, val in enumerate(row):
            c = g.cell(ri, ci)
            c.text = str(val)
            c.fill.solid()
            c.fill.fore_color.rgb = head_fill if ri == 0 else body_fill
            c.margin_left = Inches(0.34)
            c.vertical_anchor = MSO_ANCHOR.MIDDLE
            p = c.text_frame.paragraphs[0]
            r = p.runs[0] if p.runs else p.add_run()
            r.font.size, r.font.name = Pt(size), BODY
            r.font.bold = ri == 0
            r.font.color.rgb = head_color if ri == 0 else body_color
            cell_border(c, border)
    return g


HERO_BEFORE = f"{PRESETS}/person2.png"
HERO_AFTER = f"{ASSETS}/male-a.webp"


# ══════════════════════════════ 1 · Team ══════════════════════════════════
s = slide(notes="10 seconds. Do not explain the project here.\n\n"
                "\"We're [team name]. I'm [name]. Rather than describe what we "
                "built, we'd like to just show you.\"")
shape(s, MSO_SHAPE.ROUNDED_RECTANGLE, Inches(-2.2), Inches(3.2), Inches(4.6),
      Inches(4.2), fill=PLUM, radius=0.42)
shape(s, MSO_SHAPE.ROUNDED_RECTANGLE, W - Inches(2.4), Inches(3.2), Inches(4.6),
      Inches(4.2), fill=BRASS, radius=0.42)
box(s, M, Inches(3.55), W - 2 * M, Inches(0.7), "Hackathon 2026", size=24,
    color=GREY, caps=True, align=PP_ALIGN.CENTER, spc=300)
box(s, M, Inches(4.25), W - 2 * M, Inches(1.9), "TRYFIT AI", size=104,
    color=PLUM, font=DISPLAY, bold=True, align=PP_ALIGN.CENTER, spc=40)
box(s, M, Inches(6.15), W - 2 * M, Inches(0.6), "Try it on before you buy it.",
    size=26, color=INK, align=PP_ALIGN.CENTER)
box(s, M, Inches(7.35), W - 2 * M, Inches(1.4),
    "[NAME] · [ROLE]        [NAME] · [ROLE]        [NAME] · [ROLE]        [NAME] · [ROLE]",
    size=17, color=GREY, align=PP_ALIGN.CENTER, spc=60)

# ══════════════════════════════ 2 · Video ═════════════════════════════════
s = slide(fill=NEAR_BLACK,
          notes="Say NOTHING. Do not narrate over the video. If the room laughs "
                "at the live try-on, let them.\n\nRuns to 1:40.")
box(s, M, Inches(4.9), W - 2 * M, Inches(0.9),
    "Replace this slide with the 90-second video", size=30,
    color=RGBColor(0x6A, 0x62, 0x72), align=PP_ALIGN.CENTER, spc=60, caps=True)
box(s, M, Inches(6.0), W - 2 * M, Inches(0.6),
    "Full bleed. No title, no caption, no narration.", size=18,
    color=RGBColor(0x44, 0x3E, 0x4C), align=PP_ALIGN.CENTER, italic=True)

# ══════════════════════════════ 3 · Hook ══════════════════════════════════
s = slide(fill=PLUM_DEEP,
          notes="\"Ager pora dekhen, tarpor ponno kinen. That's the whole product "
                "in one line.\"\n\n15 seconds.")
mirror(s, HERO_AFTER, Inches(12.4), Inches(1.5), Inches(6.3), Inches(8.3), on_dark=True)
box(s, M, Inches(3.6), Inches(10), Inches(1.0), "TRYFIT AI", size=96,
    color=WHITE, font=DISPLAY, bold=True, spc=40)
shape(s, MSO_SHAPE.RECTANGLE, M, Inches(5.9), Inches(3.0), Inches(0.16), fill=BRASS)
box(s, M, Inches(6.45), Inches(10), Inches(0.7), "Try it on before you buy it.",
    size=30, color=RGBColor(0xD8, 0xCE, 0xE2))
box(s, M, Inches(7.55), Inches(10), Inches(1.0),
    "“Ager pora dekhen, tarpor ponno kinen.”", size=32, color=BRASS,
    font=DISPLAY, bold=True, spacing=1.2)
tag(s, 3, color=RGBColor(0x8A, 0x7E, 0x96))

# ═══════════════════════ 4 · Problem and answer ═══════════════════════════
s = slide(notes="25 seconds. You are NAMING what the room just watched, not "
                "teaching it.\n\n\"Every online store shows you the product. None "
                "of them show you yourself. So the customer guesses — and a guess "
                "is what turns into a return, or a cart that never gets finished. "
                "Customer ke ar imagination-er upor depend korte hobe na.\"\n\n"
                "CAREFUL: no return-rate percentage. If asked in Q&A, say you did "
                "not want to quote a number you could not source.")
heading(s, M, Inches(1.15), "The question online", "shopping never answers",
        size=44, w=Inches(9.6))
box(s, M, Inches(4.0), Inches(9.2), Inches(2.6),
    "Online e product  dekhte  pari\nKintu  nijer upor kemon lagbe  jani na",
    size=25, color=INK, spacing=2.0)
box(s, M, Inches(5.9), Inches(9.2), Inches(0.6),
    "hesitation   →   returns   →   lost sales", size=21, color=GREY, spc=40)
shape(s, MSO_SHAPE.ROUNDED_RECTANGLE, M, Inches(7.0), Inches(9.0), Inches(1.5),
      fill=MIST, radius=0.16)
box(s, M + Inches(0.6), Inches(7.45), Inches(7.9), Inches(0.8),
    "“Customer ke ar imagination-er upor depend korte hobe na.”",
    size=24, color=PLUM, font=DISPLAY, bold=True, spacing=1.2)
mirror(s, HERO_BEFORE, Inches(11.2), Inches(1.5), Inches(3.9), Inches(7.6),
       caption="His photo")
mirror(s, HERO_AFTER, Inches(15.4), Inches(1.5), Inches(3.9), Inches(7.6),
       caption="See it on you", cap_color=PLUM)
tag(s, 4)

# ═════════════════════════ 5 · What it does ═══════════════════════════════
s = slide(notes="15 seconds. The cards are READ, not narrated.\n\n\"Photo try-on, "
                "live try-on, share, two engines underneath, store integration, "
                "and analytics for the merchant. That's the surface. What matters "
                "is what's under it.\"")
heading(s, M, Inches(1.15), "One product,", "six things it does", size=52)
cards = [
    ("Photo try-on", "Upload a photo, get yourself\nwearing the garment."),
    ("Live try-on", "Eyewear tracked on camera,\nat frame rate."),
    ("Capture & share", "One tap saves the result\nor shares it."),
    ("Two AI engines", "The right engine per product,\nchosen automatically."),
    ("Store integration", "Shopify, WooCommerce,\nSDK or raw API."),
    ("Merchant analytics", "Which products get tried on,\nand how often."),
]
cw, ch, gx, gy = Inches(5.5), Inches(2.75), Inches(0.6), Inches(0.5)
for i, (t, b) in enumerate(cards):
    tint_card(s, i, M + (i % 3) * (cw + gx), Inches(4.0) + (i // 3) * (ch + gy),
              cw, ch, t, b)
tag(s, 5)

# ═══════════════════════ 6 · It's not a store ═════════════════════════════
s = slide(fill=PLUM_DEEP,
          notes="35 seconds. SLOW DOWN — this is the slide that makes a "
                "non-technical judge understand the business in one look.\n\n"
                "\"The store you saw in the video is ours, but that's not the "
                "product. That's a reference implementation. The product is the "
                "layer underneath — the part any store can put on top of its own "
                "catalogue. We don't want your customers to come to us. We want to "
                "sit inside where they already shop.\"")
heading(s, M, Inches(1.15), "We are not building", "another store", size=52,
        on_dark=True)
box(s, M, Inches(4.0), Inches(9.0), Inches(2.4),
    "We want to become the\ntry-on layer for ecommerce.",
    size=34, color=WHITE, font=DISPLAY, bold=True, spacing=1.25)
box(s, M, Inches(6.6), Inches(7.4), Inches(1.6),
    "The storefront in the video is a reference implementation, not the product.",
    size=19, color=RGBColor(0xC5, 0xB9, 0xD2), spacing=1.5)

dx, dw = Inches(10.4), Inches(8.4)
shape(s, MSO_SHAPE.ROUNDED_RECTANGLE, dx, Inches(1.9), dw, Inches(1.7),
      fill=RGBColor(0x4C, 0x30, 0x63), radius=0.18)
box(s, dx, Inches(2.45), dw, Inches(0.7),
    "Shopify      ·      WooCommerce      ·      Custom store", size=21,
    color=WHITE, align=PP_ALIGN.CENTER)
box(s, dx, Inches(3.85), dw, Inches(0.6), "↓", size=28, color=BRASS,
    align=PP_ALIGN.CENTER)
shape(s, MSO_SHAPE.ROUNDED_RECTANGLE, dx, Inches(4.65), dw, Inches(2.0),
      fill=BRASS, radius=0.18)
box(s, dx, Inches(5.25), dw, Inches(0.9), "TRYFIT AI", size=40, color=PLUM_DEEP,
    font=DISPLAY, bold=True, align=PP_ALIGN.CENTER, spc=60)
box(s, dx, Inches(6.9), dw, Inches(0.6), "↓", size=28, color=BRASS,
    align=PP_ALIGN.CENTER)
shape(s, MSO_SHAPE.ROUNDED_RECTANGLE, dx, Inches(7.7), dw, Inches(1.7),
      fill=RGBColor(0x4C, 0x30, 0x63), radius=0.18)
box(s, dx, Inches(8.25), dw, Inches(0.7), "The customer sees themselves",
    size=21, color=WHITE, align=PP_ALIGN.CENTER)
tag(s, 6, color=RGBColor(0x8A, 0x7E, 0x96))

# ═════════════════════════ 7 · Revenue ════════════════════════════════════
s = slide(notes="50 seconds. Give this slide the MOST animation budget — centre "
                "first, then the four cards one at a time.\n\n\"One AI "
                "infrastructure, four revenue channels. A shopper buys credits. A "
                "Shopify merchant pays a subscription. A custom store takes the SDK "
                "and an API key. And a large business that wants it inside their own "
                "system takes the raw API. Same engine underneath all four.\"")
heading(s, M, Inches(0.95), "One infrastructure,", "four revenue channels", size=50)

cx, cy = Inches(8.4), Inches(4.9)
hub_x, hub_y = cx + Inches(1.6), cy + Inches(1.6)

chans = [
    ("Consumer", "Free credits, then paid\ncredits or subscription", Inches(0.9), Inches(3.5)),
    ("Merchant", "Shopify / WooCommerce\nintegration, SaaS subscription", Inches(0.9), Inches(6.9)),
    ("Custom store", "SDK and API key,\npriced on usage", Inches(12.9), Inches(3.5)),
    ("Enterprise", "Raw API, usage-based\nor enterprise contract", Inches(12.9), Inches(6.9)),
]
for i, (t, b, x, y) in enumerate(chans):
    if x < cx:
        dotted(s, x + Inches(6.2), y + Inches(1.27), hub_x, hub_y)
    else:
        dotted(s, hub_x, hub_y, x, y + Inches(1.27))
for i, (t, b, x, y) in enumerate(chans):
    tint_card(s, i, x, y, Inches(6.2), Inches(2.55), t, b, size_t=24, size_b=16)
shape(s, MSO_SHAPE.OVAL, cx, cy, Inches(3.2), Inches(3.2), fill=PLUM)
box(s, cx, cy + Inches(1.15), Inches(3.2), Inches(0.9), "TRYFIT\nAI", size=26,
    color=WHITE, font=DISPLAY, bold=True, align=PP_ALIGN.CENTER, spacing=1.1)
box(s, M, H - Inches(1.5), W - 2 * M, Inches(0.6),
    "B2C credits   ·   SaaS subscriptions   ·   usage-based API   —   one engine underneath",
    size=17, color=GREY, align=PP_ALIGN.CENTER, spc=40)
tag(s, 7)

# ══════════════════════ 8 · Two engines, one router ═══════════════════════
s = slide(notes="45 seconds.\n\n\"There are two engines behind those buttons, and "
                "the product picks between them per category. Clothing goes to a "
                "diffusion model on our server — about 25 seconds, and it costs us "
                "money every time. Eyewear never touches our server at all. It runs "
                "in the browser at frame rate, it costs us nothing, and the "
                "customer's camera frames never leave their phone. That's a margin "
                "argument and a privacy argument in the same design decision.\"")
heading(s, M, Inches(1.15), "Not every try-on", "needs a GPU", size=52)
rows = [
    ["", "Garment", "Eyewear"],
    ["Engine", "FASHN diffusion", "Face landmarking"],
    ["Runs on", "Our server", "The customer's browser"],
    ["Time", "~25 seconds", "Instant"],
    ["Cost per try-on", "Real money", "$0"],
    ["Photo leaves the device", "Yes", "Never"],
]
g = table(s, M, Inches(3.7), W - 2 * M, Inches(4.7), rows,
          col_w=[Inches(5.4), Inches(6.15), Inches(6.15)], size=19)
for ri in (4, 5):
    r = g.cell(ri, 2).text_frame.paragraphs[0].runs[0]
    r.font.color.rgb = PLUM
    r.font.bold = True
box(s, M, H - Inches(1.45), W - 2 * M, Inches(0.6),
    "Half the catalogue costs us nothing to try on, and never sees our servers.",
    size=19, color=BRASS, font=DISPLAY, bold=True)
tag(s, 8)

# ══════════════════════ 9 · Market opportunity ════════════════════════════
# Deliberately framed as DEMAND — who the buyers are and why the category is
# growing. Slide 7 already covered how we charge them; the four names recur
# here as market segments, not as a second pricing slide.
s = slide(notes="40 seconds. NO market-size numbers — you have no source you can "
                "name out loud, and a judge will ask.\n\n\"Left to right, this is "
                "the category we're actually in. Virtual try-on is the feature. "
                "Fashion tech is the industry. Ecommerce enablement is the market "
                "it scales into — and that's the one worth building for, because "
                "the same engine serves four different buyers. Consumers who want "
                "confidence before paying. Merchants who want conversion. Platforms "
                "that want try-on without building the AI. And retailers who need it "
                "inside their own systems. We're not building another fashion store. "
                "We're building infrastructure for visual commerce.\"\n\n"
                "If asked for a number: say you deliberately did not quote one you "
                "could not source, and that the segment structure is the argument.")
heading(s, M, Inches(1.05), "The market this", "actually sits in", size=50)

lx, lw9 = M, Inches(7.4)
box(s, lx, Inches(3.5), lw9, Inches(0.5), "The category ladder", size=15,
    color=BRASS, bold=True, caps=True, spc=200)
ladder = [
    ("Virtual try-on", "the feature we ship", Inches(4.9)),
    ("Fashion tech", "the industry it belongs to", Inches(6.3)),
    ("Ecommerce enablement", "the market it scales into", Inches(8.1)),
]
for i, (t, sub, lwid) in enumerate(ladder):
    y = Inches(4.05) + i * Inches(1.5)
    shape(s, MSO_SHAPE.ROUNDED_RECTANGLE, lx, y, lwid, Inches(1.25),
          fill=TINTS[i], radius=0.16)
    box(s, lx + Inches(0.55), y + Inches(0.22), lwid - Inches(0.8), Inches(0.5), t,
        size=23, color=INK, font=DISPLAY, bold=True, spacing=1.0)
    box(s, lx + Inches(0.55), y + Inches(0.75), lwid - Inches(0.8), Inches(0.4), sub,
        size=15, color=RGBColor(0x4A, 0x42, 0x52))
    if i < 2:
        # A dotted riser, matching the connectors on the revenue and roadmap
        # slides. A "↓" glyph is not an option — Poppins has no down arrow and
        # the fallback renders as a hairline.
        dotted(s, lx + Inches(0.85), y + Inches(1.3),
               lx + Inches(0.85), y + Inches(1.5), color=BRASS)

rx9 = M + Inches(9.0)
box(s, rx9, Inches(3.5), Inches(9.0), Inches(0.5), "Who buys it", size=15,
    color=BRASS, bold=True, caps=True, spc=200)
segs = [
    ("B2C", "Consumers who want confidence before paying"),
    ("B2B SaaS", "Merchants who want conversion and fewer returns"),
    ("Developer / API", "Platforms that want try-on without building the AI"),
    ("Enterprise", "Retailers who need it inside their own systems"),
]
for i, (t, b) in enumerate(segs):
    y = Inches(3.95) + i * Inches(1.25)
    shape(s, MSO_SHAPE.RECTANGLE, rx9, y + Inches(0.18), Inches(0.34), Inches(0.06),
          fill=TINT_MARKS[i % 4])
    box(s, rx9 + Inches(0.8), y, Inches(8.4), Inches(0.5), t, size=22, color=INK,
        font=DISPLAY, bold=True, spacing=1.0)
    box(s, rx9 + Inches(0.8), y + Inches(0.55), Inches(8.4), Inches(0.5), b,
        size=17, color=GREY)

shape(s, MSO_SHAPE.ROUNDED_RECTANGLE, M, H - Inches(2.3), W - 2 * M, Inches(1.05),
      fill=PLUM, radius=0.2)
box(s, M, H - Inches(1.98), W - 2 * M, Inches(0.6),
    "We're not building another fashion store. We're building infrastructure for visual commerce.",
    size=23, color=WHITE, font=DISPLAY, bold=True, align=PP_ALIGN.CENTER)
tag(s, 9)

# ═══════════════════════ 10 · The market is validated ═════════════════════
# The objective of this slide is NOT "competitors exist". It is: this is a
# commercially validated space, customers are already paying, and there is a
# place for our positioning that is not "another try-on app".
#
# EVERY number here is sourced and was checked in August 2026. Nothing on this
# slide is estimated, and nothing claims we are cheaper or better than anyone —
# we have no evidence for either, and both are the first thing a knowledgeable
# judge attacks. The sources line at the bottom of the slide is part of the
# argument, not a footnote: it is what separates this from a slide of guesses.
s = slide(notes="45 seconds.\n\n\"We are not creating this market — it already "
                "exists and it is already being paid for. Perfect Corp, whose "
                "YouCam apps you may know, filed 69.2 million dollars of revenue "
                "for 2025. On Shopify, merchants pay 379 to 569 dollars a month "
                "for YouCam's try-on app, and 59 to 199 for Fittingbox's. And "
                "developers already buy try-on as infrastructure — FASHN charges "
                "seven and a half cents a call. So the demand is proven. What we "
                "are building is not a competing engine. It is the layer that "
                "makes several try-on capabilities reachable through one "
                "platform and several integration paths.\"\n\n"
                "SOURCES, if challenged — Perfect Corp Form 20-F FY2025 (total "
                "revenue $69.2M, B2C $47.0M, 859 brands served); Shopify App "
                "Store listings for YouCam Virtual Try-On ($379 Essential / $569 "
                "Premium, 100 / 300 SKUs) and Fittingbox Virtual Try-On ($59 "
                "Bronze / $99 Silver / $199 Gold, 10 / 50 / 200 active "
                "products); help.fashn.ai API pricing ($0.075 per credit "
                "on-demand, commitment tiers $19 / $249 / $1,249 per month). All "
                "checked August 2026.\n\n"
                "GUARDRAILS — the Perfect Corp figure is COMPANY TOTAL revenue, "
                "not virtual-try-on revenue; say it that way every time. Do NOT "
                "say we are cheaper than any of them, and do NOT say we are "
                "better than any of them — no evidence exists for either and "
                "both invite a question you cannot answer. If asked what our "
                "advantage is, that is slides 5 to 8, not this one.\n\n"
                "USEFUL IF ASKED — FASHN's Try-On Max now covers shoes, hats, "
                "jewellery and bags alongside clothing (docs.fashn.ai). Present "
                "that as evidence the market is moving towards MANY specialised "
                "engines, which is the thesis behind our router — not as a "
                "claim that we already do it.")
heading(s, M, Inches(0.8), "The market is", "already validated", size=44)
box(s, W - M - Inches(6.6), Inches(1.35), Inches(6.6), Inches(1.2),
    "We do not have to create\nthe demand.", size=25, color=GREY, font=DISPLAY,
    align=PP_ALIGN.RIGHT, spacing=1.25)

box(s, M, Inches(2.35), Inches(16), Inches(0.4), "Already being paid for, today",
    size=14, color=BRASS, bold=True, caps=True, spc=200)

# Three parts of one ecosystem, not a competitor table. Each cell carries a
# published figure or nothing at all.
GAP = Inches(0.5)
CW = (W - 2 * M - 2 * GAP) / 3
market = [
    ("Consumer apps",
     "Perfect Corp / YouCam\n$69.2M revenue, FY2025 — company total,\n"
     "not virtual try-on alone. 859 brands served."),
    ("Merchant solutions",
     "YouCam Virtual Try-On, Shopify\n$379 / $569 per month · 100 / 300 SKUs\n"
     "Fittingbox Virtual Try-On, Shopify\n$59 / $99 / $199 per month · 10 / 50 / 200 products"),
    ("AI infrastructure",
     "FASHN API\n$0.075 per credit, on demand\n"
     "Commitment tiers $19 / $249 / $1,249 per month"),
]
for i, (t, b) in enumerate(market):
    x = M + i * (CW + GAP)
    tint_card(s, i, x, Inches(2.75), CW, Inches(2.45), t, b, size_t=23, size_b=14)
    dotted(s, x + CW / 2, Inches(5.2), x + CW / 2, Inches(5.5), color=BRASS)

shape(s, MSO_SHAPE.ROUNDED_RECTANGLE, M, Inches(5.5), W - 2 * M, Inches(0.85),
      fill=PLUM, radius=0.24)
box(s, M, Inches(5.75), W - 2 * M, Inches(0.5),
    "Every one of them is already charging real customers", size=19, color=WHITE,
    caps=True, align=PP_ALIGN.CENTER, spc=180)
dotted(s, W / 2, Inches(6.35), W / 2, Inches(6.65), color=BRASS)

# Deliberately a STACK, not slide 7's hub — three ways in, one engine layer
# underneath. That shape is the orchestration claim; repeating the hub here
# would read as a third pass at the revenue slide.
for i, (t, b) in enumerate([
    ("Consumer", "Try-on workspace and credits"),
    ("Merchant", "Shopify and WooCommerce integration"),
    ("Custom commerce", "SDK and API"),
]):
    x = M + i * (CW + GAP)
    shape(s, MSO_SHAPE.ROUNDED_RECTANGLE, x, Inches(6.65), CW, Inches(1.4),
          fill=WHITE, line=HAIR, radius=0.16)
    box(s, x + Inches(0.5), Inches(6.95), CW - Inches(1.0), Inches(0.45), t,
        size=21, color=INK, font=DISPLAY, bold=True)
    box(s, x + Inches(0.5), Inches(7.45), CW - Inches(1.0), Inches(0.4), b,
        size=15, color=GREY)

shape(s, MSO_SHAPE.ROUNDED_RECTANGLE, M, Inches(8.2), W - 2 * M, Inches(1.05),
      fill=BRASS, radius=0.2)
box(s, M, Inches(8.45), W - 2 * M, Inches(0.6),
    "One engine layer underneath  ·  photo AI  ·  live tracking  ·  further specialised engines",
    size=19, color=PLUM_DEEP, bold=True, align=PP_ALIGN.CENTER, spc=60)

box(s, M, Inches(9.45), W - 2 * M, Inches(0.8),
    "We are not trying to replace every engine — we are making several try-on\n"
    "capabilities reachable through one platform and several integration paths.",
    size=21, color=PLUM, font=DISPLAY, bold=True, align=PP_ALIGN.CENTER,
    spacing=1.35)
box(s, M, Inches(10.5), Inches(15), Inches(0.4),
    "Sources · Shopify App Store listings (YouCam Virtual Try-On, Fittingbox Virtual Try-On) "
    "· help.fashn.ai API pricing · Perfect Corp. Form 20-F FY2025 · checked August 2026",
    size=11, color=GREY)
tag(s, 10)

# ══════════════════════ 11 · What we proved ═══════════════════════════════
# Short and affirmative on purpose. The honest what-is-staged split moved into
# the speaker notes: a hackathon room reads a wall of caveats as a weaker
# product, and the caveats still get said out loud.
s = slide(notes="25 seconds. Keep it BRISK — six items, then move on.\n\n"
                "\"In a hackathon window we proved the whole loop: photo try-on, "
                "live eyewear try-on, the router that picks between them, consumer "
                "credits and history, merchant controls and analytics, and the "
                "integration concept. Production hardening comes next.\"\n\n"
                "SAY OUT LOUD, do not put on the slide — if a judge asks what is "
                "staged: payments are not wired, the API key is issued but never "
                "verified, the Shopify and WooCommerce screens are configuration "
                "previews rather than a real OAuth app, and sign-in is an identity "
                "header rather than authentication. Answer it plainly if asked; do "
                "not volunteer it unprompted.")
heading(s, M, Inches(1.15), "Hackathon MVP:", "what we proved", size=52)
shape(s, MSO_SHAPE.ROUNDED_RECTANGLE, M, Inches(3.85), W - 2 * M, Inches(3.9),
      fill=PLUM, radius=0.09)
proved = [
    "AI photo try-on", "Multi-engine routing", "Merchant controls & analytics",
    "Real-time eyewear try-on", "Consumer credits & history", "Integration concept",
]
colw11 = (W - 2 * M - Inches(1.4)) / 3
for i, t in enumerate(proved):
    x = M + Inches(0.7) + (i % 3) * colw11
    y = Inches(4.7) + (i // 3) * Inches(1.5)
    shape(s, MSO_SHAPE.RECTANGLE, x, y + Inches(0.26), Inches(0.34), Inches(0.06),
          fill=BRASS)
    box(s, x + Inches(0.75), y, colw11 - Inches(0.75), Inches(1.1), t, size=23,
        color=WHITE, spacing=1.25)
box(s, M, Inches(8.75), W - 2 * M, Inches(0.7),
    "Production hardening comes next: authentication, billing, integrations "
    "and scalable inference.",
    size=20, color=GREY, align=PP_ALIGN.CENTER)
tag(s, 11)

# ═════════════════ 12 · MVP → production: challenge, next move ════════════
s = slide(notes="40 seconds. Read the LEFT column, then the right — the pairing is "
                "the point.\n\n\"Six things we know are not solved, and what we do "
                "about each. Quality varies — better models, and engines tuned per "
                "category. Generation takes time — faster inference and queueing. "
                "Live try-on is eyewear only — more lightweight vision engines. And "
                "our MVP runs on FASHN VTON, hosted. For production we'll validate "
                "licensing, inference economics and self-hosted deployment before we "
                "commit to a final engine.\"\n\n"
                "DO NOT say FASHN cannot be used commercially — that is not "
                "supported. VTON 1.5 is Apache-2.0 with public weights, so "
                "self-hosting is technically possible; the open question is "
                "economics and the final licence terms, which is exactly what the "
                "footer says.\n\n"
                "If asked for a cost benchmark: FASHN's hosted API is roughly "
                "$0.075 per output credit on demand, and their higher-quality "
                "Try-On Max costs 4 credits an image. Their infrastructure cost is "
                "our optimisation opportunity — that gap is the SaaS margin.")
heading(s, M, Inches(1.0), "From MVP", "to production", size=52)
rows12 = [
    ["Today's challenge", "Our next move"],
    ["AI quality varies", "Better models, engines tuned per category"],
    ["Generation takes time", "Faster inference, queueing, optimised models"],
    ["Live try-on is eyewear only", "More lightweight in-browser vision engines"],
    ["Hosted model dependency", "Dedicated or self-hosted inference"],
    ["Licensing needs validation", "Validate model licence before we ship"],
    ["Cost scales with usage", "Provider routing and optimised infrastructure"],
]
table(s, M, Inches(3.35), W - 2 * M, Inches(5.0), rows12,
      col_w=[Inches(7.0), Inches(10.7)], size=19, row_h=Inches(0.72))
box(s, M, Inches(9.15), W - 2 * M, Inches(1.1),
    "Our MVP runs on FASHN VTON. For production we'll validate licensing, inference\n"
    "economics and self-hosted deployment before committing to a final engine.",
    size=20, color=PLUM, font=DISPLAY, bold=True, spacing=1.35)
tag(s, 12)

# ═════════════════════════ 13 · Roadmap ═══════════════════════════════════
s = slide(notes="30 seconds.\n\n\"Near term, more categories and better accuracy. "
                "Then the platform work — the real Shopify app, the WooCommerce "
                "plugin, the SDK. After that, more engines: 3D garments, full-body "
                "live try-on, fit and sizing intelligence.\"")
heading(s, M, Inches(1.15), "Where this", "goes next", size=52)
stages = [
    ("TODAY", "Photo try-on\nLive eyewear\nCredits"),
    ("NEXT", "More categories\nBetter accuracy"),
    ("PLATFORM", "Shopify app\nWooCommerce plugin\nSDK + API"),
    ("SCALE", "More engines\n3D garments\nFit intelligence"),
]
sw = Inches(4.05)
for i, (label, body) in enumerate(stages):
    x = M + i * (sw + Inches(0.35))
    y = Inches(4.6)
    shape(s, MSO_SHAPE.OVAL, x + sw / 2 - Inches(0.42), y - Inches(0.85),
          Inches(0.84), Inches(0.84), fill=TINT_MARKS[i % 4])
    box(s, x + sw / 2 - Inches(0.42), y - Inches(0.6), Inches(0.84), Inches(0.4),
        str(i + 1), size=22, color=WHITE, font=DISPLAY, bold=True,
        align=PP_ALIGN.CENTER)
    if i < 3:
        dotted(s, x + sw / 2 + Inches(0.55), y - Inches(0.43),
               x + sw + Inches(0.35) + sw / 2 - Inches(0.55), y - Inches(0.43))
    shape(s, MSO_SHAPE.ROUNDED_RECTANGLE, x, y, sw, Inches(3.4),
          fill=TINTS[i % 4], radius=0.12)
    box(s, x, y + Inches(0.5), sw, Inches(0.5), label, size=20, color=INK,
        font=DISPLAY, bold=True, align=PP_ALIGN.CENTER, spc=150)
    box(s, x + Inches(0.5), y + Inches(1.35), sw - Inches(1.0), Inches(1.9), body,
        size=16, color=RGBColor(0x4A, 0x42, 0x52), align=PP_ALIGN.CENTER,
        spacing=1.6)
tag(s, 13)

# ═══════════════════════════ 14 · Close ═══════════════════════════════════
s = slide(fill=PLUM_DEEP,
          notes="25 seconds. Ends around 8:05, leaving roughly two minutes of Q&A "
                "inside a ten-minute slot.\n\n\"Ecommerce shows you the product. "
                "TryFit shows you yourself in the product. Try it on before you buy "
                "it. Thank you — happy to take questions.\"")
mirror(s, HERO_AFTER, Inches(12.4), Inches(1.3), Inches(6.5), Inches(8.65), on_dark=True)
box(s, M, Inches(3.3), Inches(10.2), Inches(0.8), "Ecommerce shows you the product.",
    size=30, color=RGBColor(0xB6, 0xA8, 0xC4))
box(s, M, Inches(4.35), Inches(10.2), Inches(2.2),
    "TryFit shows you\nyourself in it.", size=54, color=WHITE, font=DISPLAY,
    bold=True, spacing=1.2)
shape(s, MSO_SHAPE.RECTANGLE, M, Inches(7.0), Inches(3.0), Inches(0.16), fill=BRASS)
box(s, M, Inches(7.5), Inches(10.2), Inches(0.7), "Try it on before you buy it.",
    size=28, color=BRASS, font=DISPLAY, bold=True)
box(s, M, Inches(8.9), Inches(10.2), Inches(0.6), "TryFit AI   ·   Thank you   ·   Questions",
    size=17, color=RGBColor(0x9A, 0x8E, 0xA6), caps=True, spc=200)

# ═════════════════════════ Appendix ═══════════════════════════════════════
def appendix(ref, head, lines, notes):
    s = slide(notes=notes)
    box(s, M, Inches(1.15), Inches(12), Inches(0.5),
        f"Appendix {ref} — not presented", size=15, color=BRASS, bold=True,
        caps=True, spc=200)
    box(s, M, Inches(1.85), Inches(16), Inches(1.1), head, size=46, color=INK,
        font=DISPLAY, bold=True, caps=True, spc=20)
    shape(s, MSO_SHAPE.RECTANGLE, M, Inches(3.3), Inches(2.4), Inches(0.12), fill=PLUM)
    box(s, M, Inches(3.95), W - 2 * M, Inches(6.0), lines, size=19, color=INK,
        spacing=1.55)
    return s


appendix(
    "A1", "The problem, in full",
    "A shopper finds a jacket they like. The photo shows a model who is not them, in a size\n"
    "that may not be theirs, in lighting they will never stand in. So they do one of two\n"
    "things: they leave, or they buy two sizes and send one back.\n"
    "\n"
    "Both cost the store money. The first costs a sale that never appears in any report. The\n"
    "second costs shipping twice, handling, and a customer who is less likely to order again.\n"
    "\n"
    "The gap is not information — size charts, measurements and reviews already exist. The gap\n"
    "is seeing yourself in it, and that is the one thing a product page has never been able to show.",
    "Appendix slide. Never presented. Exists so a judge who opens the file later "
    "gets the full problem statement without you in the room.")

appendix(
    "A2", "How the engine router works",
    "Every product declares a category. Every try-on requests a mode. Together they select\n"
    "an engine:        mode  ×  category  →  engine\n"
    "\n"
    "        clothing  ×  photo    →    FASHN diffusion, on the server\n"
    "        clothing  ×  live     →    not supported\n"
    "        eyewear   ×  photo    →    face landmarking, in the browser\n"
    "        eyewear   ×  live     →    face landmarking, in the browser\n"
    "\n"
    "The engine is derived from that table, never stored on the product. Adding a category —\n"
    "footwear, jewellery, cosmetics — means adding a row, not rewriting the product page. A mode\n"
    "with no engine renders as a disabled control that explains why, which is how the merchant\n"
    "dashboard can honestly say diffusion cannot run at 30 frames per second.",
    "Appendix slide. Never presented. The technical detail a judge may go looking "
    "for after the fact.")

appendix(
    "A3", "Stack and architecture",
    "Frontend      Next.js 16 (App Router), React 19, Tailwind v4, TanStack Query, Zustand\n"
    "Backend       Express 5, TypeScript, Prisma 7, PostgreSQL 16, Zod\n"
    "AI            FASHN VTON 1.5 / 1.6 behind a swappable provider interface;\n"
    "              MediaPipe face landmarking in the browser\n"
    "\n"
    "     browser  ──/api/*──>  Next.js rewrite  ──>  Express  ──>  PostgreSQL\n"
    "                                                    │\n"
    "                                                    └──>  TryOnProvider  ──>  FASHN VTON\n"
    "\n"
    "Generation is asynchronous: the request returns 202 immediately and the client polls for the\n"
    "result. The provider is selected by configuration, so the hosted development model and a paid\n"
    "production endpoint are the same code path.",
    "Appendix slide. Never presented.")

out = f"{ROOT}/docs/deck.pptx"
prs.save(out)
print(f"wrote {out} — {len(prs.slides._sldIdLst)} slides")
