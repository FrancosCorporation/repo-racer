# Peças visuais para reaproveitar

Guia para levar partes deste jogo a outros projetos em three.js com WebGPU. Tudo é gerado por código, sem modelos 3D prontos. Os trechos usam a licença [MIT](../LICENSE).

| Peça | Arquivo | Para levar |
| --- | --- | --- |
| Água | `src/agua.js` | Copie o arquivo. Guia completo em [AGUA.md](AGUA.md) |
| Ruído | `src/ruido.js` | Copie o arquivo, não depende de nada |
| Céu e hora do dia | `src/luz.js` | Precisa de `ruido.js` e de `config.js` |
| Pessoas | `src/gente.js` | Troque a `scene` importada de `luz.js` pela sua |
| Partículas e imagem final | `src/efeitos.js` | Precisa de `luz.js` |
| Repetição em massa | `semeia` e `atualizaBlocos`, em `src/cenario.js` | Copie as duas funções |

## Céu e hora do dia

`defineHora(h)` vai de 0 (pôr do sol) a 2 (noite). A tabela `Q` guarda cinco momentos com cor do céu, do sol, das nuvens, névoa e intensidade das luzes; o resto é interpolado. Para um clima novo, mude as linhas da tabela.

`ceuBase(direcao)` devolve o céu sem nuvens. A névoa e a água usam a mesma função, por isso o horizonte combina sempre.

## Pessoas

São dois corpos, montados com tubos e esferas em `corpo()`. O processador só informa posição, direção e fase do passo; o shader dobra joelhos e cotovelos. Assim, cada corpo desenha todas as suas pessoas de uma vez.

Cada pessoa segue uma rota e muda de estado quando o carro ameaça:

| Estado | O que acontece |
| --- | --- |
| `ROTA` | Anda no caminho dela |
| `FOGE` | Previu a passagem do carro: vira o corpo e corre para o lado livre |
| `SALTA` | Percebeu tarde: arrancada curta, com o corpo inclinado |
| `OLHA` | Para e encara o carro |
| `VOLTA` | Caminha de volta, contornando o carro se ele estiver parado |

Duas regras evitam o efeito de "ser arremessado": a posição só muda pela velocidade da pessoa, com aceleração limitada, e nenhum passo passa de 6,5 m/s. Se o carro encosta devagar, quem freia é ele.

## Imagem final

`montaImagem(nivel)` aceita 0 (desenho direto), 1 e 2. Os níveis 1 e 2 somam brilho, borrão de velocidade nas bordas, cor e vinheta; o nível 2 acrescenta raios de sol e suavização de 4 amostras.

## O que mantém o jogo leve

- Repita objetos com instâncias, separadas em blocos por região, e esconda os blocos distantes.
- Prefira ler uma textura de ruído a calcular ruído no shader.
- Calcule na abertura o que se repete, como as ondas.
- Use no máximo 8 buffers de vértices por malha, limite padrão do WebGPU. As pessoas usam 7.
- Meça sempre alternando a versão antiga e a nova. Uma medição isolada varia muito com o que mais estiver aberto.
