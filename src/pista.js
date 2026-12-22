/* Geometria das pistas em coordenadas de corrida:
   s = metros a partir da largada, l = metros para a direita do eixo.
   `criaPista` serve às três; `at` é a pista da corrida atual. */
import * as THREE from 'three/webgpu';
import { PISTAS, PONTE, GALERIA, CIDADE } from './config.js';

const mod = (a, n) => ((a % n) + n) % n;
/* circuito de rua: retas entre esquinas com cantos em arco */
function deEsquinas(E, y, R = 15) {
  const p = [], n = E.length;
  for (let i = 0; i < n; i++) {
    const [ax, az] = E[mod(i - 1, n)], [bx, bz] = E[i], [cx, cz] = E[(i + 1) % n], d1 = Math.hypot(bx - ax, bz - az), d2 = Math.hypot(cx - bx, cz - bz);
    const ux = (bx - ax) / d1, uz = (bz - az) / d1, vx = (cx - bx) / d2, vz = (cz - bz) / d2, reto = Math.abs(ux * vx + uz * vz) > .99, r = reto ? 0 : R;
    if (!reto) for (let k = 0; k <= 5; k++) { const t = k / 5 * Math.PI / 2, a = 1 - Math.sin(t), b = 1 - Math.cos(t); p.push([bx - ux * r * a + vx * r * b, y, bz - uz * r * a + vz * r * b]); } else p.push([bx, y, bz]);
    const m = d2 - r - R; for (let k = 1; k * 8 < m - 3; k++) p.push([bx + vx * (r + k * 8), y, bz + vz * (r + k * 8)]);
  }
  return p;
}
export function criaPista(def, idx) {
  const pts = def.tracado ?? deEsquinas(def.esquinas, CIDADE.h);
  const curva = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), true, 'centripetal'); curva.arcLengthDivisions = 3000;
  const L = curva.getLength(), N = Math.round(L / 2), DS = L / N, V = () => new Float32Array(N);
  const px = V(), py = V(), pz = V(), tx = V(), tz = V(), ty = V(), kk = V(), bank = V();
  curva.getSpacedPoints(N).slice(0, N).forEach((p, i) => { px[i] = p.x; py[i] = p.y; pz[i] = p.z; });
  const suaviza = (a, vezes, r) => { for (let v = 0; v < vezes; v++) { const b = a.slice(); for (let i = 0; i < N; i++) { let t = 0; for (let j = -r; j <= r; j++) t += b[mod(i + j, N)]; a[i] = t / (2 * r + 1); } } };
  suaviza(py, 3, 12);
  for (let i = 0; i < N; i++) { const a = mod(i - 1, N), b = mod(i + 1, N), dx = px[b] - px[a], dz = pz[b] - pz[a], d = Math.hypot(dx, dz); tx[i] = dx / d; tz[i] = dz / d; ty[i] = (py[b] - py[a]) / d; }
  // componente de dT/ds na direção direita (-tz, tx): positivo = curva à direita
  for (let i = 0; i < N; i++) { const a = mod(i - 1, N), b = mod(i + 1, N); kk[i] = ((tx[b] - tx[a]) * -tz[i] + (tz[b] - tz[a]) * tx[i]) / (2 * DS); }
  suaviza(kk, 2, def.esquinas ? 2 : 6);
  if (!def.esquinas) { for (let i = 0; i < N; i++) bank[i] = Math.max(-.09, Math.min(.09, kk[i] * 9)); suaviza(bank, 2, 8); }
  const lerp = (arr, s) => { const f = mod(s, L) / DS, i = Math.floor(f) % N, t = f - Math.floor(f); return arr[i] * (1 - t) + arr[(i + 1) % N] * t; };
  /* referencial completo em (s, l) */
  const ponto = (s, l, o = {}) => {
    const X = lerp(tx, s), Z = lerp(tz, s), d = Math.hypot(X, Z), b = lerp(bank, s);
    o.tx = X / d; o.tz = Z / d; o.ty = lerp(ty, s); o.bank = b; o.rx = -o.tz; o.rz = o.tx;
    o.x = lerp(px, s) + o.rx * l; o.z = lerp(pz, s) + o.rz * l; o.y = lerp(py, s) - l * b; return o;
  };
  /* distância ao eixo: um campo grosso guarda a amostra mais próxima de cada
     célula; a consulta parte dela e refina andando pela pista */
  const CEL = 40, LADO = 14, C0 = -900, NC = 132, campo = new Int16Array(NC * NC);
  for (let b = 0; b < NC; b++) for (let a = 0; a < NC; a++) { const x = C0 + a * LADO, z = C0 + b * LADO; let m = 1e9; for (let i = 0; i < N; i += 6) { const d = (px[i] - x) ** 2 + (pz[i] - z) ** 2; if (d < m) { m = d; campo[b * NC + a] = i; } } }
  const maisPerto = (x, z, raio = 5) => {
    const a = Math.max(0, Math.min(NC - 2, Math.floor((x - C0) / LADO))), b = Math.max(0, Math.min(NC - 2, Math.floor((z - C0) / LADO)));
    const dd = (i) => (px[i] - x) ** 2 + (pz[i] - z) ** 2; let m = 1e12, im = 0, vi = -1;
    for (let q = 0; q < 4; q++) {
      let i = campo[(b + (q >> 1)) * NC + a + (q & 1)]; if (i === vi) continue; vi = i; let d = dd(i);
      for (const p of [4, 1]) for (let anda = true; anda;) { anda = false; for (const v of [p, -p]) { const j = (i + v + N) % N, e = dd(j); if (e < d) { d = e; i = j; anda = true; break; } } }
      if (d < m) { m = d; im = i; }
    }
    if (m > (raio * CEL) ** 2) return null;
    return { i: im, s: im * DS, d: Math.sqrt(m), l: (x - px[im]) * -tz[im] + (z - pz[im]) * tx[im] };
  };
  return { ...def, idx, L, N, DS, px, py, pz, tx, tz, kk, ponto, maisPerto, curvatura: (s) => lerp(kk, s), fracao: (s) => mod(s, L) / L };
}
export const pistas = PISTAS.map(criaPista);
export let at = pistas[0]; export const usaPista = (i) => { at = pistas[i]; };
/* atalhos da pista da costa, a que contorna a ilha */
export const [costa, centro, serra] = pistas;
export const { L, N, DS, px, py, pz, kk, ponto, maisPerto, curvatura, fracao } = costa;
export const naPonte = (s) => { const f = fracao(s); return f > PONTE[0] && f < PONTE[1]; };
export const naGaleria = (s) => { const f = fracao(s); return f > GALERIA[0] && f < GALERIA[1]; };

/* --- cidade: retângulo e ruas de acesso --- */
const { X: RX, Z: RZ, h: H, rua, borda } = CIDADE;
export const RET = { x0: RX[0] - borda, x1: RX.at(-1) + borda, z0: RZ[0] - borda, z1: RZ.at(-1) + borda };
export const foraDaCidade = (x, z) => Math.hypot(Math.max(RET.x0 - x, 0, x - RET.x1), Math.max(RET.z0 - z, 0, z - RET.z1));
/* cada acesso sai da borda da cidade em linha reta até encostar numa pista */
export const acessos = [[RX[2], RET.z1, 0, 1, costa], [RET.x0, RZ[2], -1, 0, costa], [RET.x1, RZ[1], 1, 0, serra]].map(([ax, az, dx, dz, pista]) => {
  let t = 0, p; for (; t < 400; t += .5) { p = pista.maisPerto(ax + dx * t, az + dz * t, 3); if (p && p.d < 7 * pista.e - .8) break; }
  return { ax, az, dx, dz, comp: t, pista, s: p.s, lado: Math.sign(p.l), yb: pista.ponto(p.s, p.l).y };
});
export const noAcesso = (a, x, z) => { const t = (x - a.ax) * a.dx + (z - a.az) * a.dz, q = (x - a.ax) * -a.dz + (z - a.az) * a.dx, k = Math.max(0, Math.min(1, t / a.comp)); return { t, q, y: H + (a.yb - H) * k * k * (3 - 2 * k) }; };
/* abertura no guarda-corpo onde um acesso encontra a pista */
export const abertura = (pista, s, l, folga = 9) => acessos.some((a) => a.pista === pista && Math.sign(l) === a.lado && Math.abs(mod(s - a.s + pista.L / 2, pista.L) - pista.L / 2) < folga);
/* --- praia: em frente à avenida principal, do lado do mar da pista da costa ---
   s0..s1 = trecho, beira = l onde a água parada encontra a areia (nível 0) */
export const PRAIA = { s0: 48, s1: 440, beira: 61 };
const sua = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, q0 = {};
export const pesoPraia = (s) => sua(18, 58, s) * (1 - sua(432, 474, s));
export const naPraia = (s) => s > PRAIA.s0 && s < PRAIA.s1;
/* altura do chão: calçadão no nível da rua, areia descendo suave e fundo raso */
export function areia(s, l) {
  const y = ponto(s, Math.min(l, 9.5), q0).y; if (l < 21) return y + .1 * sua(8.3, 9.3, l);
  if (l < 48) { const t = (l - 21) / 27; return y + .1 + (.9 - y - .1) * (t * t * (3 - 2 * t) * .35 + t * .65); }
  return l < 61 ? .9 * (61 - l) / 13 : -(l - 61) * .055 - Math.max(0, l - 110) * .25;
}
/* terreno já ocupado por cidade, serra, praia ou acesso: nada nasce aqui */
export function ocupado(x, z, folga = 0) {
  if (foraDaCidade(x, z) < 5 + folga) return true;
  const p = serra.maisPerto(x, z, 1); if (p && p.d < 10.5 + folga) return true;
  const b = costa.maisPerto(x, z, 4); if (b && b.l > 7 && b.l < 140 && b.s > 22 - folga && b.s < 468 + folga) return true;
  return acessos.some((a) => { const q = noAcesso(a, x, z); return q.t > -2 && q.t < a.comp + 2 && Math.abs(q.q) < 11 + folga; });
}
