/*
  RKAAYStudio WebGL layer (Three.js). Bundled by esbuild into public/js/gl.js.

  window.RKGL = {
    hero(container, urls)            liquid image slider -> Promise<{go(i, seconds), count}>
    viewer(container, opts)          orbitable architectural models -> {show(slug), setWire(bool)}
    mark(container, paths)           extruded studio mark that follows the pointer
  }
*/
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const INK = 0x0a0a0a;
const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ------------------------------------------------------------------ *
 *  Shared render loop: only draws instances that are on screen
 * ------------------------------------------------------------------ */
const instances = new Set();
let raf = 0;
const clock = { elapsedTime: 0, _l: performance.now(), getDelta() { const n = performance.now(), d = (n - this._l) / 1000; this._l = n; this.elapsedTime += d; return d; } };
function loop() {
  raf = 0;
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  let any = false;
  instances.forEach((i) => { if (i.visible && !document.hidden) { any = true; i.tick(t, dt); } });
  if (any) raf = requestAnimationFrame(loop);
}
function wake() { if (!raf) { clock.getDelta(); raf = requestAnimationFrame(loop); } }
document.addEventListener('visibilitychange', wake);
function register(inst, el) {
  inst.visible = true;
  instances.add(inst);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((es) => { inst.visible = es[0].isIntersecting; if (inst.visible) wake(); }, { rootMargin: '120px' }).observe(el);
  }
  wake();
}
function makeRenderer(container, opts) {
  const r = new THREE.WebGLRenderer(Object.assign({ antialias: true, alpha: true, powerPreference: 'high-performance' }, opts));
  r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  r.domElement.className = 'gl-canvas';
  r.domElement.setAttribute('aria-hidden', 'true');
  container.appendChild(r.domElement);
  return r;
}
function observeSize(container, fn) {
  const run = () => { const w = container.clientWidth, h = container.clientHeight; if (w && h) fn(w, h); };
  if ('ResizeObserver' in window) new ResizeObserver(run).observe(container); else window.addEventListener('resize', run);
  run();
}

/* ------------------------------------------------------------------ *
 *  1. Hero: liquid image slider
 * ------------------------------------------------------------------ */
const heroFrag = `
precision highp float;
uniform sampler2D uT0, uT1;
uniform vec2 uR0, uR1, uRes, uMouse, uOrigin;
uniform float uP, uTime, uVel, uMode;
uniform vec3 uDrops[8];
varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float waveH(vec2 p, float t){ return noise(p * .9 + vec2(t * .11, -t * .08)) * .6 + noise(p * 2.1 + vec2(-t * .15, t * .13)) * .3 + noise(p * 4.6 + vec2(t * .22, t * .17)) * .1; }
vec2 cover(vec2 uv, vec2 img, float zoom){
  float ra = uRes.x / uRes.y, ia = img.x / img.y;
  vec2 s = ra > ia ? vec2(1., ia / ra) : vec2(ra / ia, 1.);
  vec2 c = (uv - .5) / zoom + .5;
  return c * s + (1. - s) * .5;
}
float lumOf(vec2 p){ return dot(texture2D(uT0, cover(p, uR0, 1.07)).rgb, vec3(.299, .587, .114)); }
vec3 blueprint(vec2 uv){
  vec2 e = vec2(2.2) / uRes;
  float gx = lumOf(uv + vec2(e.x, 0.)) - lumOf(uv - vec2(e.x, 0.));
  float gy = lumOf(uv + vec2(0., e.y)) - lumOf(uv - vec2(0., e.y));
  float line = smoothstep(.01, .07, length(vec2(gx, gy)));
  vec2 g = abs(fract(uv * uRes / 44.) - .5);
  float grid = (smoothstep(.485, .5, max(g.x, g.y))) * .07;
  return mix(vec3(.975) - grid, vec3(.05), line);
}
void main(){
  vec2 uv = vUv;
  vec2 ar = vec2(uRes.x / uRes.y, 1.);
  bool clean = uMode > 6.5;
  vec2 wp = uv * ar * 5.;
  float t = uTime;
  float h0 = waveH(wp, t);
  vec2 grad = vec2(waveH(wp + vec2(.02, 0.), t) - h0, waveH(wp + vec2(0., .02), t) - h0) / .02;
  vec2 off = grad * .0013;
  float lum = (h0 - .5) * .025;
  for (int i = 0; i < 8; i++) {
    vec3 dr = uDrops[i];
    float age = t - dr.z;
    if (age > 0. && age < 4.) {
      vec2 q = (uv - dr.xy) * ar;
      float r = length(q);
      float ring = r - age * .2;
      float env = exp(-ring * ring * 70.) * exp(-age * 1.15) / (1. + r * 2.6);
      float hh = sin(ring * 70.) * env;
      off += (q / (r + 1e-4)) * hh * .0055;
      lum += hh * .04;
    }
  }
  uv += off;
  uv += (uMouse - .5) * -.028;
  float dm = length((vUv - uMouse) * ar);

  // magnifier: a glass disc that enlarges what is under the pointer
  float lens = 0.;
  if (uMode > 4.5 && uMode < 5.5) {
    lens = smoothstep(.15, .146, dm);
    uv = mix(uv, uMouse + (uv - uMouse) * .55 + (vUv - uMouse) * 0., lens);
  }

  // transition mask
  float n = noise(uv * vec2(2.5, 4.) + uTime * .08);
  float m, disp = 0., gap = 0.;
  if (uMode > 1.5 && uMode < 2.5) {
    // timber slats: tall strips that turn over one after another
    float cell = floor(vUv.x * 14.);
    float loc = clamp(uP * 1.75 - (1. - cell / 14.) * .75, 0., 1.);
    m = loc * loc * (3. - 2. * loc);
    uv.y += (1. - m) * .12 * (mod(cell, 2.) * 2. - 1.) * sin(uP * 3.14159);
    gap = smoothstep(.46, .5, abs(fract(vUv.x * 14.) - .5)) * sin(clamp(uP, 0., 1.) * 3.14159);
  } else if (uMode > 5.5 && uMode < 6.5) {
    // iris: the next picture opens as a circle from where you last pressed
    float rr = length((vUv - uOrigin) * ar);
    m = 1. - smoothstep(uP * 1.9 - .03, uP * 1.9 + .03, rr);
  } else {
    float s = (1. - uv.x) + n * .45 + (uv.y - .5) * .15;
    m = clamp((uP * 1.9 - s) / .3, 0., 1.);
    m = m * m * (3. - 2. * m);
    disp = (n - .5) * .22 * sin(uP * 3.14159);
  }
  float breathe = .02 * sin(uTime * .25);
  float z0 = 1.07 + breathe + uP * .05, z1 = 1.14 + breathe - uP * .07;
  vec3 a = texture2D(uT0, cover(uv + vec2(-disp * m, 0.), uR0, z0)).rgb;
  vec3 b = texture2D(uT1, cover(uv + vec2(disp * (1. - m), 0.), uR1, z1)).rgb;
  float fr = m * (1. - m) * .02;
  b.r = texture2D(uT1, cover(uv + vec2(fr, 0.), uR1, z1)).r;
  b.b = texture2D(uT1, cover(uv - vec2(fr, 0.), uR1, z1)).b;
  vec3 col = mix(a, b, m) + lum;

  // depth focus: soft edges, sharp where the pointer is
  if (uMode > 3.5 && uMode < 4.5) {
    float bl = smoothstep(.12, .75, dm) * .0075;
    vec3 acc = col;
    for (int i = 0; i < 8; i++) {
      float ang = float(i) * .7854;
      vec2 o = vec2(cos(ang), sin(ang)) * bl * vec2(1., uRes.x / uRes.y);
      acc += mix(texture2D(uT0, cover(uv + o, uR0, z0)).rgb, texture2D(uT1, cover(uv + o, uR1, z1)).rgb, m);
    }
    col = acc / 9.;
  }

  // grade
  float lu = dot(col, vec3(.299, .587, .114));
  col = mix(vec3(lu), col, .9);
  col = mix(col, col * col * (3. - 2. * col), .35);

  // time of day: morning, midday, dusk
  if (uMode > 2.5 && uMode < 3.5) {
    float ph = .5 + .5 * sin(uTime * .16);
    vec3 morning = vec3(.93, .98, 1.06), dusk = vec3(1.1, .94, .78);
    col *= mix(morning, dusk, ph);
    col *= .92 + .1 * sin(uTime * .16 + 1.5);
  }

  if (!clean) {
    col += .06 * exp(-dm * dm * 7.);
    float ph2 = fract(uTime / 12.);
    float band = (vUv.x * .85 + vUv.y * .4) - (ph2 * 2.6 - .7);
    col += .085 * exp(-band * band * 80.);
    for (int i = 0; i < 14; i++) {
      float fi = float(i);
      vec2 pp = vec2(fract(hash(vec2(fi, 1.)) + sin(uTime * .12 + fi) * .02), fract(hash(vec2(fi, 2.)) + uTime * (.008 + hash(vec2(fi, 3.)) * .012)));
      float dd = length((vUv - pp) * ar);
      col += .55 * smoothstep(.0045, 0., dd) * (.55 + .45 * sin(uTime * 1.6 + fi * 2.7));
    }
    vec2 q = vUv - .5;
    col *= 1. - dot(q, q) * .5;
    col += (hash(vUv * uRes + fract(uTime) * 91.7) - .5) * .03;
  }
  col *= 1. - gap * .55;

  // blueprint lens: the building as a line drawing inside a circle that follows the pointer
  if (uMode > .5 && uMode < 1.5) {
    float mask = smoothstep(.17, .166, dm);
    col = mix(col, blueprint(vUv), mask);
    col = mix(col, vec3(1.), smoothstep(.0035, 0., abs(dm - .17)) * .9);
  }
  // magnifier rim
  if (uMode > 4.5 && uMode < 5.5) {
    col += smoothstep(.15, .146, dm) * .05;
    col = mix(col, vec3(1.), smoothstep(.0035, 0., abs(dm - .15)) * .9);
    col -= smoothstep(.0, .02, dm - .15) * smoothstep(.04, .0, dm - .15) * .12;
  }
  gl_FragColor = vec4(col, 1.);
}`;

function hero(container, urls) {
  return new Promise((resolve) => {
    try {
      const renderer = makeRenderer(container, { alpha: false, antialias: false });
      renderer.setClearColor(0xf4f4f4, 1);
      const scene = new THREE.Scene();
      const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const loader = new THREE.TextureLoader();
      Promise.all(urls.map((u) => new Promise((ok, no) => loader.load(u, ok, undefined, no)))).then((tex) => {
        tex.forEach((t) => { t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; });
        const size = (t) => new THREE.Vector2(t.image.width, t.image.height);
        const uniforms = {
          uT0: { value: tex[0] }, uT1: { value: tex[1] || tex[0] },
          uR0: { value: size(tex[0]) }, uR1: { value: size(tex[1] || tex[0]) },
          uRes: { value: new THREE.Vector2(1, 1) }, uMouse: { value: new THREE.Vector2(.5, .5) }, uOrigin: { value: new THREE.Vector2(.5, .5) }, uMode: { value: 0 },
          uP: { value: 0 }, uTime: { value: 0 }, uVel: { value: 0 },
          uDrops: { value: Array.from({ length: 8 }, () => new THREE.Vector3(0, 0, -100)) }
        };
        const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: heroFrag });
        scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
        observeSize(container, (w, h) => { renderer.setSize(w, h, false); uniforms.uRes.value.set(w, h); });

        const mouse = new THREE.Vector2(.5, .5), target = new THREE.Vector2(.5, .5);
        let di = 0, lastDrop = new THREE.Vector2(-9, -9), lastAt = 0, nextAmbient = 2.5;
        const drop = (x, y) => { uniforms.uDrops.value[di].set(x, y, uniforms.uTime.value); di = (di + 1) % 8; lastDrop.set(x, y); lastAt = uniforms.uTime.value; };
        const at = (e) => { const r = container.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height]; };
        container.addEventListener('pointermove', (e) => {
          const p = at(e); target.set(p[0], p[1]);
          const ar = uniforms.uRes.value.x / uniforms.uRes.value.y;
          const moved = Math.hypot((p[0] - lastDrop.x) * ar, p[1] - lastDrop.y);
          if (moved > .16 && uniforms.uTime.value - lastAt > .3) drop(p[0], p[1]);
        });
        container.addEventListener('pointerdown', (e) => { const p = at(e); drop(p[0], p[1]); uniforms.uOrigin.value.set(p[0], p[1]); });
        let cur = 0, anim = null;
        const inst = {
          visible: true,
          tick(t) {
            const px = mouse.x, py = mouse.y;
            mouse.lerp(target, .08);
            const v = Math.hypot(mouse.x - px, mouse.y - py) * 60;
            uniforms.uVel.value += (Math.min(v, 2.5) - uniforms.uVel.value) * .12;
            uniforms.uMouse.value.copy(mouse);
            uniforms.uTime.value = t;
            if (t > nextAmbient) { drop(.15 + Math.random() * .7, .15 + Math.random() * .7); nextAmbient = t + 4 + Math.random() * 4; }
            if (anim) {
              const k = Math.min(1, (t - anim.t0) / anim.dur);
              uniforms.uP.value = k;
              if (k >= 1) { const done = anim.done; anim = null; uniforms.uT0.value = uniforms.uT1.value; uniforms.uR0.value.copy(uniforms.uR1.value); uniforms.uP.value = 0; done(); }
            }
            renderer.render(scene, cam);
          }
        };
        register(inst, container);
        resolve({
          count: tex.length,
          setMode(n) { uniforms.uMode.value = n; },
          go(i, seconds) {
            return new Promise((done) => {
              if (anim || i === cur) return done();
              uniforms.uT1.value = tex[i]; uniforms.uR1.value.copy(size(tex[i]));
              anim = { t0: clock.elapsedTime, dur: seconds || 1.5, done: () => { cur = i; done(); } };
            });
          }
        });
      }).catch(() => resolve(null));
    } catch (e) { resolve(null); }
  });
}

/* ------------------------------------------------------------------ *
 *  2. Procedural architectural models
 * ------------------------------------------------------------------ */
const lineMat = new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: .88 });
const softLine = new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: .35 });
const WHITE = 0xffffff, LIGHT = 0xe9e9e9, MID = 0xbdbdbd, DARK = 0x2b2b2b;
const solidMat = (c) => new THREE.MeshLambertMaterial({ color: c === undefined ? WHITE : c, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });

function edges(mesh, angle) {
  mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, angle === undefined ? 25 : angle), lineMat));
  return mesh;
}
// builds a model container with helpers; every part animates in with its own delay
function builder() {
  const group = new THREE.Group();
  const parts = [];
  const solids = [];
  let order = 0;
  const api = {
    group, parts, solids, updaters: [],
    add(mesh, mode, delay) {
      mesh.userData.mode = mode || 'grow';
      mesh.userData.delay = delay === undefined ? (order++ * .045) : delay;
      mesh.userData.y0 = mesh.position.y;
      group.add(mesh); parts.push(mesh);
      if (mesh.material && mesh.material.isMeshLambertMaterial) solids.push(mesh);
      return mesh;
    },
    box(w, h, d, x, y, z, color, mode) {
      const g = new THREE.BoxGeometry(w, h, d); g.translate(0, h / 2, 0);
      const m = new THREE.Mesh(g, solidMat(color)); m.position.set(x, y, z); edges(m);
      return api.add(m, mode);
    },
    cyl(rt, rb, h, x, y, z, color, seg) {
      const g = new THREE.CylinderGeometry(rt, rb, h, seg || 10); g.translate(0, h / 2, 0);
      const m = new THREE.Mesh(g, solidMat(color)); m.position.set(x, y, z); edges(m, 40);
      return api.add(m);
    },
    lines(points, mat, mode, delay) {
      const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), mat || lineMat);
      return api.add(l, mode || 'drop', delay);
    }
  };
  return api;
}
function ground(b, r, y) {
  const g = new THREE.CircleGeometry(r, 64); g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xf6f6f6 }));
  m.position.y = y === undefined ? -.02 : y; b.add(m, 'fade', 0);
  const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 129 }, (_, i) => new THREE.Vector3(Math.cos(i / 128 * 6.2832) * r, 0, Math.sin(i / 128 * 6.2832) * r))), softLine);
  ring.position.y = m.position.y + .01; b.add(ring, 'fade', 0);
}
function rectLines(w, d, x, y, z) {
  const hw = w / 2, hd = d / 2, P = (a, c) => new THREE.Vector3(x + a, y, z + c);
  return [P(-hw, -hd), P(hw, -hd), P(hw, -hd), P(hw, hd), P(hw, hd), P(-hw, hd), P(-hw, hd), P(-hw, -hd)];
}
function fabric(w, d, seg, amp, thin) {
  const g = new THREE.PlaneGeometry(w, d, seg, seg); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, base = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) { const y = amp * (p.getX(i) / (w / 2)) * (p.getZ(i) / (d / 2)); p.setY(i, y); base[i] = y; }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: WHITE, side: THREE.DoubleSide, transparent: true, opacity: thin ? .55 : .9 }));
  m.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: INK, wireframe: true, transparent: true, opacity: thin ? .5 : .28 })));
  m.userData.base = base; m.userData.sway = (t, k) => {
    for (let i = 0; i < p.count; i++) p.setY(i, base[i] + Math.sin(t * .9 + p.getX(i) * .5 + p.getZ(i) * .4) * .06 * (k || 1));
    p.needsUpdate = true;
  };
  return m;
}

/* --- 01 Tennis Academy --- */
function tennis() {
  const b = builder();
  ground(b, 16);
  b.box(26, .3, 17, 0, -.3, 0, 0xf0f0f0);
  b.box(18.6, .12, 8.8, -2, 0, 0, 0xcfcfcf);                        // sunken play area
  const pts = [];
  for (let i = 0; i < 5; i++) {                                         // five courts
    const cx = -2 - 7.4 + i * 3.7;
    pts.push(...rectLines(3.3, 7, cx, .13, 0));
    pts.push(new THREE.Vector3(cx - 1.65, .13, 0), new THREE.Vector3(cx + 1.65, .13, 0));
    pts.push(new THREE.Vector3(cx, .13, -1.9), new THREE.Vector3(cx, .13, 1.9));
    pts.push(new THREE.Vector3(cx - 1.65, .13, -1.9), new THREE.Vector3(cx + 1.65, .13, -1.9), new THREE.Vector3(cx - 1.65, .13, 1.9), new THREE.Vector3(cx + 1.65, .13, 1.9));
  }
  b.lines(pts, lineMat, 'drop');
  [-1, 1].forEach((side) => {                                           // stepped seating
    for (let i = 0; i < 6; i++) b.box(18.6, .5 * (i + 1), .85, -2, 0, side * (4.8 + i * .85 + .4), i % 2 ? 0xffffff : 0xededed);
  });
  b.box(3.6, 2.4, 9.4, 9.2, 0, 0, 0xffffff);                            // clubhouse
  b.box(4.6, .22, 10.4, 9.2, 2.4, 0, 0xdedede);
  const canopies = [];
  [-1, 1].forEach((side) => {
    for (let k = 0; k < 3; k++) {
      const x = -2 - 6.2 + k * 6.2, zc = side * 7.6;
      const f = fabric(6.2, 5.2, 14, side * (k % 2 ? -1 : 1) * 1.1);
      f.position.set(x, 4.6, zc); b.add(f, 'drop'); canopies.push(f);
    }
    for (let k = 0; k < 4; k++) b.cyl(.07, .07, 5.8, -2 - 9.3 + k * 6.2, 0, side * 9.9, DARK, 8);
  });
  b.updaters.push((t) => canopies.forEach((f) => f.userData.sway(t, 1)));
  return b;
}

/* --- 02 Chang Ghar: stilted bamboo house above a rising flood --- */
function changGhar() {
  const b = builder();
  ground(b, 14);
  b.box(15, .55, 12, 0, 0, 0, 0xefefef);                                // raised plot
  for (let x = 0; x < 3; x++) for (let z = 0; z < 2; z++) b.cyl(.09, .09, 1.5, -2 + x * 2, .55, -1.3 + z * 2.6, 0xd0d0d0, 8);
  b.box(5.4, .16, 3.8, 0, 2.05, 0, 0xffffff);                            // deck
  b.box(4.6, 1.9, 3.2, 0, 2.21, 0, 0xf7f7f7);                            // walls
  const arch = new THREE.CylinderGeometry(2.1, 2.1, 5.2, 36, 1, true, -Math.PI / 2, Math.PI);
  arch.rotateX(-Math.PI / 2); arch.rotateY(Math.PI / 2); arch.scale(1, .85, 1);
  const roof = new THREE.Mesh(arch, new THREE.MeshLambertMaterial({ color: WHITE, side: THREE.DoubleSide }));
  roof.position.set(0, 4.1, 0); roof.add(new THREE.LineSegments(new THREE.EdgesGeometry(arch, 10), lineMat));
  b.add(roof, 'drop');
  for (let i = 0; i < 5; i++) b.box(.5, .28 * (5 - i), 1.2, 3.0 + i * .5, .55, 0, 0xe2e2e2);   // steps
  b.box(.9, 1.1, .08, 0, 2.3, 1.62, 0xbdbdbd);                           // door
  b.box(.8, .7, .08, -1.5, 2.9, 1.62, 0xbdbdbd);
  [[-5.4, 3.8], [5, -3.4], [-4.6, -3.9]].forEach(([x, z], i) => {         // trees
    b.cyl(.08, .1, 1.1, x, .55, z, DARK, 6);
    const c = new THREE.Mesh(new THREE.IcosahedronGeometry(.85, 0), solidMat(0xffffff)); c.position.set(x, 2.1, z); edges(c, 5); b.add(c);
  });
  // flood water
  const wg = new THREE.PlaneGeometry(18, 14, 34, 26); wg.rotateX(-Math.PI / 2);
  const water = new THREE.Mesh(wg, new THREE.MeshLambertMaterial({ color: 0xdfe3e6, transparent: true, opacity: .55, side: THREE.DoubleSide }));
  water.add(new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ color: INK, wireframe: true, transparent: true, opacity: .12 })));
  water.userData.mode = 'fade'; water.userData.delay = 0; b.group.add(water); b.parts.push(water);
  const wp = wg.attributes.position;
  b.updaters.push((t) => {
    water.position.y = .55 + (.5 + .5 * Math.sin(t * .35)) * 1.15;      // water rises past the plot, stays below the deck
    for (let i = 0; i < wp.count; i++) wp.setY(i, Math.sin(t * 1.4 + wp.getX(i) * .8) * .05 + Math.cos(t * 1.1 + wp.getZ(i) * .7) * .05);
    wp.needsUpdate = true;
  });
  return b;
}

/* --- 03 Tensile Fabric Pavilion --- */
function tensile() {
  const b = builder();
  ground(b, 12);
  b.box(15, .25, 15, 0, -.25, 0, 0xf1f1f1);
  const f = fabric(10, 10, 30, 2.4, true); f.position.set(0, 3.6, 0); b.add(f, 'drop', .25);
  const hi = [[-5, -5], [5, 5]], lo = [[5, -5], [-5, 5]];
  hi.forEach(([x, z]) => {
    b.cyl(.13, .17, 8.4, x * 1.12, 0, z * 1.12, DARK, 12);
    const r = new THREE.Mesh(new THREE.TorusGeometry(.28, .04, 6, 20), new THREE.MeshBasicMaterial({ color: INK })); r.rotation.x = Math.PI / 2; r.position.set(x * 1.12, 8.2, z * 1.12); b.add(r, 'drop');
  });
  const cab = [];
  hi.forEach(([x, z]) => { cab.push(new THREE.Vector3(x * 1.12, 8.2, z * 1.12), new THREE.Vector3(x, 6, z)); });                // mast to fabric corner
  lo.forEach(([x, z]) => { cab.push(new THREE.Vector3(x, 3.6 - 2.4, z), new THREE.Vector3(x * 1.45, 0, z * 1.45)); });        // tie-down
  for (let i = 0; i < 20; i++) {                                                                                                // ridge + valley cables follow the surface
    const s0 = -1 + i * .1, s1 = -1 + (i + 1) * .1;
    cab.push(new THREE.Vector3(s0 * 5, 3.62 + 2.4 * s0 * s0, s0 * 5), new THREE.Vector3(s1 * 5, 3.62 + 2.4 * s1 * s1, s1 * 5));
    cab.push(new THREE.Vector3(s0 * 5, 3.62 - 2.4 * s0 * s0, -s0 * 5), new THREE.Vector3(s1 * 5, 3.62 - 2.4 * s1 * s1, -s1 * 5));
  }
  b.lines(cab, lineMat, 'drop');
  lo.forEach(([x, z]) => b.box(.7, .35, .7, x * 1.45, 0, z * 1.45, 0x555555));
  for (let i = 0; i < 7; i++) {                                                                                                // people
    const a = i * 1.1 + .4, r = 2.2 + (i % 3);
    b.cyl(.14, .2, .85, Math.cos(a) * r, 0, Math.sin(a) * r, DARK, 8);
  }
  b.updaters.push((t) => f.userData.sway(t, 1.4));
  return b;
}

/* --- 04 Hatigaon Residence --- */
function hatigaon() {
  const b = builder();
  ground(b, 13);
  b.box(14, .25, 12, 0, -.25, 0, 0xf1f1f1);
  b.box(8.4, .8, 6.4, 0, 0, 0, 0x555555);                                 // granite plinth
  b.box(8, 3, 6, 0, .8, 0, 0xffffff);
  b.box(8.4, .3, 7, 1.2, 3.8, .3, 0xe4e4e4);
  b.box(8, 3, 6, 1.2, 4.1, 0, 0xffffff);                                  // cantilevered first floor
  b.box(8.4, .3, 6.6, -.4, 7.1, 0, 0xe4e4e4);
  b.box(5.6, 2.8, 5.6, -.4, 7.4, 0, 0xffffff);                            // set-back second floor
  b.box(1.9, 10.8, 1.9, -3.6, 0, 2.2, 0xf0f0f0);                          // stair core
  b.box(1.2, .8, 1.2, 1.5, 10.2, -1, 0xcfcfcf);                           // water tank
  const jali = new THREE.InstancedMesh(new THREE.BoxGeometry(.38, .38, .14), new THREE.MeshLambertMaterial({ color: DARK }), 200);
  const dummy = new THREE.Object3D(); let n = 0;
  for (let ix = 0; ix < 14; ix++) for (let iy = 0; iy < 6; iy++) {
    if ((ix + iy) % 2) continue;
    dummy.position.set(-2.6 + ix * .4 + 1.2 - .6, 4.35 + iy * .42, 3.2); dummy.updateMatrix(); jali.setMatrixAt(n++, dummy.matrix);
  }
  jali.count = n; jali.userData.mode = 'drop'; jali.userData.delay = .55; jali.userData.y0 = 0; b.group.add(jali); b.parts.push(jali);
  for (let k = 0; k < 4; k++) b.box(.05, 2.2, .05, 1.2 + 4 - k * .01, 4.4, 3 - k * 1.7, 0x999999);
  b.cyl(.09, .1, 1.2, 6.2, 0, 4.4, DARK, 6);
  const t = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), solidMat(0xffffff)); t.position.set(6.2, 2.2, 4.4); edges(t, 5); b.add(t);
  return b;
}

/* --- 05 House of Cigarettes: 20 ft x 12 ft kiosk --- */
function kiosk() {
  const b = builder();
  ground(b, 10);
  b.box(13, .25, 11, 0, -.25, 0, 0xf1f1f1);
  const grid = [];
  for (let i = -6; i <= 6; i += 1.3) { grid.push(new THREE.Vector3(i, .01, -5), new THREE.Vector3(i, .01, 5)); }
  for (let j = -5; j <= 5; j += 1.3) { grid.push(new THREE.Vector3(-6, .01, j), new THREE.Vector3(6, .01, j)); }
  b.lines(grid, softLine, 'fade', 0);
  b.box(6.1, .3, 3.7, 0, 0, 0, 0xdedede);                                 // plinth
  [[-2.9, -1.7], [2.9, -1.7], [-2.9, 1.7], [2.9, 1.7]].forEach(([x, z]) => b.box(.16, 3.1, .16, x, .3, z, DARK));
  b.box(6.1, .1, .1, 0, 3.3, 1.7, DARK); b.box(6.1, .1, .1, 0, 3.3, -1.7, DARK);
  b.box(.1, .1, 3.5, 2.95, 3.3, 0, DARK); b.box(.1, .1, 3.5, -2.95, 3.3, 0, DARK);
  b.box(6.6, .22, 4.2, 0, 3.4, 0, 0xffffff);                              // roof
  b.box(5.2, .75, .08, 0, 2.6, 1.9, 0x1a1a1a);                            // sign board
  b.box(5.9, 2.2, .1, 0, .3, -1.7, 0xf5f5f5);                             // back wall
  b.box(.1, 2.2, 3.3, -2.95, .3, 0, 0xf5f5f5);                            // side wall
  b.box(5.9, 1, .9, 0, .3, 1.35, 0xeaeaea);                               // counter
  for (let s = 0; s < 3; s++) b.box(5.4, .06, .5, 0, .9 + s * .55, -1.4, 0xbdbdbd);
  for (let i = 0; i < 12; i++) b.box(.32, .28, .24, -2.5 + (i % 6) * .9, 1.08 + Math.floor(i / 6) * .55, -1.4, i % 3 ? 0xffffff : DARK);
  const tr = new THREE.Mesh(new THREE.IcosahedronGeometry(1.2, 0), solidMat(0xffffff)); tr.position.set(-5, 2.8, 3.2); edges(tr, 5); b.add(tr);
  b.cyl(.09, .11, 1.6, -5, 0, 3.2, DARK, 6);
  b.box(2, .35, .6, 4.2, 0, 3.3, 0xbdbdbd);                               // bench
  return b;
}

/* --- 06 Working Drawings: an exploding staircase --- */
function stair() {
  const b = builder();
  ground(b, 11);
  const flights = [];
  const rise = .22, run = .5, n = 9;
  const mk = (dir, yBase, xStart, zOff, idx) => {
    const g = new THREE.Group();
    for (let i = 0; i < n; i++) {
      const bx = new THREE.BoxGeometry(run, rise * (i + 1), 3); bx.translate(0, rise * (i + 1) / 2, 0);
      const m = new THREE.Mesh(bx, solidMat(i % 2 ? 0xffffff : 0xf0f0f0)); m.position.set(xStart + dir * i * run, 0, zOff); edges(m); g.add(m);
    }
    const rail = [new THREE.Vector3(xStart, rise + .9, zOff + 1.5), new THREE.Vector3(xStart + dir * (n - 1) * run, rise * n + .9, zOff + 1.5)];
    const post = [];
    for (let i = 0; i < n; i += 2) { const x = xStart + dir * i * run; post.push(new THREE.Vector3(x, rise * (i + 1), zOff + 1.5), new THREE.Vector3(x, rise * (i + 1) + .9, zOff + 1.5)); }
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([...rail, ...post]), lineMat));
    g.position.y = yBase; g.userData.explode = idx; g.userData.y0 = yBase;
    return g;
  };
  const land1 = b.box(3, .22, 3.4, 3.4, 1.98, 0, 0xe2e2e2); land1.userData.explode = 1.5;
  const land2 = b.box(3, .22, 3.4, -3.4, 4.18, 0, 0xe2e2e2); land2.userData.explode = 3.2;
  const f0 = mk(1, 0, -1.4, 0, 0), f1 = mk(-1, 2.2, 1.6, 0, 2.2), f2 = mk(1, 4.4, -4.8, 0, 4.2);
  [f0, f1, f2].forEach((f, i) => { f.userData.mode = 'grow'; f.userData.delay = i * .15; b.group.add(f); b.parts.push(f); flights.push(f); });
  const dim = [new THREE.Vector3(7, 0, 2.6), new THREE.Vector3(7, 6.6, 2.6), new THREE.Vector3(6.8, 0, 2.6), new THREE.Vector3(7.2, 0, 2.6), new THREE.Vector3(6.8, 6.6, 2.6), new THREE.Vector3(7.2, 6.6, 2.6)];
  b.lines(dim, lineMat, 'drop');
  const exploders = [[f0, 0], [land1, 1.5], [f1, 2.2 + 0], [land2, 3.2], [f2, 4.4]];
  b.updaters.push((t, dt, st) => {
    st.ex += ((st.explode ? 1 : 0) - st.ex) * Math.min(1, dt * 3);
    exploders.forEach(([m, k], i) => { m.position.y = (m.userData.y0 === undefined ? m.userData.y0 : m.userData.y0) + st.ex * i * .9; });
  });
  return b;
}

const MODELS = { 'tennis-academy': tennis, 'chang-ghar': changGhar, 'tensile-fabric': tensile, 'hatigaon-residence': hatigaon, 'house-of-cigarettes': kiosk, 'working-drawings': stair };
const easeOut = (x) => 1 - Math.pow(1 - x, 4);

function shadowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,.28)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function viewer(container, opts) {
  opts = opts || {};
  const renderer = makeRenderer(container);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(32, 1, .1, 200);
  cam.position.set(19, 13, 21);
  scene.add(new THREE.AmbientLight(0xffffff, 1.05));
  const sun = new THREE.DirectionalLight(0xffffff, 2.1); sun.position.set(8, 14, 6); scene.add(sun);
  const fill = new THREE.DirectionalLight(0xffffff, .5); fill.position.set(-8, 4, -6); scene.add(fill);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }));
  shadow.position.y = -.015; shadow.scale.set(26, 1, 26); scene.add(shadow);

  const controls = new OrbitControls(cam, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = .06; controls.enablePan = false; controls.enableZoom = false;
  renderer.domElement.style.touchAction = 'pan-y';
  controls.minPolarAngle = .35; controls.maxPolarAngle = 1.45;
  controls.autoRotate = !reduced; controls.autoRotateSpeed = .9;
  controls.target.set(0, 2.2, 0);
  renderer.domElement.addEventListener('pointerdown', () => { controls.autoRotate = false; });
  renderer.domElement.addEventListener('pointerup', () => { setTimeout(() => { controls.autoRotate = !reduced; }, 2400); });
  // pinch to zoom on touch still works; wheel is left for page scrolling
  let wire = false, explode = false;
  container.addEventListener('pointerenter', () => { explode = true; });
  container.addEventListener('pointerleave', () => { explode = false; });

  let current = null, leaving = null, born = 0;
  const state = { ex: 0, explode: false };
  function fit(b) {
    const box = new THREE.Box3().setFromObject(b.group);
    const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    const s = 15 / Math.max(size.x, size.z, size.y * 1.4);
    b.group.scale.setScalar(s); b.group.position.set(-c.x * s, 0, -c.z * s);
    b.height = size.y * s;
  }
  function apply(b, p0) {
    b.parts.forEach((m) => {
      const k = easeOut(Math.max(0, Math.min(1, p0(m.userData.delay))));
      const mode = m.userData.mode;
      if (mode === 'grow') m.scale.y = Math.max(k, .0001);
      else if (mode === 'drop') { m.position.y = m.userData.y0 + (1 - k) * 7; m.visible = k > .001; }
      else if (mode === 'fade') m.visible = k > .02;
    });
  }
  function load(slug, t) {
    const make = MODELS[slug]; if (!make) return;
    const b = make(); b.slug = slug; fit(b); scene.add(b.group);
    b.solids.forEach((m) => { m.material.visible = !wire; });
    current = b; born = t; controls.target.set(0, b.height * .35, 0);
    shadow.scale.set(21, 1, 21);
  }
  const inst = {
    visible: true,
    tick(t, dt) {
      controls.update();
      state.explode = explode;
      if (leaving) {
        const k = (t - leaving.t0) / .45;
        apply(leaving.b, () => 1 - k);
        if (k >= 1) { scene.remove(leaving.b.group); leaving = null; load(pending, t); pending = null; }
      }
      if (current && !leaving) {
        apply(current, (d) => reduced ? 1 : (t - born - d) / .9);
        current.updaters.forEach((u) => u(t, dt, state));
      }
      renderer.render(scene, cam);
    }
  };
  let pending = null;
  observeSize(container, (w, h) => { renderer.setSize(w, h); cam.aspect = w / h; cam.zoom = (w / h < 1.1 ? Math.max(.6, w / h / 1.1) : 1) * 1.2; cam.updateProjectionMatrix(); });
  register(inst, container);
  load(opts.model || 'tennis-academy', clock.elapsedTime);
  return {
    show(slug) {
      if (current && current.slug === slug) return;
      if (leaving) { pending = slug; return; }
      if (!current || reduced) { if (current) scene.remove(current.group); load(slug, clock.elapsedTime); return; }
      pending = slug; leaving = { b: current, t0: clock.elapsedTime }; current = null;
    },
    setWire(v) { wire = v; const b = current || (leaving && leaving.b); if (b) b.solids.forEach((m) => { m.material.visible = !wire; }); }
  };
}



/* ------------------------------------------------------------------ *
 *  2b. Hatigaon Residence: full 3D model, rebuilt from the client's isometric render
 * ------------------------------------------------------------------ */
function jaliTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 1024;
  const x = c.getContext('2d');
  x.fillStyle = '#e9e9e9'; x.fillRect(0, 0, 256, 1024);
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 1500; i++) {
    const px = rnd() * 256, py = rnd() * 1024, r = 3 + rnd() * 6;
    x.fillStyle = rnd() > .5 ? '#c4c4c4' : '#f7f7f7';
    x.beginPath(); x.ellipse(px, py, r, r * (.6 + rnd() * .6), rnd() * 3.1, 0, 6.3); x.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function clay(container) {
  const renderer = makeRenderer(container);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0xffffff, 0);
  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -300, 500);
  const HALF = 14;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xf4f4f4, 2.15));
  const sun = new THREE.DirectionalLight(0xffffff, .8);
  sun.position.set(18, 56, -10); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0005; sun.shadow.normalBias = .04; sun.shadow.radius = 5;
  const sc = sun.shadow.camera; sc.left = -64; sc.right = 64; sc.top = 64; sc.bottom = -64; sc.near = 1; sc.far = 180;
  scene.add(sun);

  const std = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 1, metalness: 0 });
  const mWhite = std(0xffffff), mSoft = std(0xfafafa), mEdge = std(0xf2f2f2);
  const world = new THREE.Group(); scene.add(world);
  const box = (parent, w, h, d, x, y, z, m, cast) => {
    const g = new THREE.BoxGeometry(w, h, d); g.translate(0, h / 2, 0);
    const o = new THREE.Mesh(g, m || mWhite); o.position.set(x, y, z);
    o.castShadow = cast !== false; o.receiveShadow = true; parent.add(o); return o;
  };
  // box from two ground corners (x0..x1, z0..z1) and a base height
  const slab = (parent, x0, x1, z0, z1, y, h, m) => box(parent, x1 - x0, h, z1 - z0, (x0 + x1) / 2, y, (z0 + z1) / 2, m);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(500, 500).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: .07 }));
  ground.receiveShadow = true; ground.position.y = -.01; world.add(ground);

  /* ---------------- plot ---------------- */
  const bld = new THREE.Group(); world.add(bld);
  slab(bld, -12, 7.2, -15, 10.5, 0, .14, mSoft);
  slab(bld, -12, -3.5, 10.3, 10.6, .14, 1.15, mWhite);       // front boundary wall (left part)
  slab(bld, 6.9, 7.2, -9, 0, .14, 1.15, mWhite);             // right boundary wall
  slab(bld, -12.2, -11.9, -2, 10.6, .14, 1.15, mWhite);

  /* ---------------- building: 9 m wide, 13.5 m deep, stilts + 3 floors ---------------- */
  const X0 = -4.5, X1 = 4.5, Zb = -9, Zf = 4.5;         // front (+z) face and +x face are the two seen in the render
  const ST = 2.6, FH = 2.8, N = 3, SL = .3;
  // stilts along the perimeter
  const cols = [];
  for (let xi = -4.2; xi <= 4.3; xi += 2.8) { cols.push([xi, 4.2]); }
  for (let zi = 1.4; zi >= -8.8; zi -= 2.8) { cols.push([4.2, zi]); }
  for (let zi = 1.4; zi >= -8.8; zi -= 2.8) { cols.push([-4.2, zi]); }
  cols.forEach((c) => box(bld, .42, ST, .42, c[0], .14, c[1]));
  // enclosed ground-floor core (stair lobby) at the far end of the +x face
  slab(bld, 1.6, 4.4, -8.9, -4.5, .14, ST - .1, mWhite);
  const vents = std(0xdadada);
  for (let i = 0; i < 4; i++) box(bld, .02, .16, .45, 4.43, 1.8, -5 - i * .8, vents, false);

  const slabW = (y) => {
    slab(bld, X0 - .1, X1 + .1, -4.5, Zf + .1, y, SL, mWhite);          // front block slab
    slab(bld, -1.6, X1 + .1, Zb - .1, -4.5, y, SL, mWhite);             // rear wing slab
  };
  for (let n = 0; n < N; n++) {
    const y = .14 + ST + n * FH;
    slabW(y);
    const y1 = y + SL, h = FH - SL;
    // recessed living volume (set back 1.4 m from the front and right faces, so balconies read)
    slab(bld, X0 + .15, X1 - 1.4, -4.5, Zf - 1.4, y1, h);
    slab(bld, X0 + .15, -1.9, Zf - 1.45, Zf - .1, y1, h);                // end bay behind the left jali
    slab(bld, X1 - 1.45, X1 - .1, -4.5, -3.0, y1, h);                    // end bay at the back of the +x face
    slab(bld, -1.5, X1 - .1, Zb + .1, -4.5, y1, h);                      // rear wing
    // slab edge beams
    // balcony rails: front (+z) face near the corner and long on the +x face
    rail(bld, 0.4, X1, Zf - .02, 'x', y1);
    rail(bld, -3.0, Zf, X1 - .02, 'z', y1);
  }
  const topY = .14 + ST + N * FH;
  // roof slab with a raised rim; the nearest corner is notched like the render
  slab(bld, X0 - .15, X1 + .15, -4.5, Zf + .15, topY, .36, mWhite);
  slab(bld, -1.6, X1 + .15, Zb - .15, -4.5, topY, .36, mWhite);
  const rim = (x0, x1, z0, z1) => slab(bld, x0, x1, z0, z1, topY + .36, .5, mWhite);
  rim(X0 - .15, X1 - 2.2, Zf - .15, Zf + .15);                     // front rim (stops at the corner notch)
  rim(X0 - .15, X0 + .05, -4.5, Zf + .15);                         // left rim
  rim(X0 - .15, -1.4, -4.7, -4.5);
  rim(-1.8, -1.4, Zb - .15, -4.5);
  rim(-1.8, X1 + .15, Zb - .15, Zb + .05);
  rim(X1 - 2.3, X1 + .15, Zf - .35, Zf - .15);
  rim(X1 + .05, X1 + .25, -8, Zf - .15);
  // the corner notch: slab opening is a small step
  slab(bld, X1 - 2.3, X1 + .15, Zf - 2.1, Zf - .15, topY + .36, .06, mEdge);

  // stair + lift core on the +x face (rises above the roof) and the water-tank room
  slab(bld, 1.4, 4.65, -8.95, -4.5, topY + .36, 2.5, mWhite);
  slab(bld, 1.2, 4.9, -9.2, -4.3, topY + 2.9, .22, mWhite);                    // canopy slab
  slab(bld, -.9, 1.3, -6.2, -3.6, topY + .36, 2.7, mWhite);                    // tank room
  slab(bld, -1.1, 1.5, -6.4, -3.4, topY + 3.05, .2, mWhite);
  // small shed behind the plot wall
  slab(bld, -9.5, -7.5, -11.5, -9.2, .14, 2.6, mWhite);
  slab(bld, -9.3, -7.7, -11.3, -9.4, .14, 2.3, mSoft);

  /* ---------------- jali screens ---------------- */
  const jt = jaliTexture();
  const jm = new THREE.MeshStandardMaterial({ map: jt, roughness: 1 });
  const jh = topY - (.14 + ST);
  const jali = (w, d, x, y, z, rx, ry) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, jh, d), jm); m.position.set(x, y + jh / 2, z);
    m.castShadow = m.receiveShadow = true; bld.add(m); return m;
  };
  jali(2.5, .16, -3.15, .14 + ST, Zf + .06);                                   // left end of the front face
  jali(.16, 3.6, X1 + .06, .14 + ST, -6.7);                                    // tall screen on the core, +x face
  const tall = new THREE.Mesh(new THREE.BoxGeometry(.16, 2.6, 3.6), mWhite);
  tall.position.set(X1 + .06, topY + .36, -6.7); tall.castShadow = true; bld.add(tall);

  /* ---------------- context massing, placed from the render's isometric view ---------------- */
  // convert a ground point seen in the original 2400px render to world x,z (origin = nearest building corner)
  const gp = (sx, sy) => { const a = (sx - 1157) * .03854, b = (sy - 930) * .06674; const u = (a + b) / 2, v = (b - a) / 2; return [4.5 + u, 4.5 + v]; };
  const ctxDefs = [ // nearest ground vertex in the render (px), height m, length along x, length along z
    [645, 740, 8.4, 10.2, 13.5], [125, 305, 12, 5, 17], [1170, 140, 9.5, 9.2, 10], [1690, 170, 9, 10.4, 12],
    [1850, 770, 8.5, 13, 9.6], [335, 1075, 5.6, 9, 5], [430, 1150, 2.5, 6.5, 6], [2130, 1215, 6.2, 20, 10], [1440, 1110, 2.3, 4, 5],
    [-130, 560, 11, 8, 8], [900, -120, 10, 10, 10], [2380, 600, 7, 9, 12]
  ];
  const grow = [];
  ctxDefs.forEach((c, i) => {
    const p = gp(c[0], c[1]);
    const b = slab(world, p[0] - c[3], p[0], p[1] - c[4], p[1], 0, c[2]);
    b.userData.d = .1 + i * .06; grow.push(b);
  });

  // fill the wider neighbourhood on a loose street grid so the model never turns to empty ground
  const taken = ctxDefs.map((c) => { const p = gp(c[0], c[1]); return [p[0] - c[3] - 1, p[0] + 1, p[1] - c[4] - 1, p[1] + 1]; });
  taken.push([-14, 9, -17, 12.5]);                                        // the plot itself
  let seed2 = 5; const r2 = () => (seed2 = (seed2 * 16807) % 2147483647) / 2147483647;
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
    const w = 9 + r2() * 5, d = 9 + r2() * 5, x1 = i * 21 + 5 + r2() * 3, z1 = j * 21 + 2 + r2() * 3, h = 2.5 + r2() * 8;
    const bx = [x1 - w, x1, z1 - d, z1];
    if (taken.some((t) => bx[0] < t[1] && bx[1] > t[0] && bx[2] < t[3] && bx[3] > t[2])) continue;
    const b = slab(world, bx[0], bx[1], bx[2], bx[3], 0, h); b.userData.d = .4 + r2() * .6; grow.push(b);
  }

  /* ---------------- camera & turntable ---------------- */
  const centre = new THREE.Vector3(0, 5, -2.2);
  const controls = new OrbitControls(cam, renderer.domElement);
  cam.position.copy(centre).add(new THREE.Vector3(1, 1, 1).multiplyScalar(60));
  controls.target.copy(centre);
  controls.enableDamping = true; controls.dampingFactor = .06; controls.enablePan = false; controls.enableZoom = false;
  controls.minPolarAngle = .62; controls.maxPolarAngle = 1.25;
  controls.autoRotate = true; controls.autoRotateSpeed = 1.5;
  renderer.domElement.style.touchAction = 'pan-y';
  let resume = 0;
  renderer.domElement.addEventListener('pointerdown', () => { controls.autoRotate = false; clearTimeout(resume); });
  renderer.domElement.addEventListener('pointerup', () => { resume = setTimeout(() => { controls.autoRotate = true; }, 2000); });

  let born = -1;
  const inst = {
    visible: true,
    tick(t) {
      if (born < 0) born = t;
      const age = t - born;
      grow.forEach((b) => { const k = easeOut(Math.max(0, Math.min(1, (age - b.userData.d) / 1.1))); b.scale.y = Math.max(k, .001); });
      controls.update();
      renderer.render(scene, cam);
      if (age > .05 && !container.classList.contains('is-live')) container.classList.add('is-live');
    }
  };
  observeSize(container, (w, h) => {
    renderer.setSize(w, h);
    const a = w / h, hh = a < 1.2 ? HALF * (1.2 / a) : HALF;
    cam.left = -hh * a; cam.right = hh * a; cam.top = hh; cam.bottom = -hh; cam.updateProjectionMatrix();
  });
  register(inst, container);

  // balcony rail with fine balusters
  function rail(parent, a, b, c, axis, y) {
    const len = Math.abs(b - a), n = Math.round(len / .26);
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(.025, 1.0, .025), mWhite, n + 1);
    const d = new THREE.Object3D();
    for (let i = 0; i <= n; i++) {
      const t = Math.min(a, b) + (len * i) / n;
      if (axis === 'x') d.position.set(t, y + .5, c); else d.position.set(c, y + .5, t);
      d.updateMatrix(); posts.setMatrixAt(i, d.matrix);
    }
    posts.castShadow = false; parent.add(posts);
    const top = axis === 'x' ? box(parent, len, .05, .05, (a + b) / 2, y + 1, c, mWhite, false) : box(parent, .05, .05, len, c, y + 1, (a + b) / 2, mWhite, false);
    return top;
  }
}

/* ------------------------------------------------------------------ *
 *  3. Studio mark in 3D
 * ------------------------------------------------------------------ */
function mark(container, paths) {
  const renderer = makeRenderer(container);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(28, 1, .1, 200); cam.position.set(0, 0, 128);
  scene.add(new THREE.AmbientLight(0xffffff, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(10, 14, 30); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, .8); rim.position.set(-20, -8, 10); scene.add(rim);
  const group = new THREE.Group(); scene.add(group);
  const cx = 70.8, cy = 67.7;
  paths.forEach((d, i) => {
    const n = d.match(/-?\d+(\.\d+)?/g).map(Number);
    const shape = new THREE.Shape();
    for (let k = 0; k < n.length; k += 2) { const x = n[k] - cx, y = -(n[k + 1] - cy); k ? shape.lineTo(x, y) : shape.moveTo(x, y); }
    const small = i >= 4;
    const geo = new THREE.ExtrudeGeometry(shape, { depth: small ? 1.2 : 9, bevelEnabled: false });
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: small ? 0x9a9a9a : 0x111111, roughness: .38, metalness: .2 }));
    mesh.position.z = small ? 8 : -4.5; group.add(mesh);
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 20), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .25 })));
  });
  group.scale.setScalar(1.15);
  const target = { x: 0, y: 0 }, cur = { x: 0, y: 0 };
  const move = (e) => { const r = container.getBoundingClientRect(); target.x = ((e.clientX - r.left) / r.width - .5) * 2; target.y = ((e.clientY - r.top) / r.height - .5) * 2; };
  window.addEventListener('pointermove', move);
  observeSize(container, (w, h) => { renderer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); });
  register({ visible: true, tick(t) {
    cur.x += (target.x - cur.x) * .06; cur.y += (target.y - cur.y) * .06;
    group.rotation.y = (reduced ? 0 : t * .35) + cur.x * .7;
    group.rotation.x = cur.y * .45;
    group.position.y = reduced ? 0 : Math.sin(t * .8) * 1.2;
    renderer.render(scene, cam);
  } }, container);
}

/* ------------------------------------------------------------------ *
 *  5. Stage: one fixed canvas that draws the page's images as WebGL planes
 *     (scroll-velocity bend, hover ripple, slow parallax zoom, wipe reveal)
 *     plus a pointer-following preview for list rows.
 * ------------------------------------------------------------------ */
const stageVert = `
uniform vec2 uBend;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec3 p = position;
  p.y += sin(uv.x * 3.14159) * uBend.y;
  p.x += (uv.y - .5) * uBend.x;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}`;
const stageFrag = `
precision highp float;
uniform sampler2D uT;
uniform vec2 uImg, uSize, uMouse;
uniform float uHover, uTime, uOpacity, uProg, uZoom, uWipe;
varying vec2 vUv;
void main() {
  float ra = uSize.x / uSize.y, ia = uImg.x / uImg.y;
  vec2 s = ra > ia ? vec2(1., ia / ra) : vec2(ra / ia, 1.);
  vec2 c = (vUv - .5) * s / uZoom + .5;
  c.y += uProg * .035;
  vec2 d = (vUv - uMouse) * vec2(ra, 1.);
  float r = length(d);
  float w = sin(r * 20. - uTime * 2.2) * exp(-r * 4.2) * uHover;
  c += d / (r + .0001) * w * .014;
  vec4 col = texture2D(uT, c);
  float vis = uWipe < 1. ? step(1. - vUv.y, uOpacity * 1.04) : 1.;
  if (vis < .5) discard;
  gl_FragColor = vec4(col.rgb, smoothstep(0., .25, uOpacity));
  #include <colorspace_fragment>
}`;

function stage(opts) {
  opts = opts || {};
  const imgEls = Array.from(opts.images || []);
  const prevEls = Array.from(opts.previews || []);
  if (reduced || (!imgEls.length && !prevEls.length)) return null;
  const canvas = document.createElement('canvas');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' }); } catch (e) { return null; }
  canvas.className = 'gl-stage'; canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  renderer.setClearColor(0xffffff, 0);
  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(0, 1, 1, 0, -10, 10);
  let W = 1, H = 1;
  const resize = () => { W = window.innerWidth; H = window.innerHeight; renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75)); renderer.setSize(W, H, false); cam.right = W; cam.top = H; cam.updateProjectionMatrix(); };
  resize(); window.addEventListener('resize', resize);

  const geo = new THREE.PlaneGeometry(1, 1, 18, 18);
  const mk = () => new THREE.ShaderMaterial({
    vertexShader: stageVert, fragmentShader: stageFrag, transparent: true,
    uniforms: { uT: { value: null }, uImg: { value: new THREE.Vector2(1, 1) }, uSize: { value: new THREE.Vector2(1, 1) }, uMouse: { value: new THREE.Vector2(.5, .5) }, uHover: { value: 0 }, uTime: { value: 0 }, uOpacity: { value: 1 }, uProg: { value: 0 }, uZoom: { value: 1.1 }, uWipe: { value: 0 }, uBend: { value: new THREE.Vector2() } }
  });

  /* image planes that mirror DOM images */
  const planes = imgEls.map((el) => {
    const m = mk(); const mesh = new THREE.Mesh(geo, m); mesh.visible = false; scene.add(mesh);
    return { el, mesh, m, ready: false, hover: 0, tx: .5, ty: .5, inside: false, rev: el.closest('.reveal') || null, box: el.parentElement };
  });
  const loader5 = new THREE.TextureLoader();
  const tryReady = (pl) => {
    const im = pl.el;
    if (pl.ready || pl.loading || !im.complete || !im.currentSrc) return;
    pl.loading = true;
    loader5.load(im.currentSrc, (t) => {
      t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
      pl.m.uniforms.uT.value = t; pl.m.uniforms.uImg.value.set(t.image.width, t.image.height);
      pl.ready = true; pl.box.classList.add('gl-ready');
    }, undefined, () => { pl.loading = false; });
  };
  window.addEventListener('mousemove', (e) => { mx = e.clientX; my = e.clientY; }, { passive: true });
  let mx = -1e4, my = -1e4;

  /* pointer-following preview for rows */
  const prev = { mesh: null, m: null, pos: new THREE.Vector2(-1e4, -1e4), tgt: new THREE.Vector2(), on: 0, want: 0, cache: new Map(), cur: null, vel: new THREE.Vector2() };
  if (prevEls.length) {
    prev.m = mk(); prev.m.uniforms.uZoom.value = 1.15; prev.mesh = new THREE.Mesh(geo, prev.m); prev.mesh.visible = false; prev.mesh.renderOrder = 5; scene.add(prev.mesh);
    const load = new THREE.TextureLoader();
    prevEls.forEach((row) => {
      const url = row.getAttribute('data-gl-preview');
      const get = () => { if (!prev.cache.has(url)) { prev.cache.set(url, null); load.load(url, (t) => { t.colorSpace = THREE.SRGBColorSpace; prev.cache.set(url, t); }); } };
      row.addEventListener('mouseenter', (e) => { get(); prev.cur = url; prev.want = 1; if (prev.on < .02) { prev.pos.set(e.clientX + 220, e.clientY); } });
      row.addEventListener('mouseleave', () => { prev.want = 0; });
      row.addEventListener('focusin', get);
    });
  }

  let lastY = window.scrollY, vSm = 0, last = performance.now(), t = 0, running = true;
  const frame = (now) => {
    requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    const dt = Math.min((now - last) / 1000, .05); last = now; t += dt;
    const y = window.scrollY; const v = dt ? (y - lastY) / dt / 1000 : 0; lastY = y;
    vSm += (Math.max(-1.6, Math.min(1.6, v)) - vSm) * Math.min(1, dt * 7);
    let any = false;
    planes.forEach((pl) => {
      tryReady(pl);
      const el = pl.box, show = pl.ready && el.offsetParent !== null;
      if (!show) { pl.mesh.visible = false; return; }
      const r = el.getBoundingClientRect();
      if (r.bottom < -80 || r.top > H + 80 || r.width < 2) { pl.mesh.visible = false; return; }
      const op = pl.rev ? parseFloat(getComputedStyle(pl.rev).opacity) : 1;
      const u = pl.m.uniforms;
      pl.mesh.visible = op > .005; if (!pl.mesh.visible) return;
      any = true;
      pl.mesh.position.set(r.left + r.width / 2, H - (r.top + r.height / 2), 0);
      pl.mesh.scale.set(r.width, r.height, 1);
      const inside = mx >= r.left && mx <= r.right && my >= r.top && my <= r.bottom;
      pl.hover += ((inside ? 1 : 0) - pl.hover) * Math.min(1, dt * 4);
      if (inside) { pl.tx = (mx - r.left) / r.width; pl.ty = 1 - (my - r.top) / r.height; }
      u.uMouse.value.x += (pl.tx - u.uMouse.value.x) * Math.min(1, dt * 10); u.uMouse.value.y += (pl.ty - u.uMouse.value.y) * Math.min(1, dt * 10);
      u.uHover.value = pl.hover; u.uTime.value = t; u.uOpacity.value = op; u.uWipe.value = pl.rev ? 0 : 1;
      u.uSize.value.set(r.width, r.height);
      u.uProg.value = Math.max(-1, Math.min(1, ((r.top + r.height / 2) - H / 2) / H));
      u.uZoom.value = 1.1 + pl.hover * .06;
      u.uBend.value.set(vSm * .012, -vSm * .03);
    });
    if (prev.mesh) {
      prev.on += (prev.want - prev.on) * Math.min(1, dt * 7);
      const tex = prev.cache.get(prev.cur);
      const show = prev.on > .01 && tex;
      prev.mesh.visible = !!show;
      if (show) {
        any = true;
        const w = Math.min(300, W * .22), h = w * 1.26;
        prev.tgt.set(Math.min(mx + 230, W - w / 2 - 24), Math.max(h / 2 + 90, Math.min(my, H - h / 2 - 24)));
        const px = prev.pos.x, py = prev.pos.y;
        prev.pos.x += (prev.tgt.x - prev.pos.x) * Math.min(1, dt * 6); prev.pos.y += (prev.tgt.y - prev.pos.y) * Math.min(1, dt * 6);
        prev.vel.set((prev.pos.x - px) / Math.max(dt, .001), (prev.pos.y - py) / Math.max(dt, .001));
        const u = prev.m.uniforms;
        if (u.uT.value !== tex) { u.uT.value = tex; u.uImg.value.set(tex.image.width, tex.image.height); }
        const k = .6 + .4 * prev.on;
        prev.mesh.position.set(prev.pos.x, H - prev.pos.y, 1); prev.mesh.scale.set(w * k, h * k, 1);
        u.uSize.value.set(w, h); u.uOpacity.value = prev.on; u.uWipe.value = 0; u.uTime.value = t; u.uHover.value = .6;
        u.uBend.value.set(Math.max(-.5, Math.min(.5, prev.vel.x * -.0006)), Math.max(-.3, Math.min(.3, prev.vel.y * .0004)));
      }
    }
    if (any || stage.dirty) renderer.render(scene, cam);
    stage.dirty = any;
  };
  requestAnimationFrame(frame);
  return { canvas };
}

window.RKGL = { hero, viewer, clay, mark, stage, models: Object.keys(MODELS) };
