/*
  File role: Fills the homepage copy from INSPIRE_HOME_CONTENT.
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
