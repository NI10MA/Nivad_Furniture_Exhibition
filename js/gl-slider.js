/* ==========================================================
   GLSlider — image slider rendered with three.js
   type 0: liquid dissolve (noise-driven, with displacement)
   type 1: staggered vertical slices
   mode 0: image covers the stage      mode 1: image contained over a blurred copy
   Falls back to a plain GSAP cross-fade if WebGL or textures fail
   (for example when index.html is opened straight from disk).
   ========================================================== */

const GL_VERT = `
  varying vec2 vUv;
  void main(){
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const GL_FRAG = `
  uniform sampler2D t1;
  uniform sampler2D t2;
  uniform vec2 s1;
  uniform vec2 s2;
  uniform vec2 f1;
  uniform vec2 f2;
  uniform vec2 res;
  uniform vec2 mouse;
  uniform float progress;
  uniform float time;
  uniform float uMode;
  uniform float uType;
  varying vec2 vUv;

  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){
    vec2 i = floor(p); vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p){
    float v = 0.0; float a = 0.5;
    for(int i = 0; i < 4; i++){ v += a * noise(p); p *= 2.02; a *= 0.5; }
    return v;
  }

  vec2 coverUV(vec2 uv, vec2 isz, vec2 f){
    float ra = res.x / res.y;
    float ia = isz.x / isz.y;
    vec2 s = ra > ia ? vec2(1.0, ia / ra) : vec2(ra / ia, 1.0);
    return (uv - 0.5) * s + 0.5 + (f - 0.5) * (1.0 - s);
  }

  vec4 samp(sampler2D t, vec2 uv, vec2 isz, vec2 f, float zoom){
    uv = (uv - 0.5) / zoom + 0.5 + mouse * 0.010;
    if(uMode < 0.5){
      return texture2D(t, coverUV(uv, isz, f));
    }
    float ra = res.x / res.y;
    float ia = isz.x / isz.y;
    vec2 cuv = coverUV(uv, isz, vec2(0.5));
    vec3 bg = vec3(0.0);
    for(int i = 0; i < 8; i++){
      float a = float(i) * 0.785398;
      vec2 d = vec2(cos(a), sin(a));
      bg += texture2D(t, cuv + d * 0.022).rgb;
      bg += texture2D(t, cuv + d * 0.055).rgb;
    }
    bg = bg / 16.0 * 0.42;
    vec2 fuv = (uv - 0.5) * vec2(max(ra / ia, 1.0), max(ia / ra, 1.0)) + 0.5;
    vec3 fg = texture2D(t, fuv).rgb;
    vec2 e = min(fuv, 1.0 - fuv);
    float inside = smoothstep(0.0, 0.004, min(e.x, e.y));
    return vec4(mix(bg, fg, inside), 1.0);
  }

  void main(){
    vec2 uv = vUv;
    float p = progress;
    vec4 col;

    if(p < 0.001){
      // at rest: only the current image is needed (halves the GPU work)
      col = samp(t1, uv, s1, f1, 1.0);
    } else if(uType < 0.5){
      // liquid dissolve
      float n = fbm(uv * vec2(3.0, 2.0) + time * 0.03);
      vec2 disp = (vec2(fbm(uv * 3.0 + 7.0), fbm(uv * 3.0 + 13.0)) - 0.5) * 0.14;
      float d = n * 0.6 + uv.x * 0.4;
      float m = smoothstep(d - 0.12, d + 0.12, p * 1.35 - 0.12);
      vec4 a = samp(t1, uv + disp * m * 1.6, s1, f1, 1.0 + p * 0.07);
      vec4 b = samp(t2, uv - disp * (1.0 - m) * 1.6, s2, f2, 1.12 - p * 0.12);
      col = mix(a, b, m);
      float edge = smoothstep(0.0, 0.5, m) * smoothstep(1.0, 0.5, m);
      col.rgb += edge * 0.07;
    } else {
      // staggered slices
      float strips = 7.0;
      float idx = floor(uv.x * strips);
      float delay = idx / strips * 0.45;
      float q = clamp((p - delay) / 0.55, 0.0, 1.0);
      q = q < 0.5 ? 4.0 * q * q * q : 1.0 - pow(-2.0 * q + 2.0, 3.0) / 2.0;
      vec4 a = samp(t1, uv + vec2(0.0, -q * 0.20), s1, f1, 1.0 + q * 0.05);
      vec4 b = samp(t2, uv + vec2(0.0, (1.0 - q) * 0.20), s2, f2, 1.08 - q * 0.08);
      col = mix(a, b, smoothstep(0.15, 0.85, q));
      float seam = abs(fract(uv.x * strips) - 0.5) * 2.0;
      col.rgb *= 1.0 - 0.38 * sin(q * 3.14159) * smoothstep(0.88, 1.0, seam);
    }
    gl_FragColor = vec4(col.rgb, 1.0);
  }
`;

class GLSlider {
  constructor(el, slides, opts = {}) {
    this.el = el;
    this.slides = slides;
    this.o = Object.assign({ type: 0, mode: 0, duration: 1.4 }, opts);
    this.index = 0;
    this.busy = false;
    this.visible = true;
    this.fallback = false;
    this.onChange = null;
    this.mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    this.ready = this.init();
  }

  async init() {
    try {
      if (!window.THREE) throw new Error("three.js not loaded");
      this.tex = await Promise.all(this.slides.map((s) => this.load(s.img)));
      this.setupGL();
      this.renderer.render(this.scene, this.camera); // forces the first texture upload
    } catch (err) {
      console.warn("[GLSlider] using 2D fallback:", err.message || err);
      this.setupFallback();
    }
  }

  load(src) {
    return new Promise((resolve, reject) => {
      new THREE.TextureLoader().load(
        src,
        (t) => {
          t.minFilter = THREE.LinearFilter;
          t.magFilter = THREE.LinearFilter;
          t.generateMipmaps = false;
          t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
          resolve(t);
        },
        undefined,
        () => reject(new Error("image failed: " + src)),
      );
    });
  }

  vec(i) {
    return new THREE.Vector2(...(this.slides[i].focus || [0.5, 0.5]));
  }
  size(t) {
    return new THREE.Vector2(t.image.width, t.image.height);
  }

  setupGL() {
    const w = this.el.clientWidth || 1;
    const h = this.el.clientHeight || 1;
    const T = this.tex;

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.el.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        t1: { value: T[0] },
        t2: { value: T[0] },
        s1: { value: this.size(T[0]) },
        s2: { value: this.size(T[0]) },
        f1: { value: this.vec(0) },
        f2: { value: this.vec(0) },
        res: { value: new THREE.Vector2(w, h) },
        mouse: { value: new THREE.Vector2(0, 0) },
        progress: { value: 0 },
        time: { value: 0 },
        uMode: { value: this.o.mode },
        uType: { value: this.o.type },
      },
      vertexShader: GL_VERT,
      fragmentShader: GL_FRAG,
    });
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat));

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this.el);

    this.io = new IntersectionObserver(
      ([e]) => {
        this.visible = e.isIntersecting;
      },
      { threshold: 0.01 },
    );
    this.io.observe(this.el);

    this.el.addEventListener("pointermove", (e) => {
      const r = this.el.getBoundingClientRect();
      this.mouse.tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
      this.mouse.ty = -((e.clientY - r.top) / r.height - 0.5) * 2;
    });
    this.el.addEventListener("pointerleave", () => {
      this.mouse.tx = 0;
      this.mouse.ty = 0;
    });

    this._tick = (time, delta) => this.render(delta);
    gsap.ticker.add(this._tick);
  }

  resize() {
    if (!this.renderer) return;
    const w = this.el.clientWidth || 1;
    const h = this.el.clientHeight || 1;
    this.renderer.setSize(w, h);
    this.mat.uniforms.res.value.set(w, h);
    this.renderer.render(this.scene, this.camera);
  }

  render(delta) {
    if (!this.visible || document.hidden) return;
    const m = this.mouse;
    m.x += (m.tx - m.x) * 0.06;
    m.y += (m.ty - m.y) * 0.06;
    const u = this.mat.uniforms;
    u.mouse.value.set(m.x, m.y);
    u.time.value += (delta || 16) / 1000;
    this.renderer.render(this.scene, this.camera);
  }

  setupFallback() {
    if (this.renderer) {
      gsap.ticker.remove(this._tick);
      this.renderer.dispose();
      this.renderer.domElement.remove();
      this.renderer = null;
    }
    this.fallback = true;
    this.imgs = this.slides.map((s, i) => {
      const img = document.createElement("img");
      img.className = "gl-img";
      img.src = s.img;
      img.alt = "";
      const f = s.focus || [0.5, 0.5];
      img.style.objectPosition = `${f[0] * 100}% ${f[1] * 100}%`;
      img.style.opacity = i === 0 ? 1 : 0;
      this.el.appendChild(img);
      return img;
    });
  }

  goTo(i) {
    const n = this.slides.length;
    i = ((i % n) + n) % n;
    if (this.busy || i === this.index) return false;
    if (!this.fallback && !this.tex) return false;

    this.busy = true;
    const from = this.index;
    this.index = i;
    if (this.onChange) this.onChange(i, from);

    if (this.fallback) {
      const a = this.imgs[from];
      const b = this.imgs[i];
      gsap.set(b, { opacity: 0, scale: 1.1, zIndex: 2 });
      gsap.set(a, { zIndex: 1 });
      gsap.to(b, {
        opacity: 1,
        scale: 1,
        duration: this.o.duration,
        ease: "power2.inOut",
        onComplete: () => {
          gsap.set(a, { opacity: 0 });
          gsap.set(b, { zIndex: 1 });
          this.busy = false;
        },
      });
      return true;
    }

    const u = this.mat.uniforms;
    u.t2.value = this.tex[i];
    u.s2.value.copy(this.size(this.tex[i]));
    u.f2.value.copy(this.vec(i));
    u.progress.value = 0;

    gsap.to(u.progress, {
      value: 1,
      duration: this.o.duration,
      ease: "power2.inOut",
      onComplete: () => {
        u.t1.value = this.tex[i];
        u.s1.value.copy(this.size(this.tex[i]));
        u.f1.value.copy(this.vec(i));
        u.progress.value = 0;
        this.busy = false;
      },
    });
    return true;
  }

  next() {
    return this.goTo(this.index + 1);
  }
  prev() {
    return this.goTo(this.index - 1);
  }
}

window.GLSlider = GLSlider;
