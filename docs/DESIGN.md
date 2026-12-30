# Peão Fraco — Design

> Documento de game design, mecânicas, contrato de dados, progressão e tutorial.
> PC primeiro, GitHub Pages, protótipo rápido. Nada aqui autoriza publicação: Daniel dá o ok final.
> Regra de ouro deste documento: ele só promete o que o jogo joga. O que ainda não existe está marcado como **futuro** (§14), nunca descrito como pronto.

## 0. A reforma — “É para fazer o lance” (2026-12-29)

Correção do Daniel, registrada como decisão central do jogo:

> **“É para fazer o lance.”**

A v1 pedia só clicar na peça fraca. Isso treinava o olho, mas parava um passo antes do xadrez de verdade. A reforma muda a ação central e mantém o resto do esqueleto:

| | Antes | Agora |
|---|---|---|
| Ação do jogador | Clicar na peça fraca | **Fazer o lance tático no tabuleiro**: selecionar a peça e clicar/arrastar para a casa de destino |
| Sequência | Uma posição, um clique | A tática pode continuar: o **adversário responde** e o jogador faz o lance seguinte, até fechar a solução |
| Resposta da posição | Campo `weak` (casa da peça fraca) | **`solution` em UCI**, alternando jogador/adversário (§3) |
| Erro de lance | — | Lance legal errado **explica o porquê, marca a posição como falhada e permite tentar de novo** (§2) |
| Nome/tagline | “Bate o olho. Acha a peça fraca.” | **“Faça o lance”** — bate o olho, acha o peão fraco, faz o lance |
| EU SOU ESSE | Marcava o lado caçador | Marca o **lado que o jogador joga** (lado a mover na posição) |

O esqueleto que a reforma mantém, já nas regras decididas pelo comandante:

- **Diário:** 10 posições, seed do dia igual para todo mundo, **sem teto de tempo** — cronômetro contando para cima, registrado no resultado (§5).
- **Ciclo:** conjunto fixo de 30 posições repetido cada vez mais rápido; **recorde só com ≥ 27/30 limpas** (§6).
- **Rating local Elo K=32 desde 1000, piso 100, liquidado em toda apresentação** no Diário e no Ciclo — estreia ou repetida; tutorial e revisão voltar/avançar não valem — no primeiro erro, na dica nível 2 ou ao revelar, ou na conclusão limpa, com teto anti-farm de ganho líquido de **+24 por posição** (§7).
- **Dica nível 1 grátis; nível 2 custa o limpa. Revelar conta falha** (§2).
- **Tutorial jogável de 4 lições**, com isca defendida e botão de pular, fora do banco avaliável (§4).
- **11 conquistas** (§9), as reais de `js/game.js`.
- **EU SOU ESSE** (selo “VOCÊ” + moldura) e **alto contraste** em botões separados (§12).
- **Banco atual: 59 posições autorais validadas** (`pf2-001`…`pf2-059`), geradas por `tools/generate-positions.py` — nenhuma posição, texto ou nome de terceiros (§3, §13).

### Layout — página de puzzles

Layout estilo página de puzzles, com identidade própria: barra superior simples, tabuleiro grande à esquerda e painel lateral à direita. A disposição é exatamente esta:

- **Em cima do tabuleiro:** de quem é a vez e o objetivo da posição.
- **Embaixo do tabuleiro, nesta ordem:** os botões de voltar/avançar entre posições, o rating local (provisório) e quanto ganhou/perdeu nele, e o botão de dica.
- **Embaixo disso:** a dica e a solução — a mensagem/explicação e o revelar.
- **Painel lateral direito:** o modo Diário/Ciclo, o progresso, o tempo, os lances, o resultado e as conquistas.

O jogo já está publicado em https://vyg7ujk.github.io/peao-fraco/ — esta reforma só entra no ar depois do ok final do Daniel. Até lá, o link pode mostrar a versão anterior.

## 1. Conceito em 3 linhas

Bate o olho no tabuleiro, acha onde o outro lado está fraco — e faz o lance que pune.
Diário: 10 posições por dia, iguais para todo mundo, com cronômetro contando e registrado no resultado — sem teto.
Ciclo: as mesmas 30 posições, de novo e de novo, cada vez mais rápido, até o lance sair antes de a cabeça terminar de pensar.

## 2. A mecânica — fazer o lance

Toda posição faz a mesma pergunta, com roupa diferente:

**Qual é o lance que pune a fraqueza — e eu já conferi o defensor antes de fazer?**

- Fazer rápido demais: cai na isca — a peça parecia solta, mas tinha defensor escondido, e a captura perde material.
- Conferir demais: acerta, mas o cronômetro registra. No Diário, o tempo vai para o resultado; no Ciclo, o recorde escapa.
- O jogo treina o método do Daniel inteiro: *“bato o olho e procuro o peão fraco”*, confere — e agora **executa o lance**, que é onde a tática vira ponto.

### Interação (mouse, toque e teclado equivalentes)

- **Selecionar:** clique numa peça do lado que joga, ou arraste-a. A peça selecionada ganha moldura própria e as **casas legais** dela aparecem marcadas (forma própria para casa vazia, outra para captura — nunca só cor). Mostrar legalidade não entrega a solução: o desafio é escolher o lance certo entre os legais.
- **Fazer o lance:** clique na casa de destino, ou solte a peça arrastada sobre ela. Clique-clique e arrastar são caminhos equivalentes; nenhum dos dois é obrigatório.
- **Trocar de ideia:** clicar em outra peça própria troca a seleção; clicar na peça já selecionada ou apertar **Esc** cancela.
- **Teclado:** setas/WASD movem o cursor casa a casa; **Enter/Espaço** seleciona a peça focada e, com peça selecionada, confirma o destino focado; **Esc** cancela a seleção. Cursor sempre visível.
- **Promoção:** se o lance promove, abre o seletor de peça (Dama/Torre/Bispo/Cavalo), operável por mouse e teclado. A escolha faz parte do lance: promover para a peça errada é lance errado.
- **Motor de lances legais próprio:** movimentos e capturas de todas as peças, xeque e cravadas (nunca deixar o rei em xeque), roque (direitos inferidos de rei/torre nas casas iniciais) e en passant gerado durante a sequência. O banco atual não usa roque nem en passant (§3) — o motor os aceita, mas nenhuma posição os exige.

### O que conta como limpa, falhada e nada

A posição tem três desfechos, sempre com símbolo + texto, nunca só cor:

- **Limpa (✓):** completou a `solution` sem lance legal errado, sem revelar e sem dica de nível 2. A dica de nível 1 não tira o limpa.
- **Resolvida não limpa (◐):** completou a `solution`, mas errou um lance legal no caminho ou usou a dica de nível 2.
- **Revelada/falha (✕):** usou **Revelar solução**. Conta como falha, não como resolvida.

E cada gesto cai num destes casos:

- **Lance certo:** é exatamente o próximo lance do jogador na `solution`. Se a solução continua, o **adversário responde automaticamente** (lance seguinte da `solution`) e o tabuleiro espera o próximo lance do jogador. Completar a solução inteira fecha a posição.
- **Lance legal errado:** **não é aplicado** no tabuleiro e **não encerra** a posição. O jogo explica o porquê aquele lance não resolve (não é mate, a peça fraca escapa, a captura perde material para o defensor, deixa a própria peça pendurada, não cria o garfo/cravada/espeto do tema…) sem entregar o lance certo, **marca a posição como falhada** (não conta mais como limpa) e o jogador **tenta de novo** da mesma posição, quantas vezes precisar, até fechar a tática ou revelar. Vale igual errando no segundo ou terceiro lance da sequência.
- **Lance ilegal:** não é resposta. O jogo diz por que é ilegal (casa ocupada por peça sua, rei em xeque, peça cravada, peça não se move assim) e nada muda — sem punição, sem marca de falha. Errar a regra não é errar a tática.
- **Selecionar peça do adversário ou casa vazia sem seleção:** só uma mensagem orientando. Não é erro, não é chute.
- **Dica nível 1 (grátis):** mostra o texto `hint` da posição. Não custa o limpa.
- **Dica nível 2 (custa o limpa):** aponta e seleciona a peça do lance certo esperado; achar o destino continua com o jogador. A partir daí a posição não conta mais como limpa, mesmo fechando sem errar.
- **Revelar:** anima a solução restante lance a lance, mostra tema, explicação e solução em notação, e conta como **falha** (✕). Depois de revelar, o avanço continua **manual**, pelo botão **Próxima** (no tutorial: **Próxima lição**; revelando a última lição, **Recomeçar o tutorial**).
- **Avanço ao resolver:** ao completar a `solution` — no Diário, no Ciclo ou no tutorial — o jogo celebra brevemente (~900 ms) e avança **automaticamente** para a próxima posição/lição, sem botão de continuar. Na última posição do Diário/Ciclo, o fim do conjunto mostra o resultado normalmente. No tutorial, resolvendo a **última lição**, volta sozinho à lição 1 em ~900 ms (loop), sem botão; só **revelando** a última lição aparece o botão **Recomeçar o tutorial**.
- **Explicação ao resolver:** aparece na celebração e continua visível durante a posição seguinte, rotulada **“Posição anterior: …”** — tema, explicação e solução da posição resolvida, mais a nota de rating dela quando houver (tutorial não tem rating) — até o primeiro gesto na posição seguinte: fazer/tentar um lance, pedir dica ou revelar limpa o texto. Selecionar peça ou mover o cursor não limpa. Revelando, a explicação fica na própria posição até o avanço manual.

### Cronômetro

- Sem teto nos dois modos: o cronômetro **conta para cima** e o tempo ativo total fica **registrado no resultado**.
- **Tempo ativo:** só conta com a posição aberta esperando lance do jogador e a aba visível. **Pausa** na celebração (~900 ms) depois de resolver, depois de revelar enquanto espera o avanço manual, e com a aba oculta. **Não pausa** para ler a explicação anterior na posição seguinte: ela fica visível até o primeiro gesto, mas a posição seguinte já está aberta e o cronômetro corre, então essa leitura conta no tempo ativo — idem a explicação de um lance errado, com a posição ainda aberta. Sem teto, ler nunca corta o jogo; no Diário o tempo vai para o resultado e no Ciclo entra no tempo ativo do ciclo.
- No Diário, o cronômetro só começa no primeiro gesto do jogador; no Ciclo, começa com o ciclo. No tutorial, o tempo é livre e não é registrado.

## 3. Contrato de dados das posições

Banco atual: **59 posições autorais validadas**, ids `pf2-001` a `pf2-059`, dificuldade 620–1750, em `js/positions.js` (`window.PEAO_POSITIONS`). Temas atuais: Mate em 1 (8), Garfo de cavalo (8), Mate de corredor (6), Promoção (6), Espeto (6), Mate em 2 (6), Peão fraco (4), Torre fraca (4), Rei exposto (4), Peça pendurada (3), Defensor cravado (2) e Cravada (2). Jogador de pretas em 24 delas.

Cada posição é um objeto com estes campos — e só estes:

```js
{
  "id": "pf2-009",             // único, estável; nunca reutilizar id de posição removida
  "difficulty": 880,           // rating da posição, usado no Elo de cada apresentação (§7)
  "theme": "Peça pendurada",   // tema único da posição
  "turn": "w",                 // lado a mover = lado do jogador ('w' | 'b')
  "pieces": [                  // peças no tabuleiro, sem FEN
    {"sq": "e8", "type": "k", "color": "b"},
    {"sq": "c6", "type": "r", "color": "b"},
    {"sq": "e5", "type": "n", "color": "w"}
    // ... type: 'k'|'q'|'r'|'b'|'n'|'p'; sq: casa 'a1'..'h8'
  ],
  "solution": ["e5c6"],        // UCI, alternando jogador/adversário (ver abaixo)
  "explanation": "A torre está sem defensor e ao alcance do cavalo: captura limpa.",
  "hint": "Procure peça valiosa sem defensor ao alcance das suas."
}
```

Regras do contrato:

- **`pieces` + `turn`** são a fonte da verdade da posição. Não há FEN nem campo `weak`: a peça fraca é a que a tática pune, não um dado separado. `turn` é sempre o lado do jogador, e o tabuleiro abre orientado para esse lado.
- **`solution`** é a sequência completa em **UCI** (`e5c6`, promoção com sufixo: `b7a8q`), **alternando jogador e adversário**: `solution[0]` é lance do jogador, `solution[1]` é a resposta do adversário, `solution[2]` é do jogador, e assim por diante. Portanto o comprimento é **sempre ímpar** (≥ 1; no banco atual, 1 ou 3): a sequência começa e termina com lance do jogador.
- A resposta do adversário na `solution` é a defesa que a posição pressupõe. O jogador nunca escolhe pelo adversário: ela é jogada automaticamente quando o lance anterior está certo.
- **`theme`** é um só por posição e alimenta conquistas e a explicação ao fechar/revelar.
- **`difficulty`** é o rating da posição para o Elo; não aparece na tela antes de a posição fechar.
- **`explanation`** é uma frase da autoria, dizendo o porquê da tática; aparece ao fechar ou revelar, junto do tema e da solução em notação. Ao resolver, continua visível na posição seguinte rotulada “Posição anterior: …”, com a nota de rating daquela posição quando houver, até o primeiro gesto (lance/dica/revelar) — §2. “Você errou” sem dizer o quê não entra.
- **`hint`** é o texto da dica de nível 1 (§2). A dica de nível 2 não é dado: o jogo aponta a peça do lance esperado da `solution`.
- As 4 posições do **tutorial** (§4) vivem embutidas em `js/game.js`, fora do banco, com ids próprios (`tut-1`…) e um campo extra `lesson`; nunca contam rating ou recorde.
- Roque e en passant não são gerados: nenhum template os usa, então gerador e validador os ignoram. Posição que um dia os exija precisa primeiro estender o contrato (direitos de roque / casa de en passant), não só entrar no banco.

### Geração e validação por código

- `python3 tools/generate-positions.py` (especialista .py, sem dependências) gera `js/positions.js` a partir de **templates paramétricos autorais** — nenhum dataset externo. Correção de posição nasce no template e regenera o banco; `js/positions.js` não se edita à mão.
- `node tools/validate-positions.mjs` (especialista .js) confere o banco inteiro e sai com erro se algo falhar:
  - ids únicos no padrão `pf2-*` e campos obrigatórios presentes, nos tipos certos;
  - posição legal: os dois reis presentes, quem não joga não está em xeque impossível, peão fora da primeira/última casa, casas sem duplicar;
  - `solution` com comprimento ímpar e **cada lance UCI legal** na posição em que é jogado, aplicando a sequência inteira — incluindo sufixo de promoção;
  - o desfecho da tática: mate, ganho líquido de material ou promoção a dama, conforme o tema;
  - **unicidade prática do primeiro lance**: nenhum outro primeiro lance legal atinge o mesmo desfecho pelos critérios automatizáveis — se atinge, a posição é ambígua e sai ou é refeita. O jogador nunca perde por ambiguidade do autor;
  - robustez da resposta do adversário prevista na `solution`.

Limite honesto: gerador e validador provam legalidade, alternância, desfecho e unicidade pelos critérios do tema — não substituem a revisão humana uma a uma de que a posição é justa, temática e bem explicada. Posição que admite duas respostas defensáveis está errada, mesmo que o código não pegue.

## 4. Tutorial jogável — aprender fazendo o lance

A página abre no **tutorial jogável**. Na primeira visita, um cartão “Como joga” dispensável (não modal: o jogo continua jogável atrás dele) resume as regras, com **Jogar o tutorial** e **Pular tutorial**. Quem pula vai direto aos modos; o botão **?** reabre o cartão a qualquer momento para refazer.

São **4 lições**, em posições dedicadas fora do banco avaliável — não contam tempo, não contam rating e não entram em recorde. Usar o banco no tutorial faria aprender a mecânica já valendo rating: proibido.

1. **Selecionar e capturar** — peça claramente pendurada: selecionar a própria peça e clicar na casa de destino (ou arrastar, ou setas + Enter) para capturar.
2. **A isca defendida** — suspeito óbvio **defendido** e outra fraqueza real punível: conferir o defensor antes de fazer o lance; capturar a isca explica por que ela tinha defensor.
3. **Fazer o lance** — mate em 1: o rei preso atrás dos próprios peões e o lance que fecha.
4. **A tática continua** — tática de dois lances do jogador, com resposta do adversário no meio: fazer, ver a resposta e fechar a sequência.

Nas lições valem as mesmas regras do jogo: lance legal errado explica o porquê e deixa tentar de novo, dica e revelar funcionam — sem punição nenhuma, porque tutorial não vale rating. Ao resolver uma lição, o jogo celebra brevemente (~900 ms) e avança **automaticamente** para a próxima lição, sem botão de continuar, com a explicação da lição resolvida visível na seguinte, rotulada “Posição anterior: …”, até o primeiro gesto (lance/dica/revelar); revelando, o avanço é manual, pelo botão **Próxima lição**. Resolvendo a **última lição**, volta sozinho à lição 1 em ~900 ms (loop), sem botão; só **revelando** a última lição aparece o botão **Recomeçar o tutorial**. Para ir aos modos, as abas Diário/Ciclo.

Junto ao tabuleiro, desde o tutorial, ficam os botões **EU SOU ESSE** e **alto contraste**, separados um do outro (§12).

Regras do tutorial: texto de lição curto, nenhuma frase explica xadrez do zero, nenhum sermão sobre disciplina ou “jogue todo dia”. Se a pessoa entendeu fazendo o lance, o tutorial funcionou.

## 5. Modo Diário — regras exatas

| Item | Regra |
|---|---|
| Posições | 10, uma por vez, distintas, sorteadas do banco pela seed do dia |
| Tempo | **Sem teto.** Cronômetro contando para cima o tempo ativo (§2), começando no primeiro gesto; o tempo final fica registrado no resultado |
| Seed | Igual para todo mundo no mesmo dia: derivada da data (`AAAA-MM-DD`, fuso America/Sao_Paulo) por gerador determinístico; mesma seed ⇒ mesmas 10 posições, na mesma ordem |
| Lance | Lance legal errado explica, marca falhada e permite tentar de novo (§2); lance ilegal não conta; dica nível 1 grátis, nível 2 custa o limpa; revelar conta falha |
| Resultado do dia | Limpa ✓ / resolvida não limpa ◐ / revelada ✕ por posição, contagem de limpas e resolvidas, tempo ativo registrado |
| Tentativa oficial | A **primeira** vez que o Diário de hoje é completado é o resultado oficial salvo. Replay é treino, marcado **(treino)**, e não sobrescreve o oficial |
| Arquivo | Seletor com **hoje e os 13 dias anteriores**, cada um com a seed do seu dia; jogar dia anterior é treino. Dias mais antigos são expansão futura (§14) |
| Rating | **Toda apresentação liquida uma vez** (§7) — estreia ou repetida, inclusive jogando arquivo ou replay: errar posição conhecida derruba igual; acertar sobe só até o teto de +24 líquido da posição |

### Resultado copiável

Botão **Copiar resultado** gera texto puro, com símbolo **e** legenda em texto — nunca só cor:

```text
Peão Fraco — Diário 29/12
✓✓◐✓✓✓✓✕✓✓ 8/10 limpas · 9 resolvidas em 1:47
✓ limpa · ◐ resolvida com erro · ✕ revelada
rating local: 1042
```

- ✓ = limpa, ◐ = resolvida com erro ou dica de nível 2, ✕ = revelada (falha).
- Tempo ativo registrado no formato `m:ss` (ou `h:mm:ss`), igual no oficial, no arquivo e no replay.
- Arquivo e replay saem identificados com **(treino)**, para nunca passar por resultado oficial.
- Conquista nova, quando houver, entra no texto. Sem link forçado nem propaganda: quem quiser, pergunta onde é.

## 6. Modo Ciclo — regras exatas

O Ciclo é a ideia do Daniel: repetir o mesmo conjunto até o reconhecimento — e o lance — ficarem automáticos.

| Item | Regra |
|---|---|
| Conjunto | **30 posições fixas** do banco: amostra determinística e representativa (uniforme ao longo da dificuldade, desempate por id) — com o mesmo banco, são sempre as mesmas 30 |
| Ordem | Embaralhada a cada ciclo **com seed derivada do número do ciclo** (mesmo número ⇒ mesma ordem, reproduzível), para medir reconhecimento da posição, não memória da sequência |
| Tempo | **Tempo ativo total** contando para cima (§2): pausa na celebração ao resolver, depois de revelar aguardando o avanço manual e com a aba oculta; ler a explicação anterior na posição seguinte conta no tempo ativo |
| Lance | Igual ao Diário: lance legal errado explica, marca falhada e permite tentar de novo; dica nível 1 grátis, nível 2 custa o limpa; revelar conta falha |
| Fim do ciclo | Ao fechar as 30: limpas/30, resolvidas, tempo ativo total e comparação com o recorde |
| Recorde | Só vale ciclo com **≥ 27/30 limpas**. Recorde é o **menor tempo ativo** entre os ciclos válidos. Abaixo de 27 limpas entra no histórico marcado como não válido para recorde |
| Meta | Sempre do próprio jogador: **baixar o próprio tempo** mantendo ≥ 27/30 limpas. Ex.: “baixar de 3:12 para 2:53” |
| Rating | **Toda apresentação liquida** (§7), inclusive repetida: errar derruba sempre; acertar sobe só até o teto de +24 líquido da posição, então repetir o Ciclo não farma rating. Tempo e limpa continuam medindo o recorde |

### Gráfico e histórico

- **Gráfico de barras** em canvas: uma barra por ciclo concluído, altura = tempo ativo, na ordem do número do ciclo.
- Cada barra leva **símbolo + número em texto** sobre ela (★ recorde, ✓ vale, ✕ não vale, com as limpas/total), nunca só cor.
- **Linha tracejada do recorde** com o valor **em texto** junto (ex.: “★ recorde: 2:53 (ciclo 4)”).
- O canvas tem `aria-label` com resumo em texto (nº de ciclos, último ciclo, recorde).
- Abaixo, a **lista de histórico em texto**: cada ciclo com limpas/total, resolvidas, tempo, data e se valeu ou não para o recorde, com ★ no recorde atual.
- Histórico completo salvo localmente; nada some por ficar velho.

Não há tabela equivalente ao gráfico: a lista de histórico é o equivalente em texto atual. Tabela do gráfico é item **futuro** (§14), não promessa atual.

## 7. Rating local — Elo K=32 desde 1000, toda apresentação liquida (com teto anti-farm)

Na tela, sempre **“rating local (provisório)”**. Nunca “rating” pelado, nunca comparado com rating de outro site.

Correção de bug registrada: antes, só a estreia de cada posição liquidava rating — errar uma posição repetida não perdia nada. Posição conhecida e ainda assim errada é informação, e agora derruba igual. O anti-farm saiu da trava da estreia e virou teto de ganho por posição: errar sempre derruba, acertar sobe até o teto, repetir não farma.

| Item | Regra |
|---|---|
| Começo e piso | **1000**, com **piso 100** |
| Fórmula | Elo clássico contra a `difficulty` da posição: esperado = 1 / (1 + 10^((difficulty − seu_rating) / 400)); variação = **K × (resultado − esperado)**, **K = 32** |
| Resultado | 1 só na **conclusão limpa**; 0 em qualquer outro desfecho (erro, dica nível 2 ou revelar). Sem meio-ponto, sem crédito parcial |
| Quando liquida | **Toda apresentação no Diário e no Ciclo liquida uma vez** — estreia ou repetida, tanto faz. A liquidação acontece no **primeiro evento que decide**: no **primeiro lance legal errado**, na **dica de nível 2** ou ao **revelar**, liquida como derrota na hora; na **conclusão limpa**, liquida como vitória. Liquidada aquela apresentação, abandonar a posição depois não desfaz; uma nova apresentação da mesma posição liquida de novo |
| O que não liquida | Lance ilegal, dica de nível 1, selecionar peça adversária/casa vazia, as 4 lições do tutorial e a **revisão voltar/avançar** (revisitar posição já apresentada, somente leitura) nunca mexem no rating |
| Anti-farm (livro-razão) | Um livro-razão por posição (`save.ratingLedger`, id → líquido já ganho/perdido nela) impõe **teto de ganho líquido de +24 por posição**: o ganho positivo só entra até o líquido daquela posição atingir +24 — pode vir cortado, parcial ou zero, e a tela explica quando o teto cortou. A **perda é sempre integral** (só segurada pelo piso 100) e baixa o líquido da posição, **reabrindo espaço para recuperar até o teto** acertando depois |
| Tempo | **Fora da fórmula.** Rápido ou lento, fechar limpa vale o mesmo. Velocidade se mede no Ciclo |
| Arredondamento e piso | Variação arredondada para inteiro; **piso 100**. A variação aplicada (+12/−9, ou cortada pelo teto da posição/pelo piso) e o novo rating aparecem na tela |
| Repetição | Posição repetida liquida igual à estreia: **errar derruba sempre; acertar sobe só até o teto** daquela posição. “Estreia” é só informação (posição nunca vista), não trava de rating |

### Por que o teto por posição é a regra honesta

- A regra antiga, “só na estreia”, tinha um furo simétrico ao farm: errar posição conhecida custava zero, e o rating ficava surdo justamente ao erro mais revelador — conhecer e ainda assim não fazer o lance.
- Sem teto nenhum, bastava farmar o próprio Ciclo: na décima volta a pessoa já sabe o lance de cor, e o rating subiria sem melhorar em posição nova nenhuma. O teto de +24 líquido fecha esse caminho sem fechar o ouvido para o erro.
- Com teto + perda integral, cada posição rende **no máximo +24 líquido na vida toda**: para subir além disso, é preciso acertar posições diferentes — ou recuperar, acertando, o que uma perda reabriu. Repetir acertando para no teto; repetir errando continua derrubando.
- Liquidar no primeiro erro (e não só ao fechar) impede “tentar até acertar” virar vitória de rating naquela apresentação: a posição pode ser resolvida depois para aprender, mas aquela apresentação já foi decidida.
- Cada número mede uma coisa só: **rating mede fechar limpa a apresentação (nova ou conhecida) contra a dificuldade, sem uma posição só pagar infinito; tempo de ciclo mede velocidade de reconhecimento.** Misturar os dois estraga os dois.
- Sem backend, não há calibração entre pessoas: o rating compara o jogador de hoje com o de ontem, e a tela diz isso. Prometer mais seria mentira com número bonito.
- Consequência aceita e dita na interface: quando todas as posições já estiverem no teto, acertar não sobe mais até uma perda reabrir espaço ou entrar posição nova — mas errar continua derrubando. Isso é o sistema sendo honesto, não um bug.

Save versionado (v2) em localStorage: migra rating, preferências, conquistas e dias jogados do save v1. Save antigo sem livro-razão: as posições já vistas entram no livro-razão com **+12 líquido inicial** (metade do teto) — nem farmam do zero repetindo conhecidas, nem ficam só no prejuízo; posição nunca vista começa com líquido 0.

## 8. Acerto, erro e explicação

Feedback imediato, curto, sempre no mesmo formato, nos dois modos:

- **Lance certo parcial:** ✓ + notação do lance + “Ele responde…”, e depois da resposta, “Sua vez de novo: ache a continuação da tática.”
- **Lance legal errado:** ✕ + **por que aquele lance não resolve** (§2), sem mostrar o lance certo, + aviso de que a posição ficou marcada como falhada e é para tentar de novo. O lance errado não é aplicado no tabuleiro.
- **Lance ilegal:** 🚫 + por que é ilegal + “Sem punição — tente outro lance.”
- **Dica nível 1:** 💡 + texto `hint` da posição, grátis. **Nível 2:** 💡 + peça do lance certo apontada e selecionada, custando o limpa.
- **Fechou limpa:** ✓ “Tática fechada, sem erro!” + nota de rating quando houver. **Fechou não limpa:** ✓ “Tática fechada — mas não conta como limpa (erro, dica forte ou revelar no caminho), então conta como falhada.” + nota de rating quando houver. **Revelou:** 👁 + sequência animada + “Era essa a tática.”
- Ao resolver, aparece a **explicação da autoria** (tema + `explanation` + solução em notação) e ela continua visível na posição seguinte, rotulada **“Posição anterior: …”** com a nota de rating daquela posição quando houver, até o primeiro gesto nela (fazer/tentar um lance, pedir dica ou revelar). Ao revelar, a explicação fica na própria posição até o avanço manual. A explicação vem da posição (§3), não de texto genérico.
- Cronômetro **pausado** na celebração (~900 ms) e depois de revelar, enquanto espera o avanço manual, nos dois modos; **correndo** enquanto o jogador lê a explicação anterior já na posição seguinte — essa leitura conta no tempo ativo (§2).
- **Avanço:** resolvendo a posição, o jogo celebra brevemente (~900 ms) e avança **automaticamente** para a próxima posição do Diário/Ciclo ou lição do tutorial, sem botão de continuar; revelando, o avanço continua **manual**, pelo botão **Próxima** (**Próxima lição** no tutorial). No fim do Diário/Ciclo, o resultado aparece normalmente; resolvendo a última lição do tutorial, volta sozinho à lição 1 em ~900 ms (loop), e só revelando a última lição aparece o botão **Recomeçar o tutorial**.

Os textos são **fixos** por situação — não há falas rotativas. Rotação de falas é item **futuro** (§14).

## 9. Progressão e conquistas

Três trilhos, todos do jogador contra ele mesmo: **rating local** a cada apresentação no Diário/Ciclo, com teto anti-farm por posição (§7), **tempo de ciclo** descendo com ≥ 27/30 limpas (§6) e **conquistas + dias jogados acumulados** (contador que nunca reseta). Sem XP, sem moeda, sem nível que trava conteúdo; os dois modos abertos desde o primeiro minuto.

As conquistas são **11**, exatamente as de `ACHIEVEMENTS` em `js/game.js`:

| Conquista | Condição (como está no jogo) |
|---|---|
| **Bati o olho** | Resolver a primeira posição sem erro |
| **10/10 sem sofrer** | Fechar o Diário **oficial** com as 10 posições limpas — arquivo e replay não contam |
| **Tá pouco, sofre mais** | Falhar em 3 posições seguidas e continuar jogando |
| **The rooooook!!!** | Resolver limpa uma posição cuja solução começa com lance de torre |
| **Rei pelado** | Resolver limpa uma posição de mate |
| **Volta por cima** | Resolver uma posição depois de errar o lance |
| **Olho quente** | 5 posições limpas seguidas |
| **Loop fechado** | Completar 1 ciclo inteiro (30 posições) |
| **Metade do tempo** | Terminar um ciclo em até metade do tempo do primeiro |
| **Rating 1200** | Chegar a 1200 de rating local |
| **Rating 1400** | Chegar a 1400 de rating local |

Conquista desbloqueada aparece na lista de conquistas e é anunciada no resultado copiável da sessão; nenhuma exige dia, horário ou sequência de dias. Conquistas novas só entram com nome + condição implementados no jogo e nesta tabela ao mesmo tempo — nada de conquista “faltante” que o jogo não concede.

## 10. Retenção honesta

**Por que voltar amanhã:** baixar o próprio tempo de ciclo; Diário novo com seed do dia e resultado copiável para comparar; rating respondendo a cada apresentação — sobe acertando até o teto de cada posição e derruba errando, sem farmar repetição; arquivo de 14 dias (hoje + 13 anteriores) para o dia perdido, sem pressa.

**O que NÃO fazemos (regra, não promessa):**

- **Sem streak punitivo:** nenhum contador de dias seguidos que zera. Dias jogados só acumulam.
- **Sem notificação:** nenhum push, e-mail ou “volte para jogar”. O jogo espera calado.
- **Sem dark pattern:** sem recompensa aleatória, timer de escassez, “só hoje”, botão de sair escondido ou culpa em texto.
- **Sem punição por ausência:** rating não decai, recorde não expira, conquista não some.
- **Sem comparação forçada:** nenhum ranking público; o resultado copiável é a pessoa quem decide colar.

Se o jogo só retém com truque, o problema é o jogo.

## 11. Textos da interface

Tom: direto, curto, bem-humorado, em português. O jogo brinca **com** o jogador, nunca **do** jogador: erro ganha explicação, não deboche. Os textos atuais são fixos por situação (§8); os principais:

- Tagline: **“Bata o olho. Ache a fraqueza. Faça o lance.”**
- Rating: **“Rating local (provisório):”** + valor, com a explicação de que liquida em toda apresentação no Diário/Ciclo e repetir não farma além do teto de +24 líquido por posição.
- Diário: **“10 posições táticas do dia… sem limite de tempo — faça o lance certo em cada uma.”** e, ao jogar, “o cronômetro começa no seu primeiro gesto, sem limite de tempo”.
- Ciclo: **“As mesmas 30 posições… (errou, tenta de novo; revelar conta como falha). O cronômetro mede o tempo ativo total e o recorde só vale com ≥27/30 limpas.”**
- Fim de Diário: **“Diário terminado: X/10 limpas em m:ss.”** + resultado copiável + **Copiar resultado** · **Rejogar este dia (treino)**.
- Fim de Ciclo: **“Ciclo N fechado: X/30 limpas, Y resolvidas em m:ss de tempo ativo.”** + novo recorde válido, tempo válido sem baixar, ou o que falta para valer recorde — e o convite sem pressão: “Quer outro ciclo agora, ou prefere o diário de hoje? Você escolhe.”
- Arquivo: dias com **“✓ feito”** quando já completados; rejogar é treino e não muda o resultado salvo.
- Feedback: link **Enviar feedback** abre issue pré-preenchida com modo, id e tema da posição atual e rating local.

Falas rotativas de acerto/erro **não existem** hoje; são item **futuro** (§14) e não devem ser prometidas na tela nem no README.

## 12. Acessibilidade — requisito de aceite

Não é polimento: é **critério de aceite**. Se um item falhar, a reforma não está pronta. Só entra nesta lista o que o jogo já faz; o resto está no §14 como futuro.

- [ ] **Teste do cinza:** tela inteira em escala de cinza continua jogável — peças, casas, seleção, casas legais, limpa/resolvida/revelada, gráfico e resultado.
- [ ] **Nunca só cor:** limpa ✓ + texto, resolvida não limpa ◐ + texto, revelada ✕ + texto; seleção com moldura; destino legal e captura com classes/forma próprias e texto no `aria-label`; ciclo válido/inválido/recorde por símbolo + número; resultado copiável em símbolo + legenda.
- [ ] **Peças legíveis sem cor:** peças SVG próprias, brancas e pretas distinguíveis por preenchimento e contorno, e cada peça carrega a **letra** dela (R, D, T, B, C, P) no tabuleiro.
- [ ] **Só teclado:** jogo inteiro sem mouse — setas/WASD movem o cursor, Enter/Espaço seleciona e confirma destino, Esc cancela, seletor de promoção operável por teclado, Tab alcança botões e abas em ordem lógica. Cursor sempre visível.
- [ ] **Arrastar nunca é obrigatório:** clique-clique faz tudo que o arrastar faz, inclusive promoção.
- [ ] **Botão EU SOU ESSE:** visível junto ao tabuleiro, **separado do alto contraste**; marca as peças do **lado que o jogador joga** com selo de texto **“VOCÊ” + moldura**, alternável a qualquer momento, inclusive no meio da posição e da sequência. Resolve o “trabalho mental de eu sou esse” sem depender de cor.
- [ ] **Alto contraste:** botão próprio, separado do EU SOU ESSE — um não liga o outro. Texto e símbolos com contraste suficiente sobre qualquer casa.
- [ ] **Leitor de tela:** cada casa anuncia casa, peça, seleção, destino legal/captura e rei em xeque via `aria-label`; mensagens, explicação e lista de lances são anunciados via `aria-live`; gráfico do Ciclo com resumo em `aria-label` e histórico em lista de texto; botões com nome claro. **Descrição completa da posição em texto corrido não existe** — é item futuro (§14).
- [ ] **Movimento:** nenhuma animação essencial; animação de lance desligada com `prefers-reduced-motion`. **Zoom de 200% não é garantido** hoje — item futuro (§14), não prometer.
- [ ] **Tempo justo:** sem teto de tempo nos dois modos; cronômetro pausa na celebração ao resolver, depois de revelar aguardando o avanço manual e com a aba oculta. A explicação anterior fica visível na posição seguinte até o primeiro gesto, mas lê-la ali conta no tempo ativo — ninguém é cortado por ler devagar ou por usar só teclado; o tempo só fica registrado (Diário) ou entra no tempo do ciclo.
- [ ] **Som opcional:** botão de som liga/desliga e a preferência fica salva; nenhum sinal importante é só sonoro.

## 13. Direitos e nomes

- **Posições 100% autorais**: 59 posições geradas por templates paramétricos próprios (`tools/generate-positions.py`) e validadas por código (`tools/validate-positions.mjs`) antes de entrar no banco. Nenhuma posição, texto ou nome copiado de livro, curso, site ou banco de puzzles de terceiros — o jogo e a divulgação usam só os nossos nomes: **“Diário”**, **“Ciclo”**, **“rating local”** e **“Faça o lance”**.
- Repetir um conjunto de táticas em ciclos e ter rating de puzzles são conceitos gerais de treino; a implementação, as posições e os textos são deste projeto.
- O layout segue o formato genérico de uma página de puzzles (tabuleiro grande à esquerda, painel lateral à direita, §0), com identidade própria — sem copiar marca, logo, peças, cores nem textos de terceiros.
- **Peças SVG desenhadas em código**, próprias do projeto; sons sintetizados via WebAudio.
- Elo é matemática pública; a fórmula da §7 é a clássica, sem marca de ninguém.
- Banco externo futuro só entra com licença livre de verdade **e** passando pelo mesmo validador e revisão — licença livre não dispensa revisão (§14).

## 14. Fora desta reforma e expansão futura

Fora de propósito, para a reforma provar a mecânica nova antes de enfeitar:

- Engine, análise de variantes ou “melhor lance” além da `solution` autoral.
- Aceitar lance alternativo “também bom” em tempo de jogo — unicidade se garante na autoria/validação (§3), não com engine no navegador.
- Desfazer lance, treino adaptativo pela fraqueza do jogador.
- Tabuleiro virado como opção separada (a orientação segue o lado que joga na posição).
- Fantasma do recorde, temas desbloqueáveis, cosméticos, penalidade de tempo por erro.
- Ranking público, contas, backend, sincronização. Notificação, streak, loja e moeda não são “fora da versão”: são fora do jogo (§10).

**Futuro nomeado** — não implementado, não prometer como pronto em tela, README ou divulgação:

1. **Tabela do gráfico** do Ciclo equivalente em texto (hoje o equivalente é a lista de histórico + `aria-label` do canvas).
2. **Posição descrita em texto** corrido para leitor de tela (hoje: `aria-label` casa a casa + anúncios `aria-live`).
3. **Zoom de 200%** sem perder o tabuleiro, testado e garantido.
4. **Falas rotativas** de acerto/erro (hoje os textos são fixos por situação).
5. Banco autoral maior: mais posições novas para o rating render além dos tetos atuais e conjuntos novos de Ciclo; temas novos (só iscas, só torres).
6. Banco externo de licença livre com o mesmo validador e explicação revisada — nunca despejar banco cru.
7. Arquivo do Diário além de hoje + 13 dias anteriores, e conquistas novas além das 11 atuais.

Expansão só depois da reforma provada e com o ok do Daniel.

## 15. O que o revisor deve conferir

Checklist da reforma — item reprovado volta para o especialista dono do arquivo (mapa em `docs/ESPECIALISTAS.md`):

**Layout — página de puzzles**
- [ ] Barra superior simples, tabuleiro grande à esquerda e painel lateral à direita, com identidade própria.
- [ ] Em cima do tabuleiro: de quem é a vez e o objetivo da posição.
- [ ] Embaixo do tabuleiro, nesta ordem: botões de voltar/avançar entre posições, o rating local (provisório) e quanto ganhou/perdeu nele, e o botão de dica; embaixo disso, a dica e a solução (mensagem/explicação + revelar).
- [ ] Painel lateral direito: modo Diário/Ciclo, progresso, tempo, lances, resultado e conquistas.

**Mecânica de fazer o lance**
- [ ] Selecionar peça própria mostra casas legais (destino ≠ captura por forma); clique-clique e arrastar-e-soltar fazem o mesmo lance.
- [ ] Lance ilegal explica por que é ilegal, não encerra posição, não pune e não marca falha; selecionar peça adversária/casa vazia só orienta.
- [ ] Lance legal errado **explica o porquê sem entregar a solução, marca a posição como falhada e permite tentar de novo** da mesma posição — inclusive errando no meio da sequência. Não encerra a posição.
- [ ] Lance certo com continuação dispara a resposta do adversário automaticamente e espera o próximo lance; completar a `solution` fecha a posição.
- [ ] Limpa (✓) só sem erro, sem revelar e sem dica nível 2; resolvida não limpa é ◐; revelada é ✕.
- [ ] Dica nível 1 mostra o `hint` e é grátis; nível 2 aponta a peça do lance e custa o limpa; revelar anima a solução e conta falha.
- [ ] Resolver celebra brevemente (~900 ms) e avança **automaticamente** para a próxima posição/lição (Diário, Ciclo e tutorial), sem botão de continuar; revelar avança só pelo botão **Próxima** (**Próxima lição** no tutorial); no fim do Diário/Ciclo, o resultado aparece normalmente; resolvendo a última lição, volta sozinho à lição 1 em ~900 ms (loop), e só revelando a última lição aparece o botão **Recomeçar o tutorial**.
- [ ] Explicação ao resolver continua visível na posição seguinte, rotulada “Posição anterior: …” com a nota de rating daquela posição quando houver, limpando no primeiro gesto (lance/dica/revelar); cronômetro corre durante essa leitura (pausa só na celebração, depois de revelar aguardando o avanço manual e com a aba oculta) — README/DESIGN não prometem leitura grátis na posição seguinte.
- [ ] Promoção pede a peça (mouse e teclado) e promoção errada conta como lance errado.
- [ ] Teclado sozinho joga tudo: cursor casa a casa (setas/WASD), selecionar, confirmar, cancelar com Esc, promoção.

**Dados e validação**
- [ ] Banco no contrato da §3: `pieces` + `turn` (lado do jogador), `solution` UCI de comprimento ímpar alternando jogador/adversário, `hint`, `explanation`, `difficulty`, `theme`, ids `pf2-*`; sem FEN e sem campo `weak` residual.
- [ ] Total do banco confere com `js/positions.js` na hora da revisão (hoje: **59 posições autorais validadas**).
- [ ] `node tools/validate-positions.mjs` passa limpo; `tools/generate-positions.py` existe e é a origem do banco gerado.
- [ ] Tutorial usa só as 4 lições dedicadas fora do banco, incluindo a isca defendida, com botão de pular; aprender a mecânica não vale rating.

**Modos, rating e cronômetro**
- [ ] Diário: 10 posições, seed do dia (America/Sao_Paulo), **sem teto de 60s** — cronômetro contando o tempo ativo e registrado no resultado; arquivo hoje + 13 dias; resultado copiável ✓/◐/✕ com legenda, tempo e “(treino)” em arquivo/replay.
- [ ] Ciclo: conjunto fixo de 30 repetido, ordem com seed do número do ciclo, tempo ativo total, **recorde só com ≥ 27/30 limpas**, gráfico com símbolo + número, linha do recorde em texto e histórico em lista.
- [ ] Rating local (provisório) Elo **K=32 desde 1000**, piso 100, liquida **uma vez em toda apresentação** no Diário/Ciclo — estreia ou repetida; tutorial e revisão voltar/avançar não valem — no primeiro erro, na dica nível 2 ou ao revelar (derrota) ou na conclusão limpa (vitória); livro-razão com teto de **+24 líquido por posição**: ganho cortado no teto, perda sempre integral reabrindo espaço para recuperar, e save antigo sem livro-razão semeia posições já vistas com **+12** líquido inicial.

**Conquistas, acessibilidade e direitos**
- [ ] As **11 conquistas** da §9 são exatamente as de `ACHIEVEMENTS` em `js/game.js`, nome e condição.
- [ ] Checklist da §12 assinado item a item, incluindo teste do cinza, EU SOU ESSE separado do alto contraste e anúncios `aria-live`.
- [ ] Nenhuma promessa não implementada como pronta: tabela do gráfico, posição descrita em texto, zoom de 200% e falas rotativas só aparecem como **futuro** (§14).
- [ ] Nenhuma posição, texto ou nome veio de terceiros; na tela e no README, só “Diário”, “Ciclo”, “rating local” e “Faça o lance”.
- [ ] README bate com o jogo: link publicado, reforma aguardando ok final, como jogar com mouse e teclado, modos, rating honesto, 59 posições, estrutura com `tools/generate-positions.py` e licença MIT.
