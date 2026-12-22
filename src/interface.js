/* Garagem, painel, convites, corridas e resultado. HTML mínimo; só escreve quando muda. */
import { CARS, CORES, NIVEIS, PERFIL, PISTAS, REPOS, TOQUE, CIDADE } from './config.js';
import { at, pistas, acessos } from './pista.js';
import { ligaToque } from './entrada.js';
import { svgLogo } from './logos.js';
const $ = (s, r = document) => r.querySelector(s), hex = (c) => '#' + c.toString(16).padStart(6, '0'), lim = (v, a, b) => Math.max(a, Math.min(b, v));
export const tempo = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
const guarda = (k, v) => { try { return v === undefined ? localStorage.getItem('rr2-' + k) : localStorage.setItem('rr2-' + k, v); } catch { return null; } };
const kv = (i) => 'volta' + (i || ''); export const recorde = { le: (i = at.idx) => +guarda(kv(i)) || 0, grava: (t) => guarda(kv(at.idx), t) };
const visitas = new Set((guarda('visitas') ?? '').split(',').filter((n) => REPOS.some((r) => r.name === n)));
export function visita(nome) { visitas.add(nome); guarda('visitas', [...visitas].join()); conta(); }

const contorno = (p) => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < p.N; i++) { x0 = Math.min(x0, p.px[i]); x1 = Math.max(x1, p.px[i]); z0 = Math.min(z0, p.pz[i]); z1 = Math.max(z1, p.pz[i]); } const e = 190 / Math.max(x1 - x0, z1 - z0); return { x: (v) => 110 + (v - (x0 + x1) / 2) * e, z: (v) => 110 + (v - (z0 + z1) / 2) * e }; };
const mapas = pistas.map(contorno), traco = (i) => { const p = pistas[i], m = mapas[i]; let d = ''; for (let k = 0; k < p.N; k += 4) d += (k ? 'L' : 'M') + m.x(p.px[k]).toFixed(1) + ' ' + m.z(p.pz[k]).toFixed(1); return `<svg viewBox="0 0 220 220" aria-hidden="true"><path d="${d}Z"/></svg>`; };
const barra = (n, v) => `<div class="medida"><span>${n}</span><i><u style="width:${v}%"></u></i></div>`;
const ui = $('#ui');
ui.innerHTML = `
<section id="menu">
  <div class="marca"><h1>Repo Racer</h1></div>
  <div class="ficha">
    <div class="carros" role="radiogroup" aria-label="Carro">${CARS.map((c, i) => `<button role="radio" data-car="${i}">${c.name}</button>`).join('')}</div>
    <p id="g-spec"></p><div id="g-medidas"></div>
    <div class="cores" role="radiogroup" aria-label="Cor">${CORES.map((c, i) => `<button role="radio" data-cor="${i}" aria-label="Cor ${i + 1}" style="--c:${hex(c)}"></button>`).join('')}</div>
    <button id="dirigir" class="forte">Dirigir</button>
    <button id="direto" class="liso">Ir direto a uma corrida</button>
  </div>
  <p class="ajuda">${TOQUE ? 'Arraste o carro para girar.' : 'Arraste o carro para girar. <kbd>←</kbd> <kbd>→</kbd> troca de carro, <kbd>Enter</kbd> dirige.'}</p>
</section>
<section id="painel" hidden>
  <div class="pos so-corrida"><b id="p-pos">8</b><span>/8</span><em id="p-volta"></em></div>
  <div class="tempos so-corrida"><b id="p-tempo">0:00.00</b><span id="p-rec"></span></div>
  <div class="tempos so-livre"><b id="p-visitas"></b><span>repositórios visitados</span></div>
  <canvas id="mapa" width="220" height="220"></canvas>
  <div class="vel"><b id="p-vel">0</b><span>km/h</span><div class="nitro"><i id="p-nitro"></i></div><small id="p-dica"></small></div>
  <div id="aviso"></div><div id="nomes"></div>
</section>
<section id="toque" hidden><div class="vira"></div><button data-t="freio">Freio</button><button data-t="drift">Drift</button><button data-t="nitro">Nitro</button><button data-t="gas">Acelera</button></section>
<div id="convite" hidden><div id="c-logo"></div><div><b id="c-nome"></b><span id="c-desc"></span></div><a id="c-link" class="forte" target="_blank" rel="noopener"></a><button id="c-acao" class="forte"></button></div>
<section id="evento" hidden><div class="folha larga"><h2>Corridas</h2>
  <div class="pistas" role="radiogroup" aria-label="Pista">${PISTAS.map((p, i) => `<button role="radio" data-pista="${i}">${traco(i)}<b>${p.nome}</b><span>${p.frase}</span><em>${(pistas[i].L / 1000).toFixed(1).replace('.', ',')} km, ${p.voltas} voltas</em><em class="rec"></em></button>`).join('')}</div>
  <div class="acoes"><div class="niveis" role="radiogroup" aria-label="Dificuldade">${NIVEIS.map((n, i) => `<button role="radio" data-nivel="${i}">${n.name}</button>`).join('')}</div><button id="correr" class="forte">Correr</button><button id="e-volta" class="liso">Voltar</button></div></div></section>
<section id="pausa" hidden><h2>Pausa</h2><button id="seguir">Continuar</button><button id="sair-corrida" class="so-corrida">Voltar para a cidade</button><button id="p-corridas" class="so-livre">Corridas</button><button id="sair">Garagem</button>
  <p>${TOQUE ? '' : '<kbd>W A S D</kbd> dirige, <kbd>Espaço</kbd> drift, <kbd>Shift</kbd> nitro, <kbd>E</kbd> entra, <kbd>C</kbd> câmera, <kbd>R</kbd> volta para a rua, <kbd>M</kbd> som'}</p></section>
<section id="fim" hidden><div class="folha"><h2 id="f-tit"></h2><p id="f-sub"></p><ol id="f-lista"></ol><div class="acoes"><button id="f-dnv" class="forte">Correr de novo</button><button id="f-cidade">Voltar para a cidade</button><a href="${PERFIL}" target="_blank" rel="noopener">Ver o perfil no GitHub</a></div></div></section>
<div class="tarja t"></div><div class="tarja b"></div><div id="contagem"></div>`;
if (TOQUE) ligaToque($('#toque'));
const n0 = (k, d, m) => { const v = guarda(k); return v === null ? d : lim(+v || 0, 0, m); }, corDe = (i) => Math.max(0, CORES.indexOf(CARS[i].color));
export const escolha = { car: n0('car', 0, 2), cor: 0, nivel: n0('nivel', 0, 2), pista: 0 }; escolha.cor = n0('cor', corDe(escolha.car), CORES.length - 1);
export const corAtual = () => CORES[escolha.cor];
export const acao = {}; const faz = (n, ...a) => acao[n]?.(...a);
function marca() {
  for (const k of ['car', 'cor', 'nivel', 'pista']) for (const b of ui.querySelectorAll(`[data-${k}]`)) b.setAttribute('aria-checked', +b.dataset[k] === escolha[k]);
  const c = CARS[escolha.car]; $('#g-spec').textContent = c.spec; $('#g-medidas').innerHTML = barra('Velocidade', (c.top - 62) * 6) + barra('Arranque', (c.acc - 14) * 15) + barra('Curva', (c.grip - 28) * 9) + barra('Drift', c.drift * 62);
}
export function trocaCarro(i) { escolha.car = (i + 3) % 3; escolha.cor = corDe(escolha.car); guarda('car', escolha.car); guarda('cor', escolha.cor); marca(); faz('carro'); }
const cliques = { dirigir: 'livre', direto: 'corridas', correr: 'correr', 'f-dnv': 'correr', 'e-volta': 'fechaEvento', seguir: 'seguir', 'sair-corrida': 'cidade', 'f-cidade': 'cidade', 'p-corridas': 'corridas', sair: 'garagem', 'c-acao': 'usa' };
ui.addEventListener('click', (e) => {
  if (e.target.closest('#c-link')) return faz('visitou'); const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.car) trocaCarro(+d.car); else if (d.cor) { escolha.cor = +d.cor; guarda('cor', d.cor); marca(); faz('carro'); } else if (d.nivel) { escolha.nivel = +d.nivel; guarda('nivel', d.nivel); marca(); } else if (d.pista) { escolha.pista = +d.pista; marca(); } else if (cliques[b.id]) faz(cliques[b.id]);
  b.blur();
});
marca();
export function abreEvento(i) { if (i !== undefined) escolha.pista = i; ui.querySelectorAll('.rec').forEach((e, k) => { const r = recorde.le(k); e.textContent = r ? 'Melhor volta ' + tempo(r) : ''; }); marca(); }
/* área da tela livre para o carro na garagem */
export function areaLivre() {
  const f = $('.ficha').getBoundingClientRect(), t = $('.marca').getBoundingClientRect(), W = innerWidth, H = innerHeight;
  return W > H && f.right < W * .62 ? { x: f.right + 10, y: H * .1, w: W - f.right - 20, h: H * .82 } : { x: 0, y: t.bottom, w: W, h: Math.max(90, f.top - t.bottom) };
}
export function tela(n, corrida) {
  const v = { menu: ['menu'], livre: ['painel'], corrida: ['painel'], pausa: ['painel', 'pausa'], evento: ['evento'], fim: ['fim'] }[n] ?? [];
  for (const id of ['menu', 'painel', 'pausa', 'evento', 'fim']) $('#' + id).hidden = !v.includes(id); $('#toque').hidden = !(TOQUE && (n === 'corrida' || n === 'livre')); if (n !== 'livre') convite(null);
  document.body.classList.toggle('cine', n === 'abertura' || n === 'chegada'); document.body.classList.toggle('livre', !corrida); if (n === 'corrida') fundoCorrida(); else if (n === 'livre') conta();
}
const antes = {}; const poe = (id, v) => { if (antes[id] !== v) { antes[id] = v; $('#' + id).textContent = v; } };
const conta = () => poe('p-visitas', `${visitas.size} de ${REPOS.length}`);
let cv0 = null;
export function convite(v) {
  if (v === cv0) return; cv0 = v; $('#convite').hidden = !v; if (!v) return; const r = v.tipo === 'repo' ? REPOS[v.id] : null, tecla = TOQUE ? '' : 'E  ';
  $('#c-logo').innerHTML = r ? svgLogo(r.name, r.color, 14, 64) : v.tipo === 'evento' ? traco(v.id) : ''; $('#c-nome').textContent = r ? r.name : v.tipo === 'evento' ? `Corrida ${PISTAS[v.id].nome}` : 'Garagem'; $('#c-desc').textContent = r ? r.desc : v.tipo === 'evento' ? PISTAS[v.id].frase : 'Troque de carro e de cor';
  $('#c-link').hidden = !r; $('#c-acao').hidden = !!r; if (r) { $('#c-link').href = r.url; $('#c-link').textContent = tecla + 'Abrir no GitHub'; } else $('#c-acao').textContent = tecla + 'Entrar';
}
let tAv = 0;
export function aviso(t) { const a = $('#aviso'); a.textContent = t; a.classList.remove('on'); void a.offsetWidth; a.classList.add('on'); clearTimeout(tAv); tAv = setTimeout(() => a.classList.remove('on'), 1700); }
export function contagem(t) { const c = $('#contagem'); if (c.textContent === t) return; c.textContent = t; c.classList.remove('on'); void c.offsetWidth; if (t) c.classList.add('on'); }

/* --- minimapas --- */
const cv = $('#mapa'), g = cv.getContext('2d'), fundo = document.createElement('canvas'); fundo.width = fundo.height = 220; let mp = mapas[0];
function fundoCorrida() {
  mp = mapas[at.idx]; const f = fundo.getContext('2d'); f.clearRect(0, 0, 220, 220); f.lineJoin = 'round';
  for (const [w, c] of [[11, 'rgba(12,16,26,.55)'], [4.5, '#f3ede2']]) { f.lineWidth = w; f.strokeStyle = c; f.beginPath(); for (let i = 0; i <= at.N; i += 4) f.lineTo(mp.x(at.px[i % at.N]), mp.z(at.pz[i % at.N])); f.closePath(); f.stroke(); }
  f.fillStyle = '#d9230f'; f.save(); f.translate(mp.x(at.px[0]), mp.z(at.pz[0])); f.rotate(Math.atan2(at.tz[0], at.tx[0])); f.fillRect(-2, -7, 4, 14); f.restore();
}
const MX = 540, MZ = 420, ilha = document.createElement('canvas'); ilha.width = 1000; ilha.height = 900;
{
  const f = ilha.getContext('2d'); f.translate(MX, MZ); f.lineJoin = f.lineCap = 'round'; const { X, Z, borda } = CIDADE;
  for (const [c, a, b] of [['#d9bd83', 9, 61], ['#2f8fa8', 61, 84]]) { const o = {}, p = pistas[0]; f.fillStyle = c; f.beginPath(); for (let s = 50; s <= 440; s += 10) { p.ponto(s, a, o); f.lineTo(o.x, o.z); } for (let s = 440; s >= 50; s -= 10) { p.ponto(s, b, o); f.lineTo(o.x, o.z); } f.fill(); }
  f.fillStyle = 'rgba(243,237,226,.16)'; f.fillRect(X[0] - borda, Z[0] - borda, X.at(-1) - X[0] + 2 * borda, Z.at(-1) - Z[0] + 2 * borda);
  for (const [w, c] of [[17, 'rgba(12,16,26,.6)'], [10, '#f3ede2']]) { f.lineWidth = w; f.strokeStyle = c; for (const p of [pistas[0], pistas[2]]) { f.beginPath(); for (let i = 0; i <= p.N; i += 3) f.lineTo(p.px[i % p.N], p.pz[i % p.N]); f.closePath(); f.stroke(); } f.beginPath(); for (const a of acessos) { f.moveTo(a.ax - a.dx * 12, a.az - a.dz * 12); f.lineTo(a.ax + a.dx * a.comp, a.az + a.dz * a.comp); } for (const x of X) { f.moveTo(x, Z[0]); f.lineTo(x, Z.at(-1)); } for (const z of Z) { f.moveTo(X[0], z); f.lineTo(X.at(-1), z); } f.stroke(); }
}
let q = 0;
function mapaLivre(eu, vagas, trafego) {
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 220, 220); g.save(); g.beginPath(); g.arc(110, 110, 106, 0, 7); g.clip(); g.fillStyle = 'rgba(12,16,26,.5)'; g.fillRect(0, 0, 220, 220);
  // o topo do mapa é sempre a frente do carro
  const e = .84, h = Math.atan2(eu.fx, eu.fz) + Math.PI, s = Math.sin(h), c = Math.cos(h); g.translate(110, 126); g.scale(e, e); g.rotate(h); g.drawImage(ilha, -MX - eu.x, -MZ - eu.z); g.restore();
  const pt = (x, z) => { const dx = (x - eu.x) * e, dz = (z - eu.z) * e; return [110 + dx * c - dz * s, 126 + dx * s + dz * c]; };
  for (const t of trafego) { const [x, y] = pt(t.x, t.z); if (Math.hypot(x - 110, y - 110) < 100) { g.fillStyle = 'rgba(20,24,34,.8)'; g.fillRect(x - 2, y - 2, 4, 4); } }
  for (const v of vagas) {
    let [x, y] = pt(v.x, v.z); const d = Math.hypot(x - 110, y - 110), ev = v.tipo === 'evento', feito = v.tipo === 'repo' && visitas.has(REPOS[v.id].name); if (d > 99) { if (!ev) continue; x = 110 + (x - 110) / d * 99; y = 110 + (y - 110) / d * 99; }
    g.fillStyle = hex(v.cor); g.strokeStyle = '#fff'; g.lineWidth = 2; g.globalAlpha = feito ? .45 : 1; g.beginPath(); if (ev) { g.moveTo(x, y - 10); g.lineTo(x + 9, y); g.lineTo(x, y + 10); g.lineTo(x - 9, y); g.closePath(); } else g.rect(x - 5, y - 5, 10, 10); g.fill(); g.stroke(); g.globalAlpha = 1;
  }
  g.fillStyle = '#fff'; g.strokeStyle = '#d9230f'; g.lineWidth = 3; g.beginPath(); g.moveTo(110, 113); g.lineTo(119, 137); g.lineTo(110, 131); g.lineTo(101, 137); g.closePath(); g.stroke(); g.fill();
}
const nomes = $('#nomes'), et = Array.from({ length: 3 }, () => nomes.appendChild(document.createElement('span')));
function velocidade(eu) { poe('p-vel', String(Math.round(Math.abs(eu.v) * 3.6))); $('#p-nitro').style.transform = `scaleX(${eu.nitro.toFixed(3)})`; poe('p-dica', eu.usando ? 'Nitro' : eu.vacuo ? 'No vácuo' : eu.drift ? 'Drift' : ''); }
export function painelLivre(eu, vagas, trafego, vaga) { velocidade(eu); if (q++ % 2 === 0) mapaLivre(eu, vagas, trafego); if (q % 2) for (const s of et) s.style.opacity = 0; convite(vaga && Math.abs(eu.v) < 7 ? vaga : null); }
export function painel(eu, carros, t, proj) {
  velocidade(eu); poe('p-pos', String(eu.lugar)); poe('p-volta', `Volta ${lim(eu.volta + 1, 1, at.voltas)} de ${at.voltas}`);
  if (q++ % 4 === 0) { poe('p-tempo', tempo(t)); g.clearRect(0, 0, 220, 220); g.drawImage(fundo, 0, 0); for (const c of carros) { g.beginPath(); g.arc(mp.x(c.x), mp.z(c.z), c.jog ? 7.5 : 5, 0, 7); g.fillStyle = c.jog ? '#fff' : hex(c.cor); g.fill(); g.lineWidth = 2; g.strokeStyle = c.jog ? '#d9230f' : 'rgba(255,255,255,.75)'; g.stroke(); } }
  const pt = carros.filter((c) => !c.jog && c.s - eu.s > 4 && c.s - eu.s < 95).sort((a, b) => a.s - b.s).slice(0, TOQUE ? 1 : 3), usados = [];
  et.forEach((s, i) => { const c = pt[i], p = c && proj(c); if (p) { while (usados.some((u) => Math.abs(u[0] - p[0]) < 150 && Math.abs(u[1] - p[1]) < 27)) p[1] -= 28; usados.push(p); } if (!p) { s.style.opacity = 0; return; } if (s.textContent !== c.nome) { s.textContent = c.nome; s.style.setProperty('--c', hex(c.cor)); } s.style.opacity = Math.min(1, (95 - c.s + eu.s) / 25); s.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px) translate(-50%,-100%)`; });
}
export function mostraRecorde() { const r = recorde.le(); $('#p-rec').textContent = r ? 'Melhor volta ' + tempo(r) : ''; }
export function resultado(ord, eu, melhor, novo) {
  $('#f-tit').textContent = eu.lugar === 1 ? 'Você venceu' : `${eu.lugar}º lugar`; $('#f-sub').textContent = `Circuito ${at.nome} em ${tempo(eu.fim)}. ${novo ? 'Novo recorde de volta' : 'Melhor volta'}: ${tempo(melhor)}.`;
  const l = $('#f-lista'); l.textContent = '';
  for (const c of ord) { const li = document.createElement('li'), i = document.createElement('i'), r = REPOS.find((x) => x.url === c.url); i.style.background = hex(c.cor); li.append(i); if (c.jog) { li.className = 'eu'; li.append(Object.assign(document.createElement('b'), { textContent: 'Você' })); } else { const a = Object.assign(document.createElement('a'), { href: c.url, target: '_blank', rel: 'noopener', textContent: c.nome }); li.append(a, Object.assign(document.createElement('span'), { textContent: r.desc })); } l.append(li); }
}
