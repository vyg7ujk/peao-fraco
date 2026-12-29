// Validador das posições táticas do Peão Fraco. Sem dependências (fs + vm).
// Uso: node tools/validate-positions.mjs  (exit != 0 se houver erro)
// Roque e en passant são ignorados: nenhuma posição gerada os usa.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import vm from "node:vm";

const here = dirname(fileURLToPath(import.meta.url));
const file = join(here, "..", "js", "positions.js");
const sandbox = { window: {} };
vm.runInNewContext(readFileSync(file, "utf8"), sandbox, { filename: file });
const positions = sandbox.window.PEAO_POSITIONS;

const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const KN = [[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]];
const DIRS = { r: [[1,0],[-1,0],[0,1],[0,-1]], b: [[1,1],[1,-1],[-1,1],[-1,-1]] };
DIRS.q = [...DIRS.r, ...DIRS.b];
const opp = (c) => (c === "w" ? "b" : "w");
const inside = (x, y) => x >= 0 && x < 8 && y >= 0 && y < 8;
const sq = (x, y) => String.fromCharCode(97 + x) + (y + 1);
const key = (x, y) => x + "," + y;

function boardOf(pieces) {
  const bd = new Map();
  for (const p of pieces)
    bd.set(key(p.sq.charCodeAt(0) - 97, Number(p.sq[1]) - 1),
           { t: p.type, c: p.color });
  return bd;
}
function attacked(bd, tx, ty, by) {
  for (const [k, pc] of bd) {
    if (pc.c !== by) continue;
    const [x, y] = k.split(",").map(Number);
    const dx = tx - x, dy = ty - y;
    if (pc.t === "p") {
      if (dy === (pc.c === "w" ? 1 : -1) && Math.abs(dx) === 1) return true;
    } else if (pc.t === "n") {
      if (KN.some(([a, b]) => a === dx && b === dy)) return true;
    } else if (pc.t === "k") {
      if (Math.max(Math.abs(dx), Math.abs(dy)) === 1) return true;
    } else {
      for (const [sx, sy] of DIRS[pc.t]) {
        let nx = x + sx, ny = y + sy;
        while (inside(nx, ny)) {
          if (nx === tx && ny === ty) return true;
          if (bd.has(key(nx, ny))) break;
          nx += sx; ny += sy;
        }
      }
    }
  }
  return false;
}
function inCheck(bd, color) {
  for (const [k, pc] of bd)
    if (pc.t === "k" && pc.c === color) {
      const [x, y] = k.split(",").map(Number);
      return attacked(bd, x, y, opp(color));
    }
  return false;
}

function pseudo(bd, color) {
  const out = [];
  for (const [k, pc] of bd) {
    if (pc.c !== color) continue;
    const [x, y] = k.split(",").map(Number);
    const free = (nx, ny) => {
      const t = bd.get(key(nx, ny));
      return !t || (t.c !== color && t.t !== "k");
    };
    if (pc.t === "p") {
      const d = color === "w" ? 1 : -1;
      const start = color === "w" ? 1 : 6, last = color === "w" ? 7 : 0;
      if (inside(x, y + d) && !bd.has(key(x, y + d))) {
        if (y + d === last) for (const pr of "qrbn") out.push([x, y, x, y + d, pr]);
        else {
          out.push([x, y, x, y + d, ""]);
          if (y === start && !bd.has(key(x, y + 2 * d)))
            out.push([x, y, x, y + 2 * d, ""]);
        }
      }
      for (const dx of [-1, 1]) {
        const nx = x + dx, ny = y + d, t = bd.get(key(nx, ny));
        if (inside(nx, ny) && t && t.c !== color && t.t !== "k") {
          if (ny === last) for (const pr of "qrbn") out.push([x, y, nx, ny, pr]);
          else out.push([x, y, nx, ny, ""]);
        }
      }
    } else if (pc.t === "n" || pc.t === "k") {
      const steps = pc.t === "n" ? KN
        : [-1,0,1].flatMap(a => [-1,0,1].filter(b => a || b).map(b => [a, b]));
      for (const [dx, dy] of steps)
        if (inside(x + dx, y + dy) && free(x + dx, y + dy))
          out.push([x, y, x + dx, y + dy, ""]);
    } else {
      for (const [sx, sy] of DIRS[pc.t]) {
        let nx = x + sx, ny = y + sy;
        while (inside(nx, ny)) {
          if (bd.has(key(nx, ny))) {
            if (free(nx, ny)) out.push([x, y, nx, ny, ""]);
            break;
          }
          out.push([x, y, nx, ny, ""]);
          nx += sx; ny += sy;
        }
      }
    }
  }
  return out;
}
function apply(bd, m) {
  const nb = new Map(bd);
  const pc = nb.get(key(m[0], m[1]));
  nb.delete(key(m[0], m[1]));
  nb.set(key(m[2], m[3]), { t: m[4] || pc.t, c: pc.c });
  return nb;
}
const legal = (bd, color) =>
  pseudo(bd, color).filter(m => !inCheck(apply(bd, m), color));
const uci = (m) => sq(m[0], m[1]) + sq(m[2], m[3]) + m[4];
const parseUci = (bd, color, u) => legal(bd, color).find(m => uci(m) === u);
function material(bd, color) {
  let s = 0;
  for (const pc of bd.values()) s += pc.c === color ? VAL[pc.t] : -VAL[pc.t];
  return s;
}
const isMate = (bd, toMove) => inCheck(bd, toMove) && legal(bd, toMove).length === 0;

// Ganho material líquido: busca de capturas após o lance final.
function effectiveGain(bd0, bd1, player) {
  if (isMate(bd1, opp(player))) return 99;
  const base = material(bd0, player);
  const qsearch = (bd, turn, depth) => {
    const delta = material(bd, player) - base;
    if (depth === 0) return delta;
    const vals = [delta];
    for (const m of legal(bd, turn))
      if (bd.has(key(m[2], m[3])) || m[4] === "q")
        vals.push(qsearch(apply(bd, m), opp(turn), depth - 1));
    return turn !== player ? Math.min(...vals) : Math.max(...vals);
  };
  return qsearch(bd1, opp(player), 4);
}
const outcomeOk = (bd0, bd1, player, last) =>
  isMate(bd1, opp(player)) || last[4] === "q" ||
  effectiveGain(bd0, bd1, player) >= 3;

// Valor prático de um 1º lance alternativo (melhor resposta simples do
// adversário; nas soluções de 3 lances, também o melhor 2º lance).
function altValue(bd0, player, m, plies, threshold = 99) {
  const bd1 = apply(bd0, m);
  if (isMate(bd1, opp(player))) return 99;
  if (plies < 3) return effectiveGain(bd0, bd1, player);
  const replies = legal(bd1, opp(player));
  if (!replies.length) return -99;
  let worst = 99;
  for (const r of replies) {
    const bd2 = apply(bd1, r);
    let best = -99;
    const moves = legal(bd2, player).sort((a, b) =>
      (bd2.has(key(b[2], b[3])) ? VAL[bd2.get(key(b[2], b[3])).t] : 0) -
      (bd2.has(key(a[2], a[3])) ? VAL[bd2.get(key(a[2], a[3])).t] : 0));
    for (const m2 of moves) {
      best = Math.max(best, effectiveGain(bd0, apply(bd2, m2), player));
      if (best >= threshold) break;
    }
    if (best < threshold) return best; // poda: já não empata com a solução
    worst = Math.min(worst, best);
  }
  return worst;
}

function validate(pos) {
  const errs = [];
  const { pieces, turn, solution: sol } = pos;
  if (!Array.isArray(pieces) || !Array.isArray(sol)) return ["schema inválido"];
  if (new Set(pieces.map(p => p.sq)).size !== pieces.length)
    errs.push("casa duplicada");
  for (const c of "wb")
    if (pieces.filter(p => p.type === "k" && p.color === c).length !== 1)
      errs.push(`rei ${c} != 1`);
  for (const p of pieces) {
    if (!/^[a-h][1-8]$/.test(p.sq) || !"kqrbnp".includes(p.type) ||
        !"wb".includes(p.color)) errs.push(`peça inválida: ${JSON.stringify(p)}`);
    if (p.type === "p" && "18".includes(p.sq[1])) errs.push("peão na 1ª/8ª");
  }
  if (errs.length) return errs;
  const bd = boardOf(pieces);
  const kings = [...bd].filter(([, pc]) => pc.t === "k")
    .map(([k]) => k.split(",").map(Number));
  if (Math.max(Math.abs(kings[0][0] - kings[1][0]),
               Math.abs(kings[0][1] - kings[1][1])) <= 1)
    errs.push("reis adjacentes");
  if (inCheck(bd, opp(turn))) errs.push("quem não joga está em xeque");
  if (inCheck(bd, turn)) errs.push("jogador começa em xeque");
  if (![1, 3, 5].includes(sol.length)) errs.push("solução fora de 1/3/5");
  if (errs.length) return errs;
  let cur = bd, color = turn, last = null;
  for (const u of sol) {
    last = parseUci(cur, color, u);
    if (!last) return [`lance ilegal na solução: ${u}`];
    cur = apply(cur, last); color = opp(color);
  }
  if (!outcomeOk(bd, cur, turn, last))
    errs.push("final sem mate/ganho>=3/promoção a dama");
  let solGain = effectiveGain(bd, cur, turn);
  if (last[4] === "q") solGain = Math.max(solGain, 8);
  const bd1 = apply(bd, parseUci(bd, turn, sol[0]));
  if (sol.length >= 3 && !isMate(bd1, opp(turn)))
    for (const r of legal(bd1, opp(turn))) {
      const bd2 = apply(bd1, r);
      if (!legal(bd2, turn).some(m2 => outcomeOk(bd, apply(bd2, m2), turn, m2))) {
        errs.push(`resposta ${uci(r)} escapa do desfecho`); break;
      }
    }
  for (const m of legal(bd, turn)) {
    if (uci(m) === sol[0]) continue;
    if (altValue(bd, turn, m, sol.length, solGain) >= solGain) {
      errs.push(`alternativa equivalente: ${uci(m)}`); break;
    }
  }
  return errs;
}

if (!Array.isArray(positions)) {
  console.error("ERRO: window.PEAO_POSITIONS não é um array.");
  process.exit(1);
}
const errors = [], ids = new Set(), sigs = new Set(), themes = new Map();
const explanations = new Set();
let minD = Infinity, maxD = -Infinity, blacks = 0;
if (positions.length < 56)
  errors.push(`(geral): só ${positions.length} posições; mínimo é 56`);
for (const pos of positions) {
  const id = pos?.id || "(sem id)";
  if (!/^pf2-\d{3}$/.test(id)) errors.push(`${id}: id fora do formato pf2-NNN`);
  if (ids.has(id)) errors.push(`${id}: id duplicado`);
  ids.add(id);
  if (!Number.isInteger(pos.difficulty) || pos.difficulty < 600 ||
      pos.difficulty > 1800) errors.push(`${id}: difficulty inválida`);
  else { minD = Math.min(minD, pos.difficulty); maxD = Math.max(maxD, pos.difficulty); }
  if (!pos.theme) errors.push(`${id}: theme vazio`);
  else themes.set(pos.theme, (themes.get(pos.theme) || 0) + 1);
  if (!"wb".includes(pos.turn || "")) errors.push(`${id}: turn inválido`);
  if (pos.turn === "b") blacks++;
  if (!pos.explanation || pos.explanation.length < 15)
    errors.push(`${id}: explanation vazia/curta`);
  else if (explanations.has(pos.explanation))
    errors.push(`${id}: explanation repetida idêntica a outra posição`);
  else explanations.add(pos.explanation);
  if (!pos.hint || pos.hint.length < 10) errors.push(`${id}: hint vazia/curta`);
  const sig = pos.turn + "|" + (pos.pieces || [])
    .map(p => p.color + p.type + p.sq).sort().join(" ");
  if (sigs.has(sig)) errors.push(`${id}: posição duplicada`);
  sigs.add(sig);
  for (const e of validate(pos)) errors.push(`${id}: ${e}`);
}
// Temas coração do método e ids contíguos pf2-001..pf2-NNN (sem
// renumerar: rating/estreia dos jogadores depende dos ids).
for (const t of ["Peão fraco", "Torre fraca", "Rei exposto"])
  if ((themes.get(t) || 0) < 3)
    errors.push(`(geral): tema coração "${t}" com só ${themes.get(t) || 0} posições; mínimo é 3`);
positions.forEach((pos, i) => {
  const want = `pf2-${String(i + 1).padStart(3, "0")}`;
  if (pos?.id !== want)
    errors.push(`(geral): posição ${i + 1} com id ${pos?.id || "(sem id)"}; esperado ${want}`);
});
console.log(`Posições: ${positions.length} (jogador de pretas: ${blacks})`);
console.log(`Dificuldade: ${minD}–${maxD}`);
console.log("Temas: " + [...themes.entries()].sort((a, b) => b[1] - a[1])
  .map(([t, n]) => `${t}: ${n}`).join(" | "));
if (errors.length) {
  console.error(`FALHOU com ${errors.length} erro(s):`);
  for (const e of errors) console.error(" - " + e);
  process.exit(1);
}
console.log("OK: todas as posições passaram na validação.");
