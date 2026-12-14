"""Small offline regression tests for the document and asset checks."""
from contextlib import redirect_stderr, redirect_stdout
import hashlib
import io
import runpy
import tempfile
import unittest
from pathlib import Path


CHECKER = Path(__file__).with_name("check-site.py")
site = runpy.run_path(str(CHECKER))
DOCUMENT = """<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Track review</title></head><body>
<main><h1 id="demo">Demo</h1>
<svg aria-labelledby="demo"><title>One frame</title></svg>
<img src="demo.webp" alt="" width="800" height="400">
</main></body></html>"""


def check(text):
    page = site["Page"]()
    page.feed(text)
    page.close()
    issues = []
    site["check_html"]("demo.html", page, issues)
    return issues


class DocumentTests(unittest.TestCase):
    def test_decorative_image_and_svg_title(self):
        self.assertEqual(check(DOCUMENT), [])

    def test_reject_broken_markup(self):
        for before, after, message in [
            ("<!doctype html>", "", "doctype"),
            ('lang="en"', "", "lang"),
            ('charset="utf-8"', "", "charset"),
            ('name="viewport"', "", "viewport"),
            ("Track review", " ", "title"),
            ("<main>", "", "main"),
            ("<h1 ", "<h2 ", "h1"),
            ('aria-labelledby="demo"', 'aria-describedby="missing"', "missing id"),
            ('alt=""', "", "needs alt"),
            ('width="800"', 'width="0"', "width"),
            ('height="400"', "", "height"),
        ]:
            with self.subTest(before=before):
                self.assertIn(message, " ".join(check(DOCUMENT.replace(before, after))))


class AssetTests(unittest.TestCase):
    def test_binary_change_requires_new_version(self):
        with tempfile.TemporaryDirectory() as folder, redirect_stdout(io.StringIO()), redirect_stderr(io.StringIO()):
            root = Path(folder)
            asset = root / "sample.png"
            asset.write_bytes(b"a\r\nb")
            self.assertEqual(site["file_hash"](asset), hashlib.sha256(asset.read_bytes()).hexdigest())
            script = root / "sample.js"
            script.write_bytes(asset.read_bytes())
            self.assertEqual(site["file_hash"](script), hashlib.sha256(b"a\nb").hexdigest())

            # Isolate all manifest reads and updates from the actual checkout.
            manifest = root / site["MANIFEST_NAME"]
            manifest.parent.mkdir()
            check_manifest = site["check_manifest"]
            versions = {asset.name: {"1": ["demo.html:1"]}}
            issues = []
            check_manifest(root, versions, issues, True)
            self.assertFalse(issues)
            original = manifest.read_bytes()
            asset.write_bytes(b"a\nb")
            check_manifest(root, versions, issues, True)
            self.assertIn("bump", " ".join(issues))
            self.assertEqual(original, manifest.read_bytes())
            issues.clear()
            versions[asset.name] = {"2": ["demo.html:1"]}
            check_manifest(root, versions, issues, True)
            self.assertFalse(issues)
            self.assertNotEqual(original, manifest.read_bytes())


if __name__ == "__main__":
    unittest.main()
