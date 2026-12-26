# Campo minado

O campo minado clássico em JavaScript puro, sem nenhuma biblioteca e sem etapa de build.

**[Jogar](https://rodrigo-brasil.github.io/campo-minado/)** · [In English](https://rodrigo-brasil.github.io/campo-minado/?lang=en)

![Partida em andamento](docs/preview.webp)

## O que tem

- Três níveis: 9×9 com 10 minas, 16×16 com 40 e 30×16 com 99. Em telas estreitas o tabuleiro fica em pé
- O primeiro clique nunca é uma mina
- Clicar em um número já cercado de bandeiras abre os vizinhos
- Mouse, toque (segure para marcar) e teclado (setas, Enter, `F`, `N`)
- Recorde por nível, salvo no navegador
- Português e inglês, tema claro e escuro, e respeito a quem prefere menos movimento

## Como o código se divide

| Arquivo | Papel |
| --- | --- |
| `js/game.js` | Regras do jogo, sem tocar na página |
| `js/main.js` | Desenho, entrada do jogador e cronômetro |
| `js/text.js` | Textos em português e inglês |
| `js/storage.js` | Recordes e preferências |

## Rodar

```sh
npm start   # servidor local
npm test    # testes das regras, com o test runner do Node
```

A fonte Geist está em `fonts/` com a licença OFL.
