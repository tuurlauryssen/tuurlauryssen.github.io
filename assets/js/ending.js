/*
  File role: The end of the homepage. The mountain from the opening comes back in dots,
  and the attention counter rises from behind it, the way INSPIRE sinks at the top.
  Now and then a skier comes down.
  Project relation: Loaded by index.html and nl/index.html after dots.js.
  The number comes from home.js, the pictures are the ones landscape.js already loaded.
  Without this script the number is shown as normal text on the black ground.
*/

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
  const INK = '#111';
  const RED = '#d8412f';
  const FONT = '"Schibsted Grotesk", "Helvetica Neue", Arial, sans-serif';
  const PEAK = { x: small ? 0.525 : 0.509, y: 0.093 }; // where the summit is in the picture of the mountain
  const CHANGE = 320; // milliseconds for one digit to become the next
  const RIDE = 5200; // the skier, from the summit until out of sight
  const REST = 16000; // and how long until the next ride

  let pictures = null;
  let stage = null;
  let slots = []; // one per character: the dots it had, the dots it gets, and since when
  let shown = '';
  let ride = -1;
  let nextRide = 0;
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
    const size = Math.min((stage.top - Math.max(14, stage.height * 0.035)) / 0.665, stage.width * 0.90 / Math.max(total, 1.24));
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

  // Comes up while the end of the page scrolls into view.
  function risen() {
    if (calm) {
      return 1;
    }
    const box = ending.getBoundingClientRect();
    return smooth(0.42, 0.97, (window.innerHeight - box.top) / Math.min(box.height, window.innerHeight * 1.15));
  }

  // Down the left flank, along the edge of the forest and out on the right.
  function skiAt(t) {
    const { width, height, top } = stage;
    const base = height * 0.90;
    if (t < 0.52) {
      const e = Math.pow(t / 0.52, 1.35);
      const turn = Math.sin(e * 6.2832 * 3) * width * 0.028 * Math.sin(Math.min(1, e * 1.15) * 2.8);
      return [width * (0.5 - 0.17 * e * e) + turn, mix(top + 3, base, e), 0.68 + 0.32 * e];
    }
    const e = (t - 0.52) / 0.48;
    return [mix(width * 0.33, width * 1.08, e * (0.75 + 0.25 * e)), base - Math.abs(Math.sin(e * 9.4)) * height * 0.012, 1];
  }

  function drawSkier(x, y, high, { side, lean, crouch, now }) {
    const down = crouch * 0.12;
    const flutter = Math.sin(now / 70) * 0.04;
    const line = (color, wide, ...points) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = wide;
      ctx.beginPath();
      points.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)));
      ctx.stroke();
    };
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.translate(x, y);
    ctx.scale(side * high, high);
    ctx.rotate(lean);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    line('#fff3dc', 0.05, [-0.52, 0], [0.50, 0], [0.61, -0.07]); // skis
    line('#9db0d3', 0.15, [-0.03, -0.05], [0.14 + down * 0.4, -0.27 + down * 0.4], [-0.13, -0.42 + down]); // legs
    line('#dfe6f2', 0.03, [0.23, -0.52 + down], [-0.32, -0.20]); // pole
    line(RED, 0.21, [-0.12, -0.47 + down], [0.10 + down * 0.5, -0.71 + down * 1.3]);
    line(RED, 0.09, [0.08, -0.67 + down], [0.23, -0.50 + down]);
    line('#fffdf8', 0.055, [0.10, -0.79 + down * 1.3], [-0.12, -0.83 + flutter + down], [-0.32, -0.78 - flutter * 1.6 + down]); // scarf
    ctx.fillStyle = '#f2c9a4';
    ctx.beginPath();
    ctx.arc(0.19 + down * 0.5, -0.90 + down * 1.3, 0.105, 0, 6.3);
    ctx.fill();
    ctx.fillStyle = RED; // hat
    ctx.beginPath();
    ctx.arc(0.185 + down * 0.5, -0.915 + down * 1.3, 0.12, 2.9, 6.1);
    ctx.fill();
    line('#141a26', 0.05, [0.20 + down * 0.5, -0.90 + down * 1.3], [0.29 + down * 0.5, -0.89 + down * 1.3]); // goggles
    ctx.restore();
  }

  function drawRide(now) {
    const t = (now - ride) / RIDE;
    const [x, y, scale] = skiAt(t);
    const [lastX, lastY] = skiAt(Math.max(0, t - 0.01));
    ctx.strokeStyle = '#fff';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let k = Math.max(0, t - 0.5); k < t; k += 0.006) {
      ctx.lineTo(...skiAt(k).slice(0, 2));
    }
    ctx.lineTo(x, y);
    ctx.stroke();
    drawSkier(x, y, Math.max(38, Math.min(stage.height * 0.118, 74)) * scale, {
      side: x >= lastX ? 1 : -1,
      lean: Math.min(0.5, Math.abs(y - lastY) / (Math.hypot(x - lastX, y - lastY) + 0.01) * 0.45),
      crouch: 0.4 + 0.4 * Math.sin(now / 210),
      now,
    });
  }

  function draw(now) {
    const up = risen();
    const riding = ride >= 0;
    const changing = slots.some((slot) => now - slot.since < CHANGE);
    const state = `${up.toFixed(4)}${shown}`;
    if (state === drawn && !riding && !changing) {
      return;
    }
    drawn = riding || changing ? '' : state;
    const { width, height, top, size, picture } = stage;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = INK;
    // At the top the summit just covers the foot of the number.
    const foot = top + size * mix(0.95, 0.055, up);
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
    if (riding) {
      drawRide(now);
    }
  }

  function run(now) {
    if (ride < 0 && now > nextRide && risen() > 0.98) {
      ride = now;
    }
    if (ride >= 0 && now - ride > RIDE) {
      ride = -1;
      nextRide = now + REST;
    }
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
        } else {
          ride = -1;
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
  Promise.all([load('mountain'), load('trees'), font]).then((ready) => { pictures = ready.slice(0, 2); start(); }).catch(() => {});
}());
