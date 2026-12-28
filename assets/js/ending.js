/*
  File role: The end of every page. Counts how long the reader has been here, and lets that number rise
  from behind the mountain of the opening, drawn in dots, the way INSPIRE sinks at the top.
  Project relation: Loaded by every page after texts.js and dots.js. The mountain and pines come from
  assets/img/hero/, like in landscape.js. Without canvas the number is normal text on the dark ground.
*/

// Counts only while the page is actually being looked at. Nothing is stored or sent.
(function () {
  const [number, line] = document.querySelector('[data-attention]').children;
  const words = window.INSPIRE_TEXTS.attention;
  let seconds = 0;

  setInterval(() => {
    if (document.hidden) {
      return;
    }
    seconds += 1;
    number.innerHTML = seconds < 60 ? seconds : `${Math.floor(seconds / 60)}<i>:</i>${String(seconds % 60).padStart(2, '0')}`;
    line.firstElementChild.textContent = seconds === 1 ? words.second : seconds < 60 ? words.seconds : words.minutes;
  }, 1000);
}());

(function () {
  const ending = document.querySelector('[data-ending]');
  const canvas = ending && ending.querySelector('canvas');
  const number = ending && ending.querySelector('[data-attention] b');
  const ctx = canvas && canvas.getContext('2d');
  if (!ctx || !number || !window.INSPIRE_DOTS || !('IntersectionObserver' in window)) {
    return;
  }

  const { mix, smooth, sheet, honeycomb } = window.INSPIRE_DOTS;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const base = document.currentScript.src.replace(/js\/ending\.js.*$/, 'img/hero/');
  // The same choice as in landscape.js, so that nothing is loaded twice.
  const small = matchMedia('(max-width: 760px) and (max-aspect-ratio: 3/4)').matches;
  const INK = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim(); // from style.css
  const FONT = '"Schibsted Grotesk", "Helvetica Neue", Arial, sans-serif';
  const PEAK = { x: small ? 0.525 : 0.509, y: 0.093 }; // where the summit is in the picture of the mountain
  const CHANGE = 220; // milliseconds for one digit to become the next

  let pictures = null;
  let stage = null;
  let slots = []; // one per character: the dots it had, the dots it gets, and since when
  let shown = '';
  let frame = 0;
  let drawn = '';

  // The mountain in the middle and the pines at both sides, with the ground at the bottom.
  function paintScene(pen, width, height) {
    const [mountain, trees] = pictures;
    const high = Math.min(height * 0.66, width * 0.56);
    const wide = high * mountain.width / mountain.height;
    pen.drawImage(mountain, width / 2 - wide * PEAK.x, height - high, wide, high);
    const half = trees.width / 2;
    const tall = Math.min(height * 0.70, width * 0.62);
    const across = tall * half / trees.height;
    pen.drawImage(trees, 0, 0, half, trees.height, Math.min(0, width * 0.44 - across), height - tall, across, tall);
    pen.drawImage(trees, half, 0, half, trees.height, Math.max(width - across, width * 0.56), height - tall, across, tall);
    return height - high * (1 - PEAK.y);
  }

  function build() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const gap = Math.max(3.1, width / 300);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    const pen = sheet(width, height);
    const top = paintScene(pen, width, height);
    const { data } = pen.getImageData(0, 0, pen.canvas.width, pen.canvas.height);
    // First the outline in white, so that nothing shines through, and then the dots.
    const picture = document.createElement('canvas');
    picture.width = canvas.width;
    picture.height = canvas.height;
    const ink = picture.getContext('2d');
    ink.drawImage(pen.canvas, 0, 0, canvas.width, canvas.height);
    ink.globalCompositeOperation = 'source-in';
    ink.fillStyle = '#fff';
    ink.fillRect(0, 0, canvas.width, canvas.height);
    ink.globalCompositeOperation = 'source-over';
    ink.scale(scale, scale);
    ink.fillStyle = INK;
    ink.beginPath();
    // It starts and ends outside the picture, so that the edges close as well.
    honeycomb(gap, width + gap * 2, height + gap, (column, y) => {
      const x = column - gap;
      const i = (Math.min(pen.canvas.height - 1, Math.floor(y)) * pen.canvas.width + Math.min(pen.canvas.width - 1, Math.max(0, Math.floor(x)))) * 4;
      if (data[i + 3] < 128) {
        return;
      }
      const light = (data[i] * 0.3 + data[i + 1] * 0.55 + data[i + 2] * 0.15) / 255;
      // The ground closes up into the black of the footer.
      const dark = Math.min(1, Math.max(0.03, (0.74 - light) / 0.52) + smooth(height * 0.88, height * 0.98, y));
      const r = gap * 0.61 * Math.sqrt(dark);
      ink.moveTo(x + r, y);
      ink.arc(x, y, r, 0, 6.3);
    });
    ink.fill();
    stage = { width, height, scale, gap, top, picture, glyphs: new Map() };
    shown = '';
    setNumber(false);
    drawn = '';
  }

  // The dots of one character, measured from its own middle.
  function glyph(letter, size) {
    const key = letter + Math.round(size);
    if (!stage.glyphs.has(key)) {
      const pen = sheet(size, size * 1.1);
      pen.font = `600 ${size}px ${FONT}`;
      pen.textAlign = 'center';
      pen.fillText(letter, size / 2, size * 0.9);
      const { width, height } = pen.canvas;
      const { data } = pen.getImageData(0, 0, width, height);
      const gap = Math.min(stage.gap * 1.25, size / 26);
      const dots = [];
      honeycomb(gap, width, height, (x, y) => {
        if (data[(Math.min(height - 1, Math.floor(y)) * width + Math.min(width - 1, Math.floor(x))) * 4 + 3] > 120) {
          dots.push([x - size / 2, y - size * 0.9, gap * 0.53]);
        }
      });
      stage.glyphs.set(key, dots);
    }
    return stage.glyphs.get(key);
  }

  function setNumber(animate) {
    const text = number.textContent.trim();
    if (text === shown) {
      return;
    }
    // Every digit has a place of its own, so that only the one that changes moves.
    const steps = [...text].map((letter) => (letter === ':' ? 0.30 : 0.62));
    const total = steps.reduce((sum, step) => sum + step, 0);
    // As large as fits between the top and the summit; digits are 0.72 of their size tall.
    const size = Math.min((stage.top - Math.max(14, stage.height * 0.035)) / 0.735, stage.width * 0.90 / Math.max(total, 1.24));
    const same = text.length === shown.length;
    let x = stage.width / 2 - total * size / 2;
    slots = [...text].map((letter, i) => {
      const place = x + steps[i] * size / 2;
      x += steps[i] * size;
      const to = glyph(letter, size);
      const old = same && slots[i];
      if (old && old.letter === letter) {
        return old;
      }
      return { letter, place, from: old ? old.to : to, to, since: animate && old ? performance.now() : -CHANGE };
    });
    stage.size = size;
    shown = text;
    drawn = '';
  }

  // Comes up as soon as the end of the page scrolls into view, so that the whole number is there early.
  function risen() {
    if (calm) {
      return 1;
    }
    const box = ending.getBoundingClientRect();
    return smooth(0.16, 0.56, (window.innerHeight - box.top) / Math.min(box.height, window.innerHeight * 1.15));
  }

  function draw(now) {
    const up = risen();
    const changing = slots.some((slot) => now - slot.since < CHANGE);
    const state = `${up.toFixed(4)}${shown}`;
    if (state === drawn && !changing) {
      return;
    }
    drawn = changing ? '' : state;
    const { width, height, top, size, picture } = stage;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = INK;
    // At the end the number stands on the summit.
    const foot = top + size * mix(0.95, -0.015, up);
    ctx.beginPath();
    slots.forEach((slot) => {
      const count = Math.max(slot.from.length, slot.to.length);
      const t = smooth(0, CHANGE, now - slot.since);
      const moving = t < 1;
      for (let i = 0; i < (moving ? count : slot.to.length); i += 1) {
        let [x, y, r] = slot.to[moving ? Math.floor(i * slot.to.length / count) : i];
        if (moving) {
          const [fromX, fromY] = slot.from[Math.floor(i * slot.from.length / count)];
          const swing = Math.sin(t * Math.PI) * size * 0.016;
          x = mix(fromX, x, t) + Math.cos(i * 2.4) * swing;
          y = mix(fromY, y, t) + Math.sin(i * 2.4) * swing;
        }
        x += slot.place;
        y += foot;
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, 6.3);
      }
    });
    ctx.fill();
    ctx.drawImage(picture, 0, 0, width, height);
  }

  function run(now) {
    draw(now);
    frame = requestAnimationFrame(run);
  }

  function start() {
    ending.classList.add('live');
    build();
    draw(performance.now());
    new MutationObserver(() => {
      setNumber(!calm);
      if (calm) {
        draw(performance.now());
      }
    }).observe(number, { childList: true, characterData: true, subtree: true });
    if (!calm) {
      new IntersectionObserver(([entry]) => {
        cancelAnimationFrame(frame);
        if (entry.isIntersecting) {
          frame = requestAnimationFrame(run);
        }
      }).observe(canvas);
    }
    let waiting;
    window.addEventListener('resize', () => {
      if (canvas.clientWidth === stage.width) {
        return;
      }
      clearTimeout(waiting);
      waiting = setTimeout(() => { build(); draw(performance.now()); }, 200);
    });
  }

  const load = (name) => {
    const image = new Image();
    image.src = `${base}${name}${small ? '-small' : ''}.webp`;
    return image.decode().then(() => image);
  };
  const font = document.fonts ? Promise.race([document.fonts.load(`600 40px ${FONT}`), new Promise((done) => setTimeout(done, 2500))]).catch(() => {}) : null;
  // An article is long and has no landscape at the top, so the pictures only load when the end comes near.
  new IntersectionObserver(([entry], observer) => {
    if (entry.isIntersecting) {
      observer.disconnect();
      Promise.all([load('mountain'), load('trees'), font]).then((ready) => { pictures = ready.slice(0, 2); start(); }).catch(() => {});
    }
  }, { rootMargin: '1500px' }).observe(ending);
}());
