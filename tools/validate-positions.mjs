// Validador das posições do Peão Fraco. Sem dependências: só fs + vm do Node.
// Uso: node tools/validate-positions.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import vm from "node:vm";

const here = dirname(fileURLToPath(import.meta.url));
const file = join(here, "..", "js", "positions.js");
const code = readFileSync(file, "utf8");
const sandbox = { window: {} };
vm.runInNewContext(code, sandbox, { filename: file });
const positions = sandbox.window.PEAO_POSITIONS;

const errors = [];
const fail = (id, msg) => errors.push(`${id}: ${msg}`);
const SQ = /^[a-h][1-8]$/;
const TYPES = new Set(["k", "q", "r", "b", "n", "p"]);
const xy = (sq) => [sq.charCodeAt(0) - 97, Number(sq[1]) - 1];
const sqName = (x, y) => String.fromCharCode(97 + x) + (y + 1);

// Casas atacadas por uma peça, respeitando bloqueios das peças deslizantes.
function attacks(pieces, src) {
  const board = new Map(pieces.map((p) => [p.sq, p]));
  const [x, y] = xy(src.sq);
  const out = [];
  const inside = (nx, ny) => nx >= 0 && nx < 8 && ny >= 0 && ny < 8;
  if (src.type === "p") {
    const d = src.color === "w" ? 1 : -1;
    for (const dx of [-1, 1]) if (inside(x + dx, y + d)) out.push(sqName(x + dx, y + d));
  } else if (src.type === "n") {
    for (const [dx, dy] of [[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]])
      if (inside(x + dx, y + dy)) out.push(sqName(x + dx, y + dy));
  } else if (src.type === "k") {
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        if ((dx || dy) && inside(x + dx, y + dy)) out.push(sqName(x + dx, y + dy));
  } else {
    const dirs = [];
    if (src.type === "r" || src.type === "q") dirs.push([1,0],[-1,0],[0,1],[0,-1]);
    if (src.type === "b" || src.type === "q") dirs.push([1,1],[1,-1],[-1,1],[-1,-1]);
    for (const [dx, dy] of dirs) {
      let nx = x + dx, ny = y + dy;
      while (inside(nx, ny)) {
        const sq = sqName(nx, ny);
        out.push(sq);
        if (board.has(sq)) break;
        nx += dx; ny += dy;
      }
    }
  }
  return out;
}

// Quantos inimigos atacam e quantos aliados defendem a peça alvo.
function counts(pieces, target) {
  let atk = 0, def = 0;
  for (const p of pieces) {
    if (p.sq === target.sq) continue;
    if (attacks(pieces, p).includes(target.sq)) {
      if (p.color === target.color) def++; else atk++;
    }
  }
  return { atk, def };
}

if (!Array.isArray(positions)) {
  console.error("ERRO: window.PEAO_POSITIONS não é um array.");
  process.exit(1);
}
if (positions.length < 60) fail("(geral)", `só ${positions.length} posições; mínimo é 60`);

const ids = new Set();
const signatures = new Set();
const themes = new Map();
const weakTypes = new Map();
let minDiff = Infinity, maxDiff = -Infinity;
const buckets = new Map();

for (const pos of positions) {
  const id = pos && pos.id ? String(pos.id) : "(sem id)";
  if (!/^pf-\d{3}$/.test(id)) fail(id, "id fora do formato pf-NNN");
  if (ids.has(id)) fail(id, "id duplicado");
  ids.add(id);

  if (!Number.isInteger(pos.difficulty) || pos.difficulty < 600 || pos.difficulty > 1800)
    fail(id, `difficulty inválida: ${pos.difficulty}`);
  else {
    minDiff = Math.min(minDiff, pos.difficulty);
    maxDiff = Math.max(maxDiff, pos.difficulty);
    const b = Math.floor(pos.difficulty / 300) * 300;
    buckets.set(b, (buckets.get(b) || 0) + 1);
  }
  if (!pos.theme || typeof pos.theme !== "string") fail(id, "theme vazio");
  else themes.set(pos.theme, (themes.get(pos.theme) || 0) + 1);
  if (!pos.explanation || typeof pos.explanation !== "string" || pos.explanation.length < 15)
    fail(id, "explanation vazia ou curta demais");
  if (!SQ.test(pos.weak || "")) fail(id, `weak inválido: ${pos.weak}`);
  else if (pos.explanation && !pos.explanation.includes(pos.weak))
    fail(id, "explanation não menciona a casa fraca");
  if (!Array.isArray(pos.pieces) || pos.pieces.length < 3) {
    fail(id, "pieces inválido");
    continue;
  }

  const seen = new Set();
  const kings = { w: 0, b: 0 };
  for (const p of pos.pieces) {
    if (!SQ.test(p.sq || "")) fail(id, `casa inválida: ${p.sq}`);
    if (!TYPES.has(p.type)) fail(id, `tipo inválido: ${p.type}`);
    if (p.color !== "w" && p.color !== "b") fail(id, `cor inválida: ${p.color}`);
    if (seen.has(p.sq)) fail(id, `duas peças em ${p.sq}`);
    seen.add(p.sq);
    if (p.type === "k" && (p.color === "w" || p.color === "b")) kings[p.color]++;
    if (p.type === "p" && (p.sq[1] === "1" || p.sq[1] === "8"))
      fail(id, `peão na primeira/última fileira: ${p.sq}`);
  }
  if (kings.w !== 1 || kings.b !== 1)
    fail(id, `reis presentes: brancas=${kings.w}, pretas=${kings.b} (esperado 1 e 1)`);

  const wk = pos.pieces.find((p) => p.type === "k" && p.color === "w");
  const bk = pos.pieces.find((p) => p.type === "k" && p.color === "b");
  if (wk && bk) {
    const [ax, ay] = xy(wk.sq), [bx, by] = xy(bk.sq);
    if (Math.abs(ax - bx) <= 1 && Math.abs(ay - by) <= 1) fail(id, "reis adjacentes");
  }

  const signature = pos.pieces.map((p) => `${p.color}${p.type}${p.sq}`).sort().join(" ") + "|" + pos.weak;
  if (signatures.has(signature)) fail(id, "posição duplicada");
  signatures.add(signature);

  const weak = pos.pieces.find((p) => p.sq === pos.weak);
  if (!weak) {
    fail(id, `não há peça na casa fraca ${pos.weak}`);
    continue;
  }
  weakTypes.set(weak.type, (weakTypes.get(weak.type) || 0) + 1);

  const { atk, def } = counts(pos.pieces, weak);
  if (atk === 0) fail(id, `peça fraca em ${pos.weak} não está atacada`);
  if (weak.type !== "k" && def >= atk)
    fail(id, `peça fraca em ${pos.weak} está defendida o bastante (ataques=${atk}, defesas=${def})`);

  // A resposta tem que ser clara: nenhuma outra peça igualmente pendurada,
  // e o outro rei não pode estar em xeque.
  for (const p of pos.pieces) {
    if (p.sq === pos.weak) continue;
    const c = counts(pos.pieces, p);
    if (p.type === "k") {
      if (c.atk > 0) fail(id, `o outro rei (${p.sq}) também está em xeque`);
    } else if (c.atk > c.def) {
      fail(id, `outra peça pendurada confundindo: ${p.color}${p.type} em ${p.sq} (ataques=${c.atk}, defesas=${c.def})`);
    }
  }
}

console.log(`Posições: ${positions.length}`);
console.log(`Dificuldade: ${minDiff}–${maxDiff}`);
console.log("Faixas de dificuldade:", [...buckets.entries()].sort((a, b) => a[0] - b[0])
  .map(([b, n]) => `${b}–${Math.min(b + 299, 1800)}: ${n}`).join(" | "));
console.log("Temas:", [...themes.entries()].sort((a, b) => b[1] - a[1])
  .map(([t, n]) => `${t}: ${n}`).join(" | "));
console.log("Peças fracas por tipo:", [...weakTypes.entries()].sort((a, b) => b[1] - a[1])
  .map(([t, n]) => `${t}: ${n}`).join(" | "));

if (errors.length) {
  console.error(`\nFALHOU com ${errors.length} erro(s):`);
  for (const e of errors) console.error(" - " + e);
  process.exit(1);
}
console.log("\nOK: todas as posições passaram na validação.");
