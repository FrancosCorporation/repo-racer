/* Gamepad, teclado, toque, garagem e inicio da corrida. */
import * as THREE from 'three';
import { CARS } from './config.js';
import { state, stats, keys, pad } from './estado.js';
import { mundo } from './mundo.js';
import { loopLapsEl } from './looping.js';
import { interact } from './fases.js';
import { glow, kitNeon, kitPhantom, kitTank, paint, paintDark, rimCapMat, underglowMat } from './carro.js';
import { resetBumper } from './transito.js';
import { startBoss } from './chefao.js';
import { audio, initAudio } from './audio.js';

export function pollGamepad() {
  if (!navigator.getGamepads) return;
  const gp = Array.from(navigator.getGamepads()).find(Boolean);
  if (!gp) {
    pad.up = pad.down = pad.left = pad.right = pad.nitro = pad.hb = false;
    return;
  }
  const ax = gp.axes[0] || 0;
  pad.left = ax < -0.3 || (gp.buttons[14] && gp.buttons[14].pressed);
  pad.right = ax > 0.3 || (gp.buttons[15] && gp.buttons[15].pressed);
  pad.up = (gp.buttons[7] && gp.buttons[7].pressed) || (gp.buttons[0] && gp.buttons[0].pressed);
  pad.down = (gp.buttons[6] && gp.buttons[6].pressed) || (gp.buttons[1] && gp.buttons[1].pressed);
  pad.nitro = (gp.buttons[5] && gp.buttons[5].pressed) || (gp.buttons[2] && gp.buttons[2].pressed);
  pad.hb = !!(gp.buttons[4] && gp.buttons[4].pressed);
  pad.open = (gp.buttons[3] && gp.buttons[3].pressed) || (gp.buttons[9] && gp.buttons[9].pressed);
  if (pad.open && !pad.prevOpen) {
    if (!state.started) startGame();
    else interact();
  }
  pad.prevOpen = pad.open;
}

mundo.selectedCar = 0;
export const garageEl = document.getElementById('garage');
CARS.forEach((c, i) => {
  const card = document.createElement('div');
  card.className = 'car-card' + (i === 0 ? ' sel' : '');
  card.innerHTML = '<div class="name" style="color:#' + new THREE.Color(c.color).getHexString() + '">' + c.name + '</div>' +
    '<div class="spec">' + c.spec + '<br>vel. max ' + c.max * 4 + ' km/h</div>';
  card.addEventListener('click', () => {
    mundo.selectedCar = i;
    Array.from(garageEl.children).forEach((el, j) => el.classList.toggle('sel', j === i));
  });
  garageEl.appendChild(card);
});

export function applyCarChoice() {
  const c = CARS[mundo.selectedCar];
  paint.color.set(c.color);
  paintDark.color.set(new THREE.Color(c.color).multiplyScalar(0.25));
  glow.color.set(c.glow);
  underglowMat.color.set(c.glow);
  rimCapMat.color.set(c.glow);
  stats.accel = c.accel;
  stats.max = c.max;
  stats.grip = c.grip;
  // E1: identidade 3D própria de cada carro (mesma carroceria, kits distintos)
  kitNeon.visible = mundo.selectedCar === 0;
  kitPhantom.visible = mundo.selectedCar === 1;
  kitTank.visible = mundo.selectedCar === 2;
}

export function startGame() {
  if (state.started) return;
  applyCarChoice();
  resetBumper(); // nova corrida: carro novinho (sem amassado de sessao passada)
  mundo.loopBestShown = false;
  // sessao nova: placar de voltas, corrente e gravacao recomecam do zero;
  // o ghost do recorde (loopGhostBest) SOBREVIVE: foi carregado do
  // localStorage na abertura e segue visivel sem precisar refazer a volta
  mundo.loopLapsTotal = 0;
  mundo.loopStreak = 0;
  mundo.loopLastExitT = -1;
  mundo.loopGhostRec = null;
  if (loopLapsEl) loopLapsEl.textContent = '0';
  state.started = true;
  state.startTime = performance.now();
  initAudio();
  if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
  document.getElementById('start').classList.add('hide');
}
document.getElementById('go').addEventListener('click', startGame);
document.getElementById('again').addEventListener('click', () => location.reload());
document.getElementById('done-boss').addEventListener('click', startBoss);
document.getElementById('done-retry').addEventListener('click', () => {
  document.getElementById('done').classList.remove('show');
  startBoss();
});

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'w', 'W'].includes(e.key)) keys.up = true;
  if (['ArrowDown', 's', 'S'].includes(e.key)) keys.down = true;
  if (['ArrowLeft', 'a', 'A'].includes(e.key)) keys.left = true;
  if (['ArrowRight', 'd', 'D'].includes(e.key)) keys.right = true;
  if (e.key === 'Shift') keys.nitro = true;
  if (e.key === ' ') keys.hb = true;
  if (e.key === 'e' || e.key === 'E' || e.key === 'Enter') interact();
  if (e.key === 'm' || e.key === 'M') {
    audio.muted = !audio.muted;
    document.getElementById('sound').textContent = 'som: ' + (audio.muted ? 'off' : 'on');
  }
  if ([' ', 'ArrowUp', 'ArrowDown'].includes(e.key)) e.preventDefault();
  if (!state.started && (e.key === ' ' || e.key === 'Enter')) startGame();
});
window.addEventListener('keyup', (e) => {
  if (['ArrowUp', 'w', 'W'].includes(e.key)) keys.up = false;
  if (['ArrowDown', 's', 'S'].includes(e.key)) keys.down = false;
  if (['ArrowLeft', 'a', 'A'].includes(e.key)) keys.left = false;
  if (['ArrowRight', 'd', 'D'].includes(e.key)) keys.right = false;
  if (e.key === 'Shift') keys.nitro = false;
  if (e.key === ' ') keys.hb = false;
});

function bindTouch(id, key) {
  const el = document.getElementById(id);
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); keys[key] = true; });
  el.addEventListener('pointerup', (e) => { e.preventDefault(); keys[key] = false; });
  el.addEventListener('pointercancel', () => { keys[key] = false; });
  el.addEventListener('pointerleave', () => { keys[key] = false; });
}
bindTouch('t-left', 'left');
bindTouch('t-right', 'right');
bindTouch('t-gas', 'up');
bindTouch('t-brake', 'down');
bindTouch('t-nitro', 'nitro');
bindTouch('t-hb', 'hb');

export const visitedEl = document.getElementById('visited');
export const totalEl = document.getElementById('total');
