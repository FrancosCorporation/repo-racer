/* Modelo e sensores do chefao SEGV (linha de visao, desvio). */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { stats } from './estado.js';
import { mundo } from './mundo.js';
import { clamp, rand, scene } from './nucleo.js';
import { buildings } from './predios.js';
import { DIFFS, phaseState } from './fases-mapa.js';
import { blobGeo, blobTex, redGlowTex } from './carro.js';

export const BOSS_CFG = { hp: 100, time: 90, contact: 5.0, stalkSpeed: 24, chargeSpeed: 46, flanking: true };
// stats por dificuldade escolhida (soma por cima do BOSS_CFG)
export function bossStats() {
  const D = DIFFS[phaseState.diff] || DIFFS[1];
  return {
    hp: Math.round(BOSS_CFG.hp * (D.bossHp / 100)),
    stalk: BOSS_CFG.stalkSpeed * D.bossSpeed,
    charge: BOSS_CFG.chargeSpeed * D.bossSpeed,
    telegraphT: 0.9 * D.bossTelegraph,
    stalkT: 2.8 * D.bossTelegraph
  };
}
/* --- desvio de predios ---
   Amostra 3 pontos a frente do chefao; se algum cai dentro de um predio
   (inflado pelo raio dele), gira para o lado livre. Barato: ~3 checagens
   por frame, sem grid nem raycast. */
export function circleHitsBuilding(px, pz, r) {
  for (const bl of buildings) {
    const cx = Math.max(bl.x - bl.w / 2, Math.min(px, bl.x + bl.w / 2));
    const cz = Math.max(bl.z - bl.d / 2, Math.min(pz, bl.z + bl.d / 2));
    if ((px - cx) * (px - cx) + (pz - cz) * (pz - cz) < r * r) return bl;
  }
  return null;
}
mundo.circleHitsBuilding = circleHitsBuilding;
/* IA: linha de visão pura — segmento vs AABB dos prédios (slab). O SEGV e os
   rivais SÓ carregam quando enxergam o alvo; sem visão seguem pela grade de
   ruas. Resolve o "só bate em prédio": nenhuma investida atravessa quarteirão. */
export function losClear(x1, z1, x2, z2, m = 3.6) {
  const dx = x2 - x1, dz = z2 - z1;
  for (const bl of buildings) {
    const hx = bl.w * 0.5 + m, hz = bl.d * 0.5 + m;
    let t0 = 0, t1 = 1;
    if (Math.abs(dx) < 1e-9) {
      if (Math.abs(x1 - bl.x) > hx) continue;
    } else {
      let a = (bl.x - hx - x1) / dx, b = (bl.x + hx - x1) / dx;
      if (a > b) { const q = a; a = b; b = q; }
      if (a > t0) t0 = a;
      if (b < t1) t1 = b;
      if (t0 > t1) continue;
    }
    if (Math.abs(dz) < 1e-9) {
      if (Math.abs(z1 - bl.z) > hz) continue;
    } else {
      let a = (bl.z - hz - z1) / dz, b = (bl.z + hz - z1) / dz;
      if (a > b) { const q = a; a = b; b = q; }
      if (a > t0) t0 = a;
      if (b < t1) t1 = b;
      if (t0 > t1) continue;
    }
    return false; // a reta atravessa este prédio: sem visão
  }
  return true;
}
mundo.losClear = losClear;
/* LOS do CARRO: 3 linhas paralelas (centro + ±3,4 lateral) com margem apertada
   — cobre a carroceria inteira sem cegar o caçador que dirige rente à parede.
   Só ela libera investida: cantos e corredores estreitos agora bloqueiam. */
export function losCar(x1, z1, x2, z2) {
  const dx = x2 - x1, dz = z2 - z1;
  const L = Math.hypot(dx, dz) || 1;
  const ox = (dz / L) * 3.4, oz = (-dx / L) * 3.4;
  return losClear(x1, z1, x2, z2, 1.5)
    && losClear(x1 + ox, z1 + oz, x2 + ox, z2 + oz, 1.5)
    && losClear(x1 - ox, z1 - oz, x2 - ox, z2 - oz, 1.5);
}
mundo.losCar = losCar;
/* desvio local por "bigodes" (sonda à frente + dois lados) — compartilhado
   entre SEGV e rivais; custo fixo, sem raycast por frame */
function avoidBuildings(o, dt, look, r) {
  for (const s of [1, 0.6, 0.3]) {
    const ax = o.x + Math.sin(o.moveH) * look * s;
    const az = o.z + Math.cos(o.moveH) * look * s;
    if (circleHitsBuilding(ax, az, r)) {
      // escolhe o lado com mais espaco: testa pontos a 54 graus dos dois lados
      const base = Math.atan2(ax - o.x, az - o.z);
      const dl = circleHitsBuilding(o.x + Math.sin(base - 0.9) * look, o.z + Math.cos(base - 0.9) * look, r);
      const dr = circleHitsBuilding(o.x + Math.sin(base + 0.9) * look, o.z + Math.cos(base + 0.9) * look, r);
      const side = dl && !dr ? 1 : dr && !dl ? -1 : (o.avoidSide || (rand() < 0.5 ? -1 : 1));
      o.avoidSide = side;
      o.heading = turnToward(o.heading, base + side * 0.95, 2.4, dt);
      return true;
    }
  }
  return false;
}
mundo.avoidBuildings = avoidBuildings;
export function bossAvoid(b, dt, r = 4.5) {
  return avoidBuildings(b, dt, 8 + b.speed * 0.5, r);
}
/* telemetria de IA (debug via __rr.aiLog): lançamentos/abortes/crashes da
   investida do SEGV com a LOS do momento — diagnóstico do "bate em prédio" */
export const AILog = { charge: [], abort: [], crash: [], trace: [], path: [], st: null, losN: 0, losY: 0, streakN: 0, streakD: 0 };
mundo.AILog = AILog;
mundo.boss = null;
mundo.bossMesh = null;
mundo.playerHp = 3;
mundo.invulnT = 0;
mundo.bossHitCd = 0;
mundo.bossTimer = 0;
mundo.bossResult = null;
/* B1 (perf): o SEGV nasce OCULTO no boot e os rivais nao tem PointLight — o
   jogo NUNCA muda a quantidade de luzes em runtime. No three.js, mudar a
   contagem de luzes recompila todos os materiais da cena (o "engasgo" no
   inicio da arena/horda). total de luzes = fixo do primeiro frame. */
mundo.bossCamperT = 0; // C3: tempo do jogador parado (punição de camper)
if (!mundo.bossMesh) {
  mundo.bossMesh = makeBossMesh();
  mundo.bossMesh.group.visible = false;
  if (mundo.bossMesh.group.userData.blob) mundo.bossMesh.group.userData.blob.visible = false;
  scene.add(mundo.bossMesh.group);
}

export function makeBossMesh() {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new RoundedBoxGeometry(4.6, 2.6, 9, 3, 0.3),
    new THREE.MeshStandardMaterial({ color: 0x16070a, roughness: 0.5, metalness: 0.5, envMapIntensity: 0.65 }));
  body.position.y = 1.9;
  body.castShadow = true;
  group.add(body);
  const cabin = new THREE.Mesh(new RoundedBoxGeometry(3.4, 1.8, 3.6, 3, 0.25),
    new THREE.MeshStandardMaterial({ color: 0x0a0a12, roughness: 0.4, metalness: 0.6 }));
  cabin.position.set(0, 3.9, -1.6);
  cabin.castShadow = true;
  group.add(cabin);
  const spike = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.6, 6),
    new THREE.MeshStandardMaterial({ color: 0x8a8f98, roughness: 0.35, metalness: 0.9 }));
  spike.rotation.x = Math.PI / 2;
  spike.position.set(0, 1.7, 5.6);
  group.add(spike);
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0x2a0006, emissive: 0xff3333, emissiveIntensity: 3.5, toneMapped: false, metalness: 0.3 });
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.25, 8.6), stripeMat);
  stripe.position.y = 3.25;
  group.add(stripe);
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xff1733, emissiveIntensity: 3, toneMapped: false });
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 14), eyeMat);
  eye.position.set(0, 3.9, 0.3);
  group.add(eye);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: redGlowTex, transparent: true, opacity: 0.7, depthWrite: false, toneMapped: false }));
  halo.scale.set(5, 5, 1);
  halo.position.set(0, 3.9, 0.5);
  group.add(halo);
  // sombra de contato fake do chefao: ele e GRANDE, a sombra tambem e
  const blob = new THREE.Mesh(blobGeo, new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: 0.6, depthWrite: false }));
  blob.scale.setScalar(1.7);
  blob.position.y = 0.06;
  blob.renderOrder = 2;
  scene.add(blob);
  group.userData.blob = blob;
  const beacon = new THREE.PointLight(0xff1733, 6, 34, 2);
  beacon.position.set(0, 4.2, 0.5);
  group.add(beacon);
  const wheelGeo = new THREE.CylinderGeometry(1.15, 1.15, 0.9, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.9 });
  const wheels = [];
  for (const [wx, wz] of [[-2.3, 3], [2.3, 3], [-2.3, -3], [2.3, -3]]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, 1.15, wz);
    group.add(w);
    wheels.push(w);
  }
  return { group, wheels, eyeMat, stripeMat };
}

export function turnToward(h, want, rate, dt) {
  const diff = Math.atan2(Math.sin(want - h), Math.cos(want - h));
  return h + clamp(diff, -rate * dt, rate * dt);
}
mundo.turnToward = turnToward;
