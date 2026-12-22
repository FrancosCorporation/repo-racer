# Repo Racer

Uma cidade à beira-mar para explorar de carro, no navegador. Os 13 repositórios da FrancosCorporation são lojas: estacione na vaga e entre. Três eventos na rua levam às corridas.

**[Jogar agora](https://francoscorporation.github.io/repo-racer/)**

![Carro vermelho na cidade, em frente à loja de um repositório](preview.jpg)

## Controles

| Ação | Teclado | Controle | Celular |
| --- | --- | --- | --- |
| Dirigir | WASD ou setas | Analógico e gatilhos | Arraste no lado esquerdo |
| Drift, enche o nitro | Espaço | B ou RB | Drift |
| Nitro | Shift | X ou LB | Nitro |
| Entrar na loja, no evento ou na garagem | E | Direcional para cima | Botão na tela |
| Câmera | C | Y | |
| Voltar para a rua | R | | |
| Pausa | Esc | | |
| Som | M | | |

S ou seta para baixo freia e dá ré.

A avenida principal termina na praia: atravesse a pista, passe pelo calçadão e desça até a água. Se o carro for fundo demais, volta para a avenida.

## Corridas

| Pista | Volta | Como é |
| --- | --- | --- |
| Costa | 3,0 km | A volta da ilha, do pôr do sol à noite |
| Centro | 1,4 km | Curvas de 90 graus entre os prédios, à noite |
| Serra | 1,2 km | Subida estreita e descida em curvas |

São três voltas contra sete rivais, em três dificuldades. Andar no vácuo de um rival enche o nitro.

## Rodar no computador

```bash
git clone https://github.com/FrancosCorporation/repo-racer.git
cd repo-racer
python3 -m http.server --bind 127.0.0.1 8080
```

Abra `http://localhost:8080`. Com Docker: `docker compose up --build`.

## Mexer no código

```bash
npm install
npm run dev     # recompila a cada recarga, em http://127.0.0.1:8080
npm run build   # gera jogo.js e jogo.css, que vão no commit
npm run logos   # gera assets/logos/*.svg
```

A divisão dos arquivos está em [ARQUITETURA.md](ARQUITETURA.md), o guia para reaproveitar a água e os outros efeitos em [docs/RENDERS.md](docs/RENDERS.md), e as licenças de terceiros em [assets/CREDITOS.md](assets/CREDITOS.md). O jogo usa a licença [MIT](LICENSE).
