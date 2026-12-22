/* Rivais da cacada e navegacao pela grade de ruas. */
import * as THREE from 'three';
import { ROADS, WORLD_BOUND } from './config.js';
import { state } from './estado.js';
import { mundo } from './mundo.js';
import { clamp, rand, scene } from './nucleo.js';
import { buildings } from './predios.js';
import { DIFFS, phaseState } from './fases-mapa.js';

/* --- rivais da fase de caca --- */
export const enemies = [];
const rivalCountRow = document.getElementById('rival-count-row');
const rivalCountEl = document.getElementById('rival-count');
const ENEMY_SPEED = { stalk: 22, telegraph: 4, charge: 38, recover: 2 };
function paintRivalCount() {
  if (!rivalCountRow || !rivalCountEl) return;
  const show = phaseState.active && phaseState.def?.type === 'chase';
  rivalCountRow.style.display = show ? 'flex' : 'none';
  if (show) rivalCountEl.textContent = `${enemies.reduce((n, e) => n + (e.alive ? 1 : 0), 0)}/${enemies.length}`;
}
// multiplicador de agressividade da cacada conforme a dificuldade escolhida
function chaseAggr() {
  return phaseState.active && phaseState.def && phaseState.def.type === 'chase' && DIFFS[phaseState.diff] ? DIFFS[phaseState.diff].mult : 1;
}
/* E2: sprite "!" avisa o telegrafo (leitura de intenção do rival) */
const alertTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.font = 'bold 52px monospace';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.shadowColor = '#ff2d55'; x.shadowBlur = 12;
  x.fillText('!', 32, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
function makeEnemyCar() {
  const g = mundo.makeTrafficCar(0xff2d55);
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(1.84, 0.12, 3.3),
    new THREE.MeshStandardMaterial({ color: 0x1a0006, emissive: 0xff2d55, emissiveIntensity: 3.4, toneMapped: false })
  );
  stripe.position.y = 0.95;
  g.add(stripe);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: mundo.redGlowTex, transparent: true, opacity: 0.62, depthWrite: false, toneMapped: false }));
  halo.scale.set(4.4, 4.4, 1);
  halo.position.y = 1.2;
  g.add(halo);
  /* B1 (perf): SEM PointLight por rival — 3 a 5 luzes nascendo/morrendo com a
     horda recompilava os shaders da cena toda (engasgo no spawn). O halo+faixa
     emissivos ja ancoram o rival neon no escuro, com custo zero por frame. */
  /* E2: identidade de rival — para-choque com dentes + giroflex girando */
  const ramBar = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.16, 0.14), mundo.trim);
  ramBar.position.set(0, 0.5, 1.94);
  g.add(ramBar);
  for (const tx of [-0.6, 0, 0.6]) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.2, 0.1), mundo.rimMat);
    tooth.position.set(tx, 0.66, 1.96);
    g.add(tooth);
  }
  const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.07, 0.08),
    new THREE.MeshBasicMaterial({ color: 0xffb300, toneMapped: false }));
  beacon.position.set(0, 1.5, 0.1);
  g.add(beacon);
  g.userData.beacon = beacon;
  const alert = new THREE.Sprite(new THREE.SpriteMaterial({ map: alertTex, transparent: true, depthWrite: false, toneMapped: false }));
  alert.scale.set(1.6, 1.6, 1);
  alert.position.y = 2.7;
  alert.visible = false;
  g.add(alert);
  g.userData.alert = alert;
  // sombra de contato fake: ancora o rival no chao (o carro do jogador ja tem a sua)
  const blob = new THREE.Mesh(mundo.blobGeo, new THREE.MeshBasicMaterial({ map: mundo.blobTex, transparent: true, opacity: 0.55, depthWrite: false }));
  blob.scale.setScalar(0.92);
  blob.position.y = 0.05;
  blob.renderOrder = 2;
  scene.add(blob);
  g.userData.blob = blob;
  scene.add(g);
  return g;
}
export function spawnEnemies(def) {
  clearEnemies();
  const n = (def.enemies || 3) + (phaseState.diff >= 2 ? 2 : 0); // DIFICIL: 5 rivais
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.4;
    const dist = def.radius + 30;
    const x = def.x + Math.sin(a) * dist;
    const z = def.z + Math.cos(a) * dist;
    const mesh = makeEnemyCar();
    mesh.position.set(x, 0, z);
    const heading = a + Math.PI;
    mesh.rotation.y = heading;
    enemies.push({ mesh, x, z, heading, moveH: heading, speed: 0, hp: phaseState.diff >= 2 ? 4 : 3, mode: 'stalk', modeT: 2.4 + i * 0.8, hitCd: 0, alive: true, lean: 0, flashT: 0, flank: i * 2.4, dir: i % 2 ? 1 : -1, holdT: 0, role: i === 0 ? 'bloqueador' : 'perseguidor', idx: i, wpT: 0.5 + i * 0.4, stuckT: 0, thinkT: 0, losStreak: 0 });
  }
  paintRivalCount();
}
export function clearEnemies() {
  for (const e of enemies) {
    scene.remove(e.mesh);
    if (e.mesh.userData.blob) scene.remove(e.mesh.userData.blob); // sombra fake sai junto
  }
  enemies.length = 0;
  paintRivalCount();
}
function hurtPlayerInPhase() {
  if (mundo.invulnT > 0) return;
  mundo.invulnT = 1.6;
  phaseState.lives = Math.max(0, phaseState.lives - 1);
  state.speed = -Math.abs(state.speed) * 0.3 - 3;
  mundo.shake = 1;
  mundo.thud();
  mundo.toast('RIVAL NA SUA COLA!  -1 VIDA', '#ff5470');
}
/* --- C1: navegação pela GRADE DE RUAS (ROADS) — rival/chefão vão de esquina em
   esquina em vez de sonda local: não atolam nos quarteirões e cortam caminho de
   verdade pelo asfalto (canto em L: minha rua -> coluna do alvo -> esquina alvo) --- */
function nearestRoad(v) {
  let best = ROADS[0], bd = Math.abs(v - ROADS[0]);
  for (let i = 1; i < ROADS.length; i++) {
    const d = Math.abs(v - ROADS[i]);
    if (d < bd) { bd = d; best = ROADS[i]; }
  }
  return best;
}
export function streetPathTo(x, z, tx, tz) {
  /* coluna/rua mais perto na DIREÇÃO DO ALVO: antes pegava a rua vizinha mesmo
     em contramão e o caçador dava meia-volta p/ retornar (loop de waypoints) */
  const cx = roadToward(x, tx), cz = roadToward(z, tz);
  const txr = nearestRoad(tx), tzr = nearestRoad(tz);
  const raw = [[cx, cz], [txr, cz], [txr, tzr]];
  const pts = [];
  let px = x, pz = z;
  for (const p of raw) {
    if (Math.hypot(p[0] - px, p[1] - pz) > 8) { pts.push(p); px = p[0]; pz = p[1]; }
  }
  return pts;
}
/* rua (eixo) mais próxima de v que esteja a caminho de t; só cai na contramão
   se não houver nenhuma no lado do alvo (com penalidade p/ desempate) */
function roadToward(v, t) {
  let best = nearestRoad(v), bd = 1e9;
  for (const r of ROADS) {
    const toward = (t - v) * (r - v) >= 0;
    const d = Math.abs(r - v) + (toward ? 0 : 500);
    if (d < bd) { bd = d; best = r; }
  }
  return best;
}
/* dentro do quarteirão: rumo ao eixo de rua mais próximo (senão a "rota"
   corta prédio e ele guinca no muro em loop) */
export function streetHeading(o) {
  const nrx = nearestRoad(o.x), nrz = nearestRoad(o.z);
  const rx = Math.abs(o.x - nrx), rz = Math.abs(o.z - nrz);
  if (rx <= 8 || rz <= 8) return null; // já tá no asfalto
  return rx <= rz ? Math.atan2(nrx - o.x, 0) : Math.atan2(0, nrz - o.z);
}
export function wpNext(o) {
  while (o.wp && o.wp.length && Math.hypot(o.wp[0][0] - o.x, o.wp[0][1] - o.z) < 7) o.wp.shift();
  return o.wp && o.wp.length ? o.wp[0] : null;
}
export function updateEnemies(dt) {
  for (const e of enemies) {
    if (!e.alive) continue;
    const aggr = chaseAggr();
    /* velocidade calibrada: o multiplicador de PONTOS (1/2/3) era aplicado cru
       — no médio o rival ia a 44/76 u/s e capotava nas curvas. Agora 1/1,5/2
       com teto (stalk 46, carga 60): pressão de verdade, sem foguete desgovernado */
    const aggrV = 1 + (aggr - 1) * 0.65;
    e.hitCd = Math.max(0, e.hitCd - dt);
    e.flashT = Math.max(0, e.flashT - dt);
    const dx = mundo.car.position.x - e.x, dz = mundo.car.position.z - e.z;
    const dist = Math.hypot(dx, dz) || 0.001;
    // intercepta o PONTO PARA ONDE voce vai, nao onde esta (anticipacao) e
    // flanqueia: corta caminho por um lado em vez de correr atras — fugir em
    // linha reta nao escapa mais
    const cSpd = Math.abs(state.speed);
    const pvx = Math.sin(state.moveH) * cSpd, pvz = Math.cos(state.moveH) * cSpd;
    /* IA SEM CEGUEIRA (igual ao SEGV): só carrega com linha de visão do CARRO
       (3 linhas); sem visão segue a grade — fim do "atola no prédio" */
    const losNow = mundo.losCar(e.x, e.z, mundo.car.position.x, mundo.car.position.z);
    e.losStreak = losNow ? (e.losStreak || 0) + dt : 0; // visão estável 0,3 s
    const closeIn = dist / Math.max(12, ENEMY_SPEED.stalk * aggrV);
    /* C2: papéis — o bloqueador (i=0) corta o caminho e mira ADIANTE do jogador;
       os perseguidores ficam atrás/colados (lead menor) e flanqueiam */
    const lead = clamp(closeIn, 0, 2.2) * (e.role === 'bloqueador' ? 1.45 : 0.6);
    let tx = mundo.car.position.x + pvx * lead, tz = mundo.car.position.z + pvz * lead;
    const want = Math.atan2(tx - e.x, tz - e.z);
    e.modeT -= dt;
    let turn = 1.7, accel = 30;
    if (e.mode === 'stalk') {
      /* C1: rota pela grade recalculada periodicamente (custo O(3)) */
      e.wpT -= dt;
      if (e.wpT <= 0) { e.wpT = 1.6 + (e.idx || 0) * 0.15; e.wp = streetPathTo(e.x, e.z, tx, tz); }
      const wp = wpNext(e);
      const evade = mundo.avoidBuildings(e, dt, 7 + e.speed * 0.45, 3.2);
      if (dist > 24 || !losNow) {
        // longe OU sem visão: rua mais próxima se dentro do quarteirão, senão
        // segue o asfalto até a esquina certa (nao atola no predio)
        const sh = streetHeading(e);
        const wantWp = sh !== null ? sh
          : wp ? Math.atan2(wp[0] - e.x, wp[1] - e.z)
          : Math.atan2(nearestRoad(mundo.car.position.x) - e.x, nearestRoad(mundo.car.position.z) - e.z);
        if (!evade) e.heading = mundo.turnToward(e.heading, wantWp, turn, dt);
      } else if (!evade) {
        // perto e enxergando: flanqueio (aim num ponto deslocado pra um lado)
        e.flank += dt * 0.9 * (e.dir || 1);
        const fAng = want + clamp(Math.sin(e.flank), -1, 1) * clamp((dist - 8) / 40, 0, 1) * 0.9;
        e.heading = mundo.turnToward(e.heading, fAng, turn, dt);
      }
      // cerebro (opcional): o lider da matilha escolhe a tatica antes de carregar
      if (e.modeT > 0.5 && dist < 60 && (e.losStreak > 0.3 || dist < 30)) e.modeT = 0.5; // visão estável OU colado: adianta
      if (e.modeT <= 0) {
        if (e.thinkT > 0) e.thinkT -= dt; // decisão em voo: segue caçando
        else if (!mundo.brainTryDecideEnemy(e)) {
          /* perto (dist<60) E enxergando vira telegraph; colado (<30) telegrapha
             mesmo sem visão (investida ainda exige LOS no fim) — sem isso o
             rival ficava preso só em stalk pairando a 20-30m do jogador */
          if (dist < 10 || (dist < 60 && (e.losStreak > 0.3 || dist < 30))) { e.mode = 'telegraph'; e.modeT = 0.8; mundo.tone(660, 0.1, { gain: 0.05 }); }
          else {
            mundo.AILog.rival = mundo.AILog.rival || { tries: 0, los: 0, d: 0 };
            mundo.AILog.rival.tries++; if (losNow) mundo.AILog.rival.los++; mundo.AILog.rival.d += dist;
            mundo.AILog.rper = mundo.AILog.rper || {};
            const rs = mundo.AILog.rper[e.idx] = mundo.AILog.rper[e.idx] || { t: 0, l: 0, d: 0, min: 1e9 };
            rs.t++; if (losNow) rs.l++; rs.d += dist; rs.min = Math.min(rs.min, dist);
            e.modeT = 0.8;
          }
        }
      }
    } else if (e.mode === 'telegraph') {
      turn = 2.6;
      e.heading = mundo.turnToward(e.heading, want, turn, dt);
      if (e.modeT <= 0) {
        if (dist > 75) { e.mode = 'stalk'; e.modeT = 0.8; } // escapou longe: volta pra caça
        else if ((dist < 10 || e.losStreak > 0.3 || (losNow && dist < 40)) && (dist < 10 || !mundo.circleHitsBuilding(e.x, e.z, 6.5))) { e.mode = 'charge'; e.modeT = 1.5; e.heading = want; }
        else { e.mode = 'stalk'; e.modeT = 0.9; } // juke: sumiu atrás do prédio
      }
    } else if (e.mode === 'charge') {
      turn = 1.2; accel = 70;
      const rlook = 6 + e.speed * 0.55;
      if (!losNow && dist > 10) {
        // perdeu o alvo no meio da carga: freia em vez de atravessar o quarteirão
        e.mode = 'recover'; e.modeT = 1.4;
        mundo.spawnSparks(e.x + Math.sin(e.moveH) * 3, e.z + Math.cos(e.moveH) * 3, 3);
      } else if (!mundo.losClear(e.x, e.z, e.x + Math.sin(e.moveH) * rlook, e.z + Math.cos(e.moveH) * rlook, 3.4) && dist > 10) {
        // rota do carro bate em parede mesmo com alvo visível: freia seco
        e.mode = 'recover'; e.modeT = 1.4;
        e.speed = Math.min(e.speed, 12);
        mundo.spawnSparks(e.x + Math.sin(e.moveH) * 3, e.z + Math.cos(e.moveH) * 3, 3);
      } else {
        // mira o ponto ANTECIPADO só se ele também estiver sem prédio
        const aimOK = mundo.losCar(e.x, e.z, tx, tz);
        const aX = aimOK ? tx : mundo.car.position.x, aZ = aimOK ? tz : mundo.car.position.z;
        e.heading = mundo.turnToward(e.heading, Math.atan2(aX - e.x, aZ - e.z), turn, dt);
        // ja passou pelo alvo (afastando-se)? encerra a carga antes de atolar longe
        const vx = Math.sin(e.moveH) * e.speed, vz = Math.cos(e.moveH) * e.speed;
        if (dx * vx + dz * vz < 0 || e.modeT <= 0) { e.mode = 'recover'; e.modeT = 1.6; }
      }
    } else if (e.modeT <= 0) {
      e.mode = 'stalk';
      e.modeT = Math.max(1.2, 3 + rand() * 2 - (aggr - 1));
      e.flank = rand() * Math.PI * 2;
    }
    e.holdT = Math.max(0, (e.holdT || 0) - dt); // tática SEGURAR do cerebro
    const vBase = ENEMY_SPEED[e.mode];
    const vCap = e.mode === 'charge' ? 60 : e.mode === 'stalk' ? 46 : 1e9;
    const target = Math.min(vBase * (e.mode === 'stalk' || e.mode === 'charge' ? aggrV : 1), vCap) * (e.holdT > 0 ? 0.6 : 1);
    e.speed += clamp(target - e.speed, -70 * dt, accel * dt);
    e.moveH = mundo.turnToward(e.moveH, e.heading, turn * 0.6, dt);
    const peX = e.x, peZ = e.z; // B2: referencia p/ medir deslize/atolamento
    e.x += Math.sin(e.moveH) * e.speed * dt;
    e.z += Math.cos(e.moveH) * e.speed * dt;
    if (Math.abs(e.x) > WORLD_BOUND) { e.x = Math.sign(e.x) * WORLD_BOUND; e.speed *= 0.3; }
    if (Math.abs(e.z) > WORLD_BOUND) { e.z = Math.sign(e.z) * WORLD_BOUND; e.speed *= 0.3; }
    /* B2: colisão com DESLIZE (antes o clamp por eixo grudava no canto) + unstick */
    let hitWall = null;
    for (const bl of buildings) {
      const px = e.x - bl.x, pz = e.z - bl.z;
      const ox = 1.6 + bl.w / 2 - Math.abs(px);
      const oz = 2.4 + bl.d / 2 - Math.abs(pz);
      if (ox > 0 && oz > 0) {
        if (ox < oz) {
          e.x = bl.x + Math.sign(px || 1) * (1.6 + bl.w / 2 + 0.02);
          e.heading += (Math.cos(e.moveH) >= 0 ? 1 : -1) * Math.sign(pz || 1) * Math.min(0.5, 0.14 + ox * 0.4);
        } else {
          e.z = bl.z + Math.sign(pz || 1) * (2.4 + bl.d / 2 + 0.02);
          e.heading += (Math.sin(e.moveH) >= 0 ? -1 : 1) * Math.sign(px || 1) * Math.min(0.5, 0.14 + oz * 0.4);
        }
        e.speed *= 0.6;
        hitWall = bl;
        break;
      }
    }
    const movedE = Math.hypot(e.x - peX, e.z - peZ);
    if (e.speed > 4 && movedE < Math.max(0.03, e.speed * dt * 0.3)) e.stuckT = (e.stuckT || 0) + dt;
    else e.stuckT = 0;
    if (e.stuckT > 0.9) {
      e.stuckT = 0;
      e.heading += Math.PI * 0.7; e.moveH += Math.PI * 0.7;
      e.speed = Math.min(e.speed, 12);
      e.mode = 'stalk'; e.modeT = 1.2;
      mundo.spawnSmoke(e.x, e.z);
    }
    /* SOLDADO NO PRÉDIO: colisão todo frame com velocidade de equilíbrio baixa
       (empurra-empurra ~2 u/s) — o stuckT antigo exigia speed>4 e nunca
       disparava; o rival ficava congelado pra sempre (r2: 45s parado em
       (-22,151)). Agora 0,55s de contato contínuo = sai andando pra fora. */
    if (hitWall) {
      e.contactT = (e.contactT || 0) + dt;
      if (e.contactT > 0.55) {
        e.contactT = 0;
        e.heading = e.moveH = Math.atan2(e.x - hitWall.x, e.z - hitWall.z);
        e.speed = 14;
        e.mode = 'stalk'; e.modeT = 1.2;
        mundo.spawnSmoke(e.x, e.z);
      }
    } else e.contactT = 0;
    /* C2: separação boids-lite — a matilha não empilha (custo O(n²) com n<=5) */
    for (const o of enemies) {
      if (o === e || !o.alive) continue;
      const sx = e.x - o.x, sz = e.z - o.z;
      const sd = Math.hypot(sx, sz);
      if (sd > 0.001 && sd < 3.4) {
        e.x += (sx / sd) * (3.4 - sd) * 0.5;
        e.z += (sz / sd) * (3.4 - sd) * 0.5;
      }
    }
    const hd = Math.atan2(Math.sin(e.heading - e.moveH), Math.cos(e.heading - e.moveH));
    e.lean += (clamp(hd * 1.6, -0.2, 0.2) - e.lean) * Math.min(1, dt * 5);
    e.mesh.position.set(e.x, 0, e.z);
    e.mesh.rotation.y = e.heading;
    e.mesh.rotation.z = -e.lean;
    /* E2/E3: leitura de estado — "!" no telegrafo, giroflex girando e
       fumaça quando o rival está de um hit (hp <= 1) */
    const udE = e.mesh.userData;
    if (udE.alert) udE.alert.visible = e.mode === 'telegraph';
    if (udE.beacon) udE.beacon.rotation.y += dt * 8;
    if (e.hp <= 1) {
      e.dmgT = (e.dmgT || 0) - dt;
      if (e.dmgT <= 0) { e.dmgT = 0.5; mundo.spawnSmoke(e.x, e.z); }
    }
    const eb = e.mesh.userData.blob;
    if (eb) {
      eb.visible = e.alive;
      eb.position.set(e.x, 0.05, e.z);
    }
    if (e.flashT > 0) e.mesh.position.y = 0.12 + Math.sin(e.flashT * 60) * 0.06;
    if (dist < 4.2 && e.hitCd <= 0) {
      e.hitCd = 0.9;
      const nx = dx / dist, nz = dz / dist;
      mundo.car.position.x += nx * (4.2 - dist);
      mundo.car.position.z += nz * (4.2 - dist);
      if (e.mode === 'recover') {
        e.hp -= 1;
        e.flashT = 0.3;
        mundo.scoreState.total += 350;
        state.speed *= 0.7;
        mundo.shake = Math.min(1, mundo.shake + 0.4);
        mundo.thud();
        if (e.hp <= 0) {
          e.alive = false;
          e.mesh.visible = false;
          if (e.mesh.userData.blob) e.mesh.userData.blob.visible = false;
          mundo.spawnSmoke(e.x, e.z);
          paintRivalCount();
          mundo.toast('RIVAL DESTRUIDO!  +350', '#ffd54f');
        } else {
          mundo.toast('RIVAL VULNERAVEL!  +350');
        }
      } else {
        hurtPlayerInPhase();
      }
    }
  }
}
