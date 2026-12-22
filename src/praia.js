/* Praia: calçadão, areia, arrebentação e o que fica em cima dela.
   A onda é uma função só, escrita duas vezes: no shader e aqui, para o carro. */
import * as THREE from 'three/webgpu';
import { attribute, texture, vec2, vec3, vec4, float, mix, smoothstep, step, sin, cos, exp, pow, dot, reflect, floor, fract, abs, max, min, uniform, positionWorld, positionLocal, normalize, transformNormalToView, normalWorldGeometry, fwidth, length, cameraPosition } from 'three/tsl';
import { scene, U, ceuBase } from './luz.js';
import { FRACO } from './config.js';
import { costa, acessos, areia, pesoPraia, PRAIA, noAcesso } from './pista.js';
import { altura, texAreia, fundoMar, farolNoChao, agua } from './terreno.js';
import { solta } from './efeitos.js';
import { junta, pintado, caixa, cil, mat, semeia, painel } from './cenario.js';
import { ruido } from './ruido.js';
import { palmeira } from './cidade.js';

let sd = 4711; const r = () => (sd = sd * 16807 % 2147483647) / 2147483647, V = (x, y, z) => new THREE.Vector3(x, y, z), o = {};
const { mare, ondulacao, pintaMar, rastro, caustica, molhaCarro } = agua, { ponto } = costa, B = PRAIA.beira, LAM = 26, VEL = 3.6, S0 = 0, S1 = 494;
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const obstaculos = []; // [x0, z0, x1, z1]

/* --- onda: d = metros mar adentro a partir da beira parada --- */
const forca = (d) => ss(110, 45, d) * (.25 + .75 * ss(50, 14, d)) * (.32 + .68 * ss(1, 12, d)) * ss(-9, -4, d);
export function nivelMar(s, l) {
  const d = l - B, f = (d + mare.value * VEL) / LAM + Math.sin(s * .021) * .35 + Math.sin(s * .057 + 1) * .12, id = Math.floor(f), q = f - id, lg = ss(16, 62, d), fr = .13 + .27 * lg, r = .004 + .2 * lg, x = Math.max(0, q - fr); // ao largo a onda é redonda; perto da areia, íngreme
  return .06 + 1.75 * forca(d) * pesoPraia(s) * (.7 + .3 * Math.sin(id * 2.399 + s * .013)) * ss(0, fr, q) * Math.exp(-5 * x * x / (x + r)) * ss(1, .6, q);
}
function ondaTSL(s, l, peso) {
  const d = l.sub(B), S = (a, b, x) => { const t = x.sub(a).div(b - a).clamp(0, 1); return t.mul(t).mul(float(3).sub(t.mul(2))); };
  const f = d.add(mare.mul(VEL)).div(LAM).add(sin(s.mul(.021)).mul(.35)).add(sin(s.mul(.057).add(1)).mul(.12)), id = floor(f), q = fract(f), lg = S(16, 62, d), fr = lg.mul(.27).add(.13), x = max(q.sub(fr), 0), sobe = q.div(fr).clamp(0, 1);
  const A = S(110, 45, d).mul(S(50, 14, d).mul(.75).add(.25)).mul(S(1, 12, d).mul(.68).add(.32)).mul(S(-9, -4, d));
  return { d, q, h: A.mul(1.75).mul(peso).mul(sin(id.mul(2.399).add(s.mul(.013))).mul(.3).add(.7)).mul(sobe.mul(sobe).mul(float(3).sub(sobe.mul(2)))).mul(exp(x.mul(x).div(x.add(lg.mul(.2)).add(.004)).mul(-5))).mul(S(1, .6, q)).add(.06) };
}
/* malha em (s, l); y(s, l, ponto) dá a altura */
function faixa(s0, s1, ps, ls, y) {
  const pos = [], at = [], dir = [], fun = [], ix = [], n = Math.round((s1 - s0) / ps), m = ls.length;
  for (let i = 0; i <= n; i++) for (let j = 0; j < m; j++) { const s = s0 + (s1 - s0) * i / n, l = ls[j]; ponto(s, l, o); const { x, z, rx, rz } = o; pos.push(x, y(s, l, x, z), z); at.push(s, l); dir.push(rx, rz, pesoPraia(s)); fun.push(areia(s, l)); if (i < n && j < m - 1) { const a = i * m + j; ix.push(a, a + 1, a + m, a + 1, a + m + 1, a + m); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('sl', new THREE.Float32BufferAttribute(at, 2)); g.setAttribute('mar', new THREE.Float32BufferAttribute(dir, 3)); g.setAttribute('fundo', new THREE.Float32BufferAttribute(fun, 1)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
const passos = (a, b, d) => Array.from({ length: Math.round((b - a) / d) + 1 }, (_, i) => a + (b - a) * i / Math.round((b - a) / d));

export function constroiPraia(povo) {
  const sl = attribute('sl', 'vec2'), w = positionWorld;
  { // calçadão: ciclovia e ondas de pedra portuguesa
    const m = new THREE.MeshStandardNodeMaterial(), l = sl.y, s = sl.x, v = l.sub(12.2).add(sin(s.mul(6.28318 / 7)).mul(.95)).div(2.75), e = fwidth(v).mul(.8).add(.012), f = abs(fract(v).sub(.5));
    const pedra = ruido(w.xz.mul(1.7)).r.mul(.22).add(ruido(w.xz.mul(.06)).g.mul(.2)).add(.76), onda = mix(vec3(.052, .05, .05), vec3(.72, .69, .63), smoothstep(e.negate(), e, f.sub(.25))).mul(pedra);
    const ciclo = step(l, 11.6), linha = step(abs(l.sub(10.35)), .06).mul(step(fract(s.div(3)), .5)).add(step(abs(l.sub(9.15)), .07)).add(step(abs(l.sub(11.5)), .12)).min(1), chao = mix(vec3(.30, .085, .055).mul(pedra), vec3(.7, .68, .62), linha);
    const c = mix(onda, chao, ciclo), ds = abs(fract(s.div(44)).sub(.5)).mul(44); m.colorNode = vec4(c, 1); m.roughnessNode = float(.8);
    m.emissiveNode = c.mul(U.noite).mul(vec3(1, .66, .36).mul(exp(ds.mul(ds).negate().div(110).sub(l.sub(10).pow(2).div(90)))).mul(2.6).add(vec3(1, .93, .78).mul(farolNoChao()).mul(1.9)));
    const k = new THREE.Mesh(faixa(PRAIA.s0 + 8, PRAIA.s1 - 8, 3, [8.2, 8.8, 9.4, 12, 15, 18, 20.9], (s, l) => areia(s, l) + (l < 8.5 ? -.06 : .02)), m); k.receiveShadow = true; scene.add(k);
  }
  { // areia: fofa em cima, marcada, escura e brilhante onde a água alcança
    const m = new THREE.MeshStandardNodeMaterial(), t = texture(texAreia, w.xz.mul(.16)).rgb.mul(texture(texAreia, w.xz.mul(.031)).rgb.mul(.8).add(.62)), molha = smoothstep(.62, .22, w.y.add(ruido(w.xz.mul(.05)).r.mul(.22)));
    const c = mix(t.mul(1.5), t.r.add(t.g).mul(vec3(1.30, 1.13, .84)), .78).mul(mix(float(1), float(.4), molha)); const fundo = w.y.negate().add(.05).max(0), sob = exp(fundo.negate().mul(vec3(.8, .2, .15))).mul(caustica(w.xz).mul(smoothstep(.05, .5, fundo)).mul(smoothstep(4, 1, fundo)).mul(1.1).add(1)); m.colorNode = vec4(c.mul(sob), 1); const seco = smoothstep(.28, .06, fundo); /* só a areia fora d'água espelha */ m.roughnessNode = mix(float(.97), float(.52), molha.mul(seco));
    const vv = normalize(cameraPosition.sub(w)), nn = normalize(vec3(ruido(w.xz.mul(.11)).r.sub(.5).mul(.05), 1, ruido(w.xz.mul(.11)).g.sub(.5).mul(.05))), rr = reflect(vv.negate(), nn), filme = smoothstep(.42, .12, w.y.add(ruido(w.xz.mul(.05)).r.mul(.16))).mul(pow(float(1).sub(max(dot(nn, vv), 0)), 4).mul(.85).add(.03)).mul(seco);
    const g1 = ruido(w.xz.mul(.33)).rg.sub(.5), g2 = ruido(w.xz.mul(.9)).rg.sub(.5); m.normalNode = transformNormalToView(normalize(normalWorldGeometry.add(vec3(g1.x.add(g2.x), 0, g1.y.add(g2.y)).mul(float(.2).mul(float(1).sub(molha))))));
    m.emissiveNode = c.mul(U.noite).mul(vec3(1, .93, .78).mul(farolNoChao()).mul(1.9)).add(min(ceuBase(normalize(vec3(rr.x, abs(rr.y).add(.02), rr.z))), vec3(.8)).mul(filme));
    const y = (s, l, x, z) => { const p = pesoPraia(s); return p >= 1 ? areia(s, l) : altura(x, z) + 1.3 * p - .6; };
    const k = new THREE.Mesh(faixa(20, 474, 4, [20.8, ...passos(23, 47, 3), ...passos(49, 125, 4)], y), m); k.receiveShadow = true; scene.add(k);
  }
  { // mar da praia: a mesma água, com a arrebentação somada ao relevo
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true }), a = attribute('mar', 'vec3'), O = ondaTSL(sl.x, sl.y, a.z), O2 = ondaTSL(sl.x, sl.y.add(.6), a.z), inc = O2.h.sub(O.h).div(.6), rx = vec3(a.x, 0, a.y), P = positionLocal.xz;
    // a crista corre na frente da base: a onda tomba para a areia
    const tomba = O.h.sub(.06).max(0).pow(1.4).mul(smoothstep(26, 13, O.d)).mul(smoothstep(-2, 5, O.d)).mul(2.3), mole = ondulacao(P).mul(smoothstep(1.5, 8, fundoMar(P, 0).x));
    m.positionNode = positionLocal.add(vec3(0, O.h.add(mole).add(rastro(P, 0).z), 0)).sub(rx.mul(tomba));
    const prof = w.y.sub(attribute('fundo', 'float')).add(float(1).sub(a.z).mul(1.5)), quebra = smoothstep(23, 12, O.d).mul(a.z), forte = smoothstep(.25, .7, O.h).mul(.35).add(.65);
    const frente = smoothstep(.02, .10, O.q).mul(exp(O.q.sub(.1).max(0).mul(-11))).mul(quebra).mul(forte).mul(1), rast = exp(O.q.mul(-3)).mul(smoothstep(.0, .045, O.q)).mul(quebra).mul(.6), beira = smoothstep(.16, .02, prof).mul(.62).mul(a.z), labio = smoothstep(.95, 1.4, O.h).mul(smoothstep(.05, .13, O.q)).mul(smoothstep(.22, .13, O.q)).mul(smoothstep(40, 24, O.d)).mul(.7);
    const c = pintaMar(prof, a.xy.mul(inc).mul(.85), max(max(frente, rast), max(beira, labio)), smoothstep(.3, 1.2, O.h).mul(smoothstep(.0, .09, O.q)).mul(smoothstep(.42, .1, O.q)).mul(1.2));
    m.colorNode = vec4(mix(c.rasa, c.opaca, smoothstep(3, 6, prof)), c.alfa.mul(smoothstep(0, .035, prof)).max(smoothstep(4, 6, prof)));
    const k = new THREE.Mesh(faixa(S0, S1, 4, [...passos(47, 92, .75), ...passos(94, 176, 2.5)], () => 0), m); k.frustumCulled = false; k.renderOrder = 1; scene.add(k);
  }
  const l = [], em = (s, q) => { ponto(s, q, o); return mat(V(o.x, areia(s, q), o.z), Math.atan2(o.rx, o.rz), 1); }, por = (b, ...x) => { for (const [g, c, e] of x) l.push([g.applyMatrix4(b), c, e]); };
  const bate = (s, q, a, b = a) => { ponto(s, q, o); const A = Math.abs(o.tx) * a + Math.abs(o.rx) * b, C = Math.abs(o.tz) * a + Math.abs(o.rz) * b; obstaculos.push([o.x - A, o.z - C, o.x + A, o.z + C]); };
  // quiosques
  const QUI = [96, 232, 306, 388], CQ = [0xd9230f, 0x0d5c75, 0xf2a007, 0x2f6b5c];
  QUI.forEach((s, i) => {
    const c = CQ[i]; bate(s, 17.6, 2.7, 1.5);
    por(em(s, 17.6), [caixa(5, 1.05, 2.6, 0, .52, 0), 0xefe6d4], [caixa(5.3, .1, 3, 0, 1.1, 0), 0x7a5a42], [caixa(4.2, 1.5, .1, 0, 1.9, -.9), 0x3a3d42], [caixa(3.8, .7, .5, 0, 1.5, -.55), c], ...[-2.4, 2.4].flatMap((x) => [-1.2, 1.2].map((z) => [cil(.07, .07, 2.8, 8, x, 1.4, z), 0x5a4634])), [new THREE.CylinderGeometry(1.2, 4.1, 1.1, 8).scale(1, 1, .68).translate(0, 3.25, 0), c], [new THREE.CylinderGeometry(.05, 1.25, .5, 8).scale(1, 1, .68).translate(0, 4.03, 0), 0xf6ecd8], [caixa(4.4, .07, .12, 0, 2.62, 1.15), 0xfff0d0, 2.6], [caixa(4.4, .07, .12, 0, 2.62, -1.15), 0xfff0d0, 2.6], ...[-1.8, -.6, .6, 1.8].flatMap((x) => [[cil(.2, .2, .07, 12, x, .74, 1.95), c], [cil(.035, .05, .72, 6, x, .36, 1.95), 0x33363b]]));
    for (const x of [-1.2, 1.2]) povo.push(parado(s + x, 15.7, r() * .5 + (x > 0 ? Math.PI : 0), 1.57));
  });
  // posto de salva-vidas e redes de vôlei
  bate(262, 31, 1.7); por(em(262, 31), [caixa(3, 2.6, 3, 0, 4.2, 0), 0xf4efe4], [caixa(3.05, .9, 3.05, 0, 4.4, 0), 0xd9230f], [caixa(2.2, .8, .1, 0, 4.45, 1.55), 0x1c2a33], [caixa(4.4, .16, 4.4, 0, 2.85, .3), 0xb8ab98], [caixa(3.9, .2, 3.9, 0, 5.6, 0), 0xefe6d4], ...[-1.4, 1.4].flatMap((x) => [-1.4, 1.4].map((z) => [caixa(.22, 3, .22, x, 1.4, z), 0x8a7358])), ...[0, 1, 2, 3, 4, 5].map((k) => [caixa(1, .1, .34, 0, .3 + k * .46, 4.7 - k * .42), 0x8a7358]), [cil(.05, .05, 3, 6, 1.2, 7.2, 1.2), 0x33363b], [caixa(1.1, .7, .04, .62, 8.2, 1.2), 0xf2c20a]);
  for (const s of [130, 338]) { bate(s, 33, 4.7, .1); por(em(s, 33), ...[-4.6, 4.6].map((x) => [cil(.05, .06, 2.6, 7, x, 1.3, 0), 0xe0a02c]), ...[1.45, 1.75, 2.05, 2.4].map((y) => [caixa(9.2, y > 2.3 ? .09 : .025, .025, 0, y, 0), 0xf4efe4]), ...[...Array(24).keys()].map((k) => [caixa(.02, .95, .02, -4.4 + k * .383, 1.92, 0), 0xd8d2c6])); for (const [a, b] of [[-2.4, -3], [2, -4.4], [-1.6, 3.4], [2.7, 4.2]]) povo.push(Object.assign(parado(s + a, 33 + b, b < 0 ? 0 : Math.PI, 0), { festa: r() < .5 ? 1 : 0 })); }
  // placa no fim da avenida
  { const a = acessos[0], t = a.comp - 34, q = 8.6, x = a.ax + a.dx * t - a.dz * q, z = a.az + a.dz * t + a.dx * q, b = mat(V(x, noAcesso(a, x, z).y - .5, z), Math.PI, 1), tx = painel(512, 256, (g, W, A) => { g.fillStyle = '#0b5aa8'; g.fillRect(0, 0, W, A); g.strokeStyle = '#fff'; g.lineWidth = 10; g.strokeRect(14, 14, W - 28, A - 28); g.fillStyle = '#fff'; g.font = 'italic 800 130px "Barlow", sans-serif'; g.fillText('Praia', 48, 174); g.beginPath(); g.moveTo(410, 52); g.lineTo(466, 118); g.lineTo(428, 118); g.lineTo(428, 204); g.lineTo(392, 204); g.lineTo(392, 118); g.lineTo(354, 118); g.fill(); });
    const m = new THREE.MeshStandardNodeMaterial({ roughness: .5 }), c = texture(tx).rgb; m.colorNode = vec4(c, 1); m.emissiveNode = c.mul(U.noite.mul(.7).add(.05)); scene.add(new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.7).translate(0, 3.6, .06).applyMatrix4(b), m)); por(b, [caixa(3.5, 1.8, .08, 0, 3.6, 0), 0x3c4046], ...[-1.2, 1.2].map((x) => [cil(.06, .06, 3.4, 7, x, 1.4, 0), 0x5a5e63])); }
  { const k = new THREE.Mesh(junta(l), pintado); k.castShadow = k.receiveShadow = true; scene.add(k); }
  // coqueiros: fila no calçadão e alguns na areia, sem encostar em nada
  const cq = []; for (let s = 66; s < 428; s += 17) if (Math.abs(s - 166) > 13 && !QUI.some((q) => Math.abs(q - s) < 7.5)) cq.push([s, 20.2]); for (const [s, q] of [[84, 25], [87.5, 27], [214, 26], [288, 25.5], [291, 28.4], [410, 26]]) cq.push([s, q]);
  semeia(palmeira.g, palmeira.m, cq.map(([s, q]) => { bate(s, q, .22); ponto(s, q, o); const e = .8 + r() * .25; return { m: mat(V(o.x, areia(s, q) - .1, o.z), r() * 6.28, V(e, e * (1 + r() * .2), e)) }; }), { longe: 520, lado: 130 });
  // postes da orla são sólidos aqui, porque dá para passar por eles
  for (let s = 22; s < 440; s += 44) if (s > 50) bate(s, 9.9, .16);
  guardaSois(cq, povo);
  // gente: caminhada no calçadão, corrida na beira e banhistas
  for (const [a, b, vel, n] of [[13, 14.2, 1.25, 14], [18.9, 19, 0, 0], [51.5, 53, 2.3, 5], [47.5, 49, 1.1, 8]]) for (let k = 0; k < n; k++) { const s0 = 64, s1 = 426, per = 2 * (s1 - s0); povo.push({ per, s: per * (k + r() * .6) / n, vel, dir: 1, lugar: (p) => { const vai = p.s < s1 - s0, s = vai ? s0 + p.s : s1 - (p.s - (s1 - s0)), q = vai ? a : b; ponto(s, q, o); p.x0 = o.x; p.z0 = o.z; p.y = areia(s, q) + (q < 21 ? .02 : 0); p.rumo = Math.atan2(o.tx, o.tz) + (vai ? 0 : Math.PI); } }); }
  for (let k = 0; k < 12; k++) povo.push(Object.assign(parado(70 + k * 30 + r() * 14, 62.5 + r() * 4, r() < .6 ? 0 : Math.PI, 0), { festa: r() < .3 ? 1 : 0 }));
}
/* rumo 0 = olhando para o mar */
function parado(s, q, rumo) { ponto(s, q, o); return { x0: o.x, z0: o.z, y: areia(s, q), rumo: Math.atan2(o.rx, o.rz) + rumo, vel: 0 }; }

/* --- guarda-sóis e cadeiras: o carro derruba, e eles voltam quando ninguém olha --- */
export const soltos = [];
function guardaSois(cq, povo) {
  const lugares = []; for (let t = 0; t < 900 && lugares.length < (FRACO ? 26 : 54); t++) { const s = 64 + r() * 362, q = 25 + r() * 20; if (Math.abs(s - 166) < 7 || Math.abs(s - 262) < 6 || [130, 338].some((a) => Math.abs(a - s) < 9 && q < 42) || cq.some(([a, b]) => Math.hypot(a - s, b - q) < 5) || lugares.some(([a, b]) => Math.hypot(a - s, b - q) < 4.6)) continue; lugares.push([s, q]); }
  const sol = (c) => { const g = new THREE.ConeGeometry(1.35, .5, 8, 1, true).toNonIndexed().translate(0, 2.2, 0), p = [], n = 8, l = [[cil(.03, .03, 2.4, 6, 0, 1.15, 0), 0xe8e2d4]]; for (let i = 0; i < n; i++) { const q = new THREE.BufferGeometry(), a = i / n * 6.2832, b = (i + 1) / n * 6.2832, P = (t) => [Math.cos(t) * 1.35, 1.98, Math.sin(t) * 1.35]; q.setAttribute('position', new THREE.Float32BufferAttribute([0, 2.46, 0, ...P(b), ...P(a), 0, 2.44, 0, ...P(a), ...P(b)], 3)); q.computeVertexNormals(); l.push([q, i % 2 ? c : 0xf6ecd8]); } return junta(l); };
  const cad = (c) => junta([[new THREE.BoxGeometry(.56, .05, .55).translate(0, .34, 0), c], [new THREE.BoxGeometry(.56, .72, .05).rotateX(-.45).translate(0, .66, -.4), c], ...[-.27, .27].flatMap((x) => [[caixa(.035, .36, .035, x, .17, .25), 0xd8d2c6], [caixa(.035, .36, .035, x, .17, -.25), 0xd8d2c6]])]);
  const faz = (geo, itens, raio) => { if (!itens.length) return; const im = new THREE.InstancedMesh(geo, pintado, itens.length); itens.forEach(([s, q, giro], i) => { ponto(s, q, o); const it = { im, i, x: o.x, y: areia(s, q), z: o.z, ry: Math.atan2(o.rx, o.rz) + giro, raio, t: 0 }; im.setMatrixAt(i, mat(V(it.x, it.y, it.z), it.ry, 1)); soltos.push(it); }); im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); im.boundingSphere.radius += 12; scene.add(im); };
  [0xd9230f, 0x0d7fa0, 0xf2a007].forEach((c, k) => { const meus = lugares.filter((_, i) => i % 3 === k); faz(sol(c), meus.map(([s, q]) => [s, q, r() * 6]), 1.15); faz(cad(c), meus.flatMap(([s, q]) => [[s - .75, q + .75, (r() - .5) * .5], [s + .75, q + .8, (r() - .5) * .5]]), 1.2); });
  lugares.forEach(([s, q], i) => { if (i % 3 === 0) povo.push(parado(s + 2, q + .2, r() * 6)); });
}

/* a cada quadro: maré, objetos derrubados. devolve a força do som do mar (0 a 1) */
export function animaPraia(t, dt, eu, cam) {
  mare.value = t; molhaCarro(eu, eu.agua ?? 0, dt); const p = costa.maisPerto(cam.x, cam.z, 5); if (!p || p.l < -60 || p.s > 560) return 0;
  for (const it of soltos) {
    const dx = it.x - eu.x, dz = it.z - eu.z, d = Math.hypot(dx, dz);
    if (!it.t) { if (d > 4 || !dt || Math.abs(eu.v) < 1) continue; const f = dx * eu.fx + dz * eu.fz, l = dx * eu.fz - dz * eu.fx; if (Math.abs(f) > 2.2 + it.raio * .3 || Math.abs(l) > .95 + it.raio * .2) continue; it.t = .001; const k = .25 + Math.random() * .25, v = Math.max(3, Math.abs(eu.v)) * Math.sign(eu.v); it.vx = eu.fx * v * k + eu.fz * Math.sign(l) * 2.5; it.vz = eu.fz * v * k - eu.fx * Math.sign(l) * 2.5; it.cai = Math.random() < .5 ? 1 : -1; }
    else if (it.t < 1) { it.t = Math.min(1, it.t + dt * 1.3); }
    else { it.t += dt; if (it.t > 20 && d > 60) it.t = 0; else continue; }
    const k = Math.min(1, it.t), a = it.t ? 1.42 * k * it.cai : 0, vo = k * (2 - k) * .5; it.im.setMatrixAt(it.i, mat(V(it.x + (it.vx ?? 0) * vo * (it.t ? 1 : 0), it.y + (it.t ? Math.sin(k * Math.PI) * 1.1 + k * .3 : 0), it.z + (it.vz ?? 0) * vo * (it.t ? 1 : 0)), it.ry + (it.t ? k * 1.5 : 0), 1, a)); it.im.instanceMatrix.needsUpdate = true;
  }
  // borrifo no lábio das ondas que quebram perto da câmera
  if (dt && p.l > -20 && p.s < 520) for (let n = 0; n < (FRACO ? 1 : 3); n++) { const s = p.s + (Math.random() - .5) * 110, pe = pesoPraia(s); if (pe < .9) continue; const b = Math.sin(s * .021) * .35 + Math.sin(s * .057 + 1) * .12, id = Math.floor((20 + t * VEL) / LAM + b - .13), d = (id + .13 - b) * LAM - t * VEL; if (d < 7 || d > 19) continue; const h = nivelMar(s, B + d + .2); if (h < .7) continue; ponto(s, B + d - 1.5, o); const q = .16 + .3 * U.horizonte.value.g; solta(o.x, h * .95, o.z, -o.rx * (2.5 + Math.random() * 2), .8 + Math.random() * 1.8, -o.rz * (2.5 + Math.random() * 2), .5 + Math.random() * .4, .25, 1.6, q * 1.5, q * 1.55, q * 1.6, .3, 6); }
  const perto = ss(170, 20, Math.abs(p.l - B)) * (p.s < 520 ? 1 : 0); return perto * (.45 + .55 * Math.pow(Math.sin(t * VEL / LAM * Math.PI), 2));
}
