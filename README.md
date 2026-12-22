# Repo Racer

Corrida arcade no navegador: três voltas numa ilha, largando no pôr do sol e chegando de noite. Os sete rivais e os outdoors da pista são os repositórios da FrancosCorporation.

**[Jogar agora](https://francoscorporation.github.io/repo-racer/)**

![Carros correndo à beira-mar no pôr do sol](preview.jpg)

## Controles

| Ação | Teclado | Controle | Celular |
| --- | --- | --- | --- |
| Dirigir | WASD ou setas | Analógico e gatilhos | Arraste no lado esquerdo |
| Drift, enche o nitro | Espaço | B ou RB | Drift |
| Nitro | Shift | X ou LB | Nitro |
| Câmera | C | Y | |
| Pausa | Esc | | |
| Som | M | | |

Andar no vácuo de um rival também enche o nitro. No fim da corrida, cada rival do resultado leva ao repositório dele.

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
```

A divisão dos arquivos está em [ARQUITETURA.md](ARQUITETURA.md), e as licenças de terceiros em [assets/CREDITOS.md](assets/CREDITOS.md). O jogo usa a licença [MIT](LICENSE).
