/* Passo fixo da fisica: direcao, colisao, looping e coleta. */
import * as THREE from 'three';
import { REPOS, WORLD_BOUND } from './config.js';
import { state, stats, MAX_REVERSE, keys, pad, BRAKE, FRICTION } from './estado.js';
import { mundo } from './mundo.js';
import { clamp, rand } from './nucleo.js';
import { sun } from './ceu.js';
import { antennaTips, buildings, updateWindowBlink } from './predios.js';
import { LOOP, LOOP_A_EXIT, LOOP_BEST_KEY, LOOP_MOUTH, LOOP_NEED_V, deckH, ensureLoopGhost, loopBoostPads, loopCoins, loopGhostMesh, loopGround, loopLapsEl, saveLoopGhost, updateLoopBestHud, wrapPi } from './looping.js';
import { PAD_RADIUS, groundHeightAt, pads, rampAt, unstickRamp } from './pracas.js';
import { phaseState } from './fases-mapa.js';
import { enemies } from './rivais.js';
import { updatePhases } from './fases.js';
import { car, carBody, contactBlob, flames, glow, headlight, headlightCone, nitroLight, pickups, wheels } from './carro.js';
import { blinkerMat, smokes, spawnSmoke, spawnSparks, traffic, updateSparks } from './transito.js';
import { bossEnd, updateBoss } from './chefao.js';
import { addSkid, comboBlip, pickupBlip, skids, tone, updateAudio, visitChime } from './audio.js';
import { visitedEl } from './controles.js';
import { SCORE_KEY, bankScore, onCrash, padDesc, padName, padPanel, scoreState, toast, wayEl, wayLabel, wayName } from './hud.js';

export const clock = new THREE.Clock();
export const camOffset = new THREE.Vector3(0, 5.1, -11.6);
export const UP_AXIS = new THREE.Vector3(0, 1, 0); // B4: reuso (antes new Vector3/quadro)
export const tmpVec = new THREE.Vector3();
export const tmpVec2 = new THREE.Vector3();
let prevSpeed = 0;
mundo.shake = 0;
mundo.frameCount = 0;

function finishMission() {
  if (state.finished) return;
  state.finished = true;
  const elapsed = (performance.now() - state.startTime) / 1000;
  const mins = String(Math.floor(elapsed / 60)).padStart(2, '0');
  const secs = String(Math.floor(elapsed % 60)).padStart(2, '0');
  document.getElementById('done-time').textContent = mins + ':' + secs;
  const key = 'francos-repo-racer-best';
  const best = Number(localStorage.getItem(key) || 0);
  const bestEl = document.getElementById('done-best');
  if (!best || elapsed < best) {
    localStorage.setItem(key, String(elapsed));
    bestEl.textContent = 'Novo recorde!';
  } else {
    const bm = String(Math.floor(best / 60)).padStart(2, '0');
    const bs = String(Math.floor(best % 60)).padStart(2, '0');
    bestEl.textContent = 'Melhor tempo: ' + bm + ':' + bs;
  }
  const prevScoreBest = Number(localStorage.getItem(SCORE_KEY) || 0);
  bankScore();
  const finalScore = scoreState.total;
  document.getElementById('done-score').textContent = finalScore > prevScoreBest
    ? 'Pontuacao: ' + finalScore + ' — novo recorde de pontos!'
    : 'Pontuacao: ' + finalScore + ' (recorde: ' + prevScoreBest + ')';
  document.getElementById('done-boss').style.display = 'block';
  document.getElementById('done-retry').style.display = 'none';
  document.getElementById('done').classList.add('show');
}

/* Inclinacao VISIVEL do chassi. O deck tem 5,4 graus e a tangente do tubo na
   boca tem 30: trocar de um para o outro em um frame dava uma "cotovelada".
   O blend de ~0,2s e ancorado no angulo que o carro ja tinha na tela, entao a
   entrada e a saida do laco ficam suaves sem atrasar o rastreio da tangente. */
function bodyPitch(target, dt) {
  state.loopPitchBlend = Math.max(0, state.loopPitchBlend - dt * 5);
  const k = state.loopPitchBlend;
  carBody.rotation.x = state.loopPitchFrom * k + target * (1 - k);
}

// rede de seguranca: nada (fase, duelo, teleporte de teste) deve comecar com o
// carro "grudado" no passeio do laco
export function cancelLoopRide() {
  if (loopGhostMesh) loopGhostMesh.visible = false;
  if (!state.looping) return;
  state.looping = false;
  state.loopA = 0;
  state.loopPitchBlend = 0;
}
mundo.cancelLoopRide = cancelLoopRide;

export function update(dt) {
  const active = state.started && (!state.finished || state.bossActive || phaseState.active);
  mundo.crashCd = Math.max(0, mundo.crashCd - dt);
  mundo.loopHintCd = Math.max(0, mundo.loopHintCd - dt);
  mundo.invulnT = Math.max(0, mundo.invulnT - dt);
  mundo.bossHitCd = Math.max(0, mundo.bossHitCd - dt);
  if (state.bossActive) {
    mundo.bossTimer -= dt;
    if (mundo.bossTimer <= 0) {
      mundo.bossTimer = 0;
      bossEnd(false, 'O tempo acabou — SEGV escapou ileso.');
    } else if (mundo.boss && mundo.boss.alive) {
      updateBoss(dt);
    }
  }
  const hbNow = keys.hb || pad.hb;
  if (active) {
    if (keys.up || pad.up) state.speed += 28 * stats.accel * dt;
    else if (keys.down || pad.down) state.speed -= BRAKE * dt;
    // #2 dentro do laco nao ha friccao de rua: quem solta o acelerador COZA
    // (a gravidade manda), quem freia de verdade ainda consegue cair
    else if (!state.looping) state.speed *= Math.exp(-FRICTION * dt);
    if (hbNow && !state.airborne && Math.abs(state.speed) > 0.5) state.speed *= Math.exp(-2.4 * dt);

    state.boosting = (keys.nitro || pad.nitro) && state.nitro > 0.02 && state.speed > 2;
    if (state.boosting) {
      state.speed += 46 * dt;
      state.nitro = Math.max(0, state.nitro - dt * 0.33);
    } else {
      state.nitro = Math.min(1, state.nitro + dt * 0.07);
    }
    state.padBoost = Math.max(0, state.padBoost - dt);
    // o boost dos pads do laco tambem levanta o teto de velocidade: sem isso o
    // clamp do frame seguinte engole o ganho e o TANK nunca alcanca o laco
    // no laco quem manda e a energia (gravidade); o teto de rua fica de fora
    const maxSpeed = state.looping ? LOOP_NEED_V * 1.4
      : ((state.boosting || state.padBoost > 0.001) ? stats.max * 1.45 : stats.max);
    state.speed = clamp(state.speed, MAX_REVERSE, maxSpeed);
    if (!state.boosting && !state.looping && state.speed > stats.max) state.speed -= 18 * dt;

    const steerInput = ((keys.left || pad.left) ? 1 : 0) - ((keys.right || pad.right) ? 1 : 0);
    const speedFactor = Math.min(1, Math.abs(state.speed) / 12);
    const steerTarget = steerInput * speedFactor * (hbNow ? 1.3 : 1);
    state.steer += (steerTarget - state.steer) * Math.min(1, dt * 8);
    const maxTurn = (hbNow ? 3.4 : 2.4) * stats.grip * dt;
    state.heading += clamp(state.steer * 2.15 * stats.grip * (hbNow ? 1.35 : 1) * dt * Math.sign(state.speed || 1), -maxTurn, maxTurn);
  } else {
    state.speed *= Math.exp(-FRICTION * dt);
    state.boosting = false;
    state.driftCharge = 0;
    state.driftBoost = 0;
  }

  // escorregao real: moveH (trajetoria) persegue heading (frente) com atraso = deslize;
  // moveH anda na velocidade do giro da frente limitada pelo grip dos pneus
  const spd = Math.abs(state.speed);
  // na zona de drift o chao solta: derrapa de verdade, sem precisar do freio de mao
  const looseGround = phaseState.active && !!phaseState.def && phaseState.def.type === 'ring' && phaseState.inside;
  const tireGrip = (hbNow ? 0.85 : Math.max(1.8, 6.5 - spd * 0.16)) * (looseGround ? 0.4 : 1) * dt;
  const sDiff = Math.atan2(Math.sin(state.heading - state.moveH), Math.cos(state.heading - state.moveH));
  state.slip = sDiff;
  state.moveH += Math.max(-tireGrip, Math.min(tireGrip, sDiff));
  if (active) state.speed *= Math.exp(-Math.min(Math.abs(sDiff), 1.2) * (hbNow ? 1.6 : 0.7) * dt);
  const preX = car.position.x, preZ = car.position.z;
  car.position.x += Math.sin(state.moveH) * state.speed * dt;
  car.position.z += Math.cos(state.moveH) * state.speed * dt;
  car.rotation.y = state.heading;

  const accelNow = (state.speed - prevSpeed) / Math.max(dt, 0.001);
  prevSpeed = state.speed;
  state.pitch += (clamp(-accelNow * 0.004, -0.06, 0.06) - state.pitch) * Math.min(1, dt * 5);
  const hAhead = groundHeightAt(car.position.x + Math.sin(state.heading) * 1.4, car.position.z + Math.cos(state.heading) * 1.4);
  const hBehind = groundHeightAt(car.position.x - Math.sin(state.heading) * 1.4, car.position.z - Math.cos(state.heading) * 1.4);
  const targetSlope = state.airborne
    ? clamp(-state.vy * 0.045, -0.3, 0.3)
    : -Math.atan2(hAhead - hBehind, 2.8);
  state.slope += (targetSlope - state.slope) * Math.min(1, dt * 9);
  bodyPitch(state.pitch + state.slope, dt);
  carBody.rotation.z = -state.steer * 0.07;

  /* --- LOOPING: passeio paramétrico ---
     Chegou na boca (dirigindo para norte, dentro do plano da boca) com
     velocidade suficiente? Gruda no trilho circular: o angulo avanca pela
     FORCA REAL do motor (w = v/R) e a orientacao acompanha a tangente (o carro
     fica de cabeca pra baixo no topo).
     O passeio comeca e termina NA BOCA (a = -asin(5.5/R) -> 2pi + asin(5.5/R)),
     com a posicao entrando/saindo continua: nada de teleporte de ~6u.
     Completou a volta: solta na rampa de saida, +800. A velocidade critica
     fisica (v^2 < g*R no topo) e respeitada: sem ela o passeio nem comeca. */
  if (loopGround) {
    /* --- gatilho do passeio: deteccao de cruzamento da boca pelo MOVIMENTO
       (posicao previa -> atual). Exige chegada pelo deck, de frente para o
       tubo e com velocidade minima; os boost pads antes da boca cobrem o gap. --- */
    if (!state.looping && !state.airborne
      && Math.abs(car.position.x - LOOP.x) <= LOOP.W / 2
      && preZ <= LOOP.z - LOOP_MOUTH && car.position.z > LOOP.z - LOOP_MOUTH) {
      // TANK: o pad o deixa a ~10% do minimo e o peso cobra o resto — um turbo
      // extra so dele (stats.max 29 -> ~36 no deck) fecha a conta sem catapultar
      // os outros carros (o teto do pad continua LOOP_NEED_V * 1.15 pra todos).
      // NOTA: crossV precisa refletir o turbo (era lido antes e o TANK rebatia
      // na boca mesmo com velocidade suficiente no mesmo quadro).
      if (mundo.selectedCar === 2) state.speed = Math.min(state.speed + 8 * dt, LOOP_NEED_V * 1.1);
      const crossV = Math.abs(state.speed);
      if (crossV >= LOOP_NEED_V && Math.cos(state.heading) > 0.5 && state.y < deckH(-LOOP_MOUTH) + 1.2) {
        state.looping = true;
        // angulo inicial da posicao ANTES do passo (preZ): o passeio avanca um
        // passo angular A PARTIR dali — continuo com a trajetoria. (Usar a
        // posicao pos-integracao duplicava o passo no quadro do gatilho.)
        state.loopA = Math.asin(clamp((preZ - LOOP.z) / LOOP.R, -1, 1));
        state.loopX = car.position.x; // mantem o deslocamento lateral de entrada
        state.loopPitchFrom = carBody.rotation.x; // suaviza a quina deck -> tubo
        state.loopPitchBlend = 1;
        mundo.loopLaps = 0;
        mundo.loopLapStart = 0; // sentinela: a volta passa a ser cronometrada em loopTSim
        mundo.loopTSim = 0;
        state.moveH = 0;
        /* #5 volta encadeada: re-entrou <45s depois da saida -> o boost do
           pad e concedido na mao (e a corrente soma pontos la na saida) */
        if (mundo.loopLastExitT > 0 && performance.now() - mundo.loopLastExitT < 45000) {
          state.padBoost = Math.max(state.padBoost, 1.2);
          state.speed = Math.max(state.speed, LOOP_NEED_V * 1.1);
          if (mundo.loopStreak >= 1) toast('CORRENTE x' + (mundo.loopStreak + 1) + ' — BOOST MANTIDO!', '#7ef0ff');
        }
        /* #4 comeca a gravar esta volta (amostras pro ghost da melhor) */
        mundo.loopGhostRec = [];
        mundo.loopGhostIdx = 0;
        if (loopGhostMesh) loopGhostMesh.visible = false;
      } else if (crossV < LOOP_NEED_V) {
        // chegou devagar demais: bate na subida interna e escorrega de volta
        car.position.z = LOOP.z - LOOP_MOUTH - 0.3;
        state.speed *= -0.25;
        mundo.shake = Math.min(1, mundo.shake + 0.3);
        if (mundo.loopHintCd <= 0) {
          toast('MUITO LENTO — O LACO PEDE ' + Math.round(LOOP_NEED_V * 4) + ' KM/H (USE OS PADS OU O NITRO)', '#ff5470');
          mundo.loopHintCd = 5;
        }
        onCrash();
      }
    }
    // pads de boost do deck: passou por cima -> turbine + brilho no pad
    for (const pad of loopBoostPads) {
      pad.used = Math.max(0, pad.used - dt);
      if (state.looping) break;
      const near = Math.abs(car.position.x - LOOP.x) < (LOOP.W - 1) / 2
        && Math.abs(car.position.z - (LOOP.z + pad.dz)) < 1.9
        && state.y > deckH(pad.dz) - 0.5 && state.y < deckH(pad.dz) + 2.2;
      if (near && pad.used <= 0) {
        // teto no boost: garante o laco sem transformar o pad em catapulta.
        // state.padBoost levanta o teto de velocidade por ~1,2s: sem isso o
        // clamp do frame seguinte devolvia o carro ao max dele (TANK ficava
        // preso abaixo do minimo do laco pra sempre). O TANK ainda sai do pad
        // ~10% abaixo do minimo — o turbo extra dele fecha a conta (abaixo).
        state.speed = Math.min(state.speed + 26, LOOP_NEED_V * 1.15);
        state.padBoost = 1.2;
        pad.used = 0.7;
        pad.mesh.material.color.setHex(0xffffff);
        tone(880, 0.09, { gain: 0.05 });
      }
    }
    if (state.looping) {
      mundo.loopTSim += dt; // relogio da volta: tempo de SIMULACAO, nao de parede
      const w = Math.abs(state.speed) / LOOP.R; // velocidade angular real do motor
      state.loopA += w * dt;
      // o passeio nao teleporta o carro pro eixo: converge suave pro centro
      state.loopX += (LOOP.x - state.loopX) * Math.min(1, dt * 2.5);
      // orbes do laco: coleta por proximidade angular (mesma referencia do passeio)
      for (const c of loopCoins) {
        if (c.taken) continue;
        if (Math.abs(state.loopA - c.a) < 0.5 || Math.abs(state.loopA - c.a) > Math.PI * 2 - 0.5) {
          c.taken = true;
          c.respawn = 40; // renascem como os coletaveis de N2O
          c.mesh.visible = false;
          scoreState.total += 200;
          // #6 a fase LACO INFINITO conta cada orbe como 1 de progresso
          if (phaseState.active && phaseState.def.type === 'loop') phaseState.progress += 1;
          pickupBlip();
          toast('ORBE DO LACO  +200', '#ffd54f');
        }
      }
      if (state.loopA >= LOOP_A_EXIT) {
        // fim da volta na BOCA NORTE: a posicao continua na rampa de saida.
        // cronometro em TEMPO DE SIMULACAO (loopTSim): medir com
        // performance.now gravaria um recorde falso quando N passos rodam
        // num so evaluate do harness (parede << simulacao).
        if (mundo.loopLapStart >= 0) {
          const lapT = mundo.loopTSim;
          mundo.loopLapT = lapT;
          const best = Number(localStorage.getItem(LOOP_BEST_KEY) || 0);
          if (!best || lapT < best) {
            try { localStorage.setItem(LOOP_BEST_KEY, String(lapT)); } catch (e) { /* sem storage */ }
            mundo.loopBestFlash = 1.2;
            mundo.loopBestTime = lapT;
            updateLoopBestHud(); // HUD na hora (o toast do recorde pisca depois, no update)
          }
          // #4 ghost: guarda a gravacao se for a melhor da SESSAO (o tempo
          // recorde continua no localStorage, o caminho vai junto — quantizado)
          if (mundo.loopGhostRec && mundo.loopGhostRec.length > 8 && (!mundo.loopGhostBest || lapT < mundo.loopGhostBest.t)) {
            mundo.loopGhostBest = { t: lapT, s: mundo.loopGhostRec };
            ensureLoopGhost(); // o fantasma passa a existir na primeira volta gravada
            saveLoopGhost(); // persiste o caminho do recorde (volta apos reload)
          }
          mundo.loopGhostRec = null;
          mundo.loopLapStart = -1;
        }
        mundo.loopLaps++;
        mundo.loopLapsTotal++;
        if (loopLapsEl) loopLapsEl.textContent = String(mundo.loopLapsTotal);
        if (loopGhostMesh) loopGhostMesh.visible = false;
        /* #5 corrente de voltas: saida <45s da anterior encadeia e vale
           pontos extras (800 + 300 por volta na corrente, ate +1200) */
        const nowLap = performance.now();
        mundo.loopStreak = (mundo.loopLastExitT > 0 && nowLap - mundo.loopLastExitT < 45000) ? mundo.loopStreak + 1 : 1;
        mundo.loopLastExitT = nowLap;
        const lapScore = 800 + Math.min(4, mundo.loopStreak - 1) * 300;
        scoreState.total += lapScore;
        toast('LOOPING!  +' + lapScore + (mundo.loopLapT > 0 ? ' · volta em ' + mundo.loopLapT.toFixed(2) + 's' : '')
          + (mundo.loopStreak > 1 ? ' · CORRENTE x' + mundo.loopStreak : ''), '#ffb300');
        tone(520, 0.1, { gain: 0.06 });
        tone(660, 0.12, { gain: 0.06, delay: 0.09 });
        tone(880, 0.16, { gain: 0.06, delay: 0.2 });
        state.loopPitchFrom = wrapPi(-LOOP_A_EXIT); // suaviza a quina tubo -> rampa
        state.loopPitchBlend = 1;
        state.looping = false;
        state.loopA = 0;
        state.airborne = false;
        state.vy = 0;
        state.moveH = 0;
        state.heading = 0;
        state.slope = 0;
        // solta JA NA RAMPA DE SAIDA: o carro sai pela boca norte, na altura do
        // deck — sem o antigo "pulo" de 6u pra fora do tubo
        car.position.x = state.loopX;
        car.position.z = LOOP.z + LOOP_MOUTH;
        state.y = deckH(-LOOP_MOUTH);
        car.position.y = state.y;
      } else {
        const ca = Math.cos(state.loopA), sa = Math.sin(state.loopA);
        /* #2 ENERGIA REAL: a gravidade freia na subida e acelera na descida
           (dv = -g·sen(a)·da, com da = v/R·dt — a forma de energia, que cai a
           zero na volta completa). O teto de g efetivo (20) mantem a fisica
           plausivel E fecha a volta com a velocidade de boca; o piso de
           seguranca do brinquedo so entra se faltar — e quem freia de verdade
           ainda despenca (checagem abaixo). */
        state.speed -= 20 * sa * (state.speed / LOOP.R) * dt;
        if (Math.abs(state.speed) < Math.sqrt(26 * LOOP.R) * 0.92) {
          state.speed += 30 * dt;
        }
        car.position.x = state.loopX;
        car.position.z = LOOP.z + sa * LOOP.R;
        state.y = LOOP.R - ca * LOOP.R;
        car.rotation.y = 0;
        // olha a tangente normalizada (cabeca pra baixo no topo), com o blend
        // da entrada pra nao "cotovelar" o chassi no primeiro frame
        bodyPitch(wrapPi(-state.loopA), dt);
        carBody.rotation.z = 0;
        /* #4 ghost: grava esta volta e, se ja existe uma melhor, refez ela
           em paralelo (playback indexado pelo tempo real da volta) */
        if (mundo.loopGhostRec && mundo.loopLapStart >= 0) {
          mundo.loopGhostRec.push([mundo.loopTSim, car.position.x, state.y, car.position.z, carBody.rotation.x]);
        }
        if (mundo.loopGhostBest && mundo.loopGhostRec && loopGhostMesh && mundo.loopLapStart >= 0) {
          const gt = mundo.loopTSim;
          const smp = mundo.loopGhostBest.s;
          while (mundo.loopGhostIdx + 1 < smp.length && smp[mundo.loopGhostIdx + 1][0] <= gt) mundo.loopGhostIdx++;
          if (gt <= smp[smp.length - 1][0]) {
            const s = smp[mundo.loopGhostIdx];
            loopGhostMesh.visible = true;
            loopGhostMesh.position.set(s[1], s[2], s[3]);
            loopGhostMesh.rotation.set(s[4], 0, 0);
          } else {
            loopGhostMesh.visible = false; // ghost ja cruzou a linha
          }
        }
        if (Math.abs(state.speed) < Math.sqrt(26 * LOOP.R) * 0.82) {
          // perdeu a forca centripeta antes de fechar: despenca
          state.loopPitchFrom = wrapPi(-state.loopA);
          state.loopPitchBlend = 1;
          state.looping = false;
          state.loopA = 0;
          state.airborne = true;
          state.vy = 0;
          if (loopGhostMesh) loopGhostMesh.visible = false;
          onCrash();
          toast('VELOCIDADE BAIXA — CAIU!', '#ff5470');
        }
      }
      car.position.y = state.y;
      return; // o passeio manda no carro neste frame
    }
  }
  const gh = groundHeightAt(car.position.x, car.position.z);
  const rc = rampAt(car.position.x, car.position.z);
  const rise = gh - state.y; // quanto o chao esta acima do carro
  // direcao de subida da rampa no mundo: local +x -> (cos rotY, -sin rotY);
  // usa a direcao do MOVIMENTO (marcha a re tambem conta) e nao so o heading
  let approach = 0;
  if (rc) {
    const sgn = state.speed >= 0 ? 1 : -1;
    const mx = Math.sin(state.heading) * sgn, mz = Math.cos(state.heading) * sgn;
    approach = mx * Math.cos(rc.rotY) - mz * Math.sin(rc.rotY);
  }
  // folga do passo: o que o carro sobe de fato andando na inclinacao, + a queda de um frame no ar
  const slack = 0.35 + (state.airborne ? Math.abs(state.vy) * dt : 0);
  const legalRise = rc ? (rc.H / rc.L) * spd * dt + slack : slack;
  // PAREDE LATERAL DO TUBO DO LOOPING: cruzar a lateral do tubo (eixo X) onde a
  // casca passa de ~25cm e parede, nao degrau. Sem isso o carro "subia" de lado
  // na tigela (Δy de 1,2 em um frame) e atravessava a estrutura. O vao central
  // (|dz| pequeno, onde o tubo encosta no chao) continua passavel.
  const loopWall = !!loopGround && !state.airborne && !state.looping
    && (Math.abs(preX - LOOP.x) > LOOP.W / 2) !== (Math.abs(car.position.x - LOOP.x) > LOOP.W / 2)
    && Math.abs(car.position.z - LOOP.z) <= LOOP_MOUTH + 0.5
    && Math.max(gh, state.y) > 0.25;
  // so entra pela face de subida. Vale tambem NO AR: sem isso o carro pulava por dentro
  // do paredao e o pouso teleportava ele pra cima da rampa.
  const blocked = loopWall || (!!rc && rise > slack && !(approach > 0.25 && rise <= legalRise));
  if (blocked) {
    if (loopWall) {
      // bateu na casca de lado: volta pro lugar, faisca e perde velocidade
      car.position.x = preX;
      state.vy = 0;
      state.speed *= 0.6;
      mundo.shake = Math.min(1, mundo.shake + 0.3);
      spawnSparks(car.position.x + (Math.abs(preX - LOOP.x) > LOOP.W / 2 ? 1.4 : -1.4) * Math.sign(LOOP.x - car.position.x || 1), car.position.z, 5);
      onCrash();
    } else {
    const prevRc = rampAt(preX, preZ);
    const prevGh = groundHeightAt(preX, preZ);
    if (prevRc && prevGh - state.y > slack + 0.05) {
      // ja estava dentro do solido (empurrado por transito/rival): sai pelo caminho mais curto
      const [sx, sz] = unstickRamp(prevRc, preX, preZ);
      car.position.x = sx;
      car.position.z = sz;
      state.y = Math.min(state.y, groundHeightAt(sx, sz));
    } else {
      car.position.x = preX;
      car.position.z = preZ;
    }
    if (rise > 1.2) {
      state.speed *= 0.2; // bateu no paredao: para, nao sobe
      onCrash();
    } else {
      state.speed *= 0.5; // raspou a lateral: segura sem lancar
      mundo.shake = Math.min(1, mundo.shake + 0.2);
    }
    state.vy = 0;
    if (state.airborne) {
      // bateu na face no ar: perde a subida e cai colado na parede
      state.airborne = false;
      state.y = groundHeightAt(car.position.x, car.position.z);
      mundo.shake = Math.min(1, mundo.shake + 0.35);
    }
    }
  } else if (!state.airborne) {
    if (gh > state.y - 0.02) {
      let v = (gh - state.y) / Math.max(dt, 0.001);
      if (rc) {
        if (approach <= 0.25) v = Math.min(v, 0); // degrau baixo: acompanha o chao, sem lancar
        else v *= approach;
      }
      state.vy = clamp(v, -30, 10);
      state.y = gh;
    } else if (state.y - gh <= Math.max(0.05, spd * dt * 1.15)) {
      // #1 descida continua (ex.: transicao tangente do deck rumo a boca):
      // cola no chao em vez de decolar. O limite cresce com a velocidade
      // (cobre o passo da descida); cair de uma borda de verdade, com queda
      // maior que o passo, continua virando voo no ramo abaixo.
      state.vy = 0;
      state.y = gh;
    } else if (state.y > gh + 0.05) {
      state.airborne = true;
    }
  }
  if (state.airborne && !blocked) {
    state.vy -= 26 * dt;
    if (state.vy > 12) state.vy = 12; // rede de seguranca: nenhum salto legitimo passa de 10
    state.y += state.vy * dt;
    if (state.y <= gh) {
      state.y = gh;
      state.vy = 0;
      state.airborne = false;
      mundo.shake = Math.min(1, mundo.shake + 0.5);
      for (let i = 0; i < 6; i++) spawnSmoke(car.position.x + (rand() - 0.5) * 2.4, car.position.z + (rand() - 0.5) * 2.4);
    }
  }
  car.position.y = state.y;

  if (Math.abs(car.position.x) > WORLD_BOUND) { car.position.x = Math.sign(car.position.x) * WORLD_BOUND; state.speed *= 0.3; onCrash(); }
  if (Math.abs(car.position.z) > WORLD_BOUND) { car.position.z = Math.sign(car.position.z) * WORLD_BOUND; state.speed *= 0.3; onCrash(); }

  if (state.y < 30) {
    for (const b of buildings) {
      if (state.y > b.h) continue;
      const dx = car.position.x - b.x, dz = car.position.z - b.z;
      const px = (b.w / 2 + 1.4) - Math.abs(dx);
      const pz = (b.d / 2 + 1.4) - Math.abs(dz);
      if (px > 0 && pz > 0) {
        if (px < pz) car.position.x = b.x + Math.sign(dx || 1) * (b.w / 2 + 1.4);
        else car.position.z = b.z + Math.sign(dz || 1) * (b.d / 2 + 1.4);
        state.speed *= 0.3;
        mundo.shake = Math.min(1, mundo.shake + 0.25);
        onCrash();
      }
    }
  }

  for (const t of traffic) {
    /* E4: freio de verdade — jogador na frente aliado na rua, o carro reduz e
       a lanterna (material próprio) acende forte */
    const pdx = car.position.x - t.mesh.position.x, pdz = car.position.z - t.mesh.position.z;
    const ahead = (t.vertical ? pdz : pdx) * t.dir;
    const lat = t.vertical ? Math.abs(pdx) : Math.abs(pdz);
    const braked = state.y < 2.2 && ahead > 0 && ahead < 11 && lat < 2.6;
    const wantT = braked ? 4.5 : t.base;
    t.speed += clamp(wantT - t.speed, -24 * dt, 12 * dt);
    if (t.tail) t.tail.emissiveIntensity = braked ? 6 : 2.2;
    if (t.vertical) t.mesh.position.z += t.dir * t.speed * dt;
    else t.mesh.position.x += t.dir * t.speed * dt;
    if (t.mesh.position.z > 230) t.mesh.position.z = -230;
    if (t.mesh.position.z < -230) t.mesh.position.z = 230;
    if (t.mesh.position.x > 230) t.mesh.position.x = -230;
    if (t.mesh.position.x < -230) t.mesh.position.x = 230;
    // transito rola no chao: rampa nao levanta nem teleporta os carros de rua
    const tgh = groundHeightAt(t.mesh.position.x, t.mesh.position.z, true);
    t.mesh.position.y += (tgh - t.mesh.position.y) * Math.min(1, dt * 8);
    if (state.y < 2.2) {
      const dx = car.position.x - t.mesh.position.x;
      const dz = car.position.z - t.mesh.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 2.6) {
        const nx = dx / (d || 1), nz = dz / (d || 1);
        car.position.x += nx * (2.6 - d);
        car.position.z += nz * (2.6 - d);
        state.speed *= 0.45;
        mundo.shake = Math.min(1, mundo.shake + 0.35);
        onCrash();
      }
    }
  }

  for (const w of wheels) {
    w.hub.rotation.x += state.speed * dt * 2.6;
    if (w.front) w.pivot.rotation.y = state.steer * 0.5;
  }

  const drifting = (Math.abs(state.steer) > 0.45 && Math.abs(state.speed) > 14) ||
    (hbNow && Math.abs(state.steer) > 0.15 && Math.abs(state.speed) > 7) ||
    (looseGround && Math.abs(state.steer) > 0.12 && Math.abs(state.speed) > 8) ||
    (Math.abs(state.slip) > 0.45 && Math.abs(state.speed) > 8);
  if (active) {
    if (drifting && !state.airborne && state.y < 0.2) {
      const prevCombo = scoreState.combo;
      scoreState.chainTime += dt;
      scoreState.grace = 1.4;
      scoreState.combo = Math.min(8, 1 + Math.floor(scoreState.chainTime / 2));
      const gained = Math.abs(state.speed) * dt * 1.4 * scoreState.combo;
      scoreState.chain += gained;
      if (phaseState.active && (phaseState.def.type === 'drift' || (phaseState.def.type === 'ring' && phaseState.inside))) phaseState.progress += gained;
      if (scoreState.combo > prevCombo) comboBlip(scoreState.combo);
    } else if (scoreState.chain > 0) {
      scoreState.grace -= dt;
      if (scoreState.grace <= 0) bankScore();
    }
  }
  mundo.smokeTimer -= dt;
  mundo.skidTimer -= dt;
  /* --- DRIFT BOOSTING (estilo kart): derrapar carrega um turbo gratis ---
     Faixa 1 (amarela, 0.9s de cantada): +22 de impulso. Faixa 2 (laranja,
     1.8s): +38. Solta o freio de mao e o boost dispara sozinho. */
  if (drifting && state.y < 0.2 && !state.looping) {
    state.driftCharge = Math.min(3.2, state.driftCharge + dt);
  } else if (!state.looping) {
    if (state.driftCharge >= 0.9 && state.driftCharge < 1.8) {
      state.driftBoost = Math.max(state.driftBoost, 1);
      tone(760, 0.14, { gain: 0.06 });
      tone(980, 0.16, { gain: 0.06, delay: 0.08 });
      toast('TURBO DE DRIFT!', '#ffd54f');
    } else if (state.driftCharge >= 1.8) {
      state.driftBoost = Math.max(state.driftBoost, 2);
      tone(760, 0.14, { gain: 0.07 });
      tone(980, 0.14, { gain: 0.07, delay: 0.08 });
      tone(1240, 0.2, { gain: 0.07, delay: 0.16 });
      toast('SUPER TURBO!', '#ff8c42');
    }
    state.driftCharge = 0;
  }
  if (state.driftBoost > 0 && Math.abs(state.speed) > 4) {
    state.speed += (state.driftBoost === 2 ? 38 : 22) * dt * Math.sign(state.speed || 1);
    state.driftBoost = Math.max(0, state.driftBoost - dt * 0.9);
    state.boosting = true; // acende a chama do escape
  }
  if (drifting && state.y < 0.2) {
    if (mundo.smokeTimer <= 0) {
      mundo.smokeTimer = 0.045;
      spawnSmoke(car.position.x - Math.sin(state.heading) * 1.5 + (rand() - 0.5) * 1.8, car.position.z - Math.cos(state.heading) * 1.5 + (rand() - 0.5) * 1.8);
    }
    if (mundo.skidTimer <= 0) {
      mundo.skidTimer = 0.03;
      const rx = Math.cos(state.heading), rz = -Math.sin(state.heading);
      addSkid(car.position.x - Math.sin(state.heading) * 1.25 + rx * 1.0, car.position.z - Math.cos(state.heading) * 1.25 + rz * 1.0, state.heading);
      addSkid(car.position.x - Math.sin(state.heading) * 1.25 - rx * 1.0, car.position.z - Math.cos(state.heading) * 1.25 - rz * 1.0, state.heading);
    }
  }
  for (const s of smokes) {
    if (s.life > 0) {
      s.life -= dt * 1.1;
      s.sprite.material.opacity = Math.max(0, s.life) * 0.5;      s.sprite.scale.multiplyScalar(1 + dt * 1.6);
      s.sprite.position.y += dt * 0.7;
      if (s.life <= 0) s.sprite.visible = false;
    }
  }
  updateSparks(dt);
  updateWindowBlink(dt);
  // antenas piscam em modo alarme (on/off longo, custo zero: visibility)
  const beaconOn = Math.sin(performance.now() * 0.0016) > -0.2;
  for (const tip of antennaTips) tip.visible = beaconOn;
  if (mundo.loopBestFlash > 0) {
    mundo.loopBestFlash -= dt;
    if (mundo.loopBestShown === false) {
      mundo.loopBestShown = true;
      toast('NOVO RECORDE DE VOLTA!' + (mundo.loopBestTime > 0 ? ' ' + mundo.loopBestTime.toFixed(2) + 's' : ''), '#39ff88');
      tone(880, 0.16, { gain: 0.07 });
      tone(1174, 0.2, { gain: 0.07, delay: 0.1 });
    }
    if (mundo.loopBestFlash <= 0) mundo.loopBestShown = false;
  }
  // orbes do laco renascem 40 s depois de coletados (igual ao N2O)
  for (const c of loopCoins) {
    if (!c.taken) continue;
    c.respawn -= dt;
    if (c.respawn <= 0) { c.taken = false; c.mesh.visible = true; }
  }
  // piscada das setas do transito (material compartilhado: 1 conta so)
  const blinkOn = Math.sin(performance.now() * 0.0055) > 0.3;
  blinkerMat.color.setRGB(
    0.08 + (blinkOn ? 0.92 : 0.06),
    0.06 + (blinkOn ? 0.62 : 0.04),
    0.02 + (blinkOn ? 0.1 : 0.02)
  );

  for (const s of skids) {
    if (s.life > 0) {
      s.life -= dt * 0.16;
      s.mesh.material.opacity = Math.max(0, s.life) * 0.5;
      if (s.life <= 0) s.mesh.visible = false;
    }
  }

  for (const f of flames) {
    f.material.opacity = state.boosting ? 0.7 + Math.random() * 0.3 : 0;
    f.scale.set(0.7 + Math.random() * 0.5, 0.7 + Math.random() * 0.5, 1);
  }
  for (const pk of pickups) {
    if (!pk.active) {
      pk.respawn -= dt;
      if (pk.respawn <= 0) { pk.active = true; pk.mesh.visible = true; }
      continue;
    }
    pk.mesh.rotation.y += dt * 2.4;
    pk.mesh.position.y = 1.5 + Math.sin(performance.now() * 0.003 + pk.i) * 0.28;
    if (!active || state.y > 2.5) continue;
    if (Math.hypot(car.position.x - pk.x, car.position.z - pk.z) < 2.4) {
      pk.active = false;
      pk.mesh.visible = false;
      pk.respawn = 40;
      state.nitro = 1;
      scoreState.total += 400;
      pickupBlip();
      toast('N2O RECUPERADO  +400');
    }
  }
  glow.intensity = state.boosting ? 6 : 3;
  headlight.intensity = 70 + Math.abs(state.speed);
  if (nitroLight) nitroLight.intensity = state.boosting ? 14 : 0;
  if (headlightCone) {
    headlightCone.material.opacity = 0.012 + Math.min(0.012, Math.abs(state.speed) * 0.0003);
  }

  let nearest = null, nearestDist = PAD_RADIUS + 0.4;
  for (const p of pads) {
    const d = Math.hypot(car.position.x - p.x, car.position.z - p.z);
    p.ring.scale.setScalar(1 + Math.sin(performance.now() * 0.003 + p.i) * 0.03);
    const target = (p === mundo.activePad ? 1.14 : 1.0);
    p.bannerScale += (target - p.bannerScale) * Math.min(1, dt * 6);
    p.banner.scale.set(14 * p.bannerScale, 5.25 * p.bannerScale, 1);
    p.banner.material.opacity = p === mundo.activePad ? 1 : 0.82;
    if (d < nearestDist) { nearest = p; nearestDist = d; }
  }
  let nt = null, nd = Infinity;
  for (const p of pads) {
    if (p.visited) continue;
    const pd = Math.hypot(car.position.x - p.x, car.position.z - p.z);
    if (pd < nd) { nd = pd; nt = p; }
  }
  mundo.wayTarget = nt;
  if (phaseState.active && phaseState.def.type === 'chase' && enemies.length) {
    let bestE = null, bestEd = Infinity;
    for (const e of enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - car.position.x, e.z - car.position.z);
      if (d < bestEd) { bestEd = d; bestE = e; }
    }
    if (bestE) {
      mundo.wayTarget = { x: bestE.x, z: bestE.z };
      wayLabel.textContent = 'RIVAL';
      wayName.textContent = bestE.mode === 'recover' ? 'vulneravel — bata nele!' : 'rivais na sua cola';
    }
  } else if (phaseState.active && phaseState.def.type === 'gates') {
    const g = phaseState.def.gates[phaseState.gate];
    if (g) {
      mundo.wayTarget = { x: g[0], z: g[1] };
      wayLabel.textContent = 'PORTAL ' + (phaseState.gate + 1) + '/' + phaseState.def.gates.length;
      wayName.textContent = 'siga o portal iluminado';
    }
  } else if (state.bossActive && mundo.boss && mundo.boss.alive) {
    mundo.wayTarget = { x: mundo.boss.x, z: mundo.boss.z };
    wayLabel.textContent = 'CHEFÃO';
    wayName.textContent = 'SEGV, o caçador';
  } else if (nt) {
    wayLabel.textContent = 'PROXIMO';
    wayName.textContent = nt.repo.name;
  }
  wayEl.classList.toggle('show', !!mundo.wayTarget);
  if (nearest !== mundo.activePad) {
    mundo.activePad = nearest;
    if (mundo.activePad) {
      padName.textContent = mundo.activePad.repo.name;
      padDesc.textContent = mundo.activePad.repo.desc;
      padPanel.classList.add('show');
      if (!mundo.activePad.visited) {
        mundo.activePad.visited = true;
        mundo.visitedCount++;
        visitedEl.textContent = String(mundo.visitedCount);
        mundo.activePad.ring.material.color.set(0x39ff88);
        mundo.activePad.ring.material.emissive.set(0x39ff88);
        scoreState.total += 250;
        visitChime();
        toast('REPOSITORIO VISITADO  +250');
        if (mundo.visitedCount === REPOS.length && !state.bossActive && !phaseState.active) finishMission();
      }
    } else {
      padPanel.classList.remove('show');
    }
  }

  contactBlob.position.set(car.position.x, gh + 0.03, car.position.z);
  contactBlob.rotation.y = state.heading;
  contactBlob.material.opacity = clamp(0.6 - state.y * 0.12, 0.15, 0.6);

  sun.position.set(car.position.x + 80, 120, car.position.z + 60);
  sun.target.position.set(car.position.x, 0, car.position.z);
  sun.target.updateMatrixWorld();

  updatePhases(dt);
  updateAudio(mundo.FIXED_DT, drifting);
}
