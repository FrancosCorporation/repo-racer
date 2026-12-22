/* Estados do jogo, direção de câmera, qualidade automática e laço principal. */
import * as THREE from 'three/webgpu';
import { renderer, scene, camera, defineHora, iniciaReflexos, sombraEm, luzDir, solLuz, U } from './luz.js';
import { L, ponto, fracao } from './pista.js';
import { altura } from './terreno.js';
import { cartazes, atualizaBlocos, animaCenario, alcance, farol } from './cenario.js';
import { CARS, DEBUG, FRACO, CALMO, VOLTAS } from './config.js';
import { E, leEntrada, aoApertar, teclas } from './entrada.js';
import { carros, eu, preparaGrade, passo, classifica, coloca, evento } from './corrida.js';
import { animaEfeitos, desenha, montaImagem, fogos } from './efeitos.js';
import * as som from './som.js';
import * as ui from './interface.js';

let estado = 'menu', t = 0, tempo = 0, tremor = 0, melhor = 0, novo = false, modoCam = 0, ord = [], fogT = 0, hora = 0;

/* --- qualidade: começa no palpite e se ajusta ao que a máquina entrega --- */
const NIV = [ // [pós, sombra, alcance, escala máx. de pixel]
  [0, 1024, .5, .8], [1, 1024, .7, 1], [1, 2048, .9, 1.25], [2, 4096, 1, 1.5]];
let niv = FRACO ? 1 : 2, esc = 1, alc = 1, calmo = 0, teto = 3, tela = 1 / 60, qAntes = 0;
const am = [];
function qualidade(n) {
  niv = n; const [pos, sm, al, dpr] = NIV[n]; montaImagem(pos); alcance.k = alc = al; qAntes = 0;
  if (solLuz.shadow.mapSize.x !== sm) { solLuz.shadow.mapSize.setScalar(sm); solLuz.shadow.map?.dispose(); solLuz.shadow.map = null; }
  esc = Math.min(devicePixelRatio, dpr); tamanho();
}
function tamanho() { renderer.setPixelRatio(esc); renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', tamanho);
/* Usa a mediana, para um engasgo isolado não derrubar a imagem. Se baixar a
   resolução não ajuda, o limite é o processador: devolve a nitidez e encurta o alcance. */
function mede(dt) {
  if (dt > .25 || document.hidden) return; am.push(dt); if (am.length < 60) return;
  const q = am.sort((a, b) => a - b)[30]; am.length = 0; const min = Math.min(devicePixelRatio, NIV[niv][3]);
  if (q < tela) tela = Math.max(1 / 165, q); // taxa do monitor: mira acima de 60 quando dá
  if (q > 1 / 52) {
    calmo = 0;
    if (qAntes && q > qAntes * .94) { qAntes = 0; if (esc < min) { esc = min; tamanho(); } if (alc > .4) alcance.k = alc = Math.max(.4, alc * .8); else if (niv > 0) { teto = niv - 1; qualidade(teto); } }
    else if (alc <= .4 || esc > min * .7) { qAntes = q; esc = Math.max(min * .5, esc * .85); tamanho(); }
    else if (niv > 0) { teto = niv - 1; qualidade(teto); }
  } else {
    qAntes = 0;
    if (q < tela * 1.08 && q < 1 / 57 && ++calmo > 5) { calmo = 0; if (esc < min * .99) { esc = Math.min(min, esc * 1.12); tamanho(); } else if (alc < NIV[niv][2]) alcance.k = alc = Math.min(NIV[niv][2], alc * 1.15); else if (niv < teto && estado === 'menu') qualidade(niv + 1); }
  }
}

/* --- câmera --- */
const cp = new THREE.Vector3(), ca = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), o = {}; let rumo = 0, fov = 58;
const chao = (x, z) => Math.max(1.2, altura(x, z));
function fovEm(f, k = 1) { fov += (f - fov) * k; if (Math.abs(camera.fov - fov) > .01) { camera.fov = fov; camera.updateProjectionMatrix(); } }
function persegue(dt, corta) {
  const alvo = Math.atan2(eu.fx, eu.fz) - eu.slip * .45; let d = Math.atan2(Math.sin(alvo - rumo), Math.cos(alvo - rumo)); rumo += d * (corta ? 1 : 1 - Math.exp(-dt * 7.5));
  const v = eu.v / 75, s = Math.sin(rumo), c = Math.cos(rumo);
  if (modoCam === 2) { camera.position.set(eu.x + eu.fx * .35, eu.y + 1.12, eu.z + eu.fz * .35); ca.set(eu.x + eu.fx * 20, eu.y + .7 + ponto(eu.s, 0, o).ty * 20, eu.z + eu.fz * 20); eu.carro.g.visible = false; }
  else {
    eu.carro.g.visible = true; const dist = (modoCam ? 4.6 : 6.1) + v * (modoCam ? .7 : 1.1) + (eu.usando ? .7 : 0), alt = modoCam ? 1.35 : 1.95;
    v1.set(eu.x - s * dist, eu.y + alt, eu.z - c * dist); if (corta) cp.copy(v1);
    // horizontal colada ao carro, vertical amortecida: sente o relevo sem enjoar
    cp.x = v1.x; cp.z = v1.z; cp.y += (v1.y - cp.y) * (1 - Math.exp(-dt * 11)); camera.position.copy(cp);
    ca.set(eu.x + s * 9, eu.y + 1.05 + ponto(eu.s + 12, 0, o).y * .35 - eu.y * .35, eu.z + c * 9);
  }
  if (!CALMO) { tremor = Math.max(0, tremor - dt * 2.4); const k = tremor * tremor * .3 + Math.max(0, v - .85) * .012; camera.position.x += (Math.random() - .5) * k; camera.position.y += (Math.random() - .5) * k; }
  camera.up.set(0, 1, 0); camera.lookAt(ca); if (!CALMO) camera.rotateZ(-eu.slip * .07 - eu.st * .012 * v);
  fovEm((modoCam === 2 ? 68 : 56) + v * 15 + (eu.usando ? 9 : 0), corta ? 1 : 1 - Math.exp(-dt * 4));
}
const suave = (x) => x * x * (3 - 2 * x);
const planos = [ // abertura: [duração, posição e alvo em função de k]
  [3, (k) => { const f = farol.position, a = 2.5 + k * .55; camera.position.set(f.x + Math.cos(a) * -92, f.y + 34 - k * 9, f.z + Math.sin(a) * 92); ca.set(f.x - 40, f.y + 12, f.z - 10); fovEm(46); }],
  [2.6, (k) => { ponto(70 - k * 26, 6.2 - k * 1.2, o); camera.position.set(o.x, o.y + .55, o.z); ponto(-18, 0, o); ca.set(o.x, o.y + 1.2, o.z); fovEm(34); }],
  [2.6, (k) => { const s = -4 - 66 * suave(k); ponto(s, -6.9, o); camera.position.set(o.x, o.y + 1.25, o.z); ponto(s - 9, 1.5, o); ca.set(o.x, o.y + .55, o.z); fovEm(44); }]];
let pl = 0, tp = 0;
function abertura(dt) {
  tp += dt; if (tp > planos[pl][0]) { tp = 0; if (++pl >= planos.length) { largada(); return; } }
  planos[pl][1](tp / planos[pl][0]); camera.up.set(0, 1, 0); camera.position.y = Math.max(camera.position.y, chao(camera.position.x, camera.position.z) + .45); camera.lookAt(ca);
}
function orbita(vel, dist, alt, f, lado = 0, giro = 3.75) {
  const a = t * vel + giro, x = eu.x + Math.sin(a) * dist, z = eu.z + Math.cos(a) * dist; camera.position.set(x, eu.y + alt, z); camera.up.set(0, 1, 0);
  v2.set(eu.x - x, 0, eu.z - z).normalize(); ca.set(eu.x + v2.z * lado, eu.y + .62, eu.z - v2.x * lado); camera.lookAt(ca); fovEm(f);
}

/* --- estados --- */
function muda(e) { estado = e; t = 0; ui.tela(e === 'contagem' ? 'corrida' : e); }
function menu() {
  preparaGrade(CARS[ui.escolha.car], ui.escolha.nivel); for (const c of carros) if (!c.jog) c.carro.g.visible = false;
  eu.s = VITRINE; eu.l = 2.6; coloca(0, 0); hora = .12; som.musica(1); ui.contagem(''); muda('menu');
}
const VITRINE = 338;
function comeca() {
  som.inicia(); som.musica(1); preparaGrade(CARS[ui.escolha.car], ui.escolha.nivel); tempo = 0; melhor = 0; novo = false; pl = tp = 0; hora = 0; tremor = 0; ord = [...carros]; ui.mostraRecorde();
  if (CALMO) largada(); else muda('abertura');
}
let nC = -1;
function largada() { muda('contagem'); nC = -1; persegue(0, true); }
ui.acao.correr = comeca; ui.acao.menu = menu; ui.acao.seguir = () => muda('corrida'); ui.acao.carro = menu;
aoApertar.push((c) => {
  if (estado === 'menu' && c === 'Enter') return comeca();
  if (estado === 'abertura' && ['Space', 'Enter', 'ArrowUp', 'KeyW'].includes(c)) return largada();
  if (c === 'KeyM') { som.silencia(!som.calado()); if (estado === 'corrida') ui.aviso(som.calado() ? 'Som desligado' : 'Som ligado'); }
  if (c === 'KeyC' && estado === 'corrida') { modoCam = (modoCam + 1) % 3; persegue(0, true); }
  if (c === 'Escape' || c === 'KeyP') { if (estado === 'corrida') muda('pausa'); else if (estado === 'pausa') muda('corrida'); }
  if (estado === 'fim' && c === 'Enter') comeca();
});
document.addEventListener('visibilitychange', () => { if (document.hidden && estado === 'corrida') muda('pausa'); });
evento.bate = (f) => { tremor = Math.min(1.3, tremor + f); som.pancada(f); };
evento.encosta = (f) => { tremor = Math.min(1, tremor + f * .6); som.pancada(f * .7); };
evento.passa = (c) => { if (c && estado === 'corrida') ui.aviso(`Passou ${c.nome}`); };
evento.drift = (d) => { if (d > 1.4) ui.aviso('Belo drift'); som.bipe(660, .12); };
evento.volta = (v, tv) => {
  if (v < 1) return; if (!melhor || tv < melhor) melhor = tv; const r = ui.recorde.le(); if (!DEBUG && (!r || tv < r)) { ui.recorde.grava(tv); novo = true; ui.mostraRecorde(); }
  som.sino(); if (v < VOLTAS) { ui.aviso(v === VOLTAS - 1 ? 'Última volta' : `Volta ${v}: ${ui.tempo(tv)}`); if (v === VOLTAS - 1) som.musica(3); }
};
const pj = new THREE.Vector3();
const projeta = (c) => { pj.set(c.x, c.y + 2, c.z).project(camera); return pj.z < 1 && Math.abs(pj.x) < 1.1 ? [(pj.x * .5 + .5) * innerWidth, (.5 - pj.y * .5) * innerHeight] : null; };

const FIXO = 1 / 120; let sobra = 0;
export function quadro(dt) {
  t += dt; const parado = estado === 'pausa'; let vel = 0;
  if (!parado) leEntrada();
  if (DEBUG && window.piloto) window.piloto(E, eu);
  if (estado === 'contagem') { const n = Math.floor(t / .95); if (n !== nC) { nC = n; ui.contagem(['3', '2', '1', 'Vai'][n] ?? ''); som.bipe(n < 3 ? 440 : 880, n < 3 ? .18 : .5); if (n === 3) { som.musica(2); muda('corrida'); setTimeout(() => ui.contagem(''), 900); } } }
  const anda = estado === 'corrida' || estado === 'chegada' || estado === 'fim' || estado === 'contagem';
  if (anda) {
    if (estado !== 'contagem') { const lento = estado === 'chegada' ? .45 : 1; sobra = Math.min(.1, sobra + dt * lento); while (sobra >= FIXO) { passo(E, FIXO, true); tempo += FIXO; sobra -= FIXO; ord = classifica(tempo); } }
    coloca(dt, U.noite.value);
    if (eu.fim && estado === 'corrida') { muda('chegada'); som.musica(1); }
  } else if (!parado) coloca(0, U.noite.value);
  if (estado === 'chegada' && t > 4.2) { ui.resultado(ord, eu, melhor, novo); muda('fim'); }
  // a hora acompanha o progresso do jogador na prova
  if (anda) hora += (Math.max(0, Math.min(2, eu.s / (L * VOLTAS) * 2.25)) - hora) * Math.min(1, dt * .8);
  defineHora(hora);
  if (estado === 'menu') orbita(.05, 6.6, 1.05, 40, innerWidth > 900 ? 1.2 : 0, .62); else if (estado === 'abertura') abertura(dt); else if (estado === 'chegada' || estado === 'fim') { eu.carro.g.visible = true; orbita(.22, 7.6, 1.5, 44, estado === 'fim' && innerWidth > 900 ? 2 : 0); } else if (!parado) { persegue(dt, false); vel = CALMO ? 0 : Math.max(0, eu.v / 75 - .45) * 1.3 + (eu.usando ? .8 : 0); }
  if (estado === 'chegada' || estado === 'fim') { fogT -= dt; if (fogT < 0) { fogT = .3 + Math.random() * .5; const s = eu.s + 60 + Math.random() * 90; ponto(s, (Math.random() - .3) * 130, o); fogos(o.x, o.y + 38 + Math.random() * 28, o.z); } }
  if (estado === 'corrida' || estado === 'contagem') ui.painel(eu, carros, tempo, projeta);
  const roda = estado === 'corrida' || estado === 'contagem' ? 1 : 0, ac = estado === 'contagem' ? .2 + E.acel * .8 : E.acel;
  som.motor(estado === 'contagem' ? E.acel * .11 : eu.v / 90, ac, eu.usando, roda); som.vento(roda * Math.min(1, eu.v / 85)); som.canta(roda * Math.min(1, Math.max(0, Math.abs(eu.slip) - .08) * 2.6) * Math.min(1, eu.v / 20));
  if (!parado) animaEfeitos(dt);
  sombraEm(eu.x + camera.getWorldDirection(v1).x * 45, eu.y, eu.z + v1.z * 45); camera.updateMatrixWorld();
  atualizaBlocos(camera); animaCenario(performance.now() / 1000); desenha(vel, U.sol.value);
}

/* --- partida --- */
try {
  document.getElementById('tela').replaceWith(renderer.domElement); renderer.domElement.id = 'tela';
  await Promise.all(['800 italic 40px Barlow', '500 40px Barlow', '700 italic 40px Barlow'].map((f) => document.fonts.load(f)));
  await renderer.init(); cartazes(); iniciaReflexos();
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.2;
  qualidade(niv); menu(); defineHora(hora);
  // desenha tudo uma vez, até o que está fora da tela: os shaders compilam agora, não na curva
  const cul = []; scene.traverse((o) => { if (o.frustumCulled) { cul.push(o); o.frustumCulled = false; } }); for (const c of carros) c.carro.g.visible = true; alcance.k = 99; quadro(0);
  for (const o of cul) o.frustumCulled = true; for (const c of carros) if (!c.jog) c.carro.g.visible = false; alcance.k = alc; quadro(0);
  let ult = performance.now();
  renderer.setAnimationLoop((n) => { const dt = Math.min(.05, Math.max(0, (n - ult) / 1000)); mede((n - ult) / 1000); ult = n; quadro(dt); });
  document.getElementById('carga')?.classList.add('foi'); window.pronto = true;
} catch (e) { console.error(e); const d = document.createElement('div'); d.id = 'erro'; d.textContent = 'O jogo não conseguiu abrir a placa de vídeo neste navegador. Tente atualizar o Chrome, Edge, Firefox ou Safari.'; document.body.append(d); }
if (DEBUG) window.t = { camera, renderer, scene, U, som, ui, L, fracao, comeca, menu, largada, muda, qualidade, eu: () => eu, carros, passo, classifica, E, info: () => ({ estado, niv, esc: +esc.toFixed(2), alc: +alc.toFixed(2), s: eu.s | 0, v: eu.v | 0, lugar: eu.lugar, volta: eu.volta, tempo: +tempo.toFixed(1), hora: +hora.toFixed(2), melhor }) };
