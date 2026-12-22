/* Física e rivais em coordenadas de pista: s = metros percorridos no total,
   l = metros à direita do eixo, a = ângulo em relação à pista. */
import { at, usaPista } from './pista.js';
import { REPOS, NIVEIS, CARS } from './config.js';
import { scene, U } from './luz.js';
import { criaCarro } from './carro.js';
import { fumaca, faisca, chama } from './efeitos.js';

const lim = (v, a, b) => Math.max(a, Math.min(b, v));
export const evento = { bate() {}, passa() {}, volta() {}, drift() {}, encosta() {} };
export const carros = [];
export let eu = null; export const defineEu = (c) => { eu = c; }; let nivelAtual = 0;
const o = {};

export function limpaGrade() { for (const c of carros) { scene.remove(c.carro.g); c.carro.solta(); } carros.length = 0; }
export function preparaGrade(modelo, cor, nivel, pista) {
  limpaGrade(); usaPista(pista);
  const sorteio = REPOS.map((r) => [Math.random(), r]).sort((a, b) => a[0] - b[0]).slice(0, 7).map((x) => x[1]);
  nivelAtual = nivel; const sk = NIVEIS[nivel].skill;
  for (let i = 0; i < 8; i++) {
    const r = sorteio[i], jog = i === 7, carro = criaCarro(jog ? cor : r.color, jog ? modelo.modelo : CARS[Math.random() * 3 | 0].modelo, jog); scene.add(carro.g);
    carros.push({ carro, jog, nome: jog ? 'Você' : r.name, url: r?.url, cor: jog ? cor : r.color, m: modelo, s: -10 - i * 8.5, l: (i % 2 ? 3.1 : -3.1) * at.e, v: 0, a: 0, slip: 0, st: 0, nitro: jog ? .35 : 0, usando: false, drift: 0, tDrift: 0, volta: 0, fim: 0, skill: sk * (1.035 - i * .011), faixa: (Math.random() - .5) * 3, tFaixa: 0, desvio: 0, lugar: i + 1, tb: 0, inc: 0, tVolta: 0 });
  }
  eu = carros[7]; classifica(0); coloca(0, 0);
}

function jogador(c, E, dt) {
  const m = c.m, k = at.curvatura(c.s);
  c.st += (E.dir - c.st) * Math.min(1, dt * (E.dir ? 7 : 10));
  // vácuo atrás de um rival
  c.vacuo = carros.some((r) => r !== c && r.s - c.s > 3 && r.s - c.s < 26 && Math.abs(r.l - c.l) < 1.6) && c.v > 40;
  c.usando = E.nitro && c.nitro > 0.01 && c.v > 12 && !c.fim;
  if (c.usando) c.nitro = Math.max(0, c.nitro - dt * .34); else if (c.vacuo) c.nitro = Math.min(1, c.nitro + dt * .1);
  const top = m.top * (c.usando ? 1.27 : 1) * (c.vacuo ? 1.05 : 1) * (c.drift ? .93 : 1);
  let ac = 0;
  if (E.acel) ac = c.v < top ? m.acc * (c.usando ? 1.75 : 1) * Math.pow(1 - Math.pow(c.v / top, 2.2), .8) * E.acel : -7; else ac = -4 - c.v * .05;
  if (E.freio) ac = c.v > .5 ? -40 * E.freio : 0;
  c.v = Math.max(0, c.v + ac * dt);
  // drift: segura espaço numa curva; soltar depois de um tempo dá um empurrão
  if (!c.drift && E.drift && Math.abs(c.st) > .25 && c.v > 20) { c.drift = Math.sign(c.st); c.tDrift = 0; }
  if (c.drift && (!E.drift || c.v < 16)) { if (c.tDrift > .7) { c.v += Math.min(7, 2 + c.tDrift * 2.5); evento.drift(c.tDrift); } c.drift = 0; }
  const max = m.grip / Math.max(c.v, 12);
  let giro, slip;
  if (c.drift) {
    c.tDrift += dt; const q = c.st * c.drift * .5 + .5; giro = c.drift * (.22 + .78 * q) * max * 1.5; slip = c.drift * (.26 + .3 * q);
    c.nitro = Math.min(1, c.nitro + dt * .21 * m.drift);
  } else {
    // a pista ajuda um pouco: o carro acompanha parte da curva sozinho
    giro = lim(k * c.v * .62 + c.st * (1.75 - c.v * .0115) - (Math.abs(c.st) < .1 ? c.a * 1.5 : 0), -max, max) * Math.min(1, c.v / 7); slip = giro * .05 * Math.min(1, c.v / 30);
  }
  c.slip += (slip - c.slip) * Math.min(1, dt * (c.drift ? 5 : 6.5));
  const ds = c.v * Math.cos(c.a) / (1 - k * c.l);
  c.a = lim(c.a + (giro - k * ds) * dt, -.9, .9); c.s += ds * dt; c.l += c.v * Math.sin(c.a) * dt;
  if (!at.esquinas && Math.abs(c.l) > 7.6 * at.e && c.v > 34) c.v -= 13 * dt; // acostamento de terra segura o carro
  if (Math.abs(c.l) > at.muro) {
    if (c.v > 22) c.v -= 16 * dt; // raspar no muro custa caro
    const lado = Math.sign(c.l), imp = Math.max(0, Math.sin(c.a) * lado) * c.v; c.l = lado * at.muro;
    if (c.a * lado > 0) c.a = -lado * Math.min(.05, imp * .003);
    if (imp > .6) { c.v *= 1 - lim(imp * .017, .012, .4); if (imp > 3 || c.tb <= 0) { evento.bate(lim(imp / 16, .12, 1)); c.tb = .18; } c.drift = 0; }
    at.ponto(c.s, c.l + lado * .8, o); if (c.v > 12) faisca(o.x, o.y + .5, o.z, o.tx * c.v * .6, o.tz * c.v * .6);
  }
}

function rival(c, dt, largou) {
  if (!largou) return;
  let km = 0; for (let d = 6; d < 26 + c.v * 1.15; d += at.esquinas ? 7 : 13) { const k = at.curvatura(c.s + d); if (Math.abs(k) > Math.abs(km)) km = k; }
  const fo = NIVEIS[nivelAtual].elastico, elast = lim(1 + (eu.s - c.s - 12) / 1700, 1 - fo, 1 + fo); // mantém a briga perto
  const top = 72.5 * c.skill * elast, vc = elast * Math.sqrt(37 * c.skill * c.skill / Math.max(1e-4, Math.abs(km)));
  const alvo = Math.min(top, vc) * (c.fim ? .55 : 1);
  c.v += lim(alvo - c.v, -34 * dt, 18.5 * Math.pow(Math.max(.05, 1 - c.v / (top * 1.12)), .75) * dt * c.skill);
  c.tFaixa -= dt; if (c.tFaixa < 0) { c.tFaixa = 2 + Math.random() * 4; c.faixa = (Math.random() - .5) * 5; }
  let q = lim(km * 620, -5, 5) + c.faixa * (1 - Math.min(1, Math.abs(km) * 90)), des = 0;
  for (const r of carros) { const d = r.s - c.s; if (r !== c && d > 0 && d < 7 + Math.max(0, c.v - r.v) * 1.6 && Math.abs(r.l - c.l) < 2.4) des = r.l > 0 ? -3.4 : 3.4, q = r.l + des; }
  const dl = lim((lim(q, 2.1 - at.muro, at.muro - 2.1) - c.l) * 1.1, -5.5, 5.5) * Math.min(1, c.v / 14); c.desvio += (dl - c.desvio) * Math.min(1, dt * 4);
  c.l = lim(c.l + c.desvio * dt, -at.muro, at.muro); c.a = c.v > 1 ? Math.atan2(c.desvio, c.v) : 0; c.st = lim(km * 60 + c.a * 3, -1, 1);
  const forte = Math.abs(km) * c.v * c.v > 31 ? Math.sign(km) * .16 : 0; c.slip += (forte - c.slip) * Math.min(1, dt * 3);
  c.s += c.v * dt / (1 - at.curvatura(c.s) * c.l);
}

export function passo(E, dt, largou) {
  for (const c of carros) { c.tb -= dt; if (c.jog && !c.fim) { if (largou) jogador(c, E, dt); } else rival(c, dt, largou); }
  // contato entre carros
  for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) {
    const a = carros[i], b = carros[j], ds = b.s - a.s, dl = b.l - a.l;
    if (Math.abs(ds) > 4.4 || Math.abs(dl) > 1.95) continue;
    const pl = 1.95 - Math.abs(dl), ps = 4.4 - Math.abs(ds), sl = Math.sign(dl) || 1;
    if (pl < ps) { a.l -= sl * pl * .5; b.l += sl * pl * .5; }
    else { const f = ds > 0 ? 1 : -1, r = (a.v - b.v) * f; a.s -= f * ps * .5; b.s += f * ps * .5; if (r > 0) { const t = (a.v + b.v) / 2; a.v = t - f * r * .18; b.v = t + f * r * .18; } }
    if ((a.jog || b.jog) && eu.tb <= 0) { eu.tb = .35; evento.encosta(lim(Math.abs(a.v - b.v) / 14 + .15, 0, 1)); at.ponto((a.s + b.s) / 2, (a.l + b.l) / 2, o); faisca(o.x, o.y + .5, o.z, o.tx * eu.v * .7, o.tz * eu.v * .7); }
  }
}

export function classifica(tempo) {
  const ord = [...carros].sort((a, b) => (a.fim && b.fim) ? a.fim - b.fim : a.fim ? -1 : b.fim ? 1 : b.s - a.s);
  ord.forEach((c, i) => { if (c.jog && i + 1 < c.lugar && tempo > 1) evento.passa(ord[i + 1]); c.lugar = i + 1; });
  for (const c of carros) {
    const v = Math.floor(c.s / at.L); if (v > c.volta) { c.volta = v; if (v >= at.voltas && !c.fim) c.fim = tempo; if (c.jog) evento.volta(v, tempo - c.tVolta); c.tVolta = tempo; }
  }
  return ord;
}

export function coloca(dt, noite) {
  for (const c of carros) {
    const p = at.ponto(c.s, c.l, o), ang = c.a + c.slip, ca = Math.cos(ang), sa = Math.sin(ang);
    Object.assign(c, { x: p.x, y: p.y + .03, z: p.z, fx: p.tx * ca + p.rx * sa, fz: p.tz * ca + p.rz * sa, tx: p.tx, tz: p.tz, rx: p.rx, rz: p.rz, ty: p.ty, sobe: p.ty * ca, rola: p.bank * ca, lat: at.curvatura(c.s) * c.v * c.v });
    posa(c, dt, noite);
  }
}
/* põe a malha no lugar e anima carroceria, rodas, fumaça e chamas */
export function posa(c, dt, noite) {
  const { carro, x, y, z, fx, fz, rx, rz } = c, g = carro.g; if (c.jog) U.carro.value.set(x, z, fx, fz);
  g.position.set(x, y, z); g.rotation.y = Math.atan2(fx, fz); g.rotation.x = -Math.atan(c.sobe); g.rotation.z = c.rola;
  // a carroceria inclina com a força lateral e a frenagem
  const lat = lim(c.lat * .0011 + c.slip * .06, -.06, .06); c.inc += (lat - c.inc) * Math.min(1, dt * 6);
  const dv = dt ? (c.v - (c.va ?? c.v)) / dt : 0; c.va = c.v; c.dv = (c.dv ?? 0) + (dv - (c.dv ?? 0)) * Math.min(1, dt * 7);
  carro.corpo.rotation.z = c.inc; carro.corpo.rotation.x = -lim(c.dv * .0011, -.035, .022); carro.corpo.position.y = Math.sin((c.s ?? 0) * 1.9) * .004 * Math.min(1, Math.abs(c.v) / 30);
  carro.freio.value = c.dv < -9 || c.para ? 1 : 0; carro.anima(c.v, dt, c.st - c.slip * 1.6, noite);
  if (dt && (c.drift || Math.abs(c.slip) > .13) && c.v > 15) for (const l of [-.8, .8]) if (Math.random() < .55) fumaca(x - fx * 1.4 + rx * l, y + .15, z - fz * 1.4 + rz * l, c.drift ? .8 : .35);
  if (dt && c.usando) for (const l of [-.34, .34]) chama(x - fx * 2.45 + rx * l, y + .42, z - fz * 2.45 + rz * l, fx * c.v * .82, fz * c.v * .82);
}
