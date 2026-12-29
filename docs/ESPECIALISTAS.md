# Especialistas por linguagem — Peão Fraco

Regra de Daniel (2026-12-29): os especialistas por linguagem **substituem**
os agentes genéricos de front-end e back-end — não existe agente de front
nem de back nesta equipe. No lugar deles, um especialista para cada
linguagem (.py, .html, .js, .css, .md, .c#, .c++ e qualquer outra que o
projeto usar). Cada especialista cuida **só** dos arquivos da sua linguagem.
Correção em um arquivo vai para o especialista daquela linguagem, nunca
para outro agente mexer de quebra. Um agente por arquivo continua valendo
dentro da linguagem. O agente de integração/end coordena contratos entre
linguagens, mas não edita arquivo de linguagem nenhuma.

## Mapa deste projeto

A construção do Peão Fraco segue este mapa: nada de "agente de front"
cuidando de HTML+CSS juntos, nem "agente de back" cuidando da lógica —
HTML é do especialista .html, CSS do .css, toda a lógica/dados do .js,
a geração das posições do .py e a documentação do .md.

| Especialista | Arquivos dele | Papel no Peão Fraco |
|---|---|---|
| **.html** | `index.html` | Estrutura, contrato de ids, textos fixos da interface |
| **.css** | `css/style.css` | Visual, tabuleiro, alto contraste, selo VOCÊ, responsivo |
| **.js** | `js/game.js` | Lógica/integração: Diário, Ciclo, rating, save, conquistas, tutorial |
| **.js** | `js/positions.js` | Dados gerados: 59 posições autorais (`pf2-001`…`pf2-059`) — arquivo gerado pelo .py, conferido pelo .js; não editar à mão |
| **.js** | `js/pieces.js` | Peças SVG desenhadas em código |
| **.js** | `js/audio.js` | Sons sintetizados via WebAudio |
| **.js** | `tools/validate-positions.mjs` | Validador das posições (.mjs é JavaScript, dono é o especialista .js) |
| **.py** | `tools/generate-positions.py` | Gerador das posições: templates paramétricos autorais que geram `js/positions.js`, com validação de legalidade, solução, desfecho e unicidade do 1º lance |
| **.md** | `README.md`, `docs/DESIGN.md`, `docs/ESPECIALISTAS.md` | Documentação: README, design/mecânica/contrato de dados e este mapa — só promete o que o jogo joga; o não implementado entra marcado como futuro |

## Contratos entre linguagens

- **.py → .js (posições):** `tools/generate-positions.py` gera
  `js/positions.js` no schema do contrato (`docs/DESIGN.md` §3):
  `id` `pf2-*`, `difficulty`, `theme`, `turn`, `pieces`, `solution` UCI,
  `explanation`, `hint`. Correção de posição nasce no template do .py e
  regenera o banco; o especialista .js confere o resultado com
  `node tools/validate-positions.mjs` e com o motor de `js/game.js`.
  Ninguém edita `js/positions.js` à mão.
- **.html ↔ .js (ids):** os ids que `js/game.js` procura nascem no
  `index.html` do especialista .html; mudança de id é tarefa coordenada
  dos dois, com contrato combinado antes.
- **.css ↔ .js (classes/estado):** classes de estado do tabuleiro
  (seleção, destino legal, captura, selo VOCÊ, alto contraste) são do
  .css; quem as liga/desliga é o .js. Nome de classe novo é contrato
  combinado antes.
- **.md ↔ todos (verdade do documento):** README e DESIGN descrevem a
  regra decidida e o comportamento real do jogo. Mudança de regra em
  qualquer linguagem só está pronta quando o .md alinhar — documento
  prometendo regra que o jogo não joga reprova na revisão.

## Linguagens não usadas aqui

- **.c# / .c++** — não chamados: o Peão Fraco é site estático
  (HTML/CSS/JS) para GitHub Pages, sem código nativo. O único código
  fora do navegador são as ferramentas em `tools/` (.py e .mjs), que
  rodam na máquina de quem desenvolve, não no jogo publicado.

## Como o comandante despacha

1. Bug ou melhoria chega → identificar a linguagem do arquivo afetado.
2. Despachar o especialista daquela linguagem, com função fechada naquele
   arquivo (ou nos arquivos dele, um por vez).
3. Mudança que cruza linguagens (ex.: novo botão = .html + .css + .js,
   nova posição = .py regenerando + .js conferindo, regra nova = código
   + .md alinhando) vira tarefas coordenadas pelo comandante, com
   contrato combinado antes — ninguém edita arquivo de outra linguagem.
4. Revisor revisa cada etapa e o testador joga; reprovação volta para o
   especialista dono do arquivo.
