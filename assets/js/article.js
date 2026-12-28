/*
  File role: What only happens on an article page: likes, the comment button, and counting reads.
  Project relation: Loaded by the pages in posts/ after main.js, which also builds the contact form.
  Reads and likes go to the backend; a visitor is a random number that is forgotten when the page closes.
*/

(function () {
  const { article, post, randomId, say, track } = window.INSPIRE;
  const actions = document.querySelector('[data-article-actions]');
  if (!article || !actions) {
    return;
  }

  const config = window.INSPIRE_SITE_CONFIG;
  const words = window.INSPIRE_TEXTS.article;
  const visitorToken = randomId();
  const about = {
    articleSlug: article.slug,
    articleTitle: article.title,
    articleLanguage: article.language,
    articleType: article.type,
    visitorToken,
    source: 'website-article',
  };

  /* ---------- The parts of the article, beside the text ---------- */

  const text = document.querySelector('.text');
  const headings = [...text.querySelectorAll('h2')];
  if (headings.length > 2) {
    const contents = document.createElement('div');
    contents.className = 'contents';
    contents.setAttribute('role', 'navigation');
    contents.setAttribute('aria-label', words.contents);
    const links = headings.map((heading, i) => {
      heading.id = `part-${i + 1}`;
      const link = document.createElement('a');
      link.href = `#${heading.id}`;
      link.textContent = heading.textContent;
      return link;
    });
    contents.append(...links);
    text.before(contents);

    // The current part is the last one whose heading has passed the upper third of the screen.
    const showCurrent = () => {
      const passed = headings.filter((heading) => heading.getBoundingClientRect().top < window.innerHeight / 3).length;
      links.forEach((link, i) => (i === passed - 1 ? link.setAttribute('aria-current', 'true') : link.removeAttribute('aria-current')));
    };
    window.addEventListener('scroll', showCurrent, { passive: true });
    showCurrent();
  }

  /* ---------- Like and comment ---------- */

  actions.innerHTML = `
    <button type="button" class="like" data-like-button>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5 4.2 12.7a5 5 0 0 1 7.1-7.1l.7.7.7-.7a5 5 0 0 1 7.1 7.1Z"/></svg>
      <span data-like-count>0</span>
    </button>
    <button type="button" data-scroll-contact aria-label="${words.comment}" title="${words.comment}">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H11l-4.5 4v-4H4Z"/></svg>
    </button>
  `;
  const like = actions.querySelector('[data-like-button]');
  const count = actions.querySelector('[data-like-count]');
  const form = document.querySelector('[data-contact-form]');
  let liked = false;

  function showLike(isLiked, number) {
    liked = isLiked;
    like.setAttribute('aria-pressed', String(liked));
    like.setAttribute('aria-label', liked ? words.liked : words.like);
    if (number !== undefined) {
      count.textContent = number;
    }
  }

  like.addEventListener('click', async () => {
    const before = liked;
    like.disabled = true;
    showLike(!before);
    try {
      const answer = await post(config.communityLikeEndpoint, { ...about, metadata: { page: article.path } });
      showLike(answer.likedByCurrentVisitor, answer.likeCount || 0);
      track('article_like', { liked: String(liked) });
    } catch (error) {
      showLike(before);
      say(form, error.message || words.likeError, true);
    } finally {
      like.disabled = false;
    }
  });

  actions.querySelector('[data-scroll-contact]').addEventListener('click', () => {
    form.scrollIntoView({ block: 'center' });
    form.elements.message.focus({ preventScroll: true });
  });

  showLike(false);
  post(config.communitySummaryEndpoint, { articleSlug: article.slug, visitorToken })
    .then((answer) => showLike(Boolean(answer.likedByCurrentVisitor), answer.likeCount || 0))
    .catch((error) => console.error('Unable to load likes', error));

  /* ---------- Reads: opened, and really read after ten seconds of looking at the page ---------- */

  const read = (eventType, details = {}) => post(config.readTrackEndpoint, {
    ...about, articlePath: article.path, eventType, metadata: { page: article.path, ...details },
  }).catch((error) => console.error('Unable to count this read', error));

  const depths = [25, 50, 75, 90];
  let seconds = 0;
  let finished = false;

  function checkDepth() {
    const room = document.documentElement.scrollHeight - window.innerHeight;
    const percent = room > 0 ? window.scrollY / room * 100 : 100;
    while (depths.length && percent >= depths[0]) {
      track('scroll_depth', { percent_scrolled: depths.shift() });
    }
    if (!finished && !depths.length && seconds >= 30) {
      finished = true;
      track('article_read_complete', { active_seconds: seconds, scroll_percent: 90 });
    }
  }

  track('article_view');
  read('opened');
  window.addEventListener('scroll', checkDepth, { passive: true });
  setInterval(() => {
    if (document.hidden) {
      return;
    }
    seconds += 1;
    if (seconds === 10) {
      read('engaged', { active_seconds: seconds });
    }
    checkDepth();
  }, 1000);
}());
