/* Predios, janelas, skyline e postes. */
import * as THREE from 'three';
import { ROADS } from './config.js';
import { LOW_END, rand, scene } from './nucleo.js';

/* Fachada procedural. Antes: so janelas soltas sobre fundo 100% preto — de
   perto o predio virava um bloco liso ("parede sem nada"). Agora ha estrutura
   (faixa de andar + pilastras), grade de janelas 2x mais densa com estado
   apagado visivel e base de loja acesa. PRNG LOCAL de proposito: nao consome
   o rand() global, senao o layout da cidade mudaria inteiro. */
function makeWindowTexture() {
  const w = 128, h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  let seed = 0x9e3779b9;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  ctx.fillStyle = '#0c1320';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  for (let y = 0; y < h - 28; y += 16) ctx.fillRect(0, y, w, 1); // faixa de andar
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let x = 5; x < w; x += 16) ctx.fillRect(x, 0, 5, h - 28); // pilastra
  const warm = ['#ffd9a0', '#ffc46b', '#fff2cc'];
  const cool = ['#9fd8ff', '#7fb8ff', '#c8ecff'];
  for (let y = 6; y < h - 34; y += 14) {
    for (let x = 6; x < w - 8; x += 11) {
      const r = rnd();
      if (r > 0.55) {
        const pal = rnd() > 0.45 ? warm : cool;
        ctx.fillStyle = pal[Math.floor(rnd() * pal.length)];
        ctx.globalAlpha = 0.5 + rnd() * 0.5;
        ctx.fillRect(x, y, 6, 8);
      } else if (r > 0.34) {
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#17253c'; // janela apagada: a grade continua legivel
        ctx.fillRect(x, y, 6, 8);
      }
    }
  }
  ctx.globalAlpha = 1;
  // terreo: vitrine mais clara + porta central + luminarias
  ctx.fillStyle = '#1b2c44';
  ctx.fillRect(0, h - 28, w, 28);
  ctx.fillStyle = '#3a5f8a';
  ctx.fillRect(w / 2 - 5, h - 24, 10, 24);
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 ? '#ffd9a0' : '#9fd8ff';
    ctx.fillRect(6 + i * 30, h - 21, 17, 11);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
const windowTextures = Array.from({ length: 5 }, makeWindowTexture);
// fase de piscada por textura: cada grupo de predios pisca num ritmo proprio
for (const wt of windowTextures) wt.blinkSeed = rand() * Math.PI * 2;
// tonalidades variadas de concreto/vidro + janelas mais vivas = skyline menos monotona
const BUILDING_TINTS = [0x11161f, 0x1a1522, 0x101c24, 0x1d1526, 0x121a2c, 0x0f1b1a, 0x1c1a14, 0x141c28];
export const buildingMats = BUILDING_TINTS.map((tint, i) => new THREE.MeshStandardMaterial({
  color: tint, roughness: 0.68, metalness: 0.4,
  map: windowTextures[i % windowTextures.length], emissiveMap: windowTextures[i % windowTextures.length],
  emissive: 0xffffff, emissiveIntensity: 0.62, envMapIntensity: 0.75
}));
// janelas piscando: cada material de predio respira suavemente no tempo
// (muda so o emissiveIntensity do material compartilhado: custo zero)
const windowClock = { t: 0 };
export function updateWindowBlink(dt) {
  windowClock.t += dt;
  for (let i = 0; i < buildingMats.length; i++) {
    const seed = windowTextures[i % windowTextures.length].blinkSeed || 0;
    buildingMats[i].emissiveIntensity = 0.56 + Math.sin(windowClock.t * 1.7 + seed) * 0.18;
  }
}

const RAMP_DEFS = [[0, -100, -Math.PI / 2], [0, 100, Math.PI / 2], [-100, 0, 0], [100, 0, Math.PI]];
export const buildings = [];
export const neonMats = [0x00e5ff, 0xff2d95, 0xffd54f, 0x7c4dff, 0x39ff88, 0xff7043].map(
  (c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false })
);
export const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
const signGeo = new THREE.PlaneGeometry(1, 1);
// escolha estavel por posicao: nao consome rand() e nao muda o layout da cidade
const hashPick = (x, z, len) => Math.abs(Math.floor(x * 7919 + z * 104729 + Math.abs(x * z) * 31)) % len;
function addBuilding(x, z, w, d, h) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), buildingMats[Math.floor(rand() * buildingMats.length)]);
  mesh.position.set(x, h / 2, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
  // coroa neon no topo + placa vertical luminosa de vez em quando
  const neon = neonMats[hashPick(x, z, neonMats.length)];
  const cap = new THREE.Mesh(unitBoxGeo, neon);
  cap.scale.set(w * 1.04, 0.26, d * 1.04);
  cap.position.set(x, h + 0.02, z);
  scene.add(cap);
  if (!LOW_END && h > 13 && hashPick(z, x, 3) === 0) {
    const sign = new THREE.Mesh(signGeo, neon);
    sign.position.set(x + w * 0.5 + 0.07, h * 0.58, z);
    sign.rotation.y = Math.PI / 2;
    sign.scale.set(Math.min(d * 0.8, 4.4), Math.min(h * 0.55, 8), 1);
    scene.add(sign);
  }
  buildings.push({ x, z, w, d, h });
  // variedade de topo: caixa tecnica + antena com luz vermelha (1 em cada 4)
  if (hashPick(x, z, 4) === 0) {
    const box = new THREE.Mesh(unitBoxGeo, roofMat);
    box.scale.set(w * 0.4, 1.4 + rand() * 1.2, d * 0.4);
    box.position.set(x + (rand() - 0.5) * w * 0.3, h + box.scale.y / 2, z + (rand() - 0.5) * d * 0.3);
    scene.add(box);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 3.4, 6), roofMat);
    ant.position.set(box.position.x, h + box.scale.y + 1.7, box.position.z);
    scene.add(ant);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), antennaMat);
    tip.position.set(ant.position.x, ant.position.y + 1.8, ant.position.z);
    scene.add(tip);
    antennaTips.push(tip);
  }
}
const BLOCKS = [];
// materiais de detalhe de topo (declarados antes de addBuilding: a funcao roda
// durante a geracao dos quarteiroes, e const em TDZ daria ReferenceError)
const roofMat = new THREE.MeshStandardMaterial({ color: 0x1c2530, roughness: 0.6, metalness: 0.5 });
const antennaMat = new THREE.MeshStandardMaterial({ color: 0xff4d5e, roughness: 0.7, metalness: 0.3, emissive: 0xff4d40, emissiveIntensity: 0.2 });
export const antennaTips = []; // piscam em modo alarme no update
for (const bx of [-120, -40, 40, 120]) {
  for (const bz of [-120, -40, 40, 120]) BLOCKS.push([bx, bz]);
}
for (const [bx, bz] of BLOCKS) {
  const spots = [[-23, -23], [23, -23], [-23, 23], [23, 23]];
  for (const [ox, oz] of spots) {
    if (rand() > 0.72) continue;
    const x = bx + ox + (rand() - 0.5) * 4;
    const z = bz + oz + (rand() - 0.5) * 4;
    if (RAMP_DEFS.some(([rx, rz]) => Math.hypot(x - rx, z - rz) < 14)) continue;
    addBuilding(x, z, 5 + rand() * 7, 5 + rand() * 7, 7 + rand() * 20);
  }
}

const ringGeo = new THREE.BoxGeometry(1, 1, 1);
const ringMat = new THREE.MeshStandardMaterial({ color: 0x0d1320, roughness: 0.85, metalness: 0.2, emissive: 0x0a2030, emissiveIntensity: 0.6 });
const RING_COUNT = 110;
const ringMesh = new THREE.InstancedMesh(ringGeo, ringMat, RING_COUNT);
const ringCap = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), RING_COUNT);
const ringColor = new THREE.Color();
const dummy = new THREE.Object3D();
for (let i = 0; i < RING_COUNT; i++) {
  const a = rand() * Math.PI * 2;
  const r = 215 + rand() * 75;
  const w = 10 + rand() * 22, d = 10 + rand() * 22, h = 14 + rand() * 70;
  dummy.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r);
  dummy.scale.set(w, h, d);
  dummy.rotation.y = rand() * Math.PI;
  dummy.updateMatrix();
  ringMesh.setMatrixAt(i, dummy.matrix);
  // predios da orla sao solidos: caixa alinhada equivalente a caixa rotacionada
  const rot = dummy.rotation.y;
  const ex = (w * Math.abs(Math.cos(rot)) + d * Math.abs(Math.sin(rot))) / 2;
  const ez = (w * Math.abs(Math.sin(rot)) + d * Math.abs(Math.cos(rot))) / 2;
  buildings.push({ x: dummy.position.x, z: dummy.position.z, w: ex * 2, d: ez * 2, h });
  const pal = [0x1e6f9f, 0x00e5ff, 0xff2d95, 0x7c4dff, 0x39ff88];
  ringColor.set(pal[Math.floor(rand() * pal.length)]);
  ringMesh.setColorAt(i, ringColor);
  // coroa neon no topo dos predios da orla (mesmas matrizes, so mais fina e no alto)
  dummy.position.y = h + 0.05;
  dummy.scale.set(w * 1.03, 0.34, d * 1.03);
  dummy.updateMatrix();
  ringCap.setMatrixAt(i, dummy.matrix);
  ringCap.setColorAt(i, ringColor);
}
ringMesh.instanceMatrix.needsUpdate = true;
if (ringMesh.instanceColor) ringMesh.instanceColor.needsUpdate = true;
scene.add(ringMesh);
ringCap.instanceMatrix.needsUpdate = true;
if (ringCap.instanceColor) ringCap.instanceColor.needsUpdate = true;
scene.add(ringCap);
// luzes vermelhas de antena salpicando o skyline da orla
for (let i = 0; i < 26; i++) {
  const a = rand() * Math.PI * 2, r = 218 + rand() * 70;
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 8), antennaMat);
  tip.position.set(Math.cos(a) * r, 16 + rand() * 62, Math.sin(a) * r);
  scene.add(tip);
  antennaTips.push(tip);
}

export const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff2cc, emissive: 0xffd27a, emissiveIntensity: 3.2 });
export const poleMat = new THREE.MeshStandardMaterial({ color: 0x1c2530, roughness: 0.6, metalness: 0.5 });
for (const r of ROADS) {
  for (let k = -3; k <= 3; k++) {
    if (k === 0) continue;
    for (const side of [-1, 1]) {
      const x = r + 8.5 * side, z = k * 40;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 7.4, 8), poleMat);
      pole.position.set(x, 3.7, z);
      pole.castShadow = true;
      scene.add(pole);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 12), lampMat);
      lamp.position.set(x, 7.6, z);
      scene.add(lamp);
    }
  }
}

export const ramps = [];
for (const [rx, rz, rotY] of RAMP_DEFS) {
  const L = 13, H = 2.7, W = 5;
  const shape = new THREE.Shape();
  shape.moveTo(-L / 2, 0);
  shape.lineTo(L / 2, 0);
  shape.lineTo(L / 2, H);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: W, bevelEnabled: false });
  geo.translate(0, 0, -W / 2);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x131c2a, roughness: 0.7, metalness: 0.35, emissive: 0x0a2a3a, emissiveIntensity: 0.5 }));
  mesh.position.set(rx, 0.01, rz);
  mesh.rotation.y = rotY;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.5 }));
  mesh.add(edges);
  scene.add(mesh);
  ramps.push({ x: rx, z: rz, rotY, L, H, W });
}
