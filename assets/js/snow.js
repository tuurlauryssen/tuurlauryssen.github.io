/*
  File role: The tagline of the homepage opening. Snow falls out of the clouds and
  settles into the line above the lake; scrolling lets the wind take it away.
  Project relation: Used by index.html and nl/index.html on <canvas data-snow>, which
  lies over the picture of landscape.js and starts when that one is ready. The text
  comes from the paragraph next to it, so it follows components/home-content(.nl).js.
  With reduced motion the finished line is shown; without WebGL the plain text is.
*/

(function () {
  // The same picture as in landscape.js: .stage is 1.28 screens tall and the
  // waterline lies at 73% of a screen.
  const SCREENS = 1.28;
  const WATER = 0.73;
  const FALL = 2300; // milliseconds in which the flakes leave the clouds
  const SWEEP = 1300; // of which this much goes from the first letter to the last
  const END = FALL + 1200;
  const LEAVE = [0.05, 0.17]; // the wind takes the words in this part of a screen of scrolling
  const SNOW = '#fffdf8';

  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const random = (from, to) => from + Math.random() * (to - from);
  const smooth = (from, to, value) => {
    const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
    return t * t * (3 - 2 * t);
  };

  // A soft round puff of snow, drawn once and stamped many times.
  function createPuff() {
    const puff = document.createElement('canvas');
    puff.width = 64;
    puff.height = 64;
    const pen = puff.getContext('2d');
    const glow = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
    glow.addColorStop(0, 'rgba(255,253,248,1)');
    glow.addColorStop(0.35, 'rgba(255,253,248,.75)');
    glow.addColorStop(1, 'rgba(255,253,248,0)');
    pen.fillStyle = glow;
    pen.fillRect(0, 0, 64, 64);
    return puff;
  }

  // Measures the picture, draws the line once and finds out where its letters are.
  function createStage(canvas, text) {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const narrow = width / height < 0.8;
    const water = height * WATER;
    const words = document.createElement('canvas');
    const pen = words.getContext('2d', { willReadFrequently: true });
    pen.font = '600 100px "Schibsted Grotesk", Arial';
    pen.letterSpacing = '-3px';
    const size = 100 * Math.min(narrow ? width * 0.88 : width * 0.58, height * 1.05) / pen.measureText(text).width;
    words.width = Math.round(width * scale);
    words.height = Math.ceil(size * 1.4 * scale);
    pen.scale(scale, scale);
    pen.font = `600 ${size}px "Schibsted Grotesk", Arial`;
    pen.letterSpacing = `${-size * 0.03}px`;
    pen.textAlign = 'center';
    pen.fillStyle = SNOW;
    pen.fillText(text, width / 2, size);

    const top = water - size;
    const left = width / 2 - pen.measureText(text).width / 2;
    const ink = pen.getImageData(0, 0, words.width, words.height).data;
    const gap = Math.max(1.5, size / 34);
    const flakes = [];
    for (let y = 0; y < size * 1.38; y += gap) {
      for (let x = 0; x < width; x += gap) {
        const row = Math.min(words.height - 1, Math.round(y * scale));
        const column = Math.min(words.width - 1, Math.round(x * scale));
        if (ink[(row * words.width + column) * 4 + 3] > 120) {
          flakes.push({ homeX: x + random(-0.3, 0.3) * gap, homeY: top + y + random(-0.3, 0.3) * gap, r: gap * random(0.42, 0.74), seed: random(0, 6.28), rest: 0 });
        }
      }
    }

    return {
      width, height, scale, narrow, water, size, words, top, flakes,
      from: left - size * 0.6,
      to: width - left + size * 0.6,
    };
  }

  // Every flake starts somewhere above its place in a letter; the line fills from left to right.
  function dropFlakes(stage, time) {
    const { size, top, height, width } = stage;
    stage.flakes.forEach((flake) => {
      flake.from = flake.homeX / width * SWEEP + random(0, FALL - SWEEP);
      flake.home = flake.from + random(450, 900);
      if (flake.home + 1300 < time) {
        Object.assign(flake, { x: flake.homeX, y: flake.homeY, vx: 0, vy: 0, rest: 1 });
      } else {
        Object.assign(flake, { x: flake.homeX + random(-1.6, 0.8) * size, y: top - random(0.10, 0.42) * height, vx: random(0, 1), vy: random(1, 3), rest: 0 });
      }
    });
  }

  function start(canvas) {
    const opening = canvas.closest('.opening');
    const text = opening.querySelector('p').textContent.trim();
    const ctx = canvas.getContext('2d');
    const puff = createPuff();
    const pointer = { x: -999, y: -999 };
    let stage;
    let snowfall = [];
    let settled = null; // a picture of the finished line, so that it costs nothing to show
    let time = still ? 60000 : 0;
    let before = 0;
    let scroll = 0;
    let running = false;

    const stamp = (x, y, r, alpha) => {
      ctx.globalAlpha = alpha;
      ctx.drawImage(puff, x - r, y - r, r * 2, r * 2);
    };
    // In screens, like the scroll positions in landscape.js.
    const scrolled = () => Math.max(0, -opening.getBoundingClientRect().top / canvas.clientHeight);

    function resize() {
      if (!canvas.clientWidth || (stage && stage.width === canvas.clientWidth && stage.height === canvas.clientHeight)) return;
      stage = createStage(canvas, text);
      canvas.width = Math.round(stage.width * stage.scale);
      canvas.height = Math.round(stage.height * stage.scale);
      settled = null;
      dropFlakes(stage, time);
      snowfall = Array.from({ length: stage.narrow ? 30 : 60 }, () => {
        const near = Math.pow(Math.random(), 2.4);
        return { x: random(0, stage.width), y: random(0, stage.height), near, r: 1.3 + near * 5.5, seed: random(0, 6.28) };
      });
      if (still) draw(0, 1);
    }

    function moveFlake(flake, step) {
      if (time < flake.from) return;
      const dx = flake.x - pointer.x;
      const dy = flake.y - pointer.y;
      const away = Math.hypot(dx, dy);
      if (away < stage.size * 0.7) {
        flake.vx += dx / (away + 1) * 1.3 * step;
        flake.vy += (dy / (away + 1) * 1.3 - 0.5) * step;
      }
      let slow = 0.965;
      if (time > flake.home) {
        const pull = 0.011 * smooth(0, 900, time - flake.home);
        flake.vx += (flake.homeX - flake.x) * pull * step;
        flake.vy += (flake.homeY - flake.y) * pull * step;
        slow = 0.87;
      } else {
        flake.vy += 0.16 * step;
        if (flake.y > stage.water) {
          flake.y = stage.water;
          flake.vy = 0;
        }
      }
      flake.vx *= Math.pow(slow, step);
      flake.vy *= Math.pow(slow, step);
      flake.x += flake.vx * step;
      flake.y += flake.vy * step;
      flake.rest = 1 - smooth(1, 14, Math.hypot(flake.homeX - flake.x, flake.homeY - flake.y));
    }

    const paintWords = (pen, alpha) => {
      if (alpha <= 0.005) return;
      pen.globalAlpha = alpha;
      pen.drawImage(stage.words, 0, stage.top, stage.width, stage.words.height / stage.scale);
    };

    function drawLine(step, gone, now) {
      const { flakes, size, width, water, top } = stage;
      const touched = pointer.x > -900 && Math.abs(pointer.y - water + size * 0.4) < size * 1.6;
      if (settled && touched) settled = null;
      if (!settled) {
        let resting = 0;
        flakes.forEach((flake) => {
          if (still) Object.assign(flake, { x: flake.homeX, y: flake.homeY, rest: 1 });
          else moveFlake(flake, step);
          resting += flake.rest;
        });
        stage.landed = smooth(0.45, 0.97, resting / flakes.length);
        if (!touched && time > END + 1500 && resting / flakes.length > 0.9995) {
          settled = document.createElement('canvas');
          settled.width = canvas.width;
          settled.height = Math.ceil(size * 1.6 * stage.scale);
          const pen = settled.getContext('2d');
          pen.setTransform(stage.scale, 0, 0, stage.scale, 0, -(top - size * 0.1) * stage.scale);
          paintWords(pen, 0.72);
          pen.globalAlpha = 1;
          pen.fillStyle = SNOW;
          flakes.forEach((flake) => pen.fillRect(flake.x - flake.r, flake.y - flake.r, flake.r * 2, flake.r * 2));
        }
      }
      if (gone >= 1) return;
      if (settled && gone <= 0) {
        ctx.globalAlpha = 1;
        ctx.drawImage(settled, 0, top - size * 0.1, width, settled.height / stage.scale);
        return;
      }
      // While the reader scrolls, the wind carries the flakes off to the right.
      paintWords(ctx, 0.72 * stage.landed * Math.pow(1 - gone, 3));
      ctx.fillStyle = SNOW;
      ctx.globalAlpha = 1 - gone * gone;
      flakes.forEach((flake) => {
        if (time < flake.from) return;
        const blown = gone * (0.35 + 0.65 * Math.abs(Math.sin(flake.seed * 7)));
        const x = flake.x + blown * blown * width * 0.22;
        const y = flake.y - blown * size * (0.6 + Math.sin(flake.seed + blown * 5 + now / 900) * 0.9);
        ctx.fillRect(x - flake.r, y - flake.r, flake.r * 2, flake.r * 2);
      });
    }

    // A line of snow on the ice, so that the words stand on something.
    function drawShore(gone) {
      const { from, to, water } = stage;
      const alpha = 0.8 * smooth(FALL * 0.5, END, time) * (1 - gone);
      if (alpha <= 0.01) return;
      const glow = ctx.createLinearGradient(from, 0, to, 0);
      glow.addColorStop(0, 'rgba(255,253,248,0)');
      glow.addColorStop(0.12, 'rgba(255,253,248,.55)');
      glow.addColorStop(0.9, 'rgba(255,253,248,.55)');
      glow.addColorStop(1, 'rgba(255,253,248,0)');
      ctx.globalAlpha = alpha;
      ctx.fillStyle = glow;
      ctx.fillRect(from, water - 0.6, to - from, 2);
    }

    function draw(now, step) {
      scroll += (scrolled() - scroll) * (still ? 1 : 1 - Math.exp(-step * 16.7 / 90));
      const gone = smooth(LEAVE[0], LEAVE[1], scroll);
      ctx.setTransform(stage.scale, 0, 0, stage.scale, 0, 0);
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, stage.width, stage.height);
      drawShore(gone);
      drawLine(step, gone, now);
      if (still) return;
      // A little snow keeps falling all the time; it melts into the lake.
      const strength = 0.6 * smooth(0, 1200, time);
      if (strength > 0.01) {
        snowfall.forEach((flake) => {
          flake.y += (0.55 + flake.near * 1.9) * step;
          flake.x = (flake.x + Math.sin(now / 1300 + flake.seed) * 0.35 * (0.5 + flake.near) * step + stage.width) % stage.width;
          const melt = stage.water + flake.near * (stage.height - stage.water) * 1.3;
          if (flake.y > stage.height + 9) {
            flake.y = -9;
            flake.x = random(0, stage.width);
          }
          stamp(flake.x, flake.y, flake.r, strength * (0.85 - flake.near * 0.35) * (1 - smooth(melt - 12, melt + 4, flake.y)));
        });
      }
    }

    function frame(now) {
      if (!running) return;
      const passed = before ? Math.min(250, now - before) : 16.7;
      before = now;
      // Wait for the reader when the page opens further down.
      if (time > 0 || scrolled() < LEAVE[0]) time += passed;
      draw(now, Math.min(4, Math.max(0.1, passed / 16.7)));
      window.requestAnimationFrame(frame);
    }

    resize();
    canvas.classList.add('is-ready');
    window.addEventListener('resize', resize);
    if (still) {
      window.addEventListener('scroll', () => draw(0, 1), { passive: true });
      return;
    }

    // The words scatter under the mouse, or under a tap.
    const point = (event) => {
      const box = canvas.getBoundingClientRect();
      pointer.x = event.clientX - box.left;
      pointer.y = event.clientY - box.top;
    };
    const leave = () => {
      pointer.x = -999;
      pointer.y = -999;
    };
    opening.addEventListener('pointermove', point, { passive: true });
    opening.addEventListener('pointerdown', point, { passive: true });
    opening.addEventListener('pointerleave', leave);
    window.addEventListener('pointercancel', leave);
    window.addEventListener('pointerup', (event) => { if (event.pointerType !== 'mouse') leave(); });

    // Only animate while the picture is on screen.
    new IntersectionObserver((entries) => {
      const visible = entries[entries.length - 1].isIntersecting;
      if (visible && !running) {
        running = true;
        before = 0;
        window.requestAnimationFrame(frame);
      } else if (!visible) {
        running = false;
      }
    }).observe(canvas);
  }

  document.querySelectorAll('canvas[data-snow]').forEach((canvas) => {
    canvas.closest('.opening').addEventListener('landscape:ready', () => {
      const font = document.fonts && document.fonts.load
        ? Promise.race([document.fonts.load('600 100px "Schibsted Grotesk"'), new Promise((resolve) => setTimeout(resolve, 2500))])
        : Promise.resolve();
      font.catch(() => {}).then(() => start(canvas));
    }, { once: true });
  });
})();
