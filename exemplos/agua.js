/* Ponto de partida: só a água, um céu simples e uma lancha que deixa rastro.
   Não usa nada do jogo além de src/agua.js. Explicação em docs/AGUA.md */
import * as THREE from 'three/webgpu';
import { uniform, vec2, vec3, vec4, float, mix, smoothstep, pow, max, dot, normalize, positionLocal, positionWorld, cameraPosition, texture, Fn } from 'three/tsl';
import { criaAgua } from '../src/agua.js';

const renderer = new THREE.WebGPURenderer({ antialias: true }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, .1, 9000);
renderer.toneMapping = THREE.ACESFilmicToneMapping; document.body.append(renderer.domElement);
const cor = (r, g, b) => uniform(new THREE.Color(r, g, b)), sol = new THREE.Vector3(-.35, .16, -1).normalize();

/* 1. ambiente: mude estas cores para trocar a hora do dia */
const U = { sol: uniform(sol), corSol: cor(1, .62, .32), horizonte: cor(.95, .55, .3), zenite: cor(.16, .17, .42), disco: uniform(1), noite: uniform(0) };
const ceu = Fn(([d]) => mix(U.horizonte, U.zenite, smoothstep(0, .55, d.y)).add(U.corSol.mul(pow(max(dot(d, U.sol), 0), 60)).mul(.8)));

/* 2. ruído que se repete (qualquer textura suave serve) */
const n = 64, px = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 4; c++) { let v = 0; for (let k = 1; k < 6; k++) v += Math.sin((x * k + c * 9) / n * 6.2832 + Math.sin(y * k / n * 6.2832 + c) * 2) / k; px[(y * n + x) * 4 + c] = 128 + v * 42; }
const tr = new THREE.DataTexture(px, n, n); tr.wrapS = tr.wrapT = THREE.RepeatWrapping; tr.magFilter = tr.minFilter = THREE.LinearFilter; tr.needsUpdate = true;

/* 3. água */
const agua = criaAgua({ U, ceu, ruido: (uv) => texture(tr, uv) });
const m = new THREE.MeshBasicNodeMaterial(), P = positionLocal.xz.add(cameraPosition.xz), fundo = float(14); // profundidade em metros
m.positionNode = vec3(P.x, agua.ondulacao(P).add(agua.rastro(P, 0).z), P.y);
m.colorNode = vec4(agua.pintaMar(fundo, vec2(0), float(0)).opaca, 1);
const mar = new THREE.Mesh(agua.malha(), m); mar.frustumCulled = false; scene.add(mar);

/* 4. céu e lancha */
const mc = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false }); mc.colorNode = vec4(ceu(normalize(positionWorld.sub(cameraPosition))).add(U.corSol.mul(smoothstep(.9994, .9997, dot(normalize(positionWorld.sub(cameraPosition)), U.sol))).mul(4)), 1);
const domo = new THREE.Mesh(new THREE.SphereGeometry(8000, 32, 16), mc); scene.add(domo);
const casco = new THREE.Mesh(new THREE.CapsuleGeometry(.8, 2.8, 6, 16).rotateX(Math.PI / 2).scale(1, .7, 1), new THREE.MeshStandardNodeMaterial({ color: 0xd9230f, roughness: .35 })); scene.add(casco);
const luz = new THREE.DirectionalLight(0xffc090, 3); luz.position.copy(sol); scene.add(luz, new THREE.HemisphereLight(0xffd0b0, 0x203040, 1.4));

const tamanho = () => { renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }; addEventListener('resize', tamanho);
await renderer.init(); tamanho(); let antes = performance.now();
renderer.setAnimationLoop((agora) => {
  const dt = Math.min(.05, (agora - antes) / 1000), t = agora / 1000, a = t * .45; antes = agora;
  agua.mare.value = t; // o relógio da água é seu: pause ou acelere à vontade
  const l = { x: Math.sin(a) * 15, z: -22 + Math.cos(a) * 11, fx: Math.cos(a), fz: -Math.sin(a) * .73, v: 9 }, q = Math.hypot(l.fx, l.fz); l.fx /= q; l.fz /= q;
  agua.molhaCarro(l, .5, dt); const h = agua.nivel(l.x, l.z); casco.position.set(l.x, h + .15, l.z); casco.rotation.set(Math.atan2(agua.nivel(l.x - l.fx * 1.8, l.z - l.fz * 1.8) - agua.nivel(l.x + l.fx * 1.8, l.z + l.fz * 1.8), 3.6), Math.atan2(l.fx, l.fz), 0, 'YXZ');
  camera.position.set(0, 7, 6); camera.lookAt(-2, 1, -24); domo.position.copy(camera.position); renderer.render(scene, camera); window.pronto = true;
});
