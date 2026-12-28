# The website (this repo)

[← back to the map](README.md)

The site is **100% static**: there's no build step, no framework and no server. GitHub Pages serves the files in the repo as they are. Everything dynamic happens in the visitor's browser, which calls the Supabase functions.

## 2.1 Folder map

| Folder or file | What it is |
|---|---|
| `index.html`, `blog.html`, `nl/` | homepage and stories page, English and Dutch |
| `posts/explained`, `posts/ideas` | the articles, per language |
| `posts/raw` | the original export of the first article (not published) |
| `assets/css/style.css` | all styling |
| `assets/js/` | one file per part of the site, see below |
| `assets/data/posts-data.js` | the list of articles |
| `assets/img/`, `assets/fonts/` | pictures and letters |
| `scripts/` | the article import, the article layout, and the program that made the mountain |

## 2.2 Which scripts each page loads

All scripts have `defer`: they load at the same time and run in the order of the page. `site-config.js` and `texts.js` come before `main.js`; the other scripts use `window.INSPIRE` from `main.js`.

| Script | Home | Stories | Article | Does |
|---|---|---|---|---|
| `site-config.js` | ✓ | ✓ | ✓ | addresses of the backend |
| `texts.js` | ✓ | ✓ | ✓ | messages and form texts in English and Dutch |
| `main.js` | ✓ | ✓ | ✓ | sign-up, contact, statistics, links, logo |
| `posts-data.js`, `stories.js` | ✓ | ✓ | | the article cards, filters, likes and reads |
| `article.js` | | | ✓ | likes, reads and scroll statistics |
| `home.js` | ✓ | | | the sentence that lights up word by word |
| `dots.js` | ✓ | ✓ | ✓ | helpers for pictures made of dots |
| `eyes.js` | ✓ | | | the eyes that turn into words |
| `snow.js` | ✓ | | | "Worth your attention." |
| `ending.js` | ✓ | ✓ | ✓ | the mountain in dots and the counter |
| `landscape.js` | ✓ | ✓ | | the opening (WebGL) |

## 2.3 What happens when someone opens an article

`main.js` sets up the page, and `article.js` takes care of the article:

```mermaid
sequenceDiagram
  autonumber
  participant B as 🌐 Browser
  participant P as GitHub Pages
  participant G as Google Analytics
  participant F as Supabase functions

  B->>P: GET /posts/explained/en/slug.html (+ CSS, JS, fonts)
  P-->>B: static files
  B->>G: load gtag.js · config(storage:"none", anonymize_ip)
  B->>G: page_view, article_view
  Note over B: visitorToken = crypto.randomUUID()<br/>(memory only, new on every page load)
  B->>F: article-read-track {eventType:"opened"}
  B->>F: article-community-summary {articleSlug, visitorToken}
  F-->>B: likeCount, likedByCurrentVisitor
  Note over B: like 👍 + 💬 buttons and the<br/>"reply to article" form appear
  loop every second while the tab is visible
    Note over B: activeSeconds += 1
  end
  B->>F: after 10 active seconds: article-read-track {eventType:"engaged"}
  B->>G: scroll_depth at 25 / 50 / 75 / 90 %
  B->>G: article_read_complete (≥ 90 % scrolled and ≥ 30 s active)
  opt reader clicks 👍
    B->>F: article-like-toggle
    F-->>B: new likeCount
    B->>G: article_like
  end
  opt reader sends the reply form
    B->>F: contact-message (subject "Reply to article: …")
    B->>G: contact_success
  end
```

### The "engaged read" timeline, visually

```mermaid
gantt
  title One article visit (seconds of active, visible-tab time)
  dateFormat ss
  axisFormat %Ss
  section Supabase
  "opened" row written         :milestone, 00, 0s
  "engaged" (≥10 s active)     :milestone, 10, 0s
  section Google Analytics
  page_view + article_view     :milestone, 00, 0s
  scroll_depth events          :active, 00, 30s
  article_read_complete (≥30 s and 90 % scroll) :milestone, 30, 0s
```

> **What "Reads" means on the post cards:** the number of **engaged** reads, meaning page loads where the tab was visible for at least 10 seconds.
> The visitor token is new on every page load, so one person reading twice counts twice. That's a deliberate privacy choice: nothing is stored in the browser. The same applies to likes.

## 2.4 Homepage & archive: how post cards are built

`stories.js` reads the list in `posts-data.js`, keeps the articles in the language of the page and sorts them, newest first.

- **Homepage:** the 4 latest Explained and the 4 latest Columns, side by side. If there is nothing in this language, it shows the other one.
- **Stories page:** 9 at a time, with the filters All, Explained and Columns.
- **Numbers:** reads come from one call for all cards, likes from one call per card.

Counters start hidden. They only appear when the backend answers, so a backend outage just means no numbers.

## 2.5 Forms on the site

| Form | Where | Client-side checks | Sends to | Success message |
|------|-------|--------------------|----------|-----------------|
| **Subscribe** (`[data-subscribe-form]`) | Bottom of every page (EN + NL) | email pattern, ≤ 200 chars | `subscribe` with `{email, source:"website", language:<page lang>, metadata.page}` | "Subscription confirmed." / "You are on the list." |
| **Contact** (`[data-contact-form]`) | Homepage contact section (built by `main.js`) | name 2–100, email ≤ 200, message 10–5000 | `contact-message` with `source:"website-contact"` | "Your message is on its way." |
| **Reply to article** | Bottom of every article (same form, pre-filled subject + prompt) | same | `contact-message` | same |

The client-side checks only improve the experience. The backend checks everything again, and its limits are the ones that count (see the backend's [request flows](https://github.com/tuurlauryssen/inspire-backend/blob/main/docs/architecture/03-backend-and-flows.md), private repo).

## 2.6 Analytics: what Google receives

| Event | When | Extra parameters |
|-------|------|------------------|
| `page_view` | every page | `page_path`, `page_lang` |
| `article_view` | article pages | article slug/path/title/language/type |
| `scroll_depth` | 25/50/75/90 % | `percent_scrolled` |
| `article_read_complete` | ≥ 90 % scroll **and** ≥ 30 s active | `active_seconds` |
| `article_like` | 👍 clicked | `liked` |
| `subscribe_success`, `contact_success` | form sent | — |
| `archive_filter_selected` | archive tab clicked | `filter_name` |
| `outbound_click` | link to another domain clicked | `outbound_url` |

Privacy settings in `main.js`: `storage: "none"` (no cookies), `anonymize_ip: true`, and a `client_id` that's random on every page load. Google can't link visits together through cookies, and the site sets no cookies of its own.

## 2.7 English and Dutch

- Each language has its own homepage and stories page. The texts are in the pages themselves; what scripts say is in `texts.js`, chosen by `<html lang>`.
- `sitemap.xml` and the pages tell search engines which pages are translations of each other (`hreflang`).
- Subscribers get `language` = the language of the page, so you know which version they signed up from.
