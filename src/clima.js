/* Atmosfera: chuva ao redor da camera, asfalto molhado e rastro das lanternas. */
import * as THREE from 'three';
import { state } from './estado.js';
import { LOW_END, REDUCED_MOTION, camera, scene } from './nucleo.js';
import { roadMatH, roadMatV } from './ruas.js';
import { car } from './carro.js';

// asfalto molhado: menos rugoso e mais reflexivo que o seco
for (const m of [roadMatV, roadMatH]) {
  m.roughness = 0.34;
  m.metalness = 0.5;
  m.envMapIntensity = 1.25;
  m.needsUpdate = true;
}

/* --- chuva: um unico draw call; a queda acontece no vertex shader --- */
const GOTAS = REDUCED_MOTION ? 0 : (LOW_END ? 500 : 2200);
const pos = new Float32Array(GOTAS * 6);
const ponta = new Float32Array(GOTAS * 2);
for (let i = 0; i < GOTAS; i++) {
  // Math.random: nao consome o sorteio com semente que desenha a cidade
  const x = Math.random() * 70, y = Math.random() * 34, z = Math.random() * 70;
  pos.set([x, y, z, x, y, z], i * 6);
  ponta[i * 2 + 1] = 1;
}
const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
geo.setAttribute('ponta', new THREE.BufferAttribute(ponta, 1));
const chuvaMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { uT: { value: 0 }, uCam: { value: new THREE.Vector3() } },
  vertexShader: `
    attribute float ponta;
    uniform float uT;
    uniform vec3 uCam;
    varying float vA;
    void main() {
      vec3 p = position;
      p.y = mod(p.y - uT * 34.0, 34.0) + ponta * 0.85;
      p.x = mod(p.x - uCam.x, 70.0) - 35.0 + uCam.x + ponta * 0.07;
      p.z = mod(p.z - uCam.z, 70.0) - 35.0 + uCam.z;
      vA = (1.0 - ponta) * (1.0 - smoothstep(14.0, 35.0, distance(p.xz, uCam.xz)));
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    }`,
  fragmentShader: `
    varying float vA;
    void main() { gl_FragColor = vec4(0.55, 0.72, 1.0, vA * 0.34); }`
});
const chuva = new THREE.LineSegments(geo, chuvaMat);
chuva.frustumCulled = false;
scene.add(chuva);

/* --- rastro das lanternas: fita que some em direcao a cauda --- */
const N = 26;
function fita(lado) {
  const g = new THREE.BufferGeometry();
  const p = new Float32Array(N * 6), c = new Float32Array(N * 6);
  const idx = [];
  for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, toneMapped: false
  }));
  mesh.frustumCulled = false;
  scene.add(mesh);
  return { lado, g, p, c, hist: [] };
}
const fitas = [fita(-0.66), fita(0.66)];
const tmp = new THREE.Vector3();

let relogio = 0;
export function clima(dt) {
  relogio += dt;
  chuvaMat.uniforms.uT.value = relogio % 1000;
  chuvaMat.uniforms.uCam.value.copy(camera.position);

  const forca = Math.min(1, Math.max(0, (Math.abs(state.speed) - 12) / 18)) * (state.boosting ? 1 : 0.55);
  car.updateMatrixWorld();
  for (const f of fitas) {
    tmp.set(f.lado, 0.72, -2.0);
    car.localToWorld(tmp);
    const ult = f.hist[0];
    if (ult && Math.hypot(tmp.x - ult.x, tmp.z - ult.z) > 8) f.hist.length = 0; // teleporte
    f.hist.unshift({ x: tmp.x, y: tmp.y + state.y * 0, z: tmp.z, k: forca });
    if (f.hist.length > N) f.hist.pop();
    for (let i = 0; i < N; i++) {
      const h = f.hist[Math.min(i, f.hist.length - 1)];
      const fade = h.k * (1 - i / (N - 1)) ** 2;
      f.p.set([h.x, h.y - 0.07, h.z, h.x, h.y + 0.07, h.z], i * 6);
      const r = state.boosting ? 0.25 : 1.0, gr = state.boosting ? 0.75 : 0.06, b = state.boosting ? 1.0 : 0.14;
      f.c.set([r * fade, gr * fade, b * fade, r * fade, gr * fade, b * fade], i * 6);
    }
    f.g.attributes.position.needsUpdate = true;
    f.g.attributes.color.needsUpdate = true;
  }
}
