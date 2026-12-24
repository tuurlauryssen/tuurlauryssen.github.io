/*
  File role: Draws the opening of the homepage and the stories page: a word (data-word)
  above a mountain lake (WebGL).
  Project relation: Used by index.html, blog.html and their Dutch versions on
  <canvas data-landscape>.
  The mountain, pines and clouds are detailed renders (assets/img/hero/, made with
  scripts/landscape/); this file layers them and adds everything that moves: clouds,
  mist, sunlight and water. The tagline is written on top of it by skier.js.
  The canvas is taller than the screen. As the reader scrolls, the picture slides up
  with the page, the word slides down in front of the mountain, behind the pines, and
  the lake fades into the page. Without WebGL a still picture is shown (style.css).
*/

(function () {
  const FRAGMENT = `precision highp float;
uniform vec2 R,L;uniform float T,S,O,M,E,K;uniform sampler2D X,P,F,C;
float hs(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*ns(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
float asp,hw,tall;
// everything above the waterline; p is in screen heights, 0,0 is the middle of the far shore
vec3 scene(vec2 p,float word){float y=max(p.y,0.);
 vec3 hor=vec3(.93,.97,1.);
 // the sky is the white of the page, with a breath of blue behind the mountain so that its snow stands out
 vec3 c=mix(vec3(1.),vec3(.62,.82,.95),exp(-pow(p.x/min(hw*.80,.72),2.))*exp(-pow((y-.20)/.20,2.)));
 // the word starts in the sky, just above the summit (at .42 of the mountain's scale z)
 float z=max(mix(.84,.96,tall),hw/1.18),base=.42*z+.012,wide=asp*mix(.58,.76,tall),th=min(wide*.172,K-base),tw=th/.172;
 vec2 w=vec2(p.x/tw+.5,(p.y-base+S)/th);
 // clouds, thinner right behind the word and the menu so that both stay readable
 vec2 e=abs(w-.5);float behind=max((1.-smoothstep(.46,.56,e.x))*(1.-smoothstep(.40,.74,e.y)),smoothstep(.67,.75,y));
 vec2 q=vec2(p.x/3.0+.5+T*.0042-M*.002,1.-y/.98);
 q+=(vec2(fb(p*2.4+T*.022),fb(p*2.4+9.-T*.018))-.47)*vec2(.018,.030);
 q.x=1.-abs(mod(q.x,2.)-1.);vec4 k=texture2D(C,q);float lum=dot(k.rgb,vec3(.3,.5,.2));vec3 white=mix(vec3(.80,.88,.95),vec3(1.),smoothstep(.24,.62,lum));c=mix(c,mix(white,vec3(1.),smoothstep(.34,.52,y)),smoothstep(.0,.72,k.a)*mix(.97,.42,behind));
 // the mountain, with cloud shadows sliding over it
 vec2 m=vec2((p.x+M*.004)/z,y/z/.46667);
 if(m.y<1.&&abs(m.x)<E){vec4 r=texture2D(P,vec2(m.x/E*.5+.5,1.-m.y));
  float sun=smoothstep(.34,.60,fb(vec2(m.x*2.6-T*.055,m.y*1.6+T*.012)));c=mix(c,r.rgb*mix(vec3(.60,.70,.86),vec3(1.12,1.10,1.06),sun),r.a);}
 // the word, in the --ink of style.css once graded, slides down in front of the mountain, behind the mist and the pines
 if(w.x>0.&&w.x<1.&&w.y>0.&&w.y<1.)c=mix(c,vec3(.035,.115,.235),max(texture2D(X,vec2(w.x,1.-w.y)).r,texture2D(X,vec2(w.x,1.-w.y)-L).g)*word);
 // morning mist over the far shore
 float mi=exp(-y*17.)*(.30+.95*fb(vec2(p.x*2.4+T*.060,y*10.-T*.022)))+exp(-pow((y-.075)*26.,2.))*.42*smoothstep(.40,.75,fb(vec2(p.x*1.7-T*.022,y*7.+3.)));
 c=mix(c,vec3(.95,.98,1.),clamp(mi,0.,1.)*.66);
 // pines on both banks, moving a little in the wind
 float ts=mix(.94,.74,tall),wd=.64*ts,wy=y/(.48*ts);if(wy<1.){float gust=.45+.9*ns(vec2(p.x*1.3-T*.35,T*.12));
  float sw=(sin(T*1.25+p.x*12.)+.40*sin(T*2.7+p.x*25.))*.0165*gust*pow(wy,1.4);
  float a=(p.x+sw+M*.030+hw+mix(.042,wd-hw+.055,tall))/wd,b=(hw-p.x-sw-M*.030+mix(.042,wd-hw+.055,tall))/wd;float u=a<b?a:b;
  if(u>0.&&u<.998){vec4 t=texture2D(F,vec2(a<b?u*.5:1.-u*.5,1.-wy));c=mix(c,t.rgb,t.a);}}
 return c;}
void main(){asp=R.x/R.y;hw=asp*.5;tall=step(asp,.8);vec2 p=vec2((gl_FragCoord.x-.5*R.x)/R.y,(gl_FragCoord.y-O)/R.y-.20);vec3 c;
 if(p.y>0.)c=scene(p,.98);
 else{float d=-p.y,z=1./(d+.030);vec2 w=vec2(p.x*z*1.9,z*3.6);
  float a=fb(w+vec2(T*.14,T*.62))-.47,b=fb(w*vec2(.30,.8)+vec2(9.-T*.05,T*.22))-.47,gust=smoothstep(.42,.70,fb(vec2(p.x*1.6+T*.03,d*9.)));
  float am=mix(.35,1.,gust);vec2 o=vec2(a*.040*am+b*.012,(a*.30+b*.22)*am*(d+.02));c=vec3(0.);
  for(int i=0;i<3;i++){float j=(float(i)-1.)*(.012+.055*d)*(.35+am);c+=scene(vec2(p.x+o.x*(d*3.+.05),max(d*1.75+o.y+j*.55,.0005)),.16);}
  c/=3.;c=mix(c*vec3(.84,.97,1.02),mix(vec3(.10,.34,.58),vec3(.46,.72,.92),smoothstep(.03,.20,d)),smoothstep(.0,.22,d)*.60+.10);
  c+=vec3(1.,.95,.82)*smoothstep(.20,.42,a)*am*.14*smoothstep(.0,.04,d);c=mix(c,vec3(.86,.94,.97),exp(-d*95.)*.42);
  // sunlight glittering on the ripples, most of all below the sun
  float path=.22+.78*exp(-pow((p.x-hw*.42+a*.10)/(hw*.34),2.));
  for(int i=0;i<2;i++){float n=float(i);vec2 g=vec2(p.x*z*(7.+4.*n)+a*.5,log(d+.03)*(24.+9.*n)-T*(.16+.10*n)),q=floor(g),f=fract(g)-.5;float r=hs(q+n*31.),l=pow(max(0.,sin(T*(1.6+2.2*r)+r*90.)),14.);
   c+=vec3(1.,.98,.90)*step(.62,hs(q+7.+n*13.))*l*exp(-dot(f*vec2(1.,2.1),f*vec2(1.,2.1))*11.)*path*(.35+.65*gust)*smoothstep(.004,.04,d)*smoothstep(.46,.22,d)*1.1;}}
 vec2 v=vec2(gl_FragCoord.x/R.x-.5,max(p.y-.23,-.5));c=pow(c,vec3(.92,.94,.95))*1.03;c*=1.-dot(v,v)*.30*smoothstep(.02,-.10,p.y);c+=(hs(gl_FragCoord.xy+fract(T))-.5)*.014;
 // around the bottom of the first screen the lake dissolves into the white page
 float end=-p.y-.13;if(end>-.04)c=mix(c,vec3(1.),smoothstep(.0,1.,(end+.03+(fb(vec2(p.x*1.8+T*.02,p.y*5.-T*.015))-.47)*.08*smoothstep(.18,.11,end))/.17));
 gl_FragColor=vec4(c,1.);}`;
  const SPEED = 0.8;
  const SWAY = 0.5;
  const DROP = 0.6; // the word is gone after scrolling this part of a screen
  const SCREENS = 1.12; // height of .stage in style.css, in screens (on the stories page a lower one)
  const STRETCH = 0.688; // the shader shows the word 4 / .688 times as wide as high, so this keeps the letters in shape
  const FONT = '600 400px "Schibsted Grotesk", Arial'; // the letters of the rest of the site
  const VERTEX = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  const clamp = (value) => Math.min(1, Math.max(0, value));
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function compile(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(shader));
    return shader;
  }

  // Draws the word white on black: the letters in the red channel, a pupil in the green one,
  // so that the shader can move it. INSPIRE starts with the i of the logo, which has an eye for a dot.
  // canvas.reach is how far its pupil can move.
  function wordCanvas(word) {
    const canvas = document.createElement('canvas');
    canvas.width = word ? 2048 : 1;
    canvas.height = word ? 512 : 1;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (word) {
      ctx.font = FONT;
      ctx.letterSpacing = '-8px';
      const cap = ctx.measureText('I').actualBoundingBoxAscent;
      const unit = cap / 55.2; // the logo is drawn in the units of favicon.svg
      const parts = word === 'INSPIRE' ? ['', word.slice(1)] : [word];
      const eye = unit * 32.5;
      const gap = unit * 5;
      const widths = parts.map((part) => (part ? ctx.measureText(part).width : 0));
      const box = ctx.measureText(word);
      const width = widths.reduce((sum, part) => sum + part, 0) + (parts.length - 1) * (eye + gap) + 8;
      // INSPIRE fills the canvas. Another word keeps the same proportions, a little smaller.
      const tall = Math.min((word === 'INSPIRE' ? 500 : 390) / box.actualBoundingBoxAscent, 2030 / width / STRETCH);
      const wide = Math.min(2030 / width, tall * STRETCH);
      ctx.setTransform(wide, 0, 0, tall, 1024 - width * wide / 2, 502);
      ctx.globalCompositeOperation = 'lighter';
      let x = 0;
      parts.forEach((part, i) => {
        if (i) {
          drawEye(ctx, x + eye / 2, unit);
          x += eye + gap;
        }
        ctx.fillStyle = '#f00';
        ctx.fillText(part, x, 0);
        x += widths[i];
      });
      canvas.reach = [3.2 * unit * wide / canvas.width, 3.2 * unit * tall / canvas.height];
    }
    return canvas;
  }

  function drawEye(ctx, x, unit) {
    ctx.save();
    ctx.translate(x - 32 * unit, -59.5 * unit);
    ctx.scale(unit, unit);
    ctx.lineWidth = 6.5;
    ctx.strokeStyle = '#f00';
    ctx.fillStyle = '#f00';
    ctx.beginPath();
    ctx.arc(32, 20.5, 13, 0, 7);
    ctx.stroke();
    ctx.fill(new Path2D('M28.5 40.5h7q1.8 0 2 1.8l2 14.5q.3 2.7-2.3 2.7H26.8q-2.6 0-2.3-2.7l2-14.5q.2-1.8 2-1.8Z'));
    ctx.fillStyle = '#0f0';
    ctx.beginPath();
    ctx.arc(32, 20.5, 5.6, 0, 7);
    ctx.fill();
    ctx.restore();
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = src;
    });
  }

  function start(canvas, [mountain, trees, clouds], extent) {
    const word = canvas.dataset.word || '';
    const opening = canvas.closest('.opening');
    const fail = () => document.documentElement.classList.add('no-landscape');
    const gl = canvas.getContext('webgl', { antialias: false });
    if (!gl) return fail();

    const program = gl.createProgram();
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return fail();
    gl.useProgram(program);
    gl.enable(gl.SCISSOR_TEST);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'a');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const uniform = {};
    ['R', 'K', 'M', 'T', 'S', 'O', 'E', 'L', 'X', 'P', 'F', 'C'].forEach((name) => { uniform[name] = gl.getUniformLocation(program, name); });
    gl.uniform1f(uniform.E, extent);
    const letters = wordCanvas(word);
    [['X', letters], ['P', mountain], ['F', trees], ['C', clouds]].forEach(([name, source], unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.uniform1i(uniform[name], unit);
    });

    // Swaps in the full-width mountain and pines.
    function widen([fullMountain, fullTrees], fullExtent) {
      [[1, fullMountain], [2, fullTrees]].forEach(([unit, source]) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      });
      gl.uniform1f(uniform.E, fullExtent);
      if (still) draw(0);
    }

    // 0 at the top of the page, 1 once the opening has been scrolled through.
    const scrolled = () => clamp(-opening.getBoundingClientRect().top / (canvas.clientHeight / SCREENS * DROP));
    let progress = scrolled();
    let drawn = 0;
    let quality = Math.min(window.devicePixelRatio || 1, 2);
    let sway = 0;
    let swayTarget = 0;
    let look = [0, 0]; // where the eye in the word looks
    let lookTarget = [0, 0];
    let pointed = -Infinity;
    let last = 0;
    let slow = 0;
    let frames = 0;
    let running = false;

    function resize() {
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * quality));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * quality));
      gl.viewport(0, 0, canvas.width, canvas.height);
      // R is one screen; O is the part of the lake that lies below it.
      const screen = canvas.height / SCREENS;
      gl.uniform2f(uniform.R, canvas.width, screen);
      gl.uniform1f(uniform.O, canvas.height - screen);
      // K is how high the word may reach: always below the menu, also on low screens.
      gl.uniform1f(uniform.K, Math.min(0.71, 0.80 - 64 / (canvas.clientHeight / SCREENS)));
      if (still) draw(0);
    }

    function draw(time) {
      // Follow the scroll softly, at the same speed on fast and slow devices.
      progress += (scrolled() - progress) * (still ? 1 : 1 - Math.exp((drawn - time) / 110));
      drawn = time;
      sway += (swayTarget - sway) * 0.02;
      gl.uniform1f(uniform.T, 20 + time / 1000 * SPEED);
      gl.uniform1f(uniform.S, progress * 0.66);
      gl.uniform1f(uniform.M, sway * SWAY);
      look = look.map((value, i) => value + (lookTarget[i] - value) * 0.14);
      if (letters.reach) gl.uniform2f(uniform.L, look[0] * letters.reach[0], look[1] * letters.reach[1]);
      // Only draw what is on screen, plus a margin for fast scrolling.
      const box = canvas.getBoundingClientRect();
      const ratio = canvas.height / box.height;
      const bottom = Math.max(0, Math.floor((box.bottom - window.innerHeight - 240) * ratio));
      const top = Math.min(canvas.height, Math.ceil((box.bottom + 240) * ratio));
      gl.scissor(0, bottom, canvas.width, Math.max(0, top - bottom));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function frame(time) {
      if (!running) return;
      // Lower the resolution when a device can't keep up, so motion stays smooth.
      if (last && time - last < 400) {
        slow += time - last;
        frames += 1;
        if (frames === 40) {
          if (slow / frames > 26 && quality > 0.55) {
            quality = Math.max(0.55, quality * 0.8);
            resize();
          }
          slow = 0;
          frames = 0;
        }
      }
      last = time;
      draw(time);
      window.requestAnimationFrame(frame);
    }

    window.addEventListener('resize', resize);
    canvas.addEventListener('webglcontextlost', () => { running = false; fail(); });
    resize();
    canvas.classList.add('is-ready');
    canvas.dispatchEvent(new CustomEvent('landscape:ready', { bubbles: true })); // starts skier.js

    if (still) {
      window.addEventListener('scroll', () => draw(0), { passive: true });
      return widen;
    }

    // The eye in the word follows the skier (skier.js), and the mouse or a finger when that moves.
    function lookAt(x, y) {
      const box = canvas.getBoundingClientRect();
      const dx = x - box.left - box.width * (box.width < box.height ? 0.16 : 0.25);
      const dy = y - box.top - box.height / SCREENS * 0.33;
      const far = Math.max(60, Math.hypot(dx, dy));
      lookTarget = [dx / far, dy / far];
    }
    window.addEventListener('pointermove', (event) => {
      swayTarget = event.clientX / window.innerWidth * 2 - 1;
      pointed = event.timeStamp;
      lookAt(event.clientX, event.clientY);
    }, { passive: true });
    document.addEventListener('landscape:look', (event) => {
      if (event.timeStamp - pointed > 1500) lookAt(event.detail.x, event.detail.y);
    });
    // Only animate while the canvas is on screen.
    new IntersectionObserver((entries) => {
      const visible = entries[entries.length - 1].isIntersecting;
      if (visible && !running) {
        running = true;
        last = 0;
        window.requestAnimationFrame(frame);
      } else if (!visible) {
        running = false;
      }
    }).observe(canvas);
    return widen;
  }

  const canvases = document.querySelectorAll('canvas[data-landscape]');
  if (!canvases.length) return;
  const fontReady = document.fonts && document.fonts.load
    ? Promise.race([document.fonts.load('600 100px "Schibsted Grotesk"'), new Promise((resolve) => setTimeout(resolve, 2500))])
    : Promise.resolve();
  // Upright phones load a narrower cut of the same mountain. The extents are half its width.
  const upright = window.matchMedia('(max-width: 760px) and (max-aspect-ratio: 3/4)');
  const load = (canvas, small) => Promise.all((small ? ['mountain-small.webp', 'trees-small.webp', 'clouds.webp'] : ['mountain.webp', 'trees.webp', 'clouds.webp'])
    .map((file) => loadImage(canvas.dataset.landscape + file)));
  canvases.forEach((canvas) => {
    const small = upright.matches;
    Promise.all([load(canvas, small), fontReady.catch(() => {})])
      .then(([images]) => {
        const widen = start(canvas, images, small ? 0.4333 : 1.2);
        if (!small || !widen) return;
        // Turned on its side, a phone needs the full width of the mountain.
        const turned = () => load(canvas, false).then((full) => widen(full, 1.2)).catch(() => {});
        if (upright.matches) upright.addEventListener('change', turned, { once: true });
        else turned();
      })
      .catch(() => document.documentElement.classList.add('no-landscape'));
  });
})();
