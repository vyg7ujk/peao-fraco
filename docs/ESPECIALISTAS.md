# Especialistas por linguagem — Peão Fraco

Regra de Daniel (2026-12-29): os especialistas por linguagem **substituem**
os agentes genéricos de front-end e back-end — não existe agente de front
nem de back nesta equipe. No lugar deles, um especialista para cada
linguagem (.py, .html, .js, .css, .c#, .c++ e qualquer outra que o projeto
usar). Cada especialista cuida **só** dos arquivos da sua linguagem.
Correção em um arquivo vai para o especialista daquela linguagem, nunca
para outro agente mexer de quebra. Um agente por arquivo continua valendo
dentro da linguagem. O agente de integração/end coordena contratos entre
linguagens, mas não edita arquivo de linguagem nenhuma.

## Mapa deste projeto

A construção do Peão Fraco segue este mapa: nada de "agente de front"
cuidando de HTML+CSS juntos, nem "agente de back" cuidando da lógica —
HTML é do especialista .html, CSS do .css e toda a lógica/dados do .js.

| Especialista | Arquivos dele | Papel no Peão Fraco |
|---|---|---|
| **.html** | `index.html` | Estrutura, contrato de ids, textos fixos da interface |
| **.css** | `css/style.css` | Visual, tabuleiro, alto contraste, selo VOCÊ, responsivo |
| **.js** | `js/game.js` | Lógica/integração: Diário, Ciclo, rating, save, conquistas |
| **.js** | `js/positions.js` | Dados: 72 posições autorais |
| **.js** | `js/pieces.js` | Peças SVG desenhadas em código |
| **.js** | `js/audio.js` | Sons sintetizados via WebAudio |
| **.js** | `tools/validate-positions.mjs` | Validador das posições (.mjs é JavaScript, dono é o especialista .js) |

## Linguagens não usadas aqui

- **.py** — sem script Python neste projeto. Se um dia houver script de
  geração de posições em Python, ele nasce na mão do especialista .py
  (ex.: `tools/gerar-posicoes.py`), e o `js/positions.js` gerado continua
  sendo conferido pelo especialista .js.
- **.c# / .c++** — não chamados: o Peão Fraco é site estático
  (HTML/CSS/JS) para GitHub Pages, sem código nativo.

## Como o comandante despacha

1. Bug ou melhoria chega → identificar a linguagem do arquivo afetado.
2. Despachar o especialista daquela linguagem, com função fechada naquele
   arquivo (ou nos arquivos dele, um por vez).
3. Mudança que cruza linguagens (ex.: novo botão = .html + .css + .js)
   vira três tarefas coordenadas pelo comandante, com contrato combinado
   antes — ninguém edita arquivo de outra linguagem.
4. Revisor revisa cada etapa e o testador joga; reprovação volta para o
   especialista dono do arquivo.
