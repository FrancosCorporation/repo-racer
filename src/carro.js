/* Três carros originais, esculpidos por perfis. Cada modelo é um conjunto de
   curvas (largura, capô, ombro, soleira, teto) e a lataria é a superfície
   P(u, z): u anda pelos pontos da seção, do eixo do capô até a soleira. Pontos
   marcados como vinco viram arestas nítidas; os outros ficam macios. */
import * as THREE from 'three/webgpu';
import { vec3, vec4, uniform, attribute, step } from 'three/tsl';
import { U } from './luz.js';

const mix = (a, b, t) => a + (b - a) * t;
/* interpolação suave por tabela */
function tab(t) {
  const n = t.length;
  return (z) => {
    if (z <= t[0][0]) return t[0][1]; if (z >= t[n - 1][0]) return t[n - 1][1];
    let i = 0; while (z > t[i + 1][0]) i++;
    const h = t[i + 1][0] - t[i][0], x = (z - t[i][0]) / h;
    const inc = (j) => { const a = t[Math.max(0, j - 1)], b = t[Math.min(n - 1, j + 1)]; return (b[1] - a[1]) / (b[0] - a[0]); };
    const m0 = inc(i) * h, m1 = inc(i + 1) * h, x2 = x * x, x3 = x2 * x;
    return (2 * x3 - 3 * x2 + 1) * t[i][1] + (x3 - 2 * x2 + x) * m0 + (3 * x2 - 2 * x3) * t[i + 1][1] + (x3 - x2) * m1;
  };
}

/* --- fichas dos modelos (metros; z para a frente) --- */
export const FICHAS = {
  // motor central, baixo e em cunha
  cunha: {
    z0: -2.2, z1: 2.26, zf: 1.38, zt: -1.3, r: .35, x: .84, prof: [.07, .13], car: .6, quina: .955,
    larg: [[-2.2, .85], [-1.9, .95], [-1.3, 1.0], [-.6, .945], [.3, .92], [1.38, .975], [1.85, .93], [2.26, .72]],
    topo: [[-2.2, .86], [-1.6, .93], [-.9, .92], [.6, .80], [1.38, .70], [1.95, .57], [2.26, .48]],
    ombro: [[-2.2, .81], [-1.7, .885], [-1.3, .905], [-.5, .79], [.4, .735], [1.38, .785], [1.85, .64], [2.26, .45]],
    base: [[-2.2, .36], [-1.8, .22], [-1.3, .16], [1.9, .15], [2.26, .2]],
    teto: [[-1.62, .925], [-.8, 1.085], [-.35, 1.15], [0, 1.145], [.35, 1.05], [1.02, .76]], cb: .79, ct: .56, tr: -.62, tf: .1, col: -.42, porta: [-.42, .66]
  },
  // gran turismo: capô comprido, traseira caída
  gt: {
    z0: -2.16, z1: 2.36, zf: 1.46, zt: -1.2, r: .35, x: .795, prof: [.13, .15], car: .56, quina: .93,
    larg: [[-2.16, .70], [-1.8, .86], [-1.2, .945], [-.45, .875], [.6, .865], [1.46, .925], [1.95, .85], [2.36, .60]],
    topo: [[-2.16, .74], [-1.7, .87], [-1, .92], [.4, .915], [1.4, .875], [1.95, .79], [2.36, .66]],
    ombro: [[-2.16, .70], [-1.7, .83], [-1.2, .895], [-.35, .81], [.6, .80], [1.46, .885], [1.95, .79], [2.36, .62]],
    base: [[-2.16, .40], [-1.8, .26], [-1.2, .18], [1.8, .17], [2.36, .27]],
    teto: [[-1.98, .85], [-1.2, 1.10], [-.62, 1.235], [-.28, 1.255], [.06, 1.205], [.72, .92]], cb: .745, ct: .53, tr: -.62, tf: .02, col: -.62, porta: [-.52, .62]
  },
  // compacto de rali: caixa, para-lamas largos, asa alta
  rali: {
    z0: -1.96, z1: 2.02, zf: 1.25, zt: -1.22, r: .345, x: .83, prof: [.035, .05], car: .66, quina: .975,
    larg: [[-1.96, .87], [-1.68, .955], [-1.22, .985], [-.78, .885], [.7, .88], [1.2, .98], [1.62, .955], [2.02, .86]],
    topo: [[-1.96, .92], [-1.5, .965], [-.8, .955], [.7, .935], [1.3, .885], [1.8, .815], [2.02, .775]],
    ombro: [[-1.96, .88], [-1.5, .925], [-1.22, .935], [-.7, .895], [.7, .885], [1.22, .885], [1.8, .79], [2.02, .74]],
    base: [[-1.96, .34], [-1.7, .25], [-1.2, .2], [1.7, .19], [2.02, .21]],
    teto: [[-1.76, .97], [-1.32, 1.29], [-.95, 1.355], [-.1, 1.38], [.2, 1.33], [.88, .925]], cb: .80, ct: .635, tr: -1.2, tf: .13, col: -.46, porta: [-.44, .72]
  }
};
const VINCO = [0, 0, 0, 0, 1, 0, 1, 0, 1, 1, 1, 0], NS = 11;

/* --- malhas --- */
/* normais por ângulo: dobras acima do limite ficam vivas */
function vinca(pos, ix, ang = .42) {
  const nf = ix.length / 3, fn = new Float32Array(nf * 3), inc = Array.from({ length: pos.length / 3 }, () => []), lim = Math.cos(ang);
  for (let f = 0; f < nf; f++) {
    const [a, b, c] = [ix[f * 3] * 3, ix[f * 3 + 1] * 3, ix[f * 3 + 2] * 3];
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    fn[f * 3] = uy * vz - uz * vy; fn[f * 3 + 1] = uz * vx - ux * vz; fn[f * 3 + 2] = ux * vy - uy * vx; for (let k = 0; k < 3; k++) inc[ix[f * 3 + k]].push(f);
  }
  const P = [], Nn = [], I = [], feito = new Map();
  for (let f = 0; f < nf; f++) for (let k = 0; k < 3; k++) {
    const v = ix[f * 3 + k], x = fn[f * 3], y = fn[f * 3 + 1], z = fn[f * 3 + 2], m = Math.hypot(x, y, z) || 1; let sx = 0, sy = 0, sz = 0;
    for (const g of inc[v]) { const a = fn[g * 3], b = fn[g * 3 + 1], c = fn[g * 3 + 2], n = Math.hypot(a, b, c); if (n && (a * x + b * y + c * z) / (n * m) > lim) { sx += a; sy += b; sz += c; } }
    const n = Math.hypot(sx, sy, sz) || 1, key = v * 8e6 + Math.round((sx / n + 1) * 99) * 40000 + Math.round((sy / n + 1) * 99) * 200 + Math.round((sz / n + 1) * 99);
    let q = feito.get(key); if (q === undefined) { q = P.length / 3; feito.set(key, q); P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); Nn.push(sx / n, sy / n, sz / n); } I.push(q);
  }
  return geo(P, I, Nn);
}
function geo(pos, ix, nor) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals(); return g; }
function junta(gs) {
  const pos = [], nor = [], ix = [];
  for (const g of gs.flat()) {
    const k = pos.length / 3, p = g.attributes.position.array, n = g.attributes.normal.array, id = g.index?.array ?? [...Array(p.length / 3).keys()];
    for (const v of p) pos.push(v); for (const v of n) nor.push(v); for (const i of id) ix.push(i + k);
  }
  return geo(pos, ix, nor);
}
/* grade f(i, j) → [x, y, z]; com espelho, repete do outro lado */
function grade(f, nu, nv, espelho = true, ang) {
  const pos = [], ix = [];
  for (const l of espelho ? [1, -1] : [1]) { const k = pos.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = f(i / nu, j / nv); pos.push(q[0] * l, q[1], q[2]); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = k + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; l > 0 ? ix.push(a, c, b, b, c, d) : ix.push(a, b, c, b, d, c); } }
  return ang ? vinca(pos, ix, ang) : geo(pos, ix);
}
const cx = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
const tubo = (r, h, x, y, z, n = 18, r2 = r, aberto = false) => new THREE.CylinderGeometry(r, r2, h, n, 1, aberto).rotateX(Math.PI / 2).translate(x, y, z);
const anel = (r, e, x, y, z, n = 26) => new THREE.TorusGeometry(r, e, 6, n).translate(x, y, z);
const par = (f) => [f(1), f(-1)];

/* --- superfície de um modelo --- */
function forma(F) {
  const larg = tab(F.larg), topo = tab(F.topo), ombro = tab(F.ombro), base = tab(F.base), teto = tab(F.teto), memo = new Map();
  const secao = (z) => {
    const k = Math.round(z * 1e4); let p = memo.get(k); if (p) return p;
    const w = larg(z), t = topo(z), o = ombro(z), b = base(z), c = mix(b, o, F.car);
    p = [[0, t], [.42 * w, t - .006], [.74 * w, mix(t, o, .5) + .006], [.89 * w, o + .006], [F.quina * w, o - .026], [.988 * w, o - .09], [w, c], [.968 * w, mix(c, b, .45)], [.95 * w, b + .15], [.985 * w, b + .10], [.975 * w, b], [.5 * w, b]];
    memo.set(k, p); return p;
  };
  const cru = (u, z) => {
    const p = secao(z), i = Math.min(NS - 1, Math.max(0, Math.floor(u))), t = u - i, b = p[i], d = p[i + 1], t2 = t * t, t3 = t2 * t;
    const e = (k) => { const s = d[k] - b[k], m0 = i === 0 ? (k ? 0 : s) : VINCO[i] ? s : (d[k] - p[i - 1][k]) * .5, m1 = i + 1 === NS || VINCO[i + 1] ? s : (p[i + 2][k] - b[k]) * .5; return (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * d[k] + (t3 - t2) * m1; };
    return [Math.max(0, e(0)), e(1), z];
  };
  const fora = (S, u, z, d, u1) => {
    const r = S(u, z); if (!d) return r; const e = .02, a = S(Math.min(u1, u + e), z), b = S(Math.max(0, u - e), z), q = S(u, z + .01), s = S(u, z - .01);
    const v1 = [a[0] - b[0], a[1] - b[1]], v2 = [q[0] - s[0], q[1] - s[1], .02], nx = v1[1] * v2[2], ny = -v1[0] * v2[2], nz = v1[0] * v2[1] - v1[1] * v2[0], m = -d / (Math.hypot(nx, ny, nz) || 1);
    return [r[0] + nx * m, r[1] + ny * m, r[2] + nz * m];
  };
  const P = (u, z, d = 0) => fora(cru, u, z, d, NS);
  // cabine: a quina da seção desenha a coluna dianteira e a traseira sozinha
  const cinta = (z) => mix(topo(z), ombro(z), .62) - .015, H = Math.max(...F.teto.map((p) => p[1] - cinta(p[0])));
  const cab = (u, z) => {
    const b = cinta(z), h = Math.max(b + .004, teto(z)), a = h - b, k = Math.min(1, a / H), bw = Math.min(F.cb, larg(z) * .86), rw = mix(bw, F.ct, Math.pow(k, .9));
    const p = [[0, h], [.6 * rw, h - .02 * k], [rw, b + a * .88], [mix(rw, bw, .56) + .018 * k, b + a * .42], [bw, b - .02]], i = Math.min(3, Math.floor(u)), t = u - i, q = p[i], d = p[i + 1];
    const e = (j) => { const s = d[j] - q[j], v = (n) => n === 2 || n === 4; const m0 = i === 0 ? (j ? 0 : s) : v(i) ? s : (d[j] - p[i - 1][j]) * .5, m1 = v(i + 1) ? s : (p[i + 2][j] - q[j]) * .5, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * q[j] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * d[j] + (t3 - t2) * m1; };
    return [Math.max(0, e(0)), e(1), z];
  };
  const PC = (u, z, d = 0) => fora(cab, u, z, d, 4);
  // ponta (s = 1 frente, -1 traseira): calota rasa a partir do último perfil
  const ponta = (s) => {
    const z = s > 0 ? F.z1 : F.z0, dep = F.prof[s > 0 ? 1 : 0], cy = (topo(z) + base(z)) / 2, cont = []; for (let i = 0; i <= NS * 4; i++) { const q = cru(i / 4, z); cont.push([q[0], q[1] - cy]); } cont.push([0, base(z) - cy]);
    const zk = (k) => z + s * dep * Math.pow(Math.max(0, 1 - k * k), .62);
    const em = (x, y, d = 0) => { x = Math.abs(x); y -= cy; const m = Math.hypot(x, y) || 1e-6; let raio = .2; for (let i = 0; i < cont.length - 1; i++) { const [ax, ay] = cont[i], [bx, by] = cont[i + 1], ex = bx - ax, ey = by - ay, dt = x * ey - y * ex; if (Math.abs(dt) < 1e-9) continue; const t = (ax * ey - ay * ex) / dt, w = (ax * y - ay * x) / dt; if (t > 0 && w >= -1e-4 && w <= 1.0001) { raio = t * m; break; } } return zk(Math.min(1, m / raio)) + s * d; };
    return { cy, cont, zk, em, s };
  };
  return { F, P, PC, ponta, larg, topo, ombro, base, teto, cinta };
}

function lataria(S, q) {
  const { F, P } = S, R = F.r + .062, us = []; for (let i = 0; i < NS; i++) { const n = i < 3 || i === 6 || i === 7 ? Math.round(4 * q) : i === 5 ? 3 : 2; for (let k = 0; k < Math.max(1, n); k++) us.push(i + k / Math.max(1, n)); } us.push(NS);
  const zs = [], nz = Math.round(120 * q); for (let j = 0; j <= nz; j++) zs.push(mix(F.z0, F.z1, j / nz));
  const pos = [], dentro = [], ix = [], C = us.length * 2 - 1, meio = us.length - 1;
  for (const z of zs) for (let c = 0; c < C; c++) {
    const u = us[Math.abs(c - meio)], p = P(u, z); let d = 0;
    if (u > 3.2) for (const zr of [F.zf, F.zt]) { const dy = p[1] - F.r, dz = z - zr, m = Math.hypot(dy, dz); if (m < R) { d = 1; if (m > .02) { p[1] = F.r + dy / m * R; p[2] = zr + dz / m * R; } } }
    pos.push(c < meio ? -p[0] : p[0], p[1], p[2]); dentro.push(d);
  }
  for (let j = 0; j < nz; j++) for (let c = 0; c < C - 1; c++) { const a = j * C + c, b = a + 1, e = a + C, d = e + 1; if (!(dentro[a] && dentro[e] && dentro[b])) ix.push(a, e, b); if (!(dentro[b] && dentro[e] && dentro[d])) ix.push(b, e, d); }
  const l = [vinca(pos, ix, .36)];
  for (const s of [1, -1]) { // calotas
    const { cont, cy, zk } = S.ponta(s), loop = [...cont.map(([x, y]) => [x, y]), ...cont.slice(1, -1).reverse().map(([x, y]) => [-x, y])], n = loop.length, ps = [], id = [], AN = Math.max(3, Math.round(7 * q));
    for (let a = 0; a <= AN; a++) { const k = Math.cos(a / AN * Math.PI / 2); for (const [x, y] of loop) ps.push(x * k, cy + y * k, zk(k)); }
    for (let a = 0; a < AN; a++) for (let i = 0; i < n; i++) { const p = a * n + i, r = a * n + (i + 1) % n, t = p + n, v = r + n; s > 0 ? id.push(p, t, r, r, t, v) : id.push(p, r, t, r, v, t); }
    l.push(vinca(ps, id, .5));
  }
  // borda dos arcos: acompanha a lateral e dobra para dentro
  const xLat = (y, z) => { let m = .5; for (let u = 4; u <= 9; u += .25) { const a = P(u, z), b = P(u + .25, z); if ((a[1] - y) * (b[1] - y) <= 0) { m = mix(a[0], b[0], (a[1] - y) / ((a[1] - b[1]) || 1)); break; } } return m; };
  for (const zr of [F.zf, F.zt]) l.push(grade((a, b) => { const t = mix(-.32, Math.PI + .32, b), rr = R + [.075, .05, -.006, -.008][Math.round(a * 3)], y = F.r + Math.sin(t) * R, z = zr + Math.cos(t) * R; return [Math.max(xLat(Math.max(y, S.base(z) + .02), z), S.larg(zr) * .93) + [-.006, .014, .014, -.14][Math.round(a * 3)], F.r + Math.sin(t) * rr, zr + Math.cos(t) * rr]; }, 3, Math.round(26 * q) + 4, true, .5));
  return l;
}

/* --- peças comuns e específicas --- */
function constroi(nome, q) {
  const F = FICHAS[nome], S = forma(F), { P, PC } = S, fr = S.ponta(1), tr = S.ponta(-1), Zr = F.teto[0][0], Zf = F.teto.at(-1)[0];
  const pele = (u0, u1, z0, z1, d, nu = 4, nz = 8) => grade((a, b) => P(mix(u0, u1, a), mix(z0, z1, b), d), nu, nz);
  const cabine = (u0, u1, z0, z1, d, nu = 6, nz = 18, meio = false) => meio ? grade((a, b) => { const x = (a * 2 - 1) * u1, p = PC(Math.abs(x), mix(z0, z1, b), d); return [x < 0 ? -p[0] : p[0], p[1], p[2]]; }, nu * 2, nz, false, .5) : grade((a, b) => PC(mix(u0, u1, a), mix(z0, z1, b), d), nu, nz);
  const face = (T, x0, x1, y0, y1, d, inc = 0, meio = false) => grade((a, b) => { const y = mix(y0, y1, T.s > 0 ? b : 1 - b), x = mix(meio ? -x1 : x0, x1, a) + inc * (b - .5); return [x, y, T.em(x, y, d)]; }, meio ? 14 : 6, 4, !meio);
  const g = { lata: lataria(S, q), vidro: [], preto: [], farol: [], drl: [], cromo: [], lanterna: [], refletor: [] };
  // vidros: a cabine inteira é escura; teto e colunas pintados por cima
  g.vidro.push(cabine(0, 4, Zr, Zf, 0, 9, Math.round(44 * q), true));
  g.lata.push(cabine(0, 2.02, F.tr, F.tf, .009, 6, 14, true), cabine(1.9, 2.2, Zr + .02, Zf - .02, .010, 2, Math.round(40 * q)));
  g.lata.push(grade((a, b) => { const u = mix(2.1, 4, a), z = mix(Zr + .03, F.col - .28 - (u - 2) * .10, b); return PC(u, z, .009); }, 6, 10)); // coluna traseira
  g.preto.push(grade((a, b) => { const u = mix(2.15, 4, a), z = F.col + .02 + (u - 2) * .03 + (b - .5) * .06; return PC(u, z, .006); }, 6, 1)); // coluna central
  g.preto.push(cabine(3.86, 4, Zr + .05, Zf - .06, .012, 1, 30)); // borracha da cintura
  // portas, capô e maçaneta
  const [pt, pd] = F.porta, linha = (u0, u1, z0, z1) => g.preto.push(pele(u0, u1, z0, z1, .0025, u1 - u0 > 1 ? 14 : 1, z1 - z0 > .1 ? 16 : 1));
  linha(3.3, 8, pd, pd + .009); linha(3.3, 8, pt - .009, pt); linha(7.94, 8, pt, pd); g.preto.push(...par((l) => { const p = P(5.4, pt + .16, .012); return cx(.02, .022, .15, l * p[0], p[1], p[2]); }));
  const zc = nome === 'cunha' ? 1.1 : Zf + .07; g.preto.push(pele(2.3, 2.34, zc, F.z1 - .16, .0025, 1, 14), pele(0, 2.34, zc, zc + .009, .0025, 8, 1));
  // retrovisores
  g.lata.push(par((l) => new THREE.SphereGeometry(.1, 14, 10).scale(1.05, .62, .62).translate(l * (S.larg(Zf - .28) + .06), S.cinta(Zf - .3) + .13, Zf - .3))); g.preto.push(par((l) => cx(.16, .022, .06, l * (S.larg(Zf - .28) - .05), S.cinta(Zf - .3) + .085, Zf - .3, 0, 0, l * .3)));
  // assoalho, caixas de roda, limpadores
  g.preto.push(cx(1.5, .14, F.z1 - F.z0 - .5, 0, .26, 0), cx(1.0, .3, F.zf - F.zt - .5, 0, .45, 0)); for (const z of [F.zf, F.zt]) g.preto.push(par((l) => new THREE.CylinderGeometry(F.r + .058, F.r + .058, .36, 24, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).rotateY(Math.PI / 2).translate(l * (S.larg(z) - .22), F.r, z)));
  g.preto.push(par((l) => { const p = PC(.9, Zf - .16, .016); return cx(.5, .012, .018, l * .28, p[1] + .01, p[2] + .01, 0, l * .12, 0); }));
  // saias
  g.preto.push(par((l) => cx(.09, .045, F.zf - F.zt - .86, l * (S.larg(0) * .985), S.base(0) - .005, (F.zf + F.zt) / 2)));

  if (nome === 'cunha') {
    g.farol.push(pele(2.15, 3.55, 1.62, 2.1, .006, 6, 10)); g.drl.push(pele(3.55, 3.8, 1.55, 2.14, .009, 1, 12), pele(2.05, 2.15, 1.75, 2.1, .009, 1, 8)); for (const [u, z] of [[2.65, 1.76], [2.75, 1.94]]) g.refletor.push(par((l) => { const p = P(u, z, .012); return new THREE.SphereGeometry(.045, 12, 8).scale(1.1, .5, 1.1).translate(l * p[0], p[1], p[2]); }));
    g.preto.push(face(fr, .16, .62, .235, .38, .006, -.08), face(fr, 0, .13, .24, .33, .006, 0, true), pele(6.1, 8.8, 1.93, 2.2, .005, 5, 6)); g.preto.push(cx(1.5, .02, .3, 0, .145, 2.24), ...par((l) => cx(.02, .10, .34, l * .77, .19, 2.18)));
    // tomadas de ar laterais e do capô
    g.preto.push(pele(4.3, 7.4, -.86, -.56, .005, 8, 6), pele(.95, 1.65, 1.3, 1.56, .005, 4, 5)); g.lata.push(par((l) => { const p = P(5.6, -.55, .02); return cx(.018, .28, .06, l * p[0], p[1] - .04, p[2], 0, l * .3, .1 * l); }));
    // grelha do motor em persianas
    for (let i = 0; i < 5; i++) { const z = -.86 - i * .15; g.preto.push(cx(.86 - i * .05, .016, .10, 0, S.teto(z) + .018, z, -.32)); }
    g.preto.push(face(tr, 0, .78, .60, .80, .004, 0, true), face(tr, 0, .5, .44, .56, .004, 0, true)); for (const y of [.775, .625]) g.lanterna.push(face(tr, .2, .74, y - .009, y + .009, .014)); g.lanterna.push(face(tr, .725, .745, .62, .78, .014), face(tr, .2, .215, .62, .78, .014), face(tr, 0, .2, .768, .782, .014, 0, true));
    for (const x of [-.12, .12]) g.cromo.push(tubo(.062, .16, x, .50, F.z0 - .09, 22, .062, true), anel(.062, .009, x, .50, F.z0 - .17)); g.preto.push(tubo(.052, .02, -.12, .5, F.z0 - .06), tubo(.052, .02, .12, .5, F.z0 - .06));
    g.preto.push(cx(1.62, .03, .44, 0, .25, F.z0 + .1, .16)); for (let i = -3; i <= 3; i++) g.preto.push(cx(.018, .15, .46, i * .23, .28, F.z0 + .06, .1));
    g.preto.push(cx(1.72, .026, .30, 0, 1.17, -2.06, -.12), cx(1.72, .035, .02, 0, 1.2, -2.21, -.2), ...par((l) => cx(.022, .17, .36, l * .87, 1.16, -2.06)), ...par((l) => cx(.026, .27, .15, l * .5, 1.03, -1.98, .28)));
  } else if (nome === 'gt') {
    const zl = (x, y, d) => fr.em(x, y, d); for (const l of [1, -1]) { const x = .37, y = .565, z = zl(x, y, 0) - .05; g.lata.push(anel(.14, .022, l * x, y, z + .03)); g.preto.push(tubo(.128, .10, l * x, y, z - .01, 28)); g.cromo.push(anel(.124, .013, l * x, y, z + .045)); g.farol.push(new THREE.SphereGeometry(.118, 22, 10, 0, 6.3, 0, 1.35).rotateX(Math.PI / 2).scale(1, 1, .42).translate(l * x, y, z + .03)); g.refletor.push(tubo(.05, .01, l * x, y, z + .083, 18)); g.drl.push(anel(.092, .008, l * x, y, z + .062)); }
    // boca oval cromada com colmeia
    const oval = (k, d) => new THREE.TorusGeometry(1, k, 6, 40).scale(.27, .098, .11).translate(0, .41, zl(0, .41, d)); g.preto.push(new THREE.SphereGeometry(1, 24, 10).scale(.27, .098, .03).translate(0, .41, zl(0, .41, .002))); g.cromo.push(oval(.085, .012)); for (let i = -4; i <= 4; i++) g.cromo.push(cx(.006, .15 * Math.sqrt(1 - (i / 5) ** 2) + .02, .01, i * .052, .41, zl(0, .41, .034)));
    // para-choques finos, vincos e saídas de ar no capô
    for (const T of [fr, tr]) { const y = T.s > 0 ? .33 : .47; g.cromo.push(face(T, .3, T.s > 0 ? .56 : .66, y - .022, y + .022, .045)); }
    g.lata.push(grade((a, b) => { const x = (a - .5) * .5, z = mix(1.0, 1.72, b); return [x, S.topo(z) + .045 * Math.cos(x * Math.PI / .5) * Math.sin(b * Math.PI) ** .5 - .004, z]; }, 12, 12, false)); g.preto.push(grade((a, b) => { const x = (a - .5) * .34; return [x, S.topo(1.7) + mix(-.002, .034, b) * Math.cos(x * Math.PI / .4), 1.705 - b * .01]; }, 8, 2, false));
    for (let i = 0; i < 3; i++) g.preto.push(pele(5.3, 6.5, .92 + i * .085, .955 + i * .085, .005, 4, 1)); g.cromo.push(pele(6.52, 6.62, pt, pd + .12, .006, 1, 16), cabine(3.8, 3.88, Zr + .3, Zf - .08, .016, 1, 26));
    // lanternas redondas duplas
    for (const l of [1, -1]) for (const [x, r] of [[.50, .066], [.335, .056]]) { const z = tr.em(x, .61, 0); g.cromo.push(anel(r + .006, .009, l * x, .61, z - .012)); g.lanterna.push(new THREE.SphereGeometry(r, 16, 8, 0, 6.3, 0, 1.5).rotateX(-Math.PI / 2).scale(1, 1, .45).translate(l * x, .61, z - .008)); }
    g.cromo.push(...par((l) => tubo(.036, .22, l * .36, .30, F.z0 - .03, 16, .036, true)), ...par((l) => tubo(.036, .22, l * .45, .30, F.z0 - .03, 16, .036, true)));
    g.lata.push(grade((a, b) => { const x = (a - .5) * 1.16; return [x, S.topo(-2.06) + .055 * b * Math.cos(x * 1.9) + .004, -2.06 - .10 * b]; }, 14, 3, false));
  } else {
    // rali: faróis retangulares, faróis de milha, entradas quadradas
    g.preto.push(face(fr, 0, .80, .575, .735, .004, 0, true), face(fr, 0, .60, .26, .43, .004, 0, true), ...par((l) => cx(.13, .12, .02, l * .72, .345, fr.em(.72, .345, .006))));
    for (const l of [1, -1]) for (const x of [.69, .52]) { const z = fr.em(x, .655, 0); g.farol.push(cx(.15, .118, .03, l * x, .655, z + .012)); g.refletor.push(tubo(.036, .012, l * x, .655, z + .032, 14)); g.drl.push(cx(.15, .010, .012, l * x, .592, z + .026)); }
    for (let i = 0; i < 3; i++) g.preto.push(cx(.8, .012, .02, 0, .615 + i * .04, fr.em(0, .64, .012))); g.cromo.push(cx(.12, .035, .012, 0, .655, fr.em(0, .655, .024)));
    for (const x of [-.36, -.13, .13, .36]) { const z = fr.em(0, .5, .07), y = .515; g.preto.push(tubo(.088, .075, x, y, z - .01, 22, .06)); g.cromo.push(anel(.085, .007, x, y, z + .028)); g.farol.push(tubo(.08, .012, x, y, z + .027, 22)); g.refletor.push(tubo(.032, .008, x, y, z + .034, 12)); }
    g.preto.push(cx(1.72, .03, .26, 0, .185, F.z1 - .02), cx(.62, .055, .3, 0, S.topo(1.15) + .02, 1.12, .06)); g.lata.push(cx(.70, .05, .36, 0, S.topo(1.15) + .012, 1.10, .06)); g.preto.push(pele(.7, 1.9, 1.36, 1.6, .005, 5, 4));
    // para-lamas alargados com parafusos
    for (const z of [F.zf, F.zt]) for (const a of [.35, .95, 1.57, 2.2, 2.8]) g.cromo.push(par((l) => { const y = F.r + Math.sin(a) * (F.r + .115), zz = z + Math.cos(a) * (F.r + .115); return new THREE.SphereGeometry(.012, 6, 4).translate(l * (S.larg(z) + .002), y, zz); }));
    g.preto.push(face(tr, 0, .82, .66, .84, .004, 0, true)); for (let i = 0; i < 3; i++) g.lanterna.push(face(tr, .40 + i * .14, .52 + i * .14, .685, .815, .012)); g.lanterna.push(face(tr, 0, .36, .742, .756, .012, 0, true));
    g.cromo.push(tubo(.058, .18, .52, .30, F.z0 - .02, 20, .058, true)); g.preto.push(tubo(.05, .02, .52, .30, F.z0 + .02), cx(1.5, .13, .3, 0, .27, F.z0 + .1, .2)); for (const x of [-.4, -.13, .13, .4]) g.preto.push(cx(.018, .13, .3, x, .26, F.z0 + .04));
    // asa de rali presa na tampa e no teto
    g.lata.push(cx(1.52, .03, .34, 0, 1.455, -1.72, -.16), ...par((l) => cx(.03, .30, .40, l * .77, 1.36, -1.70))); g.preto.push(...par((l) => cx(.026, .36, .15, l * .5, 1.27, -1.66, .22)), cx(1.52, .035, .02, 0, 1.49, -1.885, -.2)); g.preto.push(par((l) => cx(.02, .22, .012, l * .87, .28, F.zt - .52)), par((l) => cx(.02, .22, .012, l * .87, .28, F.zf - .52)));
    g.preto.push(cx(.3, .06, .2, 0, 1.415, -.15, .1));
  }
  // placa
  g.placa = [cx(.36, .10, .012, 0, nome === 'gt' ? .54 : nome === 'cunha' ? .705 : .565, tr.em(0, .6, .014))];

  // rodas: cada modelo com o seu desenho
  const n = Math.round(40 * Math.sqrt(q)), r = F.r, roda = (l) => new THREE.LatheGeometry(l.map(([a, b]) => new THREE.Vector2(a, b)), n);
  const ra = r * (nome === 'gt' ? .66 : .7), W = nome === 'gt' ? .115 : .135;
  g.pneu = [roda([[ra, -W + .01], [ra + .03, -W], [r - .02, -W + .005], [r - .004, -W + .03], [r, -W + .05], [r, -.012], [r - .008, -.008], [r - .008, .008], [r, .012], [r, W - .05], [r - .004, W - .03], [r - .02, W - .005], [ra + .03, W], [ra, W - .01]]).rotateZ(-Math.PI / 2)];
  g.aro = [roda([[ra + .002, -W], [ra - .01, W - .03], [ra + .008, W - .004], [ra - .006, W + .004], [ra - .02, W - .012], [ra - .03, W - .06], [ra - .03, -W]]).rotateZ(-Math.PI / 2), new THREE.CylinderGeometry(.03, .045, .05, 16).rotateZ(-Math.PI / 2).translate(W - .035, 0, 0)];
  const raio = (larg, esp, ang, x, inc, giro = 0) => cx(esp, ra - .03, larg, 0, (ra + .02) / 2, 0).rotateZ(inc).rotateX(giro).translate(x, 0, 0).rotateX(ang);
  if (nome === 'cunha') for (let i = 0; i < 5; i++) for (const d of [-.17, .17]) g.aro.push(raio(.022, .034, i * 1.2566 + d, W - .06, -.13, d * -.9));
  else if (nome === 'gt') for (let i = 0; i < 22; i++) g.aro.push(raio(.009, .009, i * .2856, W - .075 + (i % 2) * .03, i % 2 ? -.02 : -.2, i % 2 ? .22 : -.22));
  else for (let i = 0; i < 6; i++) g.aro.push(raio(.062, .026, i * 1.0472, W - .055, -.11));
  for (let i = 0; i < 5; i++) g.aro.push(new THREE.CylinderGeometry(.007, .007, .02, 6).rotateZ(Math.PI / 2).translate(W - .02, Math.cos(i * 1.2566) * .036, Math.sin(i * 1.2566) * .036));
  g.disco = [new THREE.CylinderGeometry(ra * .78, ra * .78, .024, 30).rotateZ(Math.PI / 2)];
  g.pinca = [F.zf, F.zt].flatMap((z) => par((l) => cx(.07, .17, .085, l * (F.x + .02), F.r + .03, z + (z > 0 ? -1 : 1) * ra * .62)));
  return g;
}

/* Tudo que não é pintura vira uma malha só: cor, aspereza, metal e luz vão nos
   vértices. Um carro custa poucos desenhos em vez de vinte e tantos. */
const SUP = { // [cor, aspereza, metal, tipo de luz]
  vidro: [0x10151c, .04, .5, 0], preto: [0x0d0e11, .5, .2, 0], pneu: [0x111113, .9, 0, 0], aro: [0xc3c7cc, .34, .9, 0], aroBranco: [0xe9e6de, .35, .1, 0], aroOuro: [0xb98a3a, .28, 1, 0], disco: [0x5b5e62, .38, 1, 0], cromo: [0xd4d7dc, .12, 1, 0], pinca: [0xe0b020, .4, .2, 0], placa: [0xe8e6df, .5, 0, 0], farol: [0x59616b, .05, .85, 1], refletor: [0xffffff, .2, 0, 2], drl: [0xffffff, .3, 0, 2]
};
function pecas(g, nomes) {
  const gs = nomes.flatMap(([n, s = n]) => g[n].flat().map((x) => [x, s])), r = junta(gs.map((x) => x[0])), sup = [], cor = [], c = new THREE.Color();
  for (const [x, n] of gs) { const [h, as, me, lu] = SUP[n]; c.set(h); for (let i = x.attributes.position.count; i--;) { sup.push(as, me, lu); cor.push(c.r, c.g, c.b); } }
  r.setAttribute('sup', new THREE.Float32BufferAttribute(sup, 3)); r.setAttribute('cor', new THREE.Float32BufferAttribute(cor, 3)); return r;
}
const mPecas = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, envMapIntensity: 1.35 });
{
  const s = attribute('sup', 'vec3'), c = attribute('cor', 'vec3'); mPecas.colorNode = vec4(c, 1); mPecas.roughnessNode = s.x; mPecas.metalnessNode = s.y;
  mPecas.emissiveNode = vec3(1, .95, .86).mul(step(.5, s.z).mul(U.noite.mul(2.4).add(.10)).add(step(1.5, s.z).mul(U.noite.mul(2).add(1.6))));
}
const pronto = new Map();
function geometrias(nome, fino) {
  const k = nome + fino; if (pronto.has(k)) return pronto.get(k);
  const g = constroi(nome, fino ? 1 : .55), aro = { cunha: 'aro', gt: 'aro', rali: 'aroOuro' }[nome];
  const r = { lata: junta(g.lata), detalhes: pecas(g, [['vidro'], ['preto'], ['farol'], ['refletor'], ['drl'], ['cromo'], ['placa'], ['pinca']]), roda: pecas(g, [['pneu'], ['aro', aro], ['disco']]), lanterna: junta(g.lanterna) };
  pronto.set(k, r); return r;
}

const texSombra = (() => {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d');
  g.filter = 'blur(9px)'; g.fillStyle = '#000'; g.beginPath(); g.roundRect(13, 14, 38, 100, 12); g.fill(); return new THREE.CanvasTexture(c);
})();
const texFeixe = (() => {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d');
  const im = g.createImageData(128, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 128; x++) {
    const t = 1 - y / 256, u = (x - 64) / 64; let v = 0;
    for (const o of [-.16, .16]) { const w = .10 + t * .52; v += Math.exp(-(((u - o * (1 + t)) / w) ** 2)) * Math.min(1, t * 9) * Math.pow(1 - t, 1.5); }
    const i = (y * 128 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = Math.min(255, v * 165); im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0); return new THREE.CanvasTexture(c);
})();
const gSombra = new THREE.PlaneGeometry(3.1, 6).rotateX(-Math.PI / 2), gFeixe = new THREE.PlaneGeometry(13, 34).rotateX(-Math.PI / 2).rotateY(Math.PI);
const mSombra = new THREE.MeshBasicMaterial({ map: texSombra, transparent: true, depthWrite: false, opacity: .8, fog: false, polygonOffset: true, polygonOffsetFactor: -2 });
const mFeixe = new THREE.MeshBasicMaterial({ map: texFeixe, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffe2b0, fog: false, polygonOffset: true, polygonOffsetFactor: -3 });

/* eu = carro do jogador: malha fina e farol desenhado pelo próprio asfalto */
export function criaCarro(corHex, modelo = 'cunha', eu = false) {
  const F = FICHAS[modelo], G = geometrias(modelo, eu), g = new THREE.Group(), corpo = new THREE.Group(); g.add(corpo);
  const tinta = new THREE.MeshPhysicalMaterial({ color: corHex, metalness: .32, roughness: .33, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: 1.25, side: THREE.DoubleSide });
  const freio = uniform(0), mLan = new THREE.MeshStandardNodeMaterial({ color: 0x5a0408, roughness: .25, side: THREE.DoubleSide });
  mLan.emissiveNode = vec3(1, .035, .02).mul(freio.mul(7).add(U.noite.mul(2)).add(.8));
  const add = (geo, mat, s = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = s; m.receiveShadow = s; corpo.add(m); return m; };
  add(G.lata, tinta); add(G.detalhes, mPecas); add(G.lanterna, mLan, false);
  const rodas = [];
  for (const [x, z] of [[F.x, F.zf], [-F.x, F.zf], [F.x, F.zt], [-F.x, F.zt]]) {
    const pivo = new THREE.Group(), gira = new THREE.Group(); pivo.position.set(x, F.r, z); if (x < 0) pivo.rotation.y = Math.PI;
    const p = new THREE.Mesh(G.roda, mPecas); p.castShadow = true; gira.add(p); pivo.add(gira); g.add(pivo);
    rodas.push({ pivo, gira, lado: Math.sign(x), frente: z > 0 });
  }
  const sombra = new THREE.Mesh(gSombra, mSombra); sombra.position.y = .035; sombra.renderOrder = 1; g.add(sombra);
  let feixe; if (!eu) { feixe = new THREE.Mesh(gFeixe, mFeixe); feixe.position.set(0, .09, 19); feixe.renderOrder = 2; g.add(feixe); }
  g.rotation.order = 'YXZ';
  return {
    g, corpo, tinta, freio, modelo,
    anima(v, dt, volante, noite) {
      for (const r of rodas) { r.gira.rotation.x += v / F.r * dt * r.lado; if (r.frente) r.pivo.rotation.y = (r.lado < 0 ? Math.PI : 0) - volante * .42; }
      if (feixe) { mFeixe.opacity = noite * .2; feixe.visible = noite > .03; }
    },
    solta() { tinta.dispose(); mLan.dispose(); }
  };
}
