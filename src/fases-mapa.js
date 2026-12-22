/* Definicao das fases, dificuldades, circulos e portais. */
import * as THREE from 'three';
import { mundo } from './mundo.js';
import { scene } from './nucleo.js';
import { wrapText } from './pracas.js';

/* ==========================================================================
   FASES — circulos de desafio espalhados pela cidade.
   Chegue em cima do circulo e aperte E: cada fase roda um desafio diferente
   (derrapagem, circuito de portais, zona que solta o chao, caca e chefao).
   As fases seguintes abrem conforme a sua pontuacao.
   ========================================================================== */
const PHASES = [
  {
    id: 'p1', name: 'AQUECIMENTO', type: 'drift', x: -40, z: 40, radius: 12, color: 0x39ff88,
    unlock: 0, time: 60, goal: 600, reward: 800,
    desc: 'Faca 600 pontos de derrapagem em 60s. Fase tranquila pra pegar o jeito.'
  },
  {
    id: 'p2', name: 'CIRCUITO NEON', type: 'gates', x: -120, z: -120, radius: 12, color: 0x00e5ff,
    unlock: 1500, time: 85, reward: 1500,
    gates: [[160, 120], [80, 160], [0, 80], [80, 0], [0, -80]],
    desc: 'Passe pelos 5 portais na ordem antes do tempo acabar.'
  },
  {
    id: 'p3', name: 'ZONA DE DRIFT', type: 'ring', x: 120, z: -120, radius: 24, color: 0xff2d95,
    unlock: 4000, time: 60, goal: 1500, reward: 2500,
    desc: 'Dentro do circulo o chao solta de vez: some 1500 pontos de combo.'
  },
  {
    id: 'p6', name: 'LACO INFINITO', type: 'loop', x: 36, z: 4, radius: 8, color: 0xffb300,
    bannerY: 13.5, bannerScale: 9,
    unlock: 6000, time: 60, goal: 8, reward: 2200,
    desc: 'Reaproveita as orbes do looping: entre pela ENTRADA e traga as 8 orbes antes do tempo (no dificil sao 10 — precisa de duas voltas).'
  },
  {
    id: 'p4', name: 'CACADA', type: 'chase', x: 0, z: 180, radius: 12, color: 0xff7043,
    unlock: 8000, time: 50, lives: 3, enemies: 3, reward: 3500,
    desc: 'Aguente 50s com 3 rivais na sua cola. Bata neles na recuperacao pra destruir.'
  },
  {
    id: 'p5', name: 'SEGV // ARENA', type: 'boss', x: 0, z: 0, radius: 17, color: 0xff1733,
    unlock: 15000, reward: 5000,
    desc: 'O chefe espera no centro da cidade. Derrote SEGV na arena.'
  }
];
const PHASE_KEY = 'francos-repo-racer-phases';
export let phaseDone = [];
try {
  const raw = JSON.parse(localStorage.getItem(PHASE_KEY) || '[]');
  if (Array.isArray(raw)) phaseDone = raw;
} catch (e) {
  phaseDone = [];
}
export function savePhaseDone() {
  try { localStorage.setItem(PHASE_KEY, JSON.stringify(phaseDone)); } catch (e) { /* sem storage */ }
}
// melhor pontuacao fica em cache: phaseStatus e chamado todo frame e nao pode
// ler o localStorage varias vezes por frame
mundo.bestScoreCached = -1;
function phaseScore() {
  if (mundo.bestScoreCached < 0) mundo.bestScoreCached = Number(localStorage.getItem(mundo.SCORE_KEY) || 0) || 0;
  return Math.max(mundo.scoreState.total + mundo.scoreState.chain, mundo.bestScoreCached);
}
export function phaseUnlocked(def) { return phaseScore() >= def.unlock || phaseDone.includes(def.id); }

/* --- dificuldade escolhida no painel da fase (facil / medio / dificil) ---
   Multiplica recompensa e aperta os knobs da IA (rivais + rapidos, chefao
   mais forte, goals maiores). DIFICIL tem que ser bem dificil mesmo. */
export const DIFFS = [
  { key: 'FACIL', mult: 1, timeMul: 1.25, goalMul: 0.8, lives: 5, bossHp: 70, bossSpeed: 0.85, bossTelegraph: 1.35, label: 'FACIL · x1' },
  { key: 'MEDIO', mult: 2, timeMul: 1, goalMul: 1, lives: 3, bossHp: 100, bossSpeed: 1, bossTelegraph: 1, label: 'MEDIO · x2' },
  { key: 'DIFICIL', mult: 3, timeMul: 0.8, goalMul: 1.25, lives: 1, bossHp: 150, bossSpeed: 1.12, bossTelegraph: 0.7, label: 'DIFICIL · x3' }
];
const DIFF_KEY = 'francos-repo-racer-diff';
mundo.lastDiff = 1;
try { mundo.lastDiff = Math.max(0, Math.min(2, Number(localStorage.getItem(DIFF_KEY)) || 1)); } catch (e) { mundo.lastDiff = 1; }
export function saveDiff() {
  try { localStorage.setItem(DIFF_KEY, String(mundo.lastDiff)); } catch (e) { /* sem storage */ }
}

export const phaseState = { active: false, phase: null, def: null, diff: 1, t: 0, progress: 0, lives: 0, gate: 0, inside: true, hintT: 0 };
mundo.activePhaseZone = null;

function makePhaseDiscTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const c = size / 2;
  ctx.translate(c, c);
  for (let i = 1; i <= 5; i++) {
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(255,255,255,' + (i % 2 ? '0.5' : '0.22') + ')';
    ctx.lineWidth = i % 2 ? 3 : 2;
    ctx.arc(0, 0, (c - 12) * (i / 5), 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(255,255,255,' + (i % 4 === 0 ? '0.7' : '0.26') + ')';
    ctx.lineWidth = i % 4 === 0 ? 4 : 2;
    ctx.moveTo(Math.cos(a) * (c - 28), Math.sin(a) * (c - 28));
    ctx.lineTo(Math.cos(a) * (c - 8), Math.sin(a) * (c - 8));
    ctx.stroke();
  }
  ctx.beginPath();
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const r = (c - 46) * 0.74;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 3;
  ctx.stroke();
  const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, c);
  grad.addColorStop(0, 'rgba(255,255,255,0.30)');
  grad.addColorStop(0.62, 'rgba(255,255,255,0.05)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(-c, -c, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
const phaseDiscTex = makePhaseDiscTexture();

function drawPhaseBanner(ctx, def, index, status) {
  const W = 1024, H = 384;
  const hex = '#' + new THREE.Color(def.color).getHexString();
  ctx.clearRect(0, 0, W, H);
  const r = 28;
  ctx.beginPath();
  ctx.moveTo(r, 0); ctx.lineTo(W - r, 0); ctx.quadraticCurveTo(W, 0, W, r);
  ctx.lineTo(W, H - r); ctx.quadraticCurveTo(W, H, W - r, H);
  ctx.lineTo(r, H); ctx.quadraticCurveTo(0, H, 0, H - r);
  ctx.lineTo(0, r); ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.closePath();
  ctx.fillStyle = 'rgba(4, 8, 20, 0.93)';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = status === 'locked' ? '#7a5a1e' : hex;
  ctx.stroke();
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, 16, H);

  ctx.textAlign = 'right';
  ctx.font = 'bold 26px Consolas, monospace';
  ctx.fillStyle = 'rgba(159, 184, 204, 0.9)';
  ctx.fillText('FASE ' + String(index + 1).padStart(2, '0') + '/' + String(PHASES.length).padStart(2, '0'), W - 34, 54);

  ctx.textAlign = 'left';
  ctx.font = 'bold 58px Consolas, monospace';
  ctx.shadowColor = hex;
  ctx.shadowBlur = 26;
  ctx.fillStyle = status === 'locked' ? '#9aa7b4' : '#f4fbff';
  ctx.fillText(def.name.length > 17 ? def.name.slice(0, 16) + '...' : def.name, 46, 110);
  ctx.shadowBlur = 0;

  ctx.font = '30px Consolas, monospace';
  ctx.fillStyle = '#cfe6f5';
  wrapText(ctx, def.desc, W - 120).slice(0, 2).forEach((line, i) => ctx.fillText(line, 46, 178 + i * 42));

  const statusTxt = status === 'locked' ? 'BLOQUEADA · REQUER ' + def.unlock + ' PTS'
    : status === 'done' ? 'COMPLETA · PODE REPETIR'
    : status === 'running' ? 'EM ANDAMENTO'
    : 'DISPONIVEL · APERTE E';
  ctx.font = 'bold 28px Consolas, monospace';
  ctx.fillStyle = status === 'locked' ? '#ffb300' : status === 'done' ? '#39ff88' : status === 'running' ? '#ff2d95' : '#7ef0ff';
  ctx.fillText(statusTxt, 46, H - 40);
  ctx.font = '28px Consolas, monospace';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd54f';
  ctx.fillText('+' + def.reward + ' pts', W - 42, H - 40);
  ctx.textAlign = 'left';
}

export const phases = [];
PHASES.forEach((def, i) => {
  const group = new THREE.Group();
  group.position.set(def.x, 0, def.z);

  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(def.radius, 64),
    new THREE.MeshBasicMaterial({
      map: phaseDiscTex, color: def.color, transparent: true, opacity: 0.5,
      depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending
    })
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.05;
  group.add(disc);

  const ringMat = new THREE.MeshStandardMaterial({ color: def.color, emissive: def.color, emissiveIntensity: 2.6, toneMapped: false });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(def.radius, 0.24, 12, 96), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.14;
  group.add(ring);

  const inner = new THREE.Mesh(
    new THREE.TorusGeometry(def.radius * 0.63, 0.1, 8, 72, Math.PI * 1.45),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: def.color, emissiveIntensity: 2.2, toneMapped: false, transparent: true, opacity: 0.9 })
  );
  inner.rotation.x = Math.PI / 2;
  inner.position.y = 0.18;
  group.add(inner);

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(def.radius * 0.72, def.radius * 0.96, 72, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
  );
  beam.position.y = 36;
  group.add(beam);

  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 384;
  const bctx = canvas.getContext('2d');
  const btex = new THREE.CanvasTexture(canvas);
  btex.colorSpace = THREE.SRGBColorSpace;
  btex.anisotropy = 8;
  const banner = new THREE.Sprite(new THREE.SpriteMaterial({ map: btex, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.9 }));
  // p6 (LACO INFINITO) fica na boca do laco: o cartao padrao de 15m tapava a
  // pista de entrada. La o banner sobe e encolhe (def.bannerY/bannerScale).
  const bScale = def.bannerScale || 15;
  banner.scale.set(bScale, bScale * 0.373, 1);
  banner.position.y = def.bannerY || 8.4;
  group.add(banner);

  scene.add(group);
  // banner e cores sao desenhados no primeiro updatePhases (scoreState ainda nao existe aqui)
  phases.push({ def, i, group, disc, ring, inner, beam, banner, bctx, btex, spin: 0, lastStatus: null, lastLook: null });
});

export function refreshPhaseBanner(p) {
  drawPhaseBanner(p.bctx, p.def, p.i, phaseStatus(p));
  p.btex.needsUpdate = true;
}

export function applyPhaseLook(p) {
  const st = phaseStatus(p);
  if (p.lastLook === st) return;
  p.lastLook = st;
  const c = st === 'locked' ? 0x6b5222 : st === 'done' ? 0x39ff88 : p.def.color;
  p.ring.material.color.set(c);
  p.ring.material.emissive.set(c);
  p.inner.material.emissive.set(c);
  p.beam.material.color.set(c);
  p.disc.material.color.set(c);
  p.disc.material.opacity = st === 'locked' ? 0.16 : 0.5;
}

export function phaseStatus(p) {
  if (phaseState.active && phaseState.phase === p) return 'running';
  if (phaseDone.includes(p.def.id)) return 'done';
  return phaseScore() >= p.def.unlock ? 'open' : 'locked';
}

/* --- portais da fase de circuito --- */
const gateGroup = new THREE.Group();
scene.add(gateGroup);
const gateMeshes = [];
export function buildGates(def) {
  clearGates();
  for (const [gx, gz] of def.gates) {
    const mat = new THREE.MeshStandardMaterial({ color: def.color, emissive: def.color, emissiveIntensity: 1, toneMapped: false, transparent: true, opacity: 0.45 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.3, 10, 48), mat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(gx, 0.16, gz);
    gateGroup.add(ring);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(4.4, 5.0, 46, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.04, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
    );
    beam.position.set(gx, 23, gz);
    gateGroup.add(beam);
    gateMeshes.push({ ring, beam, mat, x: gx, z: gz });
  }
  setGateActive(0);
}
export function clearGates() {
  gateGroup.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) o.material.dispose();
  });
  gateGroup.clear();
  gateMeshes.length = 0;
}
export function setGateActive(i) {
  gateMeshes.forEach((g, j) => {
    const on = j === i;
    g.mat.emissiveIntensity = on ? 4.4 : 0.9;
    g.mat.opacity = on ? 1 : 0.32;
    g.beam.material.opacity = on ? 0.13 : 0.02;
  });
}
