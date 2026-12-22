/* Ruído em textura: uma consulta custa muito menos que calcular no shader.
   R = nuvens/macro (fbm), G = detalhe médio (fbm), B = grão fino. Repete sem emenda. */
import * as THREE from 'three/webgpu';
import { texture } from 'three/tsl';
const n = 256, d = new Uint8Array(n * n * 4);
let sd = 99; const r = () => (sd = sd * 16807 % 2147483647) / 2147483647;
function camada(base, oit) {
  const o = new Float32Array(n * n); let amp = .5, tot = 0;
  for (let q = 0, f = base; q < oit && f <= n; q++, f *= 2, amp *= .52) {
    const g = Float32Array.from({ length: f * f }, r); tot += amp;
    for (let y = 0; y < n; y++) { const Y = y * f / n, j = Y | 0, v0 = Y - j, v = v0 * v0 * (3 - 2 * v0), j1 = (j + 1) % f;
      for (let x = 0; x < n; x++) { const X = x * f / n, i = X | 0, u0 = X - i, u = u0 * u0 * (3 - 2 * u0), i1 = (i + 1) % f;
        o[y * n + x] += amp * ((g[j * f + i] * (1 - u) + g[j * f + i1] * u) * (1 - v) + (g[j1 * f + i] * (1 - u) + g[j1 * f + i1] * u) * v); } }
  }
  let a = 9, b = -9; for (const v of o) { a = Math.min(a, v); b = Math.max(b, v); }
  return o.map((v) => (v - a) / (b - a));
}
const A = camada(4, 7), B = camada(8, 6), C = camada(64, 3);
for (let i = 0; i < n * n; i++) { d[i * 4] = A[i] * 255; d[i * 4 + 1] = B[i] * 255; d[i * 4 + 2] = C[i] * 255; d[i * 4 + 3] = 255; }
const t = new THREE.DataTexture(d, n, n);
t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
export const ruido = (uv) => texture(t, uv);
