/* Luzes, sol com sombra, ceu, estrelas e lua. */
import * as THREE from 'three';
import { LOW_END, rand, scene } from './nucleo.js';

const SHADOW_HALF = 70;
export const sun = new THREE.DirectionalLight(0xffffff, 1.7);
sun.position.set(80, 120, 60);
sun.castShadow = true;
sun.shadow.mapSize.set(LOW_END ? 1024 : 2048, LOW_END ? 1024 : 2048);
sun.shadow.camera.near = 10;
sun.shadow.camera.far = 420;
sun.shadow.camera.left = -SHADOW_HALF;
sun.shadow.camera.right = SHADOW_HALF;
sun.shadow.camera.top = SHADOW_HALF;
sun.shadow.camera.bottom = -SHADOW_HALF;
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.bias = 0.0005;
sun.shadow.normalBias = 0.04;
sun.target.position.set(0, 0, 0);
scene.add(sun);
scene.add(sun.target);

const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  fog: false,
  uniforms: {
    topColor: { value: new THREE.Color(0x02030a) },
    horizonColor: { value: new THREE.Color(0x0b2a4a) },
    glowColor: { value: new THREE.Color(0x1d5a7a) },
    magentaColor: { value: new THREE.Color(0x3a1030) }
  },
  vertexShader: `
    varying vec3 vWorld;
    void main() {
      vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    varying vec3 vWorld;
    uniform vec3 topColor;
    uniform vec3 horizonColor;
    uniform vec3 glowColor;
    uniform vec3 magentaColor;
    void main() {
      float h = normalize(vWorld).y;
      float t = smoothstep(-0.08, 0.55, h);
      vec3 col = mix(horizonColor, topColor, t);
      col += glowColor * pow(max(0.0, 1.0 - abs(h) * 2.4), 2.5) * 0.5;
      col += magentaColor * pow(max(0.0, 1.0 - abs(h + 0.06) * 3.2), 3.0) * 0.6;
      gl_FragColor = vec4(col, 1.0);
    }
  `
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(560, 32, 20), skyMat);
sky.renderOrder = -10;
scene.add(sky);

const starGeo = new THREE.BufferGeometry();
const starPos = [];
for (let i = 0; i < 1400; i++) {
  const a = rand() * Math.PI * 2, r = 150 + rand() * 300, y = 30 + rand() * 320;
  starPos.push(Math.cos(a) * r, y, Math.sin(a) * r);
}
starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xa8dcff, size: 1.0, sizeAttenuation: true })));
