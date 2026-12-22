/* Todo o som é sintetizado na hora: motor, vento, pneus e uma trilha original
   (synthwave, 112 BPM, lá menor). Nenhum arquivo de áudio. */
let ctx = null, mestre, bEfe, bMus, mot, ven, onda, pneu, ruido, relogio = 0, mudo = false;
const cam = {}; let nivel = 0, passoN = 0, prox = 0;
const BPM = 112, SEMI = 60 / BPM / 4, hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

const ganho = (v, para) => { const g = ctx.createGain(); g.gain.value = v; g.connect(para); return g; };
const filtro = (t, f, q, para) => { const b = ctx.createBiquadFilter(); b.type = t; b.frequency.value = f; b.Q.value = q; b.connect(para); return b; };
const osc = (t, f, para) => { const o = ctx.createOscillator(); o.type = t; o.frequency.value = f; o.connect(para); o.start(); return o; };
const sopro = (para, laco = true) => { const s = ctx.createBufferSource(); s.buffer = ruido; s.loop = laco; s.connect(para); s.start(ctx.currentTime, Math.random()); return s; };
const vai = (p, v, t = .05) => p.setTargetAtTime(v, ctx.currentTime, t);

export function inicia(outro) {
  if (ctx) { ctx.resume?.(); return; }
  ctx = outro ?? new AudioContext();
  ruido = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = ruido.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  mestre = ganho(mudo ? 0 : .8, ctx.destination); const cp = ctx.createDynamicsCompressor(); cp.threshold.value = -16; cp.ratio.value = 5; cp.connect(mestre);
  bEfe = ganho(.4, cp); bMus = ganho(.34, cp);
  { // motor: três osciladores, distorção leve e filtro que abre com o giro
    const g = ganho(0, cp), lp = filtro('lowpass', 500, 1.2, g), ws = ctx.createWaveShaper(); ws.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 2.4)); ws.connect(lp);
    const tr = ganho(.8, ws), a = osc('sawtooth', 60, ganho(.4, tr)), b = osc('square', 30, ganho(.3, tr)), c = osc('sawtooth', 90, ganho(.17, tr)); c.detune.value = 9;
    const lfo = osc('sine', 15, ganho(.24, tr.gain)), ad = ganho(0, g); sopro(filtro('bandpass', 900, .8, ad)); const as = ganho(0, g), ap = osc('sine', 900, as);
    mot = { g, lp, a, b, c, lfo, ad, as, ap };
  }
  { const g = ganho(0, bEfe), f = filtro('bandpass', 400, .6, g); sopro(f); ven = { g, f }; }
  { const g = ganho(0, bEfe), f = filtro('lowpass', 700, .3, g); sopro(f); onda = { g, f }; }
  { const g = ganho(0, bEfe), f = filtro('bandpass', 1050, 5, g), t = ganho(.05, g); sopro(f); osc('triangle', 760, t); osc('sine', 5.3, ganho(170, f.frequency)); pneu = { g }; }
  for (const n of ['pad', 'baixo', 'arp', 'solo', 'bumbo', 'caixa', 'prato']) cam[n] = ganho(0, bMus);
  const l = ctx.createDelay(1), r = ctx.createDelay(1), pl = ctx.createStereoPanner(), pr = ctx.createStereoPanner(), fb = ctx.createGain(); fb.gain.value = .36; pl.pan.value = -.7; pr.pan.value = .7; l.delayTime.value = SEMI * 3; r.delayTime.value = SEMI * 3;
  cam.eco = ganho(.42, l); l.connect(pl).connect(bMus); l.connect(r); r.connect(pr).connect(bMus); r.connect(fb).connect(l);
  cam.duck = ganho(1, bMus); cam.pad.disconnect(); cam.pad.connect(cam.duck); cam.baixo.disconnect(); cam.baixo.connect(cam.duck); cam.solo.connect(cam.eco); cam.arp.connect(cam.eco);
  prox = ctx.currentTime + .08; musica(nivel);
  if (!outro) relogio = setInterval(() => { if (prox < ctx.currentTime) prox = ctx.currentTime + .03; agenda(ctx.currentTime + .16); }, 30);
}
export function silencia(v) { mudo = v; if (ctx) vai(mestre.gain, v ? 0 : .8, .04); }
export const calado = () => mudo;

let marcha = 0;
export function motor(v01, acel, boost, ligado = 1) {
  if (!ctx) return;
  // seis marchas: o giro sobe e cai a cada troca
  const m = [0, .13, .27, .43, .61, .8, 1.35]; let i = 0; while (i < 5 && v01 > m[i + 1]) i++; if (i !== marcha) marcha = i;
  const g = Math.min(1, .3 + .7 * (v01 - m[i] * .82) / (m[i + 1] - m[i] * .82)), f = 48 + g * 128;
  vai(mot.a.frequency, f); vai(mot.b.frequency, f / 2); vai(mot.c.frequency, f * 1.5); vai(mot.lfo.frequency, f / 4);
  vai(mot.lp.frequency, 260 + g * 1500 + acel * 1300 * g); vai(mot.g.gain, ligado * (.075 + acel * .075 + g * .03)); vai(mot.ad.gain, ligado * acel * g * .3);
  vai(mot.as.gain, boost ? .16 : 0, .1); vai(mot.ap.frequency, boost ? 1900 : 900, .35);
}
export function vento(v) { if (ctx) { vai(ven.g.gain, v * v * .55); vai(ven.f.frequency, 260 + v * 900); } }
export function mar(v) { if (ctx) { vai(onda.g.gain, v * v * .8, .25); vai(onda.f.frequency, 350 + v * 1100, .25); } }
export function canta(v) { if (ctx) vai(pneu.g.gain, v * .5, .04); }

function nota(tipo, f, t, dur, vol, para, { at = .005, corte = 0, fim = 0, det = 0 } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain(); o.type = tipo; o.frequency.value = f; o.detune.value = det;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + at); g.gain.setValueAtTime(vol, t + Math.max(at, dur * .55)); g.gain.linearRampToValueAtTime(0, t + dur);
  let u = g; if (corte) { u = ctx.createBiquadFilter(); u.type = 'lowpass'; u.Q.value = 3; u.frequency.setValueAtTime(corte, t); u.frequency.exponentialRampToValueAtTime(fim || corte, t + dur); u.connect(g); }
  o.connect(u); g.connect(para); o.start(t); o.stop(t + dur + .02); o.onended = () => { g.disconnect(); u.disconnect(); }; return o;
}
function chiado(t, dur, vol, tipo, f, para) { const s = ctx.createBufferSource(), g = ctx.createGain(), b = ctx.createBiquadFilter(); s.buffer = ruido; b.type = tipo; b.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(b).connect(g).connect(para); s.start(t, Math.random()); s.stop(t + dur); s.onended = () => { g.disconnect(); b.disconnect(); }; }
export function bipe(f, dur) { if (ctx) nota('triangle', f, ctx.currentTime, dur, .5, bEfe); }
export function pancada(f) { if (!ctx) return; const t = ctx.currentTime; chiado(t, .22, f * .9, 'lowpass', 900, bEfe); const o = nota('sine', 120, t, .28, f * .8, bEfe); o.frequency.exponentialRampToValueAtTime(42, t + .22); }
export function sino() { if (ctx) [76, 81, 88].forEach((m, i) => nota('triangle', hz(m), ctx.currentTime + i * .075, .42, .28, bEfe)); }

/* --- trilha --- */
const ACO = [[45, 52, 57, 60, 64], [41, 48, 57, 60, 65], [48, 55, 60, 64, 67], [43, 50, 59, 62, 67], [45, 52, 57, 60, 64], [41, 48, 57, 60, 65], [38, 50, 57, 62, 65], [40, 52, 56, 59, 64]];
const ARP = [0, 2, 4, 3, 2, 4, 3, 1], MEL = [ // [passo em semicolcheias, nota, duração]
  [0, 76, 6], [6, 74, 2], [8, 72, 4], [12, 69, 4], [16, 72, 6], [22, 74, 2], [24, 76, 8], [32, 77, 6], [38, 76, 2], [40, 72, 4], [44, 69, 4], [48, 72, 12],
  [64, 79, 6], [70, 76, 2], [72, 74, 4], [76, 72, 4], [80, 74, 6], [86, 76, 2], [88, 79, 8], [96, 74, 6], [102, 71, 2], [104, 74, 4], [108, 79, 4], [112, 78, 4], [116, 79, 10],
  [128, 81, 8], [136, 79, 4], [140, 76, 4], [144, 72, 6], [150, 74, 2], [152, 76, 8], [160, 77, 6], [166, 76, 2], [168, 72, 4], [172, 69, 4], [176, 72, 8], [184, 69, 6],
  [192, 74, 6], [198, 77, 2], [200, 81, 8], [208, 79, 4], [212, 77, 4], [216, 74, 8], [224, 76, 6], [230, 80, 2], [232, 83, 8], [240, 80, 6], [246, 76, 8]];
const mel = new Map(MEL.map((m) => [m[0], m]));
export function agenda(ate) {
  while (prox < ate) {
    const n = passoN % 256, t = prox, c = ACO[(n / 32) | 0], b = n % 16, brilho = nivel > 2 ? 1.6 : 1;
    if (n % 32 === 0) for (const m of c.slice(1)) for (const d of [-8, 8]) nota('sawtooth', hz(m), t, SEMI * 33, .055, cam.pad, { at: .5, corte: 500 * brilho, fim: 1100 * brilho, det: d });
    if (b % 2 === 0) nota('sawtooth', hz(c[0] - (b % 8 === 6 ? 0 : 12)), t, SEMI * 1.8, .3, cam.baixo, { corte: 900 * brilho, fim: 170 });
    if (nivel !== 1 || n % 2 === 0) nota('square', hz(c[ARP[(nivel === 1 ? n >> 1 : n) % 8]] + 12), t, SEMI * .9, .06, cam.arp, { corte: 2600 * brilho, fim: 700 });
    const m = mel.get(n); if (m) { const o = nota('sawtooth', hz(m[1]), t, SEMI * m[2], .1, cam.solo, { at: .02, corte: 2400 * brilho, fim: 1500 }); nota('triangle', hz(m[1]), t, SEMI * m[2], .14, cam.solo, { at: .02 }); o.detune.setValueAtTime(-35, t); o.detune.linearRampToValueAtTime(0, t + .06); }
    if (b % 4 === 0) { const o = nota('sine', 150, t, .24, .85, cam.bumbo); o.frequency.exponentialRampToValueAtTime(44, t + .13); if (nivel > 1) { cam.duck.gain.setValueAtTime(.35, t); cam.duck.gain.linearRampToValueAtTime(1, t + SEMI * 3); } }
    if (b === 4 || b === 12) { chiado(t, .2, .5, 'highpass', 1300, cam.caixa); nota('triangle', 190, t, .1, .35, cam.caixa); }
    if (b % 4 === 2 || (nivel > 2 && b % 2)) chiado(t, b % 4 === 2 ? .09 : .035, .22, 'highpass', 7800, cam.prato);
    prox += SEMI; passoN++;
  }
}
const MIX = [[0, 0, 0, 0, 0, 0, 0], [.9, 0, .8, 0, 0, 0, 0], [.7, .8, .6, .75, .75, .55, .5], [.75, .85, .8, 1, .8, .65, .8]];
export function musica(n) { nivel = n; if (ctx) ['pad', 'baixo', 'arp', 'solo', 'bumbo', 'caixa', 'prato'].forEach((k, i) => vai(cam[k].gain, MIX[n][i], .5)); }
