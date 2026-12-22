/* Modelo 3D do carro do jogador, kits, faroes e coletaveis. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { PICKUP_POS } from './config.js';
import { mundo } from './mundo.js';
import { LOW_END, makeRadialTexture, scene } from './nucleo.js';

export const car = new THREE.Group();
mundo.car = car;
export const carBody = new THREE.Group();
car.add(carBody);

export const paint = new THREE.MeshPhysicalMaterial({
  color: 0x00d5ff, metalness: 0.85, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.7
});
export const paintDark = new THREE.MeshStandardMaterial({ color: 0x0a1c2c, metalness: 0.8, roughness: 0.3, envMapIntensity: 1.1 });
export const glass = new THREE.MeshStandardMaterial({ color: 0x0b1626, metalness: 0.95, roughness: 0.06, envMapIntensity: 1.6 });
export const trim = new THREE.MeshStandardMaterial({ color: 0x0d1117, metalness: 0.6, roughness: 0.5 });
mundo.trim = trim;
const tireMat = new THREE.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.95, metalness: 0.05 });
const rimMat = new THREE.MeshStandardMaterial({ color: 0xe6eef5, metalness: 0.95, roughness: 0.18, envMapIntensity: 1.5 });
mundo.rimMat = rimMat;

const body = new THREE.Mesh(new RoundedBoxGeometry(1.9, 0.5, 3.9, 4, 0.14), paint);
body.position.y = 0.62;
body.castShadow = true;
carBody.add(body);
const nose = new THREE.Mesh(new RoundedBoxGeometry(1.72, 0.3, 1.1, 3, 0.12), paint);
nose.position.set(0, 0.4, 1.62);
nose.castShadow = true;
carBody.add(nose);
const cabin = new THREE.Mesh(new RoundedBoxGeometry(1.5, 0.5, 1.95, 4, 0.18), glass);
cabin.position.set(0, 1.1, -0.18);
cabin.castShadow = true;
carBody.add(cabin);
const roof = new THREE.Mesh(new RoundedBoxGeometry(1.34, 0.1, 1.5, 3, 0.05), paintDark);
roof.position.set(0, 1.36, -0.24);
carBody.add(roof);
const spoiler = new THREE.Mesh(new RoundedBoxGeometry(1.62, 0.08, 0.42, 3, 0.04), paintDark);
spoiler.position.set(0, 1.02, -1.86);
spoiler.castShadow = true;
carBody.add(spoiler);
for (const sx of [-0.62, 0.62]) {
  const support = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.3, 0.12), trim);
  support.position.set(sx, 0.86, -1.84);
  carBody.add(support);
}
for (const sx of [-0.99, 0.99]) {
  const skirt = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.18, 2.6, 2, 0.04), paintDark);
  skirt.position.set(sx, 0.34, 0);
  carBody.add(skirt);
}
// fita de neon nas saias laterais (a cor acompanha o carro escolhido)
export const underglowMat = new THREE.MeshStandardMaterial({ color: 0x00e5ff, roughness: 0.3, metalness: 0.4, emissive: 0x00e5ff, emissiveIntensity: 0.8, transparent: true, opacity: 0.9 });
for (const sx of [-1.02, 1.02]) {
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 2.4), underglowMat);    strip.position.set(sx, 0.22, 0);
    carBody.add(strip);
}
// para-choque dianteiro propio: e ele que amassa quando o carro bate
export const bumper = new THREE.Mesh(new RoundedBoxGeometry(1.78, 0.2, 0.22, 2, 0.06), paintDark);
bumper.position.set(0, 0.38, 2.0);
bumper.castShadow = true;
carBody.add(bumper);

/* --- Detalhes que aparecem NA CAMERA DE CORRIDA (o jogador so ve o carro por
   tras): faixa central no capo/teto/traseira, barra de freio de largura total,
   difusor com aletas, escapes e retrovisores. Sem isso o carro lia como uma
   "caixa azul" de longe. --- */
const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf2f8ff, roughness: 0.25, metalness: 0.2, envMapIntensity: 1.4 });
for (const [sz, sy, sl] of [[1.38, 0.885, 1.05], [-0.24, 1.415, 1.3], [-1.5, 0.885, 0.72]]) {
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, sl), stripeMat);
  stripe.position.set(0, sy, sz);
  carBody.add(stripe);
}
const brakeBarMat = new THREE.MeshStandardMaterial({ color: 0xff2d55, emissive: 0xff2d55, emissiveIntensity: 2.6, toneMapped: false });
const brakeBar = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.07, 0.06), brakeBarMat);
brakeBar.position.set(0, 0.95, -1.95);
carBody.add(brakeBar);
const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.2, 0.32), paintDark);
diffuser.position.set(0, 0.32, -1.86);
carBody.add(diffuser);
for (const fx of [-0.5, -0.18, 0.18, 0.5]) {
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.3), trim);
  fin.position.set(fx, 0.32, -1.86);
  carBody.add(fin);
}
for (const ex of [-0.52, 0.52]) {
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.24, 10), rimMat);
  pipe.rotation.x = Math.PI / 2;
  pipe.position.set(ex, 0.36, -1.99);
  carBody.add(pipe);
}
for (const mx of [-1, 1]) {
  const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.05), trim);
  stalk.position.set(mx * 0.92, 1.14, 0.52);
  carBody.add(stalk);
  const mirror = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.13, 0.17, 2, 0.03), paintDark);
  mirror.position.set(mx * 1.03, 1.16, 0.52);
  carBody.add(mirror);
}

// aro com 5 raios escuros sobre o disco claro + tampao luminoso no centro
const spokeGeo = new THREE.BoxGeometry(0.05, 0.2, 0.055);
export const rimCapMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff, toneMapped: false });
const capGeo = new THREE.SphereGeometry(0.07, 10, 8);
export const wheels = [];
for (const [wx, wz, front] of [[-1.0, 1.25, true], [1.0, 1.25, true], [-1.0, -1.25, false], [1.0, -1.25, false]]) {
  const pivot = new THREE.Group();
  pivot.position.set(wx, 0.38, wz);
  const hub = new THREE.Group();
  pivot.add(hub);
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.34, 22), tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  hub.add(tire);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.36, 14), rimMat);
  rim.rotation.z = Math.PI / 2;
  hub.add(rim);
  const outer = Math.sign(wx) * 0.19;
  for (let s = 0; s < 5; s++) {
    const a = (s / 5) * Math.PI * 2;
    const spoke = new THREE.Mesh(spokeGeo, trim);
    spoke.rotation.x = a;
    spoke.position.set(outer, Math.cos(a) * 0.1, Math.sin(a) * 0.1);
    hub.add(spoke);
  }
  const cap = new THREE.Mesh(capGeo, rimCapMat);
  cap.position.x = outer;
  hub.add(cap);
  carBody.add(pivot);
  wheels.push({ pivot, hub, tire, front });
}

export const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 4, toneMapped: false });
for (const hx of [-0.62, 0.62]) {
  const light = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.14, 0.1, 2, 0.03), headMat);
  light.position.set(hx, 0.72, 1.96);
  carBody.add(light);
}
export const tailMat = new THREE.MeshStandardMaterial({ color: 0xff2d55, emissive: 0xff2d55, emissiveIntensity: 3.2, toneMapped: false });
for (const hx of [-0.62, 0.62]) {
  const light = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.12, 0.1, 2, 0.03), tailMat);
  light.position.set(hx, 0.72, -1.97);
  carBody.add(light);
}

/* --- E1: kits 3D próprios de cada carro (custo ~0: só ligar/desligar grupos
   já construídos — NEON linha de corrida, PHANTOM asa dupla, TANK bicho de carga) --- */
export const kitNeon = new THREE.Group();
export const kitPhantom = new THREE.Group();
export const kitTank = new THREE.Group();
{
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 0.07), underglowMat);
  bar.position.set(0, 0.76, 1.88);
  kitNeon.add(bar);
  for (const sx of [-0.8, 0.8]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.5), paintDark);
    fin.position.set(sx, 1.16, -1.7);
    kitNeon.add(fin);
  }
  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.07, 0.5), paintDark);
  wing.position.set(0, 1.3, -1.92);
  wing.castShadow = true;
  kitPhantom.add(wing);
  for (const sx of [-0.78, 0.78]) {
    const sup = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.36, 0.1), trim);
    sup.position.set(sx, 1.1, -1.9);
    kitPhantom.add(sup);
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 0.7), trim);
    intake.position.set(sx * 1.28, 0.5, 0.55);
    kitPhantom.add(intake);
  }
  const rack = new THREE.Mesh(new RoundedBoxGeometry(1.24, 0.2, 1.16, 2, 0.06), paintDark);
  rack.position.set(0, 1.5, -0.3);
  rack.castShadow = true;
  kitTank.add(rack);
  const barFront = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.26, 0.14), trim);
  barFront.position.set(0, 0.56, 2.14);
  kitTank.add(barFront);
  for (const sx of [-0.5, 0, 0.5]) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.3, 0.1), rimMat);
    tooth.position.set(sx, 0.76, 2.14);
    kitTank.add(tooth);
  }
}
carBody.add(kitNeon, kitPhantom, kitTank);
kitPhantom.visible = false;
kitTank.visible = false;

export const headlight = new THREE.SpotLight(0xfff2d0, 70, 50, 0.55, 0.45, 1.4);
headlight.position.set(0, 0.85, 1.9);
headlight.target.position.set(0, 0, 24);
carBody.add(headlight);
carBody.add(headlight.target);
// farol volumétrico (cabo transparente) + luz do nitro (só desktop: LOW_END
// economiza cada luz extra). O cone e curto e bem apagado: com 15m x 4,4m em
// opacidade 0,07 ele virava uma "tenda" creme a frente do carro (o "funil com
// sombra" que denunciaram). Agora e so um brilho sutil no chao.
export let headlightCone = null, nitroLight = null;
if (!LOW_END) {
  headlightCone = new THREE.Mesh(
    new THREE.ConeGeometry(1.25, 8, 18, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xfff2d0, transparent: true, opacity: 0.028, side: THREE.DoubleSide,
      depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false
    })
  );
  headlightCone.rotation.x = Math.PI / 2;
  headlightCone.position.set(0, 0.55, 5.2);
  carBody.add(headlightCone);
  nitroLight = new THREE.PointLight(0x66ccff, 0, 12, 2);
  nitroLight.position.set(0, 0.7, -2.4);
  carBody.add(nitroLight);
}

export const glow = new THREE.PointLight(0x00e5ff, 3, 11, 2);
glow.position.y = 0.22;
carBody.add(glow);

export const flameTex = makeRadialTexture('rgba(255,255,255,0.95)', 'rgba(120,220,255,0.85)', 'rgba(60,60,255,0)');
export const redGlowTex = makeRadialTexture('rgba(255,120,120,0.95)', 'rgba(255,23,51,0.65)', 'rgba(255,0,40,0)');
mundo.redGlowTex = redGlowTex;
export const flames = [];
for (const fx of [-0.55, 0.55]) {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  sprite.position.set(fx, 0.42, -2.15);
  sprite.scale.set(0.8, 0.8, 1);
  carBody.add(sprite);
  flames.push(sprite);
}

const pickupGeo = new THREE.TorusGeometry(0.7, 0.18, 10, 26);
export const pickups = PICKUP_POS.map(([x, z], i) => {
  const mesh = new THREE.Mesh(pickupGeo, new THREE.MeshStandardMaterial({ color: 0x061018, emissive: 0x00e5ff, emissiveIntensity: 3, toneMapped: false }));
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, transparent: true, opacity: 0.22, depthWrite: false, toneMapped: false }));
  halo.scale.set(2.6, 2.6, 1);
  mesh.add(halo);
  mesh.position.set(x, 1.5, z);
  scene.add(mesh);
  return { i, x, z, mesh, active: true, respawn: 0 };
});

export const blobTex = makeRadialTexture('rgba(0,0,0,0.55)', 'rgba(0,0,0,0.3)', 'rgba(0,0,0,0)');
mundo.blobTex = blobTex;
export const blobGeo = new THREE.PlaneGeometry(3.6, 4.8);
mundo.blobGeo = blobGeo;
blobGeo.rotateX(-Math.PI / 2);
export const contactBlob = new THREE.Mesh(blobGeo, new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: 0.6, depthWrite: false }));
contactBlob.renderOrder = 2;
scene.add(contactBlob);

scene.add(car);
