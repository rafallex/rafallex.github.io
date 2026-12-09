# Rafael Proença portfolio

Open `index.html` to preview the site. Keep `style.css`, `app.js`, `secretary.js`, `site.webmanifest`, `robots.txt`, `sitemap.xml`, `404.html` and the `assets` directory alongside it. The site uses static files and has no server or build step. To preview the 404 page and the root-relative links it uses, serve the folder locally, for example with `python -m http.server`.

Run `python scripts/check-site.py` from the repository root to check local links, anchors, sitemap coverage and social previews. It runs offline with Python 3.9 or later and uses the standard library.

## Publish with GitHub Pages

1. Put these files at the root of your `rafallex.github.io` repository and push them to `main`.
2. In the repository, open **Settings → Pages**. Select **Deploy from a branch**, choose `main` and `/ (root)`, and save.
3. After the deployment succeeds, open `https://rafallex.github.io/` signed out and add the URL to your GitHub profile.

The canonical URLs and share image metadata use https://rafallex.github.io/. Update those URLs in the HTML files if you publish on another domain.

[GitHub Pages documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)
