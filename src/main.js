/* Estados do jogo, direção de câmera, qualidade automática e laço principal. */
import * as THREE from 'three/webgpu';
import { renderer, scene, camera, defineHora, iniciaReflexos, sombraEm, luzDir, solLuz, U } from './luz.js';
import { at, pistas, costa, acessos } from './pista.js';
import { altura } from './terreno.js';
import { cartazes, atualizaBlocos, animaCenario, alcance, farol, fazLetreiros, obras, plantadas } from './cenario.js';
import { constroiCidade, constroiBarreiras, barreiras, mostraFachos, vagas, paredes, arvores, naParede } from './cidade.js';
import { CARS, CIDADE, DEBUG, FRACO, CALMO, REPOS } from './config.js';
import { andaGente, povo, criaGente } from './gente.js';
import { constroiPraia, animaPraia, soltos } from './praia.js';
import { E, leEntrada, aoApertar, dedo } from './entrada.js';
import { carros, eu, preparaGrade, passo, classifica, coloca, evento, posa } from './corrida.js';
import { entraLivre, saiLivre, passoLivre, atualiza, andaTrafego, criaTrafego, trafego, vaga, livreDePredio, saiDoMar, pisoLivre } from './livre.js';
import { estudio, lente, iniciaEstudio, mostraCarro, animaEstudio } from './estudio.js';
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
    if (q < tela * 1.08 && q < 1 / 57 && ++calmo > 5) { calmo = 0; if (esc < min * .99) { esc = Math.min(min, esc * 1.12); tamanho(); } else if (alc < NIV[niv][2]) alcance.k = alc = Math.min(NIV[niv][2], alc * 1.15); else if (niv < teto && (estado === 'menu' || estado === 'pausa')) qualidade(niv + 1); }
  }
}

/* --- câmera --- */
const cp = new THREE.Vector3(), ca = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), o = {}; let rumo = 0, fov = 58;
const chao = (x, z) => Math.max(1.2, altura(x, z));
function fovEm(f, k = 1) { if (camera.aspect < 1) f = Math.min(88, f * (1 + (1 - camera.aspect) * .55)); fov += (f - fov) * k; if (Math.abs(camera.fov - fov) > .01) { camera.fov = fov; camera.updateProjectionMatrix(); } }
function persegue(dt, corta) {
  const alvo = Math.atan2(eu.fx, eu.fz) - eu.slip * .45; let d = Math.atan2(Math.sin(alvo - rumo), Math.cos(alvo - rumo)); rumo += d * (corta ? 1 : 1 - Math.exp(-dt * 7.5));
  const v = Math.max(0, eu.v) / 75, s = Math.sin(rumo), c = Math.cos(rumo);
  if (modoCam === 2) { camera.position.set(eu.x + eu.fx * .35, eu.y + 1.12, eu.z + eu.fz * .35); ca.set(eu.x + eu.fx * 20, eu.y + .7 + eu.ty * 20, eu.z + eu.fz * 20); eu.carro.g.visible = false; }
  else {
    eu.carro.g.visible = true; let dist = (modoCam ? 4.6 : 6.1) + v * (modoCam ? .7 : 1.1) + (eu.usando ? .7 : 0), alt = modoCam ? 1.35 : 1.95;
    if (emLivre()) while (dist > 2.6 && !livreDePredio(eu.x - s * dist, eu.z - c * dist)) dist -= .3;
    v1.set(eu.x - s * dist, eu.y + alt, eu.z - c * dist); if (corta) cp.copy(v1);
    // horizontal colada ao carro, vertical amortecida: sente o relevo sem enjoar
    cp.x = v1.x; cp.z = v1.z; cp.y += (v1.y - cp.y) * (1 - Math.exp(-dt * 11)); camera.position.copy(cp); if (eu.zona?.t === 'b') camera.position.y = Math.max(camera.position.y, altura(cp.x, cp.z) + 1.7);
    ca.set(eu.x + s * 9, eu.y + 1.05 + eu.ty * 4.2, eu.z + c * 9);
  }
  if (!CALMO) { tremor = Math.max(0, tremor - dt * 2.4); const k = tremor * tremor * .3 + Math.max(0, v - .85) * .012; camera.position.x += (Math.random() - .5) * k; camera.position.y += (Math.random() - .5) * k; }
  camera.up.set(0, 1, 0); camera.lookAt(ca); if (!CALMO) camera.rotateZ(-eu.slip * .07 - eu.st * .012 * v);
  fovEm((modoCam === 2 ? 68 : 56) + v * 15 + (eu.usando ? 9 : 0), corta ? 1 : 1 - Math.exp(-dt * 4));
}
const suave = (x) => x * x * (3 - 2 * x);
const planos = [ // abertura: [duração, posição e alvo em função de k]
  [3, (k) => { if (at !== costa) { at.ponto(at.L * (.86 + k * .05), 0, o); const x = o.x, y = o.y, z = o.z; at.ponto(at.L * (.86 + k * .05) + 90, 0, o); camera.position.set(x, y + 44 - k * 10, z); ca.set(o.x, o.y + 4, o.z); fovEm(52); return; } const f = farol.position, a = 2.5 + k * .55; camera.position.set(f.x + Math.cos(a) * -92, f.y + 34 - k * 9, f.z + Math.sin(a) * 92); ca.set(f.x - 40, f.y + 12, f.z - 10); fovEm(46); }],
  [2.6, (k) => { at.ponto(70 - k * 26, (6.2 - k * 1.2) * at.e, o); camera.position.set(o.x, o.y + .55, o.z); at.ponto(-18, 0, o); ca.set(o.x, o.y + 1.2, o.z); fovEm(34); }],
  [2.6, (k) => { const s = -4 - 66 * suave(k); at.ponto(s, -6.9 * at.e, o); camera.position.set(o.x, o.y + 1.25, o.z); at.ponto(s - 9, 1.5, o); ca.set(o.x, o.y + .55, o.z); fovEm(44); }]];
let pl = 0, tp = 0;
function abertura(dt) {
  tp += dt; if (tp > planos[pl][0]) { tp = 0; if (++pl >= planos.length) { largada(); return; } }
  planos[pl][1](tp / planos[pl][0]); camera.up.set(0, 1, 0); camera.position.y = Math.max(camera.position.y, at === costa && chao(camera.position.x, camera.position.z) + .45); camera.lookAt(ca);
}
function orbita(vel, dist, alt, f, lado = 0, giro = 3.75) {
  const a = t * vel + giro, x = eu.x + Math.sin(a) * dist, z = eu.z + Math.cos(a) * dist; camera.position.set(x, eu.y + alt, z); camera.up.set(0, 1, 0);
  v2.set(eu.x - x, 0, eu.z - z).normalize(); ca.set(eu.x + v2.z * lado, eu.y + .62, eu.z - v2.x * lado); camera.lookAt(ca); fovEm(f);
}

/* --- estados --- */
let marT = 0, deOnde = 'menu', pausado = 'livre', lugar = null, horaLivre = .25, emCorrida = false, viu = false;
const emLivre = () => !emCorrida;
function muda(e) { estado = e; t = 0; ui.tela(e === 'contagem' ? 'corrida' : e, emCorrida); }
const pontoInicial = () => ({ x: CIDADE.X[2] + 4, z: CIDADE.Z[3] - 34, ang: 0 });
function garagem() { emCorrida = false; som.musica(1); ui.contagem(''); mostraCarro(CARS[ui.escolha.car], ui.corAtual()); muda('menu'); }
function livre() { // entra no mundo aberto, no último lugar estacionado
  if (window.pronto) som.inicia(); emCorrida = false; barreiras(-1); mostraFachos(true); ui.contagem(''); modoCam %= 3; entraLivre(CARS[ui.escolha.car], ui.corAtual(), lugar ?? pontoInicial()); andaTrafego(0, 0); hora = horaLivre; dedo.solto = true; som.musica(1); persegue(0, true); muda('livre'); if (!viu) { viu = true; ui.aviso('Estacione nas vagas coloridas'); }
}
const guardaLugar = () => { if (!emCorrida && carros.length) lugar = { x: eu.x, z: eu.z, ang: eu.h }; };
function comeca() {
  guardaLugar(); som.inicia(); som.musica(1); saiLivre(); mostraFachos(false); emCorrida = true; dedo.solto = false; preparaGrade(CARS[ui.escolha.car], ui.corAtual(), ui.escolha.nivel, ui.escolha.pista); barreiras(at.idx); tempo = 0; melhor = 0; novo = false; pl = tp = 0; hora = at.hora[0]; tremor = 0; ord = [...carros]; ui.mostraRecorde();
  if (CALMO) largada(); else muda('abertura');
}
let nC = -1;
function largada() { muda('contagem'); nC = -1; persegue(0, true); }
function corridas(i) { deOnde = estado === 'menu' ? 'menu' : 'livre'; ui.abreEvento(i); muda('evento'); }
function abre(r) { ui.visita(r.name); }
Object.assign(ui.acao, {
  carro: () => mostraCarro(CARS[ui.escolha.car], ui.corAtual()), livre, garagem: () => { guardaLugar(); garagem(); }, correr: comeca, cidade: livre, seguir: () => muda(pausado), corridas: () => corridas(), fechaEvento: () => (deOnde === 'menu' ? garagem() : muda('livre')),
  visitou: () => { const v = vaga(); if (v?.tipo === 'repo') abre(REPOS[v.id]); }, usa: () => { const v = vaga(); if (v?.tipo === 'evento') corridas(v.id); else if (v) { guardaLugar(); garagem(); } }
});
aoApertar.push((c) => {
  if (c === 'KeyM') { som.silencia(!som.calado()); if (estado === 'corrida' || estado === 'livre') ui.aviso(som.calado() ? 'Som desligado' : 'Som ligado'); }
  if (estado === 'menu') { if (c === 'Enter') livre(); else if (c === 'ArrowRight' || c === 'KeyD') ui.trocaCarro(ui.escolha.car + 1); else if (c === 'ArrowLeft' || c === 'KeyA') ui.trocaCarro(ui.escolha.car - 1); return; }
  if (estado === 'evento') { if (c === 'Enter') comeca(); else if (c === 'Escape') ui.acao.fechaEvento(); return; }
  if (estado === 'abertura' && ['Space', 'Enter', 'ArrowUp', 'KeyW'].includes(c)) return largada();
  if (estado === 'livre' && (c === 'KeyE' || c === 'Enter')) { const v = vaga(); if (v && Math.abs(eu.v) < 7) { if (v.tipo === 'repo') { const r = REPOS[v.id]; window.open(r.url, '_blank', 'noopener'); abre(r); } else ui.acao.usa(); } return; }
  if (estado === 'livre' && c === 'KeyR') { lugar = null; return livre(); }
  if (c === 'KeyC' && (estado === 'corrida' || estado === 'livre')) { modoCam = (modoCam + 1) % 3; persegue(0, true); }
  if (c === 'Escape' || c === 'KeyP') { if (estado === 'corrida' || estado === 'livre') { pausado = estado; muda('pausa'); } else if (estado === 'pausa') muda(pausado); }
  if (estado === 'fim' && c === 'Enter') comeca();
});
document.addEventListener('visibilitychange', () => { if (document.hidden && (estado === 'corrida' || estado === 'livre')) { pausado = estado; muda('pausa'); } });
evento.bate = (f) => { tremor = Math.min(1.3, tremor + f); som.pancada(f); };
evento.encosta = (f) => { tremor = Math.min(1, tremor + f * .6); som.pancada(f * .7); };
evento.mar = () => { saiDoMar(); persegue(0, true); ui.aviso('O mar devolveu o carro à avenida'); };
evento.passa = (c) => { if (c && estado === 'corrida') ui.aviso(`Passou ${c.nome}`); };
evento.drift = (d) => { if (d > 1.4) ui.aviso('Belo drift'); som.bipe(660, .12); };
evento.volta = (v, tv) => {
  if (v < 1) return; if (!melhor || tv < melhor) melhor = tv; const r = ui.recorde.le(); if (!DEBUG && (!r || tv < r)) { ui.recorde.grava(tv); novo = true; ui.mostraRecorde(); }
  som.sino(); if (v < at.voltas) { ui.aviso(v === at.voltas - 1 ? 'Última volta' : `Volta ${v}: ${ui.tempo(tv)}`); if (v === at.voltas - 1) som.musica(3); }
};
const pj = new THREE.Vector3();
const projeta = (c) => { pj.set(c.x, c.y + 2, c.z).project(camera); return pj.z < 1 && Math.abs(pj.x) < 1.1 ? [(pj.x * .5 + .5) * innerWidth, (.5 - pj.y * .5) * innerHeight] : null; };

const FIXO = 1 / 120; let sobra = 0;
export function quadro(dt) {
  t += dt; let vel = 0;
  if (estado === 'menu' || (estado === 'evento' && deOnde === 'menu')) { U.noite.value = 0; animaEstudio(dt, ui.areaLivre()); som.motor(0, 0, false, 0); som.mar(0); som.vento(0); som.canta(0); desenha(0, U.sol.value, estudio, lente); return; }
  const parado = estado === 'pausa' || estado === 'evento', solto = estado === 'livre';
  if (!parado) leEntrada();
  if (DEBUG && window.piloto) window.piloto(E, eu);
  if (estado === 'contagem') { const n = Math.floor(t / .95); if (n !== nC) { nC = n; ui.contagem(['3', '2', '1', 'Vai'][n] ?? ''); som.bipe(n < 3 ? 440 : 880, n < 3 ? .18 : .5); if (n === 3) { som.musica(2); muda('corrida'); setTimeout(() => ui.contagem(''), 900); } } }
  const anda = estado === 'corrida' || estado === 'chegada' || estado === 'fim' || estado === 'contagem', noite = U.noite.value;
  if (solto) {
    sobra = Math.min(.1, sobra + dt); while (sobra >= FIXO) { passoLivre(E, FIXO); sobra -= FIXO; } atualiza(dt, noite); andaTrafego(dt, noite); horaLivre += dt / 240; hora = 1 - Math.cos(horaLivre * Math.PI * .5 + .0); // um dia inteiro em 16 minutos
  } else if (anda) {
    if (estado !== 'contagem') { const lento = estado === 'chegada' ? .45 : 1; sobra = Math.min(.1, sobra + dt * lento); while (sobra >= FIXO) { passo(E, FIXO, true); tempo += FIXO; sobra -= FIXO; ord = classifica(tempo); } }
    coloca(dt, noite); if (eu.fim && estado === 'corrida') { muda('chegada'); som.musica(1); }
    const [h0, h1] = at.hora; hora += (Math.max(h0, Math.min(2, h1, h0 + eu.s / (at.L * at.voltas) * (h1 - h0))) - hora) * Math.min(1, dt * .8); // a hora acompanha a prova
  } else if (!parado) coloca(0, noite);
  if (estado === 'chegada' && t > 4.2) { ui.resultado(ord, eu, melhor, novo); muda('fim'); }
  defineHora(hora);
  if (estado === 'abertura') abertura(dt); else if (estado === 'chegada' || estado === 'fim') { eu.carro.g.visible = true; orbita(.22, at.esquinas ? 6.4 : 7.6, 1.5, 44, estado === 'fim' && innerWidth > 900 ? 2 : 0); } else if (!parado) { persegue(dt, false); vel = CALMO ? 0 : Math.max(0, eu.v / 75 - .45) * 1.3 + (eu.usando ? .8 : 0); }
  if (estado === 'chegada' || estado === 'fim') { fogT -= dt; if (fogT < 0) { fogT = .3 + Math.random() * .5; at.ponto(eu.s + 60 + Math.random() * 90, (Math.random() - .3) * 130, o); fogos(o.x, o.y + 38 + Math.random() * 28, o.z); } }
  if (solto) ui.painelLivre(eu, vagas, trafego, vaga()); else if (estado === 'corrida' || estado === 'contagem') ui.painel(eu, carros, tempo, projeta);
  const roda = solto || estado === 'corrida' || estado === 'contagem' ? 1 : 0, ac = estado === 'contagem' ? .2 + E.acel * .8 : E.acel, va = Math.abs(eu.v);
  som.motor(estado === 'contagem' ? E.acel * .11 : va / 90, ac, eu.usando, roda); som.vento(roda * Math.min(1, va / 85)); som.canta(roda * Math.min(1, Math.max(0, Math.abs(eu.slip) - .08) * 2.6) * Math.min(1, va / 20));
  if (!parado) animaEfeitos(dt);
  sombraEm(eu.x + camera.getWorldDirection(v1).x * 45, eu.y, eu.z + v1.z * 45); camera.updateMatrixWorld();
  som.mar(animaPraia(marT += parado ? 0 : dt, parado ? 0 : dt, eu, camera.position)); andaGente(parado ? 0 : dt, eu, camera.position, 150 * alcance.k); atualizaBlocos(camera); animaCenario(performance.now() / 1000); desenha(vel, U.sol.value);
}

/* --- partida --- */
try {
  document.getElementById('tela').replaceWith(renderer.domElement); renderer.domElement.id = 'tela';
  await Promise.all(['800 italic 40px Barlow', '500 40px Barlow', '700 italic 40px Barlow'].map((f) => document.fonts.load(f)));
  await renderer.init(); await fazLetreiros(); cartazes(); { const p = constroiCidade(); constroiPraia(p); let sd = 77; criaGente(FRACO ? p.filter((_, k) => k % 3 === 0) : p, CIDADE.h + .15, () => (sd = sd * 16807 % 2147483647) / 2147483647, naParede, pisoLivre); } constroiBarreiras(); criaTrafego(FRACO ? 3 : 6); iniciaReflexos(); iniciaEstudio();
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.2;
  qualidade(niv); hora = .3; livre(); barreiras(1);
  // desenha tudo uma vez, até o que está fora da tela: os shaders compilam agora, não na curva
  const cul = []; scene.traverse((o) => { if (o.frustumCulled) { cul.push(o); o.frustumCulled = false; } }); alcance.k = 99; quadro(0);
  for (const o of cul) o.frustumCulled = true; alcance.k = alc; barreiras(-1); viu = false; garagem(); quadro(0);
  let ult = performance.now();
  renderer.setAnimationLoop((n) => { const dt = Math.min(.05, Math.max(0, (n - ult) / 1000)); mede((n - ult) / 1000); ult = n; quadro(dt); });
  document.getElementById('carga')?.classList.add('foi'); window.pronto = true;
} catch (e) { console.error(e); const d = document.createElement('div'); d.id = 'erro'; d.textContent = 'O jogo não conseguiu abrir a placa de vídeo neste navegador. Tente atualizar o Chrome, Edge, Firefox ou Safari.'; document.body.append(d); }
if (DEBUG) window.t = { soltos, obras, plantadas, povo, paredes, arvores, camera, renderer, scene, U, som, ui, pistas, acessos, vagas, trafego, comeca, garagem, livre, largada, muda, qualidade, eu: () => eu, at: () => at, carros, passo, classifica, E, vaga, poe: (x, z, ang) => { lugar = { x, z, ang }; livre(); }, hora: (h) => { horaLivre = h; }, info: () => ({ estado, niv, esc: +esc.toFixed(2), alc: +alc.toFixed(2), s: eu.s | 0, v: eu.v | 0, lugar: eu.lugar, volta: eu.volta, tempo: +tempo.toFixed(1), hora: +hora.toFixed(2), melhor }) };
