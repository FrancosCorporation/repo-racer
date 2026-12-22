/* Parametros da URL, renderer, cena, camera e ambiente refletido. */
import * as THREE from 'three';

let seed = 20260921;
export const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const params = new URLSearchParams(location.search);
export const shotMode = params.has('shot');
export const LOW_END = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || window.matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency || 4) <= 4;
/* movimento reduzido (SO/navegador): zera shake de camera, roll do laco, FOV
   pulsante, bob da seta GPS e pulso dos pads — o jogo segue 100% jogavel */
export const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, LOW_END ? 1.25 : 1.8));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.appendChild(renderer.domElement);

export const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0a1226, 0.0042);

export const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 900);
camera.position.set(24, 16, 60);

const pmrem = new THREE.PMREMGenerator(renderer);
// ambiente de CIDADE noturna procedural: ceu em gradiente + blocos emissivos
// coloridos ao redor — metal, vidro e clearcoat do carro refletem a cidade
export function makeRadialTexture(inner, mid, outer) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.5, mid);
  grad.addColorStop(1, outer);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCityEnv() {
  const env = new THREE.Scene();
  const c = document.createElement('canvas');
  c.width = 16; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#0d1f4c');
  grad.addColorStop(0.55, '#16306b');
  grad.addColorStop(0.82, '#3b1d5e');
  grad.addColorStop(1, '#0c0a18');
  g.fillStyle = grad;
  g.fillRect(0, 0, 16, 256);
  const skyTex = new THREE.CanvasTexture(c);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  env.add(new THREE.Mesh(new THREE.SphereGeometry(60, 16, 12), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide })));
  const boxMats = [0x00e5ff, 0xff2d95, 0xffd54f, 0x7c4dff].map((cc) => new THREE.MeshBasicMaterial({ color: cc }));
  for (let i = 0; i < 26; i++) {
    const h = 6 + (i % 5) * 4;
    const b = new THREE.Mesh(new THREE.BoxGeometry(2 + (i % 3), h, 2 + (i % 4)), boxMats[i % 4]);
    const a = (i / 26) * Math.PI * 2;
    const rr = 18 + (i % 7) * 3.5;
    b.position.set(Math.cos(a) * rr, h / 2 - 6, Math.sin(a) * rr);
    env.add(b);
  }
  const moon = new THREE.Mesh(new THREE.SphereGeometry(4, 12, 12), new THREE.MeshBasicMaterial({ color: 0xbfd8ff }));
  moon.position.set(-22, 32, -26);
  env.add(moon);
  return env;
}
scene.environment = pmrem.fromScene(makeCityEnv(), 0.04).texture;

scene.add(new THREE.HemisphereLight(0x88aaff, 0x080820, 0.7));

/* --- ceu real: cúpula em gradiente + 1300 estrelas + lua ---
   Custo zero por frame (MeshBasicMaterial, sem luz, sem sombra) e muda
   completamente a leitura da cena contra o bloom. */
{
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 16; skyCanvas.height = 512;
  const skyCtx = skyCanvas.getContext('2d');
  const skyGrad = skyCtx.createLinearGradient(0, 0, 0, 512);
  skyGrad.addColorStop(0, '#060a18');
  skyGrad.addColorStop(0.45, '#101d3f');
  skyGrad.addColorStop(0.75, '#2a1a52');
  skyGrad.addColorStop(0.92, '#54205e');
  skyGrad.addColorStop(1, '#1a0f2e');
  skyCtx.fillStyle = skyGrad;
  skyCtx.fillRect(0, 0, 16, 512);
  const skyTex = new THREE.CanvasTexture(skyCanvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(820, 24, 16),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false })
  );
  skyDome.renderOrder = -10;
  scene.add(skyDome);

  const starGeo = new THREE.BufferGeometry();
  const starCount = 1300;
  const pos = new Float32Array(starCount * 3);
  const siz = new Float32Array(starCount);
  for (let i = 0; i < starCount; i++) {
    const a = rand() * Math.PI * 2;
    const el = Math.random ? 0.06 + rand() * 1.35 : 0.5;
    const rr = 760;
    pos[i * 3] = Math.cos(a) * Math.cos(el) * rr;
    pos[i * 3 + 1] = Math.sin(el) * rr;
    pos[i * 3 + 2] = Math.sin(a) * Math.cos(el) * rr;
    siz[i] = 1.1 + rand() * 2.4;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  starGeo.setAttribute('size', new THREE.BufferAttribute(siz, 1));
  const starMat = new THREE.PointsMaterial({
    color: 0xcfe0ff, size: 2.2, sizeAttenuation: true,
    transparent: true, opacity: 0.85, fog: false, depthWrite: false
  });
  scene.add(new THREE.Points(starGeo, starMat));

  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(26, 24, 24),
    new THREE.MeshBasicMaterial({ color: 0xe8f1ff, fog: false })
  );
  moon.position.set(-420, 340, -520);
  scene.add(moon);
  const haloTex = makeRadialTexture('rgba(230,240,255,0.9)', 'rgba(160,200,255,0.45)', 'rgba(80,120,255,0)');
  const moonHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: haloTex, transparent: true, opacity: 0.5,
    depthWrite: false, toneMapped: false, fog: false
  }));
  moonHalo.scale.set(190, 190, 1);
  moonHalo.position.copy(moon.position);
  scene.add(moonHalo);
}
