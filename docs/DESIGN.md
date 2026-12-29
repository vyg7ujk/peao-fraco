# Peão Fraco — Design da v1

> Documento final de game design, mecânicas, progressão, retenção, tutorial e falas.
> PC primeiro, GitHub Pages, protótipo rápido. Nada aqui autoriza publicação: Daniel dá o ok final.

## Correções pós-revisão (2026-12-29)

Documento alinhado ao código e às decisões finais do comandante; nenhuma regra nova foi inventada nesta rodada:

- **Arquivo do Diário:** “para sempre” virou **últimos 14 dias jogáveis**; dias anteriores são expansão futura — a promessa da v1 é a janela implementada.
- **Conquistas:** de 13 para as **9 da v1**, com as condições implementadas (§8); as outras 4 viraram expansão futura nomeada (§14) e não aparecem como faltantes.
- **Tutorial/demo:** só as **3 posições dedicadas fora do banco avaliável** (olho, isca defendida, ritmo), nunca o banco inteiro — para proteger a estreia e o rating.
- **EU SOU ESSE:** botão **separado do contraste alto**; selo “VOCÊ” + moldura nas peças do lado caçador, nunca só cor.
- **Ciclo:** conjunto **curado representativo de 30** (dificuldade/temas variados, inclui torre fraca), ordem embaralhada com **seed do número do ciclo**; gráfico de barras com **símbolo + rótulo** por barra e **linha do recorde em texto**.
- **Diário:** relógio de decisão **pausa na explicação**, seed do dia em **America/Sao_Paulo**, resultado copiável **✓/✕/—** com **tempo decimal** e **“(treino)”** em arquivo/replay; **timeout sem resposta não queima estreia**.
- **Rating:** na tela, **“rating local (provisório)”**, com **piso 100**.

## 1. Conceito em 3 linhas

Bate o olho no tabuleiro e clica na peça que está fraca — sem defensor, pendurada, pedindo para cair.
Diário: 10 posições em 60 segundos, iguais para todo mundo naquele dia.
Ciclo: as mesmas 30 posições, de novo e de novo, cada vez mais rápido, até o olho reconhecer antes da cabeça terminar de pensar.

## 2. A decisão repetida central

Toda posição faz a mesma pergunta, com roupa diferente:

**Clico rápido no suspeito ou gasto meio segundo conferindo se tem defensor?**

- Clicar rápido demais: cai na isca — a peça parecia sozinha, mas tinha defensor escondido.
- Conferir demais: acerta, mas o relógio cobra. No Diário, some o tempo; no Ciclo, o recorde escapa.
- O jogo treina exatamente o método do Daniel: *“bato o olho e procuro o peão fraco”* — e depois confere, porque olho rápido sem conferência vira chute.

Não há cálculo de variante, não há engine, não há “melhor lance”. Uma posição, uma peça fraca, um clique. Errou, acabou aquela posição; acertou, próxima. A profundidade vem da repetição e da velocidade de reconhecimento, não de regra nova a cada tela.

### O que é “peça fraca” nesta v1

A resposta de cada posição é **uma única peça**, definida na autoria da posição e revisada uma a uma:

- peça atacada e **sem defensor** suficiente; ou
- peça **pendurada** (atacada e indefesa); ou
- nos temas marcados, a peça cuja fraqueza é o tema da posição (ex.: torre pendurada, peça ao lado de rei exposto).

Cada posição tem exatamente uma resposta aceita. Se uma posição admite duas respostas defensáveis, ela está errada e sai do conjunto — o jogador nunca perde por ambiguidade do autor. Posições-isca (suspeito defendido + outra peça realmente fraca) são um tema próprio e entram com essa etiqueta interna.

## 3. Primeiros 30 segundos — tutorial jogando, sem manual

A página abre **direto no tabuleiro**. Nada de tela de boas-vindas, texto de regras ou vídeo. Na primeira visita, o tutorial usa **3 posições dedicadas, fora do banco avaliável** — uma para o olho, uma de isca defendida e uma de ritmo; elas não contam tempo, não contam rating, não queimam estreia e não entram em recorde nenhum. A demonstração/tutorial usa **só essas 3 posições, nunca o banco inteiro**: mostrar o banco antes de jogar queimaria estreias e esvaziaria o rating local. Dá para pular com um clique discreto (“já sei, pula”) e refazer depois em **Como joga**. Quem já jogou abre direto no Diário do dia.

Textos exatos, na ordem:

### Passo 1 — o olho (0–10s)

Tabuleiro na tela, uma peça claramente pendurada. Acima do tabuleiro, só isto:

> **Bate o olho. Quem tá pendurado?**
> Clica na peça fraca.

- **Acertou:** a peça ganha ✓ + o texto “sem defensor” e aparece: **“Isso. Bateu o olho, achou.”** Botão: **Próxima**.
- **Errou:** a peça clicada ganha ✕, a certa ganha ✓, e aparece a explicação da posição, ex.: **“Essa tinha defensor. A fraca era o peão — ninguém cuidando dele.”** Botão: **Próxima**. Sem punição, sem “tente de novo até acertar”: errou, entendeu, anda.

### Passo 2 — a isca (10–20s)

Posição com um suspeito óbvio **defendido** e outra peça realmente fraca. Texto:

> **Nem todo suspeito tá sozinho.**
> Confere o defensor antes de clicar.

- **Acertou:** **“Boa. Não caiu na isca.”**
- **Errou clicando na isca:** **“Caiu na isca. Tinha defensor escondido — a fraca era a outra.”**

### Passo 3 — velocidade com conferência (20–30s)

Posição limpa, sem isca. Texto:

> **Agora no seu ritmo.**
> Confia no olho, mas confere.

- **Acertou:** **“Pronto. É só isso — o difícil é fazer rápido.”**
- **Errou:** explicação da posição, no mesmo formato curto dos passos anteriores.

### Fechamento do tutorial

> **Diário: 10 posições em 60s. O relógio só anda depois do primeiro clique.**
> **Ciclo: 30 posições, repetindo até baixar seu tempo.**

Botões: **Começar o Diário** · **Ir pro Ciclo**

Em algum canto visível do tabuleiro, desde o tutorial, fica o botão **EU SOU ESSE** (ver §11), **separado do botão de contraste alto**: ele marca com o selo de texto **“VOCÊ”** + moldura as peças do **lado caçador** (a cor oposta à da peça fraca), nunca só com cor, para ninguém gastar o “trabalho mental de eu sou esse” no meio da pressa. No tutorial, uma linha só, sem interromper o jogo:

> Perdeu de vista quem é você? Botão **EU SOU ESSE** marca o lado caçador.

Regras do tutorial: nenhum texto passa de duas linhas; nenhuma frase explica xadrez do zero (quem abre o jogo já sabe o que é uma peça); nenhum sermão sobre treino, disciplina ou “jogue todo dia”. Se a pessoa entendeu clicando, o tutorial funcionou.

## 4. Modo Diário — regras exatas

| Item | Regra |
|---|---|
| Posições | 10, uma por vez |
| Tempo | 60 segundos no total, contando só tempo de decisão (ver abaixo) |
| Seed | Igual para todo mundo no mesmo dia: derivada da data (`AAAA-MM-DD`, fuso America/Sao_Paulo) por gerador determinístico; mesma seed ⇒ mesmas 10 posições, na mesma ordem |
| Seleção | 10 posições distintas sorteadas do banco pela seed, sem repetir posição no mesmo dia |
| Relógio | Parado até o **primeiro clique** da primeira posição; pausa durante cada explicação de acerto/erro e retoma na posição seguinte |
| Clique | Um clique por posição. Clicou, resolveu: acerto ou erro, sem desfazer |
| Fim do tempo | Se os 60s acabarem com posição aberta, ela e as restantes contam como **sem resposta** (— no resultado) e o Diário encerra. Posição sem resposta por timeout **não queima a estreia**: não muda rating e continua estreia na próxima vez que aparecer |
| Tentativa oficial | A **primeira** vez que o Diário de um dia é jogado até o fim é o resultado oficial daquele dia. Jogar de novo (replay) é treino, marcado **(treino)** no resultado copiável: não sobrescreve o oficial |
| Arquivo | Na v1, os **últimos 14 dias** ficam jogáveis, com a seed de cada dia. Dias anteriores a essa janela são **expansão futura** (§14), não promessa da v1. Resultado de arquivo é marcado como **(treino)** e nunca vira “resultado de hoje” |
| Rating | Só muda em posição **estreia** (ver §6), inclusive jogando arquivo — estreia é estreia, venha de onde vier. Timeout sem resposta não queima estreia (ver acima) |

### Resultado copiável

Ao fim do Diário, um botão **Copiar resultado** gera texto puro, com símbolo **e** texto — nunca só cor:

```text
Peão Fraco — 29/12
9/10 em 47,3s
✓✓✕✓✓✓✓✓✓✓
```

- ✓ = acertou, ✕ = errou, — = sem resposta (tempo acabou).
- Tempo sempre com **decimal** (ex.: `47,3s`), igual no oficial, no arquivo e no replay.
- Quem cola em qualquer lugar lê o resultado sem precisar enxergar cor nenhuma.
- Resultado de arquivo **e de replay** sai identificado com **(treino)**: `Peão Fraco — arquivo 24/12 (treino)`; o replay do dia também leva `(treino)`, para nunca passar por resultado oficial.
- O texto não leva link forçado, propaganda nem “jogue você também”. Quem quiser, pergunta onde é.

## 5. Modo Ciclo — regras exatas

O Ciclo é a ideia do Daniel: repetir o mesmo conjunto até o reconhecimento ficar automático.

| Item | Regra |
|---|---|
| Conjunto | **30 posições fixas, conjunto curado representativo** do banco — dificuldade e temas variados, **incluindo torre fraca** —, as mesmas em todo ciclo. É o conjunto que se aprende de cor pelo olho, não pela ordem |
| Ordem | Embaralhada a cada ciclo **com seed derivada do número do ciclo** (mesmo número ⇒ mesma ordem, reproduzível), para medir reconhecimento da posição — não memória da sequência |
| Tempo | **Tempo ativo**: soma só o tempo de decisão de cada posição. Pausa na explicação de acerto/erro, pausa entre posições. Ler a explicação nunca piora o tempo |
| Clique | Um clique por posição, igual ao Diário. Errou, a posição encerra e a explicação aparece com o relógio pausado |
| Fim do ciclo | Ao resolver as 30: tempo ativo total, acertos/30 e comparação com o recorde |
| Recorde | Só conta ciclo com **≥ 27/30 acertos**. Recorde é o **menor tempo ativo** entre os ciclos válidos. Ciclo abaixo de 27/30 entra no histórico, marcado “não valeu pro recorde”, e não substitui recorde nenhum |
| Meta | A meta do próximo ciclo é sempre a mesma e é do próprio jogador: **baixar o próprio tempo** mantendo ≥ 27/30. Ex.: “baixar de 3:12 para 2:53” |
| Rating | Posição repetida **não** muda rating (ver §6). No Ciclo, o que melhora é tempo e acerto |

### Gráfico de evolução

- Uma **barra por ciclo concluído**: altura = tempo ativo, na ordem do número do ciclo.
- Cada barra leva **símbolo + rótulo em texto** (ex.: ● “válido ≥ 27/30”, ○ “abaixo de 27”), nunca só cor.
- **Linha do recorde** atravessando o gráfico, com o valor do recorde **em texto** junto à linha (ex.: “recorde: 2:53”).
- Abaixo do gráfico, a mesma informação em **tabela de texto** (ciclo, tempo, acertos, valeu/não valeu) — gráfico bonito não pode ser a única forma de ler o próprio progresso.
- Histórico completo fica salvo localmente; nada some por ficar velho.

## 6. Rating local — Elo, K=32, só na estreia

Na tela, sempre escrito **“rating local (provisório)”**. Nunca “rating” pelado, nunca comparado com rating de outro site.

| Item | Regra |
|---|---|
| Começo | 1000 |
| Fórmula | Elo clássico: esperado = 1 / (1 + 10^((rating_da_posição − seu_rating) / 400)); variação = **K × (resultado − esperado)**, com **K = 32** |
| Resultado | 1 se acertou, 0 se errou. Sem meio-ponto |
| Rating da posição | Definido na autoria, pela dificuldade esperada da posição; não aparece antes do clique |
| Tempo | **Fora da fórmula.** Rápido ou lento, acerto vale o mesmo. Velocidade se mede no Ciclo, não aqui |
| Arredondamento | Variação arredondada para inteiro; **piso 100** — rating nunca abaixo de 100 |
| Quando muda | **Só na estreia de cada posição** — a primeira vez que aquela posição aparece para aquele jogador, em qualquer modo, **com clique**. Timeout sem resposta não queima estreia; as 3 posições dedicadas do tutorial estão fora do banco avaliável e nunca mexem no rating |

### Por que “só na estreia” é a regra honesta

- Se posição repetida desse rating, bastava farmar o próprio Ciclo: na décima repetição a pessoa já sabe a resposta de cor, e o rating subiria sem o olho ter melhorado em posição nova nenhuma.
- Separando as coisas, cada número mede uma coisa só: **rating mede leitura de posição nova; tempo de ciclo mede reconhecimento de posição conhecida.** Misturar os dois estraga os dois.
- Sem backend, não existe calibração entre pessoas: o rating compara o jogador de hoje com o jogador de ontem, e a tela diz isso (“rating local e provisório”). Prometer mais que isso seria mentira com número bonito.
- Consequência aceita e dita na interface: quando as posições do banco acabarem as estreias, o rating para de mexer até entrar posição nova. Isso é o sistema sendo honesto, não um bug.

## 7. Acerto, erro e explicação

O feedback é imediato, curto e sempre no mesmo formato, nos dois modos:

- **Acerto:** ✓ na peça + frase curta de confirmação + o motivo em poucas palavras. Ex.: “✓ Isso. Cavalo sem defensor.”
- **Erro:** ✕ na peça clicada, ✓ na peça certa + **uma frase** explicando. Ex.: “✕ Essa tinha defensor. A fraca era o cavalo, sem ninguém cuidando.”
- **Sem resposta (tempo do Diário):** marca própria (—) + “O tempo acabou nessa.” Sem bronca e **sem queimar a estreia** da posição.
- O relógio **pausa** durante a explicação nos dois modos. Ler por que errou nunca custa tempo — senão o jogo ensinaria a não ler.
- A explicação vem da autoria da posição (uma frase por posição, revisada junto com ela), não de texto genérico. “Você errou” sem dizer o quê não ensina nada e não entra.
- Avançar é clique/tecla do jogador (**Próxima**), sem avanço automático cronometrado: quem quer olhar o tabuleiro mais um pouco, olha.

## 8. Progressão e conquistas

Progressão da v1 são três trilhos, todos do próprio jogador contra ele mesmo:

1. **Rating local** subindo nas estreias (§6).
2. **Tempo de ciclo** descendo com ≥ 27/30 (§5).
3. **Conquistas e dias jogados acumulados** — contador de dias diferentes em que jogou, que **nunca reseta** (ver §9 de retenção: acumula, não pune).

Sem XP, sem moeda, sem nível que trava conteúdo. Os dois modos estão abertos desde o primeiro minuto.

### Conquistas (condição exata)

As conquistas da v1 são **9** — as implementadas:

| Conquista | Condição |
|---|---|
| **Bati o olho** | Primeiro acerto (a primeira posição acertada) |
| **10/10 sem sofrer** | Fechar o Diário **oficial** com 10/10 dentro dos 60s — arquivo e replay (treino) não contam |
| **Tá pouco, sofre mais** | Errar 3 posições seguidas e mesmo assim terminar o modo (Diário ou Ciclo) |
| **The rooooook!!!** | Acertar uma **torre fraca** |
| **Rei pelado** | Acertar um **rei fraco** |
| **Loop fechado** | Completar o primeiro Ciclo inteiro (30 posições resolvidas) |
| **Metade do tempo** | Registrar um ciclo com tempo ativo ≤ 50% do **primeiro ciclo** |
| **Rating 1200** | Rating local (provisório) chegar a 1200 |
| **Rating 1400** | Rating local (provisório) chegar a 1400 |

As outras 4 — **Não caiu na isca**, **Ciclo que vale**, **Arquivo vivo** e **Sete dias de olho** — são **expansão futura nomeada** (§14): não são da v1 e não aparecem na tela como faltantes.

Conquista desbloqueada aparece uma vez, com nome + condição em texto, e fica listada numa tela simples (desbloqueadas e faltantes, com a condição visível — nada de conquista secreta para forçar clique). Nenhuma conquista exige jogar em dia específico, horário específico ou sequência de dias.

## 9. Retenção honesta

### Por que a pessoa volta amanhã

- **Baixar o próprio tempo:** “ontem fechei o ciclo em 3:12; hoje quero 2:53.” A meta é concreta, é dela, e o gráfico mostra se está chegando.
- **Diário novo:** 10 posições novas na seed do dia — e o resultado copiável para comparar com quem jogou o mesmo dia, sem ranking nem humilhação pública.
- **Rating subindo em posição nova:** prova de que o olho melhorou de verdade, não de que decorou o conjunto.
- **Arquivo dos últimos 14 dias:** perdeu um dia? Ele continua jogável dentro da janela de 14 dias da v1, sem pressa. Dias anteriores são expansão futura (§14) — a janela é limite da v1, não punição por ausência: rating, recorde e conquistas não expiram.

### O que NÃO fazemos (regra, não promessa vaga)

- **Sem streak punitivo:** nenhum contador de dias seguidos que zera, nenhuma chama apagando, nenhum “você perdeu sua sequência”. Dias jogados só acumulam.
- **Sem notificação:** nenhum push, e-mail ou lembrete de “volte para jogar”. O jogo espera calado.
- **Sem dark pattern:** sem recompensa aleatória, sem caixa surpresa, sem timer de escassez, sem “só hoje”, sem botão de sair escondido, sem culpa em texto nenhum (“tem certeza que quer parar?” não existe aqui).
- **Sem punição por ausência:** rating não decai, recorde não expira, conquista não some. Voltar depois de um mês é igual a voltar amanhã em rating, recorde e conquistas (só o arquivo da v1 cobre os últimos 14 dias), só com o olho enferrujado — e isso o Ciclo resolve.
- **Sem comparação forçada:** nenhum ranking público na v1; o resultado copiável é a pessoa quem decide colar, onde quiser.

Se o jogo só retém com truque, o problema é o jogo. A aposta da v1 é que baixar o próprio tempo já é motivo suficiente — é o motivo que o próprio Daniel deu para a ideia do Ciclo.

## 10. Falas e textos da interface

Tom: direto, curto, bem-humorado, em português. Frase que não caiba num fôlego não entra. O jogo brinca **com** o jogador, nunca **do** jogador: erro ganha explicação, não deboche. As falas rotacionam sem repetir a mesma duas vezes seguidas.

### Acerto (rotação)

- “Isso. Bateu o olho, achou.”
- “Boa. Sem defensor, sem dó.”
- “Achou o fraco.”
- “Olho rápido, clique certo.”
- “Essa tava pedindo.”
- “Conferiu e clicou. É assim.”

### Erro (sempre seguida da explicação da posição)

- “Essa tinha defensor.” + explicação
- “Caiu na isca.” + explicação
- “Quase. A fraca era outra.” + explicação
- “O suspeito tinha álibi.” + explicação
- “Essa tava cuidada.” + explicação

### Fim de Diário

- 10/10: **“10/10. Hoje o olho tava afiado.”**
- 8–9/10: **“Quase perfeito. O peão fraco que escapou fica pra amanhã.”**
- 5–7/10: **“Metade do caminho. Confere o defensor e volta.”**
- 0–4/10: **“Dia difícil pro olho. O arquivo guarda esse dia pra revanche.”** (dentro da janela de 14 dias)
- Tempo estourou: **“O relógio ganhou essa. Amanhã tem seed nova.”**

Abaixo, sempre: resultado copiável + botões **Copiar resultado** · **Ir pro Ciclo** · **Arquivo**.

### Fim de Ciclo

- Novo recorde: **“Novo recorde: 2:53 com 28/30. Baixou de 3:12.”**
- Válido, sem recorde: **“Valeu pro recorde, mas não baixou: 3:20. Recorde segue 3:12.”**
- Abaixo de 27/30: **“24/30 — não valeu pro recorde. Tempo bom com erro demais é chute rápido.”**
- Primeiro ciclo: **“Loop fechado. Agora é baixar esse tempo.”**

### Convite para outro ciclo (sem pressão)

- “Mais um ciclo? O recorde tá logo ali.”
- “Quer tentar baixar de 3:12?”
- “Outro ciclo, mesmo conjunto, olho mais rápido.”
- Botões sempre em pé de igualdade: **Outro ciclo** · **Parar por aqui**. “Parar por aqui” nunca vem menor, cinza ou escondido.

### Textos fixos

- Rating: **“Rating local (provisório): 1084 — só muda em posição nova.”**
- Recorde: **“Recorde do ciclo: 3:12 (28/30). Só vale com 27/30 ou mais.”**
- Diário antes do 1º clique: **“O relógio só anda depois do primeiro clique.”**
- Arquivo: **“Arquivo: últimos 14 dias, jogáveis. Sem pressa e sem punição.”** Dias anteriores a isso são expansão futura, sem promessa na tela da v1.

## 11. Acessibilidade — requisito de aceite

Acessibilidade não é polimento final: é **critério de aceite da v1**. Se um item do checklist falhar, a v1 não está pronta, do mesmo jeito que se o Diário não contasse 10 posições. Checklist assinado item a item antes de considerar a v1 entregue:

- [ ] **Teste do cinza:** com a tela inteira em escala de cinza, o jogo continua 100% jogável e legível — peças, casas, acerto, erro, gráfico e resultado.
- [ ] **Nunca só cor:** acerto é ✓ + texto, erro é ✕ + texto, sem resposta é — + texto; ciclo válido/inválido difere por forma e rótulo; resultado copiável usa símbolo + texto. Cor pode acompanhar, nunca carregar a informação sozinha.
- [ ] **Peças legíveis sem cor:** peças em discos claro/escuro **com a letra da peça** (P, C, B, T, D, R), casas com padrão além da cor. Dá para distinguir tudo sem enxergar matiz nenhum.
- [ ] **Só teclado:** jogo inteiro jogável sem mouse — setas ou WASD movem o foco casa a casa, Enter/Espaço clica na peça focada, Tab alcança todos os botões em ordem lógica, Esc volta/fecha. Foco sempre visível, com contorno e rótulo, nunca só mudança de cor.
- [ ] **Botão EU SOU ESSE:** botão visível junto ao tabuleiro, **separado do botão de contraste alto**, que, ao ser acionado, marca as peças do **lado caçador** (a cor oposta à da peça fraca) com selo de texto **“VOCÊ” + moldura** de forma distinta — nunca só cor —, alternável a qualquer momento, inclusive no meio de uma posição, sem custo de tempo de decisão enquanto o marcador é ligado/desligado. Resolve o “trabalho mental de eu sou esse” sem depender de cor.
- [ ] **Tabuleiro grande:** 640–720px no PC, alvo de clique de cada casa confortável, sem peça miúda.
- [ ] **Leitor de tela:** posição descrita em texto (peças e casas), feedback de acerto/erro anunciado (aria-live), gráfico acompanhado da tabela equivalente, botões com nome claro.
- [ ] **Zoom e movimento:** utilizável com zoom de 200% sem perder o tabuleiro; nenhuma animação essencial; respeita `prefers-reduced-motion`.
- [ ] **Tempo justo:** relógio pausa em toda explicação; Diário não anda antes do primeiro clique; ninguém perde por ler devagar o feedback.
- [ ] **Contraste:** texto e símbolos com contraste suficiente sobre qualquer casa, claro ou escura, testado também no cinza. **Contraste alto é botão próprio, separado do EU SOU ESSE** — um não liga o outro.

## 12. Direitos e nomes

- **Posições 100% autorais:** geradas por templates próprios e **revisadas uma a uma** antes de entrar no banco (resposta única, explicação escrita, dificuldade e tema etiquetados). Nenhuma posição copiada de livro, site ou banco de puzzles de terceiros.
- **Nada do livro Woodpecker nem do Chess.com:** nem posições, nem textos, nem nomes. A ideia geral de repetir um conjunto de táticas e de ter um rating de puzzles é conceito, não material protegido — e mesmo assim a interface usa só os nossos nomes.
- **Na tela é “Ciclo” e “rating local”:** esses são os nomes oficiais na interface, no resultado copiável e em qualquer divulgação. “Woodpecker” e “Chess.com” não aparecem no jogo.
- Elo é matemática pública; a fórmula da §6 é a clássica, sem marca de ninguém.
- Expansão futura com banco externo só entra se for licença livre de verdade (ex.: Lichess CC0) **e** passar pelo validador de resposta única — licença livre não dispensa revisão.

## 13. Fora da v1 (cortado pelo revisor)

Cortado de propósito, para a v1 caber em 6–7h e provar o núcleo antes de enfeitar:

- Rever a posição 3× com linhas de ataque desenhadas (é uma engine parcial disfarçada; caro e fora do conceito de um clique).
- Fantasma do recorde correndo junto no Ciclo.
- Treino adaptativo (escolher próxima posição pelo erro do jogador).
- Tabuleiro virado (jogar de pretas / inverter perspectiva).
- Temas desbloqueáveis e qualquer cosmético.
- Penalidade de −3s por erro (erro já encerra a posição; punir duas vezes ensina a ter medo de clicar).
- Ranking público, contas, backend, sincronização entre aparelhos.
- Notificação, streak, loja, moeda — não é “fora da v1”, é fora do jogo (§9).

## 14. Expansão futura (depois da v1 provada)

Só depois que a v1 estiver jogável, acessível pelo checklist e com o ok do Daniel:

1. **Conjunto maior de posições autorais (90–120):** mais estreias ⇒ rating local com fôlego de verdade, e Ciclos com conjuntos novos para quando o de 30 estiver decorado demais.
2. **Banco Lichess CC0 com validador:** importar só com licença confirmada, resposta única validada automaticamente e explicação escrita/revisada — nunca despejar banco cru no jogo.
3. **Novos temas de posição** (ex.: peça sobrecarregada, defensor desviado), sempre um tema por posição e resposta única.
4. **Conjuntos de Ciclo temáticos** (só iscas, só torres), reaproveitando recorde ≥ 27/30 e gráfico.
5. **Arquivo além dos 14 dias:** liberar dias anteriores à janela da v1, com a seed de cada dia e resultado marcado (treino).
6. **As 4 conquistas fora da v1:** **Não caiu na isca**, **Ciclo que vale**, **Arquivo vivo** e **Sete dias de olho**, com as condições fechadas quando entrarem.
7. Reavaliar itens cortados (§13) um a um, com o mesmo critério: entra se reforçar a decisão central — clicar rápido ou conferir o defensor — sem virar outro jogo.

## 15. Resumo de aceite da v1

A v1 está pronta quando, ao mesmo tempo:

- Diário roda 10 posições/60s com seed do dia (America/Sao_Paulo) e relógio de decisão que pausa na explicação, arquivo dos **últimos 14 dias** jogável, resultado copiável ✓/✕/— com tempo decimal e “(treino)” em arquivo/replay, e timeout sem resposta sem queimar estreia;
- Ciclo roda o conjunto curado representativo de 30 (dificuldade/temas variados, inclui torre fraca), ordem embaralhada com seed do número do ciclo, tempo ativo, recorde só com ≥ 27/30 e gráfico de barras com símbolo + rótulo por barra, linha do recorde em texto e tabela;
- rating local (Elo, K=32, piso 100) muda só em estreia e a tela diz “rating local (provisório)”;
- tutorial/demo usa só as 3 posições dedicadas fora do banco avaliável (olho, isca defendida, ritmo), ensinando jogando nos primeiros 30 segundos, com os textos da §3;
- as 9 conquistas da v1 (§8) disparam nas condições exatas; as outras 4 são expansão futura nomeada;
- checklist de acessibilidade da §11 assinado item a item, incluindo teste do cinza, só teclado e botão **EU SOU ESSE**;
- nenhuma posição, texto ou nome veio do livro Woodpecker ou do Chess.com; na tela, só “Ciclo” e “rating local”.
