/*
  File role: Small helpers for the pictures that are made of dots.
  Project relation: Loaded by every page before ending.js and, on the homepage, eyes.js.
*/

window.INSPIRE_DOTS = {
  mix: (from, to, t) => from + (to - from) * t,

  smooth(from, to, value) {
    const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
    return t * t * (3 - 2 * t);
  },

  // A canvas that is only used to look at pixels.
  sheet(width, height) {
    const plan = document.createElement('canvas');
    plan.width = Math.max(1, Math.round(width));
    plan.height = Math.max(1, Math.round(height));
    return plan.getContext('2d', { willReadFrequently: true });
  },

  // Dots in a honeycomb, so that the darkest parts close up completely.
  honeycomb(gap, width, height, add) {
    for (let row = 0, y = gap / 2; y < height; y += gap * 0.866, row += 1) {
      for (let x = row % 2 ? gap : gap / 2; x < width; x += gap) {
        add(x, y);
      }
    }
  },
};
