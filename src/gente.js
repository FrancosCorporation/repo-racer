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
  const perna = step(.5, m.y).mul(step(m.y, 1.5)), braco = step(1.5, m.y), fase = anda.x.add(m.z.mul(1.5708)), amp = anda.y, festa = max(anda.z, 0), tomba = max(anda.z.negate(), 0).mul(.55);
  const gira = (v, a) => { const c = cos(a), s = sin(a); return vec3(v.x, v.y.mul(c).sub(v.z.mul(s)), v.y.mul(s).add(v.z.mul(c))); };
  // joelho dobra quando a perna vem para a frente; cotovelo fica sempre um pouco dobrado
  const alto = mix(float(.9), float(1.38), braco), meio = mix(float(.5), float(1.13), braco), vivo = max(perna, braco);
  const pesc = sin(time.mul(1.3).add(anda.x.mul(3)).add(m.z)).mul(.06), aceno = sin(time.mul(6.5).add(ca.w.mul(40)).add(m.z.mul(.6))).mul(.35).add(2.55);
  const baixo = perna.mul(max(cos(fase), 0).mul(amp).mul(1.0)).sub(braco.mul(mix(amp.mul(.55).add(.18), float(.25), festa))).mul(m.w);
  const cima = perna.mul(sin(fase).mul(amp).mul(.5)).add(braco.mul(mix(sin(fase).mul(amp).mul(.5).add(pesc), aceno, festa))).negate();
  const dobra = (v, desl) => { const a = vec3(0, meio, 0).mul(desl), b = vec3(0, alto, 0).mul(desl); return mix(v, gira(gira(v.sub(a), baixo).add(a).sub(b), cima).add(b), vivo); };
  const pulo = abs(cos(anda.x)).mul(amp).mul(.03).add(max(sin(time.mul(7).add(ca.w.mul(60))), 0).mul(festa).mul(.12));
  const c = cos(onde.w), s = sin(onde.w), tomb = (v, d) => { const q = gira(v, tomba); return q.add(vec3(0, tomba.mul(.1 * d), 0)); }, virar = (v) => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)));
  tecido.positionNode = virar(tomb(dobra(positionLocal, 1).add(vec3(0, pulo, 0)).mul(anda.w), 1)).add(onde.xyz);
  tecido.normalNode = normalize(transformNormalToView(varying(virar(tomb(dobra(normalLocal, 0), 0)))));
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
export function criaGente(lista, y, r, parede, chao) {
  barra = parede; piso = chao; for (const p of lista) { Object.assign(p, veste(r), { saia: r() < .45 ? 1 : 0, alt: .93 + r() * .12, fase: r() * 6, onde: [0, y, 0, 0], anda: [0, 0, p.festa ?? 0, 1], y: p.y ?? y, est: 0, vx: 0, vz: 0, t: 0, atras: 0, deita: 0, calma: .8 + r() * .5 }); p.anda[3] = p.alt; if (p.hx) p.per = 4 * (p.hx + p.hz - 2 * RAIO) + 2 * Math.PI * RAIO; povo.push(p); }
  duas = [0, 1].map((s) => leva(corpo(s, true), Math.max(1, povo.filter((p) => p.saia === s).length), true)); andaGente(0, null, { x: 0, z: 0 }, 1e4);
}
let piso = null; const ROTA = 0, FOGE = 1, SALTA = 2, OLHA = 3, VOLTA = 4, CX = 2.35, CL = 1.0;
const vira = (a, b, k) => a + Math.max(-k, Math.min(k, Math.atan2(Math.sin(b - a), Math.cos(b - a))));
/* avança a rota; quem parou por causa do carro aperta o passo até recuperar o lugar */
function rota(p, dt, parada) {
  if (p.vel) { const passo = parada ? 0 : p.vel * dt, e = parada ? 0 : Math.min(p.atras, passo * .3); p.atras += (parada ? p.vel * dt : 0) - e; if (p.atras > 30) p.atras = 0; const per = p.per ?? 1e9; p.s = (p.s + (passo + e) * p.dir + per) % per; if (p.lugar) p.lugar(p); else if (p.hx) volta(p, p.s); else { const a = p.s / p.raio; p.x0 = p.cx + Math.cos(a) * p.raio; p.z0 = p.cz + Math.sin(a) * p.raio; p.rumo = Math.atan2(-Math.sin(a) * p.dir, Math.cos(a) * p.dir); } }
}
/* onde o carro vai estar: segue a curva que ele está fazendo. devolve o aperto mais próximo */
const am = { t: 9, lado: 0, dx: 0, dz: 0 };
function ameaca(p, eu, v) {
  am.t = 9; const giro = Math.abs(eu.v) > 1 ? Math.max(-2.4, Math.min(2.4, eu.lat / eu.v)) : 0; let h = Math.atan2(eu.tx, eu.tz), x = eu.x, z = eu.z; const PT = .09;
  for (let k = 0; k <= 12; k++) { const s = Math.sin(h), c = Math.cos(h), dx = p.x - x, dz = p.z - z, f = dx * s + dz * c, l = dx * c - dz * s; if (Math.abs(f) < CX + .5 && Math.abs(l) < CL + .55) { am.t = k * PT; am.lado = l; am.dx = c; am.dz = -s; return true; } h -= giro * PT; x += Math.sin(h) * eu.v * PT; z += Math.cos(h) * eu.v * PT; }
  return false;
}
/* anda até o alvo contornando o carro parado */
const cam2 = [0, 0];
function contorna(p, eu, gx, gz) {
  cam2[0] = gx; cam2[1] = gz; if (!eu) return; const loc = (x, z) => { const a = x - eu.x, b = z - eu.z; return [a * eu.fx + b * eu.fz, a * eu.fz - b * eu.fx]; }, corta = (a, b, f, l) => { let t0 = 0, t1 = 1; for (const [o, d, e] of [[a[0], b[0] - a[0], f], [a[1], b[1] - a[1], l]]) { if (Math.abs(d) < 1e-6) { if (Math.abs(o) > e) return false; continue; } const u = (-e - o) / d, v = (e - o) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); } return t0 < t1; };
  const a = loc(p.x, p.z), b = loc(gx, gz); if (!corta(a, b, CX + .35, CL + .35)) return; let m = 1e9; for (const f of [-1, 1]) for (const l of [-1, 1]) { const c = [f * (CX + .6), l * (CL + .6)], perto = Math.hypot(a[0] - c[0], a[1] - c[1]); if (perto < .25 || corta(a, c, CX + .3, CL + .3)) continue; const d = perto + Math.hypot(b[0] - c[0], b[1] - c[1]); if (d < m) { m = d; cam2[0] = eu.x + eu.fx * c[0] + eu.fz * c[1]; cam2[1] = eu.z + eu.fz * c[0] - eu.fx * c[1]; } }
}
export function andaGente(dt, eu, cam, longe = 150) {
  if (torcida) for (const k of torcida.l) k.m.visible = Math.hypot(torcida.cx - cam.x, torcida.cz - cam.z) < longe * 2; if (!duas) return; for (const d of duas) d.zera();
  const v = eu ? Math.abs(eu.v) : 0;
  for (const p of povo) {
    const solta = p.est !== ROTA; rota(p, dt, solta && (p.est !== VOLTA || Math.hypot(p.x - p.x0, p.z - p.z0) > 7)); if (!solta) { p.x = p.x0; p.z = p.z0; }
    if (Math.hypot(p.x - cam.x, p.z - cam.z) > longe) { p.est = ROTA; p.vx = p.vz = p.deita = 0; p.ang = undefined; continue; }
    let vel = solta ? 0 : p.vel, olha = p.rumo;
    if (dt) {
      const perto = eu && Math.hypot(p.x - eu.x, p.z - eu.z) < 5 + v * 1.2; p.t -= dt;
      if (perto && p.est !== SALTA && p.deita < .3 && v > .8 && ameaca(p, eu, v) && (am.t < p.calma || v < 4)) { // percebeu: escolhe o lado mais livre e corre
        let s = am.lado < 0 ? -1 : 1; const falta = CL + .8 - Math.abs(am.lado); if (p.est === FOGE && p.lado && Math.abs(am.lado) < .7) s = p.lado; else if (barra(p.x + am.dx * s * falta, p.z + am.dz * s * falta) && Math.abs(am.lado) < 1.1) s = -s;
        const novo = p.est !== FOGE; p.est = FOGE; p.lado = s; p.fx = am.dx * s; p.fz = am.dz * s; p.corre = v < 4 ? 1.6 : 4.6; p.t = .35; if (novo) { p.vx = Math.sin(p.ang ?? p.rumo) * p.vel; p.vz = Math.cos(p.ang ?? p.rumo) * p.vel; }
        if (v > 7 && am.t < .3 && falta > .55) { p.est = SALTA; p.t = .9; p.vx = p.fx * 5.8; p.vz = p.fz * 5.8; }
      } else if (perto && p.est === ROTA && v <= .8) { const f = Math.sin(p.rumo), g = Math.cos(p.rumo); contorna(p, eu, p.x + f * 1.6, p.z + g * 1.6); if (cam2[0] !== p.x + f * 1.6 || cam2[1] !== p.z + g * 1.6) { p.est = VOLTA; p.vx = f * p.vel; p.vz = g * p.vel; } }
      if (p.est !== ROTA) {
        let ax = 0, az = 0, forca = 16;
        if (p.est === FOGE) { ax = p.fx * p.corre; az = p.fz * p.corre; if (p.t <= 0) { p.est = OLHA; p.t = .7 + p.calma * .8; } }
        else if (p.est === SALTA) { forca = p.t > .45 ? 0 : 11; if (p.t <= 0) { p.est = OLHA; p.t = 1.4; } }
        else if (p.est === OLHA) { forca = 9; if (p.t <= 0 && !(perto && v > 1.5)) p.est = VOLTA; }
        else { contorna(p, eu, p.x0, p.z0); const dx = cam2[0] - p.x, dz = cam2[1] - p.z, d = Math.hypot(dx, dz), q = Math.min(Math.max(1.35, p.vel * 1.5), d * 5 + p.vel); if (Math.hypot(p.x0 - p.x, p.z0 - p.z) < .035) { p.est = ROTA; p.vx = p.vz = 0; } else { ax = dx / (d || 1) * q; az = dz / (d || 1) * q; } forca = 7; }
        if (p.est === FOGE && Math.sin(p.ang) * ax + Math.cos(p.ang) * az < 0) forca = 5; /* ainda de costas: primeiro vira */ const ex = ax - p.vx, ez = az - p.vz, e = Math.hypot(ex, ez), k = e ? Math.min(1, forca * dt / e) : 0; p.vx += ex * k; p.vz += ez * k; let nx = p.x + p.vx * dt, nz = p.z + p.vz * dt;
        if (barra(nx, nz)) { if (!barra(nx, p.z)) nz = p.z; else if (!barra(p.x, nz)) nx = p.x; else { nx = p.x; nz = p.z; } }
        if (eu) { const dx = nx - eu.x, dz = nz - eu.z, f = dx * eu.fx + dz * eu.fz, l = dx * eu.fz - dz * eu.fx; if (Math.abs(f) < CX + .1 && Math.abs(l) < CL + .2) { const s = l < 0 ? -1 : 1, a = CL + .2 - Math.abs(l), b = CX + .1 - Math.abs(f), g = f < 0 ? -1 : 1; const e = Math.min(Math.min(a, b), Math.max(0, 6.5 * dt - Math.max(0, (a < b ? (p.vx * eu.fz - p.vz * eu.fx) * s : (p.vx * eu.fx + p.vz * eu.fz) * g) * dt))); let x1 = nx, z1 = nz; if (a < b) { x1 += eu.fz * s * e; z1 -= eu.fx * s * e; } else { x1 += eu.fx * g * e; z1 += eu.fz * g * e; } if (v < 14) eu.v *= Math.max(0, 1 - 9 * dt); /* o motorista freia */ if (!barra(x1, z1)) { nx = x1; nz = z1; } if (v > 6 && p.est !== SALTA) { p.est = SALTA; p.t = .9; p.vx = eu.fz * s * 4; p.vz = -eu.fx * s * 4; } } } // encostou: sai no passo de quem corre
        const an = Math.hypot(nx - p.x, nz - p.z), tk = an > 6.5 * dt ? 6.5 * dt / an : 1; p.x += (nx - p.x) * tk; p.z += (nz - p.z) * tk; vel = Math.hypot(p.vx, p.vz); olha = p.est === OLHA && eu ? Math.atan2(eu.x - p.x, eu.z - p.z) : vel > .25 ? Math.atan2(p.vx, p.vz) : p.ang ?? p.rumo; if (p.est === ROTA) olha = p.rumo;
      }
    }
    const alvo = p.est === SALTA ? (p.t > .4 ? 1 : 0) : 0; p.deita += (alvo - p.deita) * Math.min(1, dt * (alvo ? 9 : 4)); if (p.deita < .004) p.deita = 0;
    p.ang = p.ang === undefined ? olha : vira(p.ang, olha, dt * (p.est === SALTA ? 20 : p.est === FOGE ? 14 : 6)); if (p.est === ROTA && Math.abs(Math.sin(p.ang - p.rumo)) < .02) p.ang = p.rumo;
    const y = p.est === ROTA || !piso ? p.y : piso(p.x, p.z) ?? p.y; p.yy = p.yy === undefined || !dt ? y : p.yy + (y - p.yy) * Math.min(1, dt * 14);
    const amp = Math.min(1.5, vel / 1.35); p.amp = (p.amp ?? 0) + (amp - (p.amp ?? 0)) * Math.min(1, dt * 9); p.fase += dt * (vel > .1 ? (2.9 + vel * 2.5) / p.alt : .4); if (p.fase > 628.3185) p.fase -= 628.3185;
    p.onde[0] = p.x; p.onde[1] = p.yy; p.onde[2] = p.z; p.onde[3] = p.ang; p.anda[0] = p.fase; p.anda[1] = p.amp; p.anda[2] = p.deita ? -p.deita : solta ? 0 : p.festa ?? 0; duas[p.saia].poe(p);
  }
  for (const d of duas) d.fecha();
}
