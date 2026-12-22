/* Seta GPS, painel, pontuacao, avisos e minimapa. */
import * as THREE from 'three';
import { REPOS, ROADS } from './config.js';
import { state, pad } from './estado.js';
import { mundo } from './mundo.js';
import { scene } from './nucleo.js';
import { ramps } from './predios.js';
import { LOOP } from './looping.js';
import { pads } from './pracas.js';
import { phaseStatus, phases } from './fases-mapa.js';
import { enemies } from './rivais.js';
import { car } from './carro.js';
import { spawnSparks, squashBumper, traffic } from './transito.js';
import { thud } from './audio.js';
import { totalEl } from './controles.js';

/* --- SETA GPS 3D (estilo NFS Most Wanted): holograma azul pequeno que
   flutua alguns metros a frente do carro apontando o destino. Nada de
   triangulo gigante colado na tela. --- */
export const wayArrowMesh = new THREE.Group();
{
  const shaft = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.08, 0.7),
    new THREE.MeshBasicMaterial({ color: 0x35c4ff, transparent: true, opacity: 0.75, toneMapped: false, depthWrite: false })
  );
  shaft.position.z = 0.1;
  const head = new THREE.Mesh(
    new THREE.ConeGeometry(0.3, 0.62, 4),
    new THREE.MeshBasicMaterial({ color: 0x35c4ff, transparent: true, opacity: 0.85, toneMapped: false, depthWrite: false })
  );
  head.rotation.x = Math.PI / 2; // cone aponta para +z (a frente da seta)
  head.position.z = 0.66;
  const base = new THREE.Mesh(
    new THREE.RingGeometry(0.4, 0.58, 24),
    new THREE.MeshBasicMaterial({ color: 0x35c4ff, transparent: true, opacity: 0.22, toneMapped: false, depthWrite: false, side: THREE.DoubleSide })
  );
  base.rotation.x = -Math.PI / 2;
  base.position.y = -0.55;
  wayArrowMesh.add(shaft, head, base);
}
wayArrowMesh.visible = false;
wayArrowMesh.renderOrder = 5;
scene.add(wayArrowMesh);
mundo.wayArrowBob = 0;

export const speedEl = document.getElementById('speed');
export const timerEl = document.getElementById('timer');
export const nitroEl = document.getElementById('nitro');
export const padPanel = document.getElementById('pad');
export const padName = document.getElementById('pad-name');
export const padDesc = document.getElementById('pad-desc');
document.getElementById('pad-open').addEventListener('click', openActive);
totalEl.textContent = String(REPOS.length);

export const scoreEl = document.getElementById('score');
export const comboEl = document.getElementById('combo');
export const wayEl = document.getElementById('way');
const wayArrow = document.getElementById('way-arrow');
export const wayDist = document.getElementById('way-dist');
export const wayName = document.getElementById('way-name');
export const wayLabel = document.getElementById('way-label');
const toastEl = document.getElementById('toast');
export const bossHpEl = document.getElementById('boss-hp');
export const bossHpTxtEl = document.getElementById('boss-hp-txt');
export const bossHeartsEl = document.getElementById('boss-hearts');
export const bossTimeEl = document.getElementById('boss-time');
export const SCORE_KEY = 'francos-repo-racer-score';
mundo.SCORE_KEY = SCORE_KEY;

export const scoreState = { total: 0, chain: 0, combo: 1, chainTime: 0, grace: 0 };
mundo.scoreState = scoreState;
mundo.wayTarget = null;
mundo.crashCd = 0;
let toastTimer = 0;

export function toast(msg, color) {
  toastEl.textContent = msg;
  toastEl.style.color = color || 'var(--green)';
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1400);
}
mundo.toast = toast;

export function bankScore() {
  if (scoreState.chain <= 0) return;
  scoreState.total += Math.round(scoreState.chain);
  scoreState.chain = 0;
  scoreState.combo = 1;
  scoreState.chainTime = 0;
  scoreState.grace = 0;
  const best = Number(localStorage.getItem(SCORE_KEY) || 0);
  if (scoreState.total > best) localStorage.setItem(SCORE_KEY, String(scoreState.total));
  mundo.bestScoreCached = Math.max(mundo.bestScoreCached, scoreState.total);
}
mundo.bankScore = bankScore;

export function onCrash() {
  if (scoreState.chain > 0) toast('COMBO PERDIDO!', '#ff5470');
  scoreState.chain = 0;
  scoreState.combo = 1;
  scoreState.chainTime = 0;
  scoreState.grace = 0;
  if (mundo.crashCd <= 0) {
    thud();
    mundo.crashCd = 0.45;
    spawnSparks(car.position.x + Math.sin(state.heading) * 1.8, car.position.z + Math.cos(state.heading) * 1.8);
    squashBumper(); // dano cosmético: o para-choque amassa de verdade
  }
}

mundo.activePad = null;
mundo.visitedCount = 0;

function openActive() {
  if (mundo.activePad && mundo.activePad.repo.url) window.open(mundo.activePad.repo.url, '_blank', 'noopener');
}
mundo.openActive = openActive;

const minimap = document.getElementById('minimap');
const mm = minimap.getContext('2d');
const MM_SIZE = 180, MM_WORLD = 260;
const mmStatic = document.createElement('canvas');
mmStatic.width = mmStatic.height = MM_SIZE;
const mmS = mmStatic.getContext('2d');
const mmScale = MM_SIZE / (MM_WORLD * 2);
const mmX = (x) => MM_SIZE / 2 + x * mmScale;
const mmY = (z) => MM_SIZE / 2 + z * mmScale;
function buildMinimapStatic() {
  mmS.clearRect(0, 0, MM_SIZE, MM_SIZE);
  mmS.fillStyle = 'rgba(4, 7, 18, 0.72)';
  mmS.fillRect(0, 0, MM_SIZE, MM_SIZE);
  mmS.strokeStyle = 'rgba(0, 229, 255, 0.25)';
  mmS.lineWidth = 1;
  mmS.strokeRect(0.5, 0.5, MM_SIZE - 1, MM_SIZE - 1);
  mmS.strokeStyle = 'rgba(120, 150, 190, 0.3)';
  for (const r of ROADS) {
    mmS.beginPath(); mmS.moveTo(mmX(r), 0); mmS.lineTo(mmX(r), MM_SIZE); mmS.stroke();
    mmS.beginPath(); mmS.moveTo(0, mmY(r)); mmS.lineTo(MM_SIZE, mmY(r)); mmS.stroke();
  }
  mmS.fillStyle = 'rgba(0, 229, 255, 0.5)';
  for (const r of ramps) mmS.fillRect(mmX(r.x) - 3, mmY(r.z) - 3, 6, 6);
  // o looping e um landmark: anel laranja na camada estatica do minimapa
  mmS.strokeStyle = 'rgba(255, 179, 0, 0.8)';
  mmS.lineWidth = 2;
  mmS.beginPath();
  mmS.arc(mmX(LOOP.x), mmY(LOOP.z), Math.max(3, LOOP.R * mmScale), 0, Math.PI * 2);
  mmS.stroke();
}
buildMinimapStatic();
export function drawMinimap() {
  mm.clearRect(0, 0, MM_SIZE, MM_SIZE);
  mm.drawImage(mmStatic, 0, 0);
  for (const p of pads) {
    if (Math.abs(p.x) > MM_WORLD || Math.abs(p.z) > MM_WORLD) continue;
    mm.beginPath();
    mm.arc(mmX(p.x), mmY(p.z), 4, 0, Math.PI * 2);
    mm.fillStyle = p.visited ? '#39ff88' : '#' + new THREE.Color(p.repo.color).getHexString();
    mm.fill();
  }
  for (const t of traffic) {
    mm.fillStyle = 'rgba(255,255,255,0.4)';
    mm.fillRect(mmX(t.mesh.position.x) - 1.5, mmY(t.mesh.position.z) - 1.5, 3, 3);
  }
  for (const p of phases) {
    const st = phaseStatus(p);
    mm.beginPath();
    mm.arc(mmX(p.def.x), mmY(p.def.z), Math.max(4, p.def.radius * mmScale + 2), 0, Math.PI * 2);
    mm.strokeStyle = st === 'locked' ? 'rgba(255,179,0,0.55)' : st === 'done' ? '#39ff88' : '#' + new THREE.Color(p.def.color).getHexString();
    mm.lineWidth = st === 'running' ? 3 : 2;
    mm.stroke();
  }
  for (const e of enemies) {
    if (!e.alive) continue;
    mm.fillStyle = '#ff2d55';
    mm.fillRect(mmX(e.x) - 3, mmY(e.z) - 3, 6, 6);
  }
  if (state.bossActive && mundo.boss && mundo.boss.alive) {
    mm.fillStyle = '#ff2d55';
    mm.fillRect(mmX(mundo.boss.x) - 3, mmY(mundo.boss.z) - 3, 7, 7);
  }
  mm.save();
  mm.translate(mmX(car.position.x), mmY(car.position.z));
  mm.rotate(Math.PI - state.heading);
  mm.beginPath();
  mm.moveTo(0, -7); mm.lineTo(5, 6); mm.lineTo(-5, 6);
  mm.closePath();
  mm.fillStyle = '#ffffff';
  mm.shadowColor = '#00e5ff';
  mm.shadowBlur = 10;
  mm.fill();
  mm.restore();
}
mundo.toast = toast;
