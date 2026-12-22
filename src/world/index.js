// Runs one 3D place in a canvas. Same contract as Scenes.attach: update(name, sky, {w, h}) and stop().
import * as T from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { makeSky } from './kit.js';
import { PLACES } from './scenes.js';

function attach(canvas, { fps = 30, quality = 2, still = false } = {}) {
  const gl = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power', preserveDrawingBuffer: still }); gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap; gl.shadowMap.autoUpdate = false;
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), pm = new T.PMREMGenerator(gl); let S = null, alive = true, paused = false, last = 0, clock = 40, before = 0, size = '', drop = 1, slow = 0, want = null;
  const free = (x) => x.traverse?.((o) => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) { for (const k in m) m[k]?.isTexture && m[k].dispose(); m.dispose(); } o.dispose?.(); });
  function build(name) {
    if (S) { free(S.scene); S.env?.dispose(); S.comp.dispose(); }
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(42, 1, 0.5, 2000), place = PLACES[name](scene, quality), sky = makeSky(place.sky); scene.add(sky.mesh); scene.fog = new T.FogExp2('#000', place.fog || 0.0016);
    const sun = new T.DirectionalLight('#fff', 1), hemi = new T.HemisphereLight('#fff', '#444', 1), r = place.shadow; sun.castShadow = true; sun.shadow.mapSize.setScalar(quality > 1 ? 2048 : 1024); Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: r * 6 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06 * (r / 40); scene.add(sun, sun.target, hemi);
    const rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: quality > 1 ? 4 : 2 }), comp = new EffectComposer(gl, rt), bloom = new UnrealBloomPass(new T.Vector2(4, 4), place.bloom, 0.55, 0.82); comp.addPass(new RenderPass(scene, cam)); comp.addPass(bloom); comp.addPass(new OutputPass());
    S = { name, scene, cam, place, sky, sun, hemi, comp, e: null, env: null }; size = '';
  }
  function light(s) { // colours of the hour, from the same source as the 2D sky
    const c = (h) => new T.Color(h), [top, low, far, near] = s.colors, a = s.along, dark = s.day ? 0 : Math.min(1, Math.max(0, 1 - [1, 3, 5].reduce((n, i) => n + parseInt(top.slice(i, i + 2), 16), 0) / 260) * 1.35), hi = s.height;
    const az = Math.PI * (0.86 - 0.72 * a), up = s.day ? 0.015 + hi * 0.34 : 0.2 + hi * 0.13, sun = new T.Vector3(Math.cos(az) * 0.62, up, -Math.sin(az)).normalize();
    const glow = s.day ? c('#ff9a4a').lerp(c('#fff1d6'), Math.min(1, hi * 1.5)) : c('#8fa6d8'), k = s.day ? 1.35 : 1.25;
    const e = { day: s.day, dark, sun, glow, top: c(top).multiplyScalar(k), low: c(low).multiplyScalar(s.day ? 1.35 : 1.25), far: c(far), near: c(near) }, { sky, sun: L, hemi, scene, place } = S; S.e = e;
    sky.u.top.value.copy(e.top); sky.u.low.value.copy(e.low); sky.u.glow.value.copy(glow).multiplyScalar(s.day ? 1 : 0.5); sky.u.sun.value.copy(sun); sky.u.day.value = s.day ? 1 : 0; sky.u.dark.value = dark;
    // The light comes a little from the front, so buildings are never only silhouettes.
    const at = new T.Vector3(...(place.lightAt || [0, 0, 0])), d = new T.Vector3(sun.x * 1.3 - 0.35, Math.max(0.36, sun.y * 2), 0.62).normalize(); if (place.light) d.set(...place.light).normalize(); L.target.position.copy(at); L.position.copy(at).addScaledVector(d, place.shadow * 3); L.color.copy(s.day ? c('#ff9b52').lerp(c('#fff0d8'), Math.min(1, hi * 1.6)) : c('#9db4ea')); L.intensity = s.day ? 1.6 + hi * 1.6 : 1; hemi.color.copy(e.low).lerp(e.top, 0.35).lerp(c('#ffffff'), 0.25); hemi.groundColor.copy(e.near).lerp(c('#a08a70'), 0.35); hemi.intensity = s.day ? 0.8 : 0.45; scene.fog.color.copy(e.low);
    const es = new T.Scene(), copy = sky.mesh.clone(); copy.scale.setScalar(50); es.add(copy); const old = S.env; S.env = pm.fromScene(es, 0, 0.1, 100); scene.environment = S.env.texture; scene.environmentIntensity = s.day ? 0.5 : 0.5; old?.dispose(); gl.shadowMap.needsUpdate = true;
  }
  function frame() { if (!S?.e) return; S.sky.u.time.value = clock; S.place.cam(clock, S.cam); S.sky.mesh.position.copy(S.cam.position); S.place.tick(clock, S.e, S.cam); S.comp.render(); }
  const loop = (now) => { if (!alive || still) return; requestAnimationFrame(loop); if (paused || document.hidden || now - last < 1000 / fps - 3) return; const gap = now - before, d = Math.min(0.1, gap / 1000);
    // A graphics chip that cannot keep up gets a smaller picture instead of a slow PC.
    slow = gap < 1000 && gap > 1600 / fps ? slow + 1 : Math.max(0, slow - 0.5); if (slow > 45 && drop > 0.5 && want) { slow = 0; drop *= 0.8; resize(want); }
    before = last = now; if (!calm.matches) { clock += d; frame(); } };
  if (!still) requestAnimationFrame(loop);
  function resize({ w, h, scale = 1 }) { const k = scale * drop, z = `${w}x${h}x${k}`; if (z === size) return; size = z; gl.setPixelRatio(k); gl.setSize(w, h, false); S.comp.setPixelRatio(k); S.comp.setSize(w, h); S.cam.aspect = w / h; S.cam.fov = w / h < 1.5 ? 50 : 42; S.cam.updateProjectionMatrix(); }
  let key = '';
  return { stop() { alive = false; if (S) { free(S.scene); S.env?.dispose(); S.comp.dispose(); S = null; } pm.dispose(); gl.dispose(); gl.forceContextLoss(); }, pause(on) { paused = on; },
    update(name, sky, o) { const fresh = S?.name !== name; if (fresh) build(name); want = o; resize(o); const k = JSON.stringify(sky.colors) + sky.along.toFixed(3); if (fresh || k !== key) { key = k; light(sky); } if (fresh || still || calm.matches) frame(); } };
}
globalThis.World = { NAMES: Object.keys(PLACES), attach };
