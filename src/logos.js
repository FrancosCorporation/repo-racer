/* Um símbolo para cada repositório, em SVG. O jogo usa nas fachadas, e
   `npm run logos` grava os mesmos desenhos em assets/logos/.
   Grade de 96: B é o traço claro, C a cor da marca, D o detalhe. */
const B = '#fff', t = (d, w = 7, c = B) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`, f = (d, c = B) => `<path d="${d}" fill="${c}"/>`;
const bola = (x, y, r, c = B) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`, ret = (x, y, w, h, r = 0, c = B) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`;
const D = '#ffd166';
const DESENHO = {
  // monitor com o sol nascendo na base da tela
  'brightness-control': () => t('M17 22h62v42H17z', 7) + t('M36 79h24', 7) + `<path d="M32 60a16 16 0 0 1 32 0z" fill="${D}"/>` + t('M48 37v-4M31.5 44l-3-3M64.5 44l3-3', 5, D),
  // controle com um prompt de terminal no lugar do touchpad
  ds4linux: (c) => f('M28 28h40c11 0 16 8 18 19l3 16c2 10-9 15-15 7l-7-9H29l-7 9c-6 8-17 3-15-7l3-16c2-11 7-19 18-19z') + ret(35, 33, 26, 16, 3, c) + t('M39.5 37.5l4 3.5-4 3.5M47.5 45h7', 2.8, D) + bola(24, 45, 5, c) + bola(72, 45, 5, c),
  // barras de voz que formam um V
  FrancosVox: () => [[16, 20, 26], [29, 28, 32], [42, 38, 36], [54, 38, 36], [67, 28, 32], [80, 20, 26]].map(([x, y, h], i) => ret(x - 4.5, y, 9, h, 4.5, i > 1 && i < 4 ? D : B)).join(''),
  // dois prédios entre chaves de código
  condominio_api: (c) => t('M23 20c-8 0-9 4-9 11 0 9-1 14-6 17 5 3 6 8 6 17 0 7 1 11 9 11M73 20c8 0 9 4 9 11 0 9 1 14 6 17-5 3-6 8-6 17 0 7-1 11-9 11', 6) + ret(30, 26, 19, 48, 2) + ret(52, 42, 15, 32, 2, D) + [34, 45, 56].map((y) => ret(34, y - 2, 4, 6, 0, c) + ret(41, y - 2, 4, 6, 0, c)).join('') + ret(57, 49, 5, 5, 0, c) + ret(57, 59, 5, 5, 0, c),
  // etiqueta de preço com seta de alta
  api_django_vendas: (c) => f('M15 20a5 5 0 0 1 5-5h26l35 35a6 6 0 0 1 0 8L58 81a6 6 0 0 1-8 0L15 46z') + bola(29, 29, 6, c) + t('M39 59l9-9 6 6 11-11M57 44l8.500 1-.5 8.500', 5.5, c),
  // contêiner em hexágono com o botão de rodar
  api_nest_run_container: (c) => f('M48 9l34 19.500v39L48 87 14 67.500v-39z') + t('M14 29l34 19 34-19M48 48v38', 4, c) + f('M57 54v19l15-17z', D) + t('M23 42v22M31 46.500v22M39 51v22', 3.500, c),
  // jogo da velha com a linha vencedora ligada em rede
  jogo_da_velha_ia: () => t('M36 14v68M60 14v68M14 36h68M14 60h68', 5) + t('M24 72L72 24', 5, D) + bola(24, 72, 8, D) + bola(48, 48, 8, D) + bola(72, 24, 8, D) + t('M19 19l10 10M29 19L19 29', 5),
  // folha cuja nervura é um cifrão
  api_mongodb_query_money: (c) => f('M48 6c20 18 27 32 27 45 0 16-11 26-23 29l-2 11h-4l-2-11c-12-3-23-13-23-29C21 38 28 24 48 6z') + t('M57 41c-1-5-5-7-9.500-7-5 0-9 2.500-9 7.500 0 10 19 5 19 15 0 5-4.500 8-9.500 8s-9.500-2.500-10-8M48 27v44', 5, c),
  // tabela em que a última coluna vira gráfico
  analisador_csv: (c) => f('M20 10h38l20 20v50a6 6 0 0 1-6 6H20a6 6 0 0 1-6-6V16a6 6 0 0 1 6-6z') + f('M58 10l20 20H62a4 4 0 0 1-4-4z', D) + ret(24, 58, 10, 18, 1, c) + ret(41, 47, 10, 29, 1, c) + ret(58, 38, 10, 38, 1, c) + t('M24 24h18M24 35h11', 5, c),
  // sacola com D
  doben_eccomerce_store: (c) => f('M20 32h56l6 46a7 7 0 0 1-7 8H21a7 7 0 0 1-7-8z') + t('M34 40V27a14 14 0 0 1 28 0v13', 6) + t('M34 40v-8M62 40v-8', 6, c) + t('M39 49v25h6c17 0 17-25 0-25z', 6.500, c),
  // lupa que encontra uma pessoa
  'recruiters-example': (c) => bola(42, 42, 31) + t('M66 66l17 17', 12) + bola(42, 34, 9, c) + f('M24 60c1-12 9-16 18-16s17 4 18 16c-10 9-26 9-36 0z', c),
  // balão de conversa com fechadura
  chat_criptografado: (c) => f('M20 14h56a9 9 0 0 1 9 9v36a9 9 0 0 1-9 9H46L28 84V68h-8a9 9 0 0 1-9-9V23a9 9 0 0 1 9-9z') + bola(48, 35, 8.500, D) + f('M44.500 38h7l4 17h-15z', D),
  // cavalo de xadrez com olho de circuito
  xadrez_ia: (c) => f('M30 78c0-16 14-21 15-33-6 5-12 5-16 10-3 3-9 2-11-2-1-3 0-5 2-8l14-20c2-4 5-7 9-8l1-8 8 7c17 3 26 17 26 35 0 11-4 17-4 27z') + ret(24, 80, 54, 8, 3) + bola(43, 31, 4, c) + t('M47 31h9l7 8v12', 3.500, D) + bola(63, 54, 4, D)
};
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
export const simbolo = (nome, cor) => DESENHO[nome]?.(hex(cor)) ?? '';
export const svgLogo = (nome, cor, raio = 20, lado = 256) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="${lado}" height="${lado}" role="img" aria-label="${nome}"><rect width="96" height="96" rx="${raio}" fill="${hex(cor)}"/><g transform="translate(48 48) scale(.8) translate(-48 -48)">${simbolo(nome, cor)}</g></svg>`;
export const imagem = async (nome, cor) => { const i = new Image(); i.src = 'data:image/svg+xml,' + encodeURIComponent(svgLogo(nome, cor, 0)); await i.decode(); return i; };
