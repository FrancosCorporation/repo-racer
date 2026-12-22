/* Tudo que povoa a ilha. Quase tudo é instanciado e dividido em blocos, para
   a placa só desenhar o que está perto e dentro da tela. */
import * as THREE from 'three/webgpu';
import { attribute, texture, uv, vec2, vec3, vec4, float, mix, smoothstep, positionLocal, positionWorld, time, sin, uniform, instanceIndex, hash, normalize, cameraPosition, length, max, dot, pow, normalView, positionViewDirection, abs, step, fract } from 'three/tsl';
import { scene, U } from './luz.js';
import { L, ponto, maisPerto, naPonte, naGaleria, curvatura, costa, serra, pistas, abertura, naPraia, ocupado } from './pista.js';
import { altura, fita, POSTE, fbm } from './terreno.js';
import { REPOS, PONTE, GALERIA, FRACO } from './config.js';
import { imagem } from './logos.js';
import { criaTorcida } from './gente.js';

let sd = 4242; const r = () => (sd = sd * 16807 % 2147483647) / 2147483647;
const V = (x, y, z) => new THREE.Vector3(x, y, z), UM = V(1, 1, 1);
const Mt = new THREE.Matrix4(), Qt = new THREE.Quaternion(), Eu = new THREE.Euler(), Cc = new THREE.Color();
export const mat = (p, ry, s, rx = 0, rz = 0) => new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(Eu.set(rx, ry, rz, 'YXZ')), typeof s === 'number' ? V(s, s, s) : s);

/* junta geometrias pintando cada uma por vértice */
export function junta(lista) {
  const pos = [], nor = [], cor = [], uvs = [], ix = [];
  for (const [g, c, em = 0] of lista) {
    const k = pos.length / 3, n = g.attributes.position.count; Cc.set(c);
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); uvs.push(...(g.attributes.uv?.array ?? new Float32Array(n * 2)));
    for (let i = 0; i < n; i++) cor.push(Cc.r, Cc.g, Cc.b, em);
    const id = g.index ? g.index.array : [...Array(n).keys()]; for (const i of id) ix.push(i + k);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setAttribute('tom', new THREE.Float32BufferAttribute(cor, 4)); g.setIndex(ix); return g;
}
/* material único dos objetos pintados: alfa do tom = quanto acende à noite */
export const pintado = new THREE.MeshStandardNodeMaterial({ roughness: .82 });
{ const t = attribute('tom', 'vec4'); pintado.colorNode = vec4(t.rgb, 1); pintado.emissiveNode = t.rgb.mul(t.a).mul(U.noite.mul(3).add(0.06)); }
export const caixa = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
export const cil = (a, b, h, n, x = 0, y = 0, z = 0) => new THREE.CylinderGeometry(a, b, h, n).translate(x, y, z);

/* blocos por região, com distância máxima */
const blocos = [];
export function semeia(geo, material, itens, { lado = 170, longe = 900, sombra = true, cor = false } = {}) {
  const m = new Map();
  for (const it of itens) { const e = it.m.elements, k = Math.floor(e[12] / lado) + ',' + Math.floor(e[14] / lado); (m.get(k) ?? m.set(k, []).get(k)).push(it); }
  for (const l of m.values()) {
    const im = new THREE.InstancedMesh(geo, material, l.length);
    l.forEach((it, i) => { im.setMatrixAt(i, it.m); if (cor) im.setColorAt(i, Cc.set(it.c)); });
    im.castShadow = sombra; im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im);
    blocos.push({ im, c: im.boundingSphere.center, r: im.boundingSphere.radius, longe, sombra });
  }
}
export const alcance = { k: 1 };
export function atualizaBlocos(cam) {
  for (const b of blocos) { const d = b.c.distanceTo(cam.position) - b.r; b.im.visible = d < b.longe * alcance.k; b.im.castShadow = b.sombra && d < 110; }
}

/* --- vegetação --- */
function folhagem(tipo) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  for (let i = 0; i < 150; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 46, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, v = 95 + r() * 130 | 0;
    g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = tipo ? 5 : 2.2; g.beginPath(); g.moveTo(x, y); const b = a + (r() - .5) * 1.6; g.lineTo(x + Math.cos(b) * 15, y + Math.sin(b) * 15); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}
const vento = (forca) => { const f = sin(time.mul(1.7).add(positionWorld.x.mul(.12)).add(positionLocal.y.mul(2))).mul(forca); return positionLocal.add(vec3(f, 0, f.mul(.6))); };
function matFolha(t, claro, escuro) {
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: .85, alphaTest: .42 });
  const x = texture(t, uv()), tom = attribute('tom', 'vec4').r;
  m.colorNode = vec4(mix(vec3(...escuro), vec3(...claro), x.r.mul(tom)), x.a);
  // luz atravessando as folhas contra o sol
  const contra = pow(max(dot(normalize(positionWorld.sub(cameraPosition)), U.sol), 0.0), 3);
  m.emissiveNode = vec3(...claro).mul(U.corSol).mul(contra).mul(tom).mul(x.r).mul(U.disco).mul(0.55);
  return m;
}
/* copa: cartões com normais esféricas, para a luz correr macia */
function copa(blocosCopa, tam, n) {
  const pos = [], nor = [], uvs = [], tom = [], ix = [], a = V(), b = V(), p = V(), q = V();
  for (const [cx, cy, cz, rx, ry, rz, peso] of blocosCopa) for (let i = 0; i < n * peso; i++) {
    p.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).normalize(); const d = .62 + r() * .38;
    q.set(cx + p.x * rx * d, cy + p.y * ry * d, cz + p.z * rz * d);
    a.set(r() - .5, r() - .5, r() - .5).cross(p).normalize(); b.crossVectors(p, a).normalize(); a.addScaledVector(p, (r() - .5) * .9).normalize();
    const k = pos.length / 3, s = tam * (.75 + r() * .5);
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(q.x + (a.x * u + b.x * v) * s, q.y + (a.y * u + b.y * v) * s, q.z + (a.z * u + b.z * v) * s); nor.push(p.x, p.y * .8 + .45, p.z); uvs.push((u + 1) / 2, (v + 1) / 2); const o = .42 + .58 * Math.max(0, Math.min(1, (p.y + 1) / 2 * .8 + d * .3)); tom.push(o, o, o, 0); }
    ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setAttribute('tom', new THREE.Float32BufferAttribute(tom, 4)); g.setIndex(ix); return g;
}
const den = FRACO ? .45 : 1;
/* construções fora da cidade [x, z, raio]; a vegetação só é plantada no fim, longe delas */
export const obras = [], plantadas = [], plantio = []; const limpo = (raio) => ({ m }) => { const e = m.elements, k = Math.hypot(e[0], e[2]); return !obras.some(([x, z, q]) => Math.hypot(e[12] - x, e[14] - z) < q + raio * k); };
export const LUGARES = REPOS.map((_, i) => {
  let s = L * ((i + .55) / REPOS.length);
  for (let k = 0; k < 40 && [-20, 0, 20, 30].some((d) => naPonte(s + d) || naGaleria(s + d) || abertura(costa, s + d, 1, 26) || abertura(costa, s + d, -1, 26)); k++) s += 12;
  return { s, l: (curvatura(s - 40) > 0 || naPraia(s) ? -1 : 1) * 14.6 };
});
const tapaOutdoor = (p) => p && p.d < 26 && LUGARES.some((o) => { const d = o.s - p.s; return d > -7 && d < 95 && o.l * p.l > 0; });
{
  const tf = folhagem(0), tf2 = folhagem(1);
  const mPin = matFolha(tf, [.17, .26, .07], [.018, .04, .015]), mCip = matFolha(tf, [.10, .17, .055], [.012, .03, .014]), mArb = matFolha(tf2, [.27, .29, .09], [.04, .06, .02]);
  for (const m of [mPin, mArb]) m.positionNode = vento(.045);
  // pinheiro-manso: copa em guarda-sol
  const gPin = copa([[0, 8.2, 0, 4.4, 1.35, 4.4, 1], [1.6, 9.1, .6, 2.6, .95, 2.4, .45], [-1.8, 8.9, -.9, 2.3, .9, 2.4, .4]], .95, 62 * (FRACO ? .6 : 1));
  const tronco = (pts, a, b) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), 7, a, 6).toNonIndexed();
  const gTr = junta([[tronco([[0, -.6, 0], [.25, 2.5, .1], [-.1, 5, .2], [.1, 7.6, 0]], .24), 0x6b4a35], [tronco([[0, 5, .2], [1, 6.6, .5], [1.9, 8.2, .7]], .11), 0x6b4a35], [tronco([[-.05, 5.4, .2], [-.9, 6.8, -.4], [-1.9, 8.1, -1]], .11), 0x6b4a35]]);
  const gCip = copa([[0, 1.9, 0, .95, 1.9, .95, .8], [0, 4.6, 0, .85, 2.3, .85, .9], [0, 7.4, 0, .5, 2, .5, .5]], .52, 60 * (FRACO ? .6 : 1));
  const gArb = copa([[0, .55, 0, 1.15, .75, 1.15, 1]], .5, 20);
  const pin = [], cip = [], arb = [], ped = [];
  const cabe = (x, z, min) => { if (ocupado(x, z, min > 12 ? 1.5 : 0)) return null; const p = maisPerto(x, z, 4), y = altura(x, z); if (y < 2.6 || (p && p.d < min)) return null; const e = 3, ny = 1 / Math.hypot((altura(x + e, z) - y) / e, 1, (altura(x, z + e) - y) / e); return { y, ny, p }; };
  for (let i = 0; i < 5200 * den; i++) {
    // metade segue a pista, metade espalha pela ilha
    let x, z; if (i % 2) { const s = r() * L, q = ponto(s, (r() < .62 ? -1 : 1) * (13 + r() * r() * 85)); x = q.x; z = q.z; } else { x = -560 + r() * 1040; z = -430 + r() * 840; }
    const mata = fbm(x * .013 + 40, z * .013, 3); if (mata < .43 + r() * .14) continue;
    const c = cabe(x, z, 12.5); if (!c || c.ny < .82 || tapaOutdoor(c.p)) continue;
    const s = .7 + r() * .65, m = mat(V(x, c.y - .2, z), r() * 6.28, V(s, s * (.85 + r() * .35), s), (r() - .5) * .1, (r() - .5) * .1);
    (r() < .72 ? pin : cip).push({ m });
  }
  for (let s = 0; s < L; s += 13) if (Math.sin(s * .011) > .55 && !naPonte(s) && !naGaleria(s)) { const q = ponto(s, -14.5), c = cabe(q.x, q.z, 12); if (c && c.ny > .8 && !tapaOutdoor(c.p)) cip.push({ m: mat(V(q.x, c.y - .2, q.z), r() * 6, .95 + r() * .3) }); }
  for (let i = 0; i < 5200 * den; i++) { const s = r() * L, l = (r() < .55 ? -1 : 1) * (11.3 + r() * r() * 46); if (naPonte(s)) continue; const q = ponto(s, l), c = cabe(q.x, q.z, 11); if (!c || c.ny < .7) continue; arb.push({ m: mat(V(q.x, c.y - .1, q.z), r() * 6.28, V(.6 + r() * .9, .5 + r() * .9, .6 + r() * .9)) }); }
  const curto = FRACO ? 330 : 620;
  plantio.push(() => { const p = pin.filter(limpo(4.6)); plantadas.push(...p.map(({ m }) => [m.elements[12], m.elements[14], 4.6 * Math.hypot(m.elements[0], m.elements[2])])); semeia(gPin, mPin, p, { longe: curto }); semeia(gTr, pintado, p, { longe: 330 }); semeia(gCip, mCip, cip.filter(limpo(1.6)), { longe: curto }); semeia(gArb, mArb, arb.filter(limpo(1.5)), { longe: 210, lado: 120, sombra: false }); });
  // pedras, na costa e nas encostas
  const gp = new THREE.IcosahedronGeometry(1, 3), pp = gp.attributes.position;
  for (let i = 0; i < pp.count; i++) { const x = pp.getX(i), y = pp.getY(i), z = pp.getZ(i), k = .72 + .55 * fbm(x * 1.7 + 9 + y, z * 1.7 + 4 - y * .6, 4); pp.setXYZ(i, x * k, y * k * .8, z * k); }
  gp.computeVertexNormals();
  for (let i = 0; i < 1500 * den; i++) { const s = r() * L, l = r() < .7 ? 16 + r() * 85 : -(14 + r() * 40), q = ponto(s, l), y = altura(q.x, q.z), p = maisPerto(q.x, q.z, 3); if (y < -7 || (p && p.d < 14) || ocupado(q.x, q.z, 3)) continue; const t = y < 2 ? .8 + r() * r() * 5.5 : .4 + r() * r() * 2.2; ped.push({ m: mat(V(q.x, y, q.z), r() * 6, V(t, t * (.7 + r() * .8), t), r(), r()), c: new THREE.Color(.30, .27, .235).multiplyScalar(.6 + r() * .55) }); }
  plantio.push(() => semeia(gp, new THREE.MeshStandardMaterial({ roughness: .9, flatShading: false }), ped.filter(limpo(1.1)), { longe: 420, cor: true }));
  // capim na beira da pista
  if (!FRACO) {
    const pos = [], nor = [], tom = [], ix = [];
    for (let i = 0; i < 11; i++) { const a = r() * 6.28, d = r() * .42, x = Math.cos(a) * d, z = Math.sin(a) * d, h = .32 + r() * .42, w = .022, b = r() * 6.28, k = pos.length / 3, dx = Math.cos(b) * w, dz = Math.sin(b) * w, tx = Math.cos(a) * h * .45, tz = Math.sin(a) * h * .45; pos.push(x - dx, -.05, z - dz, x + dx, -.05, z + dz, x + tx, h, z + tz); for (let j = 0; j < 3; j++) { nor.push(0, 1, 0); const v = j === 2 ? 1 : .35; tom.push(v, v, v, 0); } ix.push(k, k + 1, k + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('tom', new THREE.Float32BufferAttribute(tom, 4)); g.setIndex(ix);
    const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: .9 }), t = attribute('tom', 'vec4').r;
    m.colorNode = vec4(mix(vec3(.09, .08, .035), vec3(.55, .43, .19), t), 1);
    m.emissiveNode = vec3(.5, .36, .12).mul(U.corSol).mul(pow(max(dot(normalize(positionWorld.sub(cameraPosition)), U.sol), 0.0), 3)).mul(t).mul(U.disco).mul(.6);
    const f = sin(time.mul(2.3).add(positionWorld.x.mul(.35)).add(positionWorld.z.mul(.2))).mul(t).mul(.07); m.positionNode = positionLocal.add(vec3(f, 0, f));
    const cap = []; for (let i = 0; i < 26000; i++) { const s = r() * L, l = (r() < .5 ? -1 : 1) * (10.4 + r() * r() * 15); if (naPonte(s)) continue; const q = ponto(s, l); if (fbm(q.x * .05, q.z * .05, 2) < .3 || ocupado(q.x, q.z)) continue; const y = altura(q.x, q.z); if (y < 3) continue; const e = .8 + r() * .8; cap.push({ m: mat(V(q.x, y, q.z), r() * 6.28, e) }); }
    semeia(g, m, cap, { longe: 75, lado: 60, sombra: false });
  }
}

/* --- guarda-corpo dos dois lados e postes --- */
{
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: .38, metalness: .85 });
  const s = attribute('comp', 'float'); m.colorNode = vec4(mix(vec3(.52, .53, .55), vec3(.62, .05, .04), step(.86, fract(s.div(22))).mul(.0)), 1);
  const est = [], g = junta([[caixa(.12, 1, .1, 0, .3, 0), 0x777a7e], [caixa(.02, .08, .07, -.07, .66, 0), 0xffa030, .8]]), o = {};
  for (const pista of [costa, serra]) for (const l of [-1, 1]) {
    // trechos contínuos entre as aberturas dos acessos
    const n = Math.round(pista.L / 4), livre = [...Array(n + 1).keys()].map((i) => !abertura(pista, i * pista.L / n, l) && !(pista === costa && l > 0 && naPraia(i * pista.L / n))); let ini = -1;
    for (let i = 0; i <= n; i++) {
      if (livre[i] && ini < 0) ini = i; if (ini >= 0 && (!livre[i] || i === n)) { const fim = livre[i] ? i : i - 1; if (fim > ini) { const k = new THREE.Mesh(fita([[l * 9.42, .82], [l * 9.33, .74], [l * 9.42, .64], [l * 9.33, .54], [l * 9.42, .46]], { pista, de: ini * pista.L / n, ate: fim * pista.L / n, passo: 4 }), m); k.castShadow = k.receiveShadow = true; scene.add(k); } ini = -1; }
      if (livre[i] && i < n) { pista.ponto(i * pista.L / n, l * 9.5 * pista.e, o); est.push({ m: mat(V(o.x, o.y - .1, o.z), Math.atan2(o.rx * l, o.rz * l) - Math.PI / 2, 1) }); }
    }
  }
  semeia(g, pintado, est, { longe: 160, lado: 100, sombra: false });
  // postes do lado do mar
  const gp = junta([[cil(.07, .11, 8, 8, 0, 4, 0), 0x3c4046], [caixa(2.6, .08, .1, -1.2, 7.95, 0), 0x3c4046], [caixa(.8, .06, .24, -2.3, 7.88, 0), 0xffc07a, 3.2]]);
  const ps = []; for (const pista of [costa, serra]) for (let s = POSTE / 2; s < pista.L; s += POSTE) if (!(pista === costa && naGaleria(s)) && !abertura(pista, s, 1)) { pista.ponto(s, 9.9 * pista.e, o); ps.push({ m: mat(V(o.x, o.y - .4, o.z), Math.atan2(-o.rz, o.rx), 1) }); }
  semeia(gp, pintado, ps, { longe: 700, lado: 300 });
}

/* --- ponte: arco sobre a baía --- */
{
  const a = PONTE[0] * L - 14, b = PONTE[1] * L + 14, mc = new THREE.MeshStandardMaterial({ color: 0xb9b2a6, roughness: .8, side: THREE.DoubleSide });
  const g = fita([[-10, -.3], [-10, -1.9], [-6, -2.6], [6, -2.6], [10, -1.9], [10, -.3]], { de: a, ate: b, passo: 4 });
  const d = new THREE.Mesh(g, mc); d.castShadow = d.receiveShadow = true; scene.add(d);
  const it = [], o = {}; const gp = junta([[new THREE.CylinderGeometry(1.1, 1.5, 1, 12).translate(-5.5, -.5, 0), 0xb9b2a6], [new THREE.CylinderGeometry(1.1, 1.5, 1, 12).translate(5.5, -.5, 0), 0xb9b2a6]]);
  for (let s = a + 18; s < b - 10; s += 31) { ponto(s, 0, o); const y = o.y - 2.4; it.push({ m: mat(V(o.x, y, o.z), Math.atan2(o.tx, o.tz), V(1, y + 13, 1)) }); }
  semeia(gp, pintado, it, { longe: 1500, lado: 400 });
  // cabos: mastros altos com estais, silhueta contra o céu
  const s0 = (a + b) / 2, cab = [], mast = [];
  for (const [sm] of [[s0 - 52], [s0 + 52]]) {
    ponto(sm, 0, o); const c0 = V(o.x, o.y, o.z), ry = Math.atan2(o.tx, o.tz);
    mast.push([caixa(1.1, 48, 1.6, -10.8, 11, 0).applyMatrix4(mat(c0, ry, 1)), 0xe9e2d4], [caixa(1.1, 48, 1.6, 10.8, 11, 0).applyMatrix4(mat(c0, ry, 1)), 0xe9e2d4], [caixa(22.6, 1.3, 1.4, 0, 27, 0).applyMatrix4(mat(c0, ry, 1)), 0xe9e2d4], [caixa(22.6, .3, .3, 0, 26.2, .9).applyMatrix4(mat(c0, ry, 1)), 0xff5a3c, 3]);
    for (const l of [-10.8, 10.8]) for (let k = -5; k <= 5; k++) if (k) {
      const t = V(0, 34 - Math.abs(k) * 1.6, 0).add(V(l, 0, 0).applyAxisAngle(V(0, 1, 0), ry)).add(c0), e = ponto(sm + k * 9.4, l * -.9), f = V(e.x, e.y, e.z), v = f.clone().sub(t), len = v.length();
      const gc = new THREE.CylinderGeometry(.06, .06, len, 5); gc.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), v.normalize())); gc.translate((t.x + f.x) / 2, (t.y + f.y) / 2, (t.z + f.z) / 2); cab.push([gc, 0xd8d2c6]);
    }
  }
  const mm = new THREE.Mesh(junta([...mast, ...cab]), pintado); mm.castShadow = true; scene.add(mm);
}

/* --- galeria: teto de concreto com colunas abertas para o mar --- */
{
  const a = GALERIA[0] * L, b = GALERIA[1] * L, m = new THREE.MeshStandardNodeMaterial({ roughness: .9, side: THREE.DoubleSide });
  const s = attribute('comp', 'float'), l = attribute('lat', 'float');
  m.colorNode = vec4(vec3(.46, .42, .37).mul(float(.82).add(step(.5, fract(s.div(6))).mul(.12))), 1);
  // fileira de luzes no teto
  m.emissiveNode = vec3(1, .66, .34).mul(smoothstep(.34, .2, abs(l.add(4)))).mul(step(.62, fract(s.div(9)))).mul(U.noite.mul(4).add(1.2));
  const g = fita([[-10.2, -1], [-10.2, 6.4], [-4.5, 6.9], [-3.5, 6.9], [10.6, 6.2], [11.2, 6.2], [11.2, 7.4], [-10.4, 8.4], [-15, 9.4]], { de: a, ate: b, passo: 3 });
  const k = new THREE.Mesh(g, m); k.castShadow = k.receiveShadow = true; scene.add(k);
  const it = [], o = {}, gc = junta([[caixa(.9, 8, 1.1, 0, 2.6, 0), 0x8a8074], [caixa(1.5, .6, 1.7, 0, 5.9, 0), 0x8a8074]]);
  for (let q = a + 1; q < b; q += 9) { ponto(q, 10.7, o); it.push({ m: mat(V(o.x, o.y, o.z), Math.atan2(o.tx, o.tz), 1) }); }
  semeia(gc, pintado, it, { longe: 700, lado: 300 });
}

/* --- vila na encosta --- */
{
  const it = [], jan = 0xffd9a0;
  const casa = (t) => { const l = [[caixa(7, 5.5, 6, 0, 2, 0), t], [new THREE.CylinderGeometry(.01, 5.2, 2, 4, 1).rotateY(Math.PI / 4).scale(1.02, 1, .9).translate(0, 5.7, 0), 0xa04a2c], [caixa(3.4, 3.4, 5, 4.8, .9, .3), t], [caixa(3.7, .25, 5.4, 4.8, 2.7, .3), 0xa04a2c]]; for (const x of [-2.1, 0, 2.1]) for (const y of [1.2, 3.4]) { l.push([caixa(.9, 1.2, .1, x, y, 3.0), jan, .9]); l.push([caixa(.9, 1.2, .1, x, y, -3.0), jan, .9]); } for (const z of [-1.5, 1.5]) l.push([caixa(.1, 1.2, .9, -3.5, 3.2, z), jan, .9]); return junta(l); };
  const A = [], B = [], C = [];
  for (const [cx, cz, n, ra] of [[-130, -60, 60, 95], [340, 130, 24, 60], [-400, -190, 26, 60], [180, -290, 22, 60], [215, 270, 26, 50]]) for (let i = 0; i < n; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * ra, x = cx + Math.cos(a) * d * 1.4, z = cz + Math.sin(a) * d, p = maisPerto(x, z, 3), y = altura(x, z); if (y < 5 || (p && p.d < 21) || ocupado(x, z, 12)) continue;
    if (Math.max(...[[6, 0], [-6, 0], [0, 6], [0, -6]].map(([a, b]) => Math.abs(altura(x + a, z + b) - y))) > 3.4) continue; // barranco não segura casa
    if (it.some((q) => Math.hypot(q[0] - x, q[1] - z) < 10.5)) continue; it.push([x, z]);
    const e = .85 + r() * .5; obras.push([x, z, 6.8 * e]); [A, B, C][i % 3].push({ m: mat(V(x, y - .4, z), Math.round(r() * 4) * 1.57 + r() * .3, V(e, e * (.9 + r() * .5), e)) });
  }
  [[A, 0xe8dcc6], [B, 0xe3b98a], [C, 0xf0ebe0]].forEach(([l, c]) => semeia(casa(c), pintado, l, { longe: 1300, lado: 260 }));
}

/* --- farol no promontório --- */
export const farol = new THREE.Group();
{
  let m = null; for (let s = 0; s < L * .3; s += 6) for (let l = 26; l < 80; l += 6) { const q = ponto(s, l), y = altura(q.x, q.z); if (y > 3.5 && (!m || l + y * 2 > m.v)) m = { v: l + y * 2, x: q.x, z: q.z, y }; }
  m ??= { x: 380, z: 240, y: 4 };
  const l = []; for (let i = 0; i < 6; i++) l.push([cil(2.6 - i * .22 - .22, 2.6 - i * .22, 3.6, 24, 0, 1.8 + i * 3.6, 0), i % 2 ? 0xb3261a : 0xf2ece0]);
  l.push([cil(2.1, 2.1, .3, 24, 0, 21.8, 0), 0x2b2b2e], [cil(.95, .95, 2, 16, 0, 23, 0), 0xfff0c8, 2.2], [new THREE.ConeGeometry(1.5, 1.5, 20).translate(0, 24.7, 0), 0xb3261a], [caixa(8, 4, 6, 5, 1.2, 1), 0xf2ece0], [caixa(8.6, .4, 6.6, 5, 3.4, 1), 0xa04a2c]);
  const t = new THREE.Mesh(junta(l), pintado); t.castShadow = true; farol.add(t);
  const g = new THREE.ConeGeometry(9, 150, 20, 1, true).translate(0, -75, 0).rotateX(-Math.PI / 2), mb = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
  mb.colorNode = vec4(vec3(1, .9, .68).mul(U.noite).mul(smoothstep(150, 0, abs(positionLocal.z)).pow(2)).mul(pow(abs(dot(normalView, positionViewDirection)), 2)).mul(.42), 1);
  const f = new THREE.Group(); for (const a of [0, Math.PI]) { const k = new THREE.Mesh(g, mb); k.rotation.y = a; f.add(k); } f.position.y = 23; farol.add(f); farol.userData.feixe = f;
  farol.position.set(m.x, m.y - .6, m.z); scene.add(farol);
}

/* --- outdoors, pórticos e placas de curva --- */
const fam = '"Barlow", "Arial Narrow", sans-serif', cssCor = (c) => '#' + c.toString(16).padStart(6, '0');
export function painel(w, h, desenha) { const c = document.createElement('canvas'); c.width = w; c.height = h; desenha(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
/* Um único atlas para todos os letreiros: [painel 768 x 288][logo 288 x 288] */
export const GARAGEM = { name: 'Garagem', desc: 'Troque de carro e de cor', color: 0x20242c };
export let mLetreiro = null; const AW = 2112, AH = 2016, LET = [...REPOS, GARAGEM];
export async function fazLetreiros() {
  const logos = await Promise.all(REPOS.map((r) => imagem(r.name, r.color)));
  const t = painel(AW, AH, (g) => LET.forEach((rp, i) => {
    const w = 768, h = 288; g.save(); g.translate((i % 2) * 1056, (i >> 1) * 288); g.fillStyle = cssCor(rp.color); g.fillRect(0, 0, 1056, h);
    if (logos[i]) g.drawImage(logos[i], w, 0, h, h); else { g.fillStyle = '#ffd166'; g.font = `italic 800 260px ${fam}`; g.fillText('G', w + 62, 236); }
    if (logos[i]) g.drawImage(logos[i], 0, 0, h, h);
    g.fillStyle = '#fff'; const x = logos[i] ? 268 : 40; let f = 128; do { g.font = `italic 800 ${f}px ${fam}`; f -= 3; } while (g.measureText(rp.name).width > w - x - 30);
    g.fillText(rp.name, x, 150); f = 50; do { g.font = `500 ${f}px ${fam}`; f -= 2; } while (g.measureText(rp.desc).width > w - x - 30); g.fillText(rp.desc, x + 2, 216); g.restore();
  }));
  mLetreiro = new THREE.MeshStandardNodeMaterial({ roughness: .55, side: THREE.DoubleSide }); const x = texture(t, uv()).rgb; mLetreiro.colorNode = vec4(x, 1); mLetreiro.emissiveNode = x.mul(U.noite.mul(.36).add(.22));
}
/* plano com o recorte certo do atlas; deitado = texto lido de baixo para cima */
export function letreiro(i, tipo, w, h, deitado = false) {
  const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv, x0 = (i % 2) * 1056 + (tipo === 'logo' ? 768 : 0), lw = tipo === 'logo' ? 288 : 768, y0 = (i >> 1) * 288;
  for (let k = 0; k < 4; k++) { let a = u.getX(k), b = u.getY(k); if (deitado) [a, b] = [b, 1 - a]; u.setXY(k, (x0 + 3 + a * (lw - 6)) / AW, 1 - (y0 + 3 + (1 - b) * 282) / AH); } return g;
}
export function cartazes() {
  const estr = [], o = {}, faces = [];
  REPOS.forEach((rp, i) => {
    const { s, l } = LUGARES[i]; ponto(s, l, o); const ry = Math.atan2(-o.tx, -o.tz) - Math.sign(l) * .32, b = mat(V(o.x, o.y, o.z), ry, 1);
    faces.push([letreiro(i, 'painel', 12, 4.5).translate(0, 5.3, 0).applyMatrix4(b), 0xffffff]);
    estr.push([caixa(12.4, 4.9, .3, 0, 5.3, -.2).applyMatrix4(b), 0x24262a]); for (const a of [-4, 4]) estr.push([caixa(.3, 9, .3, a, 0, -.45).applyMatrix4(b), 0x24262a]);
  });
  const fm = new THREE.Mesh(junta(faces), mLetreiro); scene.add(fm);
  // pórtico de largada de cada pista
  for (const pista of pistas) {
    pista.ponto(4, 0, o); const ry = Math.atan2(-o.tx, -o.tz), b = mat(V(o.x, o.y, o.z), ry, 1), w = pista === serra ? 8.8 : pista === costa ? 10.6 : 9.6;
    for (const a of [-w, w]) estr.push([caixa(.8, 9.4, .8, a, 4, 0).applyMatrix4(b), 0x24262a]); estr.push([caixa(w * 2 + .8, 2.7, .7, 0, 7.6, 0).applyMatrix4(b), 0x24262a]);
    const t = painel(1536, 180, (g, w, h) => { g.fillStyle = '#f3ede2'; g.fillRect(0, 0, w, h); g.fillStyle = '#d9230f'; for (let i = 0; i < 9; i++) { g.beginPath(); const x = 1072 + i * 54; g.moveTo(x + 45, 0); g.lineTo(x + 72, 0); g.lineTo(x + 27, h); g.lineTo(x, h); g.fill(); } g.font = `italic 800 163px ${fam}`; g.fillText('CIRCUITO ' + pista.nome.toUpperCase(), 45, 147); });
    const m = new THREE.MeshStandardNodeMaterial({ roughness: .6 }), x = texture(t, uv()).rgb; m.colorNode = vec4(x.mul(.72), 1); m.emissiveNode = x.mul(U.noite.mul(.42));
    for (const f of [0, Math.PI]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w * 2 + .4, 2.5), m); p.applyMatrix4(b); p.position.y += 7.6; p.rotateY(f); p.translateZ(.37); scene.add(p); }
  }
  const e = new THREE.Mesh(junta(estr), pintado); e.castShadow = true; scene.add(e);
  // placas de curva
  const tg = painel(128, 128, (g) => { g.fillStyle = '#f4c20d'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#141414'; for (const a of [8, 56]) { g.beginPath(); g.moveTo(a, 12); g.lineTo(a + 26, 12); g.lineTo(a + 62, 64); g.lineTo(a + 26, 116); g.lineTo(a, 116); g.lineTo(a + 36, 64); g.fill(); } });
  const mp = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: .5 }); const y = texture(tg, uv()).rgb; mp.colorNode = vec4(y, 1); mp.emissiveNode = y.mul(U.noite.mul(.8));
  const D = [], E = []; for (const pista of [costa, serra]) for (let s = 0; s < pista.L; s += 12) { const k = pista.curvatura(s); if (Math.abs(k) < .0085 || (pista === costa && naGaleria(s)) || abertura(pista, s, -Math.sign(k), 13)) continue; pista.ponto(s, -Math.sign(k) * 10.1 * pista.e, o); (k > 0 ? D : E).push({ m: mat(V(o.x, o.y + 1.75, o.z), Math.atan2(-o.tx, -o.tz) + Math.sign(k) * .5, V(k > 0 ? 1 : -1, 1, 1)) }); }
  const gp = new THREE.PlaneGeometry(1.15, 1.15); for (const l of [D, E]) if (l.length) semeia(gp, mp, l, { longe: 320, lado: 300, sombra: false });
}

/* --- arquibancada com torcida, na largada --- */
{
  const l = [], o = {}; ponto(38, -19.5, o); const b = mat(V(o.x, o.y, o.z), Math.atan2(o.rx, o.rz), 1);
  for (let i = 0; i < 6; i++) l.push([caixa(64, .9, 1.5, 0, .2 + i * .8, -i * 1.5).applyMatrix4(b), i % 2 ? 0xbdb4a4 : 0xa89f90]);
  l.push([caixa(66, .3, 11, 0, 10, -4.5).applyMatrix4(b), 0xf0e9dc]); for (let i = -4; i <= 4; i++) l.push([caixa(.35, 11, .35, i * 8, 4.5, -9.4).applyMatrix4(b), 0x33363b]);
  l.push([caixa(66, .9, .12, 0, 9.7, 1.05).applyMatrix4(b), 0xd9230f]);
  const m = new THREE.Mesh(junta(l), pintado); m.castShadow = m.receiveShadow = true; scene.add(m);
  for (let i = -3; i <= 3; i++) { const p = V(i * 10, 0, -4.5).applyMatrix4(b); obras.push([p.x, p.z, 7.5]); }
  const it = [], q = V(0, 0, 0), ry = Math.atan2(o.rx, o.rz); for (let i = 0; i < 6; i++) for (let k = 0; k < 92; k++) if (r() < (FRACO ? .35 : .84)) { q.set(-31.5 + k * .69 + r() * .2, .65 + i * .8, -i * 1.5).applyMatrix4(b); it.push({ x: q.x, y: q.y, z: q.z, ry }); }
  criaTorcida(it, r);
}

/* --- veleiros e balões --- */
export const vagantes = [];
{
  const casco = new THREE.SphereGeometry(1, 14, 8, 0, 6.283, Math.PI / 2, Math.PI / 2).scale(1.3, 1.1, 4.2);
  const vela = (a) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); g.setIndex([0, 1, 2, 2, 1, 0]); g.setAttribute('normal', new THREE.Float32BufferAttribute([1, 0, .2, 1, 0, .2, 1, 0, .2], 3)); return g; };
  const barco = junta([[casco, 0xf4efe6], [cil(.07, .09, 11, 6, 0, 5.5, .5), 0x6b4a35], [vela([0, 1.2, .3, 0, 10.6, .4, .5, 1.2, -3.8]), 0xfff6e6, .12], [vela([0, 1, .8, 0, 9.4, .6, .3, 1, 3.9]), 0xfff6e6, .12]]);
  for (const [x, z, e] of [[90, 520, 1.3], [260, 480, 1], [560, 300, 1.6], [620, 40, 1.2], [480, 430, 1.1], [540, -300, 1.4], [-640, -30, 1.2], [-20, 640, 1.7], [330, 620, 1.3]]) { const m = new THREE.Mesh(barco, pintado); m.position.set(x, .1, z); m.scale.setScalar(e); m.rotation.y = r() * 6; scene.add(m); vagantes.push({ m, t: 'barco', f: r() * 6 }); }
  const cores = [[0xd9230f, 0xf6e7c8], [0x0d5c75, 0xf2a007], [0xf2a007, 0xf6e7c8]];
  for (const [i, [x, y, z]] of [[120, 175, 230], [330, 215, 60], [-120, 205, 90], [420, 150, 420], [60, 160, -120]].entries()) {
    const c = cores[i % 3], l = []; for (let k = 0; k < 12; k++) { const g = new THREE.SphereGeometry(8, 4, 16, k * Math.PI / 6, Math.PI / 6, 0, 2.5); const p = g.attributes.position; for (let j = 0; j < p.count; j++) { const yy = p.getY(j); if (yy < 0) p.setY(j, yy * 1.45); } g.computeVertexNormals(); l.push([g, c[k % 2], .28]); }
    l.push([caixa(1.8, 1.4, 1.8, 0, -13, 0), 0x7a5230]); const m = new THREE.Mesh(junta(l), pintado); m.position.set(x, y, z); scene.add(m); vagantes.push({ m, t: 'balao', f: r() * 6, y });
  }
}
export function animaCenario(t) {
  for (const v of vagantes) { if (v.t === 'balao') { v.m.position.y = v.y + Math.sin(t * .2 + v.f) * 4; v.m.rotation.y = t * .03; } else { v.m.rotation.z = Math.sin(t * .8 + v.f) * .06; v.m.position.y = .1 + Math.sin(t * .6 + v.f) * .15; } }
  farol.userData.feixe.rotation.y = t * .55;
}
{ const p = farol.position; obras.push([p.x, p.z, 9]); for (const f of plantio) f(); }
