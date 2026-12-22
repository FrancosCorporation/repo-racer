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
  { name: 'Brisa', modelo: 'cunha', spec: 'Motor central, equilibrado', color: 0xd9230f, top: 74, acc: 19, grip: 38, drift: 1.0 },
  { name: 'Marola', modelo: 'gt', spec: 'Gran turismo, voa na reta', color: 0x0d5c75, top: 78, acc: 17.5, grip: 34, drift: 1.0 },
  { name: 'Falésia', modelo: 'rali', spec: 'Rali, o drift rende mais nitro', color: 0xe8e4da, top: 72, acc: 20, grip: 36, drift: 1.45 }
];
export const CORES = [0xd9230f, 0xe8a013, 0x1f7a4d, 0x0d5c75, 0x2b3a8c, 0x6d2a7a, 0xe8e4da, 0x1b1d22];

export const NIVEIS = [
  { name: 'Fácil', skill: 0.79, elastico: 0.2 },
  { name: 'Médio', skill: 0.84, elastico: 0.15 },
  { name: 'Difícil', skill: 0.92, elastico: 0.09 }
];

/* Traçado: x, altura, z. O mar fica sempre do lado direito. */
export const TRACADO = [
  [-260, 6, 330], [-60, 6, 360], [150, 7, 340], [330, 10, 250], [400, 17, 90], [335, 27, -60],
  [395, 39, -210], [300, 52, -340], [120, 60, -365], [15, 57, -255], [-70, 47, -150],
  [-205, 37, -185], [-330, 30, -310], [-475, 23, -245], [-490, 16, -80], [-420, 12, 60],
  [-465, 9, 200], [-405, 7, 305]
];
const SERRA = [
  [155, 10, 118], [172, 12, 178], [228, 16, 196], [268, 23, 150], [262, 31, 88], [208, 39, 48], [246, 46, -2], [276, 53, -88],
  [262, 60, -178], [190, 65, -232], [104, 65, -222], [72, 58, -150], [122, 50, -98], [98, 41, -42], [146, 28, -6], [152, 17, 52]
];
/* Cidade: malha regular de ruas. X e Z são os eixos das ruas. */
export const CIDADE = { X: [-285, -190, -95, 0, 95], Z: [30, 112, 194, 276], h: 7, rua: 8, borda: 12 };
const RX = CIDADE.X, RZ = CIDADE.Z;
const CENTRO = [[-150, 3], [3, 3], [3, 2], [4, 2], [4, 1], [2, 1], [2, 0], [0, 0], [0, 1], [1, 1], [1, 2], [0, 2], [0, 3]].map(([a, b], i) => i ? [RX[a], RZ[b]] : [a, RZ[b]]);
/* hora: [início, fim]: 0 pôr do sol, 1 crepúsculo, 2 noite */
export const PISTAS = [
  { nome: 'Costa', frase: 'A volta da ilha, do pôr do sol à noite', tracado: TRACADO, voltas: 3, hora: [0, 2.25], e: 1, muro: 8.5, passo: 14 },
  { nome: 'Centro', frase: 'Curvas de 90 graus entre os prédios, à noite', esquinas: CENTRO, voltas: 3, hora: [1.5, 2], e: 1, muro: 7.3, passo: 3 },
  { nome: 'Serra', frase: 'Subida estreita e descida em curvas', tracado: SERRA, voltas: 3, hora: [.1, .8], e: .82, muro: 6.9, passo: 14 }
];
export const PONTE = [0.79, 0.885]; // trecho da volta, 0..1
export const GALERIA = [0.355, 0.42];

const q = new URLSearchParams(location.search);
export const DEBUG = q.has('debug');
export const FRACO = q.has('leve') || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
export const TOQUE = matchMedia('(pointer: coarse)').matches;
export const CALMO = matchMedia('(prefers-reduced-motion: reduce)').matches;
