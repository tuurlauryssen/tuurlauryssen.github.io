/*
  File role: Shows the articles as cards on the homepage and the stories page.
  Project relation: Reads the list in assets/data/posts-data.js, which the article import keeps up to date,
  and asks the backend how often each article was read and liked.
*/

(function () {
  const { escapeHtml, post: send, track } = window.INSPIRE;
  const config = window.INSPIRE_SITE_CONFIG;
  const texts = window.INSPIRE_TEXTS;
  const words = texts.stories;
  const root = new URL('../../', document.currentScript.src);
  const placeholder = new URL('assets/images/post-placeholder.jpg', root).href;

  // Everything in the list is public, except articles with "visibility": "hidden".
  const published = window.INSPIRE_LOCAL_POSTS
    .filter((story) => story.visibility !== 'hidden')
    .sort((a, b) => b.pubDate.localeCompare(a.pubDate));
  const inThisLanguage = published.filter((story) => story.language === document.documentElement.lang);

  // A picture that cannot be loaded is replaced by the mountain.
  document.addEventListener('error', ({ target }) => {
    if (target.matches?.('img[data-story]') && target.src !== placeholder) {
      target.src = placeholder;
    }
  }, true);

  /* ---------- Cards ---------- */

  // Built from the parts, because "2026-03-15" alone would be the day before in America.
  function showDate(date) {
    const [year, month, day] = date.split('-').map(Number);
    const then = new Date(year, month - 1, day);
    const now = new Date();
    const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - then) / 86400000);
    if (days === 0) return words.today;
    if (days === 1) return words.yesterday;
    if (days > 1 && days < 7) return words.daysAgo.replace('{count}', days);
    return then.toLocaleDateString(texts.locale, { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function card(story, { tag, heading, label = '' }) {
    const picture = story.image ? new URL(story.image, root).href : placeholder;
    return `
      <a class="${tag}" href="${escapeHtml(new URL(story.path, root).href)}">
        <span class="picture"><img data-story src="${escapeHtml(picture)}" alt="" loading="lazy"></span>
        <${heading}>${escapeHtml(story.title)}</${heading}>
        <span class="meta" data-slug="${escapeHtml(story.slug)}">
          ${label && `<span>${label}</span>`}
          <span>${showDate(story.pubDate)}</span>
          <span>${escapeHtml(story.readTime)}</span>
          <span data-likes hidden></span>
          <span data-reads hidden></span>
        </span>
      </a>
    `;
  }

  // The numbers appear when the backend has answered. Without an answer the cards simply have no numbers.
  function showNumbers(container, stories) {
    const show = (story, kind, number) => {
      const place = container.querySelector(`[data-slug="${CSS.escape(story.slug)}"] [data-${kind}]`);
      if (place && Number.isFinite(number)) {
        place.textContent = `${number} ${words[kind]}`;
        place.hidden = false;
      }
    };
    const failed = (error) => console.error('Unable to load numbers', error);

    if (stories.length) {
      const articles = stories.map((story) => ({ articlePath: `/${story.path}`, articleTitle: story.title }));
      send(config.readSummaryEndpoint, { articles })
        .then(({ readCounts = {} }) => stories.forEach((story) => show(story, 'reads', readCounts[`/${story.path}`])))
        .catch(failed);
    }
    stories.forEach((story) => {
      send(config.communitySummaryEndpoint, { articleSlug: story.slug })
        .then(({ likeCount }) => show(story, 'likes', likeCount))
        .catch(failed);
    });
  }

  /* ---------- Homepage: the four newest of each kind, side by side ---------- */

  function fillHomepage(container) {
    // A language without its own articles yet shows the others.
    const borrowed = inThisLanguage.length === 0;
    const stories = borrowed ? published : inThisLanguage;
    const archive = borrowed ? new URL('blog.html', root).href : 'blog.html';
    const shown = [];

    container.innerHTML = [['explained', words.noExplained], ['learned', words.noLearned]].map(([type, none]) => {
      const newest = stories.filter((story) => story.type === type).slice(0, 4);
      shown.push(...newest);
      return `
        <section class="format">
          <header>
            <h2>${words[type]}${borrowed && newest.length ? ` <small>${words.inEnglish}</small>` : ''}</h2>
            ${newest.length ? `<a class="link" href="${archive}#${type}">${words.viewAll}</a>` : ''}
          </header>
          ${newest.length
            ? `<div class="format-stories"${borrowed ? ' lang="en"' : ''}>${newest.map((story) => card(story, { tag: 'story', heading: 'h3' })).join('')}</div>`
            : `<p class="format-empty">${none}</p>`}
        </section>
      `;
    }).join('');
    showNumbers(container, shown);
  }

  /* ---------- Stories page: everything, nine at a time, with a filter ---------- */

  function fillArchive(container) {
    const PAGE = 9;
    const filters = [...document.querySelectorAll('[data-filter]')];
    const more = document.getElementById('loadMoreBtn');
    let filter = 'all';
    let limit = PAGE;

    function show() {
      const matching = inThisLanguage.filter((story) => filter === 'all' || story.type === filter);
      const shown = matching.slice(0, limit);
      container.innerHTML = shown.map((story) => card(story, { tag: 'card', heading: 'h2', label: words[story.type] })).join('') || `
        <div class="no-posts">
          <p class="no-posts-title">${words.nothing}</p>
          <p>${words.nothingHint}</p>
        </div>
      `;
      more.parentElement.hidden = matching.length <= limit;
      showNumbers(container, shown);
    }

    function choose(name) {
      filter = name;
      limit = PAGE;
      filters.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.filter === name)));
      show();
    }

    filters.forEach((button) => button.addEventListener('click', () => {
      choose(button.dataset.filter);
      track('archive_filter_selected', { filter_name: filter });
    }));
    more.addEventListener('click', () => { limit += PAGE; show(); });

    // blog.html#learned opens with only the columns, and skips the landscape.
    const wanted = window.location.hash.slice(1);
    const known = filters.some((button) => button.dataset.filter === wanted);
    choose(known ? wanted : 'all');
    if (known) {
      document.getElementById('stories').scrollIntoView({ behavior: 'instant' });
    }
  }

  const homepage = document.getElementById('homeStories');
  const archive = document.getElementById('allPosts');
  if (homepage) fillHomepage(homepage);
  if (archive) fillArchive(archive);
}());
