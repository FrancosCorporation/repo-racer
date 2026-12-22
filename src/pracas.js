/* Altura do terreno e pracas dos repositorios com seus banners. */
import * as THREE from 'three';
import { REPOS, PAD_POS } from './config.js';
import { pad } from './estado.js';
import { clamp, scene } from './nucleo.js';
import { ramps } from './predios.js';
import { LOOP, loopGround } from './looping.js';

export const PAD_RADIUS = 5;
const PAD_TOP = 0.26;
export function rampAt(x, z) {
  for (const r of ramps) {
    const dx = x - r.x, dz = z - r.z;
    const lx = dx * Math.cos(r.rotY) - dz * Math.sin(r.rotY);
    const lz = dx * Math.sin(r.rotY) + dz * Math.cos(r.rotY);
    if (Math.abs(lx) <= r.L / 2 && Math.abs(lz) <= r.W / 2) return r;
  }
  return null;
}
export function groundHeightAt(x, z, ignoreRamps = false) {
  let h = 0;
  if (!ignoreRamps) for (const r of ramps) {
    const dx = x - r.x, dz = z - r.z;
    const lx = dx * Math.cos(r.rotY) - dz * Math.sin(r.rotY);
    const lz = dx * Math.sin(r.rotY) + dz * Math.cos(r.rotY);
    if (Math.abs(lx) <= r.L / 2 && Math.abs(lz) <= r.W / 2) {
      const t = clamp((lx + r.L / 2) / r.L, 0, 1);
      h = Math.max(h, t * r.H);
    }
  }
  for (const p of pads) {
    if (Math.hypot(x - p.x, z - p.z) <= PAD_RADIUS) h = Math.max(h, PAD_TOP);
  }
  if (loopGround) {
    const lh = loopGround(x, z);
    if (lh > 0) h = Math.max(h, lh);
  }
  return h;
}
// tira o carro de dentro do volume solido da rampa pelo caminho mais curto
// (rede de seguranca para quando algo empurrou o carro pra dentro do solido)
export function unstickRamp(r, x, z) {
  const dx = x - r.x, dz = z - r.z;
  let lx = dx * Math.cos(r.rotY) - dz * Math.sin(r.rotY);
  let lz = dx * Math.sin(r.rotY) + dz * Math.cos(r.rotY);
  const hl = r.L / 2 + 0.5, hw = r.W / 2 + 1.6;
  const outHigh = hl - lx, outLow = lx + hl, outSide = hw - Math.abs(lz);
  const min = Math.min(outHigh, outLow, outSide);
  if (min === outSide) lz = Math.sign(lz || 1) * hw;
  else if (min === outLow) lx = -hl;
  else lx = hl;
  return [
    r.x + lx * Math.cos(r.rotY) + lz * Math.sin(r.rotY),
    r.z - lx * Math.sin(r.rotY) + lz * Math.cos(r.rotY)
  ];
}

export function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function makeBanner(repo, index) {
  const W = 1024, H = 384;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const hex = '#' + new THREE.Color(repo.color).getHexString();

  ctx.clearRect(0, 0, W, H);
  const r = 28;
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.lineTo(W - r, 0);
  ctx.quadraticCurveTo(W, 0, W, r);
  ctx.lineTo(W, H - r);
  ctx.quadraticCurveTo(W, H, W - r, H);
  ctx.lineTo(r, H);
  ctx.quadraticCurveTo(0, H, 0, H - r);
  ctx.lineTo(0, r);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.closePath();
  ctx.fillStyle = 'rgba(4, 8, 20, 0.92)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = hex;
  ctx.stroke();

  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, 14, H);

  ctx.font = 'bold 26px Consolas, monospace';
  ctx.fillStyle = 'rgba(159, 184, 204, 0.9)';
  ctx.textAlign = 'right';
  ctx.fillText('PROJETO ' + String(index + 1).padStart(2, '0') + '/13', W - 34, 52);

  ctx.textAlign = 'left';
  ctx.font = 'bold 64px Consolas, monospace';
  ctx.shadowColor = hex;
  ctx.shadowBlur = 26;
  ctx.fillStyle = '#f4fbff';
  ctx.fillText(repo.name.length > 22 ? repo.name.slice(0, 21) + '...' : repo.name, 44, 104);
  ctx.shadowBlur = 0;

  ctx.font = '34px Consolas, monospace';
  ctx.fillStyle = '#cfe6f5';
  const lines = wrapText(ctx, repo.desc, W - 120).slice(0, 3);
  lines.forEach((line, i) => ctx.fillText(line, 44, 178 + i * 46));

  ctx.font = 'bold 30px Consolas, monospace';
  ctx.fillStyle = '#39ff88';
  ctx.fillText('E', 44, H - 36);
  ctx.font = '30px Consolas, monospace';
  ctx.fillStyle = '#9fe8c0';
  ctx.fillText('abrir no GitHub', 86, H - 36);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.92 }));
  sprite.scale.set(14, 5.25, 1);
  return sprite;
}

export const pads = [];
REPOS.forEach((repo, i) => {
  let [x, z] = PAD_POS[i];
  // O cartao de repo tem 14m: se cair no corredor do laco ele tapa a pista de
  // entrada/saida (foi o que escondeu a boca do laco na primeira passagem).
  // Qualquer pad alinhado com o tubo e empurrado para fora do corredor.
  if (Math.abs(x - LOOP.x) < 18 && z > -74 && z < 84) x = x <= LOOP.x ? LOOP.x - 44 : LOOP.x + 44;
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(PAD_RADIUS, PAD_RADIUS, PAD_TOP, 48),
    new THREE.MeshStandardMaterial({ color: 0x0a1424, roughness: 0.5, metalness: 0.4, emissive: repo.color, emissiveIntensity: 0.2 })
  );
  disc.position.y = PAD_TOP / 2;
  disc.receiveShadow = true;
  disc.castShadow = true;
  group.add(disc);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(PAD_RADIUS, 0.1, 12, 72),
    new THREE.MeshStandardMaterial({ color: repo.color, emissive: repo.color, emissiveIntensity: 2.8, toneMapped: false })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = PAD_TOP + 0.05;
  group.add(ring);
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 34, 10),
    new THREE.MeshBasicMaterial({ color: repo.color, transparent: true, opacity: 0.1, toneMapped: false })
  );
  beacon.position.y = 17;
  group.add(beacon);
  const banner = makeBanner(repo, i);
  banner.position.y = 6.6;
  group.add(banner);
  scene.add(group);
  pads.push({ i, x, z, ring, group, banner, repo, visited: false, bannerScale: 1 });
});
