# ♟️ Peão Fraco

**Bate o olho. Acha a peça fraca. Antes do relógio acabar.**

Treino de xadrez para PC, direto no navegador: em vez de resolver o puzzle inteiro, você treina o primeiro reflexo — enxergar onde a posição está fraca.

▶️ **Jogar:** https://vyg7ujk.github.io/peao-fraco/ *(em breve — ainda não publicado)*

## Como jogar

São dois modos, um para cada tipo de treino:

### 📅 Diário
- **10 posições em 60 segundos**, com a mesma seed para todo mundo naquele dia.
- Em cada posição, clique na peça fraca — aquela que está solta, pendurada ou mal defendida.
- Acertou, avança. O relógio não espera.
- Como o desafio é igual para todos, dá para comparar o resultado com os amigos sem desculpa de "minha seed foi mais difícil".

### 🔁 Ciclo
- Um conjunto fixo de **30 posições**, repetido em ciclos.
- A cada volta, o tempo aperta: o mesmo conjunto, cada vez mais rápido.
- A ideia não é decorar a resposta — é reconhecer o padrão sem pensar, igual a reconhecer uma palavra sem soletrar.

## O método por trás

Duas ideias sustentam o jogo:

**1. Repetição em ciclos.** Tática se aprende por reconhecimento de padrões, e padrão só vira reflexo com repetição. Por isso o modo Ciclo volta sempre às mesmas 30 posições, acelerando: na primeira volta você *calcula*, nas seguintes você *enxerga*.

**2. Rating honesto.** O rating local, no estilo puzzle, **só muda na estreia de cada posição**. Repetir uma posição que você já viu treina velocidade, mas não infla o número — rating que sobe decorando resposta é mentira, e aqui ele mede só o que você faz diante do desconhecido.

O progresso fica salvo no navegador (localStorage): sem conta, sem cadastro, sem servidor.

## Acessibilidade

- **Alto contraste** e modos pensados para **daltonismo** — a informação nunca depende só da cor.
- **Teclado completo**: dá para jogar inteiro sem mouse, com foco visível.
- Feito para PC, com tabuleiro grande e leitura rápida da posição.

## Rodando localmente

É um site estático puro — sem build, sem dependências, sem instalação.

Opção 1, a mais simples: abra o `index.html` no navegador.

Opção 2, com um servidor estático qualquer, a partir da raiz do projeto:

```bash
# Python
python3 -m http.server 8000

# ou Node
npx serve .
```

Depois acesse `http://localhost:8000`.

## Estrutura do projeto

```
peao-fraco/
├── index.html   # página do jogo
├── css/         # estilos (inclui alto contraste e daltonismo)
├── js/          # lógica: modos, rating, posições, acessibilidade
├── docs/        # documentação do projeto
└── tools/       # ferramentas de apoio ao desenvolvimento
```

## Contribuir e dar feedback

Achou um bug, uma posição duvidosa, ou tem uma ideia de modo novo? **Abra uma issue** no repositório — é o canal oficial de feedback.

Feedback que ajuda de verdade:
- **Bug:** o que você fez, o que esperava, o que aconteceu (e o navegador, se puder).
- **Posição estranha:** qual modo, qual posição e por que ela parece errada ou ambígua.
- **Acessibilidade:** qualquer barreira que você encontrou jogando com teclado ou com os modos de cor.

Pull requests são bem-vindos, mas para mudanças grandes abra uma issue antes — assim ninguém trabalha à toa.

## Créditos e direitos

- **Posições autorais**, criadas pela equipe do projeto para a v1.
- O método é **inspirado** na repetição de táticas em ciclos, uma técnica de treino conhecida — sem copiar livro, curso nem puzzles de terceiros.
- As **peças são SVG desenhadas em código**, feitas para este projeto.
- Expansão futura possível: um banco maior de posições a partir da base pública do Lichess (CC0). Isso é plano, não fonte atual — a v1 usa só posições autorais.

## Licença

[MIT](LICENSE) © 2026 Daniel Rocha Bello Suarez
