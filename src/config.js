/* Dados do jogo. Para incluir um projeto, basta acrescentar uma linha em REPOS. */
const GH = 'https://github.com/FrancosCorporation';

export const REPOS = [
  { name: 'brightness-control', desc: 'Brilho de monitores no Linux', url: `${GH}/brightness-control`, color: 0x00a7c7 },
  { name: 'ds4linux', desc: 'Controle de PS4 no Linux', url: `${GH}/ds4linux`, color: 0x2457d6 },
  { name: 'FrancosVox', desc: 'Ditado por voz em português', url: `${GH}/FrancosVox`, color: 0xd81e5b },
  { name: 'condominio_api', desc: 'Gestão de condomínios em .NET', url: `${GH}/condominio_api`, color: 0xf2a007 },
  { name: 'api_django_vendas', desc: 'API de vendas em Django', url: `${GH}/api_django_vendas`, color: 0x0c8f5a },
  { name: 'api_nest_run_container', desc: 'NestJS pronto para container', url: `${GH}/api_nest_run_container`, color: 0xc8102e },
  { name: 'jogo_da_velha_ia', desc: 'Jogo da velha com IA', url: `${GH}/jogo_da_velha_ia`, color: 0x7a3ff2 },
  { name: 'api_mongodb_query_money', desc: 'Consultas monetárias em MongoDB', url: `${GH}/api_mongodb_query_money`, color: 0x3a7d2c },
  { name: 'analisador_csv', desc: 'Análise de CSV em Java', url: `${GH}/projeto_integrador_analisador_csv`, color: 0x1b6ca8 },
  { name: 'doben_eccomerce_store', desc: 'Loja virtual em TypeScript', url: `${GH}/doben_eccomerce_store`, color: 0xe85d04 },
  { name: 'recruiters-example', desc: 'Aplicação para recrutadores', url: `${GH}/recruiters-apllication-example`, color: 0x9b2226 },
  { name: 'chat_criptografado', desc: 'Chat P2P com criptografia', url: `${GH}/chat_criptografado`, color: 0x3d405b },
  { name: 'xadrez_ia', desc: 'Xadrez com IA no navegador', url: `${GH}/xadrez_ia`, color: 0xb08900 }
];
export const PERFIL = GH;

/* top: m/s · acc: m/s² · grip: aceleração lateral · drift: quanto o drift rende */
export const CARS = [
  { name: 'Brisa', spec: 'Equilibrado', color: 0xd9230f, top: 74, acc: 19, grip: 38, drift: 1.0 },
  { name: 'Marola', spec: 'Mais rápido na reta', color: 0x0d5c75, top: 78, acc: 17.5, grip: 34, drift: 1.0 },
  { name: 'Falésia', spec: 'Drift rende mais nitro', color: 0xe8e4da, top: 72, acc: 20, grip: 36, drift: 1.45 }
];

export const NIVEIS = [
  { name: 'Fácil', skill: 0.83, elastico: 0.16 },
  { name: 'Médio', skill: 0.865, elastico: 0.12 },
  { name: 'Difícil', skill: 0.93, elastico: 0.07 }
];

export const VOLTAS = 3;
/* Traçado: x, altura, z. O mar fica sempre do lado direito. */
export const TRACADO = [
  [-260, 6, 330], [-60, 6, 360], [150, 7, 340], [330, 10, 250], [400, 17, 90], [335, 27, -60],
  [395, 39, -210], [300, 52, -340], [120, 60, -365], [15, 57, -255], [-70, 47, -150],
  [-205, 37, -185], [-330, 30, -310], [-475, 23, -245], [-490, 16, -80], [-420, 12, 60],
  [-465, 9, 200], [-405, 7, 305]
];
export const PONTE = [0.79, 0.885]; // trecho da volta, 0..1
export const GALERIA = [0.355, 0.42];

const q = new URLSearchParams(location.search);
export const DEBUG = q.has('debug');
export const FRACO = q.has('leve') || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
export const TOQUE = matchMedia('(pointer: coarse)').matches;
export const CALMO = matchMedia('(prefers-reduced-motion: reduce)').matches;
