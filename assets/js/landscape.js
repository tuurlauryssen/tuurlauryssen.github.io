/*
  File role: Draws the homepage opening: INSPIRE behind a moving mountain lake (WebGL).
  Project relation: Used by index.html and nl/index.html on <canvas data-landscape>.
  While the reader scrolls through the surrounding .opening section, the word sinks
  behind the mountains and mist rises until the picture has become the white page.
  Without WebGL a CSS gradient and the plain heading are shown instead.
*/

(function () {
  const FRAGMENT = `precision highp float;uniform vec2 R,M;uniform float T,K,S,W;uniform sampler2D X;
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h2(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*ns(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
float rg(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*(1.-abs(ns(p)*2.-1.));p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.48;}return s;}
vec3 k3(vec3 a,vec3 b,vec3 c,vec3 d){return K<.5?mix(a,b,smoothstep(0.,.42,K)):K<.78?mix(b,c,smoothstep(.55,.78,K)):mix(c,d,smoothstep(.78,.96,K));}
float RF=1.;
float pine(float x,float y,float sc,float sd,float tp){float t=0.;for(int j=0;j<2;j++){float q=x*sc+float(j)*.5,c=floor(q),r=h1(c+sd+float(j)*17.),f=fract(q)-.5+(r-.5)*.3;
  float ht=(.55+.75*r)*2.6/sc*tp+.0001,v=y/ht;float w=(1.-v)*.36*sqrt(tp)*(.62+.38*fract(-v*7.+r));w+=(ns(vec2(q*22.,y*sc*14.))-.5)*.09*(1.-v);t=max(t,step(v,1.)*smoothstep(.03,-.03,abs(f)-w));}return t;}
vec3 scene(vec2 p){float y=max(p.y,0.),hw=max(R.x/R.y*.5,.23);
 vec3 zen=k3(vec3(.13,.26,.45),vec3(.07,.33,.62),vec3(.16,.16,.36),vec3(.012,.025,.075));
 vec3 hor=k3(vec3(1.,.66,.46),vec3(.66,.85,.95),vec3(1.,.47,.33),vec3(.09,.17,.30));
 vec3 lit=k3(vec3(1.,.72,.50),vec3(1.,.96,.88),vec3(1.,.50,.36),vec3(.42,.55,.80));
 vec3 dk=k3(vec3(.07,.13,.20),vec3(.05,.17,.18),vec3(.08,.07,.15),vec3(.008,.017,.04));
 float nt=smoothstep(.78,.97,K);
 vec3 c=mix(hor,zen,pow(clamp(y/.68,0.,1.),.62));
 vec2 sun=vec2(hw*mix(.70,-.70,K/.8),.13+.62*sin(clamp(K/.8,0.,1.)*3.1416)-smoothstep(.62,.84,K)*.3);
 float ds=distance(p,sun);c+=lit*(exp(-ds*4.2)*.42+exp(-ds*16.)*.5)*(1.-nt);c=mix(c,vec3(1.25,1.2,1.08),smoothstep(.041,.037,ds)*(1.-nt));
 vec2 sp=p*vec2(95.);vec2 si=floor(sp);float st=h2(si+3.7);vec2 so=fract(sp)-.5-(vec2(h2(si+1.1),h2(si+9.2))-.5)*.6;
 c+=nt*step(.90,st)*smoothstep(.13,.0,length(so))*(.45+.55*sin(T*1.4+st*400.))*smoothstep(.05,.35,y);
 c+=nt*vec3(.16,.20,.34)*pow(fb(p*vec2(2.2,2.2)+vec2(p.y*2.6,7.)),2.6)*smoothstep(.1,.5,y)*1.5;
 vec2 mo=vec2(R.x/R.y*.36,R.x<R.y*.8?.62:.56);float dm=distance(p,mo+vec2(0.,-.3*(1.-nt)));float md=smoothstep(.040,.0375,dm);c+=nt*(vec3(.35,.45,.65)*exp(-dm*7.)*.55);c=mix(c,vec3(.94,.95,.92)*(.82+.22*fb(p*30.)),md*nt);
 vec2 cp=vec2(p.x/(y+.22),1.6/(y+.22));float cl=fb(cp*vec2(.9,1.5)+vec2(T*.022,0.));float cm=smoothstep(.47,.78,cl)*smoothstep(.04,.2,y);
 float cs=clamp((cl-fb(cp*vec2(.9,1.5)+vec2(T*.022+.12,.14)))*4.+.55,0.,1.);
 c=mix(c,mix(mix(hor,zen,.45),mix(lit,vec3(1.),.25),cs)*mix(1.,.35,nt),cm*mix(.8,.45,nt)*smoothstep(.03,.12,ds+nt));
 // the name stands in the sky, behind the mountains
 float asp=R.x/R.y,tw=asp*.92,th=tw*.25*(asp<.8?1.35:1.);vec2 q=vec2(p.x/tw+.5,(p.y-.245-(asp<.8?.10:0.)+S)/th);
 if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.)c=mix(c,vec3(1.,.985,.95),texture2D(X,vec2(q.x,1.-q.y)).r*.97*RF);
 // one big peak in the back (i = 0), foothills in front of it
 float bx=p.x+M.x*.006-hw*.10,bu=abs(bx)/hw;
 for(int i=0;i<4;i++){float f=float(i),z=f/3.;float fr=mix(1.7,3.1,z),am=mix(.66,.24,z),x=p.x+M.x*(.008+.03*z)+f*7.31;
  float ed=am*pow(rg(vec2(x*fr*.62,f*3.1+2.)),1.75)*(.66+.14*abs(p.x)/max(asp*.5,.35))+.012;
  if(i==0)ed=(asp<.8?.40:.375)*(1.-pow(min(bu/(asp<.8?2.3:1.35),1.),asp<.8?.86:.74))+(rg(vec2(bx*(asp<.8?6.5:3.4)+4.,11.))-.62)*.13*smoothstep(.0,.35,bu)+(ns(vec2(bx*38.,2.))-.5)*.014;
  if(y<ed+.004){vec2 g=vec2(x*fr*2.6,(y-ed*.55)*fr*3.4);float a=rg(g+f),b=rg(g+vec2(.10*sign(sun.x-p.x),.09)+f);
   float sh=clamp((a-b)*3.1+.46,0.,1.);if(i==0)sh=clamp(sh*.75+.34*smoothstep(-.035,.035,bx+(fb(vec2(y*9.,3.))-.5)*.26*(1.-y*2.))-.06,0.,1.);vec3 m=mix(dk*1.25,mix(dk,lit,.62)*mix(1.,.30,nt),sh*mix(1.,.55,z));
   float sn=i==0?smoothstep(.17,.27,y+(a-.5)*.22)*(.30+.70*smoothstep(.25,.6,sh)):0.;m=mix(m,mix(lit,vec3(1.),.45)*mix(1.,.34,nt),sn*.85);
   vec3 hz=mix(hor,zen,.24);m=mix(m,hz,i==0?.30:mix(.62,.12,z));
   float mist=exp(-y*mix(15.,30.,z))*(.55+.6*fb(vec2(p.x*2.6+T*.028*(1.+f*.4)+f*5.,y*9.)));m=mix(m,mix(hz,lit,.22*(1.-nt)),clamp(mist,0.,1.)*.92);
   c=mix(c,m,smoothstep(.0025,-.0005,y-ed));}}
 float px=p.x+M.x*.055,sb=smoothstep(.05,.62,abs(p.x)/max(asp*.5,.3));float lo=.055*sb*(.6+.8*ns(vec2(px*4.,3.)));
 float t1=max(step(y,lo*.8),pine(px,y-lo*.8,26.,3.,smoothstep(.0,.40,sb)));c=mix(c,mix(dk*1.1,hor,.20*(1.-nt)+.03),t1*step(.001,sb));
 float px2=p.x+M.x*.085,sb2=smoothstep(.42,1.02,abs(p.x)/max(asp*.5,.2));float lo2=.085*sb2;
 float t2=max(step(y,lo2),pine(px2,y-lo2*.9,13.,41.,smoothstep(.0,.34,sb2))*step(.004,sb2));c=mix(c,dk*.55,t2*step(.004,sb2));
 return c;}
void main(){vec2 p=vec2((gl_FragCoord.x-.5*R.x)/R.y,gl_FragCoord.y/R.y-.27);vec3 c;
 if(p.y>0.)c=scene(p);else{RF=.4;float d=-p.y,z=1./(d+.035);vec2 w=vec2(p.x*z*2.2,z*3.4);float a=ns(w+vec2(T*.25,T*.55))+.5*ns(w*2.3+vec2(-T*.4,T*.8))-.75,b=ns(w*vec2(.35,1.)+vec2(9.,T*.35))-.5;
  c=scene(vec2(p.x+a*.05*d*1.3+b*.008,d*1.06+(a*.06+b*.04)*d+.001));
  vec3 deep=k3(vec3(.06,.14,.22),vec3(.03,.19,.27),vec3(.07,.07,.17),vec3(.008,.02,.05));c=mix(c*.93,deep,smoothstep(.0,.30,d)*.58);
  c+=smoothstep(.30,.62,a)*c*.35*smoothstep(.0,.05,d);c=mix(c,c*1.35+.02,exp(-d*160.)*.6);}
 vec2 v=gl_FragCoord.xy/R-.5;c*=1.-dot(v,v)*.42;c+=(h2(gl_FragCoord.xy+fract(T))-.5)*.022;
 if(W>0.){float uy=gl_FragCoord.y/R.y,m=fb(vec2(gl_FragCoord.x/R.y*1.7+T*.05,uy*3.2-T*.03));c=mix(c,vec3(1.),smoothstep(0.,1.,W*2.5-uy*1.1-.32*(1.-W)+(m-.5)*.62*(1.-W)));}gl_FragColor=vec4(c,1.);}`;
  const SPEED = 0.6;
  const SWAY = 0.4;
  const VERTEX = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  const clamp = (value) => Math.min(1, Math.max(0, value));
  const ease = (value) => value * value * (3 - 2 * value);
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

  function start(canvas) {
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

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'a');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const uniform = {};
    ['R', 'M', 'T', 'K', 'S', 'W'].forEach((name) => { uniform[name] = gl.getUniformLocation(program, name); });
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, wordCanvas(word));

    // 0 at the top of the page, 1 once the opening has been scrolled through.
    const scrolled = () => clamp(-opening.getBoundingClientRect().top / (opening.offsetHeight - canvas.clientHeight));
    let progress = scrolled();
    let quality = Math.min(window.devicePixelRatio || 1, 1.5);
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
      gl.uniform2f(uniform.R, canvas.width, canvas.height);
      if (still) draw(0);
    }

    function draw(time) {
      progress += (scrolled() - progress) * (still ? 1 : 0.14);
      sway += (swayTarget - sway) * 0.02;
      gl.uniform1f(uniform.T, 20 + time / 1000 * SPEED);
      gl.uniform1f(uniform.K, 0);
      gl.uniform1f(uniform.S, ease(clamp(progress / 0.62)) * 0.75);
      gl.uniform1f(uniform.W, clamp((progress - 0.28) / 0.6));
      gl.uniform2f(uniform.M, sway * SWAY, 0);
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

    if (still) {
      window.addEventListener('scroll', () => draw(0), { passive: true });
      return;
    }

    window.addEventListener('pointermove', (event) => { swayTarget = event.clientX / window.innerWidth * 2 - 1; }, { passive: true });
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
  }

  const canvases = document.querySelectorAll('canvas[data-landscape]');
  if (!canvases.length) return;
  const fontReady = document.fonts && document.fonts.load
    ? Promise.race([document.fonts.load('600 100px Geist'), new Promise((resolve) => setTimeout(resolve, 2500))])
    : Promise.resolve();
  const startAll = () => canvases.forEach(start);
  fontReady.then(startAll, startAll);
})();
