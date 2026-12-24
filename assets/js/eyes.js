/*
  File role: The introduction on the homepage. A pair of eyes made of dots turns into
  "I'm Tuur.", then into a few short lines, and at the end back into the eyes.
  Project relation: Loaded by index.html and nl/index.html. The words come from the
  #about section (components/home-content.js), the eyes from assets/img/about/eyes.webp.
  Without this script, or without canvas, the section simply shows the lines as text.
  With reduced motion it shows the eyes, standing still, above that text.
*/

(function () {
  const section = document.getElementById('about');
  const canvas = section && section.querySelector('canvas');
  const ctx = canvas && canvas.getContext('2d', { alpha: true });
  if (!ctx || !('IntersectionObserver' in window)) {
    return;
  }

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const base = document.currentScript.src.replace(/js\/eyes\.js.*$/, '');
  const INK = '#111';
  const FONT = '"Schibsted Grotesk", "Helvetica Neue", Arial, sans-serif';
  const LINES = [...section.querySelectorAll('h2, p')].map((line) => line.textContent.trim());
  // How long the eyes and every line stay: longer lines get more time to read.
  const HOLD = [1900, ...LINES.map((line) => 900 + 230 * line.split(/\s+/).length)];
  const MOVE = 1350;
  const TOTAL = HOLD.reduce((sum, hold) => sum + hold + MOVE, 0);
  const EYES = { width: 440, height: 180, middle: 90 }; // the picture, and how high the pupils are

  let photo = null;
  let shapes = [];
  let late = [];
  let curl = [];
  let width = 0;
  let height = 0;
  let clock = 0;
  let before = 0;
  let frame = 0;
  let drawn = '';

  const mix = (from, to, t) => from + (to - from) * t;
  const smooth = (from, to, value) => { const t = Math.min(1, Math.max(0, (value - from) / (to - from))); return t * t * (3 - 2 * t); };

  function sheet(w, h) {
    const plan = document.createElement('canvas');
    plan.width = Math.round(w);
    plan.height = Math.round(h);
    return plan.getContext('2d', { willReadFrequently: true });
  }

  // The dots sit in a honeycomb, so that the darkest parts close up completely.
  function honeycomb(gap, high, add) {
    for (let row = 0, y = gap / 2; y < high; y += gap * 0.866, row += 1) {
      for (let x = row % 2 ? gap : gap / 2; x < width; x += gap) {
        add(x, y);
      }
    }
  }

  function eyeDots() {
    const gap = Math.max(3.8, width / 175);
    const high = Math.min(height * 0.84, width * 0.54);
    const wide = Math.max(236, 62 * width / high);
    const tall = wide * high / width;
    const pen = sheet(width / gap * 2, high / gap * 2);
    const { width: cols, height: rows } = pen.canvas;
    pen.fillStyle = '#fff';
    pen.fillRect(0, 0, cols, rows);
    pen.imageSmoothingQuality = 'high';
    const scale = cols / wide;
    pen.drawImage(photo, (wide - EYES.width) / 2 * scale, (tall / 2 - EYES.middle) * scale, EYES.width * scale, EYES.height * scale);
    const data = pen.getImageData(0, 0, cols, rows).data;
    const dots = [];
    honeycomb(gap, high, (x, y) => {
      const i = (Math.min(rows - 1, Math.floor(y / high * rows)) * cols + Math.min(cols - 1, Math.floor(x / width * cols))) * 4;
      const dark = Math.min(1, Math.max(0, (0.90 - data[i] / 255) / 0.72));
      if (dark > 0.02) {
        dots.push([x, y + (height - high) / 2, gap * 0.61 * Math.sqrt(dark)]);
      }
    });
    return dots;
  }

  // Every way to split the words over a number of lines.
  function splits(words, lines) {
    if (lines === 1) {
      return [[words.join(' ')]];
    }
    const found = [];
    for (let i = 1; i <= words.length - lines + 1; i += 1) {
      splits(words.slice(i), lines - 1).forEach((rest) => found.push([words.slice(0, i).join(' '), ...rest]));
    }
    return found;
  }

  function wordDots(text) {
    const pen = sheet(width, height);
    const words = text.split(/\s+/);
    pen.font = `500 100px ${FONT}`;
    pen.letterSpacing = '-3px';
    // Take the split that allows the largest letters, with a preference for fewer lines.
    let best = { size: 0, score: 0, lines: [text] };
    for (let count = 1; count <= Math.min(5, words.length); count += 1) {
      splits(words, count).forEach((lines) => {
        const size = Math.min(width * 0.90 / Math.max(...lines.map((line) => pen.measureText(line).width)) * 100, height * 0.90 / count);
        const score = size * 0.8 ** count;
        if (score > best.score) {
          best = { size, score, lines };
        }
      });
    }
    pen.font = `600 ${best.size}px ${FONT}`;
    pen.letterSpacing = `${-0.03 * best.size}px`;
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    best.lines.forEach((line, i) => pen.fillText(line, width / 2, height / 2 + (i - (best.lines.length - 1) / 2) * best.size, width * 0.94));
    const data = pen.getImageData(0, 0, pen.canvas.width, pen.canvas.height).data;
    const gap = Math.min(Math.max(3.8, width / 175), Math.max(2.4, best.size / 19));
    const dots = [];
    honeycomb(gap, height, (x, y) => {
      if (data[(Math.min(pen.canvas.height - 1, Math.floor(y)) * pen.canvas.width + Math.floor(x)) * 4 + 3] > 120) {
        dots.push([x, y, gap * 0.5]);
      }
    });
    return dots;
  }

  function build() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const plans = calm ? [eyeDots()] : [eyeDots(), ...LINES.map(wordDots)];
    const count = Math.max(...plans.map((plan) => plan.length));
    // Pair the dots column by column, so that each one only travels a short distance.
    shapes = plans.map((plan) => {
      const sorted = [...plan].sort((a, b) => Math.floor(a[0] / 26) - Math.floor(b[0] / 26) || a[1] - b[1]);
      let last = -1;
      return Array.from({ length: count }, (_, i) => {
        const mine = Math.floor(i * sorted.length / count);
        const [x, y, r] = sorted[mine];
        const twin = mine === last;
        last = mine;
        return [x, y, twin ? 0 : r];
      });
    });
    late = Array.from({ length: count }, () => Math.random());
    curl = Array.from({ length: count }, () => Math.random() * Math.PI * 2);
    drawn = '';
  }

  function locate(time) {
    let left = time % TOTAL;
    let step = 0;
    while (left > HOLD[step] + MOVE) {
      left -= HOLD[step] + MOVE;
      step += 1;
    }
    return [step, left];
  }

  function draw() {
    const [step, left] = calm ? [0, 0] : locate(clock);
    const go = Math.max(0, (left - HOLD[step]) / MOVE);
    // A picture that stands still does not have to be drawn again.
    const state = `${step}:${go}`;
    if (state === drawn) {
      return;
    }
    drawn = state;
    const from = shapes[step];
    const to = shapes[(step + 1) % shapes.length];
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = INK;
    ctx.beginPath();
    for (let i = 0; i < from.length; i += 1) {
      const t = go ? smooth(late[i] * 0.35, 0.65 + late[i] * 0.35, go) : 0;
      const r = mix(from[i][2], to[i][2], t);
      if (r < 0.15) {
        continue;
      }
      const swing = Math.sin(t * Math.PI) * 26;
      const x = mix(from[i][0], to[i][0], t) + Math.cos(curl[i]) * swing;
      const y = mix(from[i][1], to[i][1], t) + Math.sin(curl[i]) * swing;
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, 6.3);
    }
    ctx.fill();
  }

  function run(now) {
    clock += Math.min(100, now - before);
    before = now;
    draw();
    frame = requestAnimationFrame(run);
  }

  function play(visible) {
    cancelAnimationFrame(frame);
    if (visible && !calm) {
      before = performance.now();
      frame = requestAnimationFrame(run);
    }
  }

  function start() {
    section.classList.add(calm ? 'still' : 'live');
    build();
    draw();
    // The story only moves on while someone can see it.
    new IntersectionObserver(([entry]) => play(entry.isIntersecting), { threshold: 0.35 }).observe(canvas);
    canvas.addEventListener('click', () => {
      const [step, left] = locate(clock);
      clock += Math.max(0, HOLD[step] - left);
    });
    let waiting;
    window.addEventListener('resize', () => {
      if (canvas.clientWidth === width) {
        return;
      }
      clearTimeout(waiting);
      waiting = setTimeout(() => { build(); draw(); }, 200);
    });
  }

  const image = new Image();
  image.src = `${base}img/about/eyes.webp`;
  const font = document.fonts ? Promise.race([document.fonts.load(`600 40px ${FONT}`), new Promise((done) => setTimeout(done, 2500))]).catch(() => {}) : null;
  Promise.all([image.decode(), font]).then(() => { photo = image; start(); }).catch(() => {});
}());
