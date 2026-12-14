#!/usr/bin/env python3
"""Check the portfolio's HTML links and publishing metadata without network access."""

import hashlib
import json
import os
import re
import struct
import sys
import xml.etree.ElementTree as ET
from datetime import date
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import parse_qsl, quote, unquote, urljoin, urlsplit


SITE = "https://rafallex.github.io"
HOST = urlsplit(SITE).hostname
SITEMAP_NS = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
# Every page except 404.html needs these for search results and link previews.
REQUIRED_META = ("description", "og:title", "og:description", "og:image", "og:url", "og:type",
                 "twitter:card", "twitter:image")
REQUIRED_LINKS = ("canonical", "icon", "apple-touch-icon", "manifest")
HEAD_EXEMPT = {"404.html"}
# Dated text is marked with <!-- review-by YYYY-MM-DD: note --> next to it.
REVIEW_BY = re.compile(r"<!-- review-by (\d{4}-\d{2}-\d{2}): (.*?) -->")
# Headings in these containers on case pages need an id so sections can be linked.
CASE_CONTAINERS = {"case-article", "case-aside"}
MANIFEST_NAME = "scripts/asset-versions.json"
# <link> types the browser loads by itself; with <script src> they must stay on this site.
DEPENDENCY_RELS = {"stylesheet", "preload", "modulepreload", "icon", "apple-touch-icon"}
# Twitter tags that must repeat their Open Graph twin when both are present.
META_PAIRS = (("twitter:title", "og:title"), ("twitter:description", "og:description"),
              ("twitter:image", "og:image"), ("twitter:image:alt", "og:image:alt"))
CSS_URL = re.compile(r"""url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]*))\s*\)""", re.IGNORECASE)
CSS_IMPORT = re.compile(r"""@import\s+(?:url\(\s*)?["']?([^"')\s;]+)""", re.IGNORECASE)
# Query values that deep links pass to the page scripts. Other keys are not checked.
QUERY_KEYS = {
    "topic": "index.html .project-card data-category",
    "shortlist": "index.html .project-card data-id",
    "route": "assets/frame-simulator-model.js route id",
    "first": "assets/microscopy-runs.js run id",
    "second": "assets/microscopy-runs.js run id",
}
TEMPLATE_SOURCE = "cv.html"
TEMPLATE_EXEMPT = {"index.html"}


def srcset_urls(value):
    remaining = value.lstrip(" ,\t\r\n\f")
    while remaining:
        url, *rest = remaining.split(maxsplit=1)
        yield url.rstrip(",")
        tail = rest[0] if rest else ""
        if not url.endswith(","):
            _, _, tail = tail.partition(",")
        remaining = tail.lstrip(" ,\t\r\n\f")


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.doctype = False
        self.lang = ""
        self.utf8 = False
        self.in_head = False
        self.in_title = False
        self.titles = []
        self.landmarks = {"main": 0, "h1": 0}
        self.id_references = []
        self.images = []
        self.fragments = set()
        self.references = []
        self.canonicals = []
        self.indexable = True
        self.open_graph_url = None
        self.previews = []
        self.assets = []
        self.meta = set()
        self.links = set()
        self.json_ld = []
        self.in_json_ld = False
        self.ids = []
        self.project_cards = []
        self.card_categories = set()
        self.labelled_by = set()
        self.case_stack = []
        self.case_headings = []
        self.heading = None
        self.meta_values = {}
        self.case_nav = {}
        self.dependencies = []
        self.styles = []
        self.in_style = False

    def handle_decl(self, decl):
        if decl.lower().split() == ["doctype", "html"]:
            self.doctype = True

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        line, _ = self.getpos()
        if tag == "html":
            self.lang = (attrs.get("lang") or "").strip()
        if tag == "head":
            self.in_head = True
        if tag == "meta" and self.in_head and (attrs.get("charset") or "").lower() == "utf-8":
            self.utf8 = True
        if tag == "title" and self.in_head:
            self.titles.append("")
            self.in_title = True
        if tag in self.landmarks:
            self.landmarks[tag] += 1
        if tag == "img":
            self.images.append((line, attrs))
        for key in ("aria-labelledby", "aria-describedby", "aria-controls"):
            for value in (attrs.get(key) or "").split():
                self.id_references.append((line, key, value))
        if tag == "label" and attrs.get("for"):
            self.id_references.append((line, "for", attrs["for"]))
        if attrs.get("id"):
            self.fragments.add(attrs["id"])
            self.ids.append((line, attrs["id"]))
        self.labelled_by.update((attrs.get("aria-labelledby") or "").split())
        if "project-card" in (attrs.get("class") or "").split():
            self.project_cards.append((line, attrs.get("data-id")))
            if attrs.get("data-category"):
                self.card_categories.add(attrs["data-category"])
        self.track_case_headings(tag, attrs, line)
        if tag == "a" and attrs.get("name"):
            self.fragments.add(attrs["name"])
        for attribute in ("href", "src", "poster"):
            if attrs.get(attribute):
                self.references.append((line, attribute, attrs[attribute]))
        for url in srcset_urls(attrs.get("srcset") or ""):
            self.references.append((line, "srcset", url))
        if tag == "script" and attrs.get("src"):
            self.assets.append((line, attrs["src"]))
        if tag == "link" and "stylesheet" in (attrs.get("rel") or "").lower().split() and attrs.get("href"):
            self.assets.append((line, attrs["href"]))

        rels = (attrs.get("rel") or "").lower().split() if tag == "link" else []
        if attrs.get("href"):
            self.links.update(rels)
        # Files the browser fetches on its own; these must all come from this site.
        if tag == "script" and attrs.get("src"):
            self.dependencies.append((line, "script src", attrs["src"]))
        if attrs.get("href") and DEPENDENCY_RELS & set(rels):
            self.dependencies.append((line, f"link rel={attrs.get('rel')}", attrs["href"]))
        if tag == "style":
            self.in_style = True
            self.styles.append((line, ""))
        if attrs.get("style"):
            self.styles.append((line, attrs["style"]))
        if tag == "a" and attrs.get("href"):
            for direction in ("previous", "next"):
                if f"case-navigation-{direction}" in (attrs.get("class") or "").split():
                    self.case_nav.setdefault(direction, []).append((line, attrs["href"]))
        if "canonical" in rels:
            self.canonicals.append(attrs.get("href"))
        if tag == "script" and (attrs.get("type") or "").strip().lower() == "application/ld+json":
            self.in_json_ld = True
            self.json_ld.append({"line": line, "text": ""})
        if tag == "meta":
            self.read_metadata(attrs, line)

    def track_case_headings(self, tag, attrs, line):
        # Count nested elements with the container's tag name to find where it ends.
        if self.case_stack and tag == self.case_stack[-1][0]:
            self.case_stack[-1][1] += 1
        elif CASE_CONTAINERS & set((attrs.get("class") or "").split()):
            self.case_stack.append([tag, 1])
        if tag == "h2" and self.case_stack:
            self.heading = {"line": line, "id": attrs.get("id"), "anchors": []}
            self.case_headings.append(self.heading)
        elif tag == "a" and self.heading is not None and "heading-anchor" in (attrs.get("class") or "").split():
            self.heading["anchors"].append(attrs.get("href"))

    def handle_endtag(self, tag):
        if tag == "head":
            self.in_head = False
        if tag == "title":
            self.in_title = False
        if tag == "script":
            self.in_json_ld = False
        if tag == "style":
            self.in_style = False
        if tag == "h2":
            self.heading = None
        if self.case_stack and tag == self.case_stack[-1][0]:
            self.case_stack[-1][1] -= 1
            if not self.case_stack[-1][1]:
                self.case_stack.pop()

    def handle_data(self, data):
        if self.in_title:
            self.titles[-1] += data
        if self.in_json_ld:
            self.json_ld[-1]["text"] += data
        if self.in_style:
            line, text = self.styles[-1]
            self.styles[-1] = (line, text + data)

    def read_metadata(self, attrs, line):
        name = (attrs.get("name") or "").lower()
        prop = (attrs.get("property") or "").lower()
        value = (attrs.get("content") or "").strip()
        if value:
            self.meta.update(key for key in (name, prop) if key)
            for key in (name, prop):
                if key:
                    self.meta_values.setdefault(key, (line, value))
        if name == "robots" and "noindex" in re.split(r"[,\s]+", value.lower()):
            self.indexable = False
        if prop == "og:url":
            self.open_graph_url = value
        if prop == "og:image":
            self.previews.append({"url": value, "line": line})
            self.references.append((line, prop, value))
        if prop in ("og:image:width", "og:image:height") and self.previews:
            self.previews[-1][prop.rsplit(":", 1)[-1]] = value
        if name == "twitter:image":
            self.references.append((line, name, value))


def page_url(path):
    if path == "index.html" or path.endswith("/index.html"):
        path = path.removesuffix("index.html")
    return f"{SITE}/{quote(path)}"


def local_target(base_url, reference):
    parts = urlsplit(urljoin(base_url, reference))
    if parts.scheme not in ("http", "https") or parts.hostname != HOST:
        return None
    default_port = 443 if parts.scheme == "https" else 80
    if parts.port not in (None, default_port):
        return None
    path = unquote(parts.path).lstrip("/")
    if not path or path.endswith("/"):
        path += "index.html"
    return path, unquote(parts.fragment)


def debug_fragments(root):
    # model-debugging.js reads the hash as a case ID from this data file. The
    # case steps are rendered dynamically, so these URLs don't need HTML IDs.
    cases = root / "assets/debugging-cases.js"
    if not cases.is_file():
        return set()
    return set(re.findall(
        r"""^\s*id:\s*['"]([a-z0-9-]+)['"],\s*$""",
        cases.read_text(encoding="utf-8-sig"),
        re.MULTILINE,
    ))


def reference_version(reference):
    query = dict(
        part.partition("=")[::2]
        for part in urlsplit(reference).query.split("&") if part
    )
    return query.get("v") or None


def file_hash(path):
    data = path.read_bytes()
    if path.suffix.lower() in {".js", ".css", ".svg", ".webmanifest"}:
        data = data.replace(b"\r\n", b"\n")
    return hashlib.sha256(data).hexdigest()


def check_asset_versions(root, pages, issues, update=False):
    # GitHub Pages caches files for ten minutes, so every local script and
    # stylesheet carries a ?v= that is bumped when the file changes. The same
    # file must use the same version everywhere (images and share cards too),
    # or pages can mix old and new copies. "No version" counts as a version.
    versions = {}
    for source, page in pages.items():
        for line, reference in page.assets:
            try:
                target = local_target(page_url(source), reference)
            except ValueError:
                continue
            if target and target[0].endswith((".js", ".css")) and not reference_version(reference):
                issues.append(f"{source}:{line}: {reference!r} has no ?v= cache-busting version")
        for line, _, reference in page.references:
            try:
                target = local_target(page_url(source), reference)
            except ValueError:
                continue
            if target is None:
                continue
            version = reference_version(reference)
            places = versions.setdefault(target[0], {}).setdefault(version, [])
            places.append(f"{source}:{line}")
    for path, seen in sorted(versions.items()):
        if len(seen) > 1:
            listing = "; ".join(
                f"{'v=' + v if v else 'no version'} at {', '.join(places)}"
                for v, places in sorted(seen.items(), key=lambda item: item[0] or "")
            )
            issues.append(f"{path}: referenced with different versions ({listing})")
    return check_manifest(root, versions, issues, update)


def check_manifest(root, versions, issues, update):
    manifest_path = root / MANIFEST_NAME
    # scripts/asset-versions.json records each versioned asset
    # with its ?v= and a hash of its contents. A file whose hash changed while
    # its ?v= stayed the same would be served stale from caches.
    current = {}
    for path, seen in versions.items():
        if not path.endswith((".js", ".css", ".png", ".jpg", ".jpeg", ".webp", ".svg", ".pdf", ".webmanifest", ".woff2")):
            continue
        if len(seen) != 1 or None in seen:
            continue
        if not (root / path).is_file():
            continue
        (version, places), = seen.items()
        pages = len({place.rsplit(":", 1)[0] for place in places})
        current[path] = (version, file_hash(root / path), pages)
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        manifest = {}
        if not update:
            issues.append(f"{MANIFEST_NAME}: missing; run check-site.py --update-versions")
    except (OSError, ValueError) as error:
        issues.append(f"{MANIFEST_NAME}: {error}")
        return False
    unbumped = []
    for path, (version, digest, pages) in sorted(current.items()):
        entry = manifest.get(path)
        if entry is None:
            if not update and manifest:
                issues.append(f"{path}: not in {MANIFEST_NAME}; run check-site.py --update-versions")
        elif entry.get("v") == version and entry.get("sha256") != digest:
            unbumped.append(
                f"{path} changed but is still v={version}; bump ?v= on {pages} "
                f"page{'s' if pages != 1 else ''} and run check-site.py --update-versions"
            )
        elif entry.get("v") != version and not update:
            issues.append(
                f"{path}: pages use v={version} but {MANIFEST_NAME} has v={entry.get('v')}; "
                "run check-site.py --update-versions"
            )
    issues.extend(unbumped)
    if not update:
        for path in sorted(set(manifest) - set(current)):
            issues.append(f"{MANIFEST_NAME}: {path} is no longer loaded with a single ?v=; "
                          "run check-site.py --update-versions")
        return False
    if unbumped:
        # Recording a new hash under the old version would hide the stale cache.
        print(f"{MANIFEST_NAME} not updated.", file=sys.stderr)
        return False
    data = {path: {"v": version, "sha256": digest} for path, (version, digest, _) in current.items()}
    text = json.dumps(data, indent=2, sort_keys=True) + "\n"
    if manifest_path.exists() and manifest_path.read_text(encoding="utf-8") == text:
        print(f"{MANIFEST_NAME} is already current ({len(data)} files).")
    else:
        manifest_path.write_bytes(text.encode("utf-8"))
        print(f"Updated {MANIFEST_NAME} ({len(data)} files).")
    return True


def search_entries(root, issues):
    script = root / "assets/site-search.js"
    try:
        text = script.read_text(encoding="utf-8-sig")
    except OSError as error:
        issues.append(f"assets/site-search.js: {error}")
        return []
    match = re.search(r"const directory = \[(.*?)\n\s*\];", text, re.DOTALL)
    if not match:
        issues.append("assets/site-search.js: could not find the directory array")
        return []
    start = text[:match.start(1)].count("\n") + 1
    entries = []
    for entry in re.finditer(r'\[\s*"[^"]*",\s*"[^"]*",\s*"([^"]+)"', match.group(1)):
        line = start + match.group(1)[:entry.start()].count("\n")
        entries.append((line, entry.group(1)))
    if not entries:
        issues.append("assets/site-search.js: the directory array has no entries")
    return entries


def check_search(root, files, pages, cases, canonical_urls, valid_queries, issues, warnings):
    # site-search.js resolves its paths against the site root.
    checked = 0
    covered = set()
    for line, reference in search_entries(root, issues):
        where = f"assets/site-search.js:{line}"
        try:
            target = local_target(f"{SITE}/", reference)
        except ValueError:
            issues.append(f"{where}: invalid search URL {reference!r}")
            continue
        if target is None:
            continue
        checked += 1
        check_query(where, f"{SITE}/", reference, valid_queries, issues)
        covered.add(page_url(target[0]))
        check_target(where, "search entry", reference, target, files, pages, cases, issues)
    for url in sorted(canonical_urls - covered):
        warnings.append(f"assets/site-search.js: no search entry for sitemap URL {url}")
    return checked


def check_preview(root, source, preview, path, issues):
    where = f"{source}:{preview['line']}"
    dimensions = {}
    for axis in ("width", "height"):
        value = preview.get(axis)
        if value is not None:
            if value.isascii() and value.isdecimal() and int(value) > 0:
                dimensions[axis] = int(value)
            else:
                issues.append(f"{where}: og:image:{axis} must be a positive integer")
    if not path or not path.lower().endswith(".png"):
        return
    with (root / path).open("rb") as image:
        header = image.read(24)
    if len(header) < 24 or header[:8] != b"\x89PNG\r\n\x1a\n" or header[12:16] != b"IHDR":
        issues.append(f"{where}: invalid PNG preview {path}")
        return
    actual = dict(zip(("width", "height"), struct.unpack(">II", header[16:24])))
    for axis, declared in dimensions.items():
        if actual[axis] != declared:
            issues.append(f"{where}: og:image:{axis} says {declared}, but {path} is {actual[axis]}")


def check_sitemap(root, canonical_urls, issues):
    try:
        sitemap = ET.parse(root / "sitemap.xml").getroot()
    except (OSError, ET.ParseError) as error:
        issues.append(f"sitemap.xml: {error}")
        return {}
    if sitemap.tag != f"{SITEMAP_NS}urlset":
        issues.append("sitemap.xml: expected a sitemap urlset")
        return {}
    seen = set()
    lastmods = {}
    for entry in sitemap.findall(f"{SITEMAP_NS}url"):
        url = entry.findtext(f"{SITEMAP_NS}loc", "").strip()
        if not url:
            issues.append("sitemap.xml: a URL entry has an empty loc")
            continue
        if url in seen:
            issues.append(f"sitemap.xml: duplicate URL {url}")
        seen.add(url)
        lastmods[url] = entry.findtext(f"{SITEMAP_NS}lastmod", "").strip()
    for url in sorted(canonical_urls - seen):
        issues.append(f"sitemap.xml: missing {url}")
    for url in sorted(seen - canonical_urls):
        issues.append(f"sitemap.xml: no indexable page for {url}")
    return lastmods


def check_html(source, page, issues):
    if not page.doctype:
        issues.append(f"{source}: missing HTML5 doctype")
    if not page.lang:
        issues.append(f"{source}: missing html lang")
    if not page.utf8:
        issues.append(f"{source}: missing UTF-8 charset")
    if "viewport" not in page.meta:
        issues.append(f"{source}: missing viewport")
    if len(page.titles) != 1 or not page.titles[0].strip():
        issues.append(f"{source}: expected one nonempty title in head")
    for tag, count in page.landmarks.items():
        if count != 1:
            issues.append(f"{source}: expected one {tag}, found {count}")
    ids = {value for _, value in page.ids}
    for line, key, target in page.id_references:
        if target not in ids:
            issues.append(f"{source}:{line}: {key} references missing id {target!r}")
    for line, attrs in page.images:
        if "alt" not in attrs:
            issues.append(f"{source}:{line}: img needs alt (empty for decorative images)")
        for axis in ("width", "height"):
            if not re.fullmatch(r"0*[1-9][0-9]*", attrs.get(axis) or ""):
                issues.append(f"{source}:{line}: img needs a positive integer {axis}")


def check_head(source, page, issues):
    if source in HEAD_EXEMPT:
        return
    for key in REQUIRED_META:
        if key not in page.meta:
            issues.append(f"{source}: missing {key} meta tag")
    for rel in REQUIRED_LINKS:
        if rel not in page.links:
            issues.append(f"{source}: missing {rel} link")
    if len(page.json_ld) != 1:
        issues.append(f"{source}: expected exactly one application/ld+json block, found {len(page.json_ld)}")


def check_ids(source, page, issues):
    first = {}
    for line, value in page.ids:
        if value in first:
            issues.append(f"{source}:{line}: id {value!r} repeats the id on line {first[value]}")
        else:
            first[value] = line
    # app.js uses data-id on archive cards for ?shortlist= links.
    cards = {}
    for line, card_id in page.project_cards:
        if not card_id:
            issues.append(f"{source}:{line}: .project-card has no data-id")
        elif card_id in cards:
            issues.append(f"{source}:{line}: .project-card data-id {card_id!r} repeats the one on line {cards[card_id]}")
        else:
            cards[card_id] = line
    for heading in page.case_headings:
        where = f"{source}:{heading['line']}"
        if not heading["id"]:
            issues.append(f"{where}: case-page h2 has no id")
        elif heading["id"] not in page.labelled_by and heading["anchors"] != [f"#{heading['id']}"]:
            # Headings that name a widget through aria-labelledby skip the link,
            # so the widget's accessible name stays the heading text.
            issues.append(f"{where}: case-page h2 needs one heading-anchor link to #{heading['id']}")


def parse_json_ld(source, page, issues):
    parsed = []
    for block in page.json_ld:
        try:
            parsed.append(json.loads(block["text"]))
        except ValueError as error:
            issues.append(f"{source}:{block['line']}: JSON-LD does not parse: {error}")
    return parsed


def check_dates(source, blocks, lastmods, warnings):
    lastmod = lastmods.get(page_url(source))
    for data in blocks:
        modified = data.get("dateModified") if isinstance(data, dict) else None
        if modified and lastmod and modified != lastmod:
            warnings.append(f"{source}: JSON-LD dateModified {modified} differs from sitemap lastmod {lastmod}")


def check_review_dates(root, files, warnings, today=None):
    # Markers are reminders, not errors: a past date warns but does not fail.
    today = today or date.today()
    for path in sorted(files):
        if not (path.lower().endswith(".html") or path == "site.webmanifest"):
            continue
        try:
            lines = (root / path).read_text(encoding="utf-8-sig").splitlines()
        except (OSError, UnicodeError):
            continue
        for number, text in enumerate(lines, 1):
            for match in REVIEW_BY.finditer(text):
                try:
                    due = date.fromisoformat(match.group(1))
                except ValueError:
                    warnings.append(f"{path}:{number}: invalid review-by date {match.group(1)}")
                    continue
                if due <= today:
                    warnings.append(f"past review date: {path}:{number} {match.group(2)}")


def js_ids(root, path, pattern):
    try:
        text = (root / path).read_text(encoding="utf-8-sig")
    except OSError:
        return set()
    return set(re.findall(pattern, text, re.MULTILINE))


def case_data_urls(root):
    # model-debugging.js renders these links from the case data, so the HTML
    # parser never sees them. They resolve against model-debugging.html.
    try:
        text = (root / "assets/debugging-cases.js").read_text(encoding="utf-8-sig")
    except OSError:
        return []
    return [
        (text.count("\n", 0, match.start()) + 1, match.group(2))
        for match in re.finditer(r"""\burl:\s*(['"])(.*?)\1""", text)
    ]


def check_target(where, label, reference, target, files, pages, cases, issues):
    path, fragment = target
    if path not in files:
        issues.append(f"{where}: {label} {reference!r} refers to missing {path}")
    elif fragment and path in pages and fragment not in pages[path].fragments:
        if path != "model-debugging.html" or fragment not in cases:
            issues.append(f"{where}: {label} {reference!r} has no matching anchor")


def query_values(root, pages):
    # The values each deep-link key accepts, read from the data the page scripts use.
    home = pages.get("index.html")
    runs = js_ids(root, "assets/microscopy-runs.js", r"""^\s*id:\s*['"]([^'"]+)['"],""")
    return {
        "topic": home.card_categories if home else set(),
        "shortlist": {card for _, card in home.project_cards if card} if home else set(),
        "route": js_ids(root, "assets/frame-simulator-model.js", r"""^\s*id:\s*['"]([^'"]+)['"],"""),
        "first": runs,
        "second": runs,
    }


def check_query(where, base, reference, valid, issues):
    try:
        if local_target(base, reference) is None:
            return
    except ValueError:
        return
    for key, value in parse_qsl(urlsplit(urljoin(base, reference)).query, keep_blank_values=True):
        if key not in valid:
            continue
        values = [part.strip() for part in value.split(",")] if key == "shortlist" else [value]
        for item in values:
            if item not in valid[key]:
                issues.append(f"{where}: {reference!r} has {key}={item!r}; no such {QUERY_KEYS[key]}")


def check_meta_pairs(source, page, blocks, issues):
    for twitter, open_graph in META_PAIRS:
        if twitter in page.meta_values and open_graph in page.meta_values:
            line, value = page.meta_values[twitter]
            if value != page.meta_values[open_graph][1]:
                issues.append(f"{source}:{line}: {twitter} {value!r} differs from {open_graph} "
                              f"{page.meta_values[open_graph][1]!r}")
    image = page.meta_values.get("og:image", (None, None))[1]
    for block in blocks:
        if not isinstance(block, dict):
            continue
        if "url" in block and block["url"] != page_url(source):
            issues.append(f"{source}: JSON-LD url {block['url']!r} differs from canonical {page_url(source)!r}")
        ld_image = block.get("image")
        if isinstance(ld_image, list):
            ld_image = ld_image[0] if ld_image else None
        if isinstance(ld_image, dict):
            ld_image = ld_image.get("url")
        if ld_image is not None and image is not None and ld_image != image:
            issues.append(f"{source}: JSON-LD image {ld_image!r} differs from og:image {image!r}")


def external(base, reference):
    # True for a URL on another host. data: and other non-network schemes are fine.
    parts = urlsplit(urljoin(base, reference.strip()))
    return parts.scheme in ("http", "https") and parts.hostname != HOST


def check_css(where, base, text, files, issues, first_line=None):
    # Fonts and images in stylesheets: local ones must exist, none may be external.
    imports = []
    for match in CSS_IMPORT.finditer(text):
        imports.append(match.span())
        if external(base, match.group(1)):
            line = f"{where}:{(first_line or 1) + text.count(chr(10), 0, match.start())}"
            issues.append(f"{line}: @import {match.group(1)!r} loads from another host")
    for match in CSS_URL.finditer(text):
        if any(start <= match.start() < end for start, end in imports):
            continue
        reference = next(group for group in match.groups() if group is not None).strip()
        line = f"{where}:{(first_line or 1) + text.count(chr(10), 0, match.start())}"
        if not reference or reference.startswith(("#", "data:")):
            continue
        if external(base, reference):
            issues.append(f"{line}: url({reference}) loads from another host")
            continue
        try:
            target = local_target(base, reference)
        except ValueError:
            issues.append(f"{line}: invalid url({reference})")
            continue
        if target and target[0] not in files:
            issues.append(f"{line}: url({reference}) refers to missing {target[0]}")


def check_dependencies(root, files, pages, issues):
    for source, page in pages.items():
        for line, kind, reference in page.dependencies:
            if external(page_url(source), reference):
                issues.append(f"{source}:{line}: {kind} {reference!r} loads from another host")
        for line, text in page.styles:
            check_css(source, page_url(source), text, files, issues, first_line=line)
    for path in sorted(files):
        if path.lower().endswith(".css"):
            try:
                text = (root / path).read_text(encoding="utf-8-sig")
            except (OSError, UnicodeError) as error:
                issues.append(f"{path}: {error}")
                continue
            check_css(path, page_url(path), text, files, issues)


def check_case_ring(pages, issues):
    # Previous and Next links on case pages must pair up: A -> B and B <- A.
    def links(source, direction):
        found = []
        for line, reference in pages[source].case_nav.get(direction, []):
            try:
                target = local_target(page_url(source), reference)
            except ValueError:
                continue
            if target:
                found.append((line, target[0]))
        return found

    opposite = {"next": "previous", "previous": "next"}
    for source in sorted(pages):
        for direction in ("next", "previous"):
            for line, target in links(source, direction):
                if target not in pages:
                    continue
                back = [path for _, path in links(target, opposite[direction])]
                if back != [source]:
                    issues.append(
                        f"{source}:{line}: {direction} case study is {target}, but {target}'s "
                        f"{opposite[direction]} link is {', '.join(back) or 'missing'}"
                    )


def template_block(text, pattern):
    match = re.search(pattern, text, re.DOTALL)
    if not match:
        return None
    block = re.sub(r'\s+aria-current="[^"]*"', "", match.group(0))
    return re.sub(r"\s+", " ", block).strip()


TEMPLATE_PARTS = (
    ("masthead <header>", r'<header class="masthead">.*?</header>'),
    ('<footer class="site-footer">', r'<footer class="site-footer"[^>]*>.*?</footer>'),
)


def check_templates(root, pages, issues):
    # The masthead and footer are copied by hand into every page; they must match cv.html.
    texts = {}
    for path in pages:
        try:
            texts[path] = (root / path).read_text(encoding="utf-8-sig")
        except (OSError, UnicodeError):
            pass
    if TEMPLATE_SOURCE not in texts:
        issues.append(f"{TEMPLATE_SOURCE}: missing, so headers and footers were not compared")
        return
    for label, pattern in TEMPLATE_PARTS:
        expected = template_block(texts[TEMPLATE_SOURCE], pattern)
        if expected is None:
            issues.append(f"{TEMPLATE_SOURCE}: no {label} to compare other pages with")
            continue
        differing = []
        for path in sorted(texts):
            if path in TEMPLATE_EXEMPT or path == TEMPLATE_SOURCE:
                continue
            block = template_block(texts[path], pattern)
            if block is not None and path == "404.html":
                # The 404 page is served at any depth, so its links start at the root.
                relative = [href for href in re.findall(r'href="([^"]*)"', block)
                            if not href.startswith(("/", "#")) and not urlsplit(href).scheme]
                if relative:
                    issues.append(f"404.html: {label} has links that are not root-relative: {', '.join(relative)}")
                block = re.sub(r'href="/(?!/)', 'href="', block).replace('href=""', 'href="index.html"')
            if block != expected:
                differing.append(path if block is not None else f"{path} (missing)")
        if differing:
            issues.append(f"{label} differs from {TEMPLATE_SOURCE} on: {', '.join(differing)}")


# Inline tags that do not break a run of text; every other tag counts as a word break.
INLINE_TAGS = {"a", "abbr", "b", "cite", "code", "em", "i", "kbd", "mark", "q", "small", "span",
               "strong", "sub", "sup", "time", "var"}
# Text the reader never sees as page text.
INVISIBLE_TAGS = {"head", "script", "style", "template"}


def normalise(text):
    return re.sub(r"\s+", " ", text).strip()


class SourceText(HTMLParser):
    """Collect a page's visible text and the text of every element with data-source."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []
        self.hidden = 0
        self.captures = []
        self.sourced = []

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if tag in INVISIBLE_TAGS:
            self.hidden += 1
        if tag not in INLINE_TAGS:
            self.add(" ")
        for capture in self.captures:
            if capture["tag"] == tag:
                capture["depth"] += 1
        if "data-source" in attrs:
            line, _ = self.getpos()
            capture = {"tag": tag, "depth": 1, "line": line, "source": attrs["data-source"] or "", "text": ""}
            self.captures.append(capture)
            self.sourced.append(capture)

    def handle_startendtag(self, tag, attributes):
        if tag not in INLINE_TAGS:
            self.add(" ")

    def handle_endtag(self, tag):
        if tag in INVISIBLE_TAGS and self.hidden:
            self.hidden -= 1
        if tag not in INLINE_TAGS:
            self.add(" ")
        for capture in list(self.captures):
            if capture["tag"] == tag:
                capture["depth"] -= 1
                if not capture["depth"]:
                    self.captures.remove(capture)

    def handle_data(self, data):
        if not self.hidden:
            self.add(data)

    def add(self, text):
        self.parts.append(text)
        for capture in self.captures:
            capture["text"] += text

    def text(self):
        return normalise("".join(self.parts))


def source_text(root, path):
    parser = SourceText()
    parser.feed((root / path).read_text(encoding="utf-8-sig"))
    parser.close()
    return parser


def check_sourced_text(root, pages, issues):
    """Every element with data-source="page.html" must quote that page's visible text."""
    texts = {}
    for source in sorted(pages):
        if "data-source" not in (root / source).read_text(encoding="utf-8-sig"):
            continue
        for item in source_text(root, source).sourced:
            where = f"{source}:{item['line']}"
            target = item["source"]
            quoted = normalise(item["text"])
            if target not in pages or target == source:
                issues.append(f"{where}: data-source {target!r} is not another page on the site")
                continue
            if not quoted:
                issues.append(f"{where}: element with data-source={target!r} has no text")
                continue
            if target not in texts:
                texts[target] = source_text(root, target).text()
            if quoted not in texts[target]:
                issues.append(f"{where}: {quoted!r} does not appear in the visible text of {target}")


def check_site(root, update_versions=False):
    # Compare URL paths with repository names exactly, even on Windows, to catch
    # case mismatches before GitHub Pages serves the files.
    files = set()
    for directory, subdirectories, names in os.walk(root):
        if ".git" in subdirectories:
            subdirectories.remove(".git")
        for name in names:
            files.add((Path(directory) / name).relative_to(root).as_posix())
    pages = {}
    issues = []
    for path in sorted(files):
        if path.lower().endswith(".html"):
            page = Page()
            try:
                page.feed((root / path).read_text(encoding="utf-8-sig"))
            except (OSError, UnicodeError) as error:
                issues.append(f"{path}: {error}")
                continue
            page.close()
            pages[path] = page
    if "index.html" not in pages:
        issues.append("index.html: site homepage is missing or unreadable")
    canonical_urls = set()
    checked = 0
    cases = debug_fragments(root)
    json_ld = {}
    valid_queries = query_values(root, pages)
    for source, page in pages.items():
        canonical = page_url(source)
        check_html(source, page, issues)
        check_head(source, page, issues)
        check_ids(source, page, issues)
        json_ld[source] = parse_json_ld(source, page, issues)
        check_meta_pairs(source, page, json_ld[source], issues)
        if page.indexable:
            canonical_urls.add(canonical)
            if page.canonicals != [canonical]:
                issues.append(f"{source}: expected one canonical link to {canonical}")
            if page.open_graph_url != canonical:
                issues.append(f"{source}: og:url should match {canonical}")
            if not page.previews:
                issues.append(f"{source}: missing og:image")
        found_previews = {}
        for line, attribute, reference in page.references:
            where = f"{source}:{line}"
            if not reference:
                issues.append(f"{where}: empty {attribute}")
                continue
            try:
                target = local_target(canonical, reference)
            except ValueError:
                issues.append(f"{where}: invalid {attribute} URL {reference!r}")
                continue
            if target is None:
                continue
            checked += 1
            if attribute == "href":
                check_query(where, canonical, reference, valid_queries, issues)
            check_target(where, attribute, reference, target, files, pages, cases, issues)
            path = target[0]
            if attribute == "og:image" and path in files:
                found_previews[(line, reference)] = path
        for preview in page.previews:
            path = found_previews.get((preview["line"], preview["url"]))
            check_preview(root, source, preview, path, issues)

    for line, reference in case_data_urls(root):
        where = f"assets/debugging-cases.js:{line}"
        try:
            target = local_target(f"{SITE}/model-debugging.html", reference)
        except ValueError:
            issues.append(f"{where}: invalid url {reference!r}")
            continue
        if target is not None:
            checked += 1
            check_target(where, "url", reference, target, files, pages, cases, issues)
            check_query(where, f"{SITE}/model-debugging.html", reference, valid_queries, issues)
    check_dependencies(root, files, pages, issues)
    check_case_ring(pages, issues)
    check_templates(root, pages, issues)
    check_sourced_text(root, pages, issues)

    lastmods = check_sitemap(root, canonical_urls, issues)
    check_asset_versions(root, pages, issues, update_versions)
    warnings = []
    for source, blocks in json_ld.items():
        check_dates(source, blocks, lastmods, warnings)
    searched = check_search(root, files, pages, cases, canonical_urls, valid_queries, issues, warnings)
    check_review_dates(root, files, warnings)
    for warning in warnings:
        print(f"warning: {warning}", file=sys.stderr)
    if issues:
        for issue in issues:
            print(issue, file=sys.stderr)
        print(f"Site check failed with {len(issues)} issue(s).", file=sys.stderr)
        return 1
    print(
        f"Checked {len(pages)} pages, {checked} local references, "
        f"{len(canonical_urls)} sitemap URLs, and {searched} local search entries."
    )
    return 0


if __name__ == "__main__":
    arguments = sys.argv[1:]
    if arguments not in ([], ["--update-versions"]):
        sys.exit("usage: check-site.py [--update-versions]")
    sys.exit(check_site(Path(__file__).resolve().parents[1], update_versions=bool(arguments)))
