/* Mundo aberto: direção livre pela cidade, pelos acessos e pelas pistas.
   O carro só anda dentro de zonas conhecidas; na borda, desliza. */
import { CIDADE, CARS } from './config.js';
import { RET, acessos, noAcesso, costa, serra, naPraia, areia } from './pista.js';
import { obstaculos, nivelMar } from './praia.js';
import { scene } from './luz.js';
import { criaCarro } from './carro.js';
import { paredes, vagas, troncos } from './cidade.js';
import { posa, evento, carros, limpaGrade, defineEu } from './corrida.js';
import { faisca, solta } from './efeitos.js';

const lim = (v, a, b) => Math.max(a, Math.min(b, v)), { X, Z, h: H, rua } = CIDADE, o = {};
const dentro = (x, z, f = 1.3) => x > RET.x0 + f && x < RET.x1 - f && z > RET.z0 + f && z < RET.z1 - f;
function local(p, x, z) { const q = p.maisPerto(x, z, p === costa ? 3 : 1); if (!q) return null; const i = q.i; q.s += (x - p.px[i]) * p.tx[i] + (z - p.pz[i]) * p.tz[i]; return q; }
/* zona e altura do chão num ponto; null = fora do mapa dirigível */
function chao(x, z) {
  if (dentro(x, z)) { const dx = Math.min(...X.map((q) => Math.abs(q - x))), dz = Math.min(...Z.map((q) => Math.abs(q - z))); return { t: 'c', y: H + .15 * lim(Math.min(dx, dz) - rua + .5, 0, 1) }; }
  for (const a of acessos) { const e = noAcesso(a, x, z); if (e.t > -3 && e.t < a.comp + 1 && Math.abs(e.q) < 7) return { t: 'a', a, y: e.y + .06 }; }
  for (const p of [costa, serra]) { const q = local(p, x, z); if (q && Math.abs(q.l) < p.muro) return { t: 'p', p, y: p.ponto(q.s, q.l, o).y }; if (p === costa && q && q.l > 0 && q.l < 84 && q.s > 62 && q.s < 428) return { t: 'b', s: q.s, l: q.l, y: areia(q.s, q.l) + (q.l < 21 ? .02 : 0) }; }
  return null;
}
export const pisoLivre = (x, z) => chao(x, z)?.y;
function prende(zona, x, z) {
  if (zona.t === 'b') { const q = local(costa, x, z); if (!q) return null; costa.ponto(lim(q.s, 62.02, 427.98), lim(q.l, 7, 83.98), o); return [o.x, o.z]; }
  if (zona.t === 'c') return [lim(x, RET.x0 + 1.31, RET.x1 - 1.31), lim(z, RET.z0 + 1.31, RET.z1 - 1.31)];
  if (zona.t === 'a') { const a = zona.a, e = noAcesso(a, x, z), q = lim(e.q, -6.99, 6.99), t = lim(e.t, -2.9, a.comp + .9); return [a.ax + a.dx * t - a.dz * q, a.az + a.dz * t + a.dx * q]; }
  const q = local(zona.p, x, z); if (!q) return null; zona.p.ponto(q.s, lim(q.l, .01 - zona.p.muro, zona.p.muro - .01), o); return [o.x, o.z];
}

let todos = null; const solidos = () => todos ??= [...paredes, ...troncos];
let c = null; export const trafego = []; let vagaAtual = null; export const vaga = () => vagaAtual;
export function entraLivre(modelo, cor, onde) {
  limpaGrade(); const carro = criaCarro(cor, modelo.modelo, true); scene.add(carro.g);
  c = { carro, jog: true, nome: 'Você', cor, m: modelo, x: onde.x, z: onde.z, h: onde.ang, v: 0, vy: 0, st: 0, slip: 0, drift: 0, tDrift: 0, nitro: .5, usando: false, tb: 0, inc: 0, s: 0, sobe: 0, rola: 0, lat: 0, ty: 0, zona: null };
  carros.push(c); defineEu(c); let g = chao(c.x, c.z); if (!g) { c.x = X[2] + 4; c.z = Z[2]; c.h = 0; g = chao(c.x, c.z); } c.zona = g; c.y = g.y; for (const t of trafego) t.carro.g.visible = true; atualiza(0, 0); return c;
}
export const saiLivre = () => { for (const t of trafego) t.carro.g.visible = false; vagaAtual = null; };

function bate(nx, nz, f) { // n aponta para fora do obstáculo
  const vx = Math.sin(c.h) * Math.sign(c.v || 1), vz = Math.cos(c.h) * Math.sign(c.v || 1), k = -(vx * nx + vz * nz); if (k <= 0) return; const imp = k * Math.abs(c.v);
  // gira para acompanhar a parede e perde a parte da velocidade que ia contra ela
  const lado = Math.sign(vx * nz - vz * nx); if (c.v > 0) c.h += lado * Math.min(.09, k * .12) * (k > .93 ? 0 : 1);
  c.v *= 1 - Math.min(.92, k * k * f + .01); c.drift = 0; if (imp > 3 && c.tb <= 0) { evento.bate(lim(imp / 20, .12, 1)); c.tb = .25; faisca(c.x - nx * .9, c.y + .5, c.z - nz * .9, vx * c.v * .4, vz * c.v * .4); }
}
export function passoLivre(E, dt) {
  const m = c.m; c.tb -= dt; c.st += (E.dir - c.st) * Math.min(1, dt * (E.dir ? 7 : 10));
  c.usando = E.nitro && c.nitro > .01 && c.v > 8; c.nitro = lim(c.nitro + dt * (c.usando ? -.34 : .02), 0, 1);
  const top = m.top * (c.usando ? 1.27 : 1) * (c.drift ? .93 : 1); let ac = 0; c.para = false;
  if (E.acel && c.v >= -.1) ac = c.v < top ? m.acc * (c.usando ? 1.75 : 1) * Math.pow(1 - Math.pow(Math.max(0, c.v) / top, 2.2), .8) * E.acel : -7;
  else if (E.acel) ac = 26; else if (!E.freio) ac = -Math.sign(c.v) * Math.min(Math.abs(c.v) / dt, 4 + Math.abs(c.v) * .06);
  if (E.freio) { if (c.v > .6) { ac = -38 * E.freio; c.para = true; } else ac = c.v > -9 ? -9 * E.freio : 0; }
  c.v += ac * dt; if (!E.acel && !E.freio && Math.abs(c.v) < .15) c.v = 0;
  if (!c.drift && E.drift && Math.abs(c.st) > .25 && c.v > 13) { c.drift = Math.sign(c.st); c.tDrift = 0; }
  if (c.drift && (!E.drift || c.v < 9)) { if (c.tDrift > .7) { c.v += Math.min(7, 2 + c.tDrift * 2.5); evento.drift(c.tDrift); } c.drift = 0; }
  const max = m.grip * (c.fofo ? .72 : 1) / Math.max(Math.abs(c.v), 9); let giro, slip;
  if (c.drift) { c.tDrift += dt; const q = c.st * c.drift * .5 + .5; giro = c.drift * (.25 + .75 * q) * max * 1.55; slip = c.drift * (.26 + .32 * q); c.nitro = Math.min(1, c.nitro + dt * .21 * m.drift); }
  else { giro = lim(c.st * (2.25 - Math.abs(c.v) * .013), -max, max) * lim(c.v / 6, -1, 1); slip = giro * .05 * lim(c.v / 25, 0, 1); }
  c.slip += (slip - c.slip) * Math.min(1, dt * 5.5); c.h -= giro * dt; c.lat = giro * c.v;
  let x = c.x + Math.sin(c.h) * c.v * dt, z = c.z + Math.cos(c.h) * c.v * dt; c.s += c.v * dt;
  // prédios: dois círculos, um em cada ponta do carro
  const solido = dentro(x, z, -4) ? solidos() : c.zona.t === 'b' || c.zona.t === 'p' ? obstaculos : null;
  if (solido) for (const e of [1.35, -1.35]) for (const [x0, z0, x1, z1] of solido) {
    const qx = x + Math.sin(c.h) * e, qz = z + Math.cos(c.h) * e, r = .98, dx = qx - lim(qx, x0, x1), dz = qz - lim(qz, z0, z1), d = Math.hypot(dx, dz); if (d >= r) continue;
    let nx, nz, p; if (d > 1e-4) { nx = dx / d; nz = dz / d; p = r - d; } else { const l = [[qx - x0, -1, 0], [x1 - qx, 1, 0], [qz - z0, 0, -1], [z1 - qz, 0, 1]].sort((a, b) => a[0] - b[0])[0]; [p, nx, nz] = l; p += r; }
    x += nx * p; z += nz * p; bate(nx, nz, .9);
  }
  for (const t of trafego) { const dx = x - t.x, dz = z - t.z, d = Math.hypot(dx, dz); if (d < 2.7 && d > .01) { x += dx / d * (2.7 - d); z += dz / d * (2.7 - d); bate(dx / d, dz / d, .5); t.espera = 1.2; } }
  let g = chao(x, z);
  if (!g) { const q = prende(c.zona, x, z) ?? [c.x, c.z], dx = q[0] - x, dz = q[1] - z, d = Math.hypot(dx, dz); [x, z] = q; if (d > 1e-5) bate(dx / d, dz / d, .8); g = chao(x, z); if (!g) { x = c.x; z = c.z; g = chao(x, z) ?? c.zona; c.v *= .5; } }
  c.x = x; c.z = z; c.zona = g; c.y += (g.y - c.y) * Math.min(1, dt * 22); praia(g, dt);
}
/* areia segura o carro; água segura mais, e no fundo o mar devolve à avenida */
function praia(g, dt) {
  c.fofo = g.t === 'b' && g.l > 21; c.agua = c.fofo && g.l > 45 ? Math.max(0, nivelMar(g.s, g.l) - g.y) : 0; if (!c.fofo) { c.fundo = 0; return; }
  c.v -= c.v * dt * (.42 + Math.min(1.2, c.agua) * 1.9); const v = Math.abs(c.v), lado = Math.random() < .5 ? -.85 : .85, px = c.x - c.fx * 1.3 + c.rx * lado, pz = c.z - c.fz * 1.3 + c.rz * lado;
  if (c.agua > .05 && v > 2.5) { if (Math.random() < .75) solta(px + c.fx * 2.6 * Math.random(), g.y + c.agua * .7, pz + c.fz * 2.6 * Math.random(), c.rx * lado * v * .28 + (Math.random() - .5) * 2, 1.4 + v * .13, c.rz * lado * v * .28 + (Math.random() - .5) * 2, .55, .22, 1.5, .8, .88, .92, .5, 9); }
  else if (v > 7 && Math.random() < .3) solta(px, g.y + .1, pz, (Math.random() - .5) * 2, .8 + Math.random(), (Math.random() - .5) * 2, .7, .35, 2.4, .5, .4, .27, .22, 2);
  c.fundo = c.agua > 1.05 ? (c.fundo ?? 0) + dt : 0; if (c.fundo > .7 || g.l > 80) evento.mar?.();
}
/* de volta à avenida, de frente para a praia */
export function saiDoMar() { const a = acessos[0], t = 14; Object.assign(c, { x: a.ax - 3.4, z: a.az + t, h: 0, v: 0, slip: 0, drift: 0, st: 0, sobe: 0, rola: 0, fundo: 0, fofo: false, agua: 0 }); c.zona = chao(c.x, c.z); c.y = c.zona.y; atualiza(0, 0); }
export function atualiza(dt, noite) {
  const s = Math.sin(c.h), k = Math.cos(c.h), cs = Math.cos(c.slip), sn = Math.sin(c.slip); c.tx = s; c.tz = k; c.rx = -k; c.rz = s; c.fx = s * cs + c.rx * sn; c.fz = k * cs + c.rz * sn;
  const y = (d, l) => chao(c.x + s * d + c.rx * l, c.z + k * d + c.rz * l)?.y ?? c.y, a = lim((y(1.6, 0) - y(-1.6, 0)) / 3.2, -.35, .35), b = lim((y(0, -.8) - y(0, .8)) / 1.6, -.15, .15), q = dt ? Math.min(1, dt * 9) : 1;
  c.sobe += (a - c.sobe) * q; c.rola += (b - c.rola) * q; c.ty = c.sobe; posa(c, dt, noite); vagaAtual = null;
  for (const v of vagas) { const dx = c.x - v.x, dz = c.z - v.z, sa = Math.sin(v.ang), ca = Math.cos(v.ang); if (Math.abs(dx * ca - dz * sa) < v.w / 2 + .6 && Math.abs(dx * sa + dz * ca) < v.d / 2 + 1.4) vagaAtual = v; }
}

/* --- trânsito: anda pela malha de ruas na mão direita --- */
const DIR = [[0, 1], [1, 0], [0, -1], [-1, 0]], no = (i, j) => i >= 0 && j >= 0 && i < X.length && j < Z.length;
function trecho(t) { // reta de um cruzamento ao próximo, depois a curva
  const [dx, dz] = DIR[t.d], i2 = t.i + dx, j2 = t.j + dz, op = [0, 1, 3].map((k) => (t.d + k) % 4).filter((d) => no(i2 + DIR[d][0], j2 + DIR[d][1])), n = op[Math.random() * op.length | 0], f = 3.6, [ex, ez] = DIR[n], P = (i, j, a, b, k) => [X[i] + a * k - b * f, Z[j] + b * k + a * f];
  t.p = [P(t.i, t.j, dx, dz, 10), P(i2, j2, dx, dz, -10)]; const s = P(i2, j2, ex, ez, 10), q = n === t.d ? [(t.p[1][0] + s[0]) / 2, (t.p[1][1] + s[1]) / 2] : dx ? [s[0], t.p[1][1]] : [t.p[1][0], s[1]]; t.p.push(q, s); t.r = Math.hypot(t.p[1][0] - t.p[0][0], t.p[1][1] - t.p[0][1]); t.c = n === t.d ? 20 : 17; t.prox = [i2, j2, n]; t.u = 0;
}
export function criaTrafego(n) {
  const cor = [0xe0a02c, 0x6f8b96, 0xf0e9dc, 0x7a2d2d, 0x39523f, 0x2b2f38];
  for (let k = 0; k < n; k++) { const carro = criaCarro(cor[k % 6], CARS[k % 3].modelo); scene.add(carro.g); const t = { carro, cor: cor[k % 6], i: 1 + k % 3, j: k % 3, d: k % 4, v: 10, st: 0, slip: 0, inc: 0, lat: 0, s: 0, sobe: 0, rola: 0, y: H, espera: 0 }; while (!no(t.i + DIR[t.d][0], t.j + DIR[t.d][1])) t.d = (t.d + 1) % 4; trecho(t); t.u = Math.random() * 40; trafego.push(t); }
}
export function andaTrafego(dt, noite) {
  for (const t of trafego) {
    const fx = t.fx ?? 0, fz = t.fz ?? 1; let alvo = t.u > t.r - 12 ? 7 : 12; t.espera -= dt;
    for (const q of [c, ...trafego]) if (q !== t && q) { const dx = q.x - t.x, dz = q.z - t.z, a = dx * fx + dz * fz; if (a > 0 && a < 11 && Math.abs(dx * fz - dz * fx) < 2.3) alvo = 0; } if (t.espera > 0) alvo = 0;
    t.para = alvo < t.v - 1; t.v += lim(alvo - t.v, -18 * dt, 5 * dt); t.u += t.v * dt; t.s += t.v * dt; if (t.u > t.r + t.c) { const u = t.u - t.r - t.c;[t.i, t.j, t.d] = t.prox; trecho(t); t.u = u; }
    const [a, b, q, s] = t.p; let x, z, gx, gz; if (t.u < t.r) { const k = t.u / t.r; x = a[0] + (b[0] - a[0]) * k; z = a[1] + (b[1] - a[1]) * k; gx = b[0] - a[0]; gz = b[1] - a[1]; } else { const k = (t.u - t.r) / t.c, n = 1 - k; x = n * n * b[0] + 2 * n * k * q[0] + k * k * s[0]; z = n * n * b[1] + 2 * n * k * q[1] + k * k * s[1]; gx = n * (q[0] - b[0]) + k * (s[0] - q[0]); gz = n * (q[1] - b[1]) + k * (s[1] - q[1]); }
    const d = Math.hypot(gx, gz) || 1; t.x = x; t.z = z; t.fx = gx / d; t.fz = gz / d; t.rx = -t.fz; t.rz = t.fx; posa(t, dt, noite);
  }
}
/* a câmera encurta para não entrar em prédio */
export const livreDePredio = (x, z) => !paredes.some(([x0, z0, x1, z1]) => x > x0 - .5 && x < x1 + .5 && z > z0 - .5 && z < z1 + .5);
