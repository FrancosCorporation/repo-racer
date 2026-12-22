# Arquitetura

O navegador carrega `index.html`, `jogo.css`, `jogo.js` e `assets/`. Os dois arquivos `jogo.*` são gerados de `src/` por `npm run build`; não edite à mão.

| Arquivo em `src/` | O que faz |
| --- | --- |
| `config.js` | Repositórios, carros, dificuldades, malha da cidade, traçado das pistas |
| `pista.js` | As três pistas, os acessos à cidade e a conversão entre (metros percorridos, metros do eixo) e o mundo |
| `luz.js` | Renderizador, céu, sol, lua, névoa e a passagem do pôr do sol à noite |
| `agua.js` | Ondas, cor da água, espuma e rastro. Independente do jogo: ver [docs/AGUA.md](docs/AGUA.md) |
| `ruido.js` | Textura de ruído usada por céu, água e terreno |
| `terreno.js` | Ilha, mar aberto e asfalto |
| `cenario.js` | Árvores, ponte, galeria, vila, farol, outdoors, público |
| `cidade.js` | Prédios, lojas, vagas, arcos dos eventos e barreiras |
| `praia.js` | Calçadão, areia, ondas, quiosques e guarda-sóis |
| `gente.js` | Pedestres, banhistas e torcida: corpo, animação e reação ao carro |
| `logos.js` | Logo de cada repositório, em SVG |
| `carro.js` | Os três modelos de carro |
| `estudio.js` | Garagem, com o carro sempre inteiro na área livre da tela |
| `livre.js` | Direção livre, colisão com prédios, vagas e trânsito |
| `corrida.js` | Física da corrida, rivais, contato e classificação |
| `efeitos.js` | Partículas e acabamento de imagem |
| `som.js` | Motor, pneus, vento e música, tudo sintetizado |
| `entrada.js` | Teclado, controle e toque |
| `interface.js` | Menu, painel, convites, mapas e resultado |
| `main.js` | Estados, câmeras, qualidade automática e laço principal |

Para usar a água, o céu ou as pessoas em outro projeto, comece por [docs/RENDERS.md](docs/RENDERS.md).

## Desempenho

- Usa WebGPU e cai sozinho para WebGL 2 onde não houver.
- A física roda a 120 passos por segundo, separada da imagem.
- A cada 60 quadros o jogo mede a mediana. Se passar do limite, baixa a resolução; se isso não ajudar, o gargalo é o processador, e ele encurta o alcance do cenário.
- O cenário é instanciado em blocos, e os distantes não são desenhados.

## Endereços úteis

- `?leve` começa na qualidade baixa.
- `?webgl` força o WebGL 2.
- `?debug` expõe `window.t` no console e não grava recordes.
