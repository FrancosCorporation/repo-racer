/* Água. O relevo vem de um espectro de vento (o mesmo princípio dos simuladores
   de oceano): na abertura, uma transformada de Fourier gera quadros que se
   repetem sem emenda no espaço e no tempo. Perto do carro, uma grade simula a
   ondulação que ele provoca. */
import * as THREE from 'three/webgpu';
import { texture, uniform, vec2, vec3, vec4, float, mix, smoothstep, normalize, positionWorld, cameraPosition, abs, max, min, pow, dot, reflect, fract, floor, step, sin, length, exp, int, sqrt } from 'three/tsl';

/* Não importa nada do jogo: recebe o ambiente e devolve as peças.
   U      uniforms: sol (vec3, direção), corSol, horizonte, zenite (cores), disco e noite (0..1)
   ceu    função TSL: direção -> cor do céu, usada no reflexo
   ruido  função TSL: uv -> vec4 de ruído que se repete
   leve   true para celular: espectro menor e filtros mais baratos */
export function criaAgua({ U, ceu, ruido, leve = false }) {
const mare = uniform(0); // relógio do mar, em segundos
let sd = 1337; const r = () => (sd = sd * 16807 % 2147483647) / 2147483647;

/* --- espectro --- */
const N = leve ? 64 : 128, Q = leve ? 32 : 48, T = 8, TAM = 58;
function fft(re, im, ini, pas, n) { // inversa, no lugar
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { const a = ini + i * pas, c = ini + j * pas; let t = re[a]; re[a] = re[c]; re[c] = t; t = im[a]; im[a] = im[c]; im[c] = t; } }
  for (let l = 2; l <= n; l <<= 1) { const w = 6.283185307 / l, cr = Math.cos(w), ci = Math.sin(w); for (let i = 0; i < n; i += l) { let a = 1, b = 0; for (let k = 0; k < l >> 1; k++) { const u = ini + (i + k) * pas, v = u + (l >> 1) * pas, x = re[v] * a - im[v] * b, y = re[v] * b + im[v] * a; re[v] = re[u] - x; im[v] = im[u] - y; re[u] += x; im[u] += y; const t = a * cr - b * ci; b = a * ci + b * cr; a = t; } } }
}
const quadros = new Uint8Array(N * N * 4 * Q); const ESC = { incl: .75, alt: 1.1 };
{
  const M = N * N, a = new Float32Array(M), b = new Float32Array(M), a2 = new Float32Array(M), b2 = new Float32Array(M), KX = new Float32Array(M), KZ = new Float32Array(M), OM = new Float32Array(M), gz = () => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.2832 * r());
  const L = 6.5 * 6.5 / 9.81, corte = N * .36; // vento de 6,5 m/s soprando para a praia
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const i = z * N + x, nx = x < N / 2 ? x : x - N, nz = z < N / 2 ? z : z - N, kx = 6.2832 * nx / TAM, kz = 6.2832 * nz / TAM, k = Math.hypot(kx, kz); KX[i] = kx; KZ[i] = kz; if (!k || Math.hypot(nx, nz) > corte) continue;
    const dir = (kx * .25 - kz * .97) / k, P = Math.exp(-1 / (k * L) ** 2) / k ** 4 * (dir > 0 ? dir * dir : .12 * dir * dir) * Math.exp(-k * k * .004); a[i] = gz() * Math.sqrt(P); b[i] = gz() * Math.sqrt(P);
    OM[i] = Math.max(1, Math.round(Math.sqrt(9.81 * k) * T / 6.2832)) * 6.2832 / T; // frequência inteira no ciclo: o último quadro emenda no primeiro
  }
  const neg = (i) => { const x = i % N, z = i / N | 0; return (N - z) % N * N + (N - x) % N; }; let soma = 0; const hr = new Float32Array(M), hi = new Float32Array(M), sr = new Float32Array(M), si = new Float32Array(M), H = [], S = [];
  for (let q = 0; q < Q; q++) {
    for (let i = 0; i < M; i++) { const j = neg(i), c = Math.cos(OM[i] * q * T / Q), s = Math.sin(OM[i] * q * T / Q); a2[i] = a[i] * c - b[i] * s + a[j] * c - b[j] * s; b2[i] = a[i] * s + b[i] * c - a[j] * s - b[j] * c; }
    // altura + i·curvatura; inclinação x + i·inclinação z: duas transformadas dão os quatro campos
    for (let i = 0; i < M; i++) { const h = a2[i], g = b2[i], k = Math.hypot(KX[i], KZ[i]); hr[i] = h - g * k * .5; hi[i] = g + h * k * .5; sr[i] = -KX[i] * g - KZ[i] * h; si[i] = KX[i] * h - KZ[i] * g; }
    for (const [x, y] of [[hr, hi], [sr, si]]) { for (let k = 0; k < N; k++) fft(x, y, k * N, 1, N); for (let k = 0; k < N; k++) fft(x, y, k, N, N); }
    H.push([hr.slice(), hi.slice()]); S.push([sr.slice(), si.slice()]); for (let i = 0; i < M; i += 7) soma += sr[i] ** 2 + si[i] ** 2;
  }
  const e = .2 / Math.sqrt(soma / (Math.ceil(M / 7) * Q)), byte = (v) => Math.max(0, Math.min(255, 128 + v * 127)) | 0;
  for (let q = 0, o = 0; q < Q; q++) for (let i = 0; i < M; i++, o += 4) { quadros[o] = byte(S[q][0][i] * e / ESC.incl); quadros[o + 1] = byte(S[q][1][i] * e / ESC.incl); quadros[o + 2] = byte(H[q][0][i] * e / ESC.alt); quadros[o + 3] = byte(H[q][1][i] * e / 1.2); }
}
const tq = new THREE.DataArrayTexture(quadros, N, N, Q); tq.wrapS = tq.wrapT = THREE.RepeatWrapping; tq.magFilter = THREE.LinearFilter; tq.minFilter = THREE.LinearMipmapLinearFilter; tq.generateMipmaps = true; tq.anisotropy = leve ? 2 : 8; tq.needsUpdate = true;
/* xy = inclinação, z = altura (m), w = crista apertada (onde nasce espuma) */
function onda(xz, esc, giro, nivel) {
  const c = Math.cos(giro), s = Math.sin(giro), uv = vec2(xz.x.mul(c).sub(xz.y.mul(s)), xz.x.mul(s).add(xz.y.mul(c))).div(TAM * esc), f = fract(mare.div(T * Math.sqrt(esc))).mul(Q), a = floor(f), b = a.add(1).mod(Q);
  const le = (q) => { const t = texture(tq, uv).depth(int(q)); return nivel === undefined ? t : t.level(nivel); }, v = mix(le(a), le(b), fract(f)).mul(2).sub(1.004), i = v.xy.mul(ESC.incl);
  return vec4(i.x.mul(c).add(i.y.mul(s)), i.y.mul(c).sub(i.x.mul(s)), v.z.mul(ESC.alt * esc), v.w);
}
/* deslocamento vertical do mar aberto, para os vértices */
const ondulacao = (xz) => onda(xz, 1.9, .5, 1).z.add(onda(xz, 1, 0, 1).z.mul(.6)).mul(smoothstep(520, 120, length(xz.sub(cameraPosition.xz))));

/* a mesma altura na CPU, em metros: para barcos e boias */
const amostra = (x, z, esc, giro) => { const c = Math.cos(giro), s = Math.sin(giro), u = (x * c - z * s) / (TAM * esc) * N - .5, v = (x * s + z * c) / (TAM * esc) * N - .5, f = mare.value / (T * Math.sqrt(esc)), q = (f - Math.floor(f)) * Q, i = Math.floor(u), j = Math.floor(v), k = Math.floor(q), le = (a, b, d) => quadros[((d % Q) * N * N + ((b % N + N) % N) * N + (a % N + N) % N) * 4 + 2], l = (a, b, t) => a + (b - a) * t, p = (d) => l(l(le(i, j, d), le(i + 1, j, d), u - i), l(le(i, j + 1, d), le(i + 1, j + 1, d), u - i), v - j); return (l(p(k), p(k + 1), q - k) / 127.5 - 1.004) * ESC.alt * esc; };
const nivel = (x, z) => amostra(x, z, 1.9, .5) + amostra(x, z, 1, 0) * .6;

/* --- renda da espuma: bordas de células, em duas escalas --- */
let tEsp;
{
  const n = 256, d = new Uint8Array(n * n * 4), cel = (m) => { const p = Array.from({ length: m * m }, () => [r(), r()]); return (x, y) => { const u = x * m, v = y * m, i = Math.floor(u), j = Math.floor(v); let a = 9, b = 9; for (let q = -1; q < 2; q++) for (let k = -1; k < 2; k++) { const c = p[((j + q + m) % m) * m + (i + k + m) % m], e = Math.hypot(i + k + c[0] - u, j + q + c[1] - v); if (e < a) { b = a; a = e; } else if (e < b) b = e; } return b - a; }; }, A = cel(7), B = cel(17), C = cel(44);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n, v = y / n, w = Math.sin(v * 6.2832 * 2) * .02, z = Math.sin(u * 6.2832 * 3) * .015, i = (y * n + x) * 4, a = A((u + w + 1) % 1, (v + z + 1) % 1), b = B((u + w * .6 + 1) % 1, (v + z + 1) % 1), c = C(u, v); d[i] = 255 * Math.max(0, 1 - Math.min(1, a * 1.25)) * .62 + 255 * Math.max(0, 1 - b * 1.3) * .38; d[i + 1] = 255 * Math.max(0, 1 - c * 1.4); d[i + 3] = 255; }
  tEsp = new THREE.DataTexture(d, n, n); tEsp.wrapS = tEsp.wrapT = THREE.RepeatWrapping; tEsp.generateMipmaps = true; tEsp.minFilter = THREE.LinearMipmapLinearFilter; tEsp.magFilter = THREE.LinearFilter; tEsp.anisotropy = 8; tEsp.needsUpdate = true;
}
/* cobertura 0..1 vira espuma que se rasga em renda conforme some */
const renda = (xz, cob) => { const l = texture(tEsp, xz.mul(.115)).r.mul(.5).add(texture(tEsp, xz.mul(.29).add(.37)).r.mul(.36)).add(texture(tEsp, vec2(xz.y, xz.x.negate()).mul(.71)).r.mul(.14)); return smoothstep(float(1).sub(cob), float(1).sub(cob).add(.42), l).mul(smoothstep(0, .12, cob)); };

/* --- ondulação do carro: equação da onda numa grade que acompanha ele --- */
const G = 96, CEL = .36; let h0 = new Float32Array(G * G), h1 = new Float32Array(G * G), esp = new Float32Array(G * G), energia = 0, ox = 0, oz = 0, resto = 0;
const dg = new Uint16Array(G * G * 4), tg = new THREE.DataTexture(dg, G, G, THREE.RGBAFormat, THREE.HalfFloatType), centro = uniform(new THREE.Vector2(1e5, 1e5)), half = THREE.DataUtils.toHalfFloat; tg.magFilter = tg.minFilter = THREE.LinearFilter; tg.needsUpdate = true;
const rola = (a, dx, dz) => { const b = new Float32Array(G * G); for (let z = 0; z < G; z++) for (let x = 0; x < G; x++) { const u = x + dx, v = z + dz; if (u >= 0 && v >= 0 && u < G && v < G) b[z * G + x] = a[v * G + u]; } return b; };
/* c = carro; funda = lâmina d'água sob ele (m) */
function molhaCarro(c, funda, dt) {
  const dentro = funda > .04, v = Math.abs(c.v); if (!dentro && energia < .004) { if (centro.value.x < 9e4) centro.value.set(1e5, 1e5); return; } if (!dt) return;
  const nx = Math.round(c.x / CEL), nz = Math.round(c.z / CEL); if (centro.value.x > 9e4) { h0.fill(0); h1.fill(0); esp.fill(0); ox = nx; oz = nz; } else if (Math.hypot(nx - ox, nz - oz) > 14) { const a = nx - ox, b = nz - oz; h0 = rola(h0, a, b); h1 = rola(h1, a, b); esp = rola(esp, a, b); ox = nx; oz = nz; }
  resto = Math.min(.05, resto + dt); const P = 1 / 90;
  while (resto >= P) {
    resto -= P; if (dentro) for (let z = -9; z <= 9; z++) for (let x = -9; x <= 9; x++) { // o casco empurra a água na frente e abre um vazio atrás
      const i = nx - ox + G / 2 + x, j = nz - oz + G / 2 + z; if (i < 2 || j < 2 || i > G - 3 || j > G - 3) continue; const wx = (ox + i - G / 2) * CEL - c.x, wz = (oz + j - G / 2) * CEL - c.z, f = wx * c.fx + wz * c.fz, l = Math.abs(wx * c.fz - wz * c.fx); if (l > 1.15 || Math.abs(f) > 2.4) continue;
      const k = j * G + i, m = Math.min(1, funda * 2.5) * Math.min(1, v / 9) * Math.sign(c.v || 1); h1[k] += (f > 1.1 ? .05 : f < -1 ? -.04 : 0) * m; if (l > .5 || f < -1.2) esp[k] = Math.min(1, esp[k] + Math.abs(m) * .11);
    }
    let e = 0; for (let z = 1; z < G - 1; z++) for (let x = 1; x < G - 1; x++) { const k = z * G + x, n = ((h1[k - 1] + h1[k + 1] + h1[k - G] + h1[k + G]) * .25 - h1[k]) * .9 + h1[k] * 2 - h0[k]; h0[k] = Math.max(-.4, Math.min(.4, n * .989)); esp[k] *= .9905; e = Math.max(e, Math.abs(h0[k]), esp[k] * .1); } [h0, h1] = [h1, h0]; energia = e;
  }
  for (let z = 1; z < G - 1; z++) for (let x = 1; x < G - 1; x++) { const k = z * G + x, b = Math.min(1, Math.min(x, z, G - 1 - x, G - 1 - z) / 9); dg[k * 4] = half((h1[k + 1] - h1[k - 1]) / (2 * CEL) * b); dg[k * 4 + 1] = half((h1[k + G] - h1[k - G]) / (2 * CEL) * b); dg[k * 4 + 2] = half(h1[k] * b); dg[k * 4 + 3] = half(esp[k] * b); }
  centro.value.set(ox * CEL, oz * CEL); tg.needsUpdate = true;
}
const rastro = (xz, nivel) => { const u = xz.sub(centro).div(G * CEL).add(.5 + .5 / G), d = step(abs(u.x.sub(.5)), .49).mul(step(abs(u.y.sub(.5)), .49)), t = texture(tg, u); return (nivel === undefined ? t : t.level(nivel)).mul(d); };

/* --- cor ---
   prof = profundidade; inc = inclinação extra em xz; cob = espuma 0..1; luz = quanto de céu atravessa a crista.
   devolve cor já misturada e a opacidade de quem deixa ver o fundo */
function pintaMar(prof, inc, cob, crista = float(0)) {
  const w = positionWorld, para = cameraPosition.sub(w), dist = length(para), V = para.div(dist), perto = smoothstep(170, 25, dist), raso = smoothstep(.0, 2.2, prof);
  const A = onda(w.xz, 1.9, .5), B = onda(w.xz, 1, 0), C = onda(w.xz, .23, 1.1), rs = rastro(w.xz), vento = ruido(w.xz.mul(.0031).add(mare.mul(.002))).g.mul(1.1).add(.45);
  const incl = A.xy.mul(.55).add(B.xy.mul(.6)).mul(raso.mul(.75).add(.25)).add(C.xy.mul(perto.mul(.95).add(.16)).mul(vento)).add(inc).add(rs.xy);
  const Nw = normalize(vec3(incl.x.negate(), 1, incl.y.negate())), NV = max(dot(Nw, V), .02), asp = mix(float(.055), float(.2), smoothstep(30, 900, dist)); // de longe as ondas somem no pixel e viram aspereza
  const fres = pow(float(1).sub(NV), float(5).mul(exp(asp.mul(-2.2)))).mul(.98).div(asp.mul(3).add(1)).add(.02).clamp(0, 1);
  const R = reflect(V.negate(), Nw), Rc = normalize(vec3(R.x, abs(R.y).add(asp.mul(.35)), R.z)), claridade = dot(U.horizonte.add(U.zenite.mul(2)), vec3(.33));
  const lobo = (dir, a) => { const h = normalize(V.add(dir)), c = max(dot(Nw, h), .001), c2 = c.mul(c), a2 = a.mul(a); return exp(c2.sub(1).div(c2.mul(a2))).div(a2.mul(c2).mul(c2).mul(3.1416)); };
  const sol = min(lobo(U.sol, asp.mul(.6).add(.008)).mul(fres.mul(.9).add(.03)).mul(.11), 2.6).mul(U.disco), lua = min(lobo(normalize(vec3(-.45, .55, .7)), asp.add(.02)).mul(fres.add(.03)).mul(.12), 2).mul(U.noite);
  // luz que entra na água: verde-azulada, mais forte na crista contra o sol
  const contra = pow(max(dot(V.negate(), normalize(vec3(U.sol.x, .08, U.sol.z))), 0), 3), altoMar = A.z.add(B.z.mul(.6)), fino = crista.add(smoothstep(.1, .9, altoMar).mul(.35)).clamp(0, 1.4);
  const funda = vec3(.008, .075, .115).mul(claridade).mul(1.5), verde = vec3(.05, .42, .38), corpo = funda.add(verde.mul(claridade).mul(fino.mul(.75).add(.10))).add(verde.mul(U.corSol).mul(fino).mul(contra).mul(U.disco).mul(.55));
  const passa = exp(max(prof, 0).negate().mul(vec3(.95, .26, .20))), areia = vec3(.52, .45, .33).mul(claridade).mul(1.1), agua = corpo.mul(float(1).sub(passa.y.mul(.8))).add(areia.mul(passa).mul(.75));
  const quebra = smoothstep(.46, .95, A.w.mul(.6).add(B.w.mul(.55)).add(.12)).mul(vento.sub(.55).max(0)).mul(1.3).mul(smoothstep(2, 7, prof)), E = renda(w.xz, max(max(cob, quebra.mul(.62)), rs.w.mul(.85)).clamp(0, 1));
  const branco = vec3(claridade.mul(.86)).add(U.corSol.mul(U.disco).mul(.10)).mul(float(.62).add(texture(tEsp, w.xz.mul(.47)).r.mul(.42)).add(incl.x.add(incl.y).mul(.35)).clamp(.45, 1.1));
  const T1 = exp(max(prof, 0).mul(-.62)).mul(float(1).sub(fres)), alfa = max(float(1).sub(T1), E), luz = min(ceu(Rc), vec3(claridade.mul(1.5).add(.12))).mul(fres).add(U.corSol.mul(sol)).add(vec3(.6, .75, 1).mul(lua));
  return { opaca: mix(agua.mul(float(1).sub(fres)).add(luz), branco, E), rasa: mix(corpo.mul(1.5).mul(float(1).sub(exp(max(prof, 0).mul(-.62)))).mul(float(1).sub(fres)).add(luz).div(max(float(1).sub(T1), .02)), branco, E), alfa };
}
/* rede de luz no fundo raso */
const caustica = (xz) => { const a = onda(xz.mul(3.1), 1, .3).w, b = onda(xz.mul(3.7), 1, 1.9).w; return pow(max(float(1).sub(abs(a.sub(b)).mul(2.6)), 0), 5); };
/* malha em anéis centrada na câmera: fina perto, larga no horizonte.
   some cameraPosition.xz à posição no material */
function malha() {
  const na = leve ? 128 : 216, nr = leve ? 90 : 150, pos = [], nor = [], ix = [];
  for (let k = 0; k <= nr; k++) { const q = 1.2 * Math.pow(7000 / 1.2, k / nr); for (let a = 0; a < na; a++) { pos.push(Math.cos(a / na * 6.28318) * q, 0, Math.sin(a / na * 6.28318) * q); nor.push(0, 1, 0); } }
  for (let k = 0; k < nr; k++) for (let a = 0; a < na; a++) { const p = k * na + a, q = k * na + (a + 1) % na; ix.push(p, q, p + na, q, q + na, p + na); } for (let a = 1; a < na - 1; a++) ix.push(0, a + 1, a);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(ix); return g;
}
return { mare, ondulacao, nivel, renda, molhaCarro, rastro, pintaMar, caustica, malha };
}
