/* Marcas de pneu e som procedural (WebAudio). */
import * as THREE from 'three';
import { state } from './estado.js';
import { mundo } from './mundo.js';
import { camera, params, scene, shotMode } from './nucleo.js';
import { car } from './carro.js';

const skidGeo = new THREE.PlaneGeometry(0.34, 0.9);
skidGeo.rotateX(-Math.PI / 2);
export const skids = [];
for (let i = 0; i < 160; i++) {
  const mat = new THREE.MeshBasicMaterial({ color: 0x05070c, transparent: true, opacity: 0, depthWrite: false });
  const mesh = new THREE.Mesh(skidGeo, mat);
  mesh.visible = false;
  scene.add(mesh);
  skids.push({ mesh, life: 0 });
}
mundo.skidTimer = 0;
export function addSkid(x, z, heading) {
  const s = skids.find((sk) => sk.life <= 0);
  if (!s) return;
  s.life = 1;
  s.mesh.visible = true;
  s.mesh.position.set(x, 0.04, z);
  s.mesh.rotation.y = heading;
  s.mesh.material.opacity = 0.5;
}

export const audio = { ctx: null, muted: false, engine: null, screech: null, noiseBuf: null };
export function initAudio() {
  if (audio.ctx) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    audio.ctx = ctx;
    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    const osc2 = ctx.createOscillator();
    osc2.type = 'square';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 700;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc1.start();
    osc2.start();
    audio.engine = { osc1, osc2, filter, gain };
    const len = Math.floor(ctx.sampleRate * 1.2);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    audio.noiseBuf = buffer;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2600;
    bp.Q.value = 1.1;
    const sGain = ctx.createGain();
    sGain.gain.value = 0;
    src.connect(bp);
    bp.connect(sGain);
    sGain.connect(ctx.destination);
    src.start();
    audio.screech = { src, bp, gain: sGain };
  } catch (e) {
    audio.ctx = null;
  }
}
export function updateAudio(dt, drifting) {
  if (!audio.ctx) return;
  const sp = Math.abs(state.speed);
  const on = state.started && !audio.muted;
  const rpm = 52 + sp * 8.5;
  audio.engine.osc1.frequency.value = rpm;
  audio.engine.osc2.frequency.value = rpm * 0.5;
  audio.engine.filter.frequency.value = 420 + sp * 70;
  const targetGain = on ? 0.035 + Math.min(0.05, sp * 0.0022) : 0;
  audio.engine.gain.gain.value += (targetGain - audio.engine.gain.gain.value) * Math.min(1, dt * 6);
  const screechTarget = on && drifting ? 0.045 : 0;
  audio.screech.gain.gain.value += (screechTarget - audio.screech.gain.gain.value) * Math.min(1, dt * 8);
}

export function tone(freq, dur, opts = {}) {
  if (!audio.ctx || audio.muted) return;
  const type = opts.type || 'square';
  const gain = opts.gain || 0.06;
  const freqEnd = opts.freqEnd || 0;
  const delay = opts.delay || 0;
  const ctx = audio.ctx;
  const t0 = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g);
  g.connect(ctx.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}
mundo.tone = tone;

export function thud() {
  if (!audio.ctx || audio.muted || !audio.noiseBuf) return;
  const ctx = audio.ctx;
  const t0 = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = audio.noiseBuf;
  const flt = ctx.createBiquadFilter();
  flt.type = 'lowpass';
  flt.frequency.value = 420;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.3, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.3);
  src.connect(flt);
  flt.connect(g);
  g.connect(ctx.destination);
  src.start(t0, Math.random());
  src.stop(t0 + 0.32);
}
mundo.thud = thud;

export function visitChime() {
  tone(660, 0.12, { type: 'triangle', gain: 0.07 });
  tone(990, 0.18, { type: 'triangle', gain: 0.07, delay: 0.1 });
}
mundo.visitChime = visitChime;
export function pickupBlip() { tone(560, 0.14, { freqEnd: 1120, gain: 0.06 }); }
export function comboBlip(combo) { tone(480 + combo * 90, 0.07, { gain: 0.05 }); }

car.position.set(0, 0, -34);
car.rotation.y = 0;

if (shotMode) {
  state.started = true;
  state.startTime = performance.now();
  const carParam = params.get('car');
  if (carParam) {
    const [cx, cz] = carParam.split(',').map(Number);
    car.position.set(cx, 0, cz);
  }
  const hParam = params.get('h');
  if (hParam !== null) {
    state.heading = Number(hParam);
    car.rotation.y = state.heading;
  }
  const camParam = params.get('cam');
  const lookParam = params.get('look');
  if (camParam) camera.position.set(...camParam.split(',').map(Number));
  if (lookParam) camera.lookAt(...lookParam.split(',').map(Number));
  document.getElementById('start').classList.add('hide');
}
