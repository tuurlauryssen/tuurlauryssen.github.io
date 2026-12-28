/*
  File role: Lets the idea below the landscape darken word by word while scrolling.
  Project relation: Loaded by index.html and nl/index.html.
*/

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
