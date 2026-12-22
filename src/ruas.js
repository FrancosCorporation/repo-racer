/* Chao, avenidas, guias, faixas, pocas e detalhes de rua. */
import * as THREE from 'three';
import { ROADS } from './config.js';
import { LOW_END, makeRadialTexture, rand, scene } from './nucleo.js';

function makeConcreteTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#080b12';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 900; i++) {
    const v = 8 + Math.floor(rand() * 14);
    ctx.fillStyle = 'rgba(' + v + ',' + (v + 2) + ',' + (v + 6) + ',0.5)';
    ctx.fillRect(rand() * size, rand() * size, 1 + rand() * 2, 1 + rand() * 2);
  }
  ctx.strokeStyle = 'rgba(40, 60, 90, 0.18)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    ctx.beginPath(); ctx.moveTo(i * size / 4, 0); ctx.lineTo(i * size / 4, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * size / 4); ctx.lineTo(size, i * size / 4); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(24, 24);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(600, 600),
  new THREE.MeshStandardMaterial({ map: makeConcreteTexture(), roughness: 0.92, metalness: 0.08, envMapIntensity: 0.45 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

function makeRoadTexture(horizontal) {
  const w = horizontal ? 1024 : 128;
  const h = horizontal ? 128 : 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0c1019';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 700; i++) {
    const v = 10 + Math.floor(rand() * 10);
    ctx.fillStyle = 'rgba(' + v + ',' + (v + 2) + ',' + (v + 5) + ',0.4)';
    ctx.fillRect(rand() * w, rand() * h, 2, 2);
  }
  ctx.strokeStyle = 'rgba(200, 220, 255, 0.5)';
  ctx.lineWidth = 3;
  if (horizontal) {
    ctx.beginPath(); ctx.moveTo(0, 10); ctx.lineTo(w, 10); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, h - 10); ctx.lineTo(w, h - 10); ctx.stroke();
    ctx.setLineDash([34, 26]);
    ctx.strokeStyle = 'rgba(255, 205, 90, 0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(10, h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w - 10, 0); ctx.lineTo(w - 10, h); ctx.stroke();
    ctx.setLineDash([34, 26]);
    ctx.strokeStyle = 'rgba(255, 205, 90, 0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.stroke();
  }
  ctx.setLineDash([]);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
const roadTexV = makeRoadTexture(false);
const roadTexH = makeRoadTexture(true);
roadTexV.repeat.set(1, 12);
roadTexH.repeat.set(12, 1);
export const roadMatV = new THREE.MeshStandardMaterial({ map: roadTexV, roughness: 0.85, metalness: 0.12, envMapIntensity: 0.6 });
export const roadMatH = new THREE.MeshStandardMaterial({ map: roadTexH, roughness: 0.85, metalness: 0.12, envMapIntensity: 0.6 });
// guias neon nas bordas das ruas: dao profundidade e guiam o olho pela cidade
const curbMat = new THREE.MeshStandardMaterial({ color: 0x0d5f78, roughness: 0.82, metalness: 0.1, envMapIntensity: 0.4 });
const curbGeoNS = new THREE.BoxGeometry(0.32, 0.07, 480);
const curbGeoEW = new THREE.BoxGeometry(480, 0.07, 0.32);
for (const r of ROADS) {
  for (const side of [-1, 1]) {
    const ns = new THREE.Mesh(curbGeoNS, curbMat);
    ns.position.set(r + side * 5.9, 0.035, 0);
    ns.castShadow = true;
    scene.add(ns);
    const ew = new THREE.Mesh(curbGeoEW, curbMat);
    ew.position.set(0, 0.035, r + side * 5.9);
    ew.castShadow = true;
    scene.add(ew);
  }
}
for (const r of ROADS) {
  const v = new THREE.Mesh(new THREE.PlaneGeometry(12, 480), roadMatV);
  v.rotation.x = -Math.PI / 2;
  v.position.set(r, 0.015, 0);
  v.receiveShadow = true;
  scene.add(v);
  const h = new THREE.Mesh(new THREE.PlaneGeometry(480, 12), roadMatH);
  h.rotation.x = -Math.PI / 2;
  h.position.set(0, 0.016, r);
  h.receiveShadow = true;
  scene.add(h);
}

/* --- faixas de pedestre nas esquinas + calçadas segmentadas: 2 draw calls
   no total (InstancedMesh). Marcam as 25 interseções e ladeiam as ruas. --- */
{
  const crossGeo = new THREE.PlaneGeometry(1.1, 7.2);
  crossGeo.rotateX(-Math.PI / 2);
  const crossMat = new THREE.MeshStandardMaterial({ color: 0xd9e8f5, roughness: 0.75, metalness: 0.15, envMapIntensity: 0.3, transparent: true, opacity: 0.34, depthWrite: false });
  const crosswalks = [];
  for (const rx of ROADS) for (const rz of ROADS) {
    // travessia sobre a rua VERTICAL (faixas deitadas, z = rz ± 8.3)
    for (const zs of [-1, 1]) for (let k = 0; k < 5; k++) {
      crosswalks.push([rx - 3.2 + k * 1.6, rz + zs * 8.3, 0]);
    }
    // travessia sobre a rua HORIZONTAL (faixas de pé, x = rx ± 8.3)
    for (const xs of [-1, 1]) for (let k = 0; k < 5; k++) {
      crosswalks.push([rx + xs * 8.3, rz - 3.2 + k * 1.6, Math.PI / 2]);
    }
  }
  const crossMesh = new THREE.InstancedMesh(crossGeo, crossMat, crosswalks.length);
  const cd = new THREE.Object3D();
  crosswalks.forEach(([cx, cz, rot], i) => {
    cd.position.set(cx, 0.035, cz);
    cd.rotation.set(0, rot, 0);
    cd.scale.set(1, 1, 1);
    cd.updateMatrix();
    crossMesh.setMatrixAt(i, cd.matrix);
  });
  crossMesh.renderOrder = 1;
  scene.add(crossMesh);

  // calçadas entre esquinas: 3 segmentos por lado por rua (centro e extremos)
  const walkGeo = new THREE.BoxGeometry(1, 1, 1);
  const walkMat = new THREE.MeshStandardMaterial({ color: 0x151b27, roughness: 0.85, metalness: 0.1, emissive: 0x050b14, emissiveIntensity: 0.5 });
  const walks = [];
  for (const r of ROADS) {
    for (const s of [-1, 1]) {
      for (const c of [0, -160, 160]) {
        walks.push([r + s * 8.1, c, 148, 0]); // ladeia a rua vertical
        walks.push([c, r + s * 8.1, 148, 1]); // ladeia a rua horizontal
      }
    }
  }
  const walkMesh = new THREE.InstancedMesh(walkGeo, walkMat, walks.length);
  walks.forEach(([wx, wz, len, vertical], i) => {
    cd.position.set(wx, 0.07, wz);
    cd.rotation.set(0, 0, 0);
    cd.scale.set(vertical ? 2.6 : len, 0.14, vertical ? len : 2.6);
    cd.updateMatrix();
    walkMesh.setMatrixAt(i, cd.matrix);
  });
  walkMesh.receiveShadow = true;
  scene.add(walkMesh);
}

/* --- poças refletivas nas ruas: manchas brilhantes fixas que recebem
   o reflexo do ambiente — baratas (1 draw cada) e mudam o visual todo --- */
const puddleTex = makeRadialTexture('rgba(150,190,220,0.5)', 'rgba(90,130,170,0.28)', 'rgba(40,60,90,0)');
const puddleGeoV = new THREE.PlaneGeometry(2.6, 9);
puddleGeoV.rotateX(-Math.PI / 2);
const puddleGeoH = new THREE.PlaneGeometry(9, 2.6);
puddleGeoH.rotateX(-Math.PI / 2);
const puddleMat = new THREE.MeshStandardMaterial({
  map: puddleTex, transparent: true, opacity: 0.5,
  roughness: 0.04, metalness: 0.9, envMapIntensity: 2.4, depthWrite: false
});
const PUD_N = LOW_END ? 6 : 12; // mobile: menos manchas (cada uma e 1 draw)
const puddlesZ = [];
const puddlesX = [];
for (let i = 0; i < PUD_N; i++) {
  puddlesZ.push(-190 + rand() * 380);
  puddlesX.push(-190 + rand() * 380);
}
export let puddlePlaced = 0; // (exposto no __rr para o smoke test)
for (const r of ROADS) {
  for (const z of puddlesZ) {
    const p = new THREE.Mesh(puddleGeoV, puddleMat);
    p.position.set(r + (rand() - 0.5) * 7.4, 0.022, z);
    p.renderOrder = 1;
    scene.add(p);
    puddlePlaced++;
  }
  for (const x of puddlesX) {
    const p = new THREE.Mesh(puddleGeoH, puddleMat);
    p.position.set(x, 0.023, r + (rand() - 0.5) * 7.4);
    p.renderOrder = 1;
    scene.add(p);
    puddlePlaced++;
  }
}

/* --- E5: detalhes de rua — tampas de esgoto e barras de parada nas
   esquinas (2 draw calls via InstancedMesh). PRNG LOCAL de proposito:
   consumir o rand() global aqui mudaria o layout dos predios (que vem
   depois) e invalidaria todos os caminhos ja validados pela IA. --- */
{
  const mhCanvas = document.createElement('canvas');
  mhCanvas.width = mhCanvas.height = 64;
  const mc = mhCanvas.getContext('2d');
  mc.fillStyle = '#232c3d';
  mc.fillRect(0, 0, 64, 64);
  mc.strokeStyle = '#5a708f';
  mc.lineWidth = 4;
  mc.beginPath(); mc.arc(32, 32, 27, 0, Math.PI * 2); mc.stroke();
  mc.lineWidth = 2;
  for (let rr = 9; rr <= 21; rr += 6) { mc.beginPath(); mc.arc(32, 32, rr, 0, Math.PI * 2); mc.stroke(); }
  mc.strokeStyle = '#44546c';
  mc.lineWidth = 5;
  mc.beginPath(); mc.moveTo(12, 32); mc.lineTo(52, 32); mc.moveTo(32, 12); mc.lineTo(32, 52); mc.stroke();
  // filete neon (mesmo ciano das guias de meio-fio) — a tampa "existir" a noite
  mc.strokeStyle = '#2f9fbe';
  mc.lineWidth = 2;
  mc.beginPath(); mc.arc(32, 32, 30, 0, Math.PI * 2); mc.stroke();
  const mhTex = new THREE.CanvasTexture(mhCanvas);
  mhTex.colorSpace = THREE.SRGBColorSpace;
  const mhGeo = new THREE.CircleGeometry(1.1, 24);
  mhGeo.rotateX(-Math.PI / 2);
  const mhMat = new THREE.MeshStandardMaterial({ map: mhTex, roughness: 0.58, metalness: 0.7, envMapIntensity: 0.55, emissive: 0x0e3a4a, emissiveIntensity: 0.12 });
  let mhSeed = 0x51ee7;
  const mhr = () => { mhSeed = (mhSeed * 1664525 + 1013904223) >>> 0; return mhSeed / 4294967296; };
  const holes = [];
  const midBlocks = [-196, -120, -40, 40, 120, 196]; // um por faixa de quarteirao
  for (const r of ROADS) {
    for (const z of midBlocks) holes.push([r + (mhr() - 0.5) * 4.4, z + (mhr() - 0.5) * 16, 0]);
    for (const x of midBlocks) holes.push([x + (mhr() - 0.5) * 16, r + (mhr() - 0.5) * 4.4, 1]);
  }
  const mhMesh = new THREE.InstancedMesh(mhGeo, mhMat, holes.length);
  const e5d = new THREE.Object3D();
  holes.forEach(([hx, hz], i) => {
    e5d.position.set(hx, 0.021, hz);
    e5d.rotation.set(0, 0, 0);
    e5d.updateMatrix();
    mhMesh.setMatrixAt(i, e5d.matrix);
  });
  scene.add(mhMesh);

  // barras de parada: 4 aproximacoes por cruzamento (25 cruzamentos = 100)
  const barGeo = new THREE.PlaneGeometry(8, 0.55);
  barGeo.rotateX(-Math.PI / 2);
  const barMat = new THREE.MeshStandardMaterial({ color: 0xd9e8f5, roughness: 0.6, metalness: 0.25, envMapIntensity: 0.4, transparent: true, opacity: 0.55, depthWrite: false });
  const bars = [];
  for (const rx of ROADS) for (const rz of ROADS) {
    // zebra ocupa rz±4,7..11,9 (profundidade 7,2) — barra 0,8 m antes dela
    bars.push([rx, rz - 12.7, 0]);   // aproximacao sul (rua vertical)
    bars.push([rx, rz + 12.7, 0]);   // aproximacao norte
    bars.push([rx - 12.7, rz, Math.PI / 2]); // oeste (rua horizontal)
    bars.push([rx + 12.7, rz, Math.PI / 2]); // leste
  }
  const barMesh = new THREE.InstancedMesh(barGeo, barMat, bars.length);
  bars.forEach(([bx, bz, rot], i) => {
    e5d.position.set(bx, 0.03, bz);
    e5d.rotation.set(0, rot, 0);
    e5d.updateMatrix();
    barMesh.setMatrixAt(i, e5d.matrix);
  });
  barMesh.renderOrder = 1;
  scene.add(barMesh);
}
