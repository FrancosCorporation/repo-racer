# Resumo | repo-racer

O que é o projeto, como operar e decisões tomadas.

## Consolidado em 22/12/2026

Extraído dos documentos soltos do projeto; a origem está entre parênteses. Os originais estão em `.quarentena/2026-12-22/repo-racer/` e no histórico do git. Datas e estados são os da época de cada documento.

- O navegador carrega `index.html`, `jogo.css`, `jogo.js` e `assets/`. Os dois arquivos `jogo.*` são gerados de `src/` por `npm run build`; não edite à mão (ARQUITETURA.md).
- A arquitetura do jogo é modular, com arquivos específicos em `src/` para cada componente: configuração, pista, iluminação, água, ruído, terreno, cenário, cidade, praia, gente, logos, carros, estúdio, livre, corrida, efeitos, som, entrada e interface (ARQUITETURA.md).
- Para usar a água, céu ou pessoas em outro projeto, comece por [docs/RENDERS.md](docs/RENDERS.md) (ARQUITETURA.md).
- O jogo usa WebGPU e cai sozinho para WebGL 2 onde não houver (ARQUITETURA.md).
- A física roda a 120 passos por segundo, separada da imagem (ARQUITETURA.md).
- A cada 60 quadros o jogo mede a mediana. Se passar do limite, baixa a resolução; se isso não ajudar, o gargalo é o processador, e ele encurta o alcance do cenário (ARQUITETURA.md).
- O cenário é instanciado em blocos, e os distantes não são desenhados (ARQUITETURA.md).
- `?leve` começa na qualidade baixa (ARQUITETURA.md).
- `?webgl` força o WebGL 2 (ARQUITETURA.md).
- `?debug` expõe `window.t` no console e não grava recordes (ARQUITETURA.md).
- Texturas `asphalt_02`, `aerial_grass_rock`, `rock_face_03` e `coast_sand_01`: [Poly Haven](https://polyhaven.com), CC0. Reduzidas para 512 px (assets/CREDITOS.md).
- Fonte Barlow Condensed: Jeremy Tribby, [SIL Open Font License 1.1](https://openfontlicense.org) (assets/CREDITOS.md).
- [three.js](https://threejs.org) 0.187, licença MIT, embutido em `jogo.js` (assets/CREDITOS.md).
- Carros, cidade, logos, sons e música são gerados por código deste repositório (assets/CREDITOS.md).
- Guia para levar partes deste jogo a outros projetos em three.js com WebGPU. Tudo é gerado por código, sem modelos 3D prontos. Os trechos usam a licença [MIT](../LICENSE) (docs/RENDERS.md).
- `defineHora(h)` vai de 0 (pôr do sol) a 2 (noite). A tabela `Q` guarda cinco momentos com cor do céu, do sol, das nuvens, névoa e intensidade das luzes; o resto é interpolado (docs/RENDERS.md).
- `ceuBase(direcao)` devolve o céu sem nuvens. A névoa e a água usam a mesma função, por isso o horizonte combina sempre (docs/RENDERS.md).
- Pessoas são dois corpos, montados com tubos e esferas em `corpo()`. O processador só informa posição, direção e fase do passo; o shader dobra joelhos e cotovelos. Assim, cada corpo desenha todas as suas pessoas de uma vez (docs/RENDERS.md).
- Cada pessoa segue uma rota e muda de estado quando o carro ameaça: ROTA, FOGE, SALTA, OLHA, VOLTA (docs/RENDERS.md).
- Duas regras evitam o efeito de "ser arremessado": a posição só muda pela velocidade da pessoa, com aceleração limitada, e nenhum passo passa de 6,5 m/s. Se o carro encosta devagar, quem freia é ele (docs/RENDERS.md).
- `montaImagem(nivel)` aceita 0 (desenho direto), 1 e 2. Os níveis 1 e 2 somam brilho, borrão de velocidade nas bordas, cor e vinheta; o nível 2 acrescenta raios de sol e suavização de 4 amostras (docs/RENDERS.md).
- Repita objetos com instâncias, separadas em blocos por região, e esconda os blocos distantes (docs/RENDERS.md).
- Prefira ler uma textura de ruído a calcular ruído no shader (docs/RENDERS.md).
- Calcule na abertura o que se repete, como as ondas (docs/RENDERS.md).
- Use no máximo 8 buffers de vértices por malha, limite padrão do WebGPU. As pessoas usam 7 (docs/RENDERS.md).
- Meça sempre alternando a versão antiga e a nova. Uma medição isolada varia muito com o que mais estiver aberto (docs/RENDERS.md).
