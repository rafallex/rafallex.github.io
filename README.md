# Rafael Proença portfolio

Source for https://rafallex.github.io/. Plain HTML, CSS and JavaScript served by GitHub Pages from `main`. There is no build step and no third-party scripts.

## Preview

Serve the repository root and open http://127.0.0.1:8000/:

```
python -m http.server
```

Opening `index.html` directly also works, but the 404 page and its root-relative links need a server.

## Check

```
python scripts/check-site.py
```

Runs offline with Python 3.9 or later and only the standard library. It fails on:

- missing HTML5 doctype, page language, UTF-8 charset or viewport, or a page without exactly one nonempty document title, one main and one h1
- missing IDs referenced by labels, aria-labelledby, aria-describedby or aria-controls
- images without alt text (empty is fine for decorative images) or positive integer width and height
- broken local links, images and anchors (with exact file-name case, as GitHub Pages is case-sensitive)
- missing head tags: description, Open Graph and Twitter tags, canonical, icon, apple-touch-icon and manifest links, and exactly one JSON-LD block that parses
- canonical and `og:url` that don't match the page URL
- share images that are missing or whose declared size doesn't match the PNG
- sitemap entries that are missing, duplicated or point to no indexable page
- local scripts and stylesheets without a `?v=` version
- any local file (script, stylesheet, image, share card) referenced with different `?v=` values, where no version counts as a value
- a versioned asset whose contents changed while its `?v=` stayed the same (see below)
- search entries in `assets/site-search.js` that point to a missing page or anchor
- archive cards (`.project-card`) without a `data-id`, or two cards with the same one (the ids are used in `?shortlist=a,b,c` links)
- broken local links in the `url:` fields of `assets/debugging-cases.js`, which the HTML parser never sees
- deep-link values that the page scripts would ignore, in page links, `assets/debugging-cases.js` and search entries: `topic` must be a `data-category` and every `shortlist` id a `data-id` of a homepage `.project-card`, `route` an id in `assets/frame-simulator-model.js`, and `first` and `second` ids in `assets/microscopy-runs.js` (other keys are not checked)
- `twitter:title`, `twitter:description`, `twitter:image` and `twitter:image:alt` that differ from their `og:` twin, and JSON-LD `url` or `image` that differ from the canonical URL or `og:image`
- anything the browser loads from another host: `<script src>`, `<link rel>` stylesheet, preload, modulepreload or icon, and CSS `@import` or `url()` in stylesheets and inline styles (ordinary `<a href>` links to other sites are fine)
- `url()` in stylesheets and inline styles that points to a missing local file (exact case)
- Previous and Next case-study links that don't pair up: if A's Next is B, B's Previous must be A
- a masthead `<header>` or `<footer class="site-footer">` that differs from the one in `cv.html`, after collapsing whitespace and removing `aria-current` (`index.html` is exempt; `404.html` must use the same links written root-relative, `/cv.html` and `/` for the homepage)
- an element with `data-source="page.html"` whose text, with whitespace collapsed, does not appear in the visible text of that page. `results.html` uses this for every number in its table, so when a result changes on a case page, change `results.html` too (the check names the cell)

It warns, without failing, when a JSON-LD `dateModified` differs from the sitemap `lastmod`, when a sitemap page has no search entry, and when a review-by date has passed.

`scripts/asset-versions.json` records versioned scripts, stylesheets, images, fonts, PDFs and the web manifest with their `?v=` and SHA-256 hashes. Text files use LF line endings for hashing. Binary files are hashed byte for byte. If a file's hash changes but the pages still load the recorded version, the check fails and says to bump `?v=`. Once the pages carry the new version, run

```
python scripts/check-site.py --update-versions
```

to record it. It refuses to record a new hash under an unchanged version.

```
python scripts/render-og.py --check
```

Needs Pillow. Renders every share card in memory and compares it with the PNG in `assets/og/`; it exits 1 and names any card that is stale because a title, h1 or deck changed. It writes nothing.

Run `python scripts/test-check-site.py` to test the markup checks and binary version handling against temporary fixtures.

### Thresholding lab

Run `node scripts/check-threshold.mjs` to check the three cutoffs for each of the 101 lighting levels with correction on and off. It also checks that the iterative trace ends at the iterative cutoff and that Otsu’s score curve stays between 0 and 1 and peaks at Otsu’s cutoff. This optional test uses only Node’s standard library. The site itself needs no build step.

The lab generates its own rice image and reference mask. Its scores describe that synthetic scene. If you change the default scene, refresh `assets/demo-previews/threshold.webp` from the two 320 × 320 canvases side by side, input first, and bump its version wherever it appears.

## When you change a page

- Bump the `?v=` on every page that loads a CSS or JS file you changed, then run `python scripts/check-site.py --update-versions`.
- Update the page's `lastmod` in `sitemap.xml` and `dateModified` in its JSON-LD.
- If the title or deck changes (`python scripts/render-og.py --check` tells you), run `python scripts/render-og.py` and bump the `?v=` on that page's `og:image`, `twitter:image` and JSON-LD `image` so LinkedIn and other sites fetch the new card.
- If a reported number, test set or caveat changed, update its row in `results.html`.
- Run the check.

## Dated text

Text that goes out of date has a marker next to it:

```
<!-- review-by 2027-01-01: change to © 2026–2027 -->
```

The check lists every marker whose date has passed. Known dates:

- 1 Jan 2027: footer year on every page. From the repository root, this replaces each marker and `© 2026` with `© 2026–2027` on every page, keeping line endings (check the diff, then run the check):

  ```
  python -c "import pathlib, re; [p.write_bytes(re.sub(r'<!-- review-by 2027-01-01: [^>]*-->\s*<p>\u00a9 2026 ', lambda m: '<p>\u00a9 2026\u20132027 ', p.read_bytes().decode('utf-8')).encode('utf-8')) for p in pathlib.Path('.').glob('*.html')]"
  ```
- 18 Jan 2027: thesis starts (CV profile)
- 6 Jun 2027: thesis ends (thesis page status)
- Jun 2027: degree ends (homepage Person JSON-LD)

## Figures

- `scripts/render-project-figures.py` rebuilds the project charts with matplotlib and Pillow.
- `scripts/render-og.py` redraws the share cards in `assets/og/` from each page's title and deck with Pillow and the site font. Re-running it gives identical files.
- `scripts/train-digit-demo.py` retrains the digit demo weights with CPU PyTorch and torchvision.
