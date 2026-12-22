/* Geometria da pista em coordenadas de corrida:
   s = metros a partir da largada, l = metros para a direita do eixo. */
import * as THREE from 'three/webgpu';
import { TRACADO, PONTE, GALERIA } from './config.js';

const curva = new THREE.CatmullRomCurve3(TRACADO.map((p) => new THREE.Vector3(...p)), true, 'centripetal');
curva.arcLengthDivisions = 2000;
export const L = curva.getLength();
export const N = Math.round(L / 2);
export const DS = L / N;
export const MEIA = 7;      // meia largura do asfalto
export const MURO = 8.5;    // até onde o centro do carro pode ir

const mod = (a, n) => ((a % n) + n) % n;
export const px = new Float32Array(N), py = new Float32Array(N), pz = new Float32Array(N);
export const tx = new Float32Array(N), tz = new Float32Array(N), ty = new Float32Array(N);
export const kk = new Float32Array(N), bank = new Float32Array(N);

curva.getSpacedPoints(N).slice(0, N).forEach((p, i) => { px[i] = p.x; py[i] = p.y; pz[i] = p.z; });
function suaviza(a, vezes, r) {
  for (let v = 0; v < vezes; v++) {
    const b = a.slice();
    for (let i = 0; i < N; i++) { let t = 0; for (let j = -r; j <= r; j++) t += b[mod(i + j, N)]; a[i] = t / (2 * r + 1); }
  }
}
suaviza(py, 3, 12);
for (let i = 0; i < N; i++) {
  const a = mod(i - 1, N), b = mod(i + 1, N);
  const dx = px[b] - px[a], dz = pz[b] - pz[a], d = Math.hypot(dx, dz);
  tx[i] = dx / d; tz[i] = dz / d; ty[i] = (py[b] - py[a]) / d;
}
for (let i = 0; i < N; i++) {
  const a = mod(i - 1, N), b = mod(i + 1, N);
  // componente de dT/ds na direção direita (-tz, tx): positivo = curva à direita
  kk[i] = ((tx[b] - tx[a]) * -tz[i] + (tz[b] - tz[a]) * tx[i]) / (2 * DS);
}
suaviza(kk, 2, 6);
for (let i = 0; i < N; i++) bank[i] = Math.max(-0.09, Math.min(0.09, kk[i] * 9));
suaviza(bank, 2, 8);

const lerp = (arr, s) => {
  const f = mod(s, L) / DS, i = Math.floor(f) % N, t = f - Math.floor(f);
  return arr[i] * (1 - t) + arr[(i + 1) % N] * t;
};
export const curvatura = (s) => lerp(kk, s);
export const fracao = (s) => mod(s, L) / L;
export const naPonte = (s) => { const f = fracao(s); return f > PONTE[0] && f < PONTE[1]; };
export const naGaleria = (s) => { const f = fracao(s); return f > GALERIA[0] && f < GALERIA[1]; };

/* referencial completo em (s, l) */
export function ponto(s, l, o = {}) {
  const X = lerp(tx, s), Z = lerp(tz, s), d = Math.hypot(X, Z), b = lerp(bank, s);
  o.tx = X / d; o.tz = Z / d; o.ty = lerp(ty, s); o.bank = b;
  o.rx = -o.tz; o.rz = o.tx;
  o.x = lerp(px, s) + o.rx * l; o.z = lerp(pz, s) + o.rz * l; o.y = lerp(py, s) - l * b;
  return o;
}

/* distância ao eixo: um campo grosso guarda a amostra mais próxima de cada
   célula; a consulta parte dela e refina andando pela pista */
const CEL = 40, LADO = 14, C0 = -900, NC = 132, campo = new Int16Array(NC * NC);
for (let b = 0; b < NC; b++) for (let a = 0; a < NC; a++) {
  const x = C0 + a * LADO, z = C0 + b * LADO; let m = 1e9;
  for (let i = 0; i < N; i += 6) { const d = (px[i] - x) ** 2 + (pz[i] - z) ** 2; if (d < m) { m = d; campo[b * NC + a] = i; } }
}
export function maisPerto(x, z, raio = 5) {
  const a = Math.max(0, Math.min(NC - 2, Math.floor((x - C0) / LADO))), b = Math.max(0, Math.min(NC - 2, Math.floor((z - C0) / LADO)));
  const dd = (i) => (px[i] - x) ** 2 + (pz[i] - z) ** 2; let m = 1e12, im = 0, vi = -1;
  for (let q = 0; q < 4; q++) {
    let i = campo[(b + (q >> 1)) * NC + a + (q & 1)]; if (i === vi) continue; vi = i; let d = dd(i);
    for (const p of [4, 1]) for (let anda = true; anda;) { anda = false; for (const v of [p, -p]) { const j = (i + v + N) % N, e = dd(j); if (e < d) { d = e; i = j; anda = true; break; } } }
    if (d < m) { m = d; im = i; }
  }
  if (m > (raio * CEL) ** 2) return null;
  return { i: im, s: im * DS, d: Math.sqrt(m), l: (x - px[im]) * -tz[im] + (z - pz[im]) * tx[im] };
}
