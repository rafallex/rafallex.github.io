"""Render the 1200x630 share cards in assets/og/ from each page's own text.

Every page whose og:image points to assets/og/<name>.png gets a card with its
<title> (the part before " · "), a short subtitle and the site name. The
subtitle is the page's h1 when it differs from the title, otherwise the first
sentence of the case deck, or of the meta description when that sentence uses
present-tense status wording. Long subtitles are cut at a word boundary.
Uses Pillow and the site's own font; re-running gives identical files.
With --check, nothing is written: it exits 1 and names any card whose PNG
no longer matches what its page would render.
"""

import re
import sys
from html import unescape
from html.parser import HTMLParser
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "assets" / "og"
SANS = ROOT / "assets" / "fonts" / "instrument-sans-latin.woff2"

WIDTH, HEIGHT = 1200, 630
MARGIN = 80
PAPER = 255
INK = 24
MUTED = 74
RULE_Y = 364

# Cards whose text is fixed rather than read from the page.
FIXED = {
    "cv": ("CV", "M.Sc. student, Image Analysis and Machine Learning, Uppsala University"),
}

# Present-tense status wording that would date the card.
NOW_WORDING = re.compile(r"\b(I[’']m|we[’']re|currently|now|at the moment)\b", re.IGNORECASE)


class PageText(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.title = ""
        self.h1 = ""
        self.deck = ""
        self.after_h1 = ""
        self.description = ""
        self.og_image = ""
        self._field = None
        self._seen_h1 = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "meta":
            if attrs.get("property") == "og:image":
                self.og_image = attrs.get("content") or ""
            if attrs.get("name") == "description":
                self.description = attrs.get("content") or ""
        elif tag == "title" and not self.title:
            self._field = "title"
        elif tag == "h1" and not self.h1:
            self._field = "h1"
        elif tag == "p" and "case-deck" in (attrs.get("class") or "").split() and not self.deck:
            self._field = "deck"
        elif tag == "p" and self._seen_h1 and not self.after_h1:
            self._field = "after_h1"

    def handle_endtag(self, tag):
        if self._field and tag in ("title", "h1", "p"):
            if self._field == "h1":
                self._seen_h1 = True
            self._field = None

    def handle_data(self, data):
        if self._field:
            setattr(self, self._field, getattr(self, self._field) + data)


def clean(text):
    return re.sub(r"\s+", " ", unescape(text)).strip()


def first_sentence(text):
    return re.split(r"(?<=[.!?])\s+(?=[A-Z])", clean(text), maxsplit=1)[0]


def card_text(page):
    title = clean(page.title).split(" · ")[0]
    h1 = clean(page.h1)
    if h1 and h1 != title:
        return title, h1
    for source in (page.deck or page.after_h1, page.description):
        sentence = first_sentence(source)
        if sentence and not NOW_WORDING.search(sentence):
            return title, sentence
    return title, ""


def font(size, weight):
    face = ImageFont.truetype(str(SANS), size)
    face.set_variation_by_axes([weight])
    return face


def wrap(draw, text, face, width, max_lines):
    lines, words = [], text.split()
    while words:
        line = words.pop(0)
        while words and draw.textlength(f"{line} {words[0]}", font=face) <= width:
            line = f"{line} {words.pop(0)}"
        lines.append(line)
    if len(lines) <= max_lines:
        return lines
    kept = lines[:max_lines]
    last = kept[-1].split()
    while last and draw.textlength(" ".join(last) + "…", font=face) > width:
        last.pop()
    kept[-1] = " ".join(last).rstrip(",;:") + "…"
    return kept


def render(title, subtitle):
    image = Image.new("L", (WIDTH, HEIGHT), PAPER)
    draw = ImageDraw.Draw(image)
    text_width = WIDTH - 2 * MARGIN
    small = font(28, 550)

    draw.text((MARGIN, 64), "Rafael Proença", font=small, fill=MUTED)

    # Largest size that fits on one line, else the largest that fits on two.
    for size, max_lines in [(s, 1) for s in (112, 104, 96, 88)] + [(s, 2) for s in (96, 88, 80, 72, 64)]:
        face = font(size, 700)
        lines = wrap(draw, title, face, text_width, 99)
        if len(lines) <= max_lines:
            break
    line_height = round(size * 1.08)
    bottom = RULE_Y - 36
    top = bottom - line_height * (len(lines) - 1)
    for index, line in enumerate(lines):
        draw.text((MARGIN, top + index * line_height), line, font=face, fill=INK, anchor="ls")

    draw.rectangle((MARGIN, RULE_Y, WIDTH - MARGIN, RULE_Y + 1), fill=INK)

    if subtitle:
        face = font(36, 500)
        for index, line in enumerate(wrap(draw, subtitle, face, text_width, 2)):
            draw.text((MARGIN, 430 + index * 48), line, font=face, fill=MUTED, anchor="ls")

    draw.text((MARGIN, HEIGHT - 56), "rafallex.github.io", font=small, fill=MUTED, anchor="ls")
    return image


def card_specs():
    """Yield (name, title, subtitle) for every page with a card in assets/og/."""
    for path in sorted(ROOT.glob("*.html")):
        page = PageText()
        page.feed(path.read_text(encoding="utf-8"))
        match = re.search(r"/assets/og/([\w-]+)\.png(?:\?|$)", page.og_image)
        if not match:
            continue
        name = match.group(1)
        title, subtitle = FIXED.get(name) or card_text(page)
        yield name, title, subtitle


def is_current(name, image):
    try:
        with Image.open(OUTPUT / f"{name}.png") as saved:
            saved = saved.convert(image.mode)
    except OSError:
        return False
    return saved.size == image.size and ImageChops.difference(saved, image).getbbox() is None


def check():
    specs = list(card_specs())
    stale = [name for name, title, subtitle in specs if not is_current(name, render(title, subtitle))]
    for name in stale:
        print(f"{name}.png is stale; run python scripts/render-og.py", file=sys.stderr)
    if stale:
        return 1
    print(f"All {len(specs)} share cards are current.")
    return 0


def main():
    if sys.argv[1:] == ["--check"]:
        return check()
    if sys.argv[1:]:
        sys.exit("usage: render-og.py [--check]")
    for name, title, subtitle in card_specs():
        render(title, subtitle).save(OUTPUT / f"{name}.png", optimize=True)
        print(f"{name}.png: {title} | {subtitle}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
