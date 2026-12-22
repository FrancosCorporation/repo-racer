# Água

Mar em tempo real para three.js com WebGPU, em um único arquivo: [`src/agua.js`](../src/agua.js). Ele não importa nada do jogo, então serve para outros projetos.

![Onda quebrando na praia do jogo](agua-praia.jpg)

**[Ver só a água funcionando](https://francoscorporation.github.io/repo-racer/exemplos/agua.html)**. O código desse exemplo está em [`exemplos/agua.js`](../exemplos/agua.js) e é o melhor ponto de partida.

![Exemplo isolado, com um casco navegando](agua-exemplo.jpg)

## Levar para outro projeto

1. Copie `src/agua.js`. A única dependência é o `three` (testado na versão 0.187.0).
2. Use `WebGPURenderer`. Ele cai sozinho para WebGL 2 onde não houver WebGPU.
3. Crie a água com o ambiente da sua cena:

```js
import { criaAgua } from './agua.js';

const agua = criaAgua({ U, ceu, ruido, leve: false });

const m = new THREE.MeshBasicNodeMaterial();
const P = positionLocal.xz.add(cameraPosition.xz);      // a malha acompanha a câmera
m.positionNode = vec3(P.x, agua.ondulacao(P).add(agua.rastro(P, 0).z), P.y);
m.colorNode = vec4(agua.pintaMar(float(14), vec2(0), float(0)).opaca, 1); // 14 m de fundo

const mar = new THREE.Mesh(agua.malha(), m);
mar.frustumCulled = false;
scene.add(mar);

// a cada quadro
agua.mare.value = segundos;
agua.molhaCarro(barco, lamina, dt); // opcional: rastro
```

### O que você entrega

| Parâmetro | O que é |
| --- | --- |
| `U.sol` | Uniform `vec3`: direção do sol, normalizada |
| `U.corSol`, `U.horizonte`, `U.zenite` | Uniforms de cor. Trocar essas cores muda a hora do dia |
| `U.disco` | 1 com sol visível, 0 sem sol |
| `U.noite` | 0 de dia, 1 à noite. Liga o reflexo da lua |
| `ceu(direcao)` | Função TSL que devolve a cor do céu. É o que a água reflete |
| `ruido(uv)` | Função TSL que devolve um `vec4` de ruído que se repete. Espalha as áreas com mais e menos vento |
| `leve` | `true` para celular: metade da resolução do espectro e malha menor |

### O que você recebe

| Peça | Uso |
| --- | --- |
| `mare` | Relógio da água, em segundos. Pause ou acelere por ele |
| `malha()` | Anéis centrados na câmera: triângulos pequenos perto, grandes no horizonte (raio de 7 km) |
| `ondulacao(xz)` | Altura das ondas no shader de vértices |
| `nivel(x, z)` | A altura das ondas no JavaScript, para barcos e boias |
| `pintaMar(prof, inc, cob, crista)` | Cor da água. Ver abaixo |
| `renda(xz, cob)` | Espuma rendada para cobertura de 0 a 1 |
| `caustica(xz)` | Rede de luz para o fundo raso |
| `molhaCarro(c, lamina, dt)` | Simula o rastro. `c` tem `x, z`, direção unitária `fx, fz` e velocidade `v`; `lamina` é a água sob ele, em metros |
| `rastro(xz, nivel)` | Resultado do rastro: `xy` inclinação, `z` altura, `w` espuma. Passe `0` em `nivel` no shader de vértices |

`pintaMar` recebe a profundidade em metros, uma inclinação extra em xz (`vec2`), a cobertura de espuma e quanto a crista é fina. Devolve:

- `opaca`: cor pronta, com o fundo de areia já embutido. Use no mar aberto.
- `rasa` e `alfa`: para material transparente sobre um fundo desenhado por você, como a areia da praia.

## Como funciona

**1. Ondas.** Na abertura, o arquivo sorteia um espectro de vento (Phillips, 6,5 m/s) e aplica uma transformada de Fourier inversa. São 48 quadros de 128 × 128 cobrindo 58 m e 8 s. As frequências são arredondadas para múltiplos inteiros do ciclo, por isso o último quadro emenda no primeiro. Tudo vai para uma textura em camadas, e durante o jogo só há leitura de textura.

**2. Repetição escondida.** O mesmo bloco é lido em três tamanhos (110 m, 58 m e 13 m), girados e com velocidades diferentes. O ruído de vento varia a força das ondinhas por região.

**3. Cor.** Quatro partes somadas:

- reflexo do céu, mais forte em ângulo rasante (Fresnel);
- brilho do sol, que se quebra em cintilação porque cada ondinha tem sua inclinação;
- absorção por profundidade: o vermelho some primeiro, e o raso fica claro e esverdeado;
- luz atravessando a crista contra o sol, que dá o verde-água das ondas.

Longe da câmera as ondas ficam menores que um pixel. Ali elas viram aspereza, o que evita cintilação falsa no horizonte.

**4. Espuma.** Uma textura de células dá a renda. A cobertura funciona como corte: ao diminuir, a espuma rasga em fios até sumir.

**5. Rastro.** Uma grade de 96 × 96 (35 m de lado) resolve a equação da onda no processador e acompanha o veículo. Ela dorme quando ninguém está na água.

## A praia

A arrebentação fica em [`src/praia.js`](../src/praia.js), porque depende do desenho da costa:

- `ondaTSL` (placa de vídeo) e `nivelMar` (JavaScript) são a mesma conta. **Mudou uma, mude a outra**, senão o carro afunda fora da onda que aparece.
- Ao largo a onda é redonda; perto da areia fica íngreme, tomba para a frente e quebra.
- A espuma tem três partes: frente da onda, rastro que se desfaz e linha da beira.
- Só a areia fora da água espelha. A submersa é fosca: quando ela também brilhava, aparecia um clarão branco por baixo do mar.

## Ajustes

| Quero | Onde mexer em `agua.js` |
| --- | --- |
| Mar mais agitado ou mais calmo | `ESC.alt` (altura) e `ESC.incl` (inclinação) |
| Outro vento | `6.5 * 6.5` em `L` (velocidade ao quadrado) e a direção em `dir` |
| Água de outra cor | `funda` e `verde`, em `pintaMar` |
| Água mais turva ou mais cristalina | Os três números de `passa` e o `.62` de `T1` e `rasa` |
| Sol mais concentrado ou mais espalhado | `asp` e o multiplicador de `lobo(U.sol, ...)` |
| Mais ou menos espuma em alto-mar | `quebra` |
| Lagoa ou piscina | Reduza `ESC.alt` e `ESC.incl` e use profundidade pequena |

## Custo e limites

- Medido em uma Radeon RX 6750 XT, 1600 × 900, qualidade alta e sem limite de quadros: 250 a 299 fps na praia, contra 240 a 298 fps com o mar antigo. A diferença ficou dentro da variação entre medições.
- A textura das ondas ocupa cerca de 3 MB, ou 4 MB com as versões reduzidas. No modo leve, cerca de 0,5 MB.
- A água reflete o céu, não os objetos. Prédio ou barco refletido exigiria desenhar a cena outra vez.
- Não há visão debaixo d'água.
- `nivel` acompanha as duas ondulações grandes. Não inclui as ondinhas, o rastro nem a arrebentação da praia.
- Falta medir em celular de verdade e em computador fraco.
