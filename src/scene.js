import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const ACCENT = 0x2b2dff, BG = 0xf5f4f0;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t) => 1 - Math.pow(1 - t, 3);

/** Détecte un GPU faible : rendu logiciel, peu de RAM/CPU, économie de données. */
export function detectLowPower() {
  if (new URLSearchParams(location.search).has('hq')) return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2') || document.createElement('canvas').getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const r = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    if (/swiftshader|llvmpipe|software|basic render/i.test(r)) return true;
  } catch { return true; }
  return (navigator.deviceMemory || 4) < 4 || (navigator.hardwareConcurrency || 4) < 4 || !!navigator.connection?.saveData;
}

function bar(a, b, r, mat) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, A.distanceTo(B), 16), mat);
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  return m;
}

export function initScene(canvas, { reduced = false } = {}) {
  const lowPower = reduced || detectLowPower();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !lowPower, powerPreference: 'high-performance' });
  const dprCap = lowPower ? 1.5 : 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(3, 5, 4);
  scene.add(key);

  // Décor : socle + disque d'accent derrière (donne de quoi réfracter au verre)
  const stone = new THREE.MeshStandardMaterial({ color: 0xe6e3da, roughness: 0.55 });
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.8, 0.7, 64), stone);
  plinth.position.y = -0.35;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.02, 8, 96), new THREE.MeshBasicMaterial({ color: ACCENT }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.001;
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.35, 64), new THREE.MeshBasicMaterial({ color: ACCENT }));
  disc.position.set(0, 1.0, -1.8);
  scene.add(plinth, ring, disc);

  // Matériau : verre si GPU OK, sinon standard translucide
  const glass = lowPower
    ? new THREE.MeshStandardMaterial({ color: 0xcfd6ff, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.6 })
    : new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 1, thickness: 0.9, roughness: 0.04, ior: 1.5, attenuationColor: new THREE.Color(0xdfe2ff), attenuationDistance: 3, envMapIntensity: 1.3 });
  const capMat = new THREE.MeshStandardMaterial({ color: ACCENT, roughness: 0.3, metalness: 0.4 });

  // 1. Assiette
  const plate = new THREE.Group();
  const prof = [[0,0],[0.8,0],[0.86,0.04],[1.45,0.26],[1.52,0.32],[1.45,0.33],[0.82,0.11],[0,0.1]].map(([x, y]) => new THREE.Vector2(x, y));
  plate.add(new THREE.Mesh(new THREE.LatheGeometry(prof, lowPower ? 40 : 72), glass));
  plate.position.y = 0.15;

  // 2. Flacon
  const bottle = new THREE.Group();
  const bp = [[0,0],[0.8,0],[0.95,0.12],[0.95,1.3],[0.82,1.45],[0.3,1.5],[0.3,1.7],[0,1.7]].map(([x, y]) => new THREE.Vector2(x, y));
  bottle.add(new THREE.Mesh(new THREE.LatheGeometry(bp, lowPower ? 40 : 72), glass));
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.55, 40), capMat);
  cap.position.y = 1.95;
  bottle.add(cap);
  bottle.position.y = -0.1;

  // 3. Cintre
  const hanger = new THREE.Group();
  const r = 0.07;
  const hook = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.85, 0), new THREE.Vector3(0, 1.25, 0), new THREE.Vector3(0.25, 1.5, 0),
    new THREE.Vector3(0.05, 1.78, 0), new THREE.Vector3(-0.25, 1.6, 0)]), 40, r, 12), glass);
  const L = [-1.55, 0.05, 0], R = [1.55, 0.05, 0], T = [0, 0.85, 0];
  hanger.add(hook, bar(T, L, r, glass), bar(T, R, r, glass), bar(L, R, r, glass));
  for (const p of [L, R, T]) { const j = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 12), glass); j.position.set(...p); hanger.add(j); }
  hanger.position.y = 0.4;
  hanger.userData.k = 1.2;

  const items = [plate, bottle, hanger];
  const stage = new THREE.Group();
  stage.add(...items);
  scene.add(stage);

  let progress = 0, running = false, visible = true, raf = 0, w = 0, h = 0;
  const clock = new THREE.Clock();

  function layout() {
    const rect = canvas.getBoundingClientRect();
    w = Math.max(1, rect.width); h = Math.max(1, rect.height);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const portrait = w / h < 1;
    camera.position.set(0, 2.1, portrait ? 11.5 / Math.max(0.55, w / h) * 0.62 : 9.5);
    camera.lookAt(0, 0.9, 0);
    camera.setViewOffset(w, h, 0, portrait ? -h * 0.10 : 0, w, h);
    camera.updateProjectionMatrix();
    render();
  }

  function update(t) {
    const pos = progress * 2;
    items.forEach((o, i) => {
      const wgt = clamp(1 - Math.abs(pos - i) * 1.7);
      const s = ease(wgt);
      o.visible = s > 0.002;
      o.scale.setScalar(Math.max(0.0001, s * (o.userData.k || 1)));
      o.rotation.y = progress * Math.PI * 3 + i * 1.2 + (reduced ? 0 : t * 0.35);
    });
    disc.position.x = (progress - 0.5) * 0.6;
  }

  function render() { update(reduced ? 0 : clock.elapsedTime); renderer.render(scene, camera); }
  function loop() { if (!running) return; clock.getDelta(); render(); raf = requestAnimationFrame(loop); }
  function sync() {
    const should = visible && !document.hidden && !reduced;
    if (should && !running) { running = true; clock.start(); raf = requestAnimationFrame(loop); }
    else if (!should && running) { running = false; cancelAnimationFrame(raf); }
  }

  new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }).observe(canvas);
  document.addEventListener('visibilitychange', sync);
  new ResizeObserver(layout).observe(canvas);
  layout();
  sync();
  canvas.classList.add('is-ready');

  return {
    lowPower,
    setProgress(p) { progress = clamp(p); if (!running) render(); },
  };
}
