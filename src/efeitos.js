/* Partículas (fumaça, faíscas, chama do nitro, fogos) num único desenho,
   e o acabamento de imagem: brilho, raios de sol, borrão de velocidade e cor. */
import * as THREE from 'three/webgpu';
import { instancedBufferAttribute, positionLocal, cameraViewMatrix, cameraProjectionMatrix, uv, vec2, vec3, vec4, float, uniform, pass, renderOutput, screenUV, mix, smoothstep, length, dot, fract, sin, time, exp, max, clamp, interleavedGradientNoise, screenCoordinate } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { renderer, scene, camera, U } from './luz.js';

const MAX = 420;
const pos = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), cor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
pos.setUsage(THREE.DynamicDrawUsage); cor.setUsage(THREE.DynamicDrawUsage);
const vivos = Array.from({ length: MAX }, () => ({ t: 0 }));
let prox = 0;
{
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const p = instancedBufferAttribute(pos), c = instancedBufferAttribute(cor);
  const v = cameraViewMatrix.mul(vec4(p.xyz, 1));
  m.vertexNode = cameraProjectionMatrix.mul(vec4(v.xy.add(positionLocal.xy.mul(p.w)), v.z, 1));
  const a = smoothstep(0.5, 0.05, length(uv().sub(0.5)));
  // alfa negativo marca partícula de luz (soma) em vez de fumaça (cobre)
  const luz = c.a.lessThan(0), f = a.mul(c.a.abs());
  m.colorNode = c.rgb.mul(f); m.opacityNode = luz.select(float(0), f); m.premultipliedAlpha = true;
  const g = new THREE.InstancedBufferGeometry(); const q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.attributes.position = q.attributes.position; g.attributes.uv = q.attributes.uv; g.instanceCount = MAX;
  const k = new THREE.Mesh(g, m); k.frustumCulled = false; k.renderOrder = 10; scene.add(k);
}
export function solta(x, y, z, vx, vy, vz, vida, tam, cresce, r, g, b, a, grav = 0) {
  const p = vivos[prox]; prox = (prox + 1) % MAX;
  Object.assign(p, { x, y, z, vx, vy, vz, t: vida, vida, tam, cresce, r, g, b, a, grav });
}
export function animaEfeitos(dt) {
  for (let i = 0; i < MAX; i++) {
    const p = vivos[i], j = i * 4; if (p.t <= 0) { pos.array[j + 3] = 0; continue; }
    p.t -= dt; p.vy -= p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const k = Math.max(0, p.t / p.vida);
    pos.array[j] = p.x; pos.array[j + 1] = p.y; pos.array[j + 2] = p.z; pos.array[j + 3] = p.t > 0 ? p.tam + p.cresce * (1 - k) : 0;
    cor.array[j] = p.r; cor.array[j + 1] = p.g; cor.array[j + 2] = p.b; cor.array[j + 3] = p.a * k;
  }
  pos.needsUpdate = cor.needsUpdate = true;
}
const R = Math.random;
export function fumaca(x, y, z, forca) { const l = .25 + .75 * Math.min(1, U.horizonte.value.g * 1.3); solta(x, y, z, (R() - .5) * 2, .5 + R(), (R() - .5) * 2, .7 + R() * .5, .6, 3.2, .75 * l, .7 * l, .68 * l, .3 * forca); }
export function faisca(x, y, z, vx, vz) { for (let i = 0; i < 7; i++) solta(x, y, z, vx + (R() - .5) * 9, 1.5 + R() * 4, vz + (R() - .5) * 9, .35 + R() * .3, .1, -.05, 9, 4.5, 1.2, -1, 14); }
export function chama(x, y, z, vx, vz) { solta(x, y, z, vx, .2, vz, .09, .34 + R() * .16, -.2, 1.6, 3.2, 9, -1); }
export function fogos(x, y, z) { const c = [[9, 3, 1], [2, 6, 9], [9, 7, 2], [9, 2, 5]][R() * 4 | 0]; for (let i = 0; i < 62; i++) { const a = R() * 6.28, b = Math.acos(R() * 2 - 1), v = 15 + R() * 4; solta(x, y, z, Math.cos(a) * Math.sin(b) * v, Math.cos(b) * v, Math.sin(a) * Math.sin(b) * v, 1.3 + R() * .7, 1, -.3, ...c, -.9, 6); } }

/* --- imagem final --- */
export const P = { vel: uniform(0), solUV: uniform(new THREE.Vector2(.5, .5)), raios: uniform(0), escuro: uniform(0) };
let passe = null, pipe = null, usa = -1;
export function montaImagem(nivel) {
  if (nivel === usa) return; usa = nivel;
  pipe?.dispose(); pipe = passe = null;
  if (nivel === 0) return; // sem pós-processamento: desenho direto
  pipe = new THREE.RenderPipeline(renderer); pipe.outputColorTransform = false;
  const cena = passe = pass(scene, camera, { samples: nivel > 1 ? 4 : 0 }), tx = cena.getTextureNode();
  const st = screenUV, d = st.sub(0.5), raio = dot(d, d);
  // borrão de velocidade só nas bordas; o centro fica nítido
  const pulo = d.mul(raio).mul(P.vel).mul(0.042), gr = interleavedGradientNoise(screenCoordinate);
  let c = tx.sample(st).rgb; const n = nivel > 1 ? 6 : 3; for (let i = 1; i <= n; i++) c = c.add(tx.sample(st.sub(pulo.mul(float(i).add(gr)))).rgb); c = c.div(n + 1);
  const b = bloom(tx, 0.34, 0.62, 1.0); c = c.add(b.rgb);
  if (nivel > 1) { // raios: arrasta o brilho a partir do sol
    const bt = b.getTextureNode(), v = P.solUV.sub(st).div(9); let r = vec3(0); for (let i = 0; i < 9; i++) r = r.add(bt.sample(st.add(v.mul(float(i).add(gr)))).rgb.mul(Math.pow(.84, i)));
    c = c.add(r.mul(P.raios).mul(0.16).mul(U.corSol));
  }
  let o = renderOutput(vec4(c, 1), renderer.toneMapping, THREE.SRGBColorSpace).rgb;
  const lum = dot(o, vec3(.299, .587, .114));
  o = mix(vec3(lum), o, 1.08); o = o.mul(mix(vec3(.95, .99, 1.07), vec3(1.04, 1.0, .95), smoothstep(.1, .75, lum)));
  o = mix(o, o.mul(o).mul(float(3).sub(o.mul(2))), 0.14); // contraste suave
  o = o.mul(float(1).sub(raio.mul(.5))).add(gr.sub(.5).mul(.012));
  pipe.outputNode = vec4(o.mul(float(1).sub(P.escuro)), 1);
}
const vs = new THREE.Vector3();
export function desenha(vel, luzDir, cena = scene, cam = camera) {
  if (passe) { passe.scene = cena; passe.camera = cam; }
  P.vel.value = vel;
  vs.copy(luzDir).multiplyScalar(1000).add(camera.position).project(camera);
  const fora = Math.max(Math.abs(vs.x), Math.abs(vs.y)); P.solUV.value.set(vs.x * .5 + .5, .5 - vs.y * .5);
  P.raios.value = cena === scene && vs.z < 1 && U.disco.value > .1 ? Math.max(0, 1.35 - fora) * U.disco.value : 0;
  pipe ? pipe.render() : renderer.render(cena, cam);
}
