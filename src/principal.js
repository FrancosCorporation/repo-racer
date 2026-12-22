/* Laco principal, redimensionamento e ganchos de debug (?debug=1). */
import * as THREE from 'three';
import { CARS } from './config.js';
import { state, stats, keys } from './estado.js';
import { mundo } from './mundo.js';
import { REDUCED_MOTION, camera, params, renderer, scene } from './nucleo.js';
import { puddlePlaced } from './ruas.js';
import { antennaTips, buildingMats, buildings } from './predios.js';
import { loadLoopGhost, loopBoostPads, loopCoins, loopGateMat, loopGhostMesh } from './looping.js';
import { groundHeightAt, pads } from './pracas.js';
import { phaseDone, phaseState, phaseStatus, phases, savePhaseDone } from './fases-mapa.js';
import { enemies } from './rivais.js';
import { endPhase, startPhase } from './fases.js';
import { car, carBody, kitNeon, kitPhantom, kitTank } from './carro.js';
import { blinkerMat, bumperDent, sparks, traffic } from './transito.js';
import { AILog, losClear } from './chefao-corpo.js';
import { brain, brainLoad, brainPaint, brainSave, brainSelfTest } from './ia-llm.js';
import { bossEnd, damageBoss, hurtPlayer, startBoss } from './chefao.js';
import { audio } from './audio.js';
import { applyCarChoice, garageEl, startGame } from './controles.js';
import { SCORE_KEY, scoreState, wayArrowMesh } from './hud.js';
import { adaptQuality, bloom, composer, qLevel, smaa } from './pos-processamento.js';
import { cancelLoopRide, clock, update } from './fisica.js';
import { present } from './apresentacao.js';
import { cinema, cinemaCongela } from './cinema.js';
import { clima } from './clima.js';
import { gradePass } from './pos-processamento.js';

const FIXED_DT = 1 / 60;
mundo.FIXED_DT = FIXED_DT;
const MAX_STEPS = 5;
let accumulator = 0;

renderer.setAnimationLoop(() => {
  const frameDt = Math.min(clock.getDelta(), 0.05);
  adaptQuality(frameDt); // B3: mede e ajusta a qualidade em tempo real
  accumulator = Math.min(accumulator + frameDt, 0.25);
  let steps = 0;
  while (accumulator >= FIXED_DT && steps < MAX_STEPS) {
    if (!cinemaCongela()) update(FIXED_DT);
    accumulator -= FIXED_DT;
    steps++;
  }
  if (steps === MAX_STEPS) accumulator = 0;
  present(frameDt);
  cinema(frameDt);
  clima(frameDt);
  const g = gradePass.uniforms;
  g.uTime.value = (g.uTime.value + frameDt) % 100;
  const corre = state.started && !REDUCED_MOTION ? Math.max(0, Math.abs(state.speed) - 22) / 22 : 0;
  g.uSpeed.value += (Math.min(1, corre + (state.boosting ? 0.45 : 0)) - g.uSpeed.value) * Math.min(1, frameDt * 4);
  composer.render();
});

['keydown', 'pointerdown', 'touchstart'].forEach((ev) => {
  window.addEventListener(ev, () => {
    if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
  }, { passive: true });
});

window.addEventListener('error', (e) => {
  const el = document.getElementById('start');
  if (el && !el.classList.contains('hide')) {
    const tag = el.querySelector('.tag');
    if (tag) tag.textContent = 'Falha ao carregar o jogo: ' + (e.message || 'erro desconhecido') + ' — verifique a conexao (CDN) e recarregue a pagina.';
  }
});

window.addEventListener('beforeunload', () => {
  try {
    if (audio.ctx && audio.ctx.state !== 'closed') audio.ctx.close();
    composer.dispose();
    renderer.dispose();
    scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      const mats = obj.material ? (Array.isArray(obj.material) ? obj.material : [obj.material]) : [];
      for (const mat of mats) {
        for (const key of ['map', 'emissiveMap', 'normalMap', 'alphaMap']) {
          if (mat[key] && mat[key].dispose) mat[key].dispose();
        }
        if (mat.dispose) mat.dispose();
      }
    });
  } catch (e) {
    /* cleanup best-effort */
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  if (smaa) smaa.setSize(window.innerWidth, window.innerHeight);
});

if (params.has('debug')) {
  window.__rr = {
    state,
    keys,
    scoreState,
    startBoss,
    damageBoss,
    hurtPlayer: () => hurtPlayer(true),
    getBoss: () => mundo.boss,
    aiLog: AILog,
    losClear: (x1, z1, x2, z2) => losClear(x1, z1, x2, z2),
    bossEnd,
    setCar: (x, z, h, s) => {
      cancelLoopRide();
      // o harness de validacao teleporta o carro sem passar pela tela de
      // start: sem isso `update` trata o jogo como inativo e o TANK fica
      // parado no deck (falso-negativo da validacao pos-reload)
      if (!state.started) { state.started = true; state.startTime = performance.now(); try { document.getElementById('start').classList.add('hide'); } catch (e) {} }
      if (state.finished) state.finished = false;
      state.y = 0; state.vy = 0; state.airborne = false;
      car.position.x = x; car.position.z = z;
      // snap da camera no teleporte: posiciona atras do carro e olha pra ele
      // na hora (evita N frames de travelling no screenshot do harness). No
      // jogo real nao ha teleporte — este bloco so roda via __rr.setCar.
      if (h !== undefined) {
        const bx = x - Math.sin(h) * 14, bz = z - Math.cos(h) * 14;
        camera.position.set(bx, state.y + 6.8, bz);
        camera.up.set(0, 1, 0); mundo.camUpY = 1; mundo.camUpZ = 0;
        camera.lookAt(x + Math.sin(h) * 7, 1.6 + state.y * 0.8, z + Math.cos(h) * 7);
      }
      if (h !== undefined) { state.heading = h; state.moveH = h; state.slip = 0; }
      if (s !== undefined) state.speed = s;
    },
    carState: () => [car.position.x, car.position.z, state.y, state.vy, state.airborne],
    loopState: () => ({
      looping: state.looping, a: state.loopA, laps: mundo.loopLaps, lapT: mundo.loopLapT,
      x: car.position.x, z: car.position.z, y: state.y, padBoost: state.padBoost,
      gate: loopGateMat ? '#' + loopGateMat.color.getHexString() : null,
      lapsTotal: mundo.loopLapsTotal, streak: mundo.loopStreak,
      ghost: !!(mundo.loopGhostBest && mundo.loopGhostBest.s), ghostRec: !!mundo.loopGhostRec,
      ghostVis: loopGhostMesh ? loopGhostMesh.visible : false,
      pitch: Number(carBody.rotation.x.toFixed(3)),
      camUp: [Number(camera.up.y.toFixed(3)), Number(camera.up.z.toFixed(3))]
    }),
    groundAt: (x, z) => groundHeightAt(x, z),
    camPos: () => { const d = camera.getWorldDirection(new THREE.Vector3()); return [camera.position.x, camera.position.y, camera.position.z, +d.x.toFixed(3), +d.y.toFixed(3), +d.z.toFixed(3)]; },
    setCam: (x, y, z, tx, ty, tz) => { camera.position.set(x, y, z); camera.lookAt(tx, ty, tz); return true; },
    render1: () => { present(FIXED_DT); composer.render(); return true; },
    setAir: (x, z, y, heading, speed) => {
      car.position.x = x; car.position.z = z;
      state.y = y; state.vy = 0; state.airborne = true;
      if (heading !== undefined) { state.heading = heading; state.moveH = heading; state.slip = 0; }
      if (speed !== undefined) state.speed = speed;
    },
    carSlip: () => [state.slip, state.steer, state.speed, state.heading],
    buildings,
    traffic,
    phases,
    phaseState,
    enemies,
    startPhase: (id, diff) => {
      const p = phases.find((x) => x.def.id === id || x.def.name === String(id).toUpperCase());
      if (p) startPhase(p, diff);
      return p ? p.def.id : null;
    },
    phaseStatus: (id) => {
      const p = phases.find((x) => x.def.id === id);
      return p ? phaseStatus(p) : null;
    },
    endPhase,
    resetScore: () => {
      // zera pontuacao E o recorde em cache: permite testar a progressao de fases
      scoreState.total = 0; scoreState.chain = 0;
      mundo.bestScoreCached = -1;
      try { localStorage.removeItem(SCORE_KEY); } catch (e) { /* sem storage */ }
    },
    // troca de carro via harness (aplica stats + pintura sem passar pela garagem)
    selCar: (i) => {
      mundo.selectedCar = ((i % CARS.length) + CARS.length) % CARS.length;
      try { applyCarChoice(); } catch (e) {}
      Array.from(garageEl.children).forEach((el, j) => el.classList.toggle('sel', j === mundo.selectedCar));
      return CARS[mundo.selectedCar].name;
    },
    resetProgress: () => { phaseDone.length = 0; savePhaseDone(); },
    clearTraffic: () => { for (const t of traffic) { t.speed = 0; t.mesh.position.set(200, 0, 200); } },
    sparksCount: () => sparks.reduce((a, s) => a + (s.life > 0 ? 1 : 0), 0),
    bumperDent: () => bumperDent,
    puddles: () => puddlePlaced,
    windowGlow: () => buildingMats[0].emissiveIntensity,
    bossBlob: () => mundo.bossMesh && mundo.bossMesh.group.userData.blob
      ? { vis: mundo.bossMesh.group.userData.blob.visible, x: mundo.bossMesh.group.userData.blob.position.x, z: mundo.bossMesh.group.userData.blob.position.z }
      : null,
    blinkerMat,
    loopCoins,
    loopBoostPads: () => loopBoostPads,
    wayArrowMesh,
    pads,
    resetCrash: () => { mundo.crashCd = 0; },
    instancedCounts: () => scene.children.filter((o) => o.isInstancedMesh).map((o) => o.count),
    antennaCount: () => antennaTips.length,
    reducedMotion: () => REDUCED_MOTION,
    llm: {
      load: (i) => brainLoad(i | 0),
      status: () => ({
        enabled: brain.enabled, loading: brain.loading, progress: brain.progress,
        model: brain.engineModel, reqs: brain.reqs, ok: brain.ok, fallback: brain.fallback,
        applied: brain.applied,
        lastErr: brain.lastErr, lastMs: brain.lastMs, lastRaw: brain.lastRaw,
        lastMotivo: brain.lastMotivo, busy: brain.busy, gpu: !!navigator.gpu,
      }),
      enable: (on) => { brain.enabled = !!on && !!brain.engine; brainSave(); brainPaint(); return brain.enabled; },
      test: (n) => brainSelfTest(n),
      _brain: brain, // escape hatch de teste (fallback com motor falso, inspeção)
    },
    // validação das fases B/E: qualidade adaptativa, kits e trânsito
    perf: () => ({ q: qLevel, pr: renderer.getPixelRatio(), bloom: +bloom.strength.toFixed(2), smaa: !!(smaa && smaa.enabled) }),
    adaptN: (n) => { for (let i = 0; i < (n || 1); i++) adaptQuality(0.05); return qLevel; },
    kits: () => [kitNeon.visible, kitPhantom.visible, kitTank.visible],
    lights: () => {
      let n = 0;
      scene.traverse((o) => { if (o.isLight) n++; });
      return n;
    },
    step: (n = 1) => { for (let i = 0; i < n; i++) { update(FIXED_DT); present(FIXED_DT); } },
  };
  // fantasma do recorde anterior volta junto (usa scene/ensureLoopGhost —
  // por isso roda aqui no fim do setup, nao la no topo do modulo).
  try { loadLoopGhost(); } catch (e) { /* sem storage/ghost: segue o jogo */ }
}
if (params.has('boss')) {
  startGame();
  startBoss();
}
if (params.has('phase')) {
  const raw = params.get('phase') || 'p1';
  const pid = /^\d+$/.test(raw) ? 'p' + raw : raw;
  const target = phases.find((p) => p.def.id === pid || p.def.name === raw.toUpperCase());
  startGame();
  if (target) startPhase(target);
}
