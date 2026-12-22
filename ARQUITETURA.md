# Como o código está organizado

Sem build: o navegador carrega `index.html`, que importa `src/main.js`, que
carrega os módulos **nesta ordem**. A ordem importa porque a cidade é sorteada
com semente fixa; trocar módulos de lugar muda o mapa.

| Ordem | Arquivo (`src/`) | O que tem dentro |
| ---: | --- | --- |
| — | `config.js` | Repositórios, posições no mapa e carros. **Para incluir um projeto, comece aqui.** |
| — | `mundo.js` | Registro compartilhado (ver abaixo) |
| 1 | `estado.js` | Estado da corrida, teclas e gamepad |
| 2 | `nucleo.js` | Renderer, cena, câmera, reflexos, detecção de aparelho fraco |
| 3 | `ceu.js` | Luzes, céu, estrelas, lua |
| 4 | `ruas.js` | Chão, avenidas, faixas, poças |
| 5 | `predios.js` | Prédios, janelas, postes |
| 6 | `looping.js` | Rampas, looping e volta fantasma |
| 7 | `pracas.js` | Praças dos repositórios e banners |
| 8 | `fases-mapa.js` | Definição das fases, dificuldades e portais |
| 9 | `rivais.js` | IA dos rivais e navegação pelas ruas |
| 10 | `fases.js` | Começo, andamento e fim das fases |
| 11 | `carro.js` | Modelo 3D do carro e coletáveis |
| 12 | `transito.js` | Trânsito, fumaça, faíscas, dano |
| 13 | `clima.js` | Chuva, asfalto molhado, rastro das lanternas |
| 14 | `cinema.js` | Planos de câmera, abertura, chefão, tecla C |
| 15 | `chefao-corpo.js` | Modelo e sensores do SEGV |
| 16 | `ia-llm.js` | Cérebro LLM opcional (WebLLM) |
| 17 | `chefao.js` | Luta contra o SEGV |
| 18 | `audio.js` | Marcas de pneu e som procedural |
| 19 | `controles.js` | Teclado, toque, gamepad, garagem |
| 20 | `hud.js` | Painel, pontuação, avisos, minimapa |
| 21 | `pos-processamento.js` | Bloom, correção de cor, qualidade adaptativa |
| 22 | `fisica.js` | Passo fixo: direção, colisão, looping, coleta |
| 23 | `apresentacao.js` | Câmera de corrida e HUD a cada quadro |
| 24 | `principal.js` | Laço principal e ganchos de `?debug=1` |

Estilos em `src/style.css`.

## `mundo.js`

Um módulo só importa de quem vem **antes** dele. Para o resto existe `mundo`:

- função ou valor usado antes de o dono carregar: o dono faz `mundo.x = x`;
- variável alterada por mais de um módulo (`mundo.shake`, `mundo.boss`): vive só em `mundo`.

Para achar a origem, procure `mundo.x =`.

## Um quadro

`principal.js` → `update()` (60 Hz, `fisica.js`) → `present()` → `cinema()` →
`clima()` → `composer.render()`.

## O que ainda dá para melhorar

`update()` em `fisica.js` continua sendo uma função muito longa (direção,
looping, colisões e coleta juntos), e `mundo` deveria encolher com o tempo.
