/* Garagem: um estúdio fotográfico à parte, com luz própria. O carro sempre
   cabe inteiro na área que a interface deixa livre, em qualquer tela. */
import * as THREE from 'three/webgpu';
import { vec3, vec4, float, uniform, mix, smoothstep, length, positionWorld, positionLocal, normalize, abs, screenUV } from 'three/tsl';
import { renderer } from './luz.js';
import { criaCarro } from './carro.js';

export const estudio = new THREE.Scene(), lente = new THREE.PerspectiveCamera(30, 1, .1, 200);
const fundo = uniform(new THREE.Color(0x27333d)), palco = new THREE.Group(); estudio.add(palco);
{
  const m = new THREE.MeshStandardNodeMaterial({ roughness: .32, metalness: 0, fog: false }), d = length(positionWorld.xz);
  m.colorNode = vec4(fundo.mul(float(1).sub(smoothstep(2, 15, d))), 1); m.emissiveNode = fundo.mul(smoothstep(2, 15, d)).mul(.62); m.envMapIntensity = .25; m.transparent = true; m.opacityNode = smoothstep(17, 6, d);
  const chao = new THREE.Mesh(new THREE.CircleGeometry(40, 64).rotateX(-Math.PI / 2), m); chao.receiveShadow = true; estudio.add(chao);
  const mp = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false }), h = normalize(positionLocal).y;
  mp.colorNode = vec4(fundo.mul(mix(float(.62), float(.05), smoothstep(-.01, .5, h))), 1); estudio.add(new THREE.Mesh(new THREE.SphereGeometry(60, 32, 24), mp));
  const chave = new THREE.DirectionalLight(0xfff1de, 3.2); chave.position.set(5, 8, 6); chave.castShadow = true; chave.shadow.mapSize.setScalar(1024); Object.assign(chave.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 20 }); chave.shadow.radius = 6; chave.shadow.bias = -.0005; chave.shadow.normalBias = .02;
  const borda = new THREE.DirectionalLight(0x9fc4ff, 1.6); borda.position.set(-6, 4, -7); estudio.add(chave, borda, new THREE.HemisphereLight(0xdfe8f2, 0x3a342e, .7));
}
/* reflexos de estúdio: painéis de luz compridos sobre fundo escuro */
export function iniciaEstudio() {
  const c = new THREE.Scene(); c.add(new THREE.Mesh(new THREE.SphereGeometry(30, 24, 16), new THREE.MeshBasicMaterial({ color: 0x232930, side: THREE.BackSide })));
  const luz = (w, h, x, y, z, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k * .97, k * .92), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); c.add(m); };
  luz(16, 2.4, 0, 9, 3.4, 7); luz(16, 1.4, 0, 9, -3.4, 5); luz(2.2, 7, 11, 4, 3, 5); luz(2.2, 7, -11, 4, 4, 4); luz(12, 1.2, 0, 3.4, 13, 3); luz(12, 1, 0, 3, -13, 2.4);
  const p = new THREE.PMREMGenerator(renderer); estudio.environment = p.fromScene(c, .02, .1, 100, { size: 256 }).texture;
}
let atual = null, giro = .62, vel = 0, pega = null, chaveAtual = '';
export function mostraCarro(car, cor) {
  const k = car.modelo; if (k !== chaveAtual) { if (atual) { palco.remove(atual.g); atual.solta(); } atual = criaCarro(cor, k, true); palco.add(atual.g); chaveAtual = k; giro = .62; vel = 0; }
  atual.tinta.color.set(cor); const h = {}; atual.tinta.color.getHSL(h); fundo.value.setHSL((h.h + .52) % 1, h.s < .12 ? .22 : .30, h.l > .5 ? .09 : .13);
}
const tela = renderer.domElement;
tela.addEventListener('pointerdown', (e) => { pega = e.clientX; }); addEventListener('pointermove', (e) => { if (pega !== null) { vel = (e.clientX - pega) * .009; giro += vel; pega = e.clientX; } }); addEventListener('pointerup', () => { pega = null; });
/* livre = retângulo da tela, em pixels, onde o carro aparece */
export function animaEstudio(dt, livre) {
  if (pega === null) { vel += (-.0032 - vel) * Math.min(1, dt * 2.5); giro += vel * dt * 60; } palco.rotation.y = giro; atual?.anima(0, 0, .35, 0);
  const W = innerWidth, H = innerHeight, tg = Math.tan(lente.fov * Math.PI / 360), alvoL = 4.75, alvoA = 1.9; // o que precisa caber, em metros
  const porPx = Math.max(alvoL / (livre.w * .94), alvoA / (livre.h * .8)), dist = porPx * H / (2 * tg) + .9;
  lente.aspect = W / H; lente.position.set(0, .62 + dist * .17, dist); lente.lookAt(0, .56, 0);
  lente.setViewOffset(W, H, W / 2 - (livre.x + livre.w / 2), H / 2 - (livre.y + livre.h / 2), W, H); lente.updateProjectionMatrix();
}
