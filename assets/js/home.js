/*
  File role: Fills the homepage copy from INSPIRE_HOME_CONTENT and runs the counter
  at the bottom, which shows how long the reader has been on the page.
  Project relation: Loaded by index.html and nl/index.html. Kept in a file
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
