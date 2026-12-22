/* Ilha, mar e pista. A altura do terreno é uma função pura (altura), usada
   tanto pela malha quanto para plantar árvores, casas e pedras. */
import * as THREE from 'three/webgpu';
import {
  attribute, texture, uv, vec2, vec3, vec4, float, mix, smoothstep, normalize, positionWorld, normalWorld, cameraPosition,
  transformNormalToView, abs, max, min, pow, dot, reflect, time, fract, step, sin, length, exp, normalWorldGeometry
} from 'three/tsl';
import { scene, U, ceuBase } from './luz.js';
import { N, DS, maisPerto, px, py, pz, naPonte, costa, serra, acessos, noAcesso, foraDaCidade, areia, pesoPraia } from './pista.js';
import { FRACO, CIDADE } from './config.js';
import { ruido } from './ruido.js';

/* --- ruído em JS --- */
const h2 = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
function vn(x, z) {
  const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (h2(i, j) * (1 - u) + h2(i + 1, j) * u) * (1 - v) + (h2(i, j + 1) * (1 - u) + h2(i + 1, j + 1) * u) * v;
}
export function fbm(x, z, o = 5) { let a = .5, s = 0; for (let i = 0; i < o; i++) { s += a * vn(x, z); x = x * 2.03 + 17.1; z = z * 2.03 + 9.2; a *= .5; } return s; }
const crista = (x, z) => { let a = .5, s = 0; for (let i = 0; i < 5; i++) { s += a * (1 - Math.abs(vn(x, z) * 2 - 1)); x = x * 2.1 + 5; z = z * 2.1 + 3; a *= .5; } return s; };
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/* média da posição da ponte = centro da baía */
const baia = { x: 0, z: 0, n: 0 };
for (let i = 0; i < N; i++) if (naPonte(i * DS)) { baia.x += px[i]; baia.z += pz[i]; baia.n++; }
baia.x /= baia.n; baia.z /= baia.n;

export function altura(x, z) {
  const p = maisPerto(x, z, 12);
  if (!p) return -40;
  const { d, l, i } = p, hr = py[i];
  let nat;
  if (l > 0) { // lado do mar
    const larg = 16 + Math.pow(fbm(x * .008, z * .008, 3), 2) * 150;
    nat = hr * (1 - ss(6, larg, d)) + (fbm(x * .03, z * .03) - .62) * 9 * ss(10, 40, d) - 26 * ss(larg * .55, larg + 60, d);
    nat += (crista(x * .02, z * .02) - .5) * 9 * ss(16, 50, d) * (1 - ss(larg * .7, larg + 20, d));
  } else {     // miolo da ilha: serra
    const morro = Math.exp(-((x - 186) ** 2 + (z + 105) ** 2) / 9000) * 105 + Math.exp(-((x + 130) ** 2 + (z + 85) ** 2) / 7500) * 62;
    nat = hr + (24 - hr) * ss(25, 150, d) + ss(8, 130, d) * (morro * (.55 + crista(x * .008, z * .008) * .75) + (fbm(x * .012, z * .012) - .42) * 46);
    nat += (crista(x * .035, z * .035) - .55) * 13 * ss(12, 50, d);
  }
  // baía sob a ponte
  const db = Math.hypot(x - baia.x, z - baia.z);
  const b = 1 - ss(95, 175, db + (fbm(x * .02, z * .02) - .5) * 50);
  nat = nat * (1 - b) - 14 * b;
  // perto da pista o terreno acompanha o asfalto (menos na ponte)
  const cola = (1 - ss(11, 36, d)) * (1 - b * ss(0, 1, naPonte(i * DS) ? 1 : 0));
  let y = nat * (1 - cola) + (hr - .9 - Math.max(-9, Math.min(9, l)) * .02) * cola;
  // cidade plana, estrada da serra e acessos assentam o terreno
  const c = 1 - ss(0, 40, foraDaCidade(x, z)); y += (CIDADE.h - .6 - y) * c;
  const q = serra.maisPerto(x, z, 1); if (q) { const k = 1 - ss(9, 34, q.d); y += (py2(q.i) - .9 - y) * k * (1 - c); }
  for (const a of acessos) { const e = noAcesso(a, x, z), k = (1 - ss(10, 26, Math.abs(e.q))) * ss(-6, 0, e.t) * (1 - ss(a.comp, a.comp + 6, e.t)); if (k > 0) y += (e.y - .9 - y) * k; }
  if (l > 5 && i * DS < 480) { const k = pesoPraia(i * DS) * ss(9, 13, l) * (1 - ss(112, 150, l)); if (k > 0) y += (areia(i * DS, l) - .7 - y) * k; }
  return y;
}
const py2 = (i) => serra.py[i];

const carrega = new THREE.TextureLoader();
export const aniso = { v: 8 };
function tex(nome, srgb) {
  const t = carrega.load('./assets/' + nome + '.webp');
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso.v;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const T = {
  asf: tex('asphalt_02', 1), asfN: tex('asphalt_02_n'), gra: tex('aerial_grass_rock', 1),
  roc: tex('rock_face_03', 1), rocN: tex('rock_face_03_n'), are: tex('coast_sand_01', 1)
};

/* --- malha da ilha --- */
const LADO = 1500, SEG = FRACO ? 220 : 340;
export const mapaAltura = new Float32Array((SEG + 1) ** 2);
{
  const g = new THREE.PlaneGeometry(LADO, LADO, SEG, SEG).rotateX(-Math.PI / 2);
  const p = g.attributes.position, dist = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = altura(x, z);
    p.setY(i, y); mapaAltura[i] = y;
    dist[i] = Math.min(60, maisPerto(x, z, 2)?.d ?? 60, serra.maisPerto(x, z, 2)?.d ?? 60, foraDaCidade(x, z) + 4);
  }
  g.setAttribute('dist', new THREE.BufferAttribute(dist, 1));
  g.computeVertexNormals();
  // tira triângulos longe no fundo do mar
  const idx = g.index.array, novo = [];
  for (let i = 0; i < idx.length; i += 3) if (Math.max(p.getY(idx[i]), p.getY(idx[i + 1]), p.getY(idx[i + 2])) > -13) novo.push(idx[i], idx[i + 1], idx[i + 2]);
  g.setIndex(novo);

  const m = new THREE.MeshStandardNodeMaterial();
  const w = positionWorld, nG = normalWorldGeometry;
  const macro = ruido(w.xz.mul(0.0021)).r;
  const medio = ruido(w.xz.mul(0.013)).g;
  const uvG = w.xz.mul(0.11), uvR = 0.055;
  const gra = texture(T.gra, uvG).rgb.mul(texture(T.gra, w.xz.mul(0.017)).rgb.mul(1.5).add(0.35));
  // vegetação mediterrânea: do verde ao palha
  const verde = mix(vec3(0.62, 0.86, 0.34), vec3(1.35, 1.08, 0.58), smoothstep(0.3, 0.75, macro.mul(0.65).add(medio.mul(0.35))));
  const rocX = texture(T.roc, w.zy.mul(uvR)).rgb, rocZ = texture(T.roc, w.xy.mul(uvR)).rgb;
  const pesoX = smoothstep(0.35, 0.65, abs(nG.x).div(abs(nG.x).add(abs(nG.z)).add(1e-4)));
  const roc = mix(rocZ, rocX, pesoX).mul(mix(vec3(1.25, 1.08, 0.9), vec3(0.95, 0.9, 0.86), macro)).mul(1.15);
  const are = texture(T.are, w.xz.mul(0.13)).rgb.mul(vec3(1.25, 1.1, 0.88));
  const incl = smoothstep(0.84, 0.68, nG.y.add(medio.sub(0.5).mul(0.14)));
  const praia = smoothstep(4.2, 1.6, w.y.add(medio.mul(2.2))).mul(float(1).sub(incl));
  const beira = smoothstep(17.0, 9.0, attribute('dist', 'float').add(medio.mul(5)));
  let c = mix(gra.mul(verde), roc, incl);
  c = mix(c, are, praia);
  c = mix(c, are.mul(vec3(0.72, 0.64, 0.55)), beira.mul(0.6).mul(float(1).sub(incl)));
  const molhado = smoothstep(1.3, 0.2, w.y);
  m.colorNode = vec4(c.mul(mix(float(1), float(0.45), molhado)), 1);
  m.roughnessNode = mix(float(0.95), float(0.35), molhado);
  const t2 = (t, u) => texture(t, u).xy.mul(2).sub(1);
  const ng = ruido(w.xz.mul(0.21)).rg.sub(0.5).mul(1.3);
  const nrX = t2(T.rocN, w.zy.mul(uvR)), nrZ = t2(T.rocN, w.xy.mul(uvR));
  const nr = mix(vec3(nrZ.x, nrZ.y, 0), vec3(0, nrX.y, nrX.x), pesoX).mul(1.5);
  m.normalNode = transformNormalToView(normalize(nG.add(mix(vec3(ng.x, 0, ng.y.negate()), nr, incl))));
  const ilha = new THREE.Mesh(g, m);
  ilha.receiveShadow = true; ilha.castShadow = true;
  scene.add(ilha);
}

/* --- mar --- */
export let pintaMar;
{
  // normais que se repetem sem emenda: soma de senos com frequência inteira
  const n = 256, d = new Uint8Array(n * n * 4), ondas = [];
  let sd = 7; const r = () => (sd = sd * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 46; i++) { const f = 2 + r() * 17, a = r() * 6.283; ondas.push([Math.round(Math.cos(a) * f), Math.round(Math.sin(a) * f), r() * 6.283, .9 / Math.pow(f, .75)]); }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let gx = 0, gy = 0, al = 0;
    for (const [a, b, f, m] of ondas) { const t = (a * x + b * y) / n * 6.28318 + f, c = Math.cos(t) * m; gx += c * a * .06; gy += c * b * .06; al += Math.sin(t) * m; }
    const i = (y * n + x) * 4; d[i] = 128 + gx * 60; d[i + 1] = 128 + gy * 60; d[i + 2] = 128 + al * 26; d[i + 3] = 255;
  }
  const tn = new THREE.DataTexture(d, n, n); tn.wrapS = tn.wrapT = THREE.RepeatWrapping; tn.generateMipmaps = true;
  tn.minFilter = THREE.LinearMipmapLinearFilter; tn.magFilter = THREE.LinearFilter; tn.anisotropy = 8; tn.needsUpdate = true;
  // profundidade para a cor rasa e a espuma
  const meia = new Uint16Array((SEG + 1) ** 2 * 4), H = THREE.DataUtils.toHalfFloat;
  for (let i = 0; i < mapaAltura.length; i++) {
    // canal g: trecho que a malha da praia desenha no lugar deste mar
    const p = maisPerto(-LADO / 2 + i % (SEG + 1) * LADO / SEG, -LADO / 2 + Math.floor(i / (SEG + 1)) * LADO / SEG, 5), s = p ? p.i * DS : 0;
    meia[i * 4] = H(Math.max(-16, Math.min(4, mapaAltura[i]))); meia[i * 4 + 1] = H(p && p.l > 54 && p.l < 164 && s > 12 && s < 482 ? 1 : 0);
  }
  const td = new THREE.DataTexture(meia, SEG + 1, SEG + 1, THREE.RGBAFormat, THREE.HalfFloatType); td.minFilter = td.magFilter = THREE.LinearFilter; td.needsUpdate = true;

  const m = new THREE.MeshBasicNodeMaterial();
  const w = positionWorld, V = normalize(cameraPosition.sub(w)), dist = length(cameraPosition.sub(w));
  const s = (e, vx, vz) => texture(tn, w.xz.mul(e).add(vec2(time.mul(vx), time.mul(vz)))).xyz.mul(2).sub(1);
  const o = s(0.011, .004, .006).add(s(0.037, -.011, .008)).add(s(0.12, .02, -.024).mul(0.7));
  const calma = mix(float(0.34), float(0.10), smoothstep(100, 1800, dist));
  const crista = o.z.mul(0.5).add(0.5), claridade = dot(U.horizonte.add(U.zenite.mul(2)), vec3(0.33));
  /* prof = profundidade, inc = inclinação da onda em xz, esp = espuma 0..1 */
  pintaMar = (prof, inc, esp) => {
  const Nw = normalize(vec3(o.x.mul(calma).sub(inc.x), 1, o.y.mul(calma).sub(inc.y)));
  const fres = pow(float(1).sub(max(dot(Nw, V), 0.0)), 5).mul(0.94).add(0.03);
  const R = reflect(V.negate(), Nw).toVar();
  const Rc = normalize(vec3(R.x, abs(R.y).add(0.02), R.z));
  const agua = mix(vec3(0.012, 0.075, 0.11), vec3(0.06, 0.34, 0.33), exp(max(prof, 0.0).mul(-0.26))).mul(claridade).mul(1.15);
  const brilho = pow(max(dot(Rc, U.sol), 0.0), 420).mul(9).add(pow(max(dot(Rc, U.sol), 0.0), 60).mul(0.55)).mul(U.disco);
  const lua = pow(max(dot(Rc, normalize(vec3(-0.45, 0.55, 0.7))), 0.0), 260).mul(0.8).mul(U.noite);
  const cAgua = mix(agua, ceuBase(Rc), fres).add(U.corSol.mul(brilho)).add(vec3(0.6, 0.75, 1).mul(lua));
  return mix(cAgua, vec3(claridade.mul(1.1)), esp); };
  const uvd = w.xz.div(LADO).add(0.5), dentro = step(abs(uvd.x.sub(0.5)), 0.5).mul(step(abs(uvd.y.sub(0.5)), 0.5)), td_ = texture(td, uvd.mul(SEG).add(.5).div(SEG + 1)), prof = mix(float(16), td_.r.negate(), dentro);
  const espuma = smoothstep(1.5, 0.1, prof.add(crista.mul(1.4)).add(sin(time.mul(0.7).add(prof.mul(2.2))).mul(0.45))).mul(smoothstep(0.3, 0.75, crista.add(0.22)));
  m.colorNode = vec4(pintaMar(prof, vec2(0), espuma.mul(0.75)), 1); m.maskNode = td_.g.mul(dentro).lessThan(.5);
  const g = new THREE.RingGeometry(0.1, 6800, 96, 40).rotateX(-Math.PI / 2);
  const mar = new THREE.Mesh(g, m);
  mar.frustumCulled = false;
  scene.add(mar);
}

/* --- fita ao longo da pista: perfil = [[l, dy], ...]; pistas estreitas
   encolhem o perfil, mas guardam a medida original para o desenho do asfalto --- */
export function fita(perfil, { pista = costa, de = 0, ate = pista.L, passo = pista.DS } = {}) {
  const n = Math.round((ate - de) / passo), P = perfil.length, pos = [], la = [], sa = [], ka = [], ix = [], o = {};
  for (let i = 0; i <= n; i++) {
    const s = de + (ate - de) * i / n; pista.ponto(s, 0, o);
    const k = pista.curvatura(s);
    for (const [l0, dy] of perfil) {
      const l = l0 * pista.e, lim = Math.max(-9.5, Math.min(9.5, l));
      pos.push(o.x + o.rx * l, o.y - lim * o.bank + dy, o.z + o.rz * l);
      la.push(l0); sa.push(s); ka.push(k);
    }
    if (i < n) for (let j = 0; j < P - 1; j++) { const a = i * P + j; ix.push(a, a + 1, a + P, a + 1, a + P + 1, a + P); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('lat', new THREE.Float32BufferAttribute(la, 1));
  g.setAttribute('comp', new THREE.Float32BufferAttribute(sa, 1));
  g.setAttribute('curva', new THREE.Float32BufferAttribute(ka, 1));
  g.setIndex(ix); g.computeVertexNormals();
  return g;
}

/* farol do jogador iluminando o próprio chão: dois fachos que abrem à frente */
export function farolNoChao() {
  const df = positionWorld.xz.sub(U.carro.xy), fr = dot(df, U.carro.zw), la = df.x.mul(U.carro.w).sub(df.y.mul(U.carro.z)), larg = fr.mul(0.17).add(0.55);
  const facho = (o) => { const q = la.sub(fr.mul(0.02).add(0.62).mul(o)).div(larg); return exp(q.mul(q).negate()); };
  return facho(1).add(facho(-1)).mul(smoothstep(1.6, 9, fr)).mul(smoothstep(74, 8, fr));
}
export const texAsfalto = T.asf, texAreia = T.are;
export const POSTE = 44; // distância entre postes de luz
{
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide });
  const l = attribute('lat', 'float'), s = attribute('comp', 'float'), k = attribute('curva', 'float');
  const al = abs(l), uvA = vec2(l, s).mul(0.2);
  const longe = smoothstep(260, 60, length(positionWorld.sub(cameraPosition)));
  const as0 = texture(T.asf, uvA).rgb, asf = mix(vec3(0.115, 0.112, 0.112), as0, 0.62);
  const mancha = ruido(vec2(l.mul(0.045), s.mul(0.0045))).g;
  // trilhos de borracha onde os carros passam
  const borracha = smoothstep(1.6, 0.0, abs(al.sub(1.9))).mul(0.3).add(smoothstep(3.6, 0.6, al).mul(0.12));
  let c = asf.mul(mix(0.62, 0.9, mancha)).mul(float(1).sub(borracha));
  const gasto = ruido(vec2(l.mul(0.11), s.mul(0.05))).b.mul(0.5).add(0.55);
  const tinta = vec3(0.78, 0.76, 0.7).mul(gasto);
  const borda = smoothstep(0.09, 0.06, abs(al.sub(6.35)));
  const eixo = smoothstep(0.085, 0.06, al).mul(step(fract(s.div(12)), 0.42));
  c = mix(c, tinta, max(borda, eixo));
  // zebra só nas curvas
  const zebra = step(6.6, al).mul(step(al, 7.7)).mul(smoothstep(0.0045, 0.006, abs(k)));
  const listra = step(0.5, fract(s.div(3.2)));
  c = mix(c, mix(vec3(0.62, 0.035, 0.03), vec3(0.78, 0.76, 0.72), listra).mul(gasto), zebra);
  const acost = smoothstep(7.25, 7.75, al.add(mancha.mul(0.4))).mul(float(1).sub(zebra));
  const cas = texture(T.are, positionWorld.xz.mul(0.3)).rgb.mul(vec3(0.78, 0.7, 0.6));
  c = mix(c, cas, acost);
  // largada quadriculada
  const xad = step(0.5, fract(l.mul(0.5))).sub(step(0.5, fract(s.mul(0.5)))).abs();
  c = mix(c, vec3(xad.mul(0.8).add(0.02)), step(abs(s.sub(3)), 2).mul(step(al, 6.3)));
  m.colorNode = vec4(c, 1);
  m.roughnessNode = mix(mix(float(0.78), float(0.5), mancha.mul(borracha.add(0.5))), float(0.95), acost);
  const nt = texture(T.asfN, uvA).xy.mul(2).sub(1).mul(0.55).mul(longe);
  m.normalNode = transformNormalToView(normalize(normalWorldGeometry.mul(vec3(1).mul(step(0, normalWorldGeometry.y).mul(2).sub(1))).add(vec3(nt.x, 0, nt.y))));
  // poças de luz dos postes, à noite
  const ds = abs(fract(s.div(POSTE)).sub(0.5)).mul(POSTE);
  const luz = exp(ds.mul(ds).negate().div(75).sub(l.sub(4).mul(l.sub(4)).div(46)));
  const farol = farolNoChao();
  m.emissiveNode = c.mul(U.noite).mul(vec3(1, 0.66, 0.36).mul(luz).mul(2.3).add(vec3(1, 0.93, 0.78).mul(farol).mul(1.9)));
  const perfil = [[-13, -5.5], [-9.6, -.35], [-7.8, -.03], [-7, 0], [-3.5, .03], [0, .05], [3.5, .03], [7, 0], [7.8, -.03], [9.6, -.35], [13, -5.5]];
  for (const pista of [costa, serra]) { const k = new THREE.Mesh(fita(perfil, { pista }), m); k.receiveShadow = true; scene.add(k); }
  // ruas de acesso, da cidade até as pistas
  for (const a of acessos) {
    const pos = [], la = [], sa = [], ka = [], ix = [], n = Math.ceil(a.comp / 3);
    for (let i = 0; i <= n; i++) { const t = a.comp * i / n, x = a.ax + a.dx * t, z = a.az + a.dz * t, y = noAcesso(a, x, z).y + .06 * Math.min(1, t / 6); for (const [l, dy] of perfil) { const w = i === n ? Math.max(-7, Math.min(7, l)) : l; pos.push(x - a.dz * w, y + (w === l ? dy : 0), z + a.dx * w); la.push(l); sa.push(24 + t); ka.push(0); } if (i < n) for (let j = 0; j < perfil.length - 1; j++) { const q = i * perfil.length + j, r = q + perfil.length; ix.push(q, q + 1, r, q + 1, r + 1, r); } }
    const g = new THREE.BufferGeometry(); for (const [nm, v, d] of [['position', pos, 3], ['lat', la, 1], ['comp', sa, 1], ['curva', ka, 1]]) g.setAttribute(nm, new THREE.Float32BufferAttribute(v, d)); g.setIndex(ix); g.computeVertexNormals();
    const k = new THREE.Mesh(g, m); k.receiveShadow = true; scene.add(k);
  }
}
