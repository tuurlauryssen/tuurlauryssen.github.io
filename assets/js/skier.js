/*
  File role: The tagline of the homepage opening. A skier comes down the summit and
  writes the line in powder along the far shore; scrolling lets the wind take it away.
  Project relation: Used by index.html and nl/index.html on <canvas data-skier>, which
  lies over the picture of landscape.js and starts when that one is ready. The text
  comes from the paragraph next to it, so it follows components/home-content(.nl).js.
  With reduced motion the finished line is shown; without WebGL the plain text is.
*/

(function () {
  // The same picture as in landscape.js: .stage is 1.12 screens tall and the
  // waterline lies at 80% of a screen.
  const SCREENS = 1.12;
  const WATER = 0.80;
  const WAIT = 300; // milliseconds in which only the landscape is there
  const DOWN = 1700; // milliseconds from the summit to the lake
  const ACROSS = 1600; // and along the words
  const END = DOWN + ACROSS;
  const BIRDS = 30000; // the birds come back after this time
  const CROSSING = 16000; // and need this long to cross the picture
  const LEAVE = [0.05, 0.24]; // the wind takes the words in this part of a screen of scrolling
  const SNOW = '#fff';
  const INK = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim(); // from style.css
  const JACKET = '#d8412f';

  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const random = (from, to) => from + Math.random() * (to - from);
  const mix = (from, to, t) => from + (to - from) * t;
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
    glow.addColorStop(0, 'rgba(255,255,255,1)');
    glow.addColorStop(0.35, 'rgba(255,255,255,.75)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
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
    const size = 100 * Math.min(narrow ? width * 0.79 : width * 0.46, height * 0.85) / pen.measureText(text).width;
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
      summit: { x: width * (narrow ? 0.515 : 0.507), y: water - height * (narrow ? 0.385 : 0.35) },
    };
  }

  // Where the skis are: a few turns down the mountain, then along the waterline.
  function position(stage, time) {
    const { width, water, size, narrow, summit, from, to } = stage;
    if (time < DOWN) {
      const t = Math.max(0, time / DOWN);
      const e = t * t * (1.7 - 0.7 * t);
      const turn = Math.sin(e * 6.2832 * 3.5) * width * (narrow ? 0.05 : 0.026) * Math.sin(Math.min(1, e * 1.2) * 2.827);
      return [summit.x + (from - summit.x) * Math.pow(e, 2.3) + turn, mix(summit.y, water, e), 0.3 + 0.7 * Math.pow(e, 1.6)];
    }
    const t = (time - DOWN) / ACROSS;
    return [mix(from, to, t), water - Math.abs(Math.sin(t * 9.4248)) * size * 0.05, 1];
  }

  // Every flake is thrown up when the skis pass its letter, and then falls into place.
  function throwFlakes(stage, time) {
    const { size, from, to } = stage;
    stage.flakes.forEach((flake) => {
      const met = DOWN + (flake.homeX - from) / (to - from) * ACROSS;
      const [x, y] = position(stage, met);
      flake.from = met + random(0, 160);
      flake.home = met + random(300, 1200);
      if (flake.home + 900 < time) {
        Object.assign(flake, { x: flake.homeX, y: flake.homeY, vx: 0, vy: 0, rest: 1 });
      } else {
        Object.assign(flake, { x: x - random(0, size * 0.3), y: y - random(0, size * 0.12), vx: random(-0.8, 1.8), vy: -Math.pow(Math.random(), 0.7) * size * 0.075, rest: 0 });
      }
    });
  }

  function drawSkier(ctx, stage, x, y, scale, { side, lean, crouch, now }) {
    // Phones get a bigger skier, or nobody would see one.
    const high = stage.size * 0.74 * scale * (stage.narrow ? 1.5 : 1);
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
    line(JACKET, 0.21, [-0.12, -0.47 + down], [0.10 + down * 0.5, -0.71 + down * 1.3]);
    line(JACKET, 0.09, [0.08, -0.67 + down], [0.23, -0.50 + down]);
    line(SNOW, 0.055, [0.10, -0.79 + down * 1.3], [-0.12, -0.83 + flutter + down], [-0.32, -0.78 - flutter * 1.6 + down]); // scarf
    ctx.fillStyle = '#f2c9a4';
    ctx.beginPath();
    ctx.arc(0.19 + down * 0.5, -0.90 + down * 1.3, 0.105, 0, 6.3);
    ctx.fill();
    ctx.fillStyle = JACKET; // hat
    ctx.beginPath();
    ctx.arc(0.185 + down * 0.5, -0.915 + down * 1.3, 0.12, 2.9, 6.1);
    ctx.fill();
    line(INK, 0.05, [0.20 + down * 0.5, -0.90 + down * 1.3], [0.29 + down * 0.5, -0.89 + down * 1.3]); // goggles
    ctx.restore();
  }

  function start(canvas) {
    const opening = canvas.closest('.opening');
    const text = opening.querySelector('p').textContent.trim();
    const ctx = canvas.getContext('2d');
    const puff = createPuff();
    const pointer = { x: -999, y: -999 };
    let stage;
    let powder = []; // thrown up by the skis
    let snowfall = [];
    // A few birds, crossing the valley in a loose line every now and then.
    const flock = Array.from({ length: 6 }, (_, i) => ({ back: i * 1.5 + random(0, 0.7), up: Math.abs(i - 1.6) * 0.55 + random(-0.2, 0.2), beat: random(0, 6.28), size: random(0.8, 1.15) }));
    let settled = null; // a picture of the finished line, so that it costs nothing to show
    let time = still ? 60000 : -WAIT;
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
      powder = [];
      throwFlakes(stage, time);
      snowfall = Array.from({ length: stage.narrow ? 16 : 30 }, () => {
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
        const pull = 0.007 * smooth(0, 900, time - flake.home);
        flake.vx += (flake.homeX - flake.x) * pull * step;
        flake.vy += (flake.homeY - flake.y) * pull * step;
        slow = 0.87;
      } else {
        flake.vy += 0.10 * step;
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

    function drawTrack(gone) {
      const alpha = 0.85 * (1 - smooth(END, END + 3500, time)) * (1 - gone);
      if (alpha <= 0.01) return;
      ctx.strokeStyle = SNOW;
      ctx.lineCap = 'round';
      ctx.globalAlpha = alpha;
      let [fromX, fromY] = position(stage, 0);
      for (let t = 40; t < Math.min(time, DOWN); t += 40) {
        const [x, y, scale] = position(stage, t);
        ctx.lineWidth = Math.max(0.8, 2.6 * scale);
        ctx.beginPath();
        ctx.moveTo(fromX, fromY);
        ctx.lineTo(x, y);
        ctx.stroke();
        fromX = x;
        fromY = y;
      }
    }

    // The line left on the ice, so that the words stand on something.
    function drawShore(gone) {
      const { from, to, water } = stage;
      const until = Math.min(to, position(stage, Math.max(DOWN, time))[0]);
      const alpha = 0.8 * smooth(DOWN, DOWN + 300, time) * (1 - gone);
      if (until <= from || alpha <= 0.01) return;
      const glow = ctx.createLinearGradient(from, 0, until, 0);
      glow.addColorStop(0, 'rgba(255,255,255,0)');
      glow.addColorStop(0.12, 'rgba(255,255,255,.55)');
      glow.addColorStop(0.9, 'rgba(255,255,255,.55)');
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = alpha;
      ctx.fillStyle = glow;
      ctx.fillRect(from, water - 0.6, until - from, 2);
    }

    function drawRide(step, now) {
      const { size, water } = stage;
      const [x, y, scale] = position(stage, time);
      const [lastX, lastY] = position(stage, Math.max(0, time - 40));
      const heading = Math.atan2(y - lastY, x - lastX);
      const box = canvas.getBoundingClientRect();
      document.dispatchEvent(new CustomEvent('landscape:look', { detail: { x: box.left + x, y: box.top + y } })); // INSPIRE watches the skier
      if (x < stage.width + size) {
        for (let i = Math.max(1, Math.round(2.5 * step)); i > 0; i -= 1) {
          powder.push({ x: x - Math.cos(heading) * size * 0.1 * scale, y, vx: (-Math.cos(heading) * random(0, 2.4) + random(-0.5, 0.5)) * scale, vy: -random(0.4, 2.2) * scale, r: random(2, 6) * scale, born: time, floor: Math.max(y, water) + 2 });
        }
        drawSkier(ctx, stage, x, y, scale, {
          side: x >= lastX ? 1 : -1,
          lean: Math.min(0.5, Math.abs(Math.sin(heading)) * 0.45) * (y >= lastY ? 1 : -1),
          crouch: 0.4 + 0.4 * Math.sin(time / 210),
          now,
        });
      }
    }

    function drawBird(x, y, wing, beat) {
      const lift = Math.sin(beat) * 0.55 + 0.12;
      const tip = y - lift * wing;
      const bend = y - lift * wing * 0.9 - wing * 0.2;
      // Two pointed wings with a small body between them.
      ctx.beginPath();
      ctx.moveTo(x - wing, tip);
      ctx.quadraticCurveTo(x - wing * 0.42, bend, x, y - wing * 0.05);
      ctx.quadraticCurveTo(x + wing * 0.42, bend, x + wing, tip);
      ctx.quadraticCurveTo(x + wing * 0.36, bend + wing * 0.30, x, y + wing * 0.16);
      ctx.quadraticCurveTo(x - wing * 0.36, bend + wing * 0.30, x - wing, tip);
      ctx.fill();
    }

    function drawBirds(now) {
      const t = (time - END * 0.75) % BIRDS / CROSSING;
      if (time < END * 0.75 || t > 1) return;
      const { width, height, water, narrow } = stage;
      const wing = Math.max(6, Math.min(height * 0.0115, 13));
      const spread = wing * 3.4;
      ctx.fillStyle = INK;
      flock.forEach((bird) => {
        const x = mix(-spread, width + spread * 11, t) - bird.back * spread;
        const y = water - height * ((narrow ? 0.12 : 0.15) + 0.07 * t) - bird.up * spread + Math.sin(now / 1500 + bird.beat) * wing * 0.6;
        // Some wing beats, then a glide.
        const glide = smooth(0.1, 0.6, Math.sin(now / 1900 + bird.beat));
        const beat = mix(now / 135 + bird.beat, 0.35, glide > 0.98 ? 1 : 0);
        const size = wing * bird.size;
        ctx.globalAlpha = 0.88;
        drawBird(x, y, size, beat);
        ctx.globalAlpha = 0.22;
        drawBird(x, 2 * water - y, size, beat + Math.PI);
      });
    }

    function draw(now, step) {
      scroll += (scrolled() - scroll) * (still ? 1 : 1 - Math.exp(-step * 16.7 / 90));
      const gone = smooth(LEAVE[0], LEAVE[1], scroll);
      ctx.setTransform(stage.scale, 0, 0, stage.scale, 0, 0);
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, stage.width, stage.height);
      drawTrack(gone);
      drawShore(gone);
      drawLine(step, gone, now);
      if (still) return;
      drawBirds(now);
      if (time > 0 && time < END + 1600) drawRide(step, now);
      powder = powder.filter((part) => time - part.born < 900);
      powder.forEach((part) => {
        const age = (time - part.born) / 900;
        part.vy += 0.11 * step;
        part.x += part.vx * step;
        part.y = Math.min(part.floor, part.y + part.vy * step);
        stamp(part.x, part.y, part.r * (0.6 + age), 0.45 * (1 - age));
      });
      // Afterwards a little snow keeps falling; it melts into the lake.
      const strength = 0.5 * smooth(END, END + 2000, time);
      if (strength > 0.01) {
        snowfall.forEach((flake) => {
          flake.y += (0.3 + flake.near * 0.9) * step;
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
      // Wait at the summit when the page opens further down.
      if (time > -WAIT || scrolled() < LEAVE[0]) time += passed;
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

  document.querySelectorAll('canvas[data-skier]').forEach((canvas) => {
    canvas.closest('.opening').addEventListener('landscape:ready', () => {
      const font = document.fonts && document.fonts.load
        ? Promise.race([document.fonts.load('600 100px "Schibsted Grotesk"'), new Promise((resolve) => setTimeout(resolve, 2500))])
        : Promise.resolve();
      font.catch(() => {}).then(() => start(canvas));
    }, { once: true });
  });
})();
