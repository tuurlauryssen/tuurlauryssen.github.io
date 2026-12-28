# INSPIRE

The website [tuurlauryssen.com](https://tuurlauryssen.com): plain HTML, CSS and JavaScript on GitHub Pages, in English and Dutch. There is no build step. Whatever is on `main` is live.

## Publish an article

1. Write it in Word with one of the templates in the private `writing/` folder, and save it in `writing/articles/`.
2. Ask Claude to publish it, or double-click `scripts/import-article.cmd`.
3. Check the page. It goes live when its pull request is merged.

`writing/` is only on Tuur's computer (git ignores it). It holds the templates, drafts, prompts and the style guide. How the import works: [content pipeline](docs/architecture/content-pipeline.md).

## Change something

| I want to change... | Look in |
|---|---|
| A sentence on the homepage or stories page | `index.html`, `blog.html`, `nl/` |
| A message, button or form text | `assets/js/texts.js` (English and Dutch together) |
| Colours, letters, spacing | `assets/css/style.css` (the colours are at the top) |
| The layout of new articles | `scripts/article.html` |
| Which articles are listed, or hide one | `assets/data/posts-data.js` |
| The big mountain at the top | `assets/js/landscape.js`; its pictures are made in `scripts/landscape/` |
| The snow, the eyes, the counter at the bottom | `assets/js/snow.js`, `eyes.js`, `ending.js` |
| Forms, statistics, menu | `assets/js/main.js` |
| Likes and read counts | `assets/js/article.js` (articles), `stories.js` (cards) |
| Addresses of the backend | `assets/js/site-config.js` (public values only, never secrets) |

## Rules that keep it working

- Every page has a Content-Security-Policy. It blocks scripts inside the page (`<script>` without `src`, `onclick=`) and unknown websites. New JavaScript goes in a file in `assets/js/`; a new outside service has to be added to the policy on every page and in `scripts/article.html`.
- The menu, sign-up and ending are the same on every page. Change them on all four pages and in `scripts/article.html`. Published articles keep the page they were made with.
- Do not move or rename a published article: its likes and reads belong to its address.

The backend is in a separate, private repository (`inspire-backend`). How everything fits together: [architecture map](docs/architecture/README.md).
