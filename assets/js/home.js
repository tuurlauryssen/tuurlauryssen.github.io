/*
  File role: Fills the homepage copy from INSPIRE_HOME_CONTENT, lets the idea below the
  landscape darken word by word while scrolling, and runs the counter at the bottom,
  which shows how long the reader has been on the page.
  Project relation: Loaded by index.html, blog.html (for the counter) and their
  Dutch versions. Kept in a file
  rather than inline so the Content-Security-Policy can forbid inline scripts.
*/

function getHomeContentValue(path) {
  return path.split('.').reduce((value, key) => {
    if (value && Object.prototype.hasOwnProperty.call(value, key)) {
      return value[key];
    }

    return null;
  }, window.INSPIRE_HOME_CONTENT || {});
}

function applyHomeContent() {
  document.querySelectorAll('[data-copy]').forEach((element) => {
    const value = getHomeContentValue(element.dataset.copy);
    if (typeof value === 'string') {
      element.textContent = value;
    }
  });

  document.querySelectorAll('[data-copy-html]').forEach((element) => {
    const value = getHomeContentValue(element.dataset.copyHtml);
    if (typeof value === 'string') {
      element.innerHTML = value;
    }
  });
}

applyHomeContent();

// The words of the idea turn from grey to black, one after the other, as they come into view.
function revealConcept() {
  const title = document.querySelector('[data-concept]');
  if (!title || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return;
  }

  const words = [];
  [...title.children].forEach((part) => {
    const text = part.textContent.trim().split(/\s+/);
    part.textContent = '';
    text.forEach((word, i) => {
      const span = document.createElement('span');
      span.textContent = word;
      words.push(span);
      part.append(i ? ' ' : '', span);
    });
  });

  const update = () => {
    const box = title.getBoundingClientRect();
    // From just inside the bottom of the screen until the whole text is comfortably in view.
    const start = window.innerHeight * 0.88;
    const end = window.innerHeight * 0.62 - box.height * 0.55;
    const done = (start - box.top) / (start - end) * (words.length + 2);
    words.forEach((word, i) => { word.style.opacity = Math.min(1, Math.max(0.14, (done - i) / 2)); });
  };
  update();
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
}

revealConcept();

// Counts only while the page is actually being looked at. Nothing is stored or sent.
function startAttentionCounter() {
  const counter = document.querySelector('[data-attention]');
  if (!counter) {
    return;
  }

  const [number, line] = counter.children;
  const unit = line.firstElementChild;
  let seconds = 0;

  setInterval(() => {
    if (document.hidden) {
      return;
    }

    seconds += 1;
    const unitName = seconds === 1 ? 'second' : seconds < 60 ? 'seconds' : 'minutes';
    number.innerHTML = seconds < 60 ? seconds : `${Math.floor(seconds / 60)}<i>:</i>${String(seconds % 60).padStart(2, '0')}`;
    unit.textContent = getHomeContentValue(`attention.${unitName}`) || unit.textContent;
  }, 1000);
}

startAttentionCounter();
