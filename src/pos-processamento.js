/* Bloom, correcao de cor, antialias e qualidade adaptativa. */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { LOW_END, camera, renderer, scene } from './nucleo.js';
import { headlightCone } from './carro.js';
import { toast } from './hud.js';

export const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
export const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), LOW_END ? 0.6 : 0.85, LOW_END ? 0.48 : 0.65, LOW_END ? 0.7 : 0.9);
composer.addPass(bloom);
// vinheta + aberracao cromatica sutil + leve saturacao: acabamento synthwave
// barato (1 quad, 5 samples) — em LOW_END vira so vinheta
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVignette: { value: LOW_END ? 0.32 : 0.42 },
    uCA: { value: LOW_END ? 0 : 1 },
    uSat: { value: LOW_END ? 0 : 1 },
    uTime: { value: 0 },
    uSpeed: { value: 0 }
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uVignette;
    uniform float uCA;
    uniform float uSat;
    uniform float uTime;
    uniform float uSpeed;
    varying vec2 vUv;
    void main() {
      vec2 c = vUv - 0.5;
      float d = dot(c, c);
      vec3 col;
      if (uCA > 0.5) {
        float off = d * 0.012;
        col.r = texture2D(tDiffuse, vUv + c * off).r;
        col.g = texture2D(tDiffuse, vUv).g;
        col.b = texture2D(tDiffuse, vUv - c * off).b;
        float l = dot(col, vec3(0.299, 0.587, 0.114));
        col = mix(vec3(l), col, 1.12);
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }
      // borrao radial de velocidade, so nas bordas
      if (uSpeed > 0.02) {
        vec3 soma = col;
        for (int i = 1; i <= 5; i++) soma += texture2D(tDiffuse, vUv - c * d * uSpeed * 0.028 * float(i)).rgb;
        col = mix(col, soma / 6.0, smoothstep(0.03, 0.22, d));
      }
      // teal and orange: sombras frias, altas luzes quentes
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col *= mix(vec3(0.86, 1.02, 1.16), vec3(1.10, 1.0, 0.90), smoothstep(0.02, 0.65, lum));
      float grao = fract(sin(dot(vUv * 913.0 + uTime, vec2(12.9898, 78.233))) * 43758.5453);
      col *= 1.0 + (grao - 0.5) * 0.09;
      col *= 1.0 - d * uVignette * 2.0;
      gl_FragColor = vec4(col, 1.0);
    }`
};
export const gradePass = new ShaderPass(GradeShader);
composer.addPass(gradePass);
/* Antialiasing do pos-processamento: o composer renderiza em render targets sem
   MSAA, entao as bordas ficam serrilhadas sem este passe. Em LOW_END fica de
   fora (custo) — por isso o `let smaa` de escopo de modulo usado no resize. */
export let smaa = null;
if (!LOW_END) {
  try {
    smaa = new SMAAPass(window.innerWidth, window.innerHeight);
    composer.addPass(smaa);
  } catch (e) {
    smaa = null; // driver/extensao sem suporte: segue sem AA
  }
}
composer.addPass(new OutputPass());

/* B3: qualidade adaptativa — frame pesado (>24ms) por ~2s desce um degrau
   (SMAA -> pixel ratio -> bloom+cone); sobrou quadro por 6s, sobe de volta.
   Um degrau por vez, com toast: acaba com o "lag" mesmo em GPU fraca. */
export let qLevel = 0, qHeavyT = 0, qLightT = 0, qToastT = 0;
function applyQuality() {
  if (smaa) smaa.enabled = qLevel === 0;
  const wantPR = qLevel >= 2 ? 1 : Math.min(window.devicePixelRatio, LOW_END ? 1.25 : 1.8);
  renderer.setPixelRatio(wantPR);
  composer.setPixelRatio(wantPR);
  composer.setSize(window.innerWidth, window.innerHeight);
  bloom.strength = qLevel >= 2 ? 0.5 : (LOW_END ? 0.6 : 0.72);
  if (headlightCone) headlightCone.visible = qLevel < 2;
}
export function adaptQuality(frameDt) {
  if (frameDt > 0.024) { qHeavyT += frameDt; qLightT = 0; }
  else if (frameDt < 0.015) { qLightT += frameDt; qHeavyT = 0; }
  else { qHeavyT = Math.max(0, qHeavyT - frameDt); }
  const now = performance.now();
  if (qHeavyT > 2 && qLevel < 2) {
    qLevel++; qHeavyT = 0;
    applyQuality();
    if (now - qToastT > 8000) { qToastT = now; toast('QUALIDADE AJUSTADA', '#7ef0ff'); }
  } else if (qLightT > 6 && qLevel > 0) {
    qLevel--; qLightT = 0;
    applyQuality();
  }
}
