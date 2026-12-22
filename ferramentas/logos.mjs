// Grava os logos do jogo como arquivos SVG, prontos para usar em cada repositório.
import { writeFileSync } from 'node:fs'; import { svgLogo } from '../src/logos.js';
globalThis.location = { search: '' }; globalThis.matchMedia = () => ({ matches: false });
const { REPOS } = await import('../src/config.js'); for (const r of REPOS) writeFileSync(new URL(`../assets/logos/${r.name}.svg`, import.meta.url), svgLogo(r.name, r.color) + '\n');
