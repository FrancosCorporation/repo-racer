/* A cidade: quarteirões, prédios, estabelecimentos dos repositórios e eventos.
   Prédios de um quarteirão viram uma malha só; janelas saem do material. */
import * as THREE from 'three/webgpu';
import { attribute, vec2, vec3, vec4, float, mix, smoothstep, abs, fract, floor, step, positionWorld, normalWorldGeometry, texture, uniform, sin, time, length, exp, max, min, dot, hash, positionLocal } from 'three/tsl';
import { scene, U } from './luz.js';
import { CIDADE, REPOS, PISTAS, FRACO } from './config.js';
import { RET, pistas, acessos, noAcesso, PRAIA } from './pista.js';
import { farolNoChao, texAsfalto } from './terreno.js';
import { ruido } from './ruido.js';
import { junta, pintado, caixa, cil, mat, semeia, letreiro, mLetreiro, painel, GARAGEM } from './cenario.js';

let sd = 90210; const r = () => (sd = sd * 16807 % 2147483647) / 2147483647, V = (x, y, z) => new THREE.Vector3(x, y, z);
const { X, Z, h: H, rua } = CIDADE, PASSO_X = X[1] - X[0], PASSO_Z = Z[1] - Z[0];
const REC = 4.2; // largura da calçada, nos quatro lados do quarteirão
export const paredes = []; // [x0, z0, x1, z1] para colisão
export const troncos = []; // palmeiras e postes: finos, só o carro bate neles
export const arvores = [], palmeira = {}; /* vagas: onde se estaciona. tipo repo | evento | garagem; ang = frente do carro */
export const vagas = [];

/* --- chão: um plano só; ruas, faixas e luz saem da posição --- */
{
  const m = new THREE.MeshStandardNodeMaterial(), w = positionWorld;
  const eixo = (p, o, passo) => fract(p.sub(o).div(passo).add(.5)).sub(.5).mul(passo); // distância com sinal ao eixo da rua mais próxima
  const dx = eixo(w.x, X[0], PASSO_X), dz = eixo(w.z, Z[0], PASSO_Z), ax = abs(dx), az = abs(dz);
  const as = mix(vec3(.115, .112, .112), texture(texAsfalto, w.xz.mul(.2)).rgb, .62).mul(mix(float(.6), float(.92), ruido(w.xz.mul(.02)).g));
  const naX = step(ax, rua), naZ = step(az, rua), cruz = naX.mul(naZ), gasto = ruido(w.xz.mul(.09)).b.mul(.5).add(.55), tinta = vec3(.78, .76, .7).mul(gasto);
  const faixa = (d, ao, outro) => smoothstep(.09, .06, abs(abs(d).sub(.16))).mul(step(rua + 5.4, outro)).add(smoothstep(.08, .05, abs(abs(d).sub(rua - .7))).mul(step(rua + 1, outro)));
  const pedestre = (d, outro) => step(rua + 1.2, outro).mul(step(outro, rua + 4.4)).mul(step(.5, fract(d.div(1.3)))).mul(step(abs(d), rua - .9));
  let c = mix(as, tinta, max(max(faixa(dx, w.z, az).mul(naX), faixa(dz, w.x, ax).mul(naZ)), max(pedestre(dx, az).mul(naX), pedestre(dz, ax).mul(naZ))).mul(float(1).sub(cruz)));
  m.colorNode = vec4(c, 1); m.roughnessNode = mix(float(.62), float(.86), ruido(w.xz.mul(.013)).g);
  // postes a cada 27 m nas duas direções
  const poca = (d, ao, passo) => { const q = fract(ao.div(passo)).sub(.5).mul(passo); return exp(q.mul(q).div(-70).sub(abs(d).sub(4.5).pow(2).div(34))); };
  const luz = max(poca(dx, w.z, 27).mul(naX), poca(dz, w.x, 27).mul(naZ));
  m.emissiveNode = c.mul(U.noite).mul(vec3(1, .66, .36).mul(luz).mul(3).add(vec3(1, .93, .78).mul(farolNoChao()).mul(1.9)));
  const g = new THREE.PlaneGeometry(RET.x1 - RET.x0, RET.z1 - RET.z0).rotateX(-Math.PI / 2).translate((RET.x0 + RET.x1) / 2, H, (RET.z0 + RET.z1) / 2), k = new THREE.Mesh(g, m); k.receiveShadow = true; scene.add(k);
}

/* --- fachadas --- */
const fachada = new THREE.MeshStandardNodeMaterial();
{
  // fac = [metros na parede, altura, semente, tipo]; tipo 0 liso, 1 janelas, 2 vitrine no térreo
  const f = attribute('fac', 'vec4'), t = attribute('tom', 'vec4'), pe = float(3.3), lar = mix(float(2.5), float(3.7), fract(f.z.mul(7.3)));
  const cu = f.x.div(lar), cv = f.y.sub(4.6).div(pe), iu = floor(cu), iv = floor(cv), u = fract(cu).sub(.5), v = fract(cv).sub(.5), alto = step(4.6, f.y), jan = step(.5, f.w).mul(alto);
  const mw = mix(float(.26), float(.42), fract(f.z.mul(3.1))), caixilho = smoothstep(.03, .0, abs(u).sub(mw)).mul(smoothstep(.03, .0, abs(v.add(.03)).sub(.34))), vidro = smoothstep(.02, .0, abs(u).sub(mw.sub(.035))).mul(smoothstep(.02, .0, abs(v.add(.03)).sub(.305))).mul(jan);
  const montante = step(abs(u), .018);
  const term = step(1.5, f.w).mul(float(1).sub(alto)), uv2 = fract(f.x.div(4.2)).sub(.5), vit = term.mul(step(abs(uv2), .44)).mul(step(.5, f.y)).mul(step(f.y, 3.5));
  const sorte = hash(iu.add(iv.mul(37)).add(f.z.mul(911)).add(4000)), acesa = step(.56, sorte).mul(fract(sorte.mul(29)).mul(.75).add(.25)).mul(smoothstep(-.5, .35, v).mul(.6).add(.4)), ceu = U.horizonte.mul(.32).add(U.zenite.mul(.2));
  const pedra = t.rgb.mul(mix(float(.86), float(1.06), ruido(vec2(f.x, f.y).mul(.03)).g)).mul(mix(float(.72), float(1), smoothstep(0, 5, f.y)));
  const sombraJ = smoothstep(.30, .2, v).mul(.6).add(.4); // o vão escurece junto à verga
  const cv1 = vec3(.03, .045, .06).add(ceu.mul(.55)).mul(sombraJ);
  let c = mix(pedra, pedra.mul(1.28), caixilho.mul(jan)); c = mix(c, cv1, vidro.mul(float(1).sub(montante))); const vao = hash(floor(f.x.div(4.2)).add(f.z.mul(517)).add(2000)), cx = f.x.div(.55), cy = f.y.sub(.6).div(.62), prod = step(.4, hash(floor(cx).add(floor(cy).mul(91)).add(f.z.mul(303)).add(6000))).mul(step(abs(fract(cx).sub(.5)), .36)).mul(step(.16, fract(cy))).mul(step(f.y, 2.5)), prat = float(1).sub(prod.mul(.3)).mul(smoothstep(-1, 3.4, f.y)); c = mix(c, vec3(.04, .05, .06).add(ceu.mul(smoothstep(0, 3.6, f.y).mul(.5).add(.12))), vit);
  m0(fachada, c, vidro, vit);
  function m0(m, c, vd, vi) {
    m.colorNode = vec4(c, 1); m.roughnessNode = mix(float(.88), float(.14), max(vd, vi));
    const quente = mix(mix(vec3(1, .55, .22), vec3(1, .82, .52), fract(sorte.mul(13))), vec3(.55, .75, 1), step(.93, fract(sorte.mul(57))));
    m.emissiveNode = quente.mul(vd).mul(acesa).mul(sombraJ).mul(U.noite.mul(1.15)).add(mix(vec3(1, .70, .36), vec3(.8, .9, 1), step(.7, vao)).mul(vi).mul(U.noite.mul(1.0).add(.12)).mul(vao.mul(.7).add(.3)).mul(prat)).add(t.rgb.mul(t.a).mul(U.noite.mul(3).add(.06)));
  }
}
/* caixa com medida de fachada nas quatro paredes */
function bloco(l, w, h, d, x, y, z, cor, tipo, sem) {
  const g = new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), n = g.attributes.normal, p = g.attributes.position, fac = [];
  for (let i = 0; i < p.count; i++) { const lado = Math.abs(n.getY(i)) > .5; fac.push(Math.abs(n.getX(i)) > .5 ? p.getZ(i) - z + d / 2 : p.getX(i) - x + w / 2, p.getY(i), sem, lado ? 0 : tipo); }
  l.push({ g, cor, fac });
}
const liso = (l, g, cor, em = 0) => l.push({ g, cor, em, fac: null });
function malha(l, m4s) { // junta com o atributo fac
  const j = junta(l.map((e) => [e.g, e.cor, e.em ?? 0])), f = []; for (const e of l) if (e.fac) for (const v of e.fac) f.push(v); else for (let i = e.g.attributes.position.count; i--;) f.push(0, 9, 0, 0);
  j.setAttribute('fac', new THREE.Float32BufferAttribute(f, 4)); return j;
}
const CASAS = [0xe9dcc3, 0xe2c4a0, 0xd9ab8c, 0xf0e8d8, 0xc6d0c9, 0xe3d2aa, 0xb7c5cc, 0xead0bd, 0xd6ccbf];

/* um prédio comum, de frente para +z local, com origem no meio da fachada */
function predio(w, d, h) {
  const l = [], c = CASAS[r() * CASAS.length | 0], s = r(), esc = new THREE.Color(c).multiplyScalar(.7).getHex(), recuo = h > 20 && r() < .6;
  if (recuo) { bloco(l, w, h * .55, d, 0, 0, -d / 2, c, 2, s); bloco(l, w * .74, h * .45, d * .74, 0, h * .55, -d / 2, c, 1, s); liso(l, caixa(w + .5, .5, d + .5, 0, h * .55, -d / 2), esc); } else bloco(l, w, h, d, 0, 0, -d / 2, c, 2, s);
  const tw = recuo ? w * .74 : w, td = recuo ? d * .74 : d; liso(l, caixa(tw + .7, .55, td + .7, 0, h + .1, -d / 2), esc); liso(l, caixa(w + .3, .35, d + .3, 0, 4.4, -d / 2), esc);
  // toldos, sacadas, caixa-d'água e máquinas no telhado
  const tol = [0xb3372a, 0x2f6b5c, 0xe0a02c, 0x2c4a6b][r() * 4 | 0]; for (let x = -w / 2 + 2.6; x < w / 2 - 1.5; x += 4.2) if (r() < .7) liso(l, new THREE.BoxGeometry(3.6, .08, 1.5).rotateX(.35).translate(x, 3.75, .7), tol);
  if (r() < .55) { const n = Math.floor(((recuo ? h * .55 : h) - 5) / 3.3); for (let i = 0; i < n; i++) for (const x of [-w * .25, w * .25]) { liso(l, caixa(w * .26, .14, 1.3, x, 4.75 + i * 3.3, .6), esc); liso(l, caixa(w * .26, .06, .06, x, 5.75 + i * 3.3, 1.2), 0x3a3d42); liso(l, caixa(w * .26, .5, .04, x, 5.2 + i * 3.3, 1.2), 0x5a5e63); } }
  for (let i = 0; i < 3; i++) liso(l, caixa(1.4 + r() * 2, 1 + r() * 1.4, 1.4 + r() * 1.6, (r() - .5) * tw * .7, h + .8, -d / 2 + (r() - .5) * td * .6), [0x8c8f92, 0xa79f92, 0x6d7276][i]);
  if (h > 18) { liso(l, cil(1.3, 1.3, 2.4, 14, tw * .25, h + 3, -d / 2), 0x7a5a42); liso(l, cil(.05, .05, 7, 5, -tw * .3, h + 3.6, -d / 2), 0x33363b); liso(l, new THREE.SphereGeometry(.16, 8, 6).translate(-tw * .3, h + 7.2, -d / 2), 0xff2a1a, 3); }
  return l;
}
/* estabelecimento: recuado, com pátio para estacionar, letreiro, banner e logo no topo */
function loja(i, w, cor, faces) {
  const l = [], h = 9.2 + (i % 3) * 1.1, d = 15, z = -14.5, s = r(), clara = [0xefe9dc, 0xe2e4e4, 0xf0e2cf][i % 3], c = new THREE.Color(cor), esc = c.clone().multiplyScalar(.55).getHex();
  bloco(l, w, h, d, 0, 0, z - d / 2, clara, 2, s); bloco(l, 5.2, h + 3.4, 1.2, -w / 2 + 3, 0, z + .3, cor, 0, s); // torre na cor da marca
  liso(l, caixa(w + .6, .7, d + .6, 0, h + .2, z - d / 2), esc); liso(l, caixa(w - 6.4, .3, 3.4, 2.9, 3.5, z + 1.7), cor); liso(l, caixa(w - 6.6, .08, .1, 2.9, 3.32, z + 3.38), 0xfff0d0, 2.4);
  for (const x of [-w / 2 + 6.4, w / 2 - .6]) liso(l, cil(.09, .09, 3.4, 8, x, 1.7, z + 3.1), 0x33363b);
  liso(l, caixa(12.4, 4.7, .35, 2.6, 6.05, z + 3.2), 0x1c1e22); faces.push([letreiro(i, 'painel', 12, 4.5).translate(2.6, 6.05, z + 3.4), 0xffffff]); // letreiro da fachada
  faces.push([letreiro(i, 'logo', 4.6, 4.6).translate(-w / 2 + 3, 5.4, z + .95), 0xffffff]); // logo na torre
  // banner transpassado: sai da parede e se lê da rua, pelos dois lados
  const bx = w / 2 - .4; liso(l, caixa(.1, .1, 3.3, bx, h - .1, z + 1.6), 0x24262a); liso(l, caixa(.1, .1, 3.3, bx, h - 7.0, z + 1.6), 0x24262a);
  for (const f of [-1, 1]) { faces.push([letreiro(i, 'painel', 4.9 / 2.6, 4.9, true).rotateY(f * Math.PI / 2).translate(bx + f * .04, h - 5.1 + .55, z + 1.95), 0xffffff]); faces.push([letreiro(i, 'logo', 1.88, 1.88).rotateY(f * Math.PI / 2).translate(bx + f * .04, h - 1.15, z + 1.95), 0xffffff]); }
  // totem na beira da calçada, na altura dos olhos e de frente para quem vem pela rua
  const tx = -w / 2 + 1.1; liso(l, caixa(.34, 5.2, 4.1, tx, 4.9, -2.7), 0x1c1e22); for (const q of [-.85, -4.55]) liso(l, caixa(.26, 2.4, .26, tx, 1.2, q), esc); liso(l, caixa(.4, .12, 4.16, tx, 7.5, -2.7), cor, .8);
  for (const f of [-1, 1]) { faces.push([letreiro(i, 'logo', 3.5, 3.5).rotateY(f * Math.PI / 2).translate(tx + f * .19, 5.6, -2.7), 0xffffff]); faces.push([letreiro(i, 'painel', 3.9, 1.46).rotateY(f * Math.PI / 2).translate(tx + f * .19, 3.05, -2.7), 0xffffff]); }
  // logo girado no topo do prédio, para achar de longe
  liso(l, cil(.16, .2, 3.4, 8, 2.5, h + 1.8, z - 7), 0x33363b); liso(l, caixa(6.3, 6.3, .5, 2.5, h + 6.4, z - 7), 0x1c1e22); for (const f of [0, Math.PI]) faces.push([letreiro(i, 'logo', 5.9, 5.9).translate(0, 0, .28).rotateY(f).translate(2.5, h + 6.4, z - 7), 0xffffff]);
  // jardineiras
  for (const x of [w / 2 - .9]) { liso(l, caixa(1, .7, 7, x, .35, -7.5), 0xa89f90); for (let k = 0; k < 4; k++) liso(l, new THREE.IcosahedronGeometry(.62, 1).translate(x, .95, -10 + k * 1.7), 0x47602c); }
  return l;
}

export function constroiCidade() {
  const faces = [], calc = [], arv = [], totens = [], post = [], povo = [];
  // lotes: três de frente para cada rua horizontal, em cada quarteirão
  const lotes = [], Q = [];
  for (let i = 0; i < X.length - 1; i++) for (let j = 0; j < Z.length - 1; j++) Q.push([i, j]);
  const praca = 4; // quarteirão central
  const especiais = [[0, 1, 1], [1, 0, 0], [2, 1, 2], [2, 0, 1], [3, 0, 1], [3, 1, 2], [5, 1, 0], [6, 1, 1], [7, 0, 2], [8, 1, 1], [9, 0, 1], [10, 1, 0], [11, 1, 1], [11, 0, 2]], ordem = [7, 2, 11, 0, 9, 4, 13, 1, 12, 5, 10, 3, 6, 8];
  const mapa = new Map(especiais.map((e, k) => [e.join(), ordem[k]]));
  Q.forEach(([i, j], q) => {
    const x0 = X[i] + rua, x1 = X[i + 1] - rua, z0 = Z[j] + rua, z1 = Z[j + 1] - rua, cxq = (x0 + x1) / 2, czq = (z0 + z1) / 2, l = [], poe = (lst, x, z, ry) => { const b = mat(V(x, H + .14, z), ry, 1); for (const e of lst) { e.g.applyMatrix4(b); l.push(e); } };
    calc.push([caixa(x1 - x0, .3, z1 - z0, cxq, H, czq), 0x9c948a], [caixa(x1 - x0 + .3, .24, z1 - z0 + .3, cxq, H, czq), 0xc9c2b6]);
    if (q === praca) { // praça com fonte, palmeiras e o painel dos eventos
      liso(l, caixa(x1 - x0 - 9, .06, z1 - z0 - 9, cxq, H + .17, czq), 0x5f7a3a); for (const [a, b] of [[x1 - x0 - 9, 6], [6, z1 - z0 - 9]]) liso(l, caixa(a, .08, b, cxq, H + .18, czq), 0xb8ab98);
      liso(l, cil(8, 8.3, .9, 40, cxq, H + .5, czq), 0xd8cdb8); liso(l, cil(7.4, 7.4, .1, 40, cxq, H + .93, czq), 0x3f8fa0, .25); liso(l, cil(.7, 1.1, 3.2, 16, cxq, H + 2, czq), 0xd8cdb8); liso(l, cil(2.6, .5, .6, 24, cxq, H + 3.6, czq), 0xd8cdb8); liso(l, cil(2.4, 2.4, .06, 24, cxq, H + 3.92, czq), 0x3f8fa0, .3);
      paredes.push([cxq - 7, czq - 7, cxq + 7, czq + 7]); for (let k = 0; k < 14; k++) { const a = k / 14 * 6.28; arv.push([cxq + Math.cos(a) * 27, czq + Math.sin(a) * 23]); } for (let k = 0; k < 24; k++) { const f = k % 4, raio = 10.5 + f * 2.4; povo.push({ cx: cxq, cz: czq, raio, per: raio * 2 * Math.PI, s: raio * (k / 24 + r() * .03) * 2 * Math.PI, vel: 1.05 + f * .12, dir: f % 2 ? 1 : -1 }); }
    } else for (const lado of [0, 1]) for (let k = 0; k < 3; k++) {
      const w = (x1 - x0 - 2 * REC) / 3, x = x0 + REC + w * (k + .5), z = lado ? z1 : z0, ry = lado ? 0 : Math.PI, id = mapa.get([q, lado, k].join()); if (id !== undefined) totens.push([x + (lado ? 1 : -1) * (1.1 - w / 2), z]);
      if (id !== undefined) {
        const cor = id < REPOS.length ? REPOS[id].color : GARAGEM.color, fl = []; poe(loja(id, w - 1.6, cor, fl), x, z, ry); const b = mat(V(x, H + .14, z), ry, 1); for (const f of fl) { f[0].applyMatrix4(b); faces.push(f); }
        const s = lado ? 1 : -1; paredes.push([x - w / 2 + .8, Math.min(z - s * 14.2, z - s * 30), x + w / 2 - .8, Math.max(z - s * 14.2, z - s * 30)]);
        vagas.push({ tipo: id < REPOS.length ? 'repo' : 'garagem', id, cor: id < REPOS.length ? cor : 0xffd166, x: x + s * 1.2, z: z - s * 7, ang: lado ? Math.PI : 0, w: 5.4, d: 8.4 });
      } else {
        const d = 24 + r() * 4, meio = 1 - Math.min(1, Math.hypot(x + 120, z - 150) / 230), h = Math.round((8 + r() * 9 + meio * (8 + r() * 24)) / 3.3) * 3.3 + 4.6, rec = REC, pw = w - (r() < .4 ? 3 : .4);
        poe(predio(pw, d, h), x, z + (lado ? -rec : rec), ry); const s = lado ? -1 : 1, za = z + s * rec, zb = za + s * d; paredes.push([x - pw / 2, Math.min(za, zb), x + pw / 2, Math.max(za, zb)]);
        if (r() < .5) { const a = r() * 6.28, px = x + (r() - .5) * w * .7, pz = z + s * (REC - .75), dx = .42; for (const f of [-1, 1]) povo.push({ x0: px + f * dx, z0: pz + Math.sin(a) * .1 * f, rumo: -f * Math.PI / 2, vel: 0 }); } // dois conversando junto à vitrine
      }
    }
    const k = new THREE.Mesh(malha(l), fachada); k.castShadow = k.receiveShadow = true; scene.add(k);
    // cada faixa da calçada anda num sentido e num passo só: ninguém atravessa ninguém
    if (q !== praca) for (const f of [0, 1, 2]) { const n = 3 + (r() * 2 | 0), hx = (x1 - x0) / 2 - 1.6 - f * .68, hz = (z1 - z0) / 2 - 1.6 - f * .68; for (let k = 0; k < n; k++) povo.push({ cx: cxq, cz: czq, hx, hz, s: (k + r() * .6) / n * 4 * (hx + hz - 2), vel: 1.1 + f * .14 + (q % 3) * .06, dir: f % 2 ? 1 : -1 }); }
    // árvores e postes na calçada
    for (const [z, s] of [[z0, 1], [z1, -1]]) for (const k of [1, 2]) arv.push([x0 + REC + (x1 - x0 - 2 * REC) * k / 3, z + s * .85]);
    for (const [x, s] of [[x0, 1], [x1, -1]]) for (const z of [czq - 16, czq + 16]) arv.push([x + s * .85, z]);
  });
  // nada na frente dos totens das lojas: quem vem pela rua precisa ler
  const livre = ([x, z]) => !totens.some(([a, b]) => Math.abs(x - a) < 15 && Math.abs(z - b) < 6) && !post.some(({ m }) => Math.hypot(m.elements[12] - x, m.elements[14] - z) < 3.4) && !ARCOS.some(([a, b, ry]) => Math.hypot(x - a, z - b) < 13 && Math.abs(ry ? x - a : z - b) < 4.5);
  // postes no compasso das poças de luz do chão
  for (const x of X) for (let z = Math.ceil(RET.z0 / 27) * 27 + 13.5; z < RET.z1; z += 27) if (Z.every((q) => Math.abs(q - z) > rua + 1.5)) for (const s of [-1, 1]) if (x + s * 9 > RET.x0 + 4 && x + s * 9 < RET.x1 - 4) post.push({ m: mat(V(x + s * (rua + .5), H + .1, z), s > 0 ? 0 : Math.PI, 1) });
  for (const z of Z) for (let x = Math.ceil(RET.x0 / 27) * 27 + 13.5; x < RET.x1; x += 27) if (X.every((q) => Math.abs(q - x) > rua + 1.5)) for (const s of [-1, 1]) if (z + s * 9 > RET.z0 + 4 && z + s * 9 < RET.z1 - 4) post.push({ m: mat(V(x, H + .1, z + s * (rua + .5)), s > 0 ? -Math.PI / 2 : Math.PI / 2, 1) });
  semeia(junta([[cil(.06, .1, 6.4, 8, 0, 3.2, 0), 0x2c3036], [caixa(2.4, .07, .09, -1.1, 6.35, 0), 0x2c3036], [caixa(.7, .06, .22, -2.1, 6.28, 0), 0xffc07a, 3.2]]), pintado, post, { longe: 420, lado: 160, sombra: false });
  for (const { m: { elements: e } } of post) troncos.push([e[12] - .1, e[14] - .1, e[12] + .1, e[14] + .1]);
  const cm = new THREE.Mesh(junta(calc), pintado); cm.receiveShadow = true; scene.add(cm);
  const fm = new THREE.Mesh(junta(faces), mLetreiro); fm.castShadow = false; scene.add(fm);
  // palmeiras
  {
    const l = [], tr = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0, 0), V(.15, 2.6, 0), V(.05, 5.2, .1), V(.3, 7.6, .1)]), 7, .16, 7); l.push([tr, 0x8a7358]);
    for (let i = 0; i < 15; i++) { const a = i / 15 * 6.28 + r() * .3, q = .35 + r() * .5, g = new THREE.PlaneGeometry(1.2, 3.4, 2, 5), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const t = (p.getY(k) + 1.7) / 3.4, u = p.getX(k) * (1 - t * .75) * Math.min(1, t * 6 + .3); p.setXYZ(k, u, 7.6 + Math.sin(t * 1.5) * q * 1.7 - t * t * 2.1 - Math.abs(u) * .45, t * 2.55); } g.computeVertexNormals(); g.rotateY(a).translate(.3, 0, .1); l.push([g, [0x4f6b2c, 0x5c7a30, 0x3f5a26][i % 3]]); }
    const mp = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: .8 }); mp.colorNode = vec4(attribute('tom', 'vec4').rgb, 1); palmeira.g = junta(l); palmeira.m = mp; semeia(palmeira.g, mp, arv.filter(livre).map(([x, z]) => { const e = .85 + r() * .25; arvores.push([x, z, 2.9 * e]); troncos.push([x - .2, z - .2, x + .2, z + .2]); return { m: mat(V(x, H + .1, z), r() * 6.28, V(e, e * (1 + r() * .2), e)) }; }), { longe: 420, lado: 130 });
  }
  // mureta em volta da cidade, aberta nos acessos
  {
    const l = [], seg = (x, z, ry) => { if (!acessos.some((a) => { const q = noAcesso(a, x, z); return Math.abs(q.t) < 3 && Math.abs(q.q) < 10; })) l.push([caixa(4.02, .9, .4, 0, .4, 0).applyMatrix4(mat(V(x, H, z), ry, 1)), 0xd9cfbd], [caixa(4.02, .12, .6, 0, .9, 0).applyMatrix4(mat(V(x, H, z), ry, 1)), 0xefe8da]); };
    for (let x = RET.x0 + 2; x < RET.x1; x += 4) for (const z of [RET.z0, RET.z1]) seg(x, z, 0); for (let z = RET.z0 + 2; z < RET.z1; z += 4) for (const x of [RET.x0, RET.x1]) seg(x, z, Math.PI / 2);
    const k = new THREE.Mesh(junta(l), pintado); k.receiveShadow = true; scene.add(k);
  }
  eventos(); marcas(); return povo;
}

/* --- eventos: pórtico com o nome da corrida --- */
const ARCOS = [[X[2] + 40, Z[3], Math.PI / 2, 0], [X[1] + 48, Z[1], Math.PI / 2, 1], [X[4], Z[1] + 40, 0, 2]];
function eventos() {
  const pos = ARCOS, l = [];
  const t = painel(1024, 576, (g, w) => PISTAS.forEach((p, i) => { const y = i * 192, c = ['#d9230f', '#5a35c8', '#1f7a4d'][i]; g.fillStyle = c; g.fillRect(0, y, w, 192); g.fillStyle = 'rgba(255,255,255,.16)'; for (let k = 0; k < 5; k++) { g.beginPath(); const x = 700 + k * 74; g.moveTo(x + 50, y); g.lineTo(x + 84, y); g.lineTo(x + 34, y + 192); g.lineTo(x, y + 192); g.fill(); } g.fillStyle = '#fff'; g.font = 'italic 800 150px "Barlow", sans-serif'; g.fillText(p.nome, 40, y + 146); g.font = 'italic 700 54px "Barlow", sans-serif'; g.fillText('CORRIDA', 740, y + 116); }));
  const m = new THREE.MeshStandardNodeMaterial({ roughness: .6 }), x = texture(t, attribute('uv', 'vec2')).rgb; m.colorNode = vec4(x, 1); m.emissiveNode = x.mul(U.noite.mul(.6).add(.06));
  for (const [x, z, ry, i] of pos) {
    const b = mat(V(x, H, z), ry, 1); for (const a of [-9, 9]) l.push([caixa(.5, 7.6, .5, a, 3.8, 0).applyMatrix4(b), 0x24262a]); l.push([caixa(18.5, 2.3, .5, 0, 7.2, 0).applyMatrix4(b), 0x24262a]);
    for (const f of [0, Math.PI]) { const g = new THREE.PlaneGeometry(11, 2.05), u = g.attributes.uv; for (let k = 0; k < 4; k++) u.setY(k, 1 - (i + 1 - u.getY(k)) / 3); const p = new THREE.Mesh(g.translate(0, 7.2, .28).rotateY(f).applyMatrix4(b), m); scene.add(p); }
    vagas.push({ tipo: 'evento', id: i, cor: [0xff4a2e, 0x8a63ff, 0x35c27d][i], x, z, ang: ry, w: 12, d: 10 });
  }
  const k = new THREE.Mesh(junta(l), pintado); k.castShadow = true; scene.add(k);
}
/* --- marcas no chão das vagas e fachos nos eventos --- */
function marcas() {
  const pos = [], uvs = [], cor = [], med = [], ix = [], c = new THREE.Color();
  for (const v of vagas) { const k = pos.length / 3, s = Math.sin(v.ang), q = Math.cos(v.ang); c.set(v.cor); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const lx = a * v.w / 2, lz = b * v.d / 2; pos.push(v.x + lx * q + lz * s, H + (v.tipo === 'evento' ? .03 : .19), v.z - lx * s + lz * q); uvs.push(lx, lz); cor.push(c.r, c.g, c.b); med.push(v.w / 2, v.d / 2); } ix.push(k, k + 2, k + 1, k, k + 3, k + 2); }
  const g = new THREE.BufferGeometry(); for (const [n, a, t] of [['position', pos, 3], ['uv', uvs, 2], ['cor', cor, 3], ['med', med, 2]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, t)); g.setIndex(ix);
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }), p = attribute('uv', 'vec2'), md = attribute('med', 'vec2'), d = max(abs(p.x).sub(md.x), abs(p.y).sub(md.y)).negate();
  const linha = smoothstep(.34, .26, d), onda = smoothstep(.7, 1, sin(p.y.mul(1.6).sub(time.mul(3)))).mul(.35), ganho = U.noite.mul(.5).add(1.1);
  m.colorNode = vec4(attribute('cor', 'vec3').mul(ganho), linha.mul(.95).add(onda).add(.16)); const k = new THREE.Mesh(g, m); k.renderOrder = 1; scene.add(k);
  const mb = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
  mb.colorNode = vec4(attribute('tom', 'vec4').rgb.mul(smoothstep(58, 9, positionLocal.y.sub(H)).pow(2)).mul(.2), 1);
  const fl = vagas.filter((v) => v.tipo === 'evento').map((v) => [new THREE.CylinderGeometry(2.2, 2.2, 50, 24, 1, true).translate(v.x, H + 34, v.z), v.cor]); const f = new THREE.Mesh(junta(fl), mb); f.renderOrder = 3; scene.add(f); marcas.fachos = f;
}
export const mostraFachos = (v) => { if (marcas.fachos) marcas.fachos.visible = v; };

/* --- barreiras: fecham as ruas e os acessos durante a corrida --- */
const grupos = [];
export function constroiBarreiras() {
  const g = junta([[caixa(2.9, .8, .5, 0, .4, 0), 0xefe9dc], [caixa(2.92, .26, .52, 0, .5, 0), 0xd9230f, .12]]);
  pistas.forEach((p, i) => {
    const it = [], o = {}; if (p.esquinas) for (let s = 0; s < p.L; s += 3) for (const l of [-1, 1]) { p.ponto(s, l * (p.muro + 1.15), o); if (it.some((q) => Math.hypot(q.x - o.x, q.z - o.z) < 2.2)) continue; it.push({ x: o.x, z: o.z, m: mat(V(o.x, o.y + .05, o.z), Math.atan2(o.tx, o.tz) + Math.PI / 2, 1) }); }
    for (const a of acessos) if (a.pista === p) for (let d = -9; d <= 9; d += 3) { p.ponto(a.s + d, a.lado * 9.4 * p.e, o); it.push({ m: mat(V(o.x, o.y - .1, o.z), Math.atan2(o.tx, o.tz) + Math.PI / 2, 1) }); }
    if (!i) for (let s = PRAIA.s0; s <= PRAIA.s1; s += 3) { p.ponto(s, 9.4, o); it.push({ m: mat(V(o.x, o.y, o.z), Math.atan2(o.tx, o.tz) + Math.PI / 2, 1) }); } // na corrida, a praia fica fechada
    const im = new THREE.InstancedMesh(g, pintado, it.length); it.forEach((q, k) => im.setMatrixAt(k, q.m)); im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); im.visible = false; scene.add(im); grupos[i] = im;
  });
}
export const naParede = (x, z) => paredes.some(([a, b, c, d]) => x > a - .3 && x < c + .3 && z > b - .3 && z < d + .3);
export const barreiras = (i) => grupos.forEach((g, k) => { g.visible = k === i; });
