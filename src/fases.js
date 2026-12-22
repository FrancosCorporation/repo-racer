/* Fluxo das fases (comecar, atualizar, terminar) e tecla E. */
import { state } from './estado.js';
import { mundo } from './mundo.js';
import { clamp } from './nucleo.js';
import { loopCoins } from './looping.js';
import { DIFFS, applyPhaseLook, buildGates, clearGates, phaseDone, phaseState, phaseStatus, phaseUnlocked, phases, refreshPhaseBanner, saveDiff, savePhaseDone, setGateActive } from './fases-mapa.js';
import { clearEnemies, enemies, spawnEnemies, updateEnemies } from './rivais.js';

/* --- fluxo das fases --- */
const challengeEl = document.getElementById('challenge');
const phasePanel = document.getElementById('phase');
const phaseNameEl = document.getElementById('phase-name');
const phaseDescEl = document.getElementById('phase-desc');
const phaseLockEl = document.getElementById('phase-lock');
export const chNameEl = document.getElementById('ch-name');
export const chGoalEl = document.getElementById('ch-goal');
export const chTimeEl = document.getElementById('ch-time');
export const chProgEl = document.getElementById('ch-prog');
export const chLivesEl = document.getElementById('ch-lives');
export const chBarEl = document.getElementById('ch-bar');
const phaseEndEl = document.getElementById('phase-end');
const peTitleEl = document.getElementById('pe-title');
const peSubEl = document.getElementById('pe-sub');
const peRewardEl = document.getElementById('pe-reward');

function nearestPhase() {
  let best = null, bd = Infinity;
  for (const p of phases) {
    const d = Math.hypot(mundo.car.position.x - p.def.x, mundo.car.position.z - p.def.z);
    if (d < p.def.radius + 3 && d < bd) { bd = d; best = p; }
  }
  return best;
}

export function startPhase(p, diff) {
  if (!p || phaseState.active) return;
  if (state.bossActive) { mundo.toast('TERMINE O COMBATE PRIMEIRO!', '#ff5470'); return; }
  const def = p.def;
  if (!phaseUnlocked(def)) {
    mundo.toast('FASE BLOQUEADA — ' + def.unlock + ' PONTOS', '#ffb300');
    mundo.thud();
    return;
  }
  const di = clamp(diff === undefined ? mundo.lastDiff : Number(diff) | 0, 0, 2);
  mundo.lastDiff = di; saveDiff();
  const D = DIFFS[di];
  mundo.cancelLoopRide();
  phaseState.active = true;
  phaseState.phase = p;
  phaseState.def = def;
  phaseState.diff = di;
  phaseState.t = Math.round((def.time || 60) * D.timeMul);
  phaseState.progress = 0;
  phaseState.lives = (def.type === 'chase') ? D.lives : (def.lives || 0);
  phaseState.gate = 0;
  phaseState.inside = true;
  phaseState.hintT = 0;
  mundo.activePhaseZone = null;
  phasePanel.classList.remove('show');
  refreshPhaseBanner(p);
  if (def.type === 'boss') {
    mundo.startBoss();
    return;
  }
  challengeEl.classList.add('show');
  if (def.type === 'gates') buildGates(def);
  if (def.type === 'chase') spawnEnemies(def);
  // #6 desafio do laco: zera as orbes — o desafio comeca com o tubo cheio
  if (def.type === 'loop') {
    for (const c of loopCoins) { c.taken = false; c.respawn = 0; c.mesh.visible = true; }
  }
  mundo.toast('FASE: ' + def.name + ' — ' + D.key, '#ff2d95');
  mundo.tone(520, 0.18, { gain: 0.07 });
  mundo.tone(780, 0.22, { gain: 0.07, delay: 0.14 });
}

export function endPhase(win, reason) {
  if (!phaseState.active) return;
  const p = phaseState.phase;
  const def = phaseState.def;
  phaseState.active = false;
  clearGates();
  clearEnemies();
  challengeEl.classList.remove('show');
  const reward = win ? Math.round((def.reward || 0) * (DIFFS[phaseState.diff] || DIFFS[1]).mult) : 0;
  if (win) {
    mundo.scoreState.total += reward;
    if (!phaseDone.includes(def.id)) { phaseDone.push(def.id); savePhaseDone(); }
  }
  mundo.bankScore();
  peTitleEl.textContent = win ? 'FASE COMPLETA' : 'FASE FALHOU';
  peTitleEl.classList.toggle('fail', !win);
  peSubEl.textContent = reason || '';
  peRewardEl.textContent = win
    ? '+' + reward + ' pontos  ·  total ' + Math.round(mundo.scoreState.total)
    : 'total ' + Math.round(mundo.scoreState.total);
  phaseEndEl.classList.add('show');
  if (p) refreshPhaseBanner(p);
  if (win) {
    mundo.visitChime();
    mundo.tone(1180, 0.22, { type: 'triangle', gain: 0.06, delay: 0.2 });
  } else {
    mundo.thud();
  }
}

export function updatePhases(dt) {
  const now = performance.now();
  for (const p of phases) {
    applyPhaseLook(p);
    const st = phaseStatus(p);
    if (st !== p.lastStatus) {
      p.lastStatus = st;
      refreshPhaseBanner(p);
    }
    const running = st === 'running';
    const near = p === mundo.activePhaseZone;
    p.spin += dt * (running ? 2.4 : near ? 1.1 : 0.35);
    p.inner.rotation.z = p.spin;
    const pulse = 1 + Math.sin(now * 0.0022 + p.i) * (running ? 0.05 : 0.025);
    p.ring.scale.set(pulse, pulse, 1);
    p.ring.material.emissiveIntensity = running ? 5.6 : near ? 4 : st === 'locked' ? 1.1 : 2.6;
    p.beam.material.opacity = running ? 0.12 : near ? 0.09 : st === 'locked' ? 0.03 : 0.06;
    const bs = p === mundo.activePhaseZone ? 1.12 : 1;
    p.banner.scale.set(15 * bs, 5.6 * bs, 1);
    p.banner.material.opacity = near ? 1 : 0.85;
  }

  if (!phaseState.active) {
    const near = nearestPhase();
    if (near !== mundo.activePhaseZone) {
      mundo.activePhaseZone = near;
      if (near) {
        const st = phaseStatus(near);
        phaseNameEl.textContent = near.def.name;
        phaseDescEl.textContent = near.def.desc + '  ·  recompensa x1/' + 'x2/x3 pela dificuldade';
        phaseLockEl.textContent = st === 'locked'
          ? 'BLOQUEADA — REQUER ' + near.def.unlock + ' PONTOS'
          : st === 'done' ? 'JA CONCLUIDA — pode repetir' : 'ESCOLHA A DIFICULDADE:';
        phaseLockEl.classList.toggle('ready', st !== 'locked');
        document.getElementById('diff-row').style.display = st === 'locked' ? 'none' : 'flex';
        phasePanel.classList.add('show');
        if (phaseState.active) phasePanel.classList.remove('show');
      } else {
        phasePanel.classList.remove('show');
      }
    }
    return;
  }

  const def = phaseState.def;
  phaseState.hintT = Math.max(0, phaseState.hintT - dt);
  phaseState.t = Math.max(0, phaseState.t - dt);
  if (def.type === 'ring') {
    phaseState.inside = Math.hypot(mundo.car.position.x - def.x, mundo.car.position.z - def.z) <= def.radius;
    if (!phaseState.inside && phaseState.hintT <= 0) {
      mundo.toast('VOLTE PARA O CIRCULO!', '#ffb300');
      phaseState.hintT = 2.5;
    }
  }
  if (def.type === 'drift' || def.type === 'ring') {
    const goalNow = Math.round((def.goal || 0) * (DIFFS[phaseState.diff] || DIFFS[1]).goalMul);
    if (goalNow > 0 && phaseState.progress >= goalNow) {
      endPhase(true, def.name + ' dominada com ' + Math.round(phaseState.progress) + ' pontos de derrapagem.');
    } else if (phaseState.t <= 0) {
      endPhase(false, 'O tempo acabou com ' + Math.round(phaseState.progress) + '/' + Math.round((def.goal || 0) * (DIFFS[phaseState.diff] || DIFFS[1]).goalMul) + ' pontos de derrapagem.');
    }
  } else if (def.type === 'gates') {
    const g = def.gates[phaseState.gate];
    if (g && Math.hypot(mundo.car.position.x - g[0], mundo.car.position.z - g[1]) < 7) {
      phaseState.gate++;
      mundo.scoreState.total += 250;
      mundo.visitChime();
      setGateActive(phaseState.gate);
      mundo.toast('PORTAL ' + phaseState.gate + '/' + def.gates.length + '  +250', '#00e5ff');
    }
    if (phaseState.gate >= def.gates.length) {
      endPhase(true, 'Todos os ' + def.gates.length + ' portais em ' + Math.round(def.time - phaseState.t) + 's.');
    } else if (phaseState.t <= 0) {
      endPhase(false, 'Faltaram ' + (def.gates.length - phaseState.gate) + ' portais.');
    }
  } else if (def.type === 'chase') {
    updateEnemies(dt);
    if (phaseState.lives <= 0) endPhase(false, 'Os rivais acabaram com voce. Tente de novo!');
    else if (enemies.length && enemies.every((e) => !e.alive)) endPhase(true, 'Voce destruiu os ' + enemies.length + ' rivais!');
    else if (phaseState.t <= 0) endPhase(true, 'Voce aguentou ' + def.time + 's de caca.');
  } else if (def.type === 'loop') {
    // #6 progresso = orbes coletadas dentro do laco (hook no bloco de coleta)
    const goalNow = Math.round((def.goal || 8) * (DIFFS[phaseState.diff] || DIFFS[1]).goalMul);
    if (phaseState.progress >= goalNow) {
      endPhase(true, 'As ' + goalNow + ' orbes do laco na mochila — volta linda!');
    } else if (phaseState.t <= 0) {
      endPhase(false, 'Faltaram ' + (goalNow - phaseState.progress) + ' orbes do laco.');
    }
  } else if (def.type === 'boss') {
    // a luta roda em updateBoss; se o SEGV for vencido fora da fase (?boss=1),
    // a fase ficaria presa ativa para sempre — aqui ela tambem termina
    if (!state.bossActive) {
      const win = mundo.bossResult === 'win';
      endPhase(win, win ? 'SEGV foi ao chao — arena dominada!' : 'SEGV sobreviveu. Tente de novo!');
    }
  }
}

export function interact() {
  if (phaseState.active) return;
  if (mundo.activePhaseZone) { startPhase(mundo.activePhaseZone); return; }
  mundo.openActive();
}
// teclas 1/2/3: comecar a fase em facil/medio/dificil quando perto de um circulo
window.addEventListener('keydown', (e) => {
  if (!mundo.activePhaseZone || phaseState.active) return;
  if (e.key === '1') startPhase(mundo.activePhaseZone, 0);
  else if (e.key === '2' || e.key === 'e' || e.key === 'E' || e.key === 'Enter') startPhase(mundo.activePhaseZone, 1);
  else if (e.key === '3') startPhase(mundo.activePhaseZone, 2);
});

document.querySelectorAll('#diff-row .diff').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (!mundo.activePhaseZone) return;
    startPhase(mundo.activePhaseZone, Number(btn.dataset.diff) || 0);
  });
});
document.getElementById('phase-go').addEventListener('click', () => { if (mundo.activePhaseZone) startPhase(mundo.activePhaseZone); });
document.getElementById('pe-retry').addEventListener('click', () => {
  const p = phaseState.phase;
  phaseEndEl.classList.remove('show');
  if (p) startPhase(p);
});
document.getElementById('pe-close').addEventListener('click', () => phaseEndEl.classList.remove('show'));
