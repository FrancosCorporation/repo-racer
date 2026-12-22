/* Luta contra o SEGV: maquina de estados. */
import { WORLD_BOUND } from './config.js';
import { state } from './estado.js';
import { mundo } from './mundo.js';
import { clamp, rand, scene } from './nucleo.js';
import { buildings } from './predios.js';
import { phaseState } from './fases-mapa.js';
import { streetHeading, streetPathTo, wpNext } from './rivais.js';
import { endPhase } from './fases.js';
import { car } from './carro.js';
import { spawnSmoke, spawnSparks } from './transito.js';
import { AILog, BOSS_CFG, bossAvoid, bossStats, circleHitsBuilding, losCar, losClear, makeBossMesh, turnToward } from './chefao-corpo.js';
import { brainTryDecideBoss } from './ia-llm.js';

/* -- brain: parte 4 fim -- */

export function startBoss() {
  if (state.bossActive || mundo.bossResult === 'win') return;
  mundo.cancelLoopRide(); // duelo comecando: carro fora do passeio do laco
  if (!mundo.bossMesh) mundo.bossMesh = makeBossMesh();
  if (mundo.bossMesh.group.parent !== scene) scene.add(mundo.bossMesh.group);
  if (mundo.bossMesh.group.userData.blob) mundo.bossMesh.group.userData.blob.visible = true;
  let sx = 0, sz = 160, far = -1;
  for (const [px, pz] of [[0, 160], [0, -160], [160, 0], [-160, 0]]) {
    const d = Math.hypot(px - car.position.x, pz - car.position.z);
    if (d > far) { far = d; sx = px; sz = pz; }
  }
  const st2 = bossStats();
  mundo.boss = {
    x: sx, z: sz,
    heading: Math.atan2(car.position.x - sx, car.position.z - sz),
    speed: 0, hp: st2.hp, maxHp: st2.hp, mode: 'stalk', modeT: 4,
    flashT: 0, alive: true, lean: 0, moveH: 0, avoidSide: 0, feint: 0, cutT: 0, cutX: 0, cutZ: 0,
    rage: 0, wp: null, wpT: 0, stuckT: 0, trailT: 0, smokeT: 0, thinkT: 0, losStreak: 0
  };
  mundo.boss.moveH = mundo.boss.heading;
  mundo.bossMesh.group.visible = true;
  mundo.bossMesh.group.position.set(sx, 0, sz);
  mundo.bossMesh.group.rotation.set(0, mundo.boss.heading, 0);
  mundo.playerHp = 3;
  mundo.invulnT = 0;
  mundo.bossHitCd = 0;
  mundo.bossCamperT = 0; // C3: zera o medidor de camper a cada luta
  mundo.bossTimer = BOSS_CFG.time;
  mundo.bossResult = null;
  state.bossActive = true;
  document.getElementById('done').classList.remove('show');
  document.getElementById('done-boss').style.display = 'none';
  document.getElementById('done-retry').style.display = 'none';
  document.getElementById('bosshud').classList.add('show');
  mundo.tone(180, 0.5, { type: 'sawtooth', gain: 0.08, freqEnd: 90 });
  mundo.tone(180, 0.5, { type: 'sawtooth', gain: 0.08, freqEnd: 90, delay: 0.65 });
  mundo.toast('SEGV LIBERADO — DERUBE O CHEFAO!', '#ff5470');
}
mundo.startBoss = startBoss;

export function damageBoss(n) {
  if (!mundo.boss || !mundo.boss.alive) return;
  mundo.boss.hp -= n;
  mundo.boss.flashT = 0.18;
  mundo.thud();
  if (mundo.boss.hp <= 0) { mundo.boss.hp = 0; bossEnd(true); }
}

export function hurtPlayer(force) {
  if (!state.bossActive || mundo.playerHp <= 0) return;
  if (mundo.invulnT > 0 && !force) return;
  mundo.playerHp--;
  mundo.invulnT = 1.6;
  mundo.shake = 1;
  mundo.thud();
  if (mundo.playerHp <= 0) bossEnd(false, 'SEGV te acertou em cheio. A cidade ainda espera!');
}

function bossExplosion() {
  mundo.shake = 1;
  if (mundo.boss) {
    for (let i = 0; i < 8; i++) spawnSmoke(mundo.boss.x + (rand() - 0.5) * 5, mundo.boss.z + (rand() - 0.5) * 5);
  }
  mundo.thud();
  mundo.tone(300, 0.7, { type: 'sawtooth', gain: 0.1, freqEnd: 40 });
}

export function bossEnd(win, reason) {
  if (!state.bossActive) return;
  state.bossActive = false;
  mundo.bossResult = win ? 'win' : 'lose';
  if (mundo.boss) mundo.boss.alive = false;
  if (mundo.bossMesh) {
    mundo.bossMesh.group.visible = false;
    if (mundo.bossMesh.group.userData.blob) mundo.bossMesh.group.userData.blob.visible = false;
  }
  document.getElementById('bosshud').classList.remove('show');
  const title = document.getElementById('done-title');
  const sub1 = document.getElementById('done-sub1');
  if (win) {
    title.textContent = 'CHEFÃO DERROTADO!';
    title.style.color = 'var(--green)';
    sub1.innerHTML = 'SEGV foi ao chão — a <b>cidade neon</b> está salva.';
    document.getElementById('done-retry').style.display = 'none';
    bossExplosion();
  } else {
    title.textContent = 'O CHEFÃO VENCEU';
    title.style.color = '#ff4757';
    sub1.textContent = reason || 'SEGV sobreviveu ao combate. Tente de novo!';
    document.getElementById('done-retry').style.display = 'block';
  }
  document.getElementById('done-boss').style.display = 'none';
  // se a luta veio do circulo de fase, a propria endPhase paga a recompensa
  // (com multiplicador de dificuldade) e registra a fase como concluida
  if (phaseState.active && phaseState.def && phaseState.def.type === 'boss') {
    endPhase(win, win ? 'SEGV foi ao chao — arena dominada!' : (reason || 'SEGV sobreviveu. Tente de novo!'));
    return;
  }
  // luta avulsa (?boss=1): recorde vai pro localStorage
  const prevRec = Number(localStorage.getItem(mundo.SCORE_KEY) || 0);
  mundo.bankScore();
  const sc = mundo.scoreState.total;
  document.getElementById('done-score').textContent = sc > prevRec
    ? 'Pontuacao: ' + sc + ' — novo recorde de pontos!'
    : 'Pontuacao: ' + sc + ' (recorde: ' + prevRec + ')';
  document.getElementById('done').classList.add('show');
}

export function updateBoss(dt) {
  const b = mundo.boss;
  const st = bossStats();
  /* C3: FASE 2 — abaixo de 50% o SEGV fica furioso (olho/faixa quentes,
     telegrafa 28% mais rápido, carga +8%) E punição de camper: >2,5s parado
     acelera a próxima investida */
  if (b.maxHp > 0 && b.hp <= b.maxHp * 0.5 && !b.rage) {
    b.rage = 1;
    if (mundo.bossMesh) {
      mundo.bossMesh.eyeMat.emissive.setHex(0xff8c00);
      mundo.bossMesh.stripeMat.emissive.setHex(0xff8c00);
    }
    mundo.toast('SEGV FURIOSO!', '#ff8c00');
    mundo.tone(160, 0.45, { type: 'sawtooth', gain: 0.09, freqEnd: 80 });
  }
  mundo.bossCamperT = Math.abs(state.speed) < 2.5 ? mundo.bossCamperT + dt : 0;
  if (mundo.bossCamperT > 2.5 && b.mode === 'stalk' && b.modeT > 0.5) b.modeT = 0.5;
  const dx = car.position.x - b.x, dz = car.position.z - b.z;
  const dist = Math.hypot(dx, dz) || 0.001;
  // persegue o PONTO PARA ONDE voce vai, nao onde esta: fugir em linha reta
  // nao escapa mais — so mudando de direcao (ou derrapando) voce engana ele
  const cSpd = Math.abs(state.speed);
  const pvx = Math.sin(state.moveH) * cSpd, pvz = Math.cos(state.moveH) * cSpd;
  const lead = clamp(dist / Math.max(14, st.stalk), 0, 2);
  const want = Math.atan2(dx + pvx * lead, dz + pvz * lead);
  /* IA SEM CEGUEIRA: o SEGV só investe com linha de visão do CARRO limpa (3
     linhas); sem visão ele persegue pela grade de ruas até enxergar — acabou o
     "carrega pra dentro do prédio". ~0,1 ms por frame. */
  const losNow = losCar(b.x, b.z, car.position.x, car.position.z);
  AILog.losN++;
  if (losNow) AILog.losY++;
  /* LOS ESTÁVEL: visão piscando por fresta de prédio não arma investida —
     exige 0,3 s contínuos de visão (o retry de 0,9 s perdia toda janela) */
  b.losStreak = losNow ? (b.losStreak || 0) + dt : 0;
  if (b.losStreak > 0.3) { AILog.streakN++; if (dist < 90) AILog.streakD++; }
  let target = 0;
  b.modeT -= dt;
  if (b.mode === 'stalk') {
    /* banda elástica: quem foge longe demais é alcançado (24 → até 36 u/s no
       médio) — antes ele perdia 10 u/s pra sempre em linha reta e nunca pegava */
    target = st.stalk * (1 + clamp((dist - 25) / 75, 0, 1) * 0.5);
    b.cutT = Math.max(0, (b.cutT || 0) - dt);
    /* C1: rota pela grade de ruas (recalculada a cada 1,4s) — o SEGV não atolma
       mais nos quarteiroes: ele vai de esquina em esquina cortando pelo asfalto */
    b.wpT = (b.wpT || 0) - dt;
    if (b.wpT <= 0) {
      b.wpT = 1.4;
      b.wp = streetPathTo(b.x, b.z, car.position.x + pvx * lead, car.position.z + pvz * lead);
    }
    const wp = wpNext(b);
    let br = 2;
    if (b.cutT > 0 && losClear(b.x, b.z, b.cutX, b.cutZ)) {
      // CORTE DE CAMINHO (tática do cerebro): mira o ponto onde voce VAI estar
      const cw = Math.atan2(b.cutX - b.x, b.cutZ - b.z);
      if (!bossAvoid(b, dt)) b.heading = turnToward(b.heading, cw, 2.2, dt);
      target = st.stalk * 1.12;
      br = 0;
    } else {
      if (b.cutT > 0) b.cutT = 0; // ponto de corte ficou atrás de prédio: descarta
      if (wp && (dist > 26 || !losNow) && !bossAvoid(b, dt)) {
        // longe OU sem visão: rua mais próxima se dentro do quarteirão,
        // senão segue a rota até a esquina certa
        const sh = streetHeading(b);
        b.heading = turnToward(b.heading, sh !== null ? sh : Math.atan2(wp[0] - b.x, wp[1] - b.z), 1.9, dt);
        br = 1;
      } else if (!bossAvoid(b, dt)) {
        b.heading = turnToward(b.heading, want, 1.5, dt);
      }
    }
    // traço do caminho (1 Hz): onde ele está, rumo e para onde aponta
    b.pathT = (b.pathT || 0) - dt;
    if (b.pathT <= 0) {
      b.pathT = 1;
      AILog.path.push({
        x: +b.x.toFixed(0), z: +b.z.toFixed(0), d: +dist.toFixed(0), br,
        wp: wp ? 1 : 0, spd: +b.speed.toFixed(1), hd: +b.heading.toFixed(2),
      });
      if (AILog.path.length > 90) AILog.path.shift();
    }
    /* visão estável e perto: adianta o telegraph (não espera o timer) */
    if (b.modeT > 0.5 && b.losStreak > 0.3 && dist < 90) b.modeT = 0.5;
    if (b.modeT <= 0) {
      if (b.feint === 3) {
        // FINTA concluida (recuou um toque): agora volta pra valer
        b.feint = 0;
        b.mode = 'charge'; b.modeT = dist < 25 ? 2.4 : 1.7; b.heading = Math.atan2(dx, dz);
        mundo.tone(220, 0.5, { type: 'sawtooth', gain: 0.08, freqEnd: 660 });
      } else if (b.thinkT > 0) {
        b.thinkT -= dt; // decisão do LLM em voo: segue caçando pela rua enquanto pensa
      } else if (!brainTryDecideBoss(b)) {
        if ((b.losStreak > 0.3 && dist < 90) || dist < 12) {
          b.mode = 'telegraph'; b.modeT = st.telegraphT * (b.rage ? 0.72 : 1);
          mundo.tone(880, 0.12, { gain: 0.07 });
          mundo.tone(880, 0.12, { gain: 0.07, delay: 0.22 });
        } else {
          AILog.st = AILog.st || { tr: 0, los: 0, near: 0 };
          AILog.st.tr++; if (losNow && dist < 90) AILog.st.los++; if (dist < 12) AILog.st.near++;
          b.modeT = 0.9; // longe demais ou sem visão: fecha a distância caçando
        }
      }
    }
  } else if (b.mode === 'telegraph') {
    target = 5;
    b.heading = turnToward(b.heading, want, 2.4, dt);
    if (b.modeT <= 0) {
      if (b.feint === 2) {
        // FINTA (tática do cerebro): cancela a carga, recua um toque e cobra depois
        b.feint = 3;
        b.mode = 'stalk'; b.modeT = 0.75;
        mundo.tone(620, 0.09, { gain: 0.05 });
      } else if (dist > 105) {
        b.mode = 'stalk'; b.modeT = 1.0; // alvo escapou longe: volta pra caça
      } else if (b.losStreak > 0.3 && dist < 90 && !circleHitsBuilding(b.x, b.z, 7.5)) {
        b.mode = 'charge'; b.modeT = dist < 25 ? 2.4 : 1.7;
        b.heading = Math.atan2(dx, dz); // a investida trava no ponto REAL de voce
        b.moveH = b.heading; // sai reto da linha de visão (sem curva de canto)
        AILog.charge.push({
          t: +(performance.now() / 1000).toFixed(2), d: +dist.toFixed(1),
          losLead: +losCar(b.x, b.z, car.position.x + pvx * 0.6, car.position.z + pvz * 0.6),
          x: +b.x.toFixed(1), z: +b.z.toFixed(1),
        });
        mundo.tone(220, 0.5, { type: 'sawtooth', gain: 0.08, freqEnd: 660 });
      } else {
        b.modeT = 0.9; // perdeu visão/ficou longe na hora H: reavalia
      }
    }
  } else if (b.mode === 'charge') {
    target = st.charge * (b.rage ? 1.08 : 1); // C3: furioso investe +8%
    b.trailT = (b.trailT || 0) - dt;
    if (b.trailT <= 0) { b.trailT = 0.07; spawnSparks(b.x - Math.sin(b.moveH) * 4.5, b.z - Math.cos(b.moveH) * 4.5, 2); } // E3: rastro de faíscas
    const look = 8 + b.speed * 0.6; // alcance da "prova de rota": freio + folga
    // traço da investida (4 Hz): linha de MOVIMENTO vs linha do jogador
    b.traceT = (b.traceT || 0) - dt;
    if (b.traceT <= 0) {
      b.traceT = 0.25;
      AILog.trace.push({
        t: +(performance.now() / 1000).toFixed(2), d: +dist.toFixed(1), spd: +b.speed.toFixed(1),
        los: +losNow, mhRay: +losClear(b.x, b.z, b.x + Math.sin(b.moveH) * look, b.z + Math.cos(b.moveH) * look, 3.4),
        hd: +b.heading.toFixed(2), mh: +b.moveH.toFixed(2), x: +b.x.toFixed(1), z: +b.z.toFixed(1),
      });
      if (AILog.trace.length > 600) AILog.trace.shift();
    }
    if (b.modeT <= 0) { b.mode = 'recover'; b.modeT = 1.7; }
    else if (!losNow) {
      /* perdeu o alvo no meio da carga (escondeu atrás do quarteirão): FREIA
         em vez de atravessar a parede — era aqui que nascia o CRASH NO MURO */
      b.mode = 'recover'; b.modeT = 1.1;
      AILog.abort.push({ t: +(performance.now() / 1000).toFixed(2), d: +dist.toFixed(1), sp: +b.speed.toFixed(1) });
      spawnSparks(b.x + Math.sin(b.moveH) * 4, b.z + Math.cos(b.moveH) * 4, 3);
      mundo.tone(170, 0.22, { type: 'sawtooth', gain: 0.06, freqEnd: 80 });
    } else if (!losClear(b.x, b.z, b.x + Math.sin(b.moveH) * look, b.z + Math.cos(b.moveH) * look, 3.8)) {
      /* a LINHA DO JOGADOR está limpa mas a rota do carro (moveH) bate em
         parede: freia seco no lugar — era o crash de canto com LOS "true" */
      b.mode = 'recover'; b.modeT = 1.1;
      b.speed = Math.min(b.speed, 14);
      AILog.abort.push({ t: +(performance.now() / 1000).toFixed(2), d: +dist.toFixed(1), sp: +b.speed.toFixed(1), k: 'raio' });
      spawnSparks(b.x + Math.sin(b.moveH) * 4, b.z + Math.cos(b.moveH) * 4, 3);
      mundo.tone(190, 0.2, { type: 'sawtooth', gain: 0.06, freqEnd: 90 });
    } else if (dist < 12) {
      // perto demais: curva fechada para tentar acertar — e derrapa
      if (!bossAvoid(b, dt, 6.2)) b.heading = turnToward(b.heading, Math.atan2(dx, dz), 1.1, dt);
    } else if (!bossAvoid(b, dt, 6.2)) {
      /* mira o ponto ANTECIPADO só se ELE também estiver sem prédio — antes a
         LOS era checada só no jogador e a investida cortava o canto do quarteirão */
      const lax = car.position.x + pvx * 0.6, laz = car.position.z + pvz * 0.6;
      const aim = losCar(b.x, b.z, lax, laz);
      b.heading = turnToward(b.heading, Math.atan2(aim ? lax : dx + b.x, aim ? laz : dz + b.z), 0.9, dt);
    }
  } else {
    target = 0;
    if (b.modeT <= 0) { b.mode = 'stalk'; b.modeT = st.stalkT + rand() * 2; }
  }
  const accel = b.mode === 'charge' ? 70 : 26;
  b.speed += clamp(target - b.speed, -60 * dt, accel * dt);
  const oldH = b.heading;
  // traseira de verdade: moveH persegue heading num teto menor;
  // a diferenca entre os dois EH o deslize (aparece em curva fechada)
  const turnRateNow = b.mode === 'charge' ? 1.1 : (b.mode === 'telegraph' ? 2.4 : 1.5);
  const bLag = 0.55 + (b.mode === 'charge' ? 0.45 : 0.25);
  b.moveH = turnToward(b.moveH, b.heading, turnRateNow * bLag, dt);
  const preBX = b.x, preBZ = b.z; // B2: referencia p/ medir deslize/atolamento
  b.x += Math.sin(b.moveH) * b.speed * dt;
  b.z += Math.cos(b.moveH) * b.speed * dt;
  if (Math.abs(b.x) > WORLD_BOUND) { b.x = Math.sign(b.x) * WORLD_BOUND; b.speed *= 0.3; }
  if (Math.abs(b.z) > WORLD_BOUND) { b.z = Math.sign(b.z) * WORLD_BOUND; b.speed *= 0.3; }
  /* B2: colisão com DESLIZE — empurra pela face de menor penetracao com um
     nudge tangencial (antes o clamp por eixo + speed*0.25 TRAVAVA ele no canto,
     o "travando" relatado) + unstick se ainda atolar por 0,9s */
  const halfW = 3.0, halfD = 5.6;
  for (const bl of buildings) {
    const px = b.x - bl.x, pz = b.z - bl.z;
    const ox = halfW + bl.w / 2 - Math.abs(px);
    const oz = halfD + bl.d / 2 - Math.abs(pz);
    if (ox > 0 && oz > 0) {
      if (ox < oz) {
        b.x = bl.x + Math.sign(px || 1) * (halfW + bl.w / 2 + 0.02);
        b.heading += (Math.cos(b.moveH) >= 0 ? 1 : -1) * Math.sign(pz || 1) * Math.min(0.55, 0.16 + ox * 0.4);
      } else {
        b.z = bl.z + Math.sign(pz || 1) * (halfD + bl.d / 2 + 0.02);
        b.heading += (Math.sin(b.moveH) >= 0 ? -1 : 1) * Math.sign(px || 1) * Math.min(0.55, 0.16 + oz * 0.4);
      }
      b.speed *= 0.7; // raspão perde menos (era 0.25 = parada seca)
      /* escape de canto: vira para o lado LIVRE (tangente ao prédio) e
         sincroniza moveH — antes ele relançava a carga encostado na parede
         e re-crashava no mesmo ponto 3× seguidas */
      const aw = Math.atan2(-(bl.x - b.x), -(bl.z - b.z));
      const t1 = aw + Math.PI / 2, t2 = aw - Math.PI / 2;
      const d1 = Math.sin(b.moveH) * Math.sin(t1) + Math.cos(b.moveH) * Math.cos(t1);
      b.heading = d1 >= 0 ? t1 : t2;
      b.moveH = b.heading;
      if (b.mode === 'charge') {
        b.mode = 'recover';
        b.modeT = 1.8;
        AILog.crash.push({
          t: +(performance.now() / 1000).toFixed(2), d: +dist.toFixed(1),
          los: +losCar(b.x, b.z, car.position.x, car.position.z),
          sp: +b.speed.toFixed(1), x: +b.x.toFixed(1), z: +b.z.toFixed(1),
        });
        /* raspão a baixa velocidade (encostou parado / lançou grudado no muro)
           só solta o carro — -15 só quando veio de verdade da investida */
        if (b.speed > 10) {
          damageBoss(15);
          mundo.shake = 1;
          mundo.toast('CRASH NO MURO!  -15');
        }
      }
      break;
    }
  }
  const movedB = Math.hypot(b.x - preBX, b.z - preBZ);
  if (b.speed > 4 && movedB < Math.max(0.03, b.speed * dt * 0.3)) b.stuckT = (b.stuckT || 0) + dt;
  else b.stuckT = 0;
  if (b.stuckT > 0.9) {
    b.stuckT = 0;
    b.heading += Math.PI * 0.7; b.moveH += Math.PI * 0.7;
    b.speed = Math.min(b.speed, 12);
    b.mode = 'stalk'; b.modeT = 1.2;
    spawnSmoke(b.x, b.z);
    mundo.toast('SEGV MANOBRA!', '#ff8c42');
  }
  if (dist < BOSS_CFG.contact && mundo.bossHitCd <= 0) {
    mundo.bossHitCd = 0.6;
    const nx = dx / dist, nz = dz / dist;
    car.position.x += nx * (BOSS_CFG.contact - dist);
    car.position.z += nz * (BOSS_CFG.contact - dist);
    if (b.mode === 'recover') {
      const hit = 20 + (state.boosting ? 10 : 0);
      damageBoss(hit);
      state.speed *= 0.5;
      mundo.shake = 1;
      mundo.toast('VULNERAVEL!  -' + hit);
      mundo.tone(140, 0.2, { type: 'sawtooth', gain: 0.09, freqEnd: 70 });
    } else {
      damageBoss(4 + (state.boosting ? 4 : 0));
      state.speed = -Math.abs(state.speed) * 0.35 - 4;
      hurtPlayer();
      mundo.shake = 1;
    }
  }
  b.flashT = Math.max(0, b.flashT - dt);
  const hd = Math.atan2(Math.sin(b.heading - oldH), Math.cos(b.heading - oldH));
  const leanTarget = clamp(hd * 3, -0.16, 0.16);
  b.lean += (leanTarget - b.lean) * Math.min(1, dt * 5);
  const m = mundo.bossMesh;
  m.group.position.set(b.x, 0, b.z);
  m.group.rotation.y = b.heading;
  m.group.rotation.z = -b.lean;
  for (const w of m.wheels) w.rotation.x += b.speed * dt * 1.4;
  const pulse = b.mode === 'telegraph' ? 2 + Math.abs(Math.sin(performance.now() * 0.02)) * 6
    : b.mode === 'charge' ? 7
    : b.mode === 'recover' ? 0.6 : 3;
  if (b.hp < b.maxHp * 0.35) { // E3: dano visível — SEGV fumaça quando vai pro chão
    b.smokeT = (b.smokeT || 0) - dt;
    if (b.smokeT <= 0) { b.smokeT = 0.35; spawnSmoke(b.x + (rand() - 0.5) * 3, b.z + (rand() - 0.5) * 5); }
  }
  m.eyeMat.emissiveIntensity = b.flashT > 0 ? 9 : pulse;
  m.stripeMat.emissiveIntensity = b.flashT > 0 ? 9 : (b.mode === 'recover' ? 0.8 : 2.4);
  if (m.group.userData.blob) {
    m.group.userData.blob.visible = b.alive;
    m.group.userData.blob.position.set(b.x, 0.06, b.z);
  }
}
