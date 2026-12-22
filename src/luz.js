/* Hora do dia. `hora` vai de 0 (pôr do sol) a 1 (crepúsculo) e 2 (noite).
   Céu, névoa, mar, sol e reflexos saem todos da mesma função, por isso
   combinam entre si em qualquer momento. */
import * as THREE from 'three/webgpu';
import {
  Fn, uniform, vec2, vec3, vec4, float, mix, dot, max, pow, exp, smoothstep, normalize, positionWorld, cameraPosition,
  time, fog, fract, floor, sin, length, positionLocal
} from 'three/tsl';
import { FRACO } from './config.js';
import { ruido } from './ruido.js';

const C = (h) => new THREE.Color(h);
export const U = {
  sol: uniform(new THREE.Vector3(0.8, 0.2, 0.55).normalize()),
  zenite: uniform(C(0)), horizonte: uniform(C(0)), brilho: uniform(C(0)), corSol: uniform(C(0)),
  disco: uniform(1), estrelas: uniform(0), noite: uniform(0), carro: uniform(new THREE.Vector4(0, 0, 0, 1)), nevoa: uniform(0.0011), nuvem: uniform(C(0)),
  sombraNuvem: uniform(C(0)), hora: uniform(0)
};

/* quadros-chave: cores lineares multiplicadas por ganho */
const Q = [
  { h: 0, elev: 0.20, zen: [0x1f63b5, .62], hor: [0xf0a86c, .8], bri: [0xff6a18, 1.7], sol: [0xffc489, 1], int: 5.6, hemi: .95, disco: 1, est: 0, noi: 0, nev: .0010, nuv: [0xffd0a0, 1.5], sn: [0x7b6d8a, .7] },
  { h: .55, elev: 0.075, zen: [0x23508f, .55], hor: [0xf09a62, .8], bri: [0xff5a1c, 1.6], sol: [0xff9a50, 1], int: 4, hemi: 1, disco: 1, est: .05, noi: .15, nev: .0011, nuv: [0xff9a66, 1.2], sn: [0x54507a, .5] },
  { h: 1, elev: -0.03, zen: [0x1c3f86, .48], hor: [0xc98a80, .52], bri: [0xff6a38, .8], sol: [0xc58a90, 1], int: 1.3, hemi: 1.5, disco: .4, est: .35, noi: .6, nev: .0011, nuv: [0xd07a78, .65], sn: [0x35406e, .4] },
  { h: 1.45, elev: -0.12, zen: [0x203a6e, .5], hor: [0x6478a8, .5], bri: [0x9a5a70, .22], sol: [0xb4c6f4, 1], int: 2.3, hemi: 1.9, disco: 0, est: 1, noi: 1, nev: .0009, nuv: [0x7384b0, .5], sn: [0x26365e, .4] },
  { h: 2, elev: -0.2, zen: [0x1a3264, .48], hor: [0x55709f, .48], bri: [0x3a4a7e, .1], sol: [0xbccdf5, 1], int: 3.2, hemi: 2.2, disco: 0, est: 1.2, noi: 1, nev: .0008, nuv: [0x6d82b2, .5], sn: [0x223258, .36] }
];
const LUA = new THREE.Vector3(-0.45, 0.55, 0.7).normalize();
const AZ = new THREE.Vector2(0.83, 0.56).normalize();

/* céu sem nuvens: usado também como cor da névoa */
export const ceuBase = Fn(([d]) => {
  const y = max(d.y, 0.0);
  const c = mix(U.horizonte, U.zenite, float(1).sub(exp(y.mul(-4.2)))).toVar();
  const cs = max(dot(d, normalize(vec3(U.sol.x, max(U.sol.y, 0.0), U.sol.z))), 0.0);
  c.addAssign(U.brilho.mul(pow(cs, 5.0).mul(0.32).add(pow(cs, 40.0).mul(0.55))).mul(exp(y.mul(-3.2))));
  return c;
});

const acaso = Fn(([p]) => fract(sin(dot(p, vec3(127.1, 311.7, 74.7))).mul(43758.5453)));

const ceuCompleto = Fn(([d]) => {
  const c = ceuBase(d).toVar();
  const cs = max(dot(d, U.sol), 0.0);
  // estrelas
  const g = d.mul(190.0), cel = floor(g), r = acaso(cel);
  const p = fract(g).sub(0.5);
  c.addAssign(vec3(0.8, 0.9, 1.1).mul(smoothstep(0.32, 0.0, length(p))).mul(smoothstep(0.9965, 1.0, r)).mul(U.estrelas).mul(smoothstep(0.02, 0.3, d.y)).mul(1.6));
  // sol e lua
  c.addAssign(U.corSol.mul(smoothstep(0.99955, 0.99985, cs)).mul(U.disco).mul(26.0));
  const lua = max(dot(d, vec3(LUA.x, LUA.y, LUA.z)), 0.0);
  c.addAssign(vec3(0.85, 0.92, 1.1).mul(smoothstep(0.99965, 0.9998, lua).mul(2.4).add(pow(lua, 700.0).mul(0.22))).mul(U.noite));
  // nuvens: duas camadas projetadas num plano
  const uvn = d.xz.div(max(d.y, 0.0).add(0.09));
  const vento = vec2(time.mul(0.004), time.mul(0.0015));
  const uvc = uvn.mul(vec2(0.075, 0.15)).add(vento.mul(0.14));
  const n = ruido(uvc).r.mul(0.72).add(ruido(uvc.mul(3.7)).g.mul(0.28)).sub(0.5);
  const n2 = ruido(uvc.add(U.sol.xz.mul(0.018))).r.sub(0.5);
  const dens = smoothstep(0.0, 0.26, n).mul(smoothstep(0.015, 0.2, d.y)).toVar();
  const luz = smoothstep(0.2, -0.12, n2.sub(n.mul(0.35))).mul(0.8).add(pow(cs, 6.0).mul(0.9));
  c.assign(mix(c, mix(U.sombraNuvem, U.nuvem, luz.clamp(0, 1.6)), dens.mul(0.82)));
  return c;
});

export const renderer = new THREE.WebGPURenderer({ antialias: false, powerPreference: 'high-performance', forceWebGL: new URLSearchParams(location.search).has('webgl') });
export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(60, 1, 0.15, 9000);

/* névoa com perspectiva aérea e um leve lençol junto ao mar */
{
  const dir = normalize(positionWorld.sub(cameraPosition));
  const dist = length(positionWorld.sub(cameraPosition));
  const baixa = exp(max(positionWorld.y, 0.0).mul(-0.028)).mul(0.9).add(0.35);
  const f = float(1).sub(exp(dist.mul(U.nevoa).mul(baixa).negate()));
  scene.fogNode = fog(ceuBase(normalize(vec3(dir.x, max(dir.y, 0.015), dir.z))), f.clamp(0, 0.97));
}

const domo = new THREE.Mesh(new THREE.SphereGeometry(7000, 48, 32), new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false }));
domo.material.colorNode = vec4(ceuCompleto(normalize(positionWorld.sub(cameraPosition))), 1);
domo.renderOrder = -100; domo.frustumCulled = false;
scene.add(domo);

export const solLuz = new THREE.DirectionalLight(0xffffff, 4);
solLuz.castShadow = true;
solLuz.shadow.mapSize.setScalar(FRACO ? 1024 : 4096);
const RAIO = FRACO ? 60 : 95;
Object.assign(solLuz.shadow.camera, { left: -RAIO, right: RAIO, top: RAIO, bottom: -RAIO, near: 1, far: 700 });
solLuz.shadow.bias = -0.0004; solLuz.shadow.normalBias = 0.06;
scene.add(solLuz, solLuz.target);
export const hemi = new THREE.HemisphereLight(0xffffff, 0x554433, 0.5);
scene.add(hemi);

/* reflexos: o mesmo céu, com um chão escuro embaixo */
const cenaRef = new THREE.Scene();
{
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false });
  const d = normalize(positionLocal);
  const chao = mix(U.horizonte.mul(0.22), U.horizonte.mul(0.07), smoothstep(0.0, -0.35, d.y));
  m.colorNode = vec4(mix(chao, ceuCompleto(d).min(vec3(9.0)), smoothstep(-0.02, 0.01, d.y)), 1);
  cenaRef.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 24), m));
}
let pmrem, alvo = null, horaRef = -9;

const a = new THREE.Color(), b = new THREE.Color();
const cor = (u, A, B, k) => u.value.copy(a.set(A[0]).multiplyScalar(A[1])).lerp(b.set(B[0]).multiplyScalar(B[1]), k);
let hora = 0;
export const luzDir = new THREE.Vector3();
export function defineHora(h) {
  hora = Math.max(0, Math.min(2, h));
  let i = 0; while (i < Q.length - 2 && hora > Q[i + 1].h) i++;
  const A = Q[i], B = Q[i + 1], k = (hora - A.h) / (B.h - A.h), m = (n) => A[n] + (B[n] - A[n]) * k;
  cor(U.zenite, A.zen, B.zen, k); cor(U.horizonte, A.hor, B.hor, k); cor(U.brilho, A.bri, B.bri, k);
  cor(U.corSol, A.sol, B.sol, k); cor(U.nuvem, A.nuv, B.nuv, k); cor(U.sombraNuvem, A.sn, B.sn, k);
  U.disco.value = m('disco'); U.estrelas.value = m('est'); U.noite.value = m('noi'); U.nevoa.value = m('nev'); U.hora.value = hora;
  const e = m('elev');
  U.sol.value.set(AZ.x * Math.cos(e), Math.sin(e), AZ.y * Math.cos(e));
  // a luz direta troca do sol para a lua passando por zero
  const lua = hora > 1.12;
  const some = Math.min(1, Math.abs(hora - 1.12) / 0.14);
  luzDir.copy(lua ? LUA : U.sol.value); luzDir.y = Math.max(luzDir.y, 0.075); luzDir.normalize();
  solLuz.color.copy(U.corSol.value); solLuz.intensity = m('int') * some;
  hemi.color.copy(U.zenite.value).lerp(U.horizonte.value, 0.35); hemi.groundColor.copy(U.horizonte.value).multiplyScalar(0.35);
  hemi.intensity = m('hemi');
  if (pmrem && Math.abs(hora - horaRef) > 0.08) {
    horaRef = hora;
    alvo = pmrem.fromScene(cenaRef, 0.015, 0.1, 100, { size: 128, renderTarget: alvo }); // reusa o mesmo alvo
    scene.environment = alvo.texture;
  }
}
export function iniciaReflexos() { pmrem = new THREE.PMREMGenerator(renderer); horaRef = -9; }

const foco = new THREE.Vector3();
export function sombraEm(x, y, z) {
  const passo = (RAIO * 2) / solLuz.shadow.mapSize.x * 8; // evita cintilação
  foco.set(Math.round(x / passo) * passo, y, Math.round(z / passo) * passo);
  solLuz.target.position.copy(foco);
  solLuz.position.copy(foco).addScaledVector(luzDir, 330);
}
