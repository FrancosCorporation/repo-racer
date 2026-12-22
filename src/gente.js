/* Pessoas: dois corpos modelados por código e animados na placa de vídeo.
   O processador só decide onde cada uma está; pernas e braços saem do shader. */
import * as THREE from 'three/webgpu';
import { attribute, vec3, vec4, float, mix, sin, cos, max, abs, step, time, positionLocal, normalLocal, normalize, transformNormalToView, varying, fract } from 'three/tsl';
import { scene } from './luz.js';

const PELE = 0, CAMISA = 1, CALCA = 2, CABELO = 3, SAPATO = 4, OLHO = 5;
/* tubo que segue anéis [y, x, z, raioX, raioZ], fechado nas pontas */
function tubo(aneis, n) {
  const p = [], ix = []; for (const [y, x, z, a, b] of aneis) for (let i = 0; i < n; i++) { const t = i / n * 6.28318; p.push(x + Math.cos(t) * a, y, z + Math.sin(t) * b); }
  const m = aneis.length; for (let k = 0; k < m - 1; k++) for (let i = 0; i < n; i++) { const a = k * n + i, b = k * n + (i + 1) % n; ix.push(a, a + n, b, b, a + n, b + n); }
  for (const k of [0, m - 1]) { const c = p.length / 3, [y, x, z] = aneis[k]; p.push(x, y, z); for (let i = 0; i < n; i++) { const a = k * n + i, b = k * n + (i + 1) % n; k ? ix.push(a, c, b) : ix.push(a, b, c); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
const bola = (x, y, z, a, b, c, n) => new THREE.SphereGeometry(1, n, Math.max(4, n * .7 | 0)).scale(a, b, c).translate(x, y, z);
/* saia = segundo corpo: saia, cabelo comprido e ombros mais estreitos. fino = detalhe do contorno */
function corpo(saia, fino) {
  const L = [], n = fino ? 10 : 6, e = saia ? .9 : 1, poe = (g, parte, membro = 0, lado = 0, dobra = 0) => L.push([g, parte, membro, lado, dobra]); // dobra = altura da junta de baixo
  poe(tubo([[.86, 0, 0, .13, .1], [.93, 0, -.005, .165 * (saia ? 1.04 : 1), .118], [1.06, 0, 0, .138 * e, .1], [1.2, 0, .008, .165 * e, .116], [1.34, 0, .004, .188 * e, .112], [1.42, 0, -.005, .165 * e, .088], [1.47, 0, -.01, .075, .065]], n), CAMISA);
  poe(tubo([[1.43, 0, -.008, .056, .056], [1.56, 0, .008, .05, .054]], n), PELE);
  poe(tubo([[1.50, 0, .03, .03, .035], [1.53, 0, .022, .058, .07], [1.59, 0, .012, .074, .088], [1.66, 0, .006, .079, .095], [1.73, 0, 0, .068, .082], [1.765, 0, -.004, .03, .04]], n), PELE);
  // cabelo: casca por cima e atrás, deixando o rosto livre
  poe(tubo(saia ? [[1.34, 0, -.085, .075, .03], [1.46, 0, -.075, .092, .045], [1.58, 0, -.05, .096, .068], [1.68, 0, -.022, .094, .092], [1.755, 0, -.01, .076, .083], [1.795, 0, -.01, .03, .036]] : [[1.56, 0, -.055, .06, .045], [1.63, 0, -.036, .085, .07], [1.70, 0, -.014, .086, .092], [1.755, 0, -.004, .072, .084], [1.79, 0, -.004, .03, .038]], n), CABELO);
  if (fino) { for (const s of [-1, 1]) { poe(bola(s * .03, 1.652, .098, .011, .013, .008, 6), OLHO); poe(bola(s * .08, 1.635, .004, .012, .026, .018, 6), PELE); } poe(bola(0, 1.62, .102, .012, .02, .016, 6), PELE); }
  if (saia) poe(tubo([[.55, 0, 0, .215, .185], [.75, 0, 0, .19, .16], [.93, 0, 0, .15, .112], [.98, 0, 0, .143, .106]], n), CALCA); else poe(tubo([[.8, 0, 0, .15, .1], [.88, 0, 0, .168, .118], [.96, 0, 0, .158, .114]], n), CALCA);
  const c = saia ? PELE : CALCA, f = saia ? .8 : 1;
  for (const s of [-1, 1]) {
    const x = s * .085; poe(tubo([[.07, x, -.012, .042 * f, .046 * f], [.22, x, -.02, .05 * f, .058 * f], [.36, x, -.014, .056 * f, .062 * f], [.47, x, 0, .056 * f, .06 * f], [.54, x, .004, .064 * f, .067 * f], [.72, x, .002, .078 * f, .084 * f], [.9, x * .95, 0, .082 * f, .092 * f]], n), c, 1, s, .5);
    poe(tubo([[0, x, .045, .046, .125], [.035, x, .045, .05, .13], [.07, x, .015, .044, .085], [.105, x, -.012, .042, .05]], n), SAPATO, 1, s, .5);
    const a = s * .205 * e, q = s * .235 * e; poe(tubo([[1.1, q, 0, .046 * e, .05 * e], [1.24, q * .98, 0, .05 * e, .054 * e], [1.36, a, 0, .056 * e, .062 * e], [1.415, a * .9, -.004, .04, .046]], n), CAMISA, 2, -s, 1.13);
    poe(tubo([[.84, q, .012, .026, .03], [.98, q, .006, .034, .038], [1.12, q, 0, .037 * e, .042 * e]], n), PELE, 2, -s, 1.13); poe(bola(q, .785, .02, .02, .065, .036, fino ? 7 : 5), PELE, 2, -s, 1.13);
  }
  const P = [], N = [], M = [], I = [];
  for (const [g, parte, membro, lado, dobra] of L) { const k = P.length / 3, p = g.attributes.position; P.push(...p.array); N.push(...g.attributes.normal.array); for (let i = 0; i < p.count; i++) M.push(parte, membro, lado, dobra ? Math.min(1, Math.max(0, (dobra + .035 - p.getY(i)) / .07)) : 0); for (const i of g.index.array) I.push(i + k); }
  return { P: new THREE.Float32BufferAttribute(P, 3), N: new THREE.Float32BufferAttribute(N, 3), M: new THREE.Float32BufferAttribute(M, 4), I };
}

/* material: onde = x, y, z, rumo; anda = passo, amplitude, torcendo, altura; ca = camisa e cabelo; cb = calça e pele */
const tecido = new THREE.MeshStandardNodeMaterial({ roughness: .85 });
{
  const m = attribute('membro', 'vec4'), onde = attribute('onde', 'vec4'), anda = attribute('anda', 'vec4'), ca = attribute('ca', 'vec4'), cb = attribute('cb', 'vec4');
  const perna = step(.5, m.y).mul(step(m.y, 1.5)), braco = step(1.5, m.y), fase = anda.x.add(m.z.mul(1.5708)), amp = anda.y, festa = anda.z;
  const gira = (v, a) => { const c = cos(a), s = sin(a); return vec3(v.x, v.y.mul(c).sub(v.z.mul(s)), v.y.mul(s).add(v.z.mul(c))); };
  // joelho dobra quando a perna vem para a frente; cotovelo fica sempre um pouco dobrado
  const alto = mix(float(.9), float(1.38), braco), meio = mix(float(.5), float(1.13), braco), vivo = max(perna, braco);
  const pesc = sin(time.mul(1.3).add(anda.x.mul(3)).add(m.z)).mul(.06), aceno = sin(time.mul(6.5).add(ca.w.mul(40)).add(m.z.mul(.6))).mul(.35).add(2.55);
  const baixo = perna.mul(max(cos(fase), 0).mul(amp).mul(1.0)).sub(braco.mul(mix(amp.mul(.55).add(.18), float(.25), festa))).mul(m.w);
  const cima = perna.mul(sin(fase).mul(amp).mul(.5)).add(braco.mul(mix(sin(fase).mul(amp).mul(.5).add(pesc), aceno, festa))).negate();
  const dobra = (v, desl) => { const a = vec3(0, meio, 0).mul(desl), b = vec3(0, alto, 0).mul(desl); return mix(v, gira(gira(v.sub(a), baixo).add(a).sub(b), cima).add(b), vivo); };
  const pulo = abs(cos(anda.x)).mul(amp).mul(.03).add(max(sin(time.mul(7).add(ca.w.mul(60))), 0).mul(festa).mul(.12));
  const c = cos(onde.w), s = sin(onde.w), vira = (v) => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)));
  tecido.positionNode = vira(dobra(positionLocal, 1).add(vec3(0, pulo, 0)).mul(anda.w)).add(onde.xyz);
  tecido.normalNode = normalize(transformNormalToView(varying(vira(dobra(normalLocal, 0)))));
  const e = (k) => step(k - .5, m.x).mul(step(m.x, k + .5)), pele = mix(vec3(.72, .44, .30), vec3(.13, .065, .04), cb.w), cab = mix(mix(vec3(.018, .013, .011), vec3(.11, .05, .022), step(.45, fract(ca.w.mul(7)))), mix(vec3(.42, .26, .10), vec3(.36, .34, .32), step(.5, fract(ca.w.mul(23)))), step(.8, ca.w));
  tecido.colorNode = vec4(varying(pele.mul(e(PELE)).add(ca.rgb.mul(e(CAMISA))).add(cb.rgb.mul(e(CALCA))).add(cab.mul(e(CABELO))).add(vec3(.035, .03, .03).mul(e(SAPATO))).add(vec3(.01, .008, .008).mul(e(OLHO)))), 1);
}
const CAM = [0xd9230f, 0xf0e9dc, 0x0d5c75, 0xf2a007, 0x2b2f38, 0x5a8f4a, 0x8a4b7a, 0x9fc0d4, 0xe7b7a0], CAL = [0x24344f, 0x2b2d33, 0x6d6250, 0x3b4a3a, 0x54607a, 0xb7a88c], cor = new THREE.Color();
const veste = (r) => { cor.set(CAM[r() * CAM.length | 0]); const a = [cor.r, cor.g, cor.b, r()]; cor.set(CAL[r() * CAL.length | 0]); return { ca: a, cb: [cor.r, cor.g, cor.b, r()] }; };
function leva(base, max, sombra) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', base.P); g.setAttribute('normal', base.N); g.setAttribute('membro', base.M); g.setIndex(base.I); const b = {};
  for (const k of ['onde', 'anda', 'ca', 'cb']) { b[k] = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); b[k].setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b[k]); }
  g.instanceCount = max; const m = new THREE.Mesh(g, tecido); m.frustumCulled = false; m.castShadow = sombra; m.receiveShadow = true; scene.add(m);
  return { m, g, b, n: 0, zera() { this.n = 0; }, poe(q) { if (this.n >= max) return; const i = this.n++ * 4; for (const k in b) b[k].array.set(q[k], i); }, fecha() { g.instanceCount = this.n; m.visible = this.n > 0; for (const k in b) b[k].needsUpdate = true; } };
}

/* --- torcida parada: lista de { x, y, z, ry } --- */
let torcida = null;
export function criaTorcida(lista, r) {
  const l = [0, 1].map((s) => leva(corpo(s, false), lista.length, false)); let cx = 0, cz = 0;
  for (const p of lista) { l[r() < .45 ? 1 : 0].poe({ onde: [p.x, p.y, p.z, p.ry + (r() - .5) * .5], anda: [r() * 6, 0, r() < .7 ? 1 : 0, .93 + r() * .12], ...veste(r) }); cx += p.x / lista.length; cz += p.z / lista.length; }
  for (const k of l) k.fecha(); torcida = { l, cx, cz };
}

/* --- pedestres --- */
export const povo = []; let duas = null, barra = () => false;
const RAIO = 1.1;
/* volta no quarteirão, com os cantos arredondados */
function volta(p, s) {
  const a = p.hx - RAIO, b = p.hz - RAIO, arco = RAIO * Math.PI / 2, lados = [2 * a, arco, 2 * b, arco, 2 * a, arco, 2 * b, arco]; let k = 0; while (s > lados[k] && k < 7) s -= lados[k++];
  const q = k >> 1, reta = k % 2 === 0, l = q % 2 ? b : a, f = q % 2 ? a : b; let u, v, h; if (reta) { u = -l + s; v = f + RAIO; h = 0; } else { h = s / RAIO; u = l + Math.sin(h) * RAIO; v = f + Math.cos(h) * RAIO; }
  // (u, v) no lado q; cada lado é o anterior girado 90 graus
  const c = [1, 0, -1, 0][q], n = [0, 1, 0, -1][q]; p.x0 = p.cx + u * c + v * n; p.z0 = p.cz - u * n + v * c; const dx = Math.cos(h) * c - Math.sin(h) * n, dz = -Math.cos(h) * n - Math.sin(h) * c; p.rumo = Math.atan2(dx * p.dir, dz * p.dir);
}
export function criaGente(lista, y, r, parede) {
  barra = parede; for (const p of lista) { Object.assign(p, veste(r), { saia: r() < .45 ? 1 : 0, alt: .93 + r() * .12, fase: r() * 6, ox: 0, oz: 0, onde: [0, y, 0, 0], anda: [0, 0, p.festa ?? 0, 1], y: p.y ?? y }); p.anda[3] = p.alt; if (p.hx) p.per = 4 * (p.hx + p.hz - 2 * RAIO) + 2 * Math.PI * RAIO; povo.push(p); }
  duas = [0, 1].map((s) => leva(corpo(s, true), Math.max(1, povo.filter((p) => p.saia === s).length), true)); andaGente(0, null, { x: 0, z: 0 }, 1e4);
}
export function andaGente(dt, eu, cam, longe = 150) {
  if (torcida) for (const k of torcida.l) k.m.visible = Math.hypot(torcida.cx - cam.x, torcida.cz - cam.z) < longe * 2; if (!duas) return; for (const d of duas) d.zera();
  const lim = 12 * dt, v = eu ? Math.abs(eu.v) : 0;
  for (const p of povo) {
    let amp = 0; if (p.vel) { p.s = (p.s + p.vel * p.dir * dt + (p.per ?? 1e9)) % (p.per ?? 1e9); amp = Math.min(1.45, p.vel / 1.4); if (p.lugar) p.lugar(p); else if (p.hx) volta(p, p.s); else { const a = p.s / p.raio; p.x0 = p.cx + Math.cos(a) * p.raio; p.z0 = p.cz + Math.sin(a) * p.raio; p.rumo = Math.atan2(-Math.sin(a) * p.dir, Math.cos(a) * p.dir); } }
    let x = p.x0 + p.ox, z = p.z0 + p.oz, foge = 0;
    if (Math.hypot(x - cam.x, z - cam.z) > longe) { p.ox = p.oz = 0; continue; }
    if (eu && dt) { // o carro vem: sai de lado, para o lado que estiver livre
      const dx = x - eu.x, dz = z - eu.z, f = (dx * eu.fx + dz * eu.fz) * (eu.v < 0 ? -1 : 1), l = dx * eu.fz - dz * eu.fx;
      if (f > -3 && f < 3.2 + v * .75 && Math.abs(l) < 1.75) { let s = l < 0 ? -1 : 1; const falta = 1.8 - Math.abs(l); if (barra(x + eu.fz * s * falta, z - eu.fx * s * falta) && Math.abs(l) < 1) s = -s; const q = Math.min(lim * (1 + v * .06), 1.8); if (!barra(x + eu.fz * s * q, z - eu.fx * s * q)) { p.ox += eu.fz * s * q; p.oz -= eu.fx * s * q; } foge = 1; p.susto = .8; }
    }
    if (!foge) { p.susto = Math.max(0, (p.susto ?? 0) - dt); const d = Math.hypot(p.ox, p.oz); if (d && !p.susto) { const k = Math.max(0, d - 1.3 * dt) / d; p.ox *= k; p.oz *= k; amp = Math.max(amp, .8); } }
    x = p.x0 + p.ox; z = p.z0 + p.oz; if (foge) amp = 1.5; p.amp = (p.amp ?? 0) + (amp - (p.amp ?? 0)) * Math.min(1, dt * 8); p.fase += dt * (p.vel || foge ? (4.2 + amp * 2.6) / p.alt : .4); if (p.fase > 628.3185) p.fase -= 628.3185;
    p.onde[0] = x; p.onde[1] = p.y; p.onde[2] = z; p.onde[3] = p.rumo; p.anda[0] = p.fase; p.anda[1] = p.amp; duas[p.saia].poe(p);
  }
  for (const d of duas) d.fecha();
}
