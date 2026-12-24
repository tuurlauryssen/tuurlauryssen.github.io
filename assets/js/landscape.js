/*
  File role: Draws the homepage opening: INSPIRE above a mountain lake (WebGL).
  Project relation: Used by index.html and nl/index.html on <canvas data-landscape>.
  The mountain, pines and clouds are detailed renders (assets/img/hero/, made with
  scripts/landscape/); this file layers them and adds everything that moves: clouds,
  mist, sunlight, water and the tagline, which gathers itself out of the ripples.
  The canvas is taller than the screen. As the reader scrolls, the picture slides up
  with the page, the word slides down in front of the mountain, behind the pines, and
  the lake fades into the page. Without WebGL a still picture is shown (style.css).
*/

(function () {
  const FRAGMENT = `precision highp float;
uniform vec2 R;uniform float T,S,O,M,E,K;uniform vec3 D;uniform float A,H;uniform sampler2D G;uniform sampler2D X,P,F,C;
float hs(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*ns(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
float asp,hw,tall;
// everything above the waterline; p is in screen heights, 0,0 is the middle of the far shore
vec3 scene(vec2 p,float word){float y=max(p.y,0.);
 vec3 hor=mix(vec3(.68,.61,.68),vec3(1.,.75,.57),smoothstep(-hw*1.2,hw,p.x));
 vec3 c=mix(hor,vec3(.15,.28,.48),pow(clamp(y/.70,0.,1.),.55));
 float glow=distance(p*vec2(1.,1.5),vec2(hw*.92,.10));c+=vec3(.40,.20,.07)*exp(-glow*3.6);
 // the word starts in the sky, just above the summit (at .42 of the mountain's scale z)
 float z=max(mix(.84,.96,tall),hw/1.18),base=.42*z-.010,th=min(asp*.92*mix(.200,.335,tall),K-base),tw=min(asp*.92,th/.185);
 vec2 w=vec2(p.x/tw+.5,(p.y-base+S)/th);
 // clouds, thinner right behind the word and the menu so that both stay readable
 vec2 e=abs(w-.5);float behind=max((1.-smoothstep(.46,.56,e.x))*(1.-smoothstep(.40,.74,e.y)),smoothstep(.60,.68,y));
 vec2 q=vec2(p.x/3.0+.5+T*.0016-M*.002,1.-y/.98);
 q+=(vec2(fb(p*2.4+T*.022),fb(p*2.4+9.-T*.018))-.47)*vec2(.018,.030);
 q.x=1.-abs(mod(q.x,2.)-1.);vec4 k=texture2D(C,q);float lum=dot(k.rgb,vec3(.3,.5,.2));vec3 white=mix(vec3(.50,.56,.68),vec3(1.,.995,.98),smoothstep(.22,.74,lum));c=mix(c,white*mix(1.,.84,smoothstep(.54,.72,y)),smoothstep(.0,.72,k.a)*mix(.97,.42,behind));
 // the mountain, with cloud shadows sliding over it
 vec2 m=vec2((p.x+M*.004)/z,y/z/.46667);
 if(m.y<1.&&abs(m.x)<E){vec4 r=texture2D(P,vec2(m.x/E*.5+.5,1.-m.y));
  float sun=smoothstep(.34,.60,fb(vec2(m.x*2.6-T*.020,m.y*1.6+T*.005)));c=mix(c,r.rgb*mix(vec3(.60,.65,.78),vec3(1.10,1.07,1.03),sun),r.a);}
 // the word slides down in front of the mountain, behind the mist and the pines
 if(w.x>0.&&w.x<1.&&w.y>0.&&w.y<1.)c=mix(c,vec3(1.,.985,.955),texture2D(X,vec2(w.x,1.-w.y)).r*word);
 // morning mist over the far shore
 float mi=exp(-y*17.)*(.30+.95*fb(vec2(p.x*2.4+T*.030,y*10.-T*.012)))+exp(-pow((y-.075)*26.,2.))*.42*smoothstep(.40,.75,fb(vec2(p.x*1.7-T*.022,y*7.+3.)));
 c=mix(c,mix(hor,vec3(.93,.89,.90),.50),clamp(mi,0.,1.)*.88);
 // pines on both banks, moving a little in the wind
 float ts=mix(.94,.74,tall),wd=.64*ts,wy=y/(.48*ts);if(wy<1.){float gust=.45+.9*ns(vec2(p.x*1.3-T*.35,T*.12));
  float sw=(sin(T*1.25+p.x*12.)+.40*sin(T*2.7+p.x*25.))*.0130*gust*pow(wy,1.4);
  float a=(p.x+sw+M*.030+hw+mix(.042,wd-hw+.055,tall))/wd,b=(hw-p.x-sw-M*.030+mix(.042,wd-hw+.055,tall))/wd;float u=a<b?a:b;
  if(u>0.&&u<.998){vec4 t=texture2D(F,vec2(a<b?u*.5:1.-u*.5,1.-wy));c=mix(c,t.rgb,t.a);}}
 return c;}
void main(){asp=R.x/R.y;hw=asp*.5;tall=step(asp,.8);vec2 p=vec2((gl_FragCoord.x-.5*R.x)/R.y,(gl_FragCoord.y-O)/R.y-.27);vec3 c;
 if(p.y>0.)c=scene(p,.98);
 else{float d=-p.y,z=1./(d+.030);vec2 w=vec2(p.x*z*1.9,z*3.6);
  float a=fb(w+vec2(T*.10,T*.42))-.47,b=fb(w*vec2(.30,.8)+vec2(9.-T*.05,T*.22))-.47,gust=smoothstep(.42,.70,fb(vec2(p.x*1.6+T*.03,d*9.)));
  float am=mix(.35,1.,gust);vec2 o=vec2(a*.040*am+b*.012,(a*.30+b*.22)*am*(d+.02));c=vec3(0.);
  for(int i=0;i<3;i++){float j=(float(i)-1.)*(.012+.055*d)*(.35+am);c+=scene(vec2(p.x+o.x*(d*3.+.05),max(d*1.03+o.y+j*.55,.0005)),.16);}
  c/=3.;c=mix(c*vec3(.88,.94,1.02),vec3(.05,.11,.18),smoothstep(.0,.36,d)*.52+.04);
  c+=vec3(1.,.72,.50)*smoothstep(.20,.42,a)*am*.10*smoothstep(.0,.04,d);c=mix(c,vec3(.80,.74,.76),exp(-d*95.)*.42);
  // the tagline lies in the water: A is how broken up it is, D where a finger or mouse stirs it
  float gw=mix(min(max(asp*.36,.46),.70),asp*.78,tall),gh=gw*H;vec2 g=vec2(p.x,p.y+mix(.158,.112,tall));
  float rd=distance(p,D.xy),st=D.z*exp(-rd*rd*60.),br=A+st*.75;
  float wave=sin(p.y*150.+T*2.6+b*9.)*.6+sin(p.y*67.-T*1.7+a*7.)*.8+a*2.2;
  g+=vec2(wave*(.00038+.060*br),(b*1.4+sin(p.x*22.+T*1.5)*.25)*.050*br)+normalize(p-D.xy+.0001)*sin(rd*85.-T*9.)*st*.006;
  g=g/vec2(gw,gh)+.5;if(g.x>0.&&g.x<1.&&g.y>0.&&g.y<1.)c=mix(c,vec3(1.,.985,.955),texture2D(G,vec2(g.x,1.-g.y)).r*(1.-.72*smoothstep(.0,1.,br)));}
 vec2 v=vec2(gl_FragCoord.x/R.x-.5,max(p.y-.23,-.5));c=pow(c,vec3(.92,.94,.95))*1.03;c*=1.-dot(v,v)*.30;c+=(hs(gl_FragCoord.xy+fract(T))-.5)*.014;
 // below the first screen the lake dissolves into the white page
 float end=-p.y-.27;if(end>-.04)c=mix(c,vec3(1.),smoothstep(.0,1.,(end+.03+(fb(vec2(p.x*1.8+T*.02,p.y*5.-T*.015))-.47)*.12*smoothstep(.27,.17,end))/.25));
 gl_FragColor=vec4(c,1.);}`;
  const SPEED = 1;
  const SWAY = 1;
  const DROP = 0.48; // the word is gone after scrolling this part of a screen
  const SCREENS = 1.28; // height of .stage in style.css, in screens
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

  function wordCanvas(word) {
    const canvas = document.createElement('canvas');
    canvas.width = word ? 2048 : 1;
    canvas.height = word ? 512 : 1;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (word) {
      ctx.fillStyle = '#fff';
      ctx.font = '600 400px Geist, Arial';
      ctx.letterSpacing = '-20px';
      const box = ctx.measureText(word);
      const width = box.actualBoundingBoxLeft + box.actualBoundingBoxRight;
      ctx.setTransform(2030 / width, 0, 0, 500 / box.actualBoundingBoxAscent, 9 + box.actualBoundingBoxLeft * 2030 / width, 506);
      ctx.fillText(word, 0, 0);
    }
    return canvas;
  }

  function taglineCanvas(text) {
    const canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.fillRect(0, 0, 2048, 512);
    ctx.fillStyle = '#fff';
    ctx.font = '500 200px "Schibsted Grotesk", Arial';
    ctx.letterSpacing = '-9px';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Side margins leave room for the ripples.
    const fit = Math.min(1.6, 1800 / Math.max(1, ctx.measureText(text).width));
    ctx.setTransform(fit, 0, 0, fit, 1024, 256);
    ctx.fillText(text, 0, 0);
    return canvas;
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
    const tagline = opening.querySelector('p');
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
    ['R', 'K', 'M', 'T', 'S', 'O', 'E', 'A', 'D', 'H', 'X', 'P', 'F', 'C', 'G'].forEach((name) => { uniform[name] = gl.getUniformLocation(program, name); });
    gl.uniform1f(uniform.E, extent);
    gl.uniform1f(uniform.H, 0.25);
    [['X', wordCanvas(word)], ['P', mountain], ['F', trees], ['C', clouds], ['G', taglineCanvas(tagline ? tagline.textContent.trim() : '')]].forEach(([name, source], unit) => {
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
    let ripple = still ? 0 : 1.6;
    const stir = { x: 0, y: -1, force: 0 };
    let quality = Math.min(window.devicePixelRatio || 1, 2);
    let sway = 0;
    let swayTarget = 0;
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
      gl.uniform1f(uniform.K, Math.min(0.64, 0.73 - 64 / (canvas.clientHeight / SCREENS)));
      if (still) draw(0);
    }

    function draw(time) {
      // Follow the scroll softly, at the same speed on fast and slow devices.
      progress += (scrolled() - progress) * (still ? 1 : 1 - Math.exp((drawn - time) / 90));
      // The tagline settles in about two seconds and breaks up again as it leaves.
      const step = drawn ? Math.min(1000, Math.max(0, time - drawn)) : 0;
      ripple *= Math.exp(-step / 850);
      stir.force *= Math.exp(-step / 700);
      gl.uniform1f(uniform.A, still ? 0 : ripple + Math.max(0, progress - 0.35) * 0.9);
      gl.uniform3f(uniform.D, stir.x, stir.y, stir.force);
      drawn = time;
      sway += (swayTarget - sway) * 0.02;
      gl.uniform1f(uniform.T, 20 + time / 1000 * SPEED);
      gl.uniform1f(uniform.S, progress * 0.75);
      gl.uniform1f(uniform.M, sway * SWAY);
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

    if (still) {
      window.addEventListener('scroll', () => draw(0), { passive: true });
      return widen;
    }

    window.addEventListener('pointermove', (event) => {
      swayTarget = event.clientX / window.innerWidth * 2 - 1;
      stirWater(event, 0.05);
    }, { passive: true });
    window.addEventListener('pointerdown', (event) => stirWater(event, 0.8), { passive: true });
    function stirWater(event, force) {
      const box = canvas.getBoundingClientRect();
      const screen = box.height / SCREENS;
      stir.x = (event.clientX - box.left - box.width / 2) / screen;
      stir.y = 0.73 - (event.clientY - box.top) / screen;
      if (stir.y < 0) stir.force = Math.min(1, stir.force + force);
    }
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
    ? Promise.race([Promise.all([document.fonts.load('600 100px Geist'), document.fonts.load('500 100px "Schibsted Grotesk"')]), new Promise((resolve) => setTimeout(resolve, 2500))])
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
