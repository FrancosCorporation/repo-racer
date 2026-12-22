/* Camera, HUD e animacoes a cada quadro. */
import { state, pad } from './estado.js';
import { mundo } from './mundo.js';
import { REDUCED_MOTION, camera, clamp, shotMode } from './nucleo.js';
import { LOOP, LOOP_MOUTH, LOOP_NEED_V, loopGateMat, loopLight } from './looping.js';
import { DIFFS, phaseState } from './fases-mapa.js';
import { enemies } from './rivais.js';
import { chBarEl, chGoalEl, chLivesEl, chNameEl, chProgEl, chTimeEl } from './fases.js';
import { car } from './carro.js';
import { BOSS_CFG } from './chefao-corpo.js';
import { pollGamepad } from './controles.js';
import { bossHeartsEl, bossHpEl, bossHpTxtEl, bossTimeEl, comboEl, drawMinimap, nitroEl, scoreEl, scoreState, speedEl, timerEl, wayArrowMesh, wayDist } from './hud.js';
import { UP_AXIS, camOffset, tmpVec, tmpVec2 } from './fisica.js';

export function present(dt) {
  pollGamepad();
  /* #3 CAMERA DO LACO: dentro do tubo o "cima" da camera acompanha a tangente
     (roll = up do carro, (0, cos a, -sin a)) — a inversao de cabeca pra baixo
     aparece na tela, nao so no chassi. O alvo e eased em y/z (sem estalo na
     entrada/saida) e o FOV ganha +10 de velocidade durante o passeio. */
  const tUpY = (state.looping && !REDUCED_MOTION) ? Math.cos(state.loopA) : 1;
  const tUpZ = (state.looping && !REDUCED_MOTION) ? -Math.sin(state.loopA) : 0;
  const kUp = Math.min(1, dt * 5);
  mundo.camUpY += (tUpY - mundo.camUpY) * kUp;
  mundo.camUpZ += (tUpZ - mundo.camUpZ) * kUp;
  const upL = Math.hypot(mundo.camUpY, mundo.camUpZ) || 1;
  camera.up.set(0, mundo.camUpY / upL, mundo.camUpZ / upL);
  const targetFov = 62 + clamp(Math.abs(state.speed) * 0.4, 0, state.boosting ? 20 : 14) + ((state.looping && !REDUCED_MOTION) ? 10 : 0);
  camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 3);
  camera.updateProjectionMatrix();

  if (!shotMode) {
    tmpVec.copy(camOffset).applyAxisAngle(UP_AXIS, state.heading).add(car.position);
    camera.position.lerp(tmpVec, 1 - Math.pow(0.0015, dt));
    tmpVec2.set(
      car.position.x + Math.sin(state.heading) * 7,
      1.6 + state.y * 0.8,
      car.position.z + Math.cos(state.heading) * 7
    );
    camera.lookAt(tmpVec2);
    mundo.shake = Math.max(0, mundo.shake - dt * 1.6);
    const sp = Math.abs(state.speed);
    // movimento reduzido: camera firme (sem tremor de batida/velocidade)
    const shakeAmp = REDUCED_MOTION ? 0 : mundo.shake * 0.5 + Math.min(0.16, sp * 0.004);
    if (shakeAmp > 0.01) {
      camera.position.x += (Math.random() - 0.5) * shakeAmp;
      camera.position.y += (Math.random() - 0.5) * shakeAmp;
    }
  }

  speedEl.textContent = String(Math.round(Math.abs(state.speed) * 3.6));
  nitroEl.style.width = Math.round(state.nitro * 100) + '%';
  scoreEl.textContent = String(Math.round(scoreState.total + scoreState.chain));
  comboEl.textContent = scoreState.combo > 1 ? 'x' + scoreState.combo : '';
  comboEl.classList.toggle('hot', scoreState.combo >= 4);
  if (mundo.wayTarget) {
    const wdx = mundo.wayTarget.x - car.position.x, wdz = mundo.wayTarget.z - car.position.z;
    let rel = Math.atan2(wdx, wdz) - state.heading;
    rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    wayDist.textContent = Math.round(Math.hypot(wdx, wdz)) + ' m';
    // holograma 3D: flutua ~7m a frente do carro, aponta o destino e respira
    mundo.wayArrowBob += dt;
    const bob = REDUCED_MOTION ? 0 : Math.sin(mundo.wayArrowBob * 3.2) * 0.16;
    wayArrowMesh.position.set(
      car.position.x + Math.sin(state.heading) * 7,
      state.y + 2.45 + bob,
      car.position.z + Math.cos(state.heading) * 7
    );
    wayArrowMesh.rotation.y = state.heading + rel;
    wayArrowMesh.rotation.x = -state.slope * 0.5;
    wayArrowMesh.scale.setScalar(REDUCED_MOTION ? 0.62 : 0.6 + Math.sin(mundo.wayArrowBob * 5.1) * 0.06);
    wayArrowMesh.visible = true;
  } else if (wayArrowMesh.visible) {
    wayArrowMesh.visible = false;
  }
  if (loopLight) {
    // cenario vivo: luz respirando, halo orbitando, pads pulsando
    // (movimento reduzido: nivel fixo medio, halo parado)
    const lt = REDUCED_MOTION ? 0.9 : performance.now() / 1000;
    loopLight.intensity = REDUCED_MOTION ? 90 : 90 + Math.sin(lt * 2.2) * 22;
    const halo = loopLight.userData.halo;
    if (halo) halo.position.set(LOOP.x + Math.cos(lt * 0.9) * 15, LOOP.R + 5 + Math.sin(lt * 1.3) * 4, LOOP.z + Math.sin(lt * 0.9) * 15);
    for (const pad of loopLight.userData.pulse) {
      pad.mesh.material.opacity = pad.used > 0 ? 0.95 : (REDUCED_MOTION ? 0.4 : 0.4 + Math.sin(lt * 5 + pad.dz) * 0.16);
    }
  }
  // semaforo do laco: o portal sul fica verde quando a velocidade ja da pra
  // completar a volta e vermelho quando falta (feedback pro jogador)
  if (loopGateMat) {
    const dzGate = car.position.z - LOOP.z;
    const approaching = dzGate < -LOOP_MOUTH && dzGate > -38 && Math.abs(car.position.x - LOOP.x) < 12;
    let gateCol = 0xff8c1a;
    if (approaching) gateCol = Math.abs(state.speed) >= LOOP_NEED_V ? 0x39ff88 : 0xff2d3f;
    loopGateMat.color.setHex(gateCol);
    loopGateMat.emissive.setHex(gateCol);
    loopGateMat.emissiveIntensity = approaching ? 1.05 : 0.55;
  }
  if (state.started && !state.finished) {
    const elapsed = (performance.now() - state.startTime) / 1000;
    timerEl.textContent = String(Math.floor(elapsed / 60)).padStart(2, '0') + ':' + String(Math.floor(elapsed % 60)).padStart(2, '0');
  }
  if (state.bossActive && mundo.boss) {
    bossHpEl.style.width = Math.round((mundo.boss.hp / (mundo.boss.maxHp || BOSS_CFG.hp)) * 100) + '%';
    bossHpTxtEl.textContent = Math.ceil(mundo.boss.hp) + '/' + (mundo.boss.maxHp || BOSS_CFG.hp);
    const heartsTxt = '♥'.repeat(mundo.playerHp) + '♡'.repeat(Math.max(0, 3 - mundo.playerHp));
    if (bossHeartsEl.textContent !== heartsTxt) bossHeartsEl.textContent = heartsTxt; // B4: DOM so quando muda
    const bt = Math.max(0, Math.ceil(mundo.bossTimer));
    bossTimeEl.textContent = Math.floor(bt / 60) + ':' + String(bt % 60).padStart(2, '0');
  }
  if (phaseState.active && phaseState.def) {
    const def = phaseState.def;
    chNameEl.textContent = def.name;
    const bt = Math.max(0, Math.ceil(phaseState.t));
    chTimeEl.textContent = bt >= 60 ? Math.floor(bt / 60) + ':' + String(bt % 60).padStart(2, '0') : '0:' + String(bt).padStart(2, '0');
    if (def.type === 'drift' || def.type === 'ring') {
      const goalNow = Math.round((def.goal || 0) * (DIFFS[phaseState.diff] || DIFFS[1]).goalMul);
      chGoalEl.textContent = (def.type === 'ring'
        ? (phaseState.inside ? 'Derrape dentro do circulo — o chao solta sozinho' : 'Volte para o circulo!')
        : 'Derrape livre pela cidade: encere e segure o espaco') + ' · ' + DIFFS[phaseState.diff].key;
      chProgEl.textContent = Math.round(phaseState.progress) + ' / ' + goalNow + ' pts';
      chBarEl.style.width = clamp(phaseState.progress / goalNow, 0, 1) * 100 + '%';
      chLivesEl.textContent = 'combo x' + scoreState.combo;
    } else if (def.type === 'gates') {
      chGoalEl.textContent = 'Portal ' + Math.min(phaseState.gate + 1, def.gates.length) + ' de ' + def.gates.length + ' — siga a seta';
      chProgEl.textContent = phaseState.gate + ' / ' + def.gates.length;
      chBarEl.style.width = (phaseState.gate / def.gates.length) * 100 + '%';
      chLivesEl.textContent = 'chegue no anel iluminado';
    } else if (def.type === 'chase') {
      const alive = enemies.filter((e) => e.alive).length;
      chGoalEl.textContent = 'Aguente a caca (' + DIFFS[phaseState.diff].key + ') — rivais vivos: ' + alive;
      chProgEl.textContent = (enemies.length - alive) + ' / ' + enemies.length + ' destruidos';
      chBarEl.style.width = clamp(1 - phaseState.t / (def.time * (DIFFS[phaseState.diff] || DIFFS[1]).timeMul), 0, 1) * 100 + '%';
      chLivesEl.textContent = '♥'.repeat(phaseState.lives) + '♡'.repeat(Math.max(0, 8 - phaseState.lives));
    } else if (def.type === 'loop') {
      const goalNow = Math.round((def.goal || 8) * (DIFFS[phaseState.diff] || DIFFS[1]).goalMul);
      chGoalEl.textContent = 'Entre pela ENTRADA e traga as orbes do laco (' + DIFFS[phaseState.diff].key + ')';
      chProgEl.textContent = phaseState.progress + ' / ' + goalNow + ' orbes';
      chBarEl.style.width = clamp(phaseState.progress / goalNow, 0, 1) * 100 + '%';
      chLivesEl.textContent = state.looping ? 'DENTRO DO LACO!' : 'chegue a ' + Math.round(LOOP_NEED_V * 4) + ' km/h';
    }
  }
  mundo.frameCount++;
  if (mundo.frameCount % 2 === 0) drawMinimap();
}
