# Arquitetura

O navegador carrega `index.html`, `jogo.css`, `jogo.js` e `assets/`. Os dois arquivos `jogo.*` são gerados de `src/` por `npm run build`; não edite à mão.

| Arquivo em `src/` | O que faz |
| --- | --- |
| `config.js` | Repositórios, carros, dificuldades, traçado da pista |
| `pista.js` | Curva da pista e conversão entre (metros percorridos, metros do eixo) e o mundo |
| `luz.js` | Renderizador, céu, sol, lua, névoa e a passagem do pôr do sol à noite |
| `terreno.js` | Ilha, mar e asfalto |
| `cenario.js` | Árvores, ponte, galeria, vila, farol, outdoors, público |
| `carro.js` | Modelo do carro |
| `corrida.js` | Física, rivais, contato e classificação |
| `efeitos.js` | Partículas e acabamento de imagem |
| `som.js` | Motor, pneus, vento e música, tudo sintetizado |
| `entrada.js` | Teclado, controle e toque |
| `interface.js` | Menu, painel, minimapa e resultado |
| `main.js` | Estados, câmeras, qualidade automática e laço principal |

## Desempenho

- Usa WebGPU e cai sozinho para WebGL 2 onde não houver.
- A física roda a 120 passos por segundo, separada da imagem.
- A cada 60 quadros o jogo mede a mediana. Se passar do limite, baixa a resolução; se isso não ajudar, o gargalo é o processador, e ele encurta o alcance do cenário.
- O cenário é instanciado em blocos, e os distantes não são desenhados.

## Endereços úteis

- `?leve` começa na qualidade baixa.
- `?webgl` força o WebGL 2.
- `?debug` expõe `window.t` no console e não grava recordes.
