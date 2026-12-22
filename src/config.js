/* Dados do mundo: repositorios, posicoes e carros. */
export const REPOS = [
  { name: 'PERFIL', desc: 'Todos os projetos, curriculo e contato', url: 'https://github.com/FrancosCorporation', color: 0xffffff },
  { name: 'brightness-control', desc: 'Controle de brilho de monitores no Linux (DDC/CI + xrandr) com GTK3', url: 'https://github.com/FrancosCorporation/brightness-control', color: 0x00e5ff },
  { name: 'ds4linux', desc: 'Emulador de DualShock 4 para Linux com editor de perfis', url: 'https://github.com/FrancosCorporation/ds4linux', color: 0x39ff88 },
  { name: 'FrancosVox', desc: 'Ditado por voz pt-BR no Linux com GPU Vulkan e OSD', url: 'https://github.com/FrancosCorporation/FrancosVox', color: 0xff2d95 },
  { name: 'condominio_api', desc: 'API REST multi-tenant de gestao condominial (.NET + MongoDB)', url: 'https://github.com/FrancosCorporation/condominio_api', color: 0xffb300 },
  { name: 'api_mongodb_query_money', desc: 'API Spring Boot + MongoDB para dados da B3', url: 'https://github.com/FrancosCorporation/api_mongodb_query_money', color: 0x7c4dff },
  { name: 'api_django_vendas', desc: 'API de vendas em Django com token e reCAPTCHA', url: 'https://github.com/FrancosCorporation/api_django_vendas', color: 0x00b894 },
  { name: 'api_nest_run_container', desc: 'API NestJS pronta para rodar em container Docker', url: 'https://github.com/FrancosCorporation/api_nest_run_container', color: 0xe0234e },
  { name: 'analisador_csv', desc: 'Analisador de CSV para Data Science em Java (projeto integrador)', url: 'https://github.com/FrancosCorporation/projeto_integrador_analisador_csv', color: 0x4dd0e1 },
  { name: 'doben_eccomerce', desc: 'Vitrine de e-commerce em Next.js 13 + TypeScript', url: 'https://github.com/FrancosCorporation/doben_eccomerce_store', color: 0xf7df1e },
  { name: 'recruiters-example', desc: 'Aplicacao full stack de exemplo para recrutadores', url: 'https://github.com/FrancosCorporation/recruiters-apllication-example', color: 0xff7043 },
  { name: 'jogo_da_velha_ia', desc: 'Jogo da velha com IA em Java', url: 'https://github.com/FrancosCorporation/jogo_da_velha_ia', color: 0x9ccc65 },
  { name: 'chat_criptografado', desc: 'Chat P2P com criptografia em Java', url: 'https://github.com/FrancosCorporation/chat_criptografado', color: 0xba68c8 }
];

// O primeiro pad ficava em (40,40) — 5,6m do centro do laco: o disco e o
// cartaz de 14m apareciam POR DENTRO do tubo, tapando a pista na ida e na
// volta. Movido para (80,120), longe da estrutura.
export const PAD_POS = [
  [80, 120], [-40, -40], [40, -40], [120, -40], [120, 40], [120, 120], [40, 120],
  [-40, 120], [-120, 120], [-120, 40], [-120, -40], [-40, -120], [40, -120]
];

export const PICKUP_POS = [
  [-160, 40], [-160, -120], [-80, 40], [-80, -120],
  [0, 40], [0, -40], [0, 120],
  [80, 40], [80, -120], [160, 40], [160, -120],
  [-40, 0], [40, 0], [120, 0], [-120, 160]
];

export const ROADS = [-160, -80, 0, 80, 160];
export const WORLD_BOUND = 235;

export const CARS = [
  { name: 'NEON', color: 0x00d5ff, glow: 0x00e5ff, accel: 1.0, max: 34, grip: 1.0, spec: 'equilibrado' },
  { name: 'PHANTOM', color: 0xff2d95, glow: 0xff2d95, accel: 1.18, max: 40, grip: 0.85, spec: 'veloz, solta a traseira' },
  { name: 'TANK', color: 0x39ff88, glow: 0x39ff88, accel: 0.9, max: 29, grip: 1.25, spec: 'firme e estavel' }
];
