# ♟️ Peão Fraco — Faça o lance

**Bate o olho. Acha o peão fraco. Faz o lance.**

Treino de táticas de xadrez direto no navegador: nada de só apontar onde a posição está fraca — aqui você **faz o lance tático no tabuleiro**, e se a tática continua, o adversário responde e você faz o próximo.

▶️ **Jogar:** https://vyg7ujk.github.io/peao-fraco/

> O link já está publicado. Esta reforma — “faça o lance” no lugar de só clicar na peça fraca, com o layout de página de puzzles descrito abaixo — entra no ar depois do ok final do Daniel.

## A tela

Layout estilo página de puzzles, com identidade própria: barra superior simples, tabuleiro grande à esquerda e painel lateral à direita.

- **Em cima do tabuleiro:** de quem é a vez e o objetivo da posição.
- **Embaixo do tabuleiro, nesta ordem:** os botões de voltar/avançar entre posições, o rating local (provisório) e quanto ganhou/perdeu nele, e o botão de dica.
- **Embaixo disso:** a dica e a solução — a mensagem/explicação e o revelar.
- **Painel lateral direito:** o modo Diário/Ciclo, o progresso, o tempo, os lances, o resultado e as conquistas.

## Como jogar

Em cada posição, é a sua vez e existe um lance que pune a fraqueza do outro lado. Ache e faça:

- **Mouse/toque:** clique na sua peça para selecionar e clique na casa de destino — ou simplesmente **arraste e solte**.
- **Teclado:** setas (ou WASD) movem o cursor casa a casa, **Enter/Espaço** seleciona a peça e confirma o destino, **Esc** cancela a seleção.
- Ao selecionar uma peça, as casas legais dela aparecem marcadas — legalidade não é o desafio; o desafio é escolher **qual** lance.
- Se a tática tiver continuação, o **adversário responde sozinho** e você faz o lance seguinte, até fechar a sequência.
- **Lance legal errado não encerra a posição:** o jogo explica por que aquele lance não resolve (sem entregar a solução), marca a posição como **falhada** — ela não conta mais como limpa — e você **tenta de novo** da mesma posição até fechar a tática ou revelar.
- **Lance ilegal não é punição:** o jogo diz por que é ilegal e nada muda. Errar a regra não é errar a tática.
- **Dica em dois níveis:** o nível 1 mostra o texto de dica da posição e é **grátis**; o nível 2 aponta a peça do lance certo e **custa o limpa** da posição.
- **Revelar solução** anima a sequência certa lance a lance e conta como **falha**; depois de revelar, o avanço é manual, pelo botão **Próxima**.
- **Resolveu, avança sozinho:** ao fechar a tática, o jogo celebra brevemente (~900 ms) e avança **automaticamente** para a próxima posição, sem botão de continuar. A explicação da posição resolvida continua visível na posição seguinte, rotulada **“Posição anterior: …”** (com tema, solução e a nota de rating daquela posição, quando houver), até o seu primeiro gesto nela — fazer/tentar um lance, pedir dica ou revelar limpa o texto. O cronômetro da posição seguinte já está correndo enquanto você lê: ler a explicação anterior conta no tempo ativo (sem teto — não corta o jogo, só fica registrado). No fim do Diário/Ciclo, mostra o resultado normalmente.

Uma posição só conta como **limpa** (✓) se você fechar a tática sem lance legal errado, sem revelar e sem usar a dica de nível 2. Fechar depois de errar ou da dica forte conta como resolvida, mas não limpa (◐); revelar conta como falha (✕).

Na primeira visita, um **tutorial jogável de 4 lições** ensina jogando, em posições dedicadas fora do banco que vale rating: selecionar e capturar a peça pendurada, a **isca defendida** (conferir o defensor antes de capturar), fazer o lance de mate e uma sequência com resposta do adversário. Resolvendo uma lição, ele avança automaticamente para a próxima, como nos modos; resolvendo a **última lição**, volta sozinho à lição 1 em ~900 ms (loop), sem botão. Só **revelando** a última lição aparece o botão **Recomeçar o tutorial** (nas outras lições, revelar avança pelo botão **Próxima lição**). Dá para **pular o tutorial** e refazer depois pelo botão **?** (Como joga).

## Modos

### 📅 Diário
- **10 posições**, com a **mesma seed para todo mundo naquele dia** (data em America/Sao_Paulo) — dá para comparar o resultado com os amigos sem desculpa de “minha seed foi mais difícil”.
- **Sem teto de tempo:** um cronômetro conta para cima o tempo ativo de resolução — só enquanto a posição está aberta esperando seu lance e a aba está visível; pausa na celebração de ~900 ms ao resolver, depois de revelar (enquanto espera o botão **Próxima**) e com a aba oculta. No Diário, ele começa no seu primeiro gesto. A explicação da posição anterior fica visível na seguinte até o primeiro gesto, mas o cronômetro dessa posição já corre enquanto você lê — essa leitura conta no tempo ativo. O tempo final fica **registrado no resultado**, mas nunca corta o jogo.
- A primeira vez que você completa o Diário de hoje é o **resultado oficial**; jogar de novo é treino e não sobrescreve o oficial. O arquivo traz **hoje e os 13 dias anteriores** jogáveis, marcados como treino.
- No fim, um **resultado copiável** em texto puro (✓ limpa, ◐ resolvida com erro ou dica forte, ✕ revelada, com legenda e tempo), legível em qualquer lugar, sem depender de cor.

### 🔁 Ciclo
- Um conjunto fixo de **30 posições** do banco, repetido em ciclos, com a ordem embaralhada a cada volta para você reconhecer a posição, não decorar a sequência.
- A cada volta, a meta é a mesma: **o mesmo conjunto, cada vez mais rápido** — menor tempo ativo total, mantendo **pelo menos 27/30 posições limpas** para o tempo valer como **recorde**. Abaixo disso, o ciclo entra no histórico, mas não vale recorde.
- Histórico e gráfico de tempos por ciclo ficam salvos, com a linha do recorde e cada ciclo descrito em texto na lista de histórico.
- A ideia não é decorar a resposta — é reconhecer o padrão e fazer o lance sem pensar, igual a reconhecer uma palavra sem soletrar.

## Rating honesto

- **Rating local (provisório)**, estilo Elo (**K = 32** contra a dificuldade da posição), começando em **1000** e com **piso 100** — e o nome diz tudo: é local, fica no seu navegador, e não se compara com rating de nenhum outro site.
- **Toda apresentação no Diário e no Ciclo liquida rating uma vez** — posição de estreia ou repetida, tanto faz. Errar uma posição que você já conhecia derruba o rating igual: conhecer e ainda assim errar também é informação. Só o **tutorial** e a **revisão** (voltar/avançar entre posições já apresentadas) não valem rating.
- Cada apresentação é **liquidada no primeiro evento que decide**: no primeiro lance legal errado, na dica de nível 2 ou ao revelar, conta como derrota na hora; fechando a tática limpa, conta como vitória. O tempo não entra na fórmula.
- **Repetir não farma:** um livro-razão por posição guarda quanto cada posição já rendeu de rating, com **teto de ganho líquido de +24 por posição**. Acertar sobe só até esse teto — posição que já rendeu o máximo rende pouco ou nada ao acertar de novo. Já a **perda é sempre integral** (só segurada pelo piso 100) e reabre espaço para recuperar até o teto acertando depois. Ou seja: decorar a resposta não infla o número, mas errar sempre derruba.
- Quem já tinha save antigo não é punido nem premiado na troca de regra: posições já vistas entram no livro-razão com **+12 líquido inicial** (metade do teto).
- O progresso inteiro fica no navegador (localStorage): sem conta, sem cadastro, sem servidor, sem streak punitivo e sem notificação cobrando volta.

## Conquistas

São **11 conquistas**, todas você contra você mesmo:

| Conquista | Condição |
|---|---|
| **Bati o olho** | Resolver a primeira posição sem erro |
| **10/10 sem sofrer** | Fechar o Diário oficial com as 10 posições limpas |
| **Tá pouco, sofre mais** | Falhar em 3 posições seguidas e continuar jogando |
| **The rooooook!!!** | Resolver limpa uma posição cuja solução começa com lance de torre |
| **Rei pelado** | Resolver limpa uma posição de mate |
| **Volta por cima** | Resolver uma posição depois de errar o lance |
| **Olho quente** | 5 posições limpas seguidas |
| **Loop fechado** | Completar 1 ciclo inteiro |
| **Metade do tempo** | Terminar um ciclo em até metade do tempo do primeiro |
| **Rating 1200** | Chegar a 1200 de rating local |
| **Rating 1400** | Chegar a 1400 de rating local |

## O método por trás

**Repetição em ciclos.** Tática se aprende por reconhecimento de padrões, e padrão só vira reflexo com repetição. Por isso o modo Ciclo volta sempre às mesmas 30 posições, acelerando: na primeira volta você *calcula*, nas seguintes você *enxerga e faz o lance*.

E o nome do jogo é o método de leitura: bater o olho e procurar o peão fraco — a peça solta, pendurada, mal defendida — conferir se tem defensor escondido e punir fazendo o lance.

O banco atual tem **59 posições autorais** (`pf2-001` a `pf2-059`, dificuldade 620–1750), geradas por templates paramétricos próprios e **validadas por código** antes de entrar no jogo: legalidade de cada lance da solução, alternância jogador/adversário, desfecho da tática e unicidade prática do primeiro lance.

## Acessibilidade

- **Botão EU SOU ESSE:** marca as peças do lado que você joga com o selo de texto **“VOCÊ” + moldura**, para ninguém gastar o trabalho mental de “eu sou esse” no meio da pressa. Nunca só cor.
- **Alto contraste** em botão próprio, separado do EU SOU ESSE — um não liga o outro.
- **Nunca só cor:** limpa é ✓ + texto, resolvida não limpa é ◐ + texto, revelada é ✕ + texto; casas legais, capturas e seleção têm forma e contorno próprios, e cada peça carrega a letra dela (R, D, T, B, C, P). O jogo continua jogável em escala de cinza.
- **Teclado completo**, com cursor sempre visível: dá para jogar inteiro sem mouse, incluindo selecionar peça, escolher destino, cancelar e escolher a peça da promoção.
- **Leitor de tela:** cada casa anuncia casa e peça, e mensagens, explicação e lista de lances são anunciados via `aria-live`; o gráfico do Ciclo tem resumo em texto e a lista de histórico descreve cada ciclo.
- Respeita `prefers-reduced-motion`: sem animação de lance quando o sistema pede menos movimento.

## Rodando localmente

Site estático puro — sem build, sem dependências, sem instalação.

Opção 1, a mais simples: abra o `index.html` no navegador.

Opção 2, com um servidor estático qualquer, a partir da raiz do projeto:

```bash
# Python
python3 -m http.server 8000

# ou Node
npx serve .
```

Depois acesse `http://localhost:8000`.

Para conferir o banco de posições (legalidade de cada lance da solução, alternância jogador/adversário e desfecho), com Node:

```bash
node tools/validate-positions.mjs
```

Para regenerar o banco a partir dos templates autorais, com Python (sem dependências):

```bash
python3 tools/generate-positions.py
```

## Estrutura do projeto

```
peao-fraco/
├── index.html                  # página do jogo
├── css/
│   └── style.css               # estilos, alto contraste, selo VOCÊ
├── js/
│   ├── game.js                 # lógica: Diário, Ciclo, rating, conquistas
│   ├── positions.js            # banco: 59 posições autorais (pieces+turn+solution UCI+hint)
│   ├── pieces.js               # peças SVG desenhadas em código
│   └── audio.js                # sons sintetizados via WebAudio
├── docs/
│   ├── DESIGN.md               # design, mecânica e contrato de dados
│   └── ESPECIALISTAS.md        # quem cuida de cada arquivo
├── tools/
│   ├── generate-positions.py   # gera js/positions.js dos templates autorais
│   └── validate-positions.mjs  # validador das posições
└── LICENSE
```

## Contribuir e dar feedback

Achou um bug, uma posição duvidosa ou uma barreira de acessibilidade? **Abra uma issue** no repositório — é o canal oficial de feedback. O link **Enviar feedback** no rodapé do jogo já abre a issue pré-preenchida com o modo e o id da posição atual.

Feedback que ajuda de verdade:
- **Bug:** o que você fez, o que esperava, o que aconteceu (e o navegador, se puder).
- **Posição estranha:** o id da posição (ex.: `pf2-021`) e por que ela parece errada, ambígua ou com outro lance igualmente bom.
- **Acessibilidade:** qualquer barreira jogando com teclado, leitor de tela ou com os modos de cor.

Pull requests são bem-vindos, mas para mudanças grandes abra uma issue antes — assim ninguém trabalha à toa.

## Créditos e direitos

- **Posições autorais**, criadas para este jogo a partir de templates paramétricos próprios (`tools/generate-positions.py`) e **validadas por código** (`tools/validate-positions.mjs`): nenhum dataset, livro ou banco de puzzles de terceiros — nem posições, nem textos, nem nomes.
- **Peças SVG desenhadas em código**, feitas para este projeto — nenhum pacote de peças de terceiros.
- O método é **inspirado** na repetição de táticas em ciclos, uma técnica de treino conhecida — sem copiar livro, curso nem puzzles de terceiros.
- O layout segue o formato genérico de uma página de puzzles (tabuleiro grande à esquerda, painel lateral à direita), com identidade própria — sem copiar marca, logo, peças, cores nem textos de terceiros.

## Licença

[MIT](LICENSE) © 2026 Daniel Rocha Bello Suarez
