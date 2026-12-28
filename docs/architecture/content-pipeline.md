# Content pipeline: Word document → live article

[← back to the map](README.md)

```mermaid
flowchart LR
  classDef pc fill:#F7ECDA,stroke:#B8752E,color:#141210
  classDef step fill:#FFFFFF,stroke:#1B2C45,color:#141210
  classDef out fill:#E4EAF3,stroke:#2B4C7E,color:#141210

  W["writing/articles/<br/>My article.docx<br/>My article.nl.md (translation)"]:::pc --> I["scripts/import-article.ps1"]:::step
  T["scripts/article.html<br/>the layout"]:::out --> I
  I --> P["posts/&lt;section&gt;/&lt;language&gt;/&lt;slug&gt;.html"]:::out
  I --> F["assets/img/posts/&lt;slug&gt;/<br/>smaller photos, share picture"]:::out
  I --> L["posts-data.js + sitemap.xml"]:::out
  P --> PR["pull request → merge → live"]:::step
```

The script reads every document first and stops with a plain explanation if something is missing: the photo at the top, the section, the language, or example text from the template that was not replaced. Only then does it write files.

| In Word (style) | In Markdown | On the page |
|---|---|---|
| Title | `# Title` on the first line | the title |
| Subtitle | `Subtitle: ...` | the line below it, also shown when someone shares the link |
| `Section:`, `Language:`, `Author:`, `Date:` below the title | the same | details and address of the page |
| First photo | `![what you see](photo.jpg)` | the large photo at the top |
| Heading 1, Heading 2 | `##`, `###` | headings |
| Quote | `> ...` | large quote |
| Caption below a photo | not available | caption |
| A last paragraph in italics | the same | a small note below the story |
| Bold, italic, links, lists | the same | the same |

A translation has the name of the original plus its language, such as `My article.nl.md`. It uses the photos of the original (`![what you see](1)` is the first one), and both pages link to each other.

Importing an article with the same title, section and language again replaces the page and keeps its first date.

## Section → type → address

| Section | `type` in the list | Address | On the site |
|---|---|---|---|
| Explained | `explained` | `/posts/explained/<en or nl>/<slug>.html` | Explained |
| Column | `learned` | `/posts/ideas/<en or nl>/<slug>.html` | Columns |

> Columns have three names: the folder is `ideas`, the type is `learned` (from the old name "Things I Learned"), and readers see "Columns". The backend only accepts the types `explained`, `learned` and the old `interview`.

To hide an article from the homepage and stories page, add `"visibility": "hidden"` to its line in `posts-data.js`. Its address keeps working.
