// Product-photography renderer for Athion's hardware frames. One shot per page
// load: studio.html#<shot> renders SHOTS[shot] with a thin-lens camera, soft
// shadows and anti-aliasing by accumulating many jittered samples, then grades
// the linear result (tone map, saturation, vignette, grain) to the canvas.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { SHOTS } from './shots.js';

const shot = SHOTS[decodeURIComponent(location.hash.slice(1))];
const W = innerWidth, H = innerHeight;
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
document.body.appendChild(renderer.domElement);

const loader = new GLTFLoader();
const node = (root, name) => { let f; root.traverse(o => { if (!f && (o.userData.name === name || o.name === name)) f = o; }); return f; };

// Same rule as the rack plan: largest extent -> x, smallest -> y, front = +z.
function orient(obj, hint, flip) {
  obj.updateMatrixWorld(true);
  const sz = new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3());
  const arr = [sz.x, sz.y, sz.z];
  const hi = arr.indexOf(Math.min(...arr)), wi = arr.indexOf(Math.max(...arr)), di = [0, 1, 2].find(i => i !== hi && i !== wi);
  const ax = i => new THREE.Vector3(i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0);
  const ex = ax(wi), ey = ax(hi), ez = ax(di);
  if (new THREE.Vector3().crossVectors(ex, ey).dot(ez) < 0) ez.negate();
  const g = new THREE.Group();
  g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(ex, ey, ez).transpose());
  g.add(obj); g.updateMatrixWorld(true);
  const gb = new THREE.Box3().setFromObject(g); const mid = (gb.min.z + gb.max.z) / 2;
  let front = true;
  if (hint) { const n = node(obj, hint); if (n) front = new THREE.Box3().setFromObject(n).getCenter(new THREE.Vector3()).z > mid; }
  else {
    let lo = 0, hi2 = 0; const t = (gb.max.z - gb.min.z) * 0.1, v = new THREE.Vector3();
    obj.traverse(o => { if (!o.isMesh) return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i += 3) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); if (v.z < gb.min.z + t) lo++; else if (v.z > gb.max.z - t) hi2++; } });
    front = hi2 >= lo;
  }
  if (flip) front = !front;
  if (!front) { g.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), Math.PI); g.updateMatrixWorld(true); }
  const w = new THREE.Group(); w.add(g); return w;
}

const HINT = { sw: [null], udm: [null], uci: ['LCM.001'], u7: [null] };
async function device(m) {
  const gltf = await loader.loadAsync(`/public/rack/models/${m.model}.gltf`);
  const root = gltf.scene;
  for (const name of m.hide ?? []) { const n = node(root, name); if (n) n.visible = false; }
  for (const name of m.plain ?? []) {
    const n = node(root, name); if (!n) continue;
    root.updateMatrixWorld(true);
    const mesh = n.isMesh ? n : n.getObjectByProperty('isMesh', true);
    const bb = new THREE.Box3().setFromObject(n); const sz = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3());
    const thin = [sz.x, sz.y, sz.z].indexOf(Math.min(sz.x, sz.y, sz.z));
    const r = Math.max(sz.x, sz.y, sz.z) / 2, t = Math.min(sz.x, sz.y, sz.z);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r, t, 128), [].concat(mesh.material)[0]);
    if (thin === 0) disc.rotation.z = Math.PI / 2; else if (thin === 2) disc.rotation.x = Math.PI / 2;
    disc.position.copy(c); n.visible = false; root.add(disc);
  }
  root.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    for (const mt of [].concat(o.material)) {
      if (mt.emissive) mt.emissiveIntensity = (m.emissive ?? 1) * (mt.emissiveIntensity ?? 1);
      if (shot.envIntensity != null) mt.envMapIntensity = shot.envIntensity;
      if (m.tune) m.tune(mt, o);
    }
  });
  let g;
  if (m.model === 'u7') { g = new THREE.Group(); g.add(root); }
  else g = orient(root, HINT[m.model][0], m.flip);
  g.updateMatrixWorld(true);
  // Front face at z = 0, centred on x, bottom at y = m.y (metres).
  const b = new THREE.Box3().setFromObject(g); const c = b.getCenter(new THREE.Vector3());
  const holder = new THREE.Group(); holder.add(g);
  g.position.set(-c.x, -b.min.y, -b.max.z);
  holder.position.set(m.x ?? 0, m.y ?? 0, m.z ?? 0);
  if (m.rot) holder.rotation.set(...m.rot);
  return holder;
}

// The environment is a black room with a few softboxes, like a product studio.
function environment(boxes) {
  const env = new THREE.Scene(); env.background = new THREE.Color(0);
  for (const s of boxes) {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(...(s.color ?? [1, 1, 1])).multiplyScalar(s.intensity), side: THREE.DoubleSide });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(s.size[0], s.size[1]), mat);
    p.position.set(...s.pos); p.lookAt(0, 0, 0); env.add(p);
  }
  const pm = new THREE.PMREMGenerator(renderer);
  const t = pm.fromScene(env, 0.02).texture; pm.dispose(); return t;
}

// Paint over printed markings (product names) on a face: cast rays at the
// corners of a front-face rectangle, find the texels they land on, and fill that
// box in the base colour map with the colour just outside it.
async function erase(scene, [x0, y0, x1, y1]) {
  const rc = new THREE.Raycaster(); const uvs = []; let mat;
  for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
    rc.set(new THREE.Vector3(x, y, 0.05), new THREE.Vector3(0, 0, -1));
    const hit = rc.intersectObject(scene, true).find(h => h.uv && h.object.material?.map);
    if (!hit) return; uvs.push(hit.uv); mat = hit.object.material;
  }
  for (const tex of [mat.map]) {
    if (!tex) continue;
    const img = tex.image; const cw = img.width, ch = img.height;
    let cv = tex.userData.canvas;
    if (!cv) { cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; cv.getContext('2d').drawImage(img, 0, 0); tex.userData.canvas = cv; }
    const ctx = cv.getContext('2d');
    const us = uvs.map(u => u.x * cw), vs = uvs.map(u => (tex.flipY ? 1 - u.y : u.y) * ch);
    const px0 = Math.floor(Math.min(...us)), px1 = Math.ceil(Math.max(...us)), py0 = Math.floor(Math.min(...vs)), py1 = Math.ceil(Math.max(...vs));
    const d = ctx.getImageData(px0 - 3, py0 - 3, 1, 1).data;
    ctx.fillStyle = `rgb(${d[0]},${d[1]},${d[2]})`; ctx.fillRect(px0, py0, px1 - px0, py1 - py0);
    tex.image = cv; tex.needsUpdate = true;
  }
}

const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

async function main() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0);
  scene.environment = environment(shot.env ?? []);
  scene.environmentIntensity = shot.envScale ?? 1;
  for (const m of shot.models) scene.add(await device(m));
  if (shot.build) shot.build(scene, THREE);
  scene.updateMatrixWorld(true);
  for (const e of shot.erase ?? []) await erase(scene, e);

  const spots = (shot.spots ?? []).map(s => {
    const L = new THREE.SpotLight(new THREE.Color(...(s.color ?? [1, 1, 1])), s.intensity, 0, s.angle ?? 0.5, s.penumbra ?? 1, 2);
    L.position.set(...s.pos); L.target.position.set(...(s.target ?? [0, 0, 0]));
    L.castShadow = s.shadow !== false; L.shadow.mapSize.set(2048, 2048); L.shadow.bias = s.bias ?? -0.00005; L.shadow.normalBias = 0.0005;
    L.shadow.camera.near = 0.02; L.shadow.camera.far = 6;
    scene.add(L, L.target); return { L, s, base: L.position.clone() };
  });

  const cam = new THREE.PerspectiveCamera(shot.camera.fov, W / H, shot.camera.near ?? 0.005, 20);
  cam.position.set(...shot.camera.pos); cam.lookAt(new THREE.Vector3(...shot.camera.target));
  if (shot.camera.roll) cam.rotateZ(shot.camera.roll);
  const basePos = cam.position.clone(), baseQ = cam.quaternion.clone();
  const focus = shot.camera.focus ?? basePos.distanceTo(new THREE.Vector3(...shot.camera.target));
  const ap = shot.camera.aperture ?? 0;

  const N = shot.samples ?? 64;
  const opts = { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false };
  const rtS = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
  let rtA = new THREE.WebGLRenderTarget(W, H, opts), rtB = new THREE.WebGLRenderTarget(W, H, opts);
  const qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
  const avg = new THREE.ShaderMaterial({ uniforms: { a: { value: null }, b: { value: null }, w: { value: 1 } }, vertexShader: vs,
    fragmentShader: 'uniform sampler2D a, b; uniform float w; varying vec2 vUv; void main(){ gl_FragColor = mix(texture2D(a, vUv), texture2D(b, vUv), w); }' });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), avg); const qs = new THREE.Scene(); qs.add(quad);

  const right = new THREE.Vector3(), up = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    const r = ap * Math.sqrt((i + 0.5) / N), th = i * 2.399963;
    const ox = r * Math.cos(th), oy = r * Math.sin(th);
    right.set(1, 0, 0).applyQuaternion(baseQ); up.set(0, 1, 0).applyQuaternion(baseQ);
    cam.quaternion.copy(baseQ); cam.position.copy(basePos).addScaledVector(right, ox).addScaledVector(up, oy); cam.updateMatrixWorld();
    const n = cam.near, top = n * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2), wd = top * cam.aspect;
    const sx = -ox * n / focus + (halton(i + 1, 2) - 0.5) * 2 * wd / W, sy = -oy * n / focus + (halton(i + 1, 3) - 0.5) * 2 * top / H;
    cam.projectionMatrix.makePerspective(-wd + sx, wd + sx, top + sy, -top + sy, n, cam.far);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    for (const { L, s, base } of spots) { const rr = (s.radius ?? 0) * Math.sqrt(halton(i + 1, 5)), t2 = halton(i + 1, 7) * 6.2832; L.position.copy(base).add(new THREE.Vector3(rr * Math.cos(t2), rr * Math.sin(t2), 0)); }
    renderer.setRenderTarget(rtS); renderer.render(scene, cam);
    avg.uniforms.a.value = rtA.texture; avg.uniforms.b.value = rtS.texture; avg.uniforms.w.value = 1 / (i + 1);
    renderer.setRenderTarget(rtB); renderer.render(qs, qc);
    [rtA, rtB] = [rtB, rtA];
    if (i % 4 === 3) await new Promise(r => requestAnimationFrame(r));
  }

  const g = shot.grade ?? {};
  quad.material = new THREE.ShaderMaterial({
    uniforms: { t: { value: rtA.texture }, exposure: { value: g.exposure ?? 1 }, sat: { value: g.sat ?? 0.6 }, vig: { value: g.vig ?? 0.35 }, grain: { value: g.grain ?? 3 },
      res: { value: new THREE.Vector2(W, H) }, tint: { value: new THREE.Vector3(...(g.tint ?? [1, 1, 1])) }, lift: { value: g.lift ?? 0 }, gamma: { value: g.gamma ?? 1 } },
    vertexShader: vs,
    fragmentShader: `uniform sampler2D t; uniform float exposure, sat, vig, grain, lift, gamma; uniform vec2 res; uniform vec3 tint; varying vec2 vUv;
      vec3 neutral(vec3 c){ float x = min(c.r, min(c.g, c.b)); float off = x < 0.08 ? x - 6.25 * x * x : 0.04; c -= off;
        float peak = max(c.r, max(c.g, c.b)); const float s = 0.76; if (peak < s) return c; const float d = 1. - s;
        float np = 1. - d * d / (peak + d - s); c *= np / peak; float gg = 1. - 1. / (0.15 * (peak - np) + 1.); return mix(c, np * vec3(1.), gg); }
      vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - 0.055, step(0.0031308, c)); }
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){ vec3 c = max(texture2D(t, vUv).rgb, 0.) * exposure; c = neutral(c);
        float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, sat) * tint;
        vec2 q = vUv - .5; q.x *= res.x / res.y; c *= mix(1., smoothstep(1.15, .25, length(q)), vig);
        c = pow(max(c, 0.), vec3(gamma)); c = srgb(c) + lift; c += (hash(vUv * res) - .5) * grain / 255.; gl_FragColor = vec4(c, 1.); }` });
  renderer.setRenderTarget(null); renderer.render(qs, qc);
  window.__done = true;
}
main().catch(e => { window.__err = String(e.stack || e); });
