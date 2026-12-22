/* Rampas, looping estilo Hot Wheels e volta fantasma. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { pad } from './estado.js';
import { mundo } from './mundo.js';
import { LOW_END, clamp, makeRadialTexture, scene } from './nucleo.js';
import { lampMat, neonMats, poleMat, unitBoxGeo } from './predios.js';

export let loopGround = null; // altura do tubo do looping (definido no bloco abaixo)
mundo.loopLaps = 0;
mundo.loopLapStart = -1;
mundo.loopTSim = 0; // cronometro da volta em TEMPO DE SIMULACAO (s): 1000 passos
// de harness em 1 evaluate rodam em milissegundos de parede — performance.now
// gravaria \"0.01s\". performance.now segue sendo usado so para a janela de
// 45s da corrente (tempo real entre voltas).
mundo.loopBestFlash = 0;
mundo.loopBestShown = false; // garante 1 toast por recorde (reset no restart)
export let loopLight = null; // ponto de luz animado do cenario do looping
export let loopGateMat = null; // portal sul do laço: vira "semáforo" de velocidade
mundo.loopHintCd = 0; // cooldown do aviso de velocidade minima
mundo.loopLapT = 0; // duracao da ultima volta fechada (s)
mundo.loopBestTime = 0; // melhor volta da ultima batida de recorde (para o toast)
/* --- backlog #4/#5: placar de sessao, ghost e volta encadeada --- */
mundo.loopLapsTotal = 0; // voltas completas na sessao (o loopLaps zera por entrada)
mundo.loopStreak = 0; // corrente de voltas seguidas dentro da janela de 45s
mundo.loopLastExitT = -1; // timestamp da ultima saida (janela da corrente)
mundo.loopGhostBest = null; // gravacao da melhor volta (amostras t,x,y,z,pitch)
mundo.loopGhostRec = null; // gravacao em andamento
mundo.loopGhostIdx = 0; // ponteiro de playback do ghost
export let loopGhostMesh = null; // malha translucida do fantasma
/* roll da camera no laco: alvo em y/z do vetor "cima" (eased, sem estalo) */
mundo.camUpY = 1; mundo.camUpZ = 0;
export const loopLapsEl = document.getElementById('loop-laps');
export const loopCoins = [];
export const LOOP_BEST_KEY = 'francos-repo-racer-loopbest';
const LOOP_GHOST_KEY = 'francos-repo-racer-loopghost'; // caminho do fantasma recorde
const loopBestEl = document.getElementById('loop-best');
export function updateLoopBestHud() {
  if (!loopBestEl) return;
  let b = 0;
  try { b = Number(localStorage.getItem(LOOP_BEST_KEY) || 0); } catch (e) { b = 0; }
  loopBestEl.textContent = b > 0 ? b.toFixed(2) + 's' : '--';
}
updateLoopBestHud(); // mostra o recorde salvo ja na abertura
/* loadLoopGhost() so pode rodar depois (usa ensureLoopGhost/scene); chamado
   no fim do setup, apos a cena existir. */
/* Ghost da melhor volta (#4): um clone translucido do carro que refez o
   caminho gravado. Criado sob demanda (a primeira so gravar uma volta). */
export function ensureLoopGhost() {
  if (loopGhostMesh) return loopGhostMesh;
  const mat = new THREE.MeshBasicMaterial({
    color: 0x7ef0ff, transparent: true, opacity: 0.28, depthWrite: false,
    toneMapped: false, wireframe: false
  });
  const g = new THREE.Group();
  const box = new THREE.Mesh(new RoundedBoxGeometry(1.9, 0.5, 3.9, 3, 0.14), mat);
  box.position.y = 0.62;
  g.add(box);
  const cab = new THREE.Mesh(new RoundedBoxGeometry(1.5, 0.5, 1.95, 3, 0.16), mat);
  cab.position.set(0, 1.1, -0.18);
  g.add(cab);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(1.96, 1.66, 3.96),
    new THREE.MeshBasicMaterial({ color: 0x7ef0ff, transparent: true, opacity: 0.1, depthWrite: false, toneMapped: false, wireframe: true }));
  edge.position.y = 0.8;
  g.add(edge);
  g.visible = false;
  scene.add(g);
  loopGhostMesh = g;
  return g;
}
/* Ghost persistente: o recorde de TEMPO ja ficava no localStorage; agora o
   CAMINHO vai junto (quantizado: ~1 amostra a cada 3 frames, 1 casa decimal
   nas posicoes, 2 no pitch — uma volta de ~2 s cabe em ~6 KB, longe do teto
   de 5 MB). Na abertura, se o tempo salvo e o caminho baterem, o fantasma
   volta a existir sem precisar refazer a volta. */
export function saveLoopGhost() {
  if (!mundo.loopGhostBest || !mundo.loopGhostBest.s || !mundo.loopGhostBest.s.length) return;
  try {
    const q = [];
    const s = mundo.loopGhostBest.s;
    for (let i = 0; i < s.length; i += 3) {
      const a = s[i];
      q.push([+a[0].toFixed(2), +a[1].toFixed(1), +a[2].toFixed(1), +a[3].toFixed(1), +a[4].toFixed(2)]);
    }
    if ((s.length - 1) % 3 !== 0) {
      const a = s[s.length - 1];
      q.push([+a[0].toFixed(2), +a[1].toFixed(1), +a[2].toFixed(1), +a[3].toFixed(1), +a[4].toFixed(2)]);
    }
    localStorage.setItem(LOOP_GHOST_KEY, JSON.stringify({ t: mundo.loopGhostBest.t, s: q }));
  } catch (e) { /* storage cheio/bloqueado: o ghost segue so na sessao */ }
}
export function loadLoopGhost() {
  let raw = null, b = 0;
  try {
    raw = localStorage.getItem(LOOP_GHOST_KEY);
    b = Number(localStorage.getItem(LOOP_BEST_KEY) || 0);
  } catch (e) { return; }
  if (!raw || !(b > 0)) return;
  try {
    const g = JSON.parse(raw);
    if (!g || !Array.isArray(g.s) || g.s.length < 8) return;
    // o caminho so vale se for do recorde atual (evita fantasma de outra era)
    if (Math.abs(g.t - b) > 0.005) return;
    mundo.loopGhostBest = { t: g.t, s: g.s };
    ensureLoopGhost();
  } catch (e) { /* json corrompido: ignora */ }
}
/* --- LOOPING estilo Hot Wheels ---
   Pista de ENTRADA com guard-rails e boost pads que garantem a velocidade
   minima, tubo circular com CASCA SOLIDA (quem vai devagar bate e e jogado
   de volta — ninguem atravessa a estrutura), e boca de SAIDA com portal
   neon. Entrada pelo sul, saida pelo norte. */
export const LOOP = { x: 36, z: 36, R: 11, W: 9 };
// deck de entrada e altura (escopo do modulo: a fisica do update usa deckH).
// z0/z1 sao RELATIVOS a LOOP.z: deckH(dz) espera dz = z - LOOP.z
const LOOP_DECK = { z0: -21, z1: -5.5, h: 1.47 };
/* Boca do tubo (a "janela" por onde a pista passa) e o angulo dela no laco.
   O passeio comeca e termina EXATAMENTE aqui: antes ele comecava em a=0 (ponto
   mais baixo) e o carro dava um teleporte de ~6u na entrada e outro na saida. */
export const LOOP_MOUTH = LOOP_DECK.z1 * -1; // 5.5
const LOOP_A_MOUTH = Math.asin(LOOP_MOUTH / LOOP.R); // ~0.524 rad (30 graus)
export const LOOP_A_EXIT = Math.PI * 2 + LOOP_A_MOUTH; // volta completa + boca norte
/* --- deck com TRANSICAO TANGENTE (backlog #1) ---
   A reta pura chegava na boca com +5,4° enquanto a tigela do tubo continua com
   -30°: uma quina de 35° que o blend do chassi so disfarcava. Agora os ultimos
   2,5m viram uma Hermite cubica com slope casada nos dois lados — a pista chega
   na boca exatamente com a tangente do tubo (C¹): sem cotovelada nenhuma. */
const deckLin = (dz) => LOOP_DECK.h * ((dz - LOOP_DECK.z0) / (LOOP_DECK.z1 - LOOP_DECK.z0));
const DECK_T0 = -8;                    // onde a reta vira curva (2,5m de transicao)
const DECK_M = LOOP_DECK.h / (LOOP_DECK.z1 - LOOP_DECK.z0); // +0,0948 slope da reta
const DECK_M1 = -Math.tan(LOOP_A_MOUTH);                    // -0,577 = tangente da tigela
export const deckH = (dz) => {
  if (dz <= DECK_T0) return deckLin(dz);
  const H = LOOP_DECK.z1 - DECK_T0; // 2.5
  const u = clamp((dz - DECK_T0) / H, 0, 1);
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * deckLin(DECK_T0) + (u3 - 2 * u2 + u) * H * DECK_M
    + (-2 * u3 + 3 * u2) * LOOP_DECK.h + (u3 - u2) * H * DECK_M1;
};
// slope local da pista (setas/faixas/rails acompanham a curva, nao a reta)
const deckSlope = (dz) => {
  if (dz <= DECK_T0) return DECK_M;
  const H = LOOP_DECK.z1 - DECK_T0, u = clamp((dz - DECK_T0) / H, 0, 1);
  const u2 = u * u;
  return ((6 * u2 - 6 * u) * deckLin(DECK_T0) + (3 * u2 - 4 * u + 1) * H * DECK_M
    + (-6 * u2 + 6 * u) * LOOP_DECK.h + (3 * u2 - 2 * u) * H * DECK_M1) / H;
};
// velocidade minima fisica do laco (energia para chegar ao topo, folga de 2%)
export const LOOP_NEED_V = Math.sqrt(2 * 26 * (2 * LOOP.R)) * 0.98;
// normaliza um angulo para [-pi, pi] (evita "piro" no blend do chassi)
export const wrapPi = (a) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;
export let loopBoostPads;
{
  const cy = LOOP.R; // centro do laco: o ponto de baixo encosta no chao (y=0)
  /* Textura do laço: o CanvasTexture tem x = DIRECAO DA VOLTA (u) e y =
     LARGURA DA PISTA (v, 9m). Antes eram 40 travessas quase pretas (#141c2c)
     em volta do tubo — de dentro pareciam "listras pretas" e de fora ficavam
     visíveis na casca. Agora e asfalto com faixa central tracejada e linhas
     de borda claras: pista de corrida, nao tabuleiro de xadrez. */
  const stripes = document.createElement('canvas');
  stripes.width = 256; stripes.height = 160;
  const sctx = stripes.getContext('2d');
  const grad = sctx.createLinearGradient(0, 0, 0, 160);
  grad.addColorStop(0, '#2a3650');
  grad.addColorStop(1, '#1b2436');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 256, 160);
  // costuras transversais discretas (asfalto, nao listra)
  sctx.fillStyle = 'rgba(0,0,0,0.16)';
  for (let i = 0; i < 8; i++) sctx.fillRect(i * 32, 0, 2, 160);
  // linhas de borda da pista (claras, quase emissivas)
  sctx.fillStyle = '#dfe9f5';
  sctx.fillRect(0, 14, 256, 7);
  sctx.fillRect(0, 139, 256, 7);
  // faixa central tracejada
  sctx.fillStyle = '#ffc23a';
  for (let i = 0; i < 4; i++) sctx.fillRect(i * 64 + 10, 76, 44, 9);
  const stripeTex = new THREE.CanvasTexture(stripes);
  stripeTex.colorSpace = THREE.SRGBColorSpace;
  stripeTex.wrapS = stripeTex.wrapT = THREE.RepeatWrapping;
  stripeTex.repeat.set(6, 1);
  stripeTex.anisotropy = 8;

  // faixas viram emissiveMap: o tubo brilha por si mesmo (a textura acende).
  // polygonOffset evita o z-fighting do fundo do tubo com o chao (os dois ficam
  // em y=0, onde o laco encosta no piso)
  // BackSide: a face listrada e o PISO do laco (o carro roda nela por dentro).
  // De fora quem manda e a casca solida criada mais abaixo.
  const tubeMat = new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.62, metalness: 0.22, emissiveMap: stripeTex, emissive: 0xffffff, emissiveIntensity: 0.45, envMapIntensity: 0.9, side: THREE.BackSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  /* O tubo é uma calota com DUAS JANELAS: o arco superior (de boca a boca)
     + a "tigela" do fundo onde o piso toca o chao. As janelas inferiores sao
     exatamente por onde a pista de ENTRADA (sul) e a de SAIDA (norte)
     atravessam — igual ao brinquedo, a pista passa por dentro do laco. */
  const arcGeo = (start, len) => {
    const g = new THREE.CylinderGeometry(LOOP.R, LOOP.R, LOOP.W, 44, 1, true, start, len);
    g.rotateZ(Math.PI / 2); // eixo do tubo no eixo X do mundo
    return g;
  };
  const tubeTop = new THREE.Mesh(arcGeo(0, Math.PI), tubeMat); // arco superior
  const tubeBowl = new THREE.Mesh(arcGeo(Math.PI * 4 / 3, Math.PI / 3), tubeMat); // tigela do fundo
  for (const t of [tubeTop, tubeBowl]) {
    t.position.set(LOOP.x, cy, LOOP.z);
    t.castShadow = true;
    t.receiveShadow = true;
    scene.add(t);
  }
  // bordas neon seguindo os mesmos arcos (nas bocas leste/oeste do tubo)
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0x00e5ff, emissive: 0x00e5ff, emissiveIntensity: 2.6, toneMapped: false });
  for (const side of [-1, 1]) {
    const topEdge = new THREE.Mesh(new THREE.TorusGeometry(LOOP.R, 0.18, 8, 48, Math.PI), edgeMat);
    topEdge.rotation.y = Math.PI / 2;
    topEdge.position.set(LOOP.x + side * (LOOP.W / 2), cy, LOOP.z);
    scene.add(topEdge);
    const bowlGeo = new THREE.TorusGeometry(LOOP.R, 0.18, 8, 20, Math.PI / 3);
    bowlGeo.rotateZ(Math.PI * 4 / 3);
    const bowlEdge = new THREE.Mesh(bowlGeo, edgeMat);
    bowlEdge.rotation.y = Math.PI / 2;
    bowlEdge.position.set(LOOP.x + side * (LOOP.W / 2), cy, LOOP.z);
    scene.add(bowlEdge);
  }

  // pilares de apoio: 3 colunas finas do centro ate o chao + bases com luz
  const pilarMat = new THREE.MeshStandardMaterial({ color: 0x1a2230, roughness: 0.6, metalness: 0.6 });
  for (let k = 0; k < 3; k++) {
    const a = -Math.PI / 2 + (k - 1) * 1.1; // evita o ponto de entrada (sul)
    const px = LOOP.x + Math.cos(a) * LOOP.R * 0.55;
    const pz = LOOP.z + Math.sin(a) * LOOP.R * 0.55;
    const py = cy + Math.sin(a) * LOOP.R * 0.55;
    const hgt = Math.max(0.6, py);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.5, hgt, 10), pilarMat);
    pillar.position.set(px, hgt / 2, pz);
    scene.add(pillar);
    const base = new THREE.Mesh(unitBoxGeo, neonMats[2]);
    base.scale.set(1.6, 0.18, 1.6);
    base.position.set(px, 0.09, pz);
    scene.add(base);
  }

  // setas no chao da pista de entrada (altura acompanha o deck)
  const arrowMat = new THREE.MeshBasicMaterial({ color: 0xffb300, toneMapped: false, transparent: true, opacity: 0.85 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0xff8c1a, roughness: 0.5, metalness: 0.4, emissive: 0xff8c1a, emissiveIntensity: 0.55 });
  /* --- CASCA EXTERNA + PAREDES INTERNAS -------------------------------
     O tubo JA e a parede (o carro roda na face interna). Mas faltava tudo
     que faz "parede" existir na tela: casca solida por fora (sem ela via-se
     a textura listrada do lado de fora — as "linhas pretas"), guard-rails
     nas duas arestas e fita de luz neon rente a elas. Agora, de dentro, o
     laco tem trilho dos dois lados; de fora, e um tubo fechado. */
  const shellMat = new THREE.MeshStandardMaterial({ color: 0x111c2c, roughness: 0.36, metalness: 0.74, envMapIntensity: 1.15 });
  const stripMat = new THREE.MeshStandardMaterial({ color: 0xbff6ff, emissive: 0x35e0ff, emissiveIntensity: 2.4, toneMapped: false });
  {
    // casca: mesmos arcos (arco superior + tigela), 0,45m maior e 0,6m mais larga
    const shellArc = (start, len) => {
      const g = new THREE.CylinderGeometry(LOOP.R + 0.45, LOOP.R + 0.45, LOOP.W + 0.6, 44, 1, true, start, len);
      g.rotateZ(Math.PI / 2);
      return g;
    };
    for (const g of [new THREE.Mesh(shellArc(0, Math.PI), shellMat), new THREE.Mesh(shellArc(Math.PI * 4 / 3, Math.PI / 3), shellMat)]) {
      g.position.set(LOOP.x, cy, LOOP.z);
      g.castShadow = true;
      g.receiveShadow = true;
      scene.add(g);
    }
    // guard-rails (raio MENOR = "para cima" de dentro do tubo) + fita de luz
    const bowlShift = Math.PI * 4 / 3;
    const railTop = new THREE.TorusGeometry(LOOP.R - 0.62, 0.09, 6, 56, Math.PI);
    const railBowl = new THREE.TorusGeometry(LOOP.R - 0.62, 0.09, 6, 22, Math.PI / 3);
    railBowl.rotateZ(bowlShift);
    const stripTop = new THREE.TorusGeometry(LOOP.R - 1.45, 0.06, 5, 56, Math.PI);
    const stripBowl = new THREE.TorusGeometry(LOOP.R - 1.45, 0.06, 5, 22, Math.PI / 3);
    stripBowl.rotateZ(bowlShift);
    for (const sx of [-1, 1]) {
      for (const [g, mat] of [[railTop, railMat], [railBowl, railMat], [stripTop, stripMat], [stripBowl, stripMat]]) {
        const m = new THREE.Mesh(g, mat);
        m.rotation.y = Math.PI / 2;
        m.position.set(LOOP.x + sx * (LOOP.W / 2 - (mat === railMat ? 0.22 : 0.5)), cy, LOOP.z);
        scene.add(m);
      }
    }
  }
  for (let k = 0; k < 3; k++) {
    const az = LOOP.z - 9 - k * 4;
    const arr = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.6, 3), arrowMat);
    arr.rotation.x = Math.PI / 2;
    arr.rotation.z = Math.PI;
    arr.position.set(LOOP.x, deckH(az - LOOP.z) + 0.06, az);
    scene.add(arr);
  }

  /* Perfis do deck: o MESH precisa seguir o MESMO deckH da fisica (com a
     transicao tangente), senao o carro "voa" perto da boca. A forma e um
     perfil fechado: base reta no chao + topo amostrado de deckH(dz). */
  const loopDeckShape = () => {
    const L = LOOP_DECK.z1 - LOOP_DECK.z0; // 15.5
    const base = L / 2 + 5.5;              // 13.25 (dz = localX - base)
    const sh = new THREE.Shape();
    sh.moveTo(-L / 2, 0);
    sh.lineTo(L / 2, 0);
    sh.lineTo(L / 2, deckH(-5.5)); // boca = 1.47
    const N = 48;
    for (let i = N - 1; i >= 0; i--) {
      const lx = -L / 2 + (L * i) / N;
      sh.lineTo(lx, deckH(lx - base));
    }
    sh.closePath();
    return sh;
  };
  // guard-rails segmentados: acompanham a curva do deck (uma pecã reta
  // sumiria na subida e sairia voando na transicao)
  const addLoopDeckRails = (dir) => { // +1 = deck sul (entrada), -1 = norte (saida)
    const L = LOOP_DECK.z1 - LOOP_DECK.z0;
    const base = L / 2 + 5.5;
    const SEG = 16;
    for (const sx of [-1, 1]) {
      for (let i = 0; i < SEG; i++) {
        const l0 = -L / 2 + (L * i) / SEG, l1 = -L / 2 + (L * (i + 1)) / SEG;
        const zm = (l0 + l1) / 2;
        const h0 = deckH(l0 - base), h1 = deckH(l1 - base);
        const seg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.5, Math.hypot(l1 - l0, h1 - h0)), railMat);
        seg.position.set(LOOP.x + sx * ((LOOP.W - 1) / 2 + 0.08), (h0 + h1) / 2 + 0.22, LOOP.z + dir * (zm - base));
        seg.rotation.x = -dir * Math.atan2(h1 - h0, l1 - l0);
        seg.castShadow = true;
        scene.add(seg);
      }
    }
  };

  /* --- PISTA DE ENTRADA estilo Hot Wheels (ao sul, sobe ate a boca) ---
     O deck sobe ate 1.47 e entrega o carro DENTRO do tubo (na curva interna
     do laco); dai ele desce a curva ate o ponto mais baixo e entra no passeio
     com velocidade. Sem degraus, sem teleporte: pista continua de verdade. */
  {
    const rampLen = LOOP_DECK.z1 - LOOP_DECK.z0; // 15.5
    const deckGeo = new THREE.ExtrudeGeometry(loopDeckShape(), { depth: LOOP.W - 1, bevelEnabled: false });
    deckGeo.translate(0, 0, -(LOOP.W - 1) / 2);
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x151d2b, roughness: 0.42, metalness: 0.72, envMapIntensity: 1.0 });
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.position.set(LOOP.x, 0.01, LOOP.z - (rampLen / 2 + 5.5));
    deck.rotation.y = -Math.PI / 2; // face alta (local +x) aponta para o tubo (+z)
    deck.castShadow = true;
    deck.receiveShadow = true;
    scene.add(deck);
    addLoopDeckRails(+1); // guard-rails laranja seguindo a CURVA da subida
    // faixas amarelas do deck (seguem a altura da rampa)
    for (let k = 0; k < 4; k++) {
      const sz = LOOP.z - 19.5 - k * 3.7;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.02, 1.4), arrowMat);
      stripe.position.set(LOOP.x, deckH(sz - LOOP.z) + 0.03, sz);
      scene.add(stripe);
    }
  }

  /* --- PISTA DE SAIDA (norte): espelho da entrada — quem completa o laco no
     ponto mais baixo continua para o norte e desce aqui de volta a rua ---
     Mesma curva (deckH espelhada): a saida tambem sai da boca na tangente
     (+30°), sobe um leve lombada e mergulha na rua sem quina. */
  {
    const rampLen = LOOP_DECK.z1 - LOOP_DECK.z0;
    const deckGeo = new THREE.ExtrudeGeometry(loopDeckShape(), { depth: LOOP.W - 1, bevelEnabled: false });
    deckGeo.translate(0, 0, -(LOOP.W - 1) / 2);
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x151d2b, roughness: 0.42, metalness: 0.72, envMapIntensity: 1.0 });
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.position.set(LOOP.x, 0.01, LOOP.z + (rampLen / 2 + 5.5));
    deck.rotation.y = Math.PI / 2; // face alta (local +x) aponta para o tubo (-z)
    deck.castShadow = true;
    deck.receiveShadow = true;
    scene.add(deck);
    addLoopDeckRails(-1);
    for (let k = 0; k < 4; k++) {
      const sz = LOOP.z + 19.5 + k * 3.7;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.02, 1.4), arrowMat);
      stripe.position.set(LOOP.x, deckH(-(sz - LOOP.z)) + 0.03, sz);
      scene.add(stripe);
    }
  }

  // portais de ENTRADA/SAIDA: marcam as janelas do tubo por onde a pista passa.
  // O portal SUL e o "semaforo" do laco: verde quando a velocidade ja da pra
  // completar a volta, vermelho quando falta (feedback de gameplay).
  {
    const portalGeo = new THREE.BoxGeometry(0.22, 3.6, 0.22);
    const beamGeo = new THREE.BoxGeometry(LOOP.W + 0.8, 0.26, 0.26);
    loopGateMat = new THREE.MeshStandardMaterial({ color: 0xff8c1a, roughness: 0.5, metalness: 0.4, emissive: 0xff8c1a, emissiveIntensity: 0.55 });
    for (const sgn of [-1, 1]) {
      const zz = LOOP.z + sgn * LOOP_MOUTH;
      const mat = sgn < 0 ? loopGateMat : railMat;
      for (const sx of [-1, 1]) {
        const post = new THREE.Mesh(portalGeo, mat);
        post.position.set(LOOP.x + sx * (LOOP.W / 2 + 0.1), 1.8, zz);
        post.castShadow = true;
        scene.add(post);
      }
      const beam = new THREE.Mesh(beamGeo, mat);
      beam.position.set(LOOP.x, 3.55, zz);
      scene.add(beam);
    }
  }
  // letreiros ENTRADA (sul) e SAIDA (norte) em pylons neon
  const makeLoopSign = (txt, colorHex, zz, flip) => {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 64;
    const cx = cv.getContext('2d');
    cx.fillStyle = 'rgba(8,12,22,0.92)';
    cx.fillRect(0, 0, 256, 64);
    cx.strokeStyle = '#' + colorHex.toString(16).padStart(6, '0');
    cx.lineWidth = 4;
    cx.strokeRect(4, 4, 248, 56);
    cx.fillStyle = '#' + colorHex.toString(16).padStart(6, '0');
    cx.textAlign = 'center';
    cx.textBaseline = 'middle';
    const signLines = String(txt).split('\n');
    if (signLines.length > 1) {
      cx.font = 'bold 30px "Segoe UI", Arial, sans-serif';
      cx.fillText(signLines[0], 128, 22);
      cx.font = 'bold 21px "Segoe UI", Arial, sans-serif';
      cx.fillText(signLines[1], 128, 46);
    } else {
      cx.font = 'bold 40px "Segoe UI", Arial, sans-serif';
      cx.fillText(signLines[0], 128, 35);
    }
    const signTex = new THREE.CanvasTexture(cv);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const sm = new THREE.MeshBasicMaterial({ map: signTex, transparent: true, toneMapped: false, side: THREE.DoubleSide });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.8), sm);
    sign.position.set(LOOP.x, 4.3, zz);
    // o plano nasce olhando para +z (norte); como todo mundo trafega para o
    // norte aqui, as DUAS placas precisam girar (ficar de frente para o sul)
    // para serem lidas por quem se aproxima — sem o giro o motorista vê o
    // verso espelhado através do material DoubleSide (bug flagrado no preview)
    if (flip) sign.rotation.y = Math.PI;
    scene.add(sign);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 4.3, 8), pilarMat || new THREE.MeshStandardMaterial({ color: 0x1a2230 }));
    post.position.set(LOOP.x + 2.8, 2.15, zz + 0.3);
    scene.add(post);
    const post2 = post.clone();
    post2.position.x = LOOP.x - 2.8;
    scene.add(post2);
  };
  makeLoopSign('ENTRADA\nMIN ' + Math.round(LOOP_NEED_V * 4) + ' KM/H', 0xffb300, LOOP.z - 24.5, true);
  makeLoopSign('SAIDA', 0x39ff88, LOOP.z + 21.5, true);
  // boost pads na pista de entrada: garantem a velocidade minima do laco
  loopBoostPads = [
    { dz: -18.5, used: 0 },
    { dz: -13, used: 0 }
  ];
  const padPulse = [];
  const padGeo = new THREE.PlaneGeometry(LOOP.W - 2.2, 3.2);
  const padTint = makeRadialTexture('rgba(120,240,255,0.85)', 'rgba(0,180,255,0.4)', 'rgba(0,60,120,0)');
  for (const pad of loopBoostPads) {
    const padMesh = new THREE.Mesh(padGeo, new THREE.MeshBasicMaterial({
      map: padTint, color: 0x00e5ff, toneMapped: false, transparent: true,
      opacity: 0.5, depthWrite: false, side: THREE.DoubleSide
    }));
    padMesh.rotation.x = -Math.PI / 2 + Math.atan2(LOOP_DECK.h, LOOP_DECK.z1 - LOOP_DECK.z0);
    padMesh.position.set(LOOP.x, deckH(pad.dz) + 0.05, LOOP.z + pad.dz);
    padMesh.renderOrder = 2;
    scene.add(padMesh);
    pad.mesh = padMesh;
    padPulse.push(pad);
  }

  /* --- CENARIO em volta do looping (estatico, custo zero em runtime):
     faixa de pedestre na rua sul, lampadas nos cantos, muros baixos nos
     quarteiroes vizinhos e lixeiras no beco — o landmark ganha contexto de
     cidade em vez de flutuar num vazio. --- */
  {
    const crossMat = new THREE.MeshBasicMaterial({ color: 0xe8f2ff, transparent: true, opacity: 0.32, toneMapped: false, depthWrite: false });
    for (let k = 0; k < 7; k++) {
      // faixa de pedestre da rua sul, de guia a guia (a pista tem 12 de largura)
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 11.5), crossMat);
      bar.rotation.x = -Math.PI / 2;
      bar.position.set(LOOP.x - 6.3 + k * 2.1, 0.03, LOOP.z - 36);
      bar.renderOrder = 1;
      scene.add(bar);
    }
    const sideMat = new THREE.MeshStandardMaterial({ color: 0x141c2a, roughness: 0.8, metalness: 0.2 });
    for (const sx of [-1, 1]) {
      // muro alinhado ao corredor do laco: comeca na guia da rua (z = 6) e vai
      // ate a altura da boca — antes ele atravessava a rua sul inteira
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.5, 26), sideMat);
      wall.position.set(LOOP.x + sx * 7.4, 0.75, LOOP.z - 17);
      wall.castShadow = true;
      scene.add(wall);
      const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 5.6, 8), poleMat);
      lampPost.position.set(LOOP.x + sx * 6.9, 2.8, LOOP.z - 27);
      lampPost.castShadow = true;
      scene.add(lampPost);
      const lampHead = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 10), lampMat);
      lampHead.position.set(LOOP.x + sx * 6.6, 5.7, LOOP.z - 27);
      scene.add(lampHead);
    }
    const lidMat = new THREE.MeshStandardMaterial({ color: 0x27405a, roughness: 0.5, metalness: 0.7 });
    const trashMat = new THREE.MeshStandardMaterial({ color: 0x1a2230, roughness: 0.75, metalness: 0.4 });
    for (let k = 0; k < 3; k++) {
      // lixeiras no comeco do corredor (fora da pista: antes caíam no meio da rua)
      const tx = LOOP.x + (k - 1) * 3.1 + 0.5, tz = LOOP.z - 25 + (k % 2) * 1.3;
      const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.46, 1.15, 10), trashMat);
      bin.position.set(tx, 0.58, tz);
      bin.castShadow = true;
      scene.add(bin);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.1, 10), lidMat);
      lid.position.set(tx, 1.18, tz);
      scene.add(lid);
    }
    // luz orbitando o laco: a estrutura ganha brilho proprio, sempre de lado
    const loopSpot = new THREE.PointLight(0x00e5ff, 90, 55, 2);
    loopSpot.position.set(LOOP.x, LOOP.R + 6, LOOP.z);
    scene.add(loopSpot);
    if (!LOW_END) {
      const halo = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 10), new THREE.MeshBasicMaterial({ color: 0xbff4ff, toneMapped: false }));
      scene.add(halo);
      loopSpot.userData.halo = halo;
    }
    loopSpot.userData.pulse = padPulse;
    loopLight = loopSpot;
  }

  // piso do corredor do looping: a curva INTERNA do tubo onde ele encosta no
  // chao (|dz| <= 5.5) + deck de ENTRADA (sul) + rampa de SAIDA (norte).
  // Fora disso o chao ignora o tubo (da pra passar por BAIXO do arco)
  loopGround = (x, z) => {
    if (Math.abs(x - LOOP.x) > LOOP.W / 2) return -1;
    const dzz = z - LOOP.z;
    const onDeck = Math.abs(x - LOOP.x) <= (LOOP.W - 1) / 2;
    let h = -1;
    // tigela do fundo: a curva interna do tubo — continua o deck na boca
    // (1.47 em |dz|=LOOP_MOUTH) e mergulha ate 0 no centro. E o trilho do passeio
    if (Math.abs(dzz) <= LOOP_MOUTH) h = LOOP.R - Math.sqrt(LOOP.R * LOOP.R - dzz * dzz);
    if (dzz >= LOOP_DECK.z0 && dzz <= LOOP_DECK.z1 && onDeck) {
      h = Math.max(h, deckH(dzz));
    }
    if (dzz >= LOOP_MOUTH && dzz <= -LOOP_DECK.z0 && onDeck) {
      h = Math.max(h, deckH(-dzz)); // rampa de saida: espelho da entrada
    }
    return h;
  };
  // coletaveis DENTRO do laco: 8 orbes no mesmo caminho do passeio — valer
  // +200 cada obriga a entrar no tubo so pra faze-los
  const coinMat = new THREE.MeshBasicMaterial({ color: 0xffd54f, toneMapped: false });
  const coinGeo = new THREE.TorusGeometry(0.55, 0.17, 8, 20);
  for (let k = 0; k < 8; k++) {
    const A = (k / 8) * Math.PI * 2;
    const coin = new THREE.Mesh(coinGeo, coinMat);
    coin.position.set(LOOP.x, LOOP.R - Math.cos(A) * LOOP.R - 0.9, LOOP.z + Math.sin(A) * LOOP.R);
    coin.rotation.y = Math.PI / 2;
    scene.add(coin);
    loopCoins.push({ mesh: coin, a: A, taken: false, respawn: 0 });
  }
  mundo.loopLaps = 0;
}
