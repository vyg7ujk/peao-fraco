#!/usr/bin/env python3
"""Gera js/positions.js do Peão Fraco: posições táticas autorais por templates
paramétricos (sem dataset externo). Valida legalidade, solução, desfecho
(mate / ganho material >= 3 / promoção a dama), robustez da resposta do
adversário e unicidade prática do 1º lance por força bruta.
Preserva as posições já publicadas com os mesmos ids (nunca renumera):
só acrescenta os temas coração que faltarem (Peão fraco, Torre fraca,
Rei exposto) e regenera explicações concretas, únicas por posição.
Sem dependências. Roque e en passant não são gerados: nenhum template os usa,
então o motor os ignora (documentado também no validador .mjs).
Uso: python3 tools/generate-positions.py
"""
import json, os, itertools

VAL = {'p': 1, 'n': 3, 'b': 3, 'r': 5, 'q': 9, 'k': 0}
KN = [(1,2),(2,1),(-1,2),(-2,1),(1,-2),(2,-1),(-1,-2),(-2,-1)]
DIRS = {'r': [(1,0),(-1,0),(0,1),(0,-1)], 'b': [(1,1),(1,-1),(-1,1),(-1,-1)]}
DIRS['q'] = DIRS['r'] + DIRS['b']
opp = lambda c: 'b' if c == 'w' else 'w'
inside = lambda x, y: 0 <= x < 8 and 0 <= y < 8
sq = lambda x, y: chr(97 + x) + str(y + 1)
xy = lambda s: (ord(s[0]) - 97, int(s[1]) - 1)

def board_of(pieces):
    return {xy(p['sq']): (p['type'], p['color']) for p in pieces}

def attacked(bd, tx, ty, by):
    for (x, y), (t, c) in bd.items():
        if c != by: continue
        dx, dy = tx - x, ty - y
        if t == 'p':
            if dy == (1 if c == 'w' else -1) and abs(dx) == 1: return True
        elif t == 'n':
            if (dx, dy) in KN: return True
        elif t == 'k':
            if max(abs(dx), abs(dy)) == 1: return True
        else:
            for sx, sy in DIRS[t]:
                nx, ny = x + sx, y + sy
                while inside(nx, ny):
                    if (nx, ny) == (tx, ty): return True
                    if (nx, ny) in bd: break
                    nx += sx; ny += sy
    return False

def in_check(bd, color):
    k = next(p for p, (t, c) in bd.items() if t == 'k' and c == color)
    return attacked(bd, k[0], k[1], opp(color))

def pseudo(bd, color):
    out = []
    for (x, y), (t, c) in list(bd.items()):
        if c != color: continue
        if t == 'p':
            d = 1 if c == 'w' else -1
            start, last = (1, 7) if c == 'w' else (6, 0)
            if inside(x, y + d) and (x, y + d) not in bd:
                if y + d == last:
                    out += [(x, y, x, y + d, pr) for pr in 'qrbn']
                else:
                    out.append((x, y, x, y + d, ''))
                    if y == start and (x, y + 2 * d) not in bd:
                        out.append((x, y, x, y + 2 * d, ''))
            for dx in (-1, 1):
                nx, ny = x + dx, y + d
                if inside(nx, ny) and (nx, ny) in bd and bd[(nx, ny)][1] != c \
                        and bd[(nx, ny)][0] != 'k':
                    if ny == last:
                        out += [(x, y, nx, ny, pr) for pr in 'qrbn']
                    else:
                        out.append((x, y, nx, ny, ''))
        elif t in ('n', 'k'):
            steps = KN if t == 'n' else [(a, b2) for a in (-1,0,1) for b2 in (-1,0,1) if a or b2]
            for dx, dy in steps:
                nx, ny = x + dx, y + dy
                if inside(nx, ny) and ((nx, ny) not in bd or
                        (bd[(nx, ny)][1] != c and bd[(nx, ny)][0] != 'k')):
                    out.append((x, y, nx, ny, ''))
        else:
            for sx, sy in DIRS[t]:
                nx, ny = x + sx, y + sy
                while inside(nx, ny):
                    if (nx, ny) in bd:
                        if bd[(nx, ny)][1] != c and bd[(nx, ny)][0] != 'k':
                            out.append((x, y, nx, ny, ''))
                        break
                    out.append((x, y, nx, ny, ''))
                    nx += sx; ny += sy
    return out

def apply(bd, m):
    fx, fy, tx, ty, pr = m
    nb = dict(bd)
    t, c = nb.pop((fx, fy))
    nb.pop((tx, ty), None)
    nb[(tx, ty)] = (pr or t, c)
    return nb

def legal(bd, color):
    return [m for m in pseudo(bd, color) if not in_check(apply(bd, m), color)]

uci = lambda m: sq(m[0], m[1]) + sq(m[2], m[3]) + m[4]
def parse_uci(bd, color, u):
    for m in legal(bd, color):
        if uci(m) == u: return m
    return None

def material(bd, color):
    return sum(VAL[t] if c == color else -VAL[t] for t, c in bd.values())

def is_mate(bd, color_to_move):
    return in_check(bd, color_to_move) and not legal(bd, color_to_move)

def effective_gain(bd0, bd1, player):
    """Ganho material líquido: busca de capturas (quiescência) a partir do
    lance final, para recapturas óbvias não inflarem o ganho."""
    if is_mate(bd1, opp(player)): return 99
    base = material(bd0, player)
    def qsearch(bd, turn, depth):
        delta = material(bd, player) - base
        if depth == 0: return delta
        vals = [delta]
        for m in legal(bd, turn):
            if (m[2], m[3]) in bd or m[4] == 'q':
                vals.append(qsearch(apply(bd, m), opp(turn), depth - 1))
        return min(vals) if turn != player else max(vals)
    return qsearch(bd1, opp(player), 4)

def outcome_ok(bd0, bd1, player, last_move):
    """Desfecho final: mate, ganho material líquido >=3 ou promoção a dama."""
    if is_mate(bd1, opp(player)): return True
    if last_move[4] == 'q': return True
    return effective_gain(bd0, bd1, player) >= 3

def alt_value(bd0, player, m, plies, threshold=99):
    """Valor prático de um 1º lance alternativo: material após a melhor
    resposta simples do adversário (e, se a solução tem 3 lances, após o
    melhor 2º lance do jogador). Mate vale 99."""
    bd1 = apply(bd0, m)
    if is_mate(bd1, opp(player)): return 99
    if plies < 3: return effective_gain(bd0, bd1, player)
    replies = legal(bd1, opp(player))
    if not replies: return -99  # afogamento: não é ganho
    worst = 99
    for r in replies:
        bd2 = apply(bd1, r)
        best = -99
        moves = sorted(legal(bd2, player),
                       key=lambda m2: -VAL[bd2[(m2[2], m2[3])][0]]
                       if (m2[2], m2[3]) in bd2 else 0)
        for m2 in moves:
            best = max(best, effective_gain(bd0, apply(bd2, m2), player))
            if best >= threshold: break
        if best < threshold: return best  # poda: já não empata com a solução
        worst = min(worst, best)
    return worst

def validate(pos):
    """Retorna lista de erros (vazia = ok). Mesma lógica do validador .mjs."""
    errs = []
    pieces, turn, sol = pos['pieces'], pos['turn'], pos['solution']
    squares = [p['sq'] for p in pieces]
    if len(set(squares)) != len(squares): errs.append('casa duplicada')
    for c in 'wb':
        if sum(1 for p in pieces if p['type'] == 'k' and p['color'] == c) != 1:
            errs.append(f'rei {c} != 1')
    for p in pieces:
        if p['type'] == 'p' and p['sq'][1] in '18': errs.append('peão na 1ª/8ª')
    if errs: return errs
    bd = board_of(pieces)
    wk = next(p for p, (t, c) in bd.items() if t == 'k' and c == 'w')
    bk = next(p for p, (t, c) in bd.items() if t == 'k' and c == 'b')
    if max(abs(wk[0]-bk[0]), abs(wk[1]-bk[1])) <= 1: errs.append('reis adjacentes')
    if in_check(bd, opp(turn)): errs.append('quem não joga está em xeque')
    if in_check(bd, turn): errs.append('jogador começa em xeque')
    if len(sol) not in (1, 3, 5): errs.append('solução fora de 1/3/5 lances')
    if errs: return errs
    # Sequência legal, alternando cores.
    cur, color, last = bd, turn, None
    for u in sol:
        last = parse_uci(cur, color, u)
        if last is None:
            errs.append(f'lance ilegal na solução: {u}'); return errs
        cur = apply(cur, last); color = opp(color)
    if not outcome_ok(bd, cur, turn, last):
        errs.append('final sem mate/ganho>=3/promoção a dama')
    sol_gain = effective_gain(bd, cur, turn)
    if last[4] == 'q': sol_gain = max(sol_gain, 8)
    # Robustez: qualquer resposta do adversário ao 1º lance ainda permite
    # ao jogador atingir o desfecho no lance seguinte (soluções de 3).
    first = parse_uci(bd, turn, sol[0])
    bd1 = apply(bd, first)
    if len(sol) >= 3 and not is_mate(bd1, opp(turn)):
        for r in legal(bd1, opp(turn)):
            bd2 = apply(bd1, r)
            ok = any(outcome_ok(bd, apply(bd2, m2), turn, m2)
                     for m2 in legal(bd2, turn))
            if not ok:
                errs.append(f'resposta {uci(r)} escapa do desfecho'); break
    # Unicidade prática do 1º lance.
    for m in legal(bd, turn):
        if uci(m) == sol[0]: continue
        if alt_value(bd, turn, m, len(sol), sol_gain) >= sol_gain:
            errs.append(f'alternativa equivalente: {uci(m)}'); break
    return errs

# ---------- templates paramétricos (canônico: jogador de brancas) ----------
def P(s, t, c='w'): return {'sq': s, 'type': t, 'color': c}
def cand(theme, pieces, sol, expl, hint, base):
    return {'theme': theme, 'turn': 'w', 'pieces': pieces, 'solution': sol,
            'explanation': expl, 'hint': hint, 'base': base}

def t_mate1():
    out = []
    # Mate na última fileira: rei encurralado pelos próprios peões.
    for kf in range(1, 7):
        for atk in 'rq':
            for af in range(8):
                if af in (kf - 1, kf, kf + 1): continue
                ar = 0
                pieces = [P(sq(kf, 7), 'k', 'b'), P(sq(0 if kf > 3 else 7, 0), 'k'),
                          P(sq(af, ar), atk)]
                pieces += [P(sq(f, 6), 'p', 'b') for f in (kf-1, kf, kf+1)]
                if len({p['sq'] for p in pieces}) < len(pieces): continue
                nome = 'dama' if atk == 'q' else 'torre'
                out.append(cand('Mate em 1', pieces, [sq(af, ar) + sq(af, 7)],
                    f'A {nome} entra na última fileira com xeque e os próprios peões '
                    'do rei fecham todas as casas de fuga: é mate.',
                    'O rei está preso atrás dos próprios peões; olhe a última fileira.', 620))
    # Torre apoiada pelo bispo na fileira do rei, canto.
    for kf, rf, bf in [(7, 5, 4), (0, 2, 3)]:
        pieces = [P(sq(kf, 7), 'k', 'b'), P(sq(7 - kf, 0), 'k'),
                  P(sq(rf, 0), 'r'), P(sq(bf, 6), 'b'),
                  P(sq(kf - 1 if kf else 1, 6), 'p', 'b'), P(sq(kf, 6), 'p', 'b')]
        out.append(cand('Mate em 1', pieces, [sq(rf, 0) + sq(rf, 7)],
            'A torre sobe até a última fileira apoiada pelo bispo; o rei, cercado '
            'pelos próprios peões, não tem casa de fuga.',
            'Uma peça sua pode chegar à última fileira com apoio de outra.', 700))
    return out

def t_corridor():
    out = []
    # Mate de corredor: torre captura o peão da frente, cavalo cobre a fuga.
    for kf, nf, extra in [(7, 5, 'a2'), (7, 5, 'b2'), (0, 2, 'g2'), (0, 2, 'h2'),
                          (7, 5, 'c3'), (0, 2, 'f3')]:
        pf = kf - 1 if kf else 1
        pieces = [P(sq(kf, 7), 'k', 'b'), P(sq(3, 0), 'k'), P(sq(kf, 0), 'r'),
                  P(sq(nf, 5), 'n'), P(sq(pf, 6), 'p', 'b'), P(sq(kf, 6), 'p', 'b'),
                  P(extra, 'p')]
        out.append(cand('Mate de corredor', pieces, [sq(kf, 0) + sq(kf, 6)],
            'A torre captura o peão em frente ao rei e o cavalo cobre a única casa '
            'de fuga: o corredor vira mate.',
            'Capture na frente do rei se outra peça sua cobre a fuga dele.', 820))
    return out

def t_fork():
    out = []
    # Garfo de cavalo rei+peça: busca paramétrica de casas.
    for victim, vname, base in [('q', 'dama', 1050), ('r', 'torre', 950)]:
        for kf in range(8):
            for vf in (0, 7):
                if abs(kf - vf) < 3: continue
                for fx in range(8):
                    for fy in range(3, 8):
                        # casa do garfo: ataca rei (kf,7) e vítima (vf,7)
                        if (kf - fx, 7 - fy) not in KN: continue
                        if (vf - fx, 7 - fy) not in KN: continue
                        for sx in range(8):
                            for sy in range(8):
                                if (fx - sx, fy - sy) not in KN: continue
                                if sy > 5: continue
                                pieces = [P(sq(kf, 7), 'k', 'b'), P(sq(vf, 7), victim, 'b'),
                                          P(sq(sx, sy), 'n'), P('g1' if kf < 4 else 'b1', 'k'),
                                          P(sq(kf, 6), 'p', 'b')]
                                if len({p['sq'] for p in pieces}) < len(pieces): continue
                                bd = board_of(pieces)
                                m1 = parse_uci(bd, 'w', sq(sx, sy) + sq(fx, fy))
                                if not m1: continue
                                bd1 = apply(bd, m1)
                                replies = [r for r in legal(bd1, 'b')
                                           if uci(r)[2:4] != sq(fx, fy)]
                                if not replies: continue
                                sol = [uci(m1), uci(replies[0]), sq(fx, fy) + sq(vf, 7)]
                                out.append(cand('Garfo de cavalo', pieces, sol,
                                    f'O cavalo dá xeque e ataca a {vname} ao mesmo tempo: '
                                    'o rei é obrigado a sair e a peça cai de graça.',
                                    'Procure um xeque de cavalo que também ataque outra peça.',
                                    base))
    return out

def t_skewer():
    out = []
    # Espeto: torre dá xeque na coluna do rei, peça valiosa atrás dele.
    for f in range(1, 7):
        for victim, vname, base in [('q', 'dama', 1350), ('r', 'torre', 1250)]:
            for af in (0, 7):
                if af == f: continue
                pieces = [P(sq(f, 5), 'k', 'b'), P(sq(f, 7), victim, 'b'),
                          P(sq(af, 0), 'r'), P(sq(f - 1, 5), 'p'),
                          P(sq(7 - af, 0), 'k'), P(sq(af, 6), 'p', 'b')]
                bd = board_of(pieces)
                m1 = parse_uci(bd, 'w', sq(af, 0) + sq(f, 0))
                if not m1: continue
                bd1 = apply(bd, m1)
                replies = legal(bd1, 'b')
                if not replies: continue
                sol = [uci(m1), uci(replies[0]), sq(f, 0) + sq(f, 7)]
                out.append(cand('Espeto', pieces, sol,
                    f'Xeque na coluna obriga o rei a sair da frente e a {vname} atrás '
                    'dele fica exposta para a torre.',
                    'Alinhe a torre com o rei tendo algo valioso atrás dele.', base))
    return out

def t_pin():
    out = []
    # Cravada relativa: cavalo cravado à dama pelo bispo, atacado por peão.
    for dx in (0, -1, -2):
        bf, nf, qf, pf = 6 + dx, 5 + dx, 3 + dx, 4 + dx
        for kf in (6, 7):
            pieces = [P(sq(kf, 7), 'k', 'b'), P(sq(qf, 7), 'q', 'b'),
                      P(sq(nf, 5), 'n', 'b'), P(sq(bf, 4), 'b'), P(sq(pf, 3), 'p'),
                      P(sq(qf, 1), 'p'),
                      P('g1', 'k'), P('f2', 'p'), P('g2', 'p'), P('h2', 'p')]
            pieces += [P(sq(f, 6), 'p', 'b') for f in (0, 7)
                       if abs(f - nf) > 1]
            if len({p['sq'] for p in pieces}) < len(pieces): continue
            sol = [sq(pf, 3) + sq(pf, 4), sq(kf, 7) + sq(kf, 7), sq(pf, 4) + sq(nf, 5)]
            bd = board_of(pieces)
            m1 = parse_uci(bd, 'w', sol[0])
            if not m1: continue
            replies = legal(apply(bd, m1), 'b')
            calm = [r for r in replies if uci(r)[2:4] not in (sq(nf, 5), sq(bf, 4))]
            if not calm: continue
            sol[1] = uci(calm[0])
            out.append(cand('Cravada', pieces, sol,
                'O cavalo está cravado à dama pelo bispo: se ele sai, a dama cai; '
                'se fica, o peão captura o cavalo de graça.',
                'Uma peça cravada não pode fugir: ataque-a com algo barato.', 1450))
    return out

def t_hanging():
    out = []
    # Peça pendurada com defensor cravado ao rei.
    for dx in (0, -1):
        kf, qf = 6 + dx, 7 + dx
        pieces = [P(sq(kf, 7), 'k', 'b'), P(sq(kf, 5), 'p', 'b'),
                  P(sq(qf, 4), 'q', 'b'), P(sq(kf, 0), 'r'),
                  P(sq(3 + dx, 0), 'q'), P(sq(4 + dx, 0), 'k'),
                  P(sq(3 + dx, 6), 'p', 'b'), P(sq(kf - 1, 6), 'p', 'b'),
                  P(sq(qf, 6), 'p', 'b')]
        if len({p['sq'] for p in pieces}) < len(pieces): continue
        out.append(cand('Defensor cravado', pieces,
            [sq(3 + dx, 0) + sq(qf, 4)],
            'A dama parece defendida pelo peão, mas o peão está cravado ao rei '
            'pela torre e não pode recapturar.',
            'Confira se o defensor da peça pode mesmo recapturar.', 1150))
    # Cavalo captura torre pendurada / peão captura dama pendurada.
    for nf, rf in [(4, 2), (3, 1), (2, 0)]:
        pieces = [P('e8', 'k', 'b'), P(sq(rf, 5), 'r', 'b'), P(sq(nf, 4), 'n'),
                  P('g1', 'k'), P('f7', 'p', 'b'), P('g7', 'p', 'b'), P('h7', 'p', 'b'),
                  P('f2', 'p'), P('g2', 'p'), P('h2', 'p')]
        if len({p['sq'] for p in pieces}) < len(pieces): continue
        out.append(cand('Peça pendurada', pieces, [sq(nf, 4) + sq(rf, 5)],
            'A torre está sem defensor e ao alcance do cavalo: captura limpa.',
            'Procure peça valiosa sem defensor ao alcance das suas.', 880))
    for qf, pf in [(7, 6), (0, 1)]:
        pieces = [P('e8', 'k', 'b'), P(sq(qf, 4), 'q', 'b'), P(sq(pf, 3), 'p'),
                  P('g1' if qf else 'b1', 'k'), P('f7', 'p', 'b'),
                  P('g7', 'p', 'b'), P('h7', 'p', 'b')]
        out.append(cand('Peça pendurada', pieces, [sq(pf, 3) + sq(qf, 4)],
            'A dama entrou no alcance do peão e ninguém a defende: o peão '
            'captura a peça mais valiosa do tabuleiro.',
            'Peão também captura peça grande se ela ficar no alcance dele.', 760))
    return out

def t_promotion():
    out = []
    # Promoção com mate na última fileira.
    for pf in (2, 3, 4):
        pieces = [P('g8', 'k', 'b'), P(sq(pf, 6), 'p'), P('g1', 'k'),
                  P('f7', 'p', 'b'), P('g7', 'p', 'b'), P('h7', 'p', 'b')]
        out.append(cand('Promoção', pieces, [sq(pf, 6) + sq(pf, 7) + 'q'],
            'O peão promove a dama já dando mate: o rei está preso pelos '
            'próprios peões na última fileira.',
            'Peão na sétima pode virar dama com xeque decisivo.', 1080))
    # Promoção capturando a torre do canto.
    for pf, rf, kf in [(6, 7, 4), (1, 0, 3), (6, 7, 3), (1, 0, 4)]:
        pieces = [P(sq(kf, 7), 'k', 'b'), P(sq(rf, 7), 'r', 'b'),
                  P(sq(pf, 6), 'p'), P(sq(7 - rf, 0), 'k')]
        out.append(cand('Promoção', pieces, [sq(pf, 6) + sq(rf, 7) + 'q'],
            'O peão captura a torre e ainda promove a dama: ganho duplo num '
            'lance só.',
            'Capturar promovendo vale mais que promover andando.', 980))
    # Promoção defendida pela torre.
    for pf, kf in [(4, 2), (3, 5), (5, 2), (2, 5)]:
        pieces = [P(sq(kf, 7), 'k', 'b'), P(sq(pf, 6), 'p'), P(sq(pf, 0), 'r'),
                  P('h1' if pf < 4 else 'a1', 'k'), P(sq(kf, 6), 'p', 'b')]
        if len({p['sq'] for p in pieces}) < len(pieces): continue
        out.append(cand('Promoção', pieces, [sq(pf, 6) + sq(pf, 7) + 'q'],
            'A nova dama nasce defendida pela torre na mesma coluna, então '
            'ninguém consegue capturá-la de graça.',
            'Promova onde uma peça sua defende a casa de promoção.', 1180))
    return out

def t_mate2():
    out = []
    # Mate em 2 por busca paramétrica: rei no canto + dama e peça de apoio.
    for kf, pawn_files in [(7, (6, 7)), (0, (0, 1)), (6, (5, 6, 7)),
                           (1, (0, 1, 2)), (7, (6,)), (0, (1,))]:
        for support in 'nbr':
            for qx, qy in itertools.product(range(8), range(1, 7)):
                for sx, sy in itertools.product(range(8), range(0, 7)):
                    pieces = [P(sq(kf, 7), 'k', 'b'), P(sq(qx, qy), 'q'),
                              P(sq(sx, sy), support), P(sq(3, 0), 'k')]
                    pieces += [P(sq(f, 6), 'p', 'b') for f in pawn_files]
                    if len({p['sq'] for p in pieces}) < len(pieces): continue
                    bd = board_of(pieces)
                    if in_check(bd, 'b') or in_check(bd, 'w'): continue
                    if any(is_mate(apply(bd, m), 'b') for m in legal(bd, 'w')):
                        continue
                    for m1 in legal(bd, 'w'):
                        bd1 = apply(bd, m1)
                        if not in_check(bd1, 'b'): continue
                        replies = legal(bd1, 'b')
                        if not replies or len(replies) > 3: continue
                        mate_moves = []
                        for r in replies:
                            bd2 = apply(bd1, r)
                            mm = [m for m in legal(bd2, 'w')
                                  if is_mate(apply(bd2, m), 'b')]
                            if not mm: break
                            mate_moves.append((r, mm[0]))
                        else:
                            r, m2 = mate_moves[0]
                            out.append(cand('Mate em 2', pieces,
                                [uci(m1), uci(r), uci(m2)],
                                'O primeiro xeque força o rei para a única casa '
                                'possível e o segundo lance fecha o mate sem fuga.',
                                'Dê um xeque que deixe o rei com uma fuga só.', 1550))
                            break
    return out

# ---------- temas coração do método (rodada de correção) ----------
# Canônico: jogador de brancas. Cada candidato foi conferido pelo validate()
# acima (legalidade, desfecho, robustez e unicidade prática do 1º lance).
def t_weak_pawn():
    out = []
    # Peão fraco clássico (f7/c7): só o rei defende; dama captura com mate
    # apoiada pelo bispo.
    out.append(cand('Peão fraco',
        [P('e8', 'k', 'b'), P('d8', 'q', 'b'), P('f7', 'p', 'b'),
         P('d7', 'p', 'b'), P('h5', 'q'), P('c4', 'b'), P('g1', 'k'),
         P('f2', 'p'), P('g2', 'p'), P('h2', 'p')], ['h5f7'],
        '', '', 920))
    out.append(cand('Peão fraco',
        [P('d8', 'k', 'b'), P('e8', 'q', 'b'), P('c7', 'p', 'b'),
         P('e7', 'p', 'b'), P('a5', 'q'), P('f4', 'b'), P('b1', 'k'),
         P('a2', 'p'), P('b2', 'p'), P('c2', 'p')], ['a5c7'],
        '', '', 960))
    # Peão isolado sem defensor de peão, defendido só pela dama: a torre
    # captura com xeque, a dama é obrigada a recapturar e a outra dama
    # captura a dama. Ganhar o peão fraco derruba a defensora dele.
    for f, qsq, ksq, base in [('e', 'b3', 'e8', 1280), ('d', 'b4', 'd8', 1320),
                              ('f', 'd4', 'f8', 1360)]:
        pieces = [P(ksq, 'k', 'b'), P('a6', 'q', 'b'), P(f + '6', 'p', 'b'),
                  P('g7', 'p', 'b'), P('h7', 'p', 'b'), P(f + '1', 'r'),
                  P(qsq, 'q'), P('g1', 'k'), P('g2', 'p'), P('h2', 'p')]
        if f != 'f':
            pieces.append(P('f2', 'p'))
        out.append(cand('Peão fraco', pieces,
            [f + '1' + f + '6', 'a6' + f + '6', qsq + f + '6'], '', '', base))
    # Peão do canto fraco: torre captura com mate apoiada por bispo e cavalo.
    out.append(cand('Peão fraco',
        [P('h8', 'k', 'b'), P('h7', 'p', 'b'), P('g7', 'p', 'b'),
         P('h1', 'r'), P('g6', 'b'), P('f6', 'n'), P('a1', 'k'),
         P('a2', 'p'), P('b2', 'p')], ['h1h7'], '', '', 1040))
    out.append(cand('Peão fraco',
        [P('a8', 'k', 'b'), P('a7', 'p', 'b'), P('b7', 'p', 'b'),
         P('a1', 'r'), P('b6', 'b'), P('c6', 'n'), P('h1', 'k'),
         P('g2', 'p'), P('h2', 'p')], ['a1a7'], '', '', 1080))
    return out

def t_weak_rook():
    out = []
    # Torre defendida só por peão cravado ao rei pelo bispo: captura limpa.
    out.append(cand('Torre fraca',
        [P('a7', 'k', 'b'), P('b6', 'p', 'b'), P('a5', 'r', 'b'),
         P('c5', 'b'), P('a1', 'r'), P('g1', 'k'), P('f2', 'p'),
         P('g2', 'p'), P('h2', 'p')], ['a1a5'], '', '', 1120))
    out.append(cand('Torre fraca',
        [P('h7', 'k', 'b'), P('g6', 'p', 'b'), P('h5', 'r', 'b'),
         P('f5', 'b'), P('h1', 'r'), P('b1', 'k'), P('a2', 'p'),
         P('b2', 'p'), P('c2', 'p')], ['h1h5'], '', '', 1160))
    # Torre avançada sem apoio: o peão captura e, mesmo com a recaptura do
    # peão defensor, ganha a qualidade.
    out.append(cand('Torre fraca',
        [P('e8', 'k', 'b'), P('g4', 'r', 'b'), P('f5', 'p', 'b'),
         P('d7', 'p', 'b'), P('e7', 'p', 'b'), P('h3', 'p'), P('g1', 'k'),
         P('f2', 'p'), P('g2', 'p')], ['h3g4'], '', '', 860))
    out.append(cand('Torre fraca',
        [P('e8', 'k', 'b'), P('b4', 'r', 'b'), P('c5', 'p', 'b'),
         P('d7', 'p', 'b'), P('e7', 'p', 'b'), P('a3', 'p'), P('b1', 'k'),
         P('b2', 'p'), P('c2', 'p')], ['a3b4'], '', '', 900))
    # Torre sobrecarregada: defende o peão e a última fileira. O bispo
    # captura o peão, a torre recaptura e a outra torre dá mate; se a torre
    # foge da recaptura, ela cai para cavalo/dama/bispo (robustez validada).
    out.append(cand('Torre fraca',
        [P('g8', 'k', 'b'), P('f7', 'p', 'b'), P('g7', 'p', 'b'),
         P('h7', 'p', 'b'), P('a8', 'r', 'b'), P('a7', 'p', 'b'),
         P('b6', 'b'), P('d1', 'r'), P('c7', 'n'), P('h3', 'q'),
         P('g6', 'n'), P('g1', 'k'), P('f2', 'p'), P('g2', 'p')],
        ['b6a7', 'a8a7', 'd1d8'], '', '', 1520))
    return out

def t_exposed_king():
    out = []
    # Rei no centro sem escudo: dama entra colada nele, defendida por peão,
    # com bispo e peão cobrindo as fugas laterais. Mate.
    out.append(cand('Rei exposto',
        [P('e5', 'k', 'b'), P('d6', 'p', 'b'), P('f6', 'p', 'b'),
         P('a8', 'r', 'b'), P('a4', 'q'), P('b3', 'b'), P('c3', 'p'),
         P('g4', 'p'), P('g1', 'k'), P('h2', 'p')], ['a4d4'], '', '', 1220))
    out.append(cand('Rei exposto',
        [P('f5', 'k', 'b'), P('e6', 'p', 'b'), P('g6', 'p', 'b'),
         P('a8', 'r', 'b'), P('b4', 'q'), P('c3', 'b'), P('d3', 'p'),
         P('h4', 'p'), P('g1', 'k')], ['b4e4'], '', '', 1260))
    # Rei exposto mais fundo: dama mate na coluna dele, cavalo e peões
    # avançados fechando as casas ao redor.
    out.append(cand('Rei exposto',
        [P('d6', 'k', 'b'), P('a8', 'r', 'b'), P('a4', 'q'), P('a5', 'n'),
         P('b6', 'p'), P('f6', 'p'), P('f5', 'p'), P('c3', 'p'),
         P('g1', 'k'), P('h2', 'p')], ['a4d4'], '', '', 1420))
    out.append(cand('Rei exposto',
        [P('e6', 'k', 'b'), P('a8', 'r', 'b'), P('b4', 'q'), P('b5', 'n'),
         P('c6', 'p'), P('g6', 'p'), P('g5', 'p'), P('d3', 'p'),
         P('g1', 'k'), P('h2', 'p')], ['b4e4'], '', '', 1460))
    # Rei exposto na frente da própria dama: xeque de torre empurra o rei
    # para o lado e a dama atrás dele cai.
    for f, psq, base in [('e', 'f4', 1340), ('d', 'e4', 1380),
                         ('f', 'g4', 1400)]:
        kf = chr(ord(f) - 1)
        out.append(cand('Rei exposto',
            [P(f + '6', 'k', 'b'), P(f + '8', 'q', 'b'), P('a7', 'p', 'b'),
             P('a5', 'r'), P(psq, 'p'), P('g1', 'k'), P('g2', 'p'),
             P('h2', 'p')],
            ['a5' + f + '5', f + '6' + kf + '6', f + '5' + f + '8'],
            '', '', base))
    return out

NEW_QUOTA = {'Peão fraco': 4, 'Torre fraca': 4, 'Rei exposto': 4}
NEW_TEMPLATES = (t_weak_pawn, t_weak_rook, t_exposed_king)

QUOTA = {'Mate em 1': 8, 'Mate de corredor': 6, 'Garfo de cavalo': 8,
         'Espeto': 6, 'Cravada': 4, 'Defensor cravado': 2,
         'Peça pendurada': 3, 'Promoção': 6, 'Mate em 2': 6}

def transform(pos, hmirror, black):
    def ts(s):
        x, y = xy(s)
        if hmirror: x = 7 - x
        if black: y = 7 - y
        return sq(x, y)
    pieces = [{'sq': ts(p['sq']), 'type': p['type'],
               'color': opp(p['color']) if black else p['color']}
              for p in pos['pieces']]
    sol = [ts(u[:2]) + ts(u[2:4]) + u[4:] for u in pos['solution']]
    return {**pos, 'pieces': pieces, 'solution': sol,
            'turn': 'b' if black else 'w'}

def signature(pos):
    return pos['turn'] + '|' + ' '.join(sorted(
        p['color'] + p['type'] + p['sq'] for p in pos['pieces']))

NAME = {'p': 'peão', 'n': 'cavalo', 'b': 'bispo', 'r': 'torre',
        'q': 'dama', 'k': 'rei'}

def explain(pos):
    """Explicação concreta da posição final (após espelho/cor): nomeia
    peças e casas reais, para nenhuma explicação se repetir entre
    posições do mesmo template."""
    bd = board_of(pos['pieces'])
    turn, sol, theme = pos['turn'], pos['solution'], pos['theme']
    king = next(sq(x, y) for (x, y), (t, c) in bd.items()
                if t == 'k' and c == opp(turn))
    def piece_at(s):
        t, c = bd[xy(s)]
        return NAME[t]
    atk, frm, to = piece_at(sol[0][:2]), sol[0][:2], sol[0][2:4]
    cap = piece_at(to) if xy(to) in bd else None
    last_from, last_to = sol[-1][:2], sol[-1][2:4]
    # Peças do jogador que apoiam a casa do lance-chave.
    def supports(x, y):
        # Só esta peça conta como atacante; as demais viram bloqueios.
        sub = {k: (t, turn if k == (x, y) else opp(turn))
               for k, (t, c) in bd.items() if k != xy(frm)}
        return attacked(sub, *xy(to), turn)
    support = [f"{NAME[t]} em {sq(x, y)}" for (x, y), (t, c) in bd.items()
               if c == turn and sq(x, y) != frm and t != 'k'
               and (x, y) != xy(to) and supports(x, y)]
    pawns_foe = sorted(sq(x, y) for (x, y), (t, c) in bd.items()
                       if t == 'p' and c == opp(turn))
    shield = ', '.join(pawns_foe) if pawns_foe else 'nenhum peão'
    apoio = (' com apoio de ' + ' e '.join(support)) if support else ''
    if theme == 'Peão fraco' and len(sol) == 1:
        return (f'O peão fraco em {to}, defendido só pelo rei em {king}, '
                f'cai para {atk} de {frm}{apoio}: é xeque-mate, sem casa '
                f'de fuga ao redor de {king}.')
    if theme == 'Peão fraco':
        return (f'O peão isolado em {to} não tem defensor de peão — só a '
                f'dama em {sol[1][:2]} o cobre. {atk.capitalize()} de {frm} '
                f'captura com xeque no rei em {king}, a dama recaptura em '
                f'{to} e a dama de {last_from} captura a dama: ganhar o '
                f'peão fraco derruba a defensora dele.')
    if theme == 'Torre fraca' and len(sol) == 3:
        return (f'A torre em {sol[1][:2]} está sobrecarregada: defende o '
                f'peão em {to} e a última fileira do rei em {king}. '
                f'{atk.capitalize()} de {frm} captura o peão, a torre '
                f'recaptura em {to} e a torre de {last_from} entra em '
                f'{last_to} com mate.')
    if theme == 'Torre fraca':
        defensores = sorted(sq(x, y) for (x, y), (t, c) in bd.items()
                            if t == 'p' and c == opp(turn)
                            and abs(xy(to)[0] - x) == 1
                            and xy(to)[1] - y == (1 if c == 'w' else -1))
        def_txt = (f', defendida só pelo peão em {defensores[0]}'
                   if defensores else ', sem defensor que recapture')
        return (f'A torre fraca em {to}{def_txt}, não se sustenta: '
                f'{atk} de {frm} captura a torre{apoio} e o defensor '
                f'dela não salva a qualidade — o rei em {king} fica sem '
                f'a torre.')
    if theme == 'Rei exposto' and len(sol) == 1:
        ocupadas = (f' ou ocupadas pelos peões dele ({shield})'
                    if pawns_foe else '')
        return (f'O rei exposto em {king}, sem escudo de peões, leva mate '
                f'de {atk} de {frm} para {to}{apoio}: as casas ao redor '
                f'de {king} estão cobertas{ocupadas}.')
    if theme == 'Rei exposto':
        return (f'O rei exposto em {king} está na frente da própria dama '
                f'em {last_to}. {atk.capitalize()} de {frm} dá xeque em '
                f'{to}, o rei é empurrado para {sol[1][2:4]} e a torre '
                f'captura a dama em {last_to}.')
    if theme in ('Mate em 1', 'Mate de corredor'):
        alvo = f' capturando {cap} em {to}' if cap else f' entrando em {to}'
        return (f'{atk.capitalize()} de {frm} dá mate{alvo}: o rei em '
                f'{king} está preso atrás dos próprios peões ({shield}) '
                f'e não tem casa de fuga{apoio}.')
    if theme == 'Mate em 2':
        return (f'{atk.capitalize()} de {frm} dá xeque em {to} e força o '
                f'rei de {king} para {sol[1][2:4]}; aí a peça de '
                f'{last_from} fecha o mate em '
                f'{last_to}, com os peões dele em {shield} tapando a fuga.')
    if theme == 'Garfo de cavalo':
        return (f'O cavalo de {frm} salta para {to} com xeque no rei em '
                f'{king} e atacando a peça em {last_to} ao mesmo tempo: '
                f'o rei sai para {sol[1][2:4]} e o cavalo captura em '
                f'{last_to}.')
    if theme == 'Espeto':
        return (f'{atk.capitalize()} de {frm} dá xeque em {to} na linha '
                f'do rei em {king}; o rei sai para {sol[1][2:4]} e a peça '
                f'que estava atrás dele, em {last_to}, cai para a torre.')
    if theme == 'Cravada':
        return (f'O cavalo em {last_to} está cravado à dama pelo bispo: '
                f'{atk} de {frm} avança para {to} atacando o cavalo, que '
                f'não pode fugir sem expor a dama, e captura em {last_to}.')
    if theme == 'Defensor cravado':
        return (f'A dama em {to} parece defendida, mas o peão defensor '
                f'está cravado ao rei em {king} e não pode recapturar: '
                f'{atk} de {frm} captura a dama em {to} de graça.')
    if theme == 'Peça pendurada':
        return (f'A peça em {to} está pendurada, sem defensor: {atk} de '
                f'{frm} captura {cap} em {to} e o rei em {king} não '
                f'consegue recapturar.')
    if theme == 'Promoção':
        alvo = f' capturando {cap} em {to}' if cap else f' chegando a {to}'
        return (f'O peão de {frm} promove a dama{alvo}{apoio}: o rei em '
                f'{king}, com peões em {shield}, não evita a nova dama.')
    return (f'{atk.capitalize()} de {frm} para {to} decide contra o rei '
            f'em {king} (peões dele em {shield}).')

def hint_for(pos):
    bd = board_of(pos['pieces'])
    king = next(sq(x, y) for (x, y), (t, c) in bd.items()
                if t == 'k' and c == opp(pos['turn']))
    if pos['theme'] == 'Peão fraco':
        return (f'Procure o peão em {pos["solution"][0][2:4]}, sem '
                f'defensor de peão perto do rei em {king}: ele cai com '
                f'tática, não de graça.')
    if pos['theme'] == 'Torre fraca':
        rooks = sorted(sq(x, y) for (x, y), (t, c) in bd.items()
                       if t == 'r' and c == opp(pos['turn']))
        alvo = f' em {rooks[0]}' if rooks else ''
        return (f'A torre adversária{alvo} está mal defendida: confira '
                f'quem realmente pode recapturar se ela for capturada.')
    if pos['theme'] == 'Rei exposto':
        return (f'O rei em {king} está sem escudo: xeque primeiro, '
                f'material depois.')
    return pos.get('hint') or 'Procure a peça fraca do adversário.'

def dedupe_explanations(final):
    """Garante texto único: se duas posições gerarem a mesma explicação,
    acrescenta o detalhe concreto que as diferencia."""
    seen = {}
    for p in final:
        if p['explanation'] in seen:
            pecas = ', '.join(sorted(
                f"{NAME[x['type']]} {'branco' if x['color'] == 'w' else 'preto'}"
                f" em {x['sq']}" for x in p['pieces']))
            p['explanation'] += f' Na posição: {pecas}.'
        seen[p['explanation']] = p['id']

def load_existing(path):
    """Banco atual de js/positions.js. As posições existentes são
    preservadas com os mesmos ids (rating/estreia dos jogadores depende
    deles): o gerador nunca renumera nem reordena o que já existe, só
    acrescenta temas novos com ids seguintes e regenera as explicações
    concretas. Rodar de novo é idempotente."""
    if not os.path.exists(path):
        raise SystemExit('js/positions.js não existe: o banco atual é a '
                         'fonte dos ids existentes e não pode ser '
                         'reconstruído do zero sem renumerar.')
    out = []
    with open(path, encoding='utf-8') as fh:
        for line in fh:
            line = line.strip().rstrip(',')
            if line.startswith('{'):
                out.append(json.loads(line))
    if not out:
        raise SystemExit('js/positions.js sem posições legíveis.')
    return out

def main():
    out = os.path.join(os.path.dirname(__file__), '..', 'js', 'positions.js')
    final = load_existing(out)
    seen = {signature(p) for p in final}
    counts = {}
    for p in final:
        counts[p['theme']] = counts.get(p['theme'], 0) + 1
    next_id = max(int(p['id'].split('-')[1]) for p in final) + 1
    # Acrescenta só o que falta dos temas coração, diversificando com
    # espelho horizontal e jogador de pretas.
    combos = [(False, False), (True, False), (False, True), (True, True)]
    pools = {}
    for fn in NEW_TEMPLATES:
        for c in fn():
            pools.setdefault(c['theme'], []).append(c)
    for theme, quota in NEW_QUOTA.items():
        need = quota - counts.get(theme, 0)
        got = 0
        pool = pools.get(theme, [])
        # Ordem espaçada: motivos diferentes primeiro, não variantes do
        # mesmo motivo em sequência.
        order = {'Peão fraco': (0, 2, 5, 1, 3, 4, 6)}.get(
            theme, (0, 2, 4, 1, 3, 5, 6))
        pool = [pool[i] for i in order if i < len(pool)]
        for c in pool:
            if got >= need:
                break
            # Gira espelho/cor a cada posição nova do tema.
            rotated = combos[got % len(combos):] + combos[:got % len(combos)]
            for hm, bl in rotated:
                pos = transform(c, hm, bl)
                if signature(pos) in seen or validate(pos):
                    continue
                seen.add(signature(pos))
                n = counts.get(theme, 0)
                counts[theme] = n + 1
                diff = c['base'] + n * 40 + (60 if pos['turn'] == 'b' else 0)
                final.append({
                    'id': f'pf2-{next_id:03d}',
                    'difficulty': max(600, min(1800, diff)),
                    'theme': theme, 'turn': pos['turn'],
                    'pieces': pos['pieces'], 'solution': pos['solution'],
                    'explanation': '', 'hint': ''})
                next_id += 1
                got += 1
                break
        print(f'{theme}: {counts.get(theme, 0)}/{quota} '
              f'(+{got} novas)')
        if counts.get(theme, 0) < quota:
            raise SystemExit(f'tema {theme} abaixo da cota {quota}')
    if len(final) < 56:
        raise SystemExit(f'só {len(final)} posições (<56)')
    # Explicações concretas e únicas para todas; dicas dos temas novos
    # nomeiam o rei real da posição. Ids/peças/soluções não mudam.
    for p in final:
        p['explanation'] = explain(p)
        if p['theme'] in NEW_QUOTA:
            p['hint'] = hint_for(p)
    dedupe_explanations(final)
    for p in final:
        errs = validate(p)
        if errs:
            raise SystemExit(f'{p["id"]} ({p["theme"]}): {errs}')
    with open(out, 'w', encoding='utf-8') as fh:
        fh.write('// Peão Fraco — posições táticas autorais geradas por '
                 'tools/generate-positions.py\n')
        fh.write('// (templates paramétricos próprios; sem material de livros '
                 'ou datasets de terceiros).\n')
        fh.write('// solution: UCI alternando jogador/adversário, começa e '
                 'termina com o jogador.\n')
        fh.write('window.PEAO_POSITIONS = [\n')
        for p in final:
            fh.write('  ' + json.dumps(p, ensure_ascii=False) + ',\n')
        fh.write('];\n')
    print(f'Total: {len(final)} posições -> {os.path.normpath(out)}')

if __name__ == '__main__':
    main()
