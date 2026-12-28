/*
  File role: What every page shares: the menu, the sign-up and contact forms, and anonymous statistics.
  Project relation: Loaded by every page after site-config.js and texts.js. It offers a few helpers
  to article.js and stories.js as window.INSPIRE.
  All scripts are deferred, so the page is complete when this runs.
*/

(function () {
  const config = window.INSPIRE_SITE_CONFIG;
  const texts = window.INSPIRE_TEXTS;
  const language = document.documentElement.lang;
  const path = window.location.pathname;

  /* ---------- Helpers ---------- */

  const escapeHtml = (value) => String(value || '').replace(/[&<>"']/g, (sign) => `&#${sign.charCodeAt(0)};`);

  // Older browsers do not know randomUUID.
  const randomId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

  // An error only has a message when the server sent one meant for the reader. Otherwise it
  // stays empty and the page shows its own text, in its own language.
  async function post(url, payload) {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
    }).catch((error) => { throw new Error('', { cause: error }); });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || '', { cause: `HTTP ${response.status}` });
    }
    return data;
  }

  // On an article page: what the backend and the statistics need to know about it.
  const address = path.match(/\/posts\/(explained|ideas)\/(en|nl)\/([^/]+)\.html$/i);
  const article = document.body.classList.contains('article') && address ? {
    slug: address[3],
    path,
    title: document.querySelector('h1').textContent.trim(),
    language: address[2].toLowerCase(),
    type: address[1].toLowerCase() === 'explained' ? 'explained' : 'learned',
  } : null;

  /* ---------- Statistics: no cookies, and a new random number for every page view ---------- */

  window.dataLayer = window.dataLayer || [];
  function gtag() {
    window.dataLayer.push(arguments); // Google's script needs exactly this form
  }

  function track(event, details = {}) {
    gtag('event', event, {
      page_path: path,
      page_lang: language,
      ...(article && {
        article_slug: article.slug,
        article_path: article.path,
        article_title: article.title,
        article_language: article.language,
        article_type: article.type,
      }),
      ...details,
    });
  }

  function startStatistics() {
    gtag('js', new Date());
    gtag('config', config.gaMeasurementId, {
      storage: 'none',
      client_id: randomId(),
      anonymize_ip: true,
      send_page_view: false,
    });
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${config.gaMeasurementId}`;
    document.head.append(script);
    track('page_view');
  }

  /* ---------- Menu, links and footer ---------- */

  function setUpPage() {
    const skip = document.createElement('a');
    skip.href = '#main';
    skip.className = 'skip-link';
    skip.textContent = texts.skipToContent;
    document.body.prepend(skip);

    const bar = document.getElementById('progressBar');
    window.addEventListener('scroll', () => {
      const room = document.documentElement.scrollHeight - window.innerHeight;
      bar.style.transform = `scaleX(${room > 0 ? window.scrollY / room : 0})`;
    }, { passive: true });

    // Links to other websites open in a new tab.
    document.querySelectorAll('a[href^="http"]').forEach((link) => {
      if (link.hostname !== window.location.hostname) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.addEventListener('click', () => track('outbound_click', { outbound_url: link.href }));
      }
    });

    const updated = new Date(document.lastModified).toLocaleString(texts.locale, {
      year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
    });
    document.querySelector('[data-last-updated]').textContent = `${texts.lastUpdated} ${updated}`;
  }

  // The eye in the logo looks at the mouse or finger.
  function openLogoEye() {
    const pupil = document.querySelector('.logo-pupil');
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    window.addEventListener('pointermove', (event) => {
      const box = pupil.ownerSVGElement.getBoundingClientRect();
      const x = event.clientX - box.left - box.width / 2;
      const y = event.clientY - box.top - box.height * 0.29;
      const reach = 3.4 / Math.max(40, Math.hypot(x, y));
      pupil.setAttribute('transform', `translate(${(x * reach).toFixed(2)} ${(y * reach).toFixed(2)})`);
    }, { passive: true });
  }

  /* ---------- Forms ---------- */
  // These checks only help the reader. The backend checks everything again.

  function say(form, message, isError = false) {
    const line = form.querySelector('.feedback');
    line.textContent = message;
    line.classList.toggle('is-error', isError);
  }

  // Runs the checks one by one, sends the form, and reports what happened.
  function setUpForm(form, { words, checks, url, payload, event }) {
    form.addEventListener('submit', async (submit) => {
      submit.preventDefault();
      const value = (name) => form.elements[name].value.trim();
      const problem = checks.find(({ field, wrong }) => wrong(value(field)));
      if (problem) {
        say(form, problem.message, true);
        form.elements[problem.field].focus();
        return;
      }

      const button = form.querySelector('[type="submit"]');
      const label = button.textContent;
      button.disabled = true;
      button.textContent = '...';
      say(form, words.submitting);
      try {
        const answer = await post(url, { ...payload(value), metadata: { page: path } });
        form.reset();
        say(form, answer.message || words.success);
        track(event);
      } catch (error) {
        say(form, error.message || words.failed, true);
      } finally {
        button.disabled = false;
        button.textContent = label;
      }
    });
  }

  const emailChecks = (words) => [
    { field: 'email', wrong: (email) => email.length > 200, message: words.emailTooLong },
    { field: 'email', wrong: (email) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), message: words.invalidEmail },
  ];

  function setUpSubscribe() {
    const words = texts.subscribe;
    const form = document.querySelector('[data-subscribe-form]');
    // The page says what is wrong, in its own language, instead of the browser.
    form.noValidate = true;
    setUpForm(form, {
      words,
      checks: [{ field: 'email', wrong: (email) => !email, message: words.missingEmail }, ...emailChecks(words)],
      url: config.subscribeEndpoint,
      payload: (value) => ({ email: value('email'), source: config.subscribeSource, language }),
      event: 'subscribe_success',
    });
  }

  function setUpContact() {
    const section = document.querySelector('[data-contact]');
    if (!section) {
      return;
    }

    const words = texts.contact;
    const topics = (article ? ['reply', 'explain', 'idea'] : ['explain', 'idea', 'hello']).map((name) => words.topics[name]);
    const field = (name, type, limit, extra = '') => `<input type="${type}" name="${name}" placeholder="${words[name]}" aria-label="${words[name]}" maxlength="${limit}" ${extra}>`;
    section.innerHTML = `
      <h2>${article ? words.articleTitle : words.title}</h2>
      <div class="topics">
        ${topics.map(([sign, label]) => `<button type="button" aria-pressed="false"><b aria-hidden="true"${sign === ':)' ? ' class="smile"' : ''}>${sign}</b><span>${label}</span></button>`).join('')}
      </div>
      <form class="contact-form" data-contact-form novalidate>
        ${field('name', 'text', 100, 'autocomplete="name" required')}
        ${field('email', 'email', 200, 'autocomplete="email" required')}
        ${field('subject', 'text', 200, 'class="wide"')}
        <textarea class="wide" name="message" rows="5" placeholder="${words.message}" aria-label="${words.message}" maxlength="5000" required></textarea>
        <p class="feedback" aria-live="polite"></p>
        <button class="button" type="submit">${words.submit}</button>
      </form>
    `;

    const form = section.querySelector('form');
    const { name, subject, message } = form.elements;
    const reply = article ? `${words.replySubject}: ${article.title}`.slice(0, 200) : '';
    // defaultValue, so that it comes back after the form has been sent.
    subject.defaultValue = reply;

    const buttons = [...section.querySelectorAll('.topics button')];
    buttons.forEach((button, i) => {
      button.addEventListener('click', () => {
        const [, , title, text] = topics[i];
        subject.value = title || reply;
        message.value = text.replace('{article}', article ? `${article.title}\n${path}` : '')
          + (article && title ? `\nArticle: ${article.title}\nLink: ${path}\n` : '');
        buttons.forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
        form.scrollIntoView({ block: 'center' });
        name.focus({ preventScroll: true });
      });
    });

    setUpForm(form, {
      words,
      checks: [
        { field: 'name', wrong: (value) => value.length < 2, message: words.missingName },
        ...emailChecks(words),
        { field: 'message', wrong: (value) => value.length < 10, message: words.shortMessage },
      ],
      url: config.contactEndpoint,
      payload: (value) => ({
        name: value('name'),
        email: value('email'),
        subject: value('subject') || 'Website message',
        message: value('message'),
        source: config.contactSource,
      }),
      event: 'contact_success',
    });
  }

  window.INSPIRE = { article, escapeHtml, post, randomId, say, track };
  startStatistics();
  setUpPage();
  openLogoEye();
  setUpSubscribe();
  setUpContact();
}());
