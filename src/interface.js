/* Menu, painel da corrida e resultado. HTML mínimo; só escreve quando muda. */
import { CARS, NIVEIS, PERFIL, REPOS, TOQUE, VOLTAS } from './config.js';
import { px, pz, N } from './pista.js';
import { ligaToque } from './entrada.js';
const $ = (s, r = document) => r.querySelector(s), hex = (c) => '#' + c.toString(16).padStart(6, '0');
export const tempo = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
const guarda = (k, v) => { try { return v === undefined ? localStorage.getItem('rr2-' + k) : localStorage.setItem('rr2-' + k, v); } catch { return null; } };
export const recorde = { le: () => +guarda('volta') || 0, grava: (t) => guarda('volta', t) };
const ui = $('#ui');
ui.innerHTML = `
<section id="menu">
  <div class="marca"><h1>Repo Racer</h1><p>Três voltas, do pôr do sol à noite. Seus rivais são os repositórios da FrancosCorporation.</p></div>
  <div class="ajustes">
    <div class="carros" role="radiogroup" aria-label="Carro">${CARS.map((c, i) => `<button role="radio" data-car="${i}"><i style="background:${hex(c.color)}"></i><b>${c.name}</b><span>${c.spec}</span></button>`).join('')}</div>
    <div class="niveis" role="radiogroup" aria-label="Dificuldade">${NIVEIS.map((n, i) => `<button role="radio" data-nivel="${i}">${n.name}</button>`).join('')}</div>
    <button id="correr">Correr</button>
  </div>
  <p class="ajuda">${TOQUE ? 'Arraste o lado esquerdo para virar. O carro acelera sozinho.' : '<kbd>W A S D</kbd> ou setas dirigem · <kbd>Espaço</kbd> drift, enche o nitro · <kbd>Shift</kbd> nitro · <kbd>C</kbd> câmera · <kbd>M</kbd> som · <kbd>Esc</kbd> pausa'}</p>
</section>
<section id="painel" hidden>
  <div class="pos"><b id="p-pos">8</b><span>/8</span><em id="p-volta"></em></div>
  <div class="tempos"><b id="p-tempo">0:00.00</b><span id="p-rec"></span></div>
  <canvas id="mapa" width="220" height="220"></canvas>
  <div class="vel"><b id="p-vel">0</b><span>km/h</span><div class="nitro"><i id="p-nitro"></i></div><small id="p-dica"></small></div>
  <div id="aviso"></div><div id="nomes"></div>
</section>
<section id="toque" hidden><div class="vira"></div><button data-t="freio">Freio</button><button data-t="drift">Drift</button><button data-t="nitro">Nitro</button></section>
<section id="pausa" hidden><h2>Pausa</h2><button id="seguir">Continuar</button><button id="sair">Voltar ao menu</button></section>
<section id="fim" hidden><div class="folha"><h2 id="f-tit"></h2><p id="f-sub"></p><ol id="f-lista"></ol><div class="acoes"><button id="f-dnv">Correr de novo</button><button id="f-menu">Trocar de carro</button><a href="${PERFIL}" target="_blank" rel="noopener">Ver o perfil no GitHub</a></div></div></section>
<div class="tarja t"></div><div class="tarja b"></div><div id="contagem"></div>`;
if (TOQUE) ligaToque($('#toque'));

export const escolha = { car: Math.min(2, +(guarda('car') ?? 0) || 0), nivel: guarda('nivel') === null ? 0 : Math.min(2, +guarda('nivel') || 0) };
export const acao = { correr() {}, menu() {}, seguir() {}, carro() {} };
function marca() { for (const b of ui.querySelectorAll('[data-car]')) b.setAttribute('aria-checked', +b.dataset.car === escolha.car); for (const b of ui.querySelectorAll('[data-nivel]')) b.setAttribute('aria-checked', +b.dataset.nivel === escolha.nivel); }
ui.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.car) { escolha.car = +b.dataset.car; guarda('car', escolha.car); marca(); acao.carro(); }
  else if (b.dataset.nivel) { escolha.nivel = +b.dataset.nivel; guarda('nivel', escolha.nivel); marca(); }
  else if (b.id === 'correr' || b.id === 'f-dnv') acao.correr(); else if (b.id === 'sair' || b.id === 'f-menu') acao.menu(); else if (b.id === 'seguir') acao.seguir();
  b.blur();
});
marca();
export function tela(n) {
  $('#menu').hidden = n !== 'menu'; $('#painel').hidden = n !== 'corrida' && n !== 'pausa'; $('#pausa').hidden = n !== 'pausa'; $('#fim').hidden = n !== 'fim'; $('#toque').hidden = !(TOQUE && n === 'corrida');
  document.body.classList.toggle('cine', n === 'abertura' || n === 'chegada');
}
const antes = {}; const poe = (id, v) => { if (antes[id] !== v) { antes[id] = v; $('#' + id).textContent = v; } };
let tAv = 0;
export function aviso(t) { const a = $('#aviso'); a.textContent = t; a.classList.remove('on'); void a.offsetWidth; a.classList.add('on'); clearTimeout(tAv); tAv = setTimeout(() => a.classList.remove('on'), 1700); }
export function contagem(t) { const c = $('#contagem'); if (c.textContent === t) return; c.textContent = t; c.classList.remove('on'); void c.offsetWidth; if (t) c.classList.add('on'); }

/* minimapa: a pista é desenhada uma vez; os pontos, a cada poucos quadros */
const cv = $('#mapa'), g = cv.getContext('2d'), fundo = document.createElement('canvas'); fundo.width = fundo.height = 220;
let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < N; i++) { x0 = Math.min(x0, px[i]); x1 = Math.max(x1, px[i]); z0 = Math.min(z0, pz[i]); z1 = Math.max(z1, pz[i]); }
const e = 190 / Math.max(x1 - x0, z1 - z0), mx = (x) => 110 + (x - (x0 + x1) / 2) * e, mz = (z) => 110 + (z - (z0 + z1) / 2) * e;
{ const f = fundo.getContext('2d'); f.lineJoin = 'round'; for (const [w, c] of [[11, 'rgba(12,16,26,.55)'], [4.5, '#f3ede2']]) { f.lineWidth = w; f.strokeStyle = c; f.beginPath(); for (let i = 0; i <= N; i += 4) f.lineTo(mx(px[i % N]), mz(pz[i % N])); f.closePath(); f.stroke(); } f.fillStyle = '#d9230f'; f.fillRect(mx(px[0]) - 2, mz(pz[0]) - 7, 4, 14); }
let q = 0;
const nomes = $('#nomes'), et = Array.from({ length: 3 }, () => nomes.appendChild(document.createElement('span')));
export function painel(eu, carros, t, proj) {
  poe('p-pos', String(eu.lugar)); poe('p-volta', `Volta ${Math.min(VOLTAS, Math.max(1, eu.volta + 1))} de ${VOLTAS}`); poe('p-vel', String(Math.round(eu.v * 3.6)));
  $('#p-nitro').style.transform = `scaleX(${eu.nitro.toFixed(3)})`;
  poe('p-dica', eu.usando ? 'Nitro' : eu.vacuo ? 'No vácuo' : eu.drift ? 'Drift' : '');
  if (q++ % 4 === 0) { poe('p-tempo', tempo(t)); g.clearRect(0, 0, 220, 220); g.drawImage(fundo, 0, 0); for (const c of carros) { g.beginPath(); g.arc(mx(c.x), mz(c.z), c.jog ? 7.5 : 5, 0, 7); g.fillStyle = c.jog ? '#fff' : hex(c.cor); g.fill(); g.lineWidth = 2; g.strokeStyle = c.jog ? '#d9230f' : 'rgba(255,255,255,.75)'; g.stroke(); } }
  const pt = carros.filter((c) => !c.jog && c.s - eu.s > 4 && c.s - eu.s < 95).sort((a, b) => a.s - b.s).slice(0, TOQUE ? 1 : 3);
  const usados = [];
  et.forEach((s, i) => { const c = pt[i], p = c && proj(c); if (p) { while (usados.some((u) => Math.abs(u[0] - p[0]) < 150 && Math.abs(u[1] - p[1]) < 27)) p[1] -= 28; usados.push(p); } if (!p) { s.style.opacity = 0; return; } if (s.textContent !== c.nome) { s.textContent = c.nome; s.style.setProperty('--c', hex(c.cor)); } s.style.opacity = Math.min(1, (95 - c.s + eu.s) / 25); s.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px) translate(-50%,-100%)`; });
}
export function mostraRecorde() { const r = recorde.le(); $('#p-rec').textContent = r ? 'Melhor volta ' + tempo(r) : ''; }
export function resultado(ord, eu, melhor, novo) {
  $('#f-tit').textContent = eu.lugar === 1 ? 'Você venceu' : `${eu.lugar}º lugar`;
  $('#f-sub').textContent = `Tempo ${tempo(eu.fim)}. ${novo ? 'Novo recorde de volta' : 'Melhor volta'}: ${tempo(melhor)}.`;
  const l = $('#f-lista'); l.textContent = '';
  for (const c of ord) { const li = document.createElement('li'), i = document.createElement('i'), r = REPOS.find((x) => x.url === c.url); i.style.background = hex(c.cor); li.append(i); if (c.jog) { li.className = 'eu'; li.append(Object.assign(document.createElement('b'), { textContent: 'Você' })); } else { const a = Object.assign(document.createElement('a'), { href: c.url, target: '_blank', rel: 'noopener', textContent: c.nome }); li.append(a, Object.assign(document.createElement('span'), { textContent: r.desc })); } l.append(li); }
}
