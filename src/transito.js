/* Transito, fumaca, faiscas e dano cosmetico. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ROADS } from './config.js';
import { mundo } from './mundo.js';
import { makeRadialTexture, rand, scene } from './nucleo.js';
import { bumper, flameTex, glass, headMat, tailMat, trim } from './carro.js';

const trafficWheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.28, 12);
trafficWheelGeo.rotateZ(Math.PI / 2);
const trafficWheelMat = new THREE.MeshStandardMaterial({ color: 0x0a0c10, roughness: 0.95, metalness: 0.1 });
// lanternas de seta do transito: piscam devagar (compartilhado entre os carros)
export const blinkerMat = new THREE.MeshBasicMaterial({ color: 0xffa726, toneMapped: false });
function makeTrafficCar(color) {
  const group = new THREE.Group();
  const paintMat = new THREE.MeshStandardMaterial({ color, metalness: 0.75, roughness: 0.3, envMapIntensity: 1.3 });
  const roofMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.32), metalness: 0.6, roughness: 0.45 });
  const bodyMesh = new THREE.Mesh(new RoundedBoxGeometry(1.8, 0.6, 3.6, 3, 0.14), paintMat);
  bodyMesh.position.y = 0.62;
  bodyMesh.castShadow = true;
  group.add(bodyMesh);
  // cabine escura + faixa de vidro + teto: quebra o bloco liso de antes
  const cab = new THREE.Mesh(new RoundedBoxGeometry(1.46, 0.52, 1.72, 3, 0.16), trim);
  cab.position.set(0, 1.12, -0.1);
  cab.castShadow = true;
  group.add(cab);
  const windows = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.26, 1.5), glass);
  windows.position.set(0, 1.2, -0.1);
  group.add(windows);
  const roof = new THREE.Mesh(new RoundedBoxGeometry(1.3, 0.08, 1.5, 2, 0.05), roofMat);
  roof.position.set(0, 1.4, -0.12);
  group.add(roof);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.14, 0.08), trim);
  grille.position.set(0, 0.62, 1.82);
  group.add(grille);
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.16, 0.12), roofMat);
  bumper.position.set(0, 0.36, 1.8);
  group.add(bumper);
  for (const [wx, wz] of [[-0.84, 1.15], [0.84, 1.15], [-0.84, -1.15], [0.84, -1.15]]) {
    const w = new THREE.Mesh(trafficWheelGeo, trafficWheelMat);
    w.position.set(wx, 0.34, wz);
    group.add(w);
  }
  /* E4: lanterna POR CARRO (clone do material) — acende quando ele freia */
  const tailC = tailMat.clone();
  tailC.emissiveIntensity = 2.2;
  for (const hx of [-0.55, 0.55]) {
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.08), headMat);
    head.position.set(hx, 0.7, 1.82);
    group.add(head);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.08), tailC);
    tail.position.set(hx, 0.7, -1.82);
    group.add(tail);
    // setinhas amarelas piscando nas quinas do carro
    const blinker = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.08), blinkerMat);
    blinker.position.set(hx + Math.sign(hx) * 0.28, 0.7, 1.82);
    group.add(blinker);
  }
  group.userData.tailMat = tailC;
  return group;
}
mundo.makeTrafficCar = makeTrafficCar;
export const traffic = [];
const trafficColors = [0xff7043, 0x4dd0e1, 0xffb300, 0x9ccc65, 0xba68c8, 0xe0234e];
for (let i = 0; i < 16; i++) {
  const mesh = makeTrafficCar(trafficColors[i % trafficColors.length]);
  const vertical = i % 2 === 0;
  const road = ROADS[Math.floor(rand() * ROADS.length)];
  // pista das faixas fora do vao das rampas: o transito nunca pisa no vao solido
  const lane = road + (rand() > 0.5 ? 4.6 : -4.6);
  const dir = rand() > 0.5 ? 1 : -1;
  if (vertical) {
    mesh.position.set(lane, 0, -220 + rand() * 440);
    mesh.rotation.y = dir > 0 ? 0 : Math.PI;
  } else {
    mesh.position.set(-220 + rand() * 440, 0, lane);
    mesh.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
  }
  scene.add(mesh);
  const base = 11 + rand() * 9;
  traffic.push({ mesh, dir, vertical, speed: base, base, tail: mesh.userData.tailMat });
}

const smokeTex = makeRadialTexture('rgba(220, 235, 255, 0.55)', 'rgba(170, 200, 230, 0.22)', 'rgba(150, 180, 220, 0)');
export const smokes = [];
for (let i = 0; i < 46; i++) {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, opacity: 0, depthWrite: false }));
  sprite.visible = false;
  scene.add(sprite);
  smokes.push({ sprite, life: 0 });
}
mundo.smokeTimer = 0;
/* --- faíscas de batida (pool de 40 sprites, custo zero quando ociosas) --- */
export const sparks = [];
for (let i = 0; i < 40; i++) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: flameTex, color: 0xffc36b, transparent: true, opacity: 0,
    depthWrite: false, toneMapped: false
  }));
  sp.visible = false;
  sp.scale.setScalar(0.5);
  scene.add(sp);
  sparks.push({ sp, vx: 0, vy: 0, vz: 0, life: 0 });
}
export function spawnSparks(x, z, n = 7) {
  let placed = 0;
  for (const s of sparks) {
    if (s.life > 0) continue;
    s.life = 0.35 + rand() * 0.3;
    s.sp.visible = true;
    s.sp.position.set(x + (rand() - 0.5) * 0.6, 0.5 + rand() * 0.5, z + (rand() - 0.5) * 0.6);
    const a = rand() * Math.PI * 2;
    const v = 4 + rand() * 9;
    s.vx = Math.cos(a) * v; s.vz = Math.sin(a) * v; s.vy = 3 + rand() * 6;
    if (++placed >= n) break;
  }
}
mundo.spawnSparks = spawnSparks;
export function updateSparks(dt) {
  for (const s of sparks) {
    if (s.life <= 0) continue;
    s.life -= dt;
    s.vy -= 22 * dt;
    s.sp.position.x += s.vx * dt;
    s.sp.position.y += s.vy * dt;
    s.sp.position.z += s.vz * dt;
    if (s.sp.position.y < 0.05) { s.sp.position.y = 0.05; s.vy *= -0.4; s.vx *= 0.6; s.vz *= 0.6; }
    s.sp.material.opacity = Math.min(1, s.life * 3);
    if (s.life <= 0) s.sp.visible = false;
  }
}
/* --- dano cosmético: o para-choque dianteiro amassa ao bater --- */
let bumperBaseY = bumper.position.y;
let bumperBaseZ = bumper.position.z;
export let bumperDent = 0;
export function squashBumper() {
  bumperDent = Math.min(1, bumperDent + 0.34);
  bumper.scale.y = 1 - bumperDent * 0.55;
  bumper.position.y = bumperBaseY - bumperDent * 0.12;
  bumper.position.z = bumperBaseZ - bumperDent * 0.3;
}
export function resetBumper() {
  bumperDent = 0;
  bumper.scale.y = 1;
  bumper.position.y = bumperBaseY;
  bumper.position.z = bumperBaseZ;
}

export function spawnSmoke(x, z) {
  const s = smokes.find((sm) => sm.life <= 0);
  if (!s) return;
  s.life = 1;
  s.sprite.visible = true;
  s.sprite.position.set(x, 0.4 + rand() * 0.3, z);
  s.sprite.scale.setScalar(1.2 + rand() * 0.6);
  s.sprite.material.rotation = rand() * Math.PI * 2;
  s.sprite.material.opacity = 0.5;
}
mundo.spawnSmoke = spawnSmoke;
