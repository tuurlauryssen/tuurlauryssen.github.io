# INSPIRE Website

Public site for INSPIRE. This repo serves the homepage, archive, bilingual article pages, and the client-side integrations for subscriptions, contact, and article community actions.

## Architecture map

📐 **How it all fits together:** see [`docs/architecture/`](docs/architecture/README.md). It has diagrams of the site, its connection to the private backend, the content pipeline, every outside platform, and a security summary.

[![INSPIRE system map](docs/architecture/images/system-map.svg)](docs/architecture/README.md)

## Structure

- `index.html`: homepage
- `blog.html`: stories page (archive), with a lower version of the homepage opening and the same ending
- `nl/`: Dutch entry pages
- `assets/css/style.css`: shared styles
- `assets/js/site-config.js`: public backend endpoint URLs and other runtime config (`window.INSPIRE_SITE_CONFIG`) — public values only, no secrets
- `assets/js/main.js`: shared UI, forms, analytics, contact, and article community behavior
- `assets/js/skier.js`: the skier who writes the tagline (`hero.tagline` in the home content) in snow over the homepage opening; timing via `DOWN` and `ACROSS`, birds via `BIRDS` and `CROSSING`
- `assets/js/eyes.js`: the introduction, where a pair of eyes made of dots turns into words, line by line; text via `about` in the home content, picture `assets/img/about/eyes.webp`, timing via `HOLD` and `MOVE`
- `assets/js/ending.js`: the end of the homepage and the stories page, where the attention counter rises from behind the mountain, drawn in dots; shares `assets/js/dots.js` with the eyes
- Colours: one palette at the top of `assets/css/style.css` (`--ink`, `--soft`, `--morning`, `--evening`, `--white`, `--red`), which the scripts read too; `assets/img/dots.svg` is the dotted edge between two backgrounds
- `assets/img/logo.svg`: the logo, an i with an eye for a dot. The same drawing stands in the menu of every page and in the import template, where `initLogoEye` in `main.js` lets it follow the reader; the same i stands in the big INSPIRE, drawn by `landscape.js`; `favicon.svg` and `apple-touch-icon.png` have it on white
- `assets/js/landscape.js`: the opening of the homepage and the stories page. Layers the rendered mountain, pines and clouds from `assets/img/hero/` (made with `scripts/landscape/`) around the word in `data-word` and animates clouds, mist, light and water; calmness via `SPEED` and `SWAY`
- `assets/js/beehiiv.js`: Beehiiv-related archive rendering
- `assets/data/posts.json`: post manifest used by the site
- `assets/data/posts-data.js`: same manifest inlined as `window.INSPIRE_LOCAL_POSTS` for a faster initial load
- `assets/data/authors.json`: author metadata
- `assets/img/posts/`: images downloaded from Beehiiv at import time
- `components/`: shared content fragments
- `posts/`: generated article pages, raw archives, and the `incoming/` drop folders
- `scripts/`: post import and manifest sync utilities
- `docs/architecture/`: architecture map with diagrams
- `_config.yml`: GitHub Pages build settings; keeps raw exports, import scripts, and internal docs off the public site
- `SECURITY_AUDIT_PROMPT.md`: reusable prompt for a periodic security review of the site and backend
- `robots.txt`, `sitemap.xml`: crawler hints; add new article URLs to `sitemap.xml` by hand when publishing (the import script does not update it)

## Content Workflow

1. Drop a raw Beehiiv HTML export into the matching `posts/incoming/<type>/<lang>`
   folder.
2. Run `scripts/process-new-posts.cmd`.
3. Review and merge the pull request it opens.

See [`POST_WORKFLOW.md`](POST_WORKFLOW.md) for the full step-by-step version.
If you ever add or remove post files by hand, run `scripts/sync-posts-manifest.cmd`
to rebuild the manifest from what's on disk.

## Runtime Notes

- The site is static and intended for GitHub Pages.
- Public endpoints are read from `window.INSPIRE_SITE_CONFIG`.
- Every page (and the article template in `scripts/process-new-posts.ps1`) carries a Content-Security-Policy `<meta>` tag. If you add a new third-party script, font, or API origin, add it to the policy on all pages, or the browser will block it.
- The live pages' CSP forbids **inline scripts**: no `<script>` blocks without `src` and no `onclick=`/`onerror=` attributes. Put new JavaScript in a file under `assets/js/` (page-specific behavior: `home.js`, `eyes.js`, `ending.js`, `skier.js`, `landscape.js`; navigating buttons use `data-href`).
- Article pages render community likes and a private note form (routed to the contact backend) through the backend project. The backend also exposes public comment submission/listing endpoints, but no UI currently calls them.

## Backend

The private backend lives in a separate repository, `inspire-backend`, and is not part of this repo.
