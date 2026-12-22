/* Direcao de camera: orbita no menu, voo de abertura, revelacao do chefao e
   os modos de camera da tecla C. So observa o estado do jogo; roda depois de
   apresentacao.js e sobrescreve a camera quando ha um plano em cena. */
import * as THREE from 'three';
import { state, keys, pad } from './estado.js';
import { mundo } from './mundo.js';
import { REDUCED_MOTION, camera, shotMode } from './nucleo.js';
import { car } from './carro.js';

const INTRO_S = 3.6, BOSS_S = 3.0;
const MODOS = ['PERSEGUICAO', 'RENTE AO CHAO', 'CINEMA', 'DRONE'];
const card = document.getElementById('cine-card');
const eye = new THREE.Vector3(), alvo = new THREE.Vector3(), fim = new THREE.Vector3();
const trilho = new THREE.Vector3();
let plano = null, t = 0, orbita = 0, modo = 0, iniciado = false, chefe = false, trilhoT = 0, rodando = 0;

const suave = (x) => x * x * (3 - 2 * x);
/* ponto relativo ao carro: lado, altura, frente */
function rel(v, lado, alt, frente, x = car.position.x, z = car.position.z, h = state.heading) {
  return v.set(
    x + Math.sin(h) * frente + Math.cos(h) * lado, alt,
    z + Math.cos(h) * frente - Math.sin(h) * lado
  );
}

function entrar(nome, titulo, sub) {
  plano = nome; t = 0;
  card.querySelector('b').textContent = titulo;
  card.querySelector('span').textContent = sub;
  document.body.classList.add('cine');
}
function sair() {
  if (plano === 'intro') state.startTime = performance.now(); // cronometro so conta a corrida
  plano = null;
  document.body.classList.remove('cine');
}

/* a fisica para enquanto o chefao e apresentado */
export const cinemaCongela = () => plano === 'boss';

export function cinema(dt) {
  document.body.classList.toggle('menu', !state.started);
  if (state.started && !plano && (rodando += dt) > 9) document.body.classList.add('rodando'); // some o quadro de titulo
  if (state.started && !iniciado) {
    iniciado = true;
    if (!REDUCED_MOTION && !shotMode && !state.bossActive) entrar('intro', 'REPO RACER', 'distrito neon · treze repositorios · uma noite');
  }
  if (state.bossActive && !chefe && !REDUCED_MOTION && mundo.boss) entrar('boss', 'SEGV', 'o cacador · falha de segmentacao');
  chefe = state.bossActive;

  if (!state.started) {
    if (REDUCED_MOTION || shotMode) return;
    orbita += dt * 0.11;
    const a = state.heading + 2.4 + orbita;
    camera.position.set(car.position.x + Math.sin(a) * 9.5, 2.1 + Math.sin(orbita * 1.7) * 0.6, car.position.z + Math.cos(a) * 9.5);
    camera.up.set(0, 1, 0);
    camera.lookAt(car.position.x, 1.0, car.position.z);
    fov(42);
    return;
  }

  if (plano) {
    t += dt;
    camera.up.set(0, 1, 0);
    if (plano === 'intro') {
      // acelerar pula a abertura
      if (keys.up || pad.up || t >= INTRO_S || state.bossActive) { sair(); return; }
      const k = suave(t / INTRO_S);
      rel(eye, 16 * (1 - k), 22 - 17.4 * k, 26 - 37 * k);
      rel(alvo, 0, 1.2, 7 * k);
      camera.position.copy(eye);
      camera.lookAt(alvo);
      fov(34 + 28 * k);
    } else {
      const b = mundo.boss;
      if (!b || !state.bossActive || t >= BOSS_S) { sair(); return; }
      const k = suave(t / BOSS_S);
      const a = b.heading - 0.9 + 1.5 * k;
      const d = 13 - 4 * k;
      camera.position.set(b.x + Math.sin(a) * d, 1.3 + 1.6 * k, b.z + Math.cos(a) * d);
      camera.lookAt(b.x, 1.6, b.z);
      fov(46 - 8 * k);
    }
    return;
  }

  if (state.looping || shotMode || modo === 0) return; // camera padrao de corrida
  camera.up.set(0, 1, 0);
  if (modo === 1) {
    camera.position.copy(rel(eye, 0, state.y + 1.25, -6.2));
    camera.lookAt(rel(alvo, 0, state.y + 1.15, 10));
    fov(72 + Math.min(14, Math.abs(state.speed) * 0.35));
  } else if (modo === 2) {
    // camera de beira de pista: fica parada e acompanha o carro passar
    trilhoT -= dt;
    if (trilhoT <= 0 || trilho.distanceTo(car.position) > 46) {
      trilhoT = 4;
      rel(trilho, Math.random() < 0.5 ? -7 : 7, 1.1 + Math.random() * 3, 26);
    }
    camera.position.copy(trilho);
    camera.lookAt(car.position.x, state.y + 0.8, car.position.z);
    fov(38);
  } else {
    fim.copy(rel(eye, 0, state.y + 24, -20));
    camera.position.copy(fim);
    camera.lookAt(rel(alvo, 0, 0, 8));
    fov(55);
  }
}

function fov(v) {
  if (camera.fov === v) return;
  camera.fov = v;
  camera.updateProjectionMatrix();
}

window.addEventListener('keydown', (e) => {
  if (e.key !== 'c' && e.key !== 'C') return;
  if (!state.started || e.ctrlKey || e.metaKey) return;
  modo = (modo + 1) % MODOS.length;
  trilhoT = 0;
  mundo.toast('CAMERA: ' + MODOS[modo], '#7ef0ff');
});
