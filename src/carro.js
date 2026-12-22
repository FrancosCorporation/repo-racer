/* Carro esportivo original, esculpido por perfis. A lataria é uma superfície
   paramétrica P(u, z): u vai do eixo do teto (0) à soleira (1). Faróis, frisos
   e tomadas de ar são recortes dessa mesma superfície, deslocados para fora. */
import * as THREE from 'three/webgpu';
import { vec3, vec4, float, uniform, mix, normalWorld, positionWorld, cameraPosition, normalize, dot, pow, max, uv, smoothstep, length, color, attribute, step } from 'three/tsl';
import { U } from './luz.js';

/* interpolação suave por tabela */
function tab(t) {
  const n = t.length;
  return (z) => {
    if (z <= t[0][0]) return t[0][1]; if (z >= t[n - 1][0]) return t[n - 1][1];
    let i = 0; while (z > t[i + 1][0]) i++;
    const h = t[i + 1][0] - t[i][0], x = (z - t[i][0]) / h;
    const inc = (j) => j <= 0 || j >= n - 1 ? (t[Math.min(n - 1, j + 1)][1] - t[Math.max(0, j - 1)][1]) / (t[Math.min(n - 1, j + 1)][0] - t[Math.max(0, j - 1)][0]) : (t[j + 1][1] - t[j - 1][1]) / (t[j + 1][0] - t[j - 1][0]);
    const m0 = inc(i) * h, m1 = inc(i + 1) * h, x2 = x * x, x3 = x2 * x;
    return (2 * x3 - 3 * x2 + 1) * t[i][1] + (x3 - 2 * x2 + x) * m0 + (3 * x2 - 2 * x3) * t[i + 1][1] + (x3 - x2) * m1;
  };
}
export const RODA = { zf: 1.36, zt: -1.32, r: .355, x: .83, arco: .435 };
const Z0 = -2.24, Z1 = 2.26;
const larg = tab([[-2.24, .80], [-2.05, .90], [-1.32, .985], [-.5, .915], [.4, .905], [1.34, .965], [1.85, .90], [2.12, .76], [2.26, .56]]);
const deck = tab([[-2.24, .90], [-2.0, .955], [-1.3, .95], [-.6, .90], [.7, .86], [1.3, .775], [1.85, .665], [2.14, .575], [2.26, .50]]);
const ombro = tab([[-2.24, .84], [-1.9, .90], [-1.32, .925], [-.45, .79], [.5, .765], [1.34, .815], [1.85, .665], [2.14, .55], [2.26, .47]]);
const base = tab([[-2.24, .40], [-2.0, .30], [-1.6, .19], [1.7, .17], [2.1, .19], [2.26, .25]]);

function secao(z) {
  const w = larg(z), d = deck(z), o = ombro(z), b = base(z);
  const p = [[0, d], [.34 * w, d - .004], [.62 * w, d * .6 + o * .4 - .012], [.80 * w, o - .004], [.90 * w, o + .004], [.965 * w, o - .045], [w, o - .13], [.985 * w, (o + b) * .5], [.955 * w, b + .12], [.955 * w, b + .03], [.90 * w, b]];
  for (const zr of [RODA.zf, RODA.zt]) {
    const dz = Math.abs(z - zr);
    if (dz < RODA.arco) {
      const a = RODA.r + Math.sqrt(RODA.arco ** 2 - dz ** 2);
      for (let i = 5; i < p.length; i++) if (p[i][1] < a) { p[i][1] = a - (i - 5) * .0008; p[i][0] = Math.max(p[i][0], w * .972); }
    }
  }
  return p;
}
export function P(u, z, fora = 0) {
  const p = secao(z), n = p.length - 1, f = Math.min(n - 1e-6, Math.max(0, u * n)), i = Math.floor(f), t = f - i;
  const g = (j) => p[Math.max(0, Math.min(n, j))];
  // Catmull-Rom amortecido para não ondular nas quinas
  const c = (k) => { const a = g(i - 1)[k], b = g(i)[k], d = g(i + 1)[k], e = g(i + 2)[k], T = .32; const m0 = (d - a) * T, m1 = (e - b) * T, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * b + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * d + (t3 - t2) * m1; };
  const r = [Math.max(0, c(0)), c(1), z];
  if (fora) {
    const e = .012, a = P(Math.min(1, u + e), z), b = P(Math.max(0, u - e), z), q = P(u, z + .02), s = P(u, z - .02);
    const v1 = [a[0] - b[0], a[1] - b[1], 0], v2 = [q[0] - s[0], q[1] - s[1], .04];
    const nx = v1[1] * v2[2] - v1[2] * v2[1], ny = v1[2] * v2[0] - v1[0] * v2[2], nz = v1[0] * v2[1] - v1[1] * v2[0], m = -Math.hypot(nx, ny, nz) || 1;
    r[0] += nx / m * fora; r[1] += ny / m * fora; r[2] += nz / m * fora;
  }
  return r;
}
/* retalho da superfície; espelha para os dois lados */
function retalho(u0, u1, z0, z1, fora, nu = 8, nz = 16, us = null) {
  const pos = [], ix = [];
  for (const lado of [1, -1]) {
    const k = pos.length / 3;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nu; i++) {
      const u = us ? us[i] : u0 + (u1 - u0) * i / nu;
      const q = P(u, z0 + (z1 - z0) * j / nz, fora); pos.push(q[0] * lado, q[1], q[2]);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nu; i++) {
      const a = k + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      lado > 0 ? ix.push(a, c, b, b, c, d) : ix.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals();
  return g;
}
/* solda as normais do eixo central */
function solda(g) {
  const p = g.attributes.position, n = g.attributes.normal, m = new Map();
  for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join(); const e = m.get(k) ?? m.set(k, [0, 0, 0, []]).get(k); e[0] += n.getX(i); e[1] += n.getY(i); e[2] += n.getZ(i); e[3].push(i); }
  for (const [x, y, z, l] of m.values()) { const d = Math.hypot(x, y, z) || 1; for (const i of l) n.setXYZ(i, x / d, y / d, z / d); }
  return g;
}
/* cabine: vidro e teto */
const cabTopo = tab([[-1.62, .925], [-1.15, 1.085], [-.6, 1.205], [-.15, 1.225], [.2, 1.165], [.62, .985], [.98, .835]]);
const cabLarg = tab([[-1.62, .50], [-1.0, .67], [-.3, .735], [.4, .74], [.98, .66]]);
function PC(u, z, fora = 0) {
  const h = cabTopo(z), w = cabLarg(z), b = Math.min(h, P(.36, z)[1] - .03), alt = h - b;
  const a = u * Math.PI / 2, x = Math.pow(Math.sin(a), .72) * w * (1 - .27 * Math.min(1, alt / .34) * Math.pow(Math.cos(a), .55) * (u > .35 ? 1 : u / .35));
  return [x + fora * Math.sin(a), b + alt * Math.pow(Math.cos(a), .52) + fora * Math.cos(a), z];
}
function retalhoCab(u0, u1, z0, z1, fora, nu = 12, nz = 26) {
  const pos = [], ix = [];
  for (const lado of [1, -1]) {
    const k = pos.length / 3;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nu; i++) { const q = PC(u0 + (u1 - u0) * i / nu, z0 + (z1 - z0) * j / nz, fora); pos.push(q[0] * lado, q[1], q[2]); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nu; i++) { const a = k + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; lado > 0 ? ix.push(a, c, b, b, c, d) : ix.push(a, b, c, b, d, c); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals();
  return solda(g);
}
function junta(gs) {
  const pos = [], nor = [], ix = [];
  for (let g of gs) {
    const k = pos.length / 3; if (!g.index) { const n = g.attributes.position.count; g.setIndex([...Array(n).keys()]); }
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); for (const i of g.index.array) ix.push(i + k);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(ix); return g;
}
const cx = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
const par = (f) => [f(1), f(-1)];
function tampa(z, s) { // fecha frente e traseira
  const p = [], ix = [], n = 40;
  for (const lado of [1, -1]) for (let i = 0; i <= n; i++) { const q = P(i / n, z); p.push([q[0] * lado, q[1]]); }
  const pos = [0, (deck(z) + base(z)) / 2, z + s * .02]; for (const [x, y] of p) pos.push(x, y, z);
  for (let i = 1; i <= n; i++) { s > 0 ? ix.push(0, i + 1, i) : ix.push(0, i, i + 1); const j = i + n + 1; s > 0 ? ix.push(0, j, j + 1) : ix.push(0, j + 1, j); }
  s > 0 ? ix.push(0, n + 1 + n + 1, n + 1) : ix.push(0, n + 1, n + 1 + n + 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}

/* geometrias compartilhadas por todos os carros */
const G = {};
{
  // mais amostras nas quinas da lataria
  const us = []; for (let i = 0; i <= 44; i++) us.push(i / 44);
  G.lata = junta([solda(retalho(0, 1, Z0, Z1, 0, 44, 150, us)), tampa(Z0, -1), tampa(Z1, 1),
    solda(retalhoCab(0, .56, -1.0, .16, .007)),
    ...par((l) => new THREE.SphereGeometry(.095, 16, 12).scale(1.05, .62, .8).translate(l * .985, .93, .52))]);
  G.vidro = retalhoCab(0, 1, -1.62, .98, 0, 22, 60);
  const aro = (z) => par((l) => new THREE.CylinderGeometry(RODA.arco - .005, RODA.arco - .005, .34, 28, 1, true, 0, Math.PI).rotateX(-Math.PI / 2).rotateY(Math.PI / 2).translate(l * .78, RODA.r, z));
  G.preto = junta([
    cx(1.62, .30, 1.72, 0, .33, .02), cx(1.2, .3, .9, 0, .45, 1.4), cx(1.2, .36, .9, 0, .47, -1.35),
    ...par((l) => new THREE.CylinderGeometry(.43, .43, .06, 28).rotateZ(Math.PI / 2).translate(l * .60, RODA.r + .02, RODA.zf)),
    ...par((l) => new THREE.CylinderGeometry(.43, .43, .06, 28).rotateZ(Math.PI / 2).translate(l * .60, RODA.r + .02, RODA.zt)),
    // difusor, lábio dianteiro, saias
    cx(1.5, .16, .5, 0, .27, -2.03, .25), ...[-.45, -.15, .15, .45].map((x) => cx(.025, .17, .42, x, .24, -2.14)),
    cx(1.62, .028, .34, 0, .155, 2.06), cx(1.1, .03, .2, 0, .165, 2.26), ...par((l) => cx(.10, .05, 1.75, l * .90, .175, .02)),
    // boca do para-choque
    retalho(.70, .93, 2.0, 2.245, .006, 6, 10),
    cx(.92, .13, .03, 0, .33, 2.275), cx(1.50, .24, .02, 0, .70, -2.252), cx(1.2, .09, .03, 0, .50, -2.262),
    // entradas laterais e linhas das portas
    retalho(.585, .74, -.86, -.60, .006, 6, 8), retalho(.50, .82, .60, .612, .003, 12, 1), retalho(.50, .82, -.54, -.528, .003, 12, 1), retalho(.822, .828, -.54, .61, .003, 1, 12),
    // capô
    retalho(.10, .17, 1.02, 1.42, .004, 3, 8),
    ...par((l) => cx(.02, .06, .03, l * .90, .89, .52)),
    // aerofólio
    cx(1.62, .022, .27, 0, 1.115, -2.10, -.12), ...par((l) => cx(.02, .13, .30, l * .81, 1.09, -2.10)), ...par((l) => cx(.022, .19, .13, l * .45, 1.02, -2.05, .3))
  ]);
  G.farol = retalho(.42, .505, 1.70, 2.07, .010, 5, 12);
  G.drl = retalho(.515, .53, 1.62, 2.13, .012, 2, 14);
  G.lanterna = junta([cx(1.44, .018, .02, 0, .775, -2.264), ...par((l) => cx(.30, .018, .02, l * .57, .725, -2.264)), ...par((l) => cx(.30, .018, .02, l * .57, .675, -2.264)), ...par((l) => cx(.018, .118, .02, l * .72, .725, -2.264))]);
  G.cromo = junta(par((l) => new THREE.CylinderGeometry(.055, .055, .14, 18, 1, true).rotateX(Math.PI / 2).translate(l * .34, .40, -2.27)));
  // roda
  const pneu = new THREE.LatheGeometry([[.235, -.125], [.31, -.13], [.342, -.115], [.355, -.085], [.355, .085], [.342, .115], [.31, .13], [.235, .125]].map(([r, y]) => new THREE.Vector2(r, y)), 40).rotateZ(Math.PI / 2);
  const calota = new THREE.LatheGeometry([[.252, -.12], [.246, .10], [.236, .118], [.226, .10], [.222, -.08]].map(([r, y]) => new THREE.Vector2(r, y)), 40).rotateZ(-Math.PI / 2);
  const raios = [];
  for (let i = 0; i < 5; i++) for (const d of [-.13, .13]) raios.push(cx(.026, .19, .030, 0, .135, 0, 0, 0, .10).translate(.085, 0, 0).rotateX(i * Math.PI * .4 + d));
  raios.push(new THREE.CylinderGeometry(.045, .055, .05, 20).rotateZ(Math.PI / 2).translate(.09, 0, 0));
  G.pneu = pneu; G.aro = junta([calota, ...raios]);
  G.disco = new THREE.CylinderGeometry(.17, .17, .025, 28).rotateZ(Math.PI / 2);
  G.pinca = cx(.06, .16, .09, .01, .05, .145);
}

/* Tudo que não é pintura vira uma malha só: cor, aspereza, metal e luz vão nos
   vértices. Um carro custa poucos desenhos em vez de vinte e tantos. */
const SUP = { // [cor, aspereza, metal, tipo de luz]
  vidro: [0x1a1f27, .05, .45, 0], preto: [0x0b0c0e, .55, .2, 0], pneu: [0x101012, .92, 0, 0], aro: [0x8d9299, .26, 1, 0], disco: [0x55585c, .4, 1, 0], cromo: [0xc8ccd2, .18, 1, 0], farol: [0x1a1d22, .08, .6, 1], drl: [0xffffff, .3, 0, 2]
};
function pecas(nomes) {
  const g = junta(nomes.map((n) => G[n])), sup = [], cor = [], c = new THREE.Color();
  for (const n of nomes) { const [h, as, me, lu] = SUP[n]; c.set(h); for (let i = G[n].attributes.position.count; i--;) { sup.push(as, me, lu); cor.push(c.r, c.g, c.b); } }
  g.setAttribute('sup', new THREE.Float32BufferAttribute(sup, 3)); g.setAttribute('cor', new THREE.Float32BufferAttribute(cor, 3)); return g;
}
const mPecas = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, envMapIntensity: 1.35 });
{
  const s = attribute('sup', 'vec3'), c = attribute('cor', 'vec3'); mPecas.colorNode = vec4(c, 1); mPecas.roughnessNode = s.x; mPecas.metalnessNode = s.y;
  mPecas.emissiveNode = vec3(1, .95, .86).mul(step(.5, s.z).mul(U.noite.mul(4).add(.35)).add(step(1.5, s.z).mul(2)));
}
G.lata = junta([G.lata, ...[[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([x, f]) => { const p = G.pinca.clone(); if (x < 0) p.rotateY(Math.PI); return p.translate(x * RODA.x, RODA.r, f > 0 ? RODA.zf : RODA.zt); })]);
G.detalhes = pecas(['vidro', 'preto', 'farol', 'drl', 'cromo']); G.roda = pecas(['pneu', 'aro', 'disco']);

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

export function criaCarro(corHex, eu = false) {
  const g = new THREE.Group(), corpo = new THREE.Group(); g.add(corpo);
  const tinta = new THREE.MeshPhysicalMaterial({ color: corHex, metalness: .35, roughness: .34, clearcoat: 1, clearcoatRoughness: .035, envMapIntensity: 1.25, side: THREE.DoubleSide });
  const freio = uniform(0), mLan = new THREE.MeshStandardNodeMaterial({ color: 0x3a0206, roughness: .3 });
  mLan.emissiveNode = vec3(1, .035, .02).mul(freio.mul(7).add(U.noite.mul(2)).add(1.1));
  const add = (geo, mat, s = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = s; m.receiveShadow = s; corpo.add(m); return m; };
  add(G.lata, tinta); add(G.detalhes, mPecas); add(G.lanterna, mLan, false);
  const rodas = [];
  for (const [x, z] of [[RODA.x, RODA.zf], [-RODA.x, RODA.zf], [RODA.x, RODA.zt], [-RODA.x, RODA.zt]]) {
    const pivo = new THREE.Group(), gira = new THREE.Group(); pivo.position.set(x, RODA.r, z); if (x < 0) pivo.rotation.y = Math.PI;
    const p = new THREE.Mesh(G.roda, mPecas); p.castShadow = true; gira.add(p); pivo.add(gira); g.add(pivo);
    rodas.push({ pivo, gira, lado: Math.sign(x), frente: z > 0 });
  }
  const sombra = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: texSombra, transparent: true, depthWrite: false, opacity: .8, fog: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  sombra.position.y = .035; sombra.renderOrder = 1; g.add(sombra);
  const mf = new THREE.MeshBasicMaterial({ map: texFeixe, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffe2b0, fog: false, polygonOffset: true, polygonOffsetFactor: -3 });
  const feixe = new THREE.Mesh(new THREE.PlaneGeometry(13, 34).rotateX(-Math.PI / 2).rotateY(Math.PI), mf); feixe.position.set(0, .09, 19); feixe.renderOrder = 2; g.add(feixe);
  g.rotation.order = 'YXZ';
  return {
    g, corpo, tinta, freio,
    anima(v, dt, volante, noite) {
      for (const r of rodas) { r.gira.rotation.x += v / RODA.r * dt * r.lado; if (r.frente) r.pivo.rotation.y = (r.lado < 0 ? Math.PI : 0) - volante * .42; }
      mf.opacity = noite * .2; feixe.visible = !eu && noite > .03;
    }
  };
}
