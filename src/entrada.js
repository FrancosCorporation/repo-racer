/* Teclado, controle e toque reduzidos a um só estado. */
import { TOQUE } from './config.js';
export const E = { dir: 0, acel: 0, freio: 0, drift: false, nitro: false };
export const teclas = new Set(), aoApertar = [];
const usa = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
addEventListener('keydown', (e) => {
  if (e.target.closest?.('button,a,input') && (e.code === 'Space' || e.code === 'Enter')) return;
  if (usa.includes(e.code)) e.preventDefault();
  if (!e.repeat) for (const f of aoApertar) f(e.code);
  teclas.add(e.code);
});
addEventListener('keyup', (e) => teclas.delete(e.code)); addEventListener('blur', () => teclas.clear());
const T = (...c) => c.some((k) => teclas.has(k)) ? 1 : 0;
export const dedo = { gas: 0, solto: false, dir: 0, drift: false, nitro: false, freio: 0 };
export function ligaToque(el) {
  const vira = el.querySelector('.vira'); let id = null, x0 = 0;
  vira.addEventListener('pointerdown', (e) => { id = e.pointerId; x0 = e.clientX; vira.setPointerCapture(id); });
  vira.addEventListener('pointermove', (e) => { if (e.pointerId === id) dedo.dir = Math.max(-1, Math.min(1, (e.clientX - x0) / 55)); });
  for (const n of ['pointerup', 'pointercancel']) vira.addEventListener(n, () => { id = null; dedo.dir = 0; });
  for (const b of el.querySelectorAll('[data-t]')) { const k = b.dataset.t; b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); dedo[k] = true; }); for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, () => { dedo[k] = false; }); }
}
let antes = [];
export function leEntrada() {
  let d = T('ArrowRight', 'KeyD') - T('ArrowLeft', 'KeyA'), a = T('ArrowUp', 'KeyW'), f = T('ArrowDown', 'KeyS'), dr = !!T('Space'), n = !!T('ShiftLeft', 'ShiftRight', 'KeyX');
  if (TOQUE) { d = d || dedo.dir; a = dedo.freio ? 0 : dedo.solto ? dedo.gas : 1; f = f || +dedo.freio; dr ||= dedo.drift; n ||= dedo.nitro; }
  for (const g of navigator.getGamepads?.() ?? []) if (g?.connected) {
    const b = g.buttons.map((x) => x.value > .3), x = g.axes[0] ?? 0; if (Math.abs(x) > .12) d = Math.sign(x) * Math.pow(Math.abs(x), 1.4); if (b[14]) d = -1; if (b[15]) d = 1;
    a = Math.max(a, g.buttons[7]?.value ?? 0, b[0] ? 1 : 0); f = Math.max(f, g.buttons[6]?.value ?? 0); dr ||= b[1] || b[5]; n ||= b[2] || b[4];
    if (b[9] && !antes[9]) for (const h of aoApertar) h('Enter'); if (b[12] && !antes[12]) for (const h of aoApertar) h('KeyE'); if (b[3] && !antes[3]) for (const h of aoApertar) h('KeyC'); antes = b;
  }
  E.dir = d; E.acel = a; E.freio = f; E.drift = dr; E.nitro = n;
}
