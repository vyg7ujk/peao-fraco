/*
 * Peão Fraco — lógica/integração + salvamento (reforma "faça o lance").
 *
 * O jogador FAZ o lance tático no tabuleiro: seleciona a peça, escolhe a
 * casa de destino (clique, arrastar ou teclado) e a tática continua após
 * a resposta do adversário até fechar a sequência da solução.
 *
 * Contratos com os outros módulos:
 *   window.PEAO_POSITIONS = [{ id, difficulty, theme, turn: 'w'|'b',
 *     pieces: [{ sq, type: 'kqrbnp', color: 'w'|'b' }],
 *     solution: ['d1h5', 'g7g6', 'h5e5'],  // UCI, alterna jogador/adversário,
 *                                          // começa e termina com o jogador
 *     explanation, hint }]
 *   window.PiecesSVG.svg(type, color, { highContrast }) -> string SVG
 *     (js/pieces.js; se um dia existir window.PEAO_PIECES.svg, ele é usado)
 *   window.GameAudio = { click, correct, wrong, finish, toggle, enabled }
 *     (js/audio.js)
 *
 * Decisões documentadas:
 *   - Motor de lances legais próprio e completo o bastante: movimentos e
 *     capturas de todas as peças, xeque/pinos (nunca deixar o rei em
 *     xeque), roque (direitos inferidos de rei/torre nas casas iniciais,
 *     sem rocar em xeque, atravessando xeque ou com peça no caminho),
 *     en passant (só o gerado durante a sequência; a posição inicial não
 *     traz essa informação) e promoção com escolha (padrão: dama).
 *   - Lance legal errado NÃO é aplicado no tabuleiro: a posição fica
 *     marcada como falhada, o jogador recebe o porquê (não é mate, não
 *     ganha a peça, deixa escapar...) e tenta de novo da mesma posição.
 *     Lance ilegal é só feedback, sem punição. Dica nível 1 é grátis;
 *     dica nível 2 (seleciona a peça certa) custa o "limpa" da posição;
 *     revelar mostra a solução animada e conta como falha.
 *   - Diário: 10 posições com seed da data (America/Sao_Paulo), arquivo
 *     de 14 dias, SEM limite de tempo: o cronômetro conta para cima e o
 *     tempo ativo de resolução (pausado entre posições e com a aba
 *     oculta) vai para o resultado copiável, com símbolos + texto.
 *   - Ciclo: conjunto fixo de 30 posições (amostra determinística e
 *     representativa do banco, ordenada por dificuldade), ordem
 *     embaralhada a cada ciclo, cronômetro total ativo, gráfico de
 *     tempos/acertos e histórico salvos. Recorde só com >= 27/30
 *     LIMPAS (sem erro, sem revelar e sem dica nível 2).
 *   - Rating local estilo puzzle desde 1000 (Elo K=32 contra a
 *     difficulty, piso 100): vale em TODA apresentação no Diário e no
 *     Ciclo, mesmo de posição repetida (tutorial e revisão voltar/
 *     avançar não valem). Liquida uma vez por apresentação, na hora:
 *     primeiro erro, dica nível 2 ou revelar = derrota; conclusão
 *     limpa = vitória (abandonar depois do erro não escapa). A
 *     variação (+12/−9) aparece na tela (#ratingDelta + mensagem).
 *     Anti-farm: livro-razão por posição (save.ratingLedger {id: net})
 *     com teto de ganho líquido de +24 por posição — repetir
 *     acertando não infla além do teto; a perda sempre aplica
 *     integral (respeitando o piso 100) e reabre espaço para
 *     recuperar até o teto. A posição é marcada como vista no
 *     primeiro lance LEGAL (histórico/migração, não trava o rating).
 *   - Save versionado novo (v2): migra rating, preferências, conquistas
 *     e dias jogados do save v1 se ele existir. Save v2 antigo, sem
 *     ratingLedger: cada posição em seenIds entra no livro-razão com
 *     net inicial de +12 (nem farma do zero, nem fica só no prejuízo).
 *   - Tutorial jogável: 4 posições próprias embutidas aqui (fora do
 *     banco), sem rating nem marca de vista.
 *   - Resolver uma posição avança SOZINHO após uma celebração breve
 *     (SOLVED_CELEBRATION_MS, timer cancelável via later()): sem clique
 *     em Próxima no Diário, no Ciclo nem no tutorial (na última lição,
 *     o loop existente do advance() recomeça o tutorial). Revelar e
 *     posição quebrada continuam manuais pelo botão Próxima. O avanço
 *     automático NÃO rouba foco: só refoca o tabuleiro (ou o Jogar de
 *     novo no fim) se o foco já estava no tabuleiro, no body ou no
 *     Próxima escondido; foco em outro controle fica onde está. A
 *     explicação da posição resolvida/revelada (com a variação de
 *     rating, quando houver) continua visível, rotulada "Posição
 *     anterior:", durante a posição seguinte — limpa no primeiro
 *     gesto do jogador nela (tentativa de lance, dica ou revelar) —
 *     e pode ficar junto do resultado no fim do conjunto.
 *   - Barra da posição: #turnIndicator/#objectiveText em cima do
 *     tabuleiro (vez = lado a mover, símbolo + texto; objetivo
 *     derivado do tema, sem revelar a solução) e, embaixo, voltar/
 *     avançar (#btnPrevPosition/#btnForwardPosition), rating +
 *     #ratingDelta (última variação liquidada) e dica. Voltar revisita
 *     posições já apresentadas em modo revisão somente leitura
 *     (posição inicial + explicação/solução, sem rating/tempo/save);
 *     a posição da fronteira em andamento fica preservada e é
 *     restaurada ao avançar de volta. Na fronteira aberta, avançar
 *     fica desabilitado; na fronteira resolvida/revelada aguardando,
 *     avançar equivale ao Próxima. Navegação trava durante
 *     celebração, resposta do adversário, promoção e sessão encerrada.
 *   - Sem dependências e sem build: funciona em file:// e no GitHub Pages.
 */
(function () {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* Constantes                                                          */
  /* ------------------------------------------------------------------ */

  var SAVE_KEY = 'peao-fraco-save-v2';
  var SAVE_KEY_V1 = 'peao-fraco-save-v1';
  var DAILY_COUNT = 10;
  var DAILY_ARCHIVE_DAYS = 14;
  var CYCLE_COUNT = 30;
  var CYCLE_RECORD_MIN = 27; // LIMPAS (sem erro/revelar/dica 2) p/ valer recorde
  var RATING_START = 1000;
  var RATING_K = 32;
  var RATING_FLOOR = 100;
  // Teto de ganho LÍQUIDO por posição (livro-razão): acertar a mesma
  // posição repetido rende no máximo +24 no total; perder sempre
  // derruba integral e reabre espaço p/ recuperar até esse teto.
  var RATING_POSITION_NET_CAP = 24;
  // Net inicial de cada posição já vista ao migrar save v2 sem ledger.
  var RATING_LEDGER_MIGRATION_NET = 12;
  var OPPONENT_DELAY_MS = 450; // respiro antes da resposta do adversário
  var REVEAL_STEP_MS = 650;    // passo da animação ao revelar a solução
  var SOLVED_CELEBRATION_MS = 900; // celebração breve antes do avanço automático
  var FILES = 'abcdefgh';
  var PIECE_VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

  // Letras em português: Rei, Dama, Torre, Bispo, Cavalo, Peão.
  var PIECE_LETTER = { k: 'R', q: 'D', r: 'T', b: 'B', n: 'C', p: 'P' };
  var PIECE_NAME = {
    k: 'rei', q: 'dama', r: 'torre', b: 'bispo', n: 'cavalo', p: 'peão'
  };
  var PIECE_FEMININE = { q: true, r: true };

  // Artigo definido por gênero: "a torre/a dama", "o cavalo/o rei" etc.
  function pieceArticle(type) {
    return PIECE_FEMININE[normalizeType(type)] ? 'a' : 'o';
  }
  function pieceWithArticle(type) {
    var t = normalizeType(type);
    return pieceArticle(t) + ' ' + (PIECE_NAME[t] || 'peça');
  }

  // Tutorial jogável: 4 posições autorais simples, FORA de PEAO_POSITIONS
  // (não vazam o banco, não marcam vista, não valem rating/conquista).
  // 1) captura de peça pendurada; 2) isca defendida (não capturar);
  // 3) mate em 1; 4) garfo com resposta do adversário no meio.
  var TUTORIAL_POSITIONS = [
    {
      id: 'tut-1', difficulty: 600, theme: 'Tutorial — selecionar e capturar',
      turn: 'w',
      lesson: 'Tutorial 1 de 4 — selecione a sua dama e clique na casa do ' +
        'cavalo preto pendurado para capturar. Também dá para arrastar a ' +
        'peça, ou usar as setas + Enter.',
      pieces: [
        { sq: 'g8', type: 'k', color: 'b' }, { sq: 'f7', type: 'p', color: 'b' },
        { sq: 'g7', type: 'p', color: 'b' }, { sq: 'h7', type: 'p', color: 'b' },
        { sq: 'd5', type: 'n', color: 'b' },
        { sq: 'g1', type: 'k', color: 'w' }, { sq: 'd1', type: 'q', color: 'w' },
        { sq: 'f2', type: 'p', color: 'w' }, { sq: 'g2', type: 'p', color: 'w' },
        { sq: 'h2', type: 'p', color: 'w' }
      ],
      solution: ['d1d5'],
      hint: 'O cavalo preto está atacado e sem defensor: a dama enxerga ele pela coluna d.',
      explanation: 'O cavalo preto em d5 estava pendurado: atacado pela dama ' +
        'e sem ninguém defendendo. Peça fraca se pune fazendo o lance.'
    },
    {
      id: 'tut-2', difficulty: 700, theme: 'Tutorial — isca defendida',
      turn: 'w',
      lesson: 'Tutorial 2 de 4 — isca defendida: o cavalo preto em d5 ' +
        'parece pendurado, mas o peão de e6 defende ele. Não capture a ' +
        'isca: ache a peça realmente sem defesa e capture com a dama.',
      pieces: [
        { sq: 'g8', type: 'k', color: 'b' }, { sq: 'f7', type: 'p', color: 'b' },
        { sq: 'g7', type: 'p', color: 'b' }, { sq: 'h7', type: 'p', color: 'b' },
        { sq: 'e6', type: 'p', color: 'b' }, { sq: 'd5', type: 'n', color: 'b' },
        { sq: 'a4', type: 'r', color: 'b' },
        { sq: 'g1', type: 'k', color: 'w' }, { sq: 'd1', type: 'q', color: 'w' },
        { sq: 'f2', type: 'p', color: 'w' }, { sq: 'g2', type: 'p', color: 'w' },
        { sq: 'h2', type: 'p', color: 'w' }
      ],
      solution: ['d1a4'],
      hint: 'Confira quem defende antes de capturar: o cavalo de d5 tem o ' +
        'peão de e6 defendendo. A torre preta de a4 não tem defensor — a ' +
        'dama alcança ela pela diagonal.',
      explanation: 'Dxa4 ganha a torre, que estava realmente pendurada. ' +
        'O cavalo de d5 era isca defendida: Dxd5 exd5 trocaria a dama ' +
        'por cavalo e peão. Peça atacada nem sempre está fraca.'
    },
    {
      id: 'tut-3', difficulty: 700, theme: 'Tutorial — fazer o lance',
      turn: 'w',
      lesson: 'Tutorial 3 de 4 — faça o lance: o rei preto está preso atrás ' +
        'dos próprios peões. Ache o mate em 1 com a torre.',
      pieces: [
        { sq: 'g8', type: 'k', color: 'b' }, { sq: 'f7', type: 'p', color: 'b' },
        { sq: 'g7', type: 'p', color: 'b' }, { sq: 'h7', type: 'p', color: 'b' },
        { sq: 'g1', type: 'k', color: 'w' }, { sq: 'e1', type: 'r', color: 'w' },
        { sq: 'f2', type: 'p', color: 'w' }, { sq: 'g2', type: 'p', color: 'w' },
        { sq: 'h2', type: 'p', color: 'w' }
      ],
      solution: ['e1e8'],
      hint: 'A última fileira está vazia e o rei não tem para onde fugir.',
      explanation: 'Te8# — mate na última fileira: os peões de f7, g7 e h7 ' +
        'que protegiam o rei viraram a parede da prisão dele.'
    },
    {
      id: 'tut-4', difficulty: 800, theme: 'Tutorial — a tática continua',
      turn: 'w',
      lesson: 'Tutorial 4 de 4 — a tática pode continuar: faça o lance, o ' +
        'adversário responde, e você fecha. Dê xeque com o cavalo mirando ' +
        'também na dama preta.',
      pieces: [
        { sq: 'g8', type: 'k', color: 'b' }, { sq: 'd7', type: 'q', color: 'b' },
        { sq: 'f7', type: 'p', color: 'b' }, { sq: 'g7', type: 'p', color: 'b' },
        { sq: 'h7', type: 'p', color: 'b' },
        { sq: 'g1', type: 'k', color: 'w' }, { sq: 'e4', type: 'n', color: 'w' },
        { sq: 'f2', type: 'p', color: 'w' }, { sq: 'g2', type: 'p', color: 'w' },
        { sq: 'h2', type: 'p', color: 'w' }
      ],
      solution: ['e4f6', 'g8h8', 'f6d7'],
      hint: 'Cavalo em f6 dá xeque e ataca a dama ao mesmo tempo: isso é um garfo.',
      explanation: 'Cf6+ é garfo: xeque no rei e ataque na dama. O rei foge ' +
        'para h8 e o cavalo captura a dama em d7. Tática fechada em 2 lances.'
    }
  ];

  var ACHIEVEMENTS = [
    { id: 'bati-o-olho', name: 'Bati o olho', desc: 'Resolver a primeira posição sem erro.' },
    { id: 'dez-de-dez', name: '10/10 sem sofrer', desc: 'Fechar o diário oficial com as 10 posições limpas.' },
    { id: 'ta-pouco', name: 'Tá pouco, sofre mais', desc: 'Falhar em 3 posições seguidas e continuar jogando.' },
    { id: 'the-rook', name: 'The rooooook!!!', desc: 'Resolver limpa uma posição cuja solução começa com lance de torre.' },
    { id: 'rei-pelado', name: 'Rei pelado', desc: 'Resolver limpa uma posição de mate.' },
    { id: 'volta-por-cima', name: 'Volta por cima', desc: 'Resolver uma posição depois de errar o lance.' },
    { id: 'sequencia-5', name: 'Olho quente', desc: '5 posições limpas seguidas.' },
    { id: 'loop-fechado', name: 'Loop fechado', desc: 'Completar 1 ciclo inteiro.' },
    { id: 'metade-do-tempo', name: 'Metade do tempo', desc: 'Terminar um ciclo em até metade do tempo do primeiro.' },
    { id: 'rating-1200', name: 'Rating 1200', desc: 'Chegar a 1200 de rating local.' },
    { id: 'rating-1400', name: 'Rating 1400', desc: 'Chegar a 1400 de rating local.' }
  ];

  /* ------------------------------------------------------------------ */
  /* Utilidades                                                          */
  /* ------------------------------------------------------------------ */

  function $(id) { return document.getElementById(id); }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  // "Hoje" é sempre o dia em America/Sao_Paulo (seed do diário igual para
  // todo mundo, independente do fuso de quem abre a página).
  var SP_DATE_FORMAT = null;
  try {
    SP_DATE_FORMAT = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric', month: '2-digit', day: '2-digit'
    });
  } catch (e) { SP_DATE_FORMAT = null; }

  function dateKey(d) {
    if (SP_DATE_FORMAT) {
      var parts = SP_DATE_FORMAT.formatToParts(d);
      var y = '', m = '', day = '';
      parts.forEach(function (part) {
        if (part.type === 'year') y = part.value;
        else if (part.type === 'month') m = part.value;
        else if (part.type === 'day') day = part.value;
      });
      if (y && m && day) return y + '-' + m + '-' + day;
    }
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function todayKey() { return dateKey(new Date()); }

  function keyAddDays(key, delta) {
    var p = String(key).split('-');
    var d = new Date(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2]) + delta));
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  }

  function keyToDate(key) {
    var p = String(key).split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }

  function formatDateBR(key) {
    var d = keyToDate(key);
    return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear();
  }

  function formatDayMonth(key) {
    var d = keyToDate(key);
    return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1);
  }

  // Segundos -> "m:ss" (ex.: 187 -> "3:07"); horas viram "1:02:03".
  function formatTime(sec) {
    var total = Math.max(0, Math.round(sec));
    var h = Math.floor(total / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    return h > 0 ? h + ':' + pad2(m) + ':' + pad2(s) : m + ':' + pad2(s);
  }

  function compareIds(a, b) {
    var na = Number(a), nb = Number(b);
    if (!isNaN(na) && !isNaN(nb) && String(a).trim() !== '' && String(b).trim() !== '') {
      return na - nb;
    }
    return String(a) < String(b) ? -1 : (String(a) > String(b) ? 1 : 0);
  }

  // Hash FNV-1a + mulberry32: seed determinística a partir de uma string.
  function seededRandom(seedString) {
    var h = 0x811c9dc5;
    for (var i = 0; i < seedString.length; i++) {
      h ^= seedString.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    var a = h >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffled(list, rand) {
    var arr = list.slice();
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  }

  function nowMs() {
    return (window.performance && performance.now) ? performance.now() : Date.now();
  }

  /* ------------------------------------------------------------------ */
  /* Salvamento (localStorage versionado, com migração do v1)            */
  /* ------------------------------------------------------------------ */

  function defaultSave() {
    return {
      version: 2,
      rating: RATING_START,
      seenIds: [],          // posições já vistas (1º lance legal)
      ratingLedger: {},     // id -> net de rating já ganho/perdido nela
                            // (teto de ganho líquido: +24 por posição)
      dailyResults: {},     // 'YYYY-MM-DD' -> resultado oficial do dia
      cycleHistory: [],     // [{cycle, score, resolved, total, timeSec, ...}]
      bestCycle: null,      // recorde válido (>= 27/30 limpas)
      achievements: {},
      settings: { sound: true, highContrast: false, tutorialSeen: false, youAreThis: false },
      daysPlayed: 0,
      playedDates: [],
      stats: { clean: 0, resolved: 0, revealed: 0 }
    };
  }

  function isPlainObject(v) {
    return !!v && typeof v === 'object' && !Array.isArray(v);
  }
  // Grava propriedade PRÓPRIA mesmo p/ ids '__proto__'/'constructor'/
  // 'prototype': atribuição comum em '__proto__' mexeria no protótipo
  // em vez de criar a entrada (some do JSON e fura o anti-farm).
  // Enumerable p/ Object.keys/JSON.stringify enxergarem a entrada.
  function setOwn(obj, key, value) {
    Object.defineProperty(obj, key, {
      value: value, enumerable: true, writable: true, configurable: true
    });
  }
  function finiteNonNeg(v) {
    return typeof v === 'number' && isFinite(v) && v >= 0;
  }
  function isDateKey(v) {
    return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
  }

  // Achievements: só ids conhecidos, valor string/true (data do desbloqueio).
  function sanitizeAchievements(data) {
    var out = {};
    if (!isPlainObject(data)) return out;
    var known = {};
    ACHIEVEMENTS.forEach(function (a) { known[a.id] = true; });
    Object.keys(data).forEach(function (id) {
      if (!known[id]) return;
      var v = data[id];
      if (typeof v === 'string' && v) out[id] = v;
      else if (v === true) out[id] = true;
    });
    return out;
  }

  // dailyResults: mapa data -> resultado com números tipados; entrada
  // inválida cai fora em vez de quebrar o painel depois.
  function sanitizeDailyResults(data) {
    var out = {};
    if (!isPlainObject(data)) return out;
    Object.keys(data).forEach(function (key) {
      var r = data[key];
      if (!isDateKey(key) || !isPlainObject(r)) return;
      if (!finiteNonNeg(r.clean) || !finiteNonNeg(r.resolved) ||
          !finiteNonNeg(r.total) || r.total <= 0 ||
          !finiteNonNeg(r.timeSec)) return;
      var entry = {
        date: isDateKey(r.date) ? r.date : key,
        clean: Math.min(Math.round(r.clean), Math.round(r.total)),
        resolved: Math.min(Math.round(r.resolved), Math.round(r.total)),
        total: Math.round(r.total),
        timeSec: r.timeSec
      };
      entry.marks = typeof r.marks === 'string' ? r.marks : '';
      if (typeof r.ratingAfter === 'number' && isFinite(r.ratingAfter)) {
        entry.ratingAfter = Math.round(r.ratingAfter);
      }
      if (typeof r.completedAt === 'string') entry.completedAt = r.completedAt;
      out[key] = entry;
    });
    return out;
  }

  function sanitizeCycleEntry(r) {
    if (!isPlainObject(r)) return null;
    if (!finiteNonNeg(r.cycle) || r.cycle <= 0 ||
        !finiteNonNeg(r.clean) || !finiteNonNeg(r.resolved) ||
        !finiteNonNeg(r.total) || r.total <= 0 ||
        !finiteNonNeg(r.timeSec)) return null;
    var entry = {
      cycle: Math.round(r.cycle),
      clean: Math.min(Math.round(r.clean), Math.round(r.total)),
      resolved: Math.min(Math.round(r.resolved), Math.round(r.total)),
      total: Math.round(r.total),
      timeSec: r.timeSec,
      date: isDateKey(r.date) ? r.date : todayKey(),
      // Recalculado pela regra atual (>=27/30 limpas), não pelo save:
      // entrada antiga "válida" por resolvidas não vira recorde.
      qualifies: Math.min(Math.round(r.clean), Math.round(r.total)) >=
        (Math.round(r.total) === CYCLE_COUNT
          ? CYCLE_RECORD_MIN : Math.ceil(Math.round(r.total) * 0.9))
    };
    if (typeof r.completedAt === 'string') entry.completedAt = r.completedAt;
    return entry;
  }

  function sanitizeCycleHistory(data) {
    if (!Array.isArray(data)) return [];
    var out = [];
    data.forEach(function (r) {
      var entry = sanitizeCycleEntry(r);
      if (entry) out.push(entry);
    });
    return out;
  }

  function sanitizeBestCycle(data) {
    if (!isPlainObject(data)) return null;
    if (!finiteNonNeg(data.timeSec) || !finiteNonNeg(data.clean) ||
        !finiteNonNeg(data.resolved) || !finiteNonNeg(data.total) ||
        data.total <= 0 || !finiteNonNeg(data.cycle)) return null;
    // Recorde antigo que não atinge >=27/30 limpas não vale mais.
    var recordMin = Math.round(data.total) === CYCLE_COUNT
      ? CYCLE_RECORD_MIN : Math.ceil(Math.round(data.total) * 0.9);
    if (Math.round(data.clean) < recordMin) return null;
    return {
      timeSec: data.timeSec,
      clean: Math.round(data.clean),
      resolved: Math.round(data.resolved),
      total: Math.round(data.total),
      cycle: Math.round(data.cycle),
      date: isDateKey(data.date) ? data.date : todayKey()
    };
  }

  // ratingLedger: mapa id (string) -> net (número finito, arredondado
  // e no máximo o teto). Entrada inválida cai fora; net negativo é
  // legítimo (perdeu mais do que ganhou nela) e fica como está.
  function sanitizeRatingLedger(data) {
    var out = {};
    if (!isPlainObject(data)) return out;
    Object.keys(data).forEach(function (id) {
      if (!id) return;
      var v = data[id];
      if (typeof v !== 'number' || !isFinite(v)) return;
      setOwn(out, id, Math.min(RATING_POSITION_NET_CAP, Math.round(v)));
    });
    return out;
  }

  // Copia só campos conhecidos e tipados de um save qualquer (v1 ou v2).
  // Tipo errado em qualquer campo é descartado, nunca propagado.
  function absorbSave(save, data, isV2) {
    if (!isPlainObject(data)) return save;
    if (typeof data.rating === 'number' && isFinite(data.rating)) {
      save.rating = Math.max(RATING_FLOOR, Math.round(data.rating));
    }
    if (isPlainObject(data.settings)) {
      save.settings.sound = data.settings.sound !== false;
      save.settings.highContrast = data.settings.highContrast === true;
      save.settings.tutorialSeen = data.settings.tutorialSeen === true;
      save.settings.youAreThis = data.settings.youAreThis === true;
    }
    save.achievements = sanitizeAchievements(data.achievements);
    if (Array.isArray(data.playedDates)) {
      save.playedDates = data.playedDates.filter(isDateKey);
    }
    save.daysPlayed = Math.max(
      finiteNonNeg(data.daysPlayed) ? Math.round(data.daysPlayed) : 0,
      save.playedDates.length
    );
    if (isV2) {
      // Campos cuja semântica mudou na reforma só vêm do save v2; do v1
      // migram rating/preferências/conquistas/dias (seenIds/daily/cycle
      // antigos não valem; o livro-razão começa vazio).
      if (Array.isArray(data.seenIds)) {
        save.seenIds = data.seenIds.filter(function (id) {
          return typeof id === 'string' || typeof id === 'number';
        }).map(String);
      }
      if (isPlainObject(data.ratingLedger)) {
        save.ratingLedger = sanitizeRatingLedger(data.ratingLedger);
      } else {
        // Save v2 antigo (sem livro-razão): posição já vista entra com
        // net inicial moderado (+12), p/ não farmar do zero repetindo
        // conhecida nem ficar só no prejuízo. Determinístico: sem
        // persistir ainda, recarregar semeia igual; o primeiro
        // persist() grava o ledger semeado.
        save.ratingLedger = {};
        save.seenIds.forEach(function (id) {
          if (id) setOwn(save.ratingLedger, id, RATING_LEDGER_MIGRATION_NET);
        });
      }
      save.dailyResults = sanitizeDailyResults(data.dailyResults);
      save.cycleHistory = sanitizeCycleHistory(data.cycleHistory);
      save.bestCycle = sanitizeBestCycle(data.bestCycle);
      if (isPlainObject(data.stats)) {
        ['clean', 'resolved', 'revealed'].forEach(function (k) {
          if (finiteNonNeg(data.stats[k])) {
            save.stats[k] = Math.round(data.stats[k]);
          }
        });
      }
    }
    return save;
  }

  function readStoredSave(key) {
    var raw = null;
    try { raw = window.localStorage.getItem(key); }
    catch (e) { return null; }
    if (!raw) return null;
    try {
      var parsed = JSON.parse(raw);
      return isPlainObject(parsed) ? parsed : null; // corrompido/tipo errado
    } catch (e) {
      return null; // JSON corrompido: quem chama cai para o próximo save
    }
  }

  function loadSave() {
    var save = defaultSave();
    // v2 corrompido NÃO trava nem apaga o passado: cai para o v1 e,
    // se ele também estiver corrompido/ausente, para o padrão.
    var dataV2 = readStoredSave(SAVE_KEY);
    if (dataV2) return absorbSave(save, dataV2, true);
    var dataV1 = readStoredSave(SAVE_KEY_V1);
    if (dataV1) {
      absorbSave(save, dataV1, false);
      // Grava já como v2 (o v1 fica intacto, por segurança). Se havia
      // um v2 corrompido, ele é substituído por esta migração válida.
      try { window.localStorage.setItem(SAVE_KEY, JSON.stringify(save)); }
      catch (e) { /* segue sem salvar */ }
    }
    return save;
  }

  var save = loadSave();
  var seenIds = {};
  save.seenIds.forEach(function (id) { setOwn(seenIds, String(id), true); });

  function persist() {
    save.seenIds = Object.keys(seenIds);
    if (!isPlainObject(save.ratingLedger)) save.ratingLedger = {};
    save.daysPlayed = Math.max(save.daysPlayed, save.playedDates.length);
    try {
      window.localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    } catch (e) { /* sem espaço/permissão: segue o jogo */ }
  }

  function markDayPlayed() {
    var key = todayKey();
    if (save.playedDates.indexOf(key) === -1) {
      save.playedDates.push(key);
      save.daysPlayed = Math.max(save.daysPlayed + 1, save.playedDates.length);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Motor de xadrez (lances legais)                                     */
  /*                                                                     */
  /* Estado: { board: {sq -> {type, color}}, turn: 'w'|'b',              */
  /*           castling: {wK,wQ,bK,bQ}, ep: casa atrás do peão que       */
  /*           acabou de andar duas casas (alvo do en passant) ou null } */
  /* Lance:  { from, to, piece, color, capture: tipo|null,               */
  /*           promotion: tipo|null, castle: 'K'|'Q'|null, epCapture,    */
  /*           doublePush }                                              */
  /* ------------------------------------------------------------------ */

  function sqX(sq) { return FILES.indexOf(sq.charAt(0)); }
  function sqY(sq) { return Number(sq.charAt(1)) - 1; } // 0 = fileira 1
  function xySq(x, y) { return FILES.charAt(x) + (y + 1); }
  function inside(x, y) { return x >= 0 && x < 8 && y >= 0 && y < 8; }
  function opp(color) { return color === 'w' ? 'b' : 'w'; }

  function normalizeType(type) {
    var t = String(type || '').toLowerCase();
    var map = {
      k: 'k', king: 'k', rei: 'k',
      q: 'q', queen: 'q', dama: 'q', rainha: 'q',
      r: 'r', rook: 'r', torre: 'r',
      b: 'b', bishop: 'b', bispo: 'b',
      n: 'n', knight: 'n', cavalo: 'n',
      p: 'p', pawn: 'p', peao: 'p', 'peão': 'p'
    };
    return map[t] || 'p';
  }

  function normalizeColor(color) {
    var c = String(color || '').toLowerCase();
    return (c === 'b' || c === 'black' || c === 'preto' || c === 'preta') ? 'b' : 'w';
  }

  function describePiece(piece) {
    if (!piece) return 'peça';
    var type = normalizeType(piece.type);
    var colorWord = piece.color === 'w'
      ? (PIECE_FEMININE[type] ? 'branca' : 'branco')
      : (PIECE_FEMININE[type] ? 'preta' : 'preto');
    return (PIECE_NAME[type] || 'peça') + ' ' + colorWord;
  }

  // "a torre branca" / "o cavalo preto" — artigo pelo gênero da peça.
  function describePieceWithArticle(piece) {
    if (!piece) return 'a peça';
    return pieceArticle(piece.type) + ' ' + describePiece(piece);
  }

  // Monta o estado a partir de uma posição do banco. Os direitos de
  // roque são inferidos: rei e torre nas casas iniciais = pode rocar
  // (a posição não traz essa informação; é a convenção dos puzzles).
  function stateFromPosition(position) {
    var board = {};
    (position.pieces || []).forEach(function (piece) {
      if (!piece || !/^[a-h][1-8]$/.test(String(piece.sq))) return;
      board[piece.sq] = {
        type: normalizeType(piece.type),
        color: normalizeColor(piece.color)
      };
    });
    function has(sq, type, color) {
      var p = board[sq];
      return !!p && p.type === type && p.color === color;
    }
    return {
      board: board,
      turn: normalizeColor(position.turn),
      castling: {
        wK: has('e1', 'k', 'w') && has('h1', 'r', 'w'),
        wQ: has('e1', 'k', 'w') && has('a1', 'r', 'w'),
        bK: has('e8', 'k', 'b') && has('h8', 'r', 'b'),
        bQ: has('e8', 'k', 'b') && has('a8', 'r', 'b')
      },
      ep: null
    };
  }

  function cloneState(state) {
    var board = {};
    for (var sq in state.board) {
      board[sq] = { type: state.board[sq].type, color: state.board[sq].color };
    }
    return {
      board: board,
      turn: state.turn,
      castling: {
        wK: state.castling.wK, wQ: state.castling.wQ,
        bK: state.castling.bK, bQ: state.castling.bQ
      },
      ep: state.ep
    };
  }

  var KNIGHT_JUMPS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  var KING_STEPS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  var ROOK_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  var BISHOP_DIRS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

  // A casa está atacada por alguma peça de `byColor`?
  function isAttacked(board, sq, byColor) {
    var x = sqX(sq), y = sqY(sq);
    var i, nx, ny, p;
    // Peões: um peão branco ataca de uma fileira abaixo; preto, de cima.
    var pawnY = byColor === 'w' ? y - 1 : y + 1;
    for (i = -1; i <= 1; i += 2) {
      nx = x + i;
      if (inside(nx, pawnY)) {
        p = board[xySq(nx, pawnY)];
        if (p && p.color === byColor && p.type === 'p') return true;
      }
    }
    for (i = 0; i < KNIGHT_JUMPS.length; i++) {
      nx = x + KNIGHT_JUMPS[i][0]; ny = y + KNIGHT_JUMPS[i][1];
      if (!inside(nx, ny)) continue;
      p = board[xySq(nx, ny)];
      if (p && p.color === byColor && p.type === 'n') return true;
    }
    for (i = 0; i < KING_STEPS.length; i++) {
      nx = x + KING_STEPS[i][0]; ny = y + KING_STEPS[i][1];
      if (!inside(nx, ny)) continue;
      p = board[xySq(nx, ny)];
      if (p && p.color === byColor && p.type === 'k') return true;
    }
    function ray(dirs, types) {
      for (var d = 0; d < dirs.length; d++) {
        nx = x; ny = y;
        while (true) {
          nx += dirs[d][0]; ny += dirs[d][1];
          if (!inside(nx, ny)) break;
          p = board[xySq(nx, ny)];
          if (!p) continue;
          if (p.color === byColor && types.indexOf(p.type) !== -1) return true;
          break; // qualquer peça bloqueia o raio
        }
      }
      return false;
    }
    return ray(ROOK_DIRS, 'rq') || ray(BISHOP_DIRS, 'bq');
  }

  function findKing(board, color) {
    for (var sq in board) {
      if (board[sq].type === 'k' && board[sq].color === color) return sq;
    }
    return null;
  }

  function inCheck(state, color) {
    var king = findKing(state.board, color);
    return !!king && isAttacked(state.board, king, opp(color));
  }

  function makeMove(from, to, piece, capture) {
    return {
      from: from, to: to, piece: piece.type, color: piece.color,
      capture: capture || null, promotion: null, castle: null,
      epCapture: false, doublePush: false
    };
  }

  // Lances pseudo-legais (sem filtrar rei em xeque; roque entra depois,
  // porque ele tem regras próprias de xeque nas casas de passagem).
  function pseudoMoves(state, color) {
    var board = state.board;
    var moves = [];
    for (var from in board) {
      var piece = board[from];
      if (piece.color !== color) continue;
      var x = sqX(from), y = sqY(from);
      var i, nx, ny, to, target;
      if (piece.type === 'p') {
        var dir = color === 'w' ? 1 : -1;
        var startY = color === 'w' ? 1 : 6;
        var promoY = color === 'w' ? 7 : 0;
        function pawnMove(toSq, capture, epCapture) {
          if (sqY(toSq) === promoY) {
            ['q', 'r', 'b', 'n'].forEach(function (promo) {
              var m = makeMove(from, toSq, piece, capture);
              m.promotion = promo;
              m.epCapture = !!epCapture;
              moves.push(m);
            });
          } else {
            var m2 = makeMove(from, toSq, piece, capture);
            m2.epCapture = !!epCapture;
            moves.push(m2);
          }
        }
        // Avanço simples e duplo (só com o caminho livre).
        if (inside(x, y + dir) && !board[xySq(x, y + dir)]) {
          pawnMove(xySq(x, y + dir), null, false);
          if (y === startY && !board[xySq(x, y + 2 * dir)]) {
            var dbl = makeMove(from, xySq(x, y + 2 * dir), piece, null);
            dbl.doublePush = true;
            moves.push(dbl);
          }
        }
        // Capturas diagonais + en passant.
        for (i = -1; i <= 1; i += 2) {
          nx = x + i; ny = y + dir;
          if (!inside(nx, ny)) continue;
          to = xySq(nx, ny);
          target = board[to];
          if (target && target.color !== color) {
            pawnMove(to, target.type, false);
          } else if (!target && state.ep === to) {
            var victim = board[xySq(nx, y)];
            if (victim && victim.type === 'p' && victim.color !== color) {
              pawnMove(to, 'p', true);
            }
          }
        }
      } else if (piece.type === 'n' || piece.type === 'k') {
        var jumps = piece.type === 'n' ? KNIGHT_JUMPS : KING_STEPS;
        for (i = 0; i < jumps.length; i++) {
          nx = x + jumps[i][0]; ny = y + jumps[i][1];
          if (!inside(nx, ny)) continue;
          to = xySq(nx, ny);
          target = board[to];
          if (!target) moves.push(makeMove(from, to, piece, null));
          else if (target.color !== color) moves.push(makeMove(from, to, piece, target.type));
        }
      } else {
        var dirs = piece.type === 'r' ? ROOK_DIRS
          : piece.type === 'b' ? BISHOP_DIRS
          : ROOK_DIRS.concat(BISHOP_DIRS); // dama
        dirs.forEach(function (d) {
          nx = x; ny = y;
          while (true) {
            nx += d[0]; ny += d[1];
            if (!inside(nx, ny)) break;
            to = xySq(nx, ny);
            target = board[to];
            if (!target) {
              moves.push(makeMove(from, to, piece, null));
            } else {
              if (target.color !== color) {
                moves.push(makeMove(from, to, piece, target.type));
              }
              break;
            }
          }
        });
      }
    }
    return moves;
  }

  // Aplica o lance num estado NOVO (o original não muda).
  function applyMove(state, move) {
    var next = cloneState(state);
    var piece = next.board[move.from];
    delete next.board[move.from];
    if (move.epCapture) {
      // O peão capturado está ao lado, não na casa de destino.
      delete next.board[move.to.charAt(0) + move.from.charAt(1)];
    }
    next.board[move.to] = {
      type: move.promotion || piece.type,
      color: piece.color
    };
    if (move.castle) {
      var rank = piece.color === 'w' ? '1' : '8';
      var rookFrom = (move.castle === 'K' ? 'h' : 'a') + rank;
      var rookTo = (move.castle === 'K' ? 'f' : 'd') + rank;
      next.board[rookTo] = next.board[rookFrom];
      delete next.board[rookFrom];
    }
    // Direitos de roque: rei mexeu, torre mexeu ou foi capturada.
    if (piece.type === 'k') {
      if (piece.color === 'w') { next.castling.wK = false; next.castling.wQ = false; }
      else { next.castling.bK = false; next.castling.bQ = false; }
    }
    var rookHomes = { a1: 'wQ', h1: 'wK', a8: 'bQ', h8: 'bK' };
    if (rookHomes[move.from]) next.castling[rookHomes[move.from]] = false;
    if (rookHomes[move.to]) next.castling[rookHomes[move.to]] = false;
    next.ep = move.doublePush
      ? move.from.charAt(0) + (Number(move.from.charAt(1)) + (piece.color === 'w' ? 1 : -1))
      : null;
    next.turn = opp(state.turn);
    return next;
  }

  // Roque: direito vivo, caminho livre, rei não está em xeque nem
  // atravessa casa atacada (o destino o filtro geral também confere).
  function castlingMoves(state, color) {
    var moves = [];
    var rank = color === 'w' ? '1' : '8';
    var kingSq = 'e' + rank;
    var king = state.board[kingSq];
    if (!king || king.type !== 'k' || king.color !== color) return moves;
    if (inCheck(state, color)) return moves;
    var sides = [
      { side: 'K', right: color + 'K', empty: ['f', 'g'], pass: ['f', 'g'], to: 'g' },
      { side: 'Q', right: color + 'Q', empty: ['d', 'c', 'b'], pass: ['d', 'c'], to: 'c' }
    ];
    sides.forEach(function (s) {
      if (!state.castling[s.right]) return;
      var clear = s.empty.every(function (f) { return !state.board[f + rank]; });
      if (!clear) return;
      var safe = s.pass.every(function (f) {
        return !isAttacked(state.board, f + rank, opp(color));
      });
      if (!safe) return;
      var m = makeMove(kingSq, s.to + rank, king, null);
      m.castle = s.side;
      moves.push(m);
    });
    return moves;
  }

  // Lances legais de verdade: pseudo-legais que não deixam o próprio
  // rei em xeque (isso cobre pinos, xeque descoberto e o en passant
  // que abre a fileira) + roques válidos.
  function legalMoves(state, color) {
    var legal = pseudoMoves(state, color).filter(function (move) {
      return !inCheck(applyMove(state, move), color);
    });
    return legal.concat(castlingMoves(state, color));
  }

  function moveToUci(move) {
    return move.from + move.to + (move.promotion || '');
  }

  // Acha o lance legal correspondente a um UCI ('e2e4', 'e7e8q').
  // Sem letra de promoção no UCI, aceita a promoção a dama.
  function findLegalMove(state, uci) {
    var u = String(uci || '').toLowerCase();
    if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(u)) return null;
    var moves = legalMoves(state, state.turn);
    var fallback = null;
    for (var i = 0; i < moves.length; i++) {
      if (moveToUci(moves[i]) === u) return moves[i];
      if (u.length === 4 && moves[i].from === u.slice(0, 2) &&
          moves[i].to === u.slice(2, 4) && moves[i].promotion === 'q') {
        fallback = moves[i];
      }
    }
    return fallback;
  }

  // Notação curta em português (Dh5+, Txe8#, O-O, e8=D) p/ lista de
  // lances e mensagens. Desambiguação simples quando duas peças iguais
  // alcançam a mesma casa.
  function moveNotation(state, move) {
    if (move.castle) {
      var castleText = move.castle === 'K' ? 'O-O' : 'O-O-O';
      return castleText + checkSuffix(state, move);
    }
    var text = '';
    if (move.piece === 'p') {
      if (move.capture) text += move.from.charAt(0) + 'x';
      text += move.to;
      if (move.promotion) text += '=' + PIECE_LETTER[move.promotion];
    } else {
      text += PIECE_LETTER[move.piece];
      var rivals = legalMoves(state, move.color).filter(function (m) {
        return m.piece === move.piece && m.to === move.to && m.from !== move.from;
      });
      if (rivals.length) {
        var sameFile = rivals.some(function (m) {
          return m.from.charAt(0) === move.from.charAt(0);
        });
        text += sameFile ? move.from : move.from.charAt(0);
      }
      if (move.capture) text += 'x';
      text += move.to;
    }
    return text + checkSuffix(state, move);
  }

  function checkSuffix(state, move) {
    var next = applyMove(state, move);
    if (!inCheck(next, next.turn)) return '';
    return legalMoves(next, next.turn).length === 0 ? '#' : '+';
  }

  function isMateAfter(state, move) {
    var next = applyMove(state, move);
    return inCheck(next, next.turn) && legalMoves(next, next.turn).length === 0;
  }

  /* ------------------------------------------------------------------ */
  /* Banco de posições: diário e conjunto do ciclo                       */
  /* ------------------------------------------------------------------ */

  function allPositions() {
    var list = Array.isArray(window.PEAO_POSITIONS) ? window.PEAO_POSITIONS.slice() : [];
    // Só entra posição jogável: tem solução e os dois reis no tabuleiro.
    list = list.filter(function (pos) {
      return pos && Array.isArray(pos.solution) && pos.solution.length &&
        Array.isArray(pos.pieces) && pos.pieces.length;
    });
    list.sort(function (a, b) { return compareIds(a.id, b.id); });
    return list;
  }

  function dailyPositions(dateStr) {
    var rand = seededRandom('peao-fraco-diario:' + dateStr);
    return shuffled(allPositions(), rand).slice(0, DAILY_COUNT);
  }

  // Conjunto FIXO do ciclo: 30 posições representativas do banco inteiro
  // (amostra uniforme ordenada por dificuldade, desempate por id — com o
  // mesmo banco, são sempre as mesmas 30). A ordem embaralha a cada ciclo.
  function cycleSet() {
    var bank = allPositions().slice().sort(function (a, b) {
      var da = typeof a.difficulty === 'number' ? a.difficulty : 1000;
      var db = typeof b.difficulty === 'number' ? b.difficulty : 1000;
      return da !== db ? da - db : compareIds(a.id, b.id);
    });
    if (bank.length <= CYCLE_COUNT) return bank;
    var chosen = [];
    var used = {};
    for (var i = 0; i < CYCLE_COUNT; i++) {
      var idx = Math.round(i * (bank.length - 1) / (CYCLE_COUNT - 1));
      while (used[idx] && idx < bank.length - 1) idx++;
      used[idx] = true;
      chosen.push(bank[idx]);
    }
    return chosen;
  }

  function cyclePositions(cycleNumber) {
    var rand = seededRandom('peao-fraco-ciclo:' + (cycleNumber || 1));
    return shuffled(cycleSet(), rand);
  }

  /* ------------------------------------------------------------------ */
  /* Áudio (tolerante a módulo ausente)                                  */
  /* ------------------------------------------------------------------ */

  function playSound(name) {
    try {
      var audio = window.GameAudio;
      if (audio && typeof audio[name] === 'function') audio[name]();
    } catch (e) { /* áudio nunca quebra o jogo */ }
  }

  function soundEnabled() {
    var audio = window.GameAudio;
    if (audio && typeof audio.enabled === 'boolean') return audio.enabled;
    return save.settings.sound;
  }

  function syncSoundFromSave() {
    var audio = window.GameAudio;
    if (audio && typeof audio.toggle === 'function' &&
        typeof audio.enabled === 'boolean' &&
        audio.enabled !== save.settings.sound) {
      try { audio.toggle(); } catch (e) { /* ignora */ }
    }
    updateSoundButton();
  }

  function updateSoundButton() {
    var btn = $('btnSound');
    if (!btn) return;
    var on = soundEnabled();
    btn.textContent = on ? 'Som: ligado 🔊' : 'Som: desligado 🔇';
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.setAttribute('aria-label', on ? 'Desligar o som' : 'Ligar o som');
  }

  /* ------------------------------------------------------------------ */
  /* Estado da sessão e da posição atual                                 */
  /* ------------------------------------------------------------------ */

  var squares = {};        // sq -> elemento .square
  var orientation = 'w';   // cor embaixo no tabuleiro (a do jogador)
  var cursorSq = 'e4';
  var session = null;      // sessão atual (tutorial/diário/ciclo)
  var current = null;      // posição sendo jogada agora
  var tickInterval = null;
  var pendingTimers = [];  // setTimeouts canceláveis ao trocar de sessão
  var lastCopyText = '';
  var lastResultMode = null;
  var drag = null;         // arrastar em andamento (pointer events)
  var suppressClickUntil = 0;
  var promotionPending = null; // {from, to} aguardando escolha no diálogo
  var carriedExplanation = ''; // explicação+rating da posição anterior,
                               // visível na seguinte até o 1º gesto nela
  var lastRatingDelta = null;  // última variação de rating LIQUIDADA
                               // (null = nenhuma ainda; toda liquidação
                               // atualiza, inclusive repetida e ±0)

  function later(fn, ms) {
    var id = setTimeout(function () {
      pendingTimers = pendingTimers.filter(function (t) { return t !== id; });
      fn();
    }, ms);
    pendingTimers.push(id);
    return id;
  }

  function clearTimers() {
    if (tickInterval !== null) { clearInterval(tickInterval); tickInterval = null; }
    pendingTimers.forEach(function (id) { clearTimeout(id); });
    pendingTimers = [];
  }

  function newSession(mode, positions, extra) {
    var s = {
      mode: mode,                 // 'tutorial' | 'daily' | 'cycle'
      positions: positions,
      index: 0,
      results: [],                // {clean, resolved, revealed} por posição
      cleanCount: 0,
      resolvedCount: 0,           // resolvidas sem revelar
      streak: 0,                  // posições limpas seguidas
      errorStreak: 0,             // posições falhadas seguidas
      pendingSuffer: false,       // falhou 3 seguidas; falta "continuar"
      finished: false,
      clockStarted: mode === 'cycle', // diário: relógio no 1º gesto
      activeMs: 0,                // tempo ativo de resolução acumulado
      lastTickAt: nowMs(),
      dateStr: null,
      isReplay: false,
      cycleNumber: 0,
      newAchievements: [],
      // Navegação voltar/avançar: index é a FRONTEIRA (posição atual
      // do conjunto); viewIndex é a exibida. reviewing=true quando
      // viewIndex < index, com a fronteira preservada em
      // frontierCurrent/frontierUi p/ restaurar intacta ao voltar.
      viewIndex: 0,
      reviewing: false,
      frontierCurrent: null,
      frontierUi: null,
      reviewInfo: {}          // índice -> {explanation} p/ revisão
    };
    if (extra) {
      for (var k in extra) s[k] = extra[k];
    }
    return s;
  }

  function currentPosition() {
    if (!session || session.index >= session.positions.length) return null;
    return session.positions[session.index];
  }

  // Posição EXIBIDA (revisão pode mostrar uma anterior à fronteira).
  function displayedPosition() {
    if (!session) return null;
    var idx = session.reviewing ? session.viewIndex : session.index;
    return session.positions[idx] || null;
  }

  function isReviewing() { return !!session && !!session.reviewing; }

  // A posição da fronteira, mesmo durante a revisão (current vira a
  // pseudo-posição de revisão somente leitura).
  function frontierCurrent() {
    if (!session) return current;
    return session.reviewing ? session.frontierCurrent : current;
  }

  /* ------------------------------------------------------------------ */
  /* Tabuleiro                                                           */
  /* ------------------------------------------------------------------ */

  // (Re)constrói as 64 casas na orientação do jogador da posição atual.
  function buildBoard() {
    var board = $('board');
    if (!board) return;
    board.innerHTML = '';
    board.setAttribute('role', 'group');
    board.setAttribute('aria-label',
      'Tabuleiro. Selecione uma peça sua e a casa de destino: clique, ' +
      'arraste, ou use as setas e Enter. Esc cancela a seleção.');
    board.style.touchAction = 'none'; // arrastar no toque sem rolar a página
    squares = {};
    var ranks = orientation === 'w' ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8];
    var files = orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
    ranks.forEach(function (rank) {
      files.forEach(function (f) {
        var sq = FILES.charAt(f) + rank;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'square ' + (((f + rank) % 2 === 0) ? 'dark' : 'light');
        btn.setAttribute('data-sq', sq);
        btn.tabIndex = sq === cursorSq ? 0 : -1; // roving tabindex
        btn.setAttribute('aria-label', sq + ', casa vazia');
        btn.addEventListener('pointerdown', onPointerDown);
        btn.addEventListener('pointermove', onPointerMove);
        btn.addEventListener('pointerup', onPointerUp);
        btn.addEventListener('pointercancel', onPointerCancel);
        btn.addEventListener('click', onSquareClick);
        board.appendChild(btn);
        squares[sq] = btn;
      });
    });
  }

  function pieceSvg(type, color) {
    try {
      var api = window.PEAO_PIECES || window.PiecesSVG;
      if (api && typeof api.svg === 'function') {
        return api.svg(type, color, {
          highContrast: save.settings.highContrast
        }) || '';
      }
    } catch (e) { /* sem SVG, a letra da peça ainda identifica */ }
    return '';
  }

  // animateEntry só na PRIMEIRA renderização da posição: o CSS anima
  // .piece svg (piece-in) a cada innerHTML novo, então nas demais
  // renderizações (seleção, lance, flash) a animação é desligada
  // inline no SVG para não repetir a entrada das peças.
  function pieceHtml(piece, isYou, animateEntry) {
    var letter = PIECE_LETTER[piece.type] || '?';
    var svg = pieceSvg(piece.type, piece.color);
    if (!animateEntry && svg.indexOf('<svg') !== -1 &&
        svg.indexOf('style=') === -1) {
      svg = svg.replace('<svg', '<svg style="animation:none"');
    }
    return '<span class="piece' + (isYou ? ' you-are-this' : '') +
      (animateEntry ? ' piece-enter' : '') +
      '" aria-hidden="true">' + svg + '</span>' +
      '<span class="piece-label" aria-hidden="true">' + letter + '</span>' +
      (isYou ? '<span class="you-badge" aria-hidden="true">VOCÊ</span>' : '');
  }

  // Desenha o estado atual: peças, seleção, destinos legais, último
  // lance, rei em xeque, selo VOCÊ e cursor. Nada depende só de cor:
  // destinos legais e capturas têm classes próprias + texto no
  // aria-label, e toda peça carrega a letra (R/D/T/B/C/P).
  function renderBoard() {
    if (!current) return;
    var animateEntry = !current.hasRendered;
    current.hasRendered = true;
    var state = current.state;
    var playerColor = current.playerColor;
    var legalFromSelected = current.selected
      ? legalMoves(state, playerColor).filter(function (m) {
          return m.from === current.selected;
        })
      : [];
    var targetBySq = {};
    legalFromSelected.forEach(function (m) { targetBySq[m.to] = m; });
    var checkedKing = null;
    ['w', 'b'].forEach(function (color) {
      if (inCheck(state, color)) checkedKing = findKing(state.board, color);
    });

    for (var sq in squares) {
      var cell = squares[sq];
      var piece = state.board[sq];
      var isYou = save.settings.youAreThis && piece && piece.color === playerColor;
      cell.innerHTML = piece ? pieceHtml(piece, isYou, animateEntry) : '';
      cell.classList.toggle('selected', sq === current.selected);
      cell.classList.toggle('legal-target', !!targetBySq[sq] && !targetBySq[sq].capture);
      cell.classList.toggle('capture-target', !!targetBySq[sq] && !!targetBySq[sq].capture);
      cell.classList.toggle('last-move',
        !!current.lastMove && (sq === current.lastMove.from || sq === current.lastMove.to));
      cell.classList.toggle('in-check', sq === checkedKing);
      cell.classList.toggle('you-are-this', !!isYou);
      cell.classList.toggle('correct',
        !!current.flash && current.flash.sq === sq && current.flash.cls === 'correct');
      cell.classList.toggle('wrong',
        !!current.flash && current.flash.sq === sq && current.flash.cls === 'wrong');
      cell.classList.toggle('cursor', sq === cursorSq);
      cell.tabIndex = sq === cursorSq ? 0 : -1;
      var label = sq + ', ' + (piece ? describePiece(piece) : 'casa vazia');
      if (isYou) label += ', você';
      if (sq === current.selected) label += ', selecionada';
      if (targetBySq[sq]) {
        label += targetBySq[sq].capture ? ', captura legal' : ', destino legal';
      }
      if (sq === checkedKing) label += ', rei em xeque';
      cell.setAttribute('aria-label', label);
    }
  }

  // Animação simples do lance (FLIP): a peça desliza da casa de origem
  // para a de destino. Sem animação se o sistema pede menos movimento.
  function renderBoardAnimated(move) {
    var fromCell = move && squares[move.from];
    var fromPiece = fromCell && fromCell.querySelector
      ? fromCell.querySelector('.piece') : null;
    var fromRect = null;
    try {
      if (fromPiece && fromPiece.getBoundingClientRect) {
        fromRect = fromPiece.getBoundingClientRect();
      }
    } catch (e) { fromRect = null; }
    renderBoard();
    if (!move || !fromRect || !fromRect.width) return;
    try {
      if (window.matchMedia &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      var toCell = squares[move.to];
      var toPiece = toCell && toCell.querySelector
        ? toCell.querySelector('.piece') : null;
      if (!toPiece || !toPiece.getBoundingClientRect) return;
      var toRect = toPiece.getBoundingClientRect();
      var dx = fromRect.left - toRect.left;
      var dy = fromRect.top - toRect.top;
      if (!dx && !dy) return;
      toPiece.style.transform = 'translate(' + dx + 'px, ' + dy + 'px)';
      toPiece.style.transition = 'none';
      var release = function () {
        toPiece.style.transition = 'transform 220ms ease';
        toPiece.style.transform = '';
      };
      if (window.requestAnimationFrame) requestAnimationFrame(release);
      else release();
    } catch (e) { /* animação é enfeite: nunca quebra o lance */ }
  }

  function setCursor(sq, focus) {
    if (!squares[sq]) return;
    cursorSq = sq;
    for (var s in squares) {
      squares[s].classList.toggle('cursor', s === cursorSq);
      squares[s].tabIndex = s === cursorSq ? 0 : -1;
    }
    if (focus) {
      try { squares[sq].focus({ preventScroll: true }); }
      catch (e) { squares[sq].focus(); }
    }
  }

  // Lista de lances da posição (pares jogador/adversário).
  function renderMoveList() {
    var list = $('moveList');
    if (!list) return;
    list.innerHTML = '';
    if (!current || !current.history.length) {
      var empty = document.createElement('li');
      empty.textContent = 'Nenhum lance ainda.';
      list.appendChild(empty);
      return;
    }
    for (var i = 0; i < current.history.length; i += 2) {
      var li = document.createElement('li');
      var pair = (i / 2 + 1) + '. ' + current.history[i];
      if (current.history[i + 1]) pair += ' ' + current.history[i + 1];
      li.textContent = pair;
      list.appendChild(li);
    }
  }

  /* ------------------------------------------------------------------ */
  /* HUD / mensagens / botões da posição                                 */
  /* ------------------------------------------------------------------ */

  function setMessage(text) {
    var el = $('message');
    if (!el) return;
    if (!el.getAttribute('aria-live')) el.setAttribute('aria-live', 'polite');
    el.textContent = text;
  }

  function setExplanation(text) {
    var el = $('explanation');
    if (!el) return;
    if (!el.getAttribute('aria-live')) el.setAttribute('aria-live', 'polite');
    el.textContent = text || '';
  }

  // Primeiro gesto do jogador na posição nova (tentativa de lance,
  // dica ou revelar) aposenta a explicação carregada da anterior.
  // Selecionar peça/mover o cursor NÃO limpa: dá p/ ler segurando a
  // peça. Sem explicação carregada, é no-op (não apaga texto novo).
  function clearCarriedExplanation() {
    if (!carriedExplanation) return;
    carriedExplanation = '';
    setExplanation('');
  }

  function setCaption(text) {
    var el = $('boardCaption');
    if (el) el.textContent = text;
  }

  // Objetivo derivado SÓ do tema (nunca revela o lance nem a casa da
  // solução). Cada texto é completo e específico — diz o alvo e o que
  // ganhar, nunca um vago "puna a fraqueza" — e curto o bastante
  // (≤ 40 caracteres) p/ caber nas 2 linhas estreitas do celular sem
  // depender das reticências do corte.
  function objectiveText(position) {
    var theme = String((position && position.theme) || '').trim();
    var lower = theme.toLowerCase();
    if (lower.indexOf('tutorial') === 0) {
      // Lições conhecidas ganham objetivo concreto (o tema sozinho,
      // ex. "fazer o lance", não diz o quê); tema novo de tutorial
      // cai no próprio tema, sem o prefixo "Tutorial — ".
      if (lower.indexOf('selecionar e capturar') !== -1) {
        return 'Objetivo: capture o cavalo pendurado';
      }
      if (lower.indexOf('isca defendida') !== -1) {
        return 'Objetivo: evite a isca, capture a torre';
      }
      if (lower.indexOf('fazer o lance') !== -1) {
        return 'Objetivo: dê mate em 1';
      }
      if (lower.indexOf('a tática continua') !== -1) {
        return 'Objetivo: garfo de cavalo, ganhe a dama';
      }
      var rest = theme.replace(/^tutorial\s*[—–-]\s*/i, '').trim();
      return 'Objetivo: ' + (rest || 'faça o lance tático');
    }
    var mateIn = lower.match(/mate em (\d+)/);
    if (mateIn) return 'Objetivo: dê mate em ' + mateIn[1];
    if (lower.indexOf('mate de corredor') !== -1) {
      return 'Objetivo: dê mate de corredor';
    }
    if (lower.indexOf('garfo') !== -1) {
      return 'Objetivo: garfo de cavalo, ganhe a dama';
    }
    if (lower.indexOf('espeto') !== -1) {
      return 'Objetivo: faça espeto, ganhe a dama';
    }
    // Defensor cravado ANTES da cravada genérica: o tema contém
    // "cravad" e cairia no texto errado (a peça a explorar não é a
    // cravada, é a que o defensor cravado não consegue defender).
    if (lower.indexOf('defensor cravado') !== -1) {
      return 'Objetivo: ganhe a dama mal defendida';
    }
    if (lower.indexOf('cravad') !== -1) {
      return 'Objetivo: ganhe o cavalo cravado';
    }
    if (lower.indexOf('pendurada') !== -1) {
      return 'Objetivo: capture a torre pendurada';
    }
    // Peão fraco e torre fraca separados: o alvo nomeado é o que
    // responde o "puna o quê?" sem revelar o lance.
    if (lower.indexOf('peão fraco') !== -1) {
      return 'Objetivo: capture o peão fraco';
    }
    if (lower.indexOf('torre fraca') !== -1) {
      return 'Objetivo: puna a torre mal defendida';
    }
    if (lower.indexOf('rei exposto') !== -1) {
      return 'Objetivo: puna o rei exposto sem escudo';
    }
    if (lower.indexOf('promoção') !== -1) {
      return 'Objetivo: promova o peão a dama';
    }
    return 'Objetivo: faça o lance tático';
  }

  // Vez (lado a mover) + objetivo, em cima do tabuleiro. Símbolo +
  // texto, nunca só cor: ● brancas / ○ pretas. Atualiza ao apresentar
  // e sempre que a vez muda de verdade (lance do jogador, resposta do
  // adversário, resolução/revelação, entrar/sair da revisão).
  function updateTurnObjective() {
    var turnEl = $('turnIndicator');
    var objectiveEl = $('objectiveText');
    if (!current) {
      if (turnEl) turnEl.textContent = '';
      if (objectiveEl) objectiveEl.textContent = '';
      return;
    }
    var color = current.state ? current.state.turn : current.playerColor;
    if (turnEl) {
      turnEl.textContent = color === 'w'
        ? '● Vez das brancas' : '○ Vez das pretas';
    }
    if (objectiveEl) objectiveEl.textContent = objectiveText(current.position);
  }

  function updateRatingDisplay() {
    var el = $('ratingValue');
    if (el) el.textContent = Math.round(save.rating);
    var deltaEl = $('ratingDelta');
    if (deltaEl) {
      if (lastRatingDelta === null) {
        deltaEl.textContent = '—';
      } else if (lastRatingDelta > 0) {
        deltaEl.textContent = '+' + lastRatingDelta;
      } else if (lastRatingDelta < 0) {
        deltaEl.textContent = '−' + Math.abs(lastRatingDelta);
      } else {
        deltaEl.textContent = '±0';
      }
      if (deltaEl.classList) {
        deltaEl.classList.toggle('delta-up',
          lastRatingDelta !== null && lastRatingDelta > 0);
        deltaEl.classList.toggle('delta-down',
          lastRatingDelta !== null && lastRatingDelta < 0);
      }
    }
  }

  function updateHud() {
    if (!session) return;
    var modeEl = $('hudMode');
    var progressEl = $('hudProgress');
    var scoreEl = $('hudScore');
    var streakEl = $('hudStreak');
    if (modeEl) {
      modeEl.textContent =
        session.mode === 'daily' ? 'Diário ' + formatDayMonth(session.dateStr) :
        session.mode === 'cycle' ? 'Ciclo ' + session.cycleNumber :
        'Tutorial';
    }
    if (progressEl) {
      progressEl.textContent = session.reviewing
        ? 'Posição ' + (session.viewIndex + 1) + ' de ' +
          session.positions.length + ' (revisão)'
        : 'Posição ' +
          Math.min(session.index + 1, session.positions.length) +
          ' de ' + session.positions.length;
    }
    if (scoreEl) {
      scoreEl.textContent = '✓ ' + session.cleanCount + ' limpas · ' +
        session.resolvedCount + ' resolvidas';
    }
    if (streakEl) streakEl.textContent = 'Sequência: ' + session.streak;
    updateTimerDisplay();
  }

  // Tempo ativo de resolução: só conta com posição aberta aguardando
  // lance, aba visível (e, no diário, depois do primeiro gesto). Ler a
  // explicação entre posições não custa tempo. Sem limite: conta p/ cima.
  function accumulateClock(now) {
    if (!session) return;
    var counting = session.clockStarted && !session.finished &&
      !session.reviewing &&
      !!current && !current.done && !document.hidden;
    if (counting) session.activeMs += Math.max(0, now - session.lastTickAt);
    session.lastTickAt = now;
  }

  function updateTimerDisplay() {
    var el = $('hudTimer');
    if (!el || !session) return;
    el.textContent = session.mode === 'tutorial'
      ? 'Livre'
      : formatTime(session.activeMs / 1000);
  }

  function startClockIfNeeded() {
    if (session && !session.clockStarted && session.mode !== 'tutorial') {
      session.clockStarted = true;
      session.lastTickAt = nowMs();
      updateTimerDisplay();
    }
  }

  // Contrato visual da celebração: a classe vai no #board (elemento
  // estável; buildBoard só troca as casas de dentro) durante a pausa
  // entre resolver e o avanço automático, p/ o CSS animar.
  function setSolvedCelebration(on) {
    var board = $('board');
    if (board && board.classList) {
      board.classList.toggle('solved-celebration', !!on);
    }
  }

  // Dica/Revelar só com posição aberta. Próxima só aparece quando o
  // avanço é manual (solução revelada ou posição quebrada): posição
  // resolvida pelo jogador avança sozinha, sem mostrar/focar o botão.
  // Com o diálogo de promoção aberto, os três ficam travados.
  // Navegação voltar/avançar pode agir agora? Trava durante
  // celebração do avanço automático, resposta do adversário (e
  // animação de revelar — todos são frontier.locked), diálogo de
  // promoção e sessão encerrada.
  function navigationBlocked() {
    var frontier = frontierCurrent();
    return !session || session.finished || !frontier ||
      !!promotionPending || !!frontier.locked ||
      !!frontier.autoAdvancePending;
  }

  function canGoPrev() {
    return !navigationBlocked() && session.viewIndex > 0;
  }

  function canGoForward() {
    if (navigationBlocked()) return false;
    if (session.reviewing) return true; // volta em direção à fronteira
    // Na fronteira: só avança se ela já fechou aguardando (equivale
    // ao Próxima); posição aberta não se pula sem resolver/revelar.
    var frontier = frontierCurrent();
    return !!frontier && !!frontier.done && !frontier.autoAdvancePending;
  }

  function updateActionButtons() {
    var open = !!current && !current.done && !current.locked &&
      !!session && !session.finished && !promotionPending &&
      !isReviewing();
    var hint = $('btnHint');
    var reveal = $('btnReveal');
    var next = $('btnNext');
    if (hint) hint.disabled = !open;
    if (reveal) reveal.disabled = !open;
    var prev = $('btnPrevPosition');
    if (prev) prev.disabled = !canGoPrev();
    var forward = $('btnForwardPosition');
    if (forward) forward.disabled = !canGoForward();
    if (next) {
      var show = !!current && current.done && !current.autoAdvancePending &&
        !!session && !session.finished && !isReviewing();
      next.hidden = !show;
      next.disabled = !show || !!promotionPending;
      if (show) {
        var last = session.index >= session.positions.length - 1;
        next.textContent = session.mode === 'tutorial'
          ? (last ? 'Recomeçar o tutorial' : 'Próxima lição')
          : (last ? 'Ver resultado' : 'Próxima posição');
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Rating + conquistas                                                 */
  /* ------------------------------------------------------------------ */

  // Marca a posição como vista no primeiro lance LEGAL (ilegal não
  // marca; tutorial nunca marca). É histórico (e fonte da semeadura
  // do ledger na migração), não trava o rating: posição repetida
  // liquida igual. Persiste na hora.
  function markSeenOnFirstLegalMove() {
    if (!session || session.mode === 'tutorial' || !current) return;
    if (current.legalMoveMade) return;
    current.legalMoveMade = true;
    setOwn(seenIds, String(current.position.id), true);
    persist();
  }

  // Elo K=32 contra a difficulty, em TODA apresentação que vale
  // rating (Diário e Ciclo; tutorial e revisão não valem). Liquida
  // UMA vez por apresentação: no primeiro erro/dica nível 2/revelar
  // (derrota, na hora — abandonar depois não escapa) ou na conclusão
  // limpa (vitória). Devolve a variação aplicada; chamadas seguintes
  // na mesma apresentação devolvem a mesma variação sem liquidar de
  // novo. Tutorial/revisão devolvem null.
  //
  // Anti-farm (livro-razão save.ratingLedger {id: net}): o ganho
  // positivo só entra até o net daquela posição atingir o teto de
  // +24 — repetir acertando não infla. A perda sempre aplica
  // integral (só o piso 100 segura) e baixa o net, reabrindo espaço
  // p/ recuperar até o teto. O net anda pela variação APLICADA (não
  // pela teórica): no piso, perder sem cair não vira crédito p/
  // farmar depois.
  function settleRating(position, clean) {
    if (!session || session.mode === 'tutorial' || !current ||
        session.reviewing) return null;
    if (current.ratingSettled) return current.ratingDelta;
    current.ratingSettled = true;
    var id = String(position.id);
    setOwn(seenIds, id, true);
    var difficulty = (typeof position.difficulty === 'number' &&
      isFinite(position.difficulty)) ? position.difficulty : 1000;
    var expected = 1 / (1 + Math.pow(10, (difficulty - save.rating) / 400));
    var before = save.rating;
    var rawDelta = Math.round(
      before + RATING_K * ((clean ? 1 : 0) - expected)) - before;
    if (!isPlainObject(save.ratingLedger)) save.ratingLedger = {};
    // Só vale net PRÓPRIO: sem hasOwnProperty, id 'constructor' leria
    // o herdado de Object.prototype em vez de começar do zero.
    var netBefore = (Object.prototype.hasOwnProperty.call(save.ratingLedger, id) &&
      typeof save.ratingLedger[id] === 'number' &&
      isFinite(save.ratingLedger[id])) ? save.ratingLedger[id] : 0;
    var applied;
    current.ratingCapped = false;
    current.ratingFloorHit = false;
    if (rawDelta > 0) {
      var allowance = Math.max(0, RATING_POSITION_NET_CAP - netBefore);
      applied = Math.min(rawDelta, allowance);
      current.ratingCapped = applied < rawDelta;
    } else {
      applied = Math.max(rawDelta, RATING_FLOOR - before);
      current.ratingFloorHit = applied > rawDelta;
    }
    save.rating = before + applied;
    setOwn(save.ratingLedger, id, netBefore + applied);
    current.ratingDelta = applied;
    // Última variação liquidada p/ o #ratingDelta embaixo do
    // tabuleiro: toda liquidação atualiza (repetida e ±0 também).
    lastRatingDelta = current.ratingDelta;
    updateRatingDisplay();
    checkRatingAchievements();
    persist(); // liquidado e salvo na hora, mesmo se abandonar a posição
    return current.ratingDelta;
  }

  // Nota curta da variação liquidada, sempre que liquidou (estreia
  // ou repetida). Ganho cortado pelo teto explica o porquê; tutorial
  // e não-liquidação (delta null) não têm nota.
  function ratingNote(delta) {
    if (!session || session.mode === 'tutorial') return '';
    if (delta === null || delta === undefined) return '';
    var sign = delta > 0 ? '+' : delta < 0 ? '−' : '±';
    var note = ' Rating ' + sign + Math.abs(delta) +
      ' (agora ' + Math.round(save.rating) + ')';
    if (current && current.ratingCapped) {
      note += delta === 0
        ? ': essa posição já rendeu o máximo (+' +
          RATING_POSITION_NET_CAP + ' líquido); errar ainda derruba.'
        : ': teto dessa posição atingido (já rendeu o máximo).';
    } else if (current && current.ratingFloorHit && delta === 0) {
      note += ': piso de ' + RATING_FLOOR + ' do rating.';
    } else {
      note += '.';
    }
    return note;
  }

  function unlockAchievement(id) {
    if (save.achievements[id]) return false;
    save.achievements[id] = new Date().toISOString();
    var def = null;
    ACHIEVEMENTS.forEach(function (a) { if (a.id === id) def = a; });
    if (def && session && session.mode !== 'tutorial') {
      session.newAchievements.push(def.name);
    }
    renderAchievements();
    persist();
    return true;
  }

  function checkRatingAchievements() {
    if (save.rating >= 1200) unlockAchievement('rating-1200');
    if (save.rating >= 1400) unlockAchievement('rating-1400');
  }

  function renderAchievements() {
    var list = $('achievementList');
    if (!list) return;
    list.innerHTML = '';
    ACHIEVEMENTS.forEach(function (def) {
      var unlocked = !!save.achievements[def.id];
      var li = document.createElement('li');
      li.className = unlocked ? 'achievement unlocked' : 'achievement locked';
      li.textContent = (unlocked ? '✓ ' : '🔒 ') + def.name + ' — ' + def.desc +
        (unlocked ? ' (desbloqueada)' : ' (bloqueada)');
      list.appendChild(li);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Fluxo da sessão                                                     */
  /* ------------------------------------------------------------------ */

  function hideResult() {
    var panel = $('resultPanel');
    if (!panel) return;
    panel.hidden = true;
    panel.style.display = 'none';
    panel.classList.remove('visible');
  }

  function showResult(text) {
    var panel = $('resultPanel');
    var textEl = $('resultText');
    if (textEl) textEl.textContent = text;
    if (!panel) return;
    panel.hidden = false;
    panel.style.display = '';
    panel.classList.add('visible');
  }

  function startSession(mode, positions, extra) {
    clearTimers();
    hideResult();
    closePromotion(null);
    // Sessão nova não herda explicação da anterior (o timer de avanço
    // automático também morre no clearTimers acima).
    carriedExplanation = '';
    setExplanation('');
    session = newSession(mode, positions, extra);
    tickInterval = setInterval(onTick, 250);
    presentPosition();
  }

  function onTick() {
    if (!session || session.finished) return;
    accumulateClock(nowMs());
    updateTimerDisplay();
  }

  function presentPosition() {
    setSolvedCelebration(false); // posição nova nunca herda a celebração
    // Apresentar é sempre na fronteira: sai de qualquer revisão.
    if (session) {
      session.reviewing = false;
      session.viewIndex = session.index;
      session.frontierCurrent = null;
      session.frontierUi = null;
    }
    var position = currentPosition();
    if (!position) { finishSession(); return; }
    var state = stateFromPosition(position);
    current = {
      position: position,
      state: state,
      playerColor: state.turn,
      ply: 0,                 // próximo lance da solução a ser feito
      selected: null,
      lastMove: null,
      flash: null,            // {sq, cls: 'correct'|'wrong'} transitório
      history: [],            // notações dos lances já feitos
      failed: false,          // já errou / dica 2 / revelou (não é limpa)
      wrongCount: 0,
      hintLevel: 0,
      hintCost: false,        // dica nível 2 custou o "limpa"
      revealed: false,
      hasRendered: false,     // animação de entrada só na 1ª renderização
      // Estreia (nunca vista) é só informação: o rating liquida uma
      // vez por apresentação, estreia ou repetida (Diário/Ciclo).
      // hasOwnProperty: '__proto__'/'constructor' herdados são truthy
      // e marcariam estreia como repetida sem nunca ter sido vista.
      isDebut: session.mode !== 'tutorial' &&
        !Object.prototype.hasOwnProperty.call(seenIds, String(position.id)),
      legalMoveMade: false,
      ratingSettled: false,
      ratingDelta: null,
      ratingCapped: false,    // ganho cortado pelo teto do ledger
      ratingFloorHit: false,  // perda segurada pelo piso 100
      done: false,            // resolvida (avança sozinha) ou revelada/quebrada (Próxima)
      locked: false,          // aguardando adversário/revelação/celebração
      autoAdvancePending: false // celebração agendada; Próxima fica escondido
    };
    orientation = current.playerColor;
    buildBoard();
    // Cursor começa numa peça do jogador (a do primeiro lance, se der).
    var firstUci = String(position.solution[0] || '');
    cursorSq = squares[firstUci.slice(0, 2)] ? firstUci.slice(0, 2) : 'e4';
    renderBoard();
    renderMoveList();
    // A explicação da posição anterior (com rating) sobrevive ao
    // avanço — automático ou manual — rotulada, até o primeiro gesto
    // do jogador nesta posição. Sem anterior, começa vazia.
    setExplanation(carriedExplanation
      ? 'Posição anterior: ' + carriedExplanation : '');
    session.lastTickAt = nowMs();

    var colorName = current.playerColor === 'w' ? 'Brancas' : 'Pretas';
    var progress = 'Posição ' + (session.index + 1) + ' de ' + session.positions.length;
    if (session.mode === 'tutorial') {
      setCaption('Tutorial jogável — faça o lance (não vale rating).');
      setMessage(position.lesson || 'Sua vez: faça o lance tático.');
    } else if (session.mode === 'daily') {
      setCaption(progress + ' do diário — ' + colorName.toLowerCase() +
        ' jogam: faça o lance tático.');
      setMessage(colorName + ' jogam. Bata o olho na fraqueza e faça o lance' +
        (session.clockStarted ? '.' : ' — o cronômetro começa no seu primeiro gesto, sem limite de tempo.'));
    } else {
      setCaption('Ciclo ' + session.cycleNumber + ' — ' + progress.toLowerCase() +
        ': ' + colorName.toLowerCase() + ' jogam.');
      setMessage(colorName + ' jogam. Faça o lance tático.');
    }
    // Posição quebrada no banco não pode travar o jogo: fecha como
    // revelada, com o id na tela p/ reportar pelo link de feedback.
    // Sem accumulateClock aqui: lastTickAt acabou de ser resetado
    // acima e o done é imediato (não houve resolução p/ cronometrar);
    // a espera pelo Próxima fica fora pelo done, como no revelar.
    if (!findLegalMove(state, position.solution[0])) {
      current.done = true;
      current.revealed = true;
      setMessage('⚠ Essa posição (' + position.id + ') veio quebrada no ' +
        'banco e foi pulada. Se puder, avise pelo link de feedback.');
      recordResult(false, false, true);
      session.reviewInfo[session.index] = {
        explanation: explanationText()
      };
      // A explicação carregada fica na tela nesta posição quebrada,
      // mas não vaza p/ a seguinte: a "anterior" dela é esta, que
      // não tem explicação própria.
      carriedExplanation = '';
    }
    updateTurnObjective();
    updateHud();
    updateActionButtons();
    updateFeedbackLink();
  }

  // O avanço AUTOMÁTICO (timer da celebração) pode refocar o
  // tabuleiro/Jogar de novo? Só se o foco já estava dentro de
  // #board, no body (sem foco) ou no Próxima escondido. Foco em
  // outro controle (EU SOU ESSE, contraste, aba, select, ajuda...)
  // é do jogador: o timer não toca. Avaliar ANTES de reconstruir o
  // tabuleiro — buildBoard remove a casa focada e o foco cairia no
  // body, fingindo que ninguém estava em outro controle.
  function autoAdvanceShouldRefocus() {
    var active = document.activeElement;
    if (!active || active === document.body) return true;
    var next = $('btnNext');
    if (next && active === next && next.hidden) return true;
    var board = $('board');
    var node = active;
    while (node) {
      if (node === board) return true;
      node = node.parentNode;
    }
    return false;
  }

  // autoAdvance=true só no timer da celebração; avanço manual (botão
  // Próxima) mantém o foco como antes: tabuleiro, ou Jogar de novo
  // no fim do conjunto.
  function advance(autoAdvance) {
    if (promotionPending) return;
    if (!session || session.finished || !current || !current.done ||
        session.reviewing) return;
    var refocus = !autoAdvance || autoAdvanceShouldRefocus();
    // "Tá pouco, sofre mais": falhou 3 seguidas e continuou jogando.
    if (session.pendingSuffer && session.mode !== 'tutorial') {
      session.pendingSuffer = false;
      unlockAchievement('ta-pouco');
    }
    session.index += 1;
    if (session.mode === 'tutorial') {
      if (session.index >= session.positions.length) session.index = 0;
      presentPosition();
      setCursor(cursorSq, refocus);
      return;
    }
    if (session.index >= session.positions.length) {
      finishSession(autoAdvance, refocus);
    } else {
      presentPosition();
      setCursor(cursorSq, refocus);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Navegação voltar/avançar entre posições do conjunto                 */
  /* ------------------------------------------------------------------ */

  // Revisão somente leitura de uma posição já apresentada: tabuleiro
  // na posição INICIAL dela, explicação/solução visível, dica/revelar
  // travados (pseudo-posição done+locked + reviewing), sem valer
  // rating e sem tocar resultados/tempo/save. Textos curtos (uma
  // linha) p/ não empurrar o tabuleiro p/ fora da primeira tela.
  function showReview() {
    var position = session.positions[session.viewIndex];
    if (!position) return;
    var state = stateFromPosition(position);
    current = {
      position: position,
      state: state,
      playerColor: state.turn,
      ply: 0,
      selected: null,
      lastMove: null,
      flash: null,
      history: [],
      failed: false,
      wrongCount: 0,
      hintLevel: 0,
      hintCost: false,
      revealed: true,
      hasRendered: true, // sem animação de entrada na revisão
      isDebut: false,
      legalMoveMade: true,
      ratingSettled: true, // revisão nunca liquida rating
      ratingDelta: null,
      ratingCapped: false,
      ratingFloorHit: false,
      done: true,
      locked: true,
      autoAdvancePending: false
    };
    // Lista de lances = solução inteira (a explicação já a traz).
    var walk = stateFromPosition(position);
    for (var i = 0; i < position.solution.length; i++) {
      var mv = findLegalMove(walk, position.solution[i]);
      if (!mv) break;
      current.history.push(moveNotation(walk, mv));
      walk = applyMove(walk, mv);
    }
    orientation = current.playerColor;
    buildBoard();
    var firstUci = String(position.solution[0] || '');
    cursorSq = squares[firstUci.slice(0, 2)] ? firstUci.slice(0, 2) : 'e4';
    renderBoard();
    renderMoveList();
    var info = session.reviewInfo[session.viewIndex];
    setMessage('Revisão ' + (session.viewIndex + 1) + '/' +
      session.positions.length + ' — não vale rating.');
    setExplanation(info && info.explanation
      ? info.explanation : explanationText());
    setCaption('Revisão — posição ' + (session.viewIndex + 1) + ' de ' +
      session.positions.length + ' (somente leitura).');
    updateTurnObjective();
    updateHud();
    updateActionButtons();
    updateFeedbackLink();
  }

  // Volta à fronteira restaurando a posição em andamento EXATAMENTE
  // como estava (estado, ply, erros, dica, histórico, rating
  // liquidado ou não, mensagem/explicação/cursor).
  function restoreFrontier() {
    current = session.frontierCurrent;
    var ui = session.frontierUi || {};
    session.reviewing = false;
    session.viewIndex = session.index;
    session.frontierCurrent = null;
    session.frontierUi = null;
    carriedExplanation = ui.carriedExplanation || '';
    if (!current) { presentPosition(); return; }
    orientation = current.playerColor;
    buildBoard();
    cursorSq = squares[ui.cursorSq] ? ui.cursorSq : cursorSq;
    renderBoard();
    renderMoveList();
    setMessage(ui.message || '');
    setExplanation(ui.explanation || '');
    if (ui.caption) setCaption(ui.caption);
    session.lastTickAt = nowMs(); // tempo de revisão não conta
    updateTurnObjective();
    updateHud();
    updateActionButtons();
    updateFeedbackLink();
  }

  function goPrevPosition() {
    if (!canGoPrev()) return;
    accumulateClock(nowMs()); // banca o tempo até aqui; revisão não conta
    if (!session.reviewing) {
      // Preserva a fronteira em andamento antes de sair dela.
      if (current) current.flash = null; // flash é transitório visual
      session.frontierCurrent = current;
      var msgEl = $('message');
      var expEl = $('explanation');
      var capEl = $('boardCaption');
      session.frontierUi = {
        message: msgEl ? msgEl.textContent : '',
        explanation: expEl ? expEl.textContent : '',
        caption: capEl ? capEl.textContent : '',
        carriedExplanation: carriedExplanation,
        cursorSq: cursorSq
      };
      carriedExplanation = '';
      session.reviewing = true;
      session.viewIndex = session.index - 1;
    } else {
      session.viewIndex -= 1;
    }
    showReview();
  }

  function goForwardPosition() {
    if (!canGoForward()) return;
    if (session.reviewing) {
      session.viewIndex += 1;
      if (session.viewIndex >= session.index) restoreFrontier();
      else showReview();
      return;
    }
    // Fronteira resolvida/revelada aguardando: avançar = Próxima.
    advance(false);
  }

  // Avanço automático ao resolver: celebração breve (mensagem/explicação
  // visíveis, classe solved-celebration no #board) e advance(true)
  // sozinho — próxima posição, resultado no fim do Diário/Ciclo
  // (finishSession via advance) ou próxima lição/loop do tutorial.
  // O foco só volta ao tabuleiro/Jogar de novo se já estava no
  // tabuleiro, no body ou no Próxima escondido (advance decide antes
  // de reconstruir o tabuleiro); outro controle focado fica intocado.
  // A explicação+rating da resolvida atravessa p/ a posição seguinte
  // rotulada "Posição anterior:" (carriedExplanation). O timer é
  // cancelável (later()/pendingTimers): trocar de sessão/modo chama
  // clearTimers() e ele não
  // dispara na sessão errada. As guardas de identidade cobrem o resto:
  // sessão/posição/índice trocados (ex.: avanço manual) ou avanço já
  // feito viram no-op sem tocar na celebração da posição nova, e
  // promoção pendente só adia (reagenda) em vez de avançar por baixo
  // do diálogo ou travar a posição.
  function scheduleAutoAdvance() {
    if (!session || session.finished || !current || !current.done ||
        current.autoAdvancePending || session.reviewing) return;
    current.autoAdvancePending = true;
    setSolvedCelebration(true);
    var scheduledSession = session;
    var scheduledCurrent = current;
    var scheduledIndex = session.index;
    var fire = function () {
      if (session !== scheduledSession || current !== scheduledCurrent ||
          !session || session.finished ||
          session.index !== scheduledIndex ||
          !current.done || !current.autoAdvancePending) return;
      if (promotionPending) {
        later(fire, SOLVED_CELEBRATION_MS);
        return;
      }
      current.autoAdvancePending = false;
      setSolvedCelebration(false);
      advance(true); // automático: sem roubar foco de outro controle
      // presentPosition()/finishSession() já atualizaram os botões;
      // repetir aqui é a rede de segurança: se advance() não saiu do
      // lugar, o Próxima reaparece em vez de a posição travar.
      updateActionButtons();
    };
    later(fire, SOLVED_CELEBRATION_MS);
  }

  /* ------------------------------------------------------------------ */
  /* Fazer o lance: validação contra a solução                           */
  /* ------------------------------------------------------------------ */

  function expectedUci() {
    if (!current) return null;
    var uci = current.position.solution[current.ply];
    return uci ? String(uci).toLowerCase() : null;
  }

  // O lance feito é o próximo lance do jogador na solução? (Promoção
  // sem letra no UCI da solução aceita qualquer peça escolhida.)
  function matchesExpected(move) {
    var expected = expectedUci();
    if (!expected) return false;
    if (move.from !== expected.slice(0, 2) || move.to !== expected.slice(2, 4)) {
      return false;
    }
    return expected.length < 5 || move.promotion === expected.charAt(4);
  }

  // Tentativa de lance do jogador. promotionChoice: 'q'|'r'|'b'|'n'|null.
  function attemptMove(from, to, promotionChoice) {
    if (!session || session.finished || !current || current.done ||
        current.locked || session.reviewing) {
      return;
    }
    // Diálogo de promoção aberto trava seleção/lance; a escolha dele
    // chega aqui já com promotionPending limpo (closePromotion).
    if (promotionPending && !promotionChoice) return;
    startClockIfNeeded();
    var state = current.state;
    var piece = state.board[from];
    if (!piece || piece.color !== current.playerColor) return;

    var candidates = legalMoves(state, current.playerColor).filter(function (m) {
      return m.from === from && m.to === to;
    });
    if (!candidates.length) {
      clearCarriedExplanation(); // tentativa de lance: 1º gesto limpa
      illegalFeedback(from, to);
      return;
    }
    var move = candidates[0];
    if (candidates.length > 1) {
      // Promoção: precisa escolher a peça (diálogo; padrão dama).
      if (!promotionChoice) {
        openPromotion(from, to);
        return;
      }
      move = candidates.filter(function (m) {
        return m.promotion === promotionChoice;
      })[0] || candidates.filter(function (m) {
        return m.promotion === 'q';
      })[0] || candidates[0];
    }

    // Tentativa de lance de verdade (promoção já escolhida, se havia
    // diálogo): aposenta a explicação da posição anterior.
    clearCarriedExplanation();
    // Lance legal (certo ou errado): marca a posição como vista.
    markSeenOnFirstLegalMove();
    if (matchesExpected(move)) {
      playPlayerMove(move);
    } else {
      wrongMove(move);
    }
  }

  // Lance ilegal: só feedback, sem punição nem marca de falha.
  function illegalFeedback(from, to) {
    playSound('wrong');
    var state = current.state;
    var piece = state.board[from];
    var target = state.board[to];
    var reason;
    if (target && target.color === current.playerColor) {
      reason = 'a casa ' + to + ' já tem uma peça sua (' +
        describePieceWithArticle(target) + ')';
    } else if (inCheck(state, current.playerColor)) {
      reason = 'seu rei está em xeque: o lance tem que resolver o xeque';
    } else {
      // Era pseudo-legal mas deixaria o rei em xeque? (pino!)
      var pseudo = pseudoMoves(state, current.playerColor).some(function (m) {
        return m.from === from && m.to === to;
      });
      reason = pseudo
        ? 'essa peça está cravada: sair daí deixa seu rei em xeque'
        : (piece ? pieceWithArticle(piece.type) + ' não se move assim' : 'lance impossível');
    }
    setMessage('🚫 Lance ilegal: ' + reason + '. Sem punição — tente outro lance.');
    current.flash = { sq: to, cls: 'wrong' };
    renderBoard();
    later(function () {
      if (current && current.flash && current.flash.sq === to) {
        current.flash = null;
        renderBoard();
      }
    }, 900);
  }

  // Lance legal, mas não é o da tática: marca a falha, explica o porquê
  // sem entregar a solução, e deixa tentar de novo da mesma posição.
  function wrongMove(move) {
    current.failed = true;
    current.wrongCount += 1;
    current.selected = null;
    playSound('wrong');
    // Primeiro erro liquida o rating NA HORA (toda apresentação que
    // vale rating, repetida também; não espera concluir e abandonar
    // depois não escapa). Não liquida duas vezes na apresentação.
    var wasSettled = current.ratingSettled;
    var delta = settleRating(current.position, false);
    var expected = findLegalMove(current.state, expectedUci());
    setMessage(wrongMoveReason(move, expected) +
      ' A posição ficou marcada como falhada — tente de novo' +
      (current.wrongCount >= 2 ? ', ou peça uma dica.' : '.') +
      (!wasSettled ? ratingNote(delta) : ''));
    current.flash = { sq: move.to, cls: 'wrong' };
    renderBoard();
    later(function () {
      if (current && current.flash && current.flash.sq === move.to) {
        current.flash = null;
        renderBoard();
      }
    }, 1200);
    updateActionButtons();
  }

  // Por que esse lance não resolve? Heurísticas sobre o lance feito x o
  // lance da solução + tema da posição, sem dizer qual é o lance certo.
  function wrongMoveReason(move, expected) {
    var state = current.state;
    var theme = String(current.position.theme || '');
    var themeLower = theme.toLowerCase();
    var afterMine = applyMove(state, move);
    var givesCheck = inCheck(afterMine, afterMine.turn);
    var mates = isMateAfter(state, move);

    if (expected && isMateAfter(state, expected) && !mates) {
      return givesCheck
        ? '✕ É xeque, mas não é mate: o rei ainda tem fuga. Procure o lance que fecha todas as saídas.'
        : '✕ Não é mate — e tinha mate na posição. O rei escapa desse jeito; procure o lance que fecha todas as fugas.';
    }
    if (expected && expected.capture &&
        (!move.capture || PIECE_VALUE[move.capture] < PIECE_VALUE[expected.capture])) {
      return '✕ Assim a peça fraca escapa: esse lance não ganha a peça que estava pendurada.';
    }
    if (move.capture && PIECE_VALUE[move.piece] > PIECE_VALUE[move.capture] &&
        isAttacked(afterMine.board, move.to, opp(move.color))) {
      return '✕ Essa captura perde material: a peça está defendida e a sua vale mais. Isca defendida não é fraqueza.';
    }
    if (expected && inCheck(applyMove(state, expected), opp(move.color)) && !givesCheck) {
      return '✕ Sem xeque ele respira, se defende e a tática morre. A fraqueza pedia pressão imediata.';
    }
    if (PIECE_VALUE[move.piece] >= 3 &&
        isAttacked(afterMine.board, move.to, opp(move.color)) &&
        !isAttacked(afterMine.board, move.to, move.color)) {
      return '✕ Esse lance deixa sua peça pendurada: ela cai de graça na resposta.';
    }
    if (themeLower.indexOf('garfo') !== -1) {
      return '✕ Não cria o garfo: ele foge com a peça e a fraqueza continua lá.';
    }
    if (themeLower.indexOf('cravad') !== -1 || themeLower.indexOf('pin') !== -1) {
      return '✕ Não explora a cravada: a peça cravada continua segurando a posição.';
    }
    if (themeLower.indexOf('espeto') !== -1 || themeLower.indexOf('skewer') !== -1) {
      return '✕ Não é o espeto: atrás da peça atacada tinha coisa maior escondida.';
    }
    if (themeLower.indexOf('mate') !== -1) {
      return '✕ Não é mate: o rei ainda escapa. Feche as fugas primeiro.';
    }
    return '✕ Não é esse: a fraqueza continua lá e ele escapa' +
      (theme ? ' (tema: ' + theme + ')' : '') + '.';
  }

  // Lance certo: aplica, registra, e ou fecha a tática ou agenda a
  // resposta do adversário (~450ms depois, com animação).
  function playPlayerMove(move) {
    var notation = moveNotation(current.state, move);
    current.state = applyMove(current.state, move);
    current.history.push(notation);
    current.ply += 1;
    current.selected = null;
    current.lastMove = move;
    current.flash = { sq: move.to, cls: 'correct' };
    renderBoardAnimated(move);
    renderMoveList();
    playSound('correct');
    updateTurnObjective(); // a vez passou p/ o adversário

    if (current.ply >= current.position.solution.length) {
      resolvePosition();
      return;
    }
    setMessage('✓ Isso! ' + notation + '. Ele responde…');
    current.locked = true;
    updateActionButtons(); // resposta do adversário: navegação travada
    later(function () {
      if (!current || current.done) return;
      var reply = findLegalMove(current.state, expectedUci());
      current.locked = false;
      if (!reply) {
        // Solução quebrada no meio: fecha com o que já foi jogado.
        resolvePosition();
        return;
      }
      var replyNotation = moveNotation(current.state, reply);
      current.state = applyMove(current.state, reply);
      current.history.push(replyNotation);
      current.ply += 1;
      current.lastMove = reply;
      current.flash = null;
      renderBoardAnimated(reply);
      renderMoveList();
      playSound('click');
      if (current.ply >= current.position.solution.length) {
        resolvePosition();
        return;
      }
      setMessage('Ele respondeu ' + replyNotation +
        '. Sua vez de novo: ache a continuação da tática.');
      updateTurnObjective(); // a vez voltou p/ o jogador
      updateActionButtons();
      setCursor(cursorSq, false);
    }, OPPONENT_DELAY_MS);
  }

  function solutionNotationLine() {
    // Reconstrói a solução inteira em notação, do início da posição.
    var state = stateFromPosition(current.position);
    var parts = [];
    var solution = current.position.solution;
    for (var i = 0; i < solution.length; i++) {
      var move = findLegalMove(state, solution[i]);
      if (!move) break;
      if (i % 2 === 0) parts.push((i / 2 + 1) + '.');
      parts.push(moveNotation(state, move));
      state = applyMove(state, move);
    }
    return parts.join(' ');
  }

  function explanationText() {
    var position = current.position;
    var text = '';
    if (position.theme) text += 'Tema: ' + position.theme + '. ';
    if (position.explanation) text += position.explanation + ' ';
    text += 'Solução: ' + solutionNotationLine() + '.';
    return text.trim();
  }

  // Registra o resultado da posição na sessão (uma vez só).
  function recordResult(clean, resolved, revealed) {
    session.results[session.index] = {
      clean: clean, resolved: resolved, revealed: revealed
    };
    if (clean) {
      session.cleanCount += 1;
      session.streak += 1;
      session.errorStreak = 0;
    } else {
      session.streak = 0;
      session.errorStreak += 1;
      if (session.errorStreak >= 3) session.pendingSuffer = true;
    }
    if (resolved) session.resolvedCount += 1;
    if (session.mode !== 'tutorial') {
      if (clean) save.stats.clean += 1;
      if (resolved) save.stats.resolved += 1;
      if (revealed) save.stats.revealed += 1;
    }
  }

  function checkSolveAchievements(clean, resolved) {
    if (session.mode === 'tutorial') return;
    if (clean) {
      unlockAchievement('bati-o-olho');
      var first = findLegalMove(
        stateFromPosition(current.position), current.position.solution[0]);
      if (first && first.piece === 'r') unlockAchievement('the-rook');
      var theme = String(current.position.theme || '').toLowerCase();
      if (theme.indexOf('mate') !== -1) unlockAchievement('rei-pelado');
      if (session.streak >= 5) unlockAchievement('sequencia-5');
    } else if (resolved && current.wrongCount > 0) {
      unlockAchievement('volta-por-cima');
    }
  }

  // Tática fechada pelo jogador: registra tudo, mostra a celebração
  // breve e avança sozinha (scheduleAutoAdvance) — sem botão Próxima.
  // done+locked travam lance/dica/revelar durante a pausa. O relógio
  // acumula ANTES do done: accumulateClock só conta com a posição
  // aberta, então inverter a ordem descartaria o rabo desde o último
  // tick de 250ms; com o done depois, a celebração não conta.
  function resolvePosition() {
    if (!session || session.finished || !current || current.done) return;
    var clean = !current.failed && !current.revealed && !current.hintCost;
    accumulateClock(nowMs());
    current.done = true;
    current.locked = true;
    current.ratingDelta = settleRating(current.position, clean);
    recordResult(clean, true, false);
    checkSolveAchievements(clean, true);
    playSound(clean ? 'correct' : 'click');
    var note = ratingNote(current.ratingDelta).trim();
    setMessage((clean
      ? '✓ Tática fechada, sem erro! '
      : '✓ Tática fechada — mas não conta como limpa (erro, dica forte ' +
        'ou revelar no caminho), então conta como falhada. ') + note);
    var explanation = explanationText();
    setExplanation(explanation);
    // Não some nos 900ms da celebração: atravessa p/ a posição
    // seguinte rotulada "Posição anterior:" (presentPosition), com a
    // variação de rating junto, até o primeiro gesto do jogador nela.
    carriedExplanation = explanation + (note ? ' ' + note : '');
    session.reviewInfo[session.index] = {
      explanation: carriedExplanation
    };
    updateTurnObjective();
    renderBoard();
    updateHud();
    updateFeedbackLink();
    persist();
    // Só depois de resultado/rating/save/conquistas registrados e da
    // mensagem/explicação na tela: agenda o avanço e esconde o Próxima.
    scheduleAutoAdvance();
    updateActionButtons();
  }

  // Dica: 1ª vez o texto da posição (grátis); 2ª vez seleciona a peça
  // certa e CUSTA o "limpa" (marca falhada p/ rating e recorde, sem
  // encerrar a posição). Avisa nas duas mensagens.
  function useHint() {
    if (!session || session.finished || !current || current.done ||
        current.locked || promotionPending || session.reviewing) return;
    clearCarriedExplanation(); // dica é 1º gesto: limpa a anterior
    startClockIfNeeded();
    current.hintLevel += 1;
    playSound('click');
    if (current.hintLevel === 1) {
      var hint = current.position.hint ||
        ('Olhe o tema: ' + (current.position.theme || 'ache a peça fraca') +
         '. Quem está pendurado, preso ou sobrecarregado?');
      setMessage('💡 Dica: ' + hint +
        ' (A dica forte, se pedir de novo, custa o "limpa" da posição.)');
    } else {
      var expected = findLegalMove(current.state, expectedUci());
      if (expected) {
        var wasSettled = current.ratingSettled;
        current.hintCost = true;
        current.failed = true; // não-limpa p/ recorde e rating
        var delta = settleRating(current.position, false);
        current.selected = expected.from;
        var piece = current.state.board[expected.from];
        setMessage('💡 Dica forte: o lance é com ' +
          (piece ? pieceWithArticle(piece.type) : 'a peça') + ' de ' +
          expected.from + ' (já selecionei). Agora ache a casa de destino. ' +
          '⚠ Essa dica custou o "limpa": a posição conta como falhada ' +
          'para rating e recorde, mas você continua jogando.' +
          (!wasSettled ? ratingNote(delta) : ''));
        renderBoard();
        updateActionButtons();
      }
    }
  }

  // Revelar: anima a solução restante lance a lance e conta como falha.
  function revealSolution() {
    if (!session || session.finished || !current || current.done ||
        current.locked || promotionPending || session.reviewing) return;
    clearCarriedExplanation(); // revelar é 1º gesto: limpa a anterior
    startClockIfNeeded();
    current.failed = true;
    current.revealed = true;
    current.locked = true;
    current.selected = null;
    playSound('wrong');
    // Revelar liquida o rating na hora, sem esperar a animação
    // terminar (e sem liquidar de novo no finishReveal).
    var wasSettled = current.ratingSettled;
    var delta = settleRating(current.position, false);
    setMessage('👁 Solução revelada — essa conta como falhada. Olha a sequência:' +
      (!wasSettled ? ratingNote(delta) : ''));
    updateActionButtons();
    var step = function () {
      if (!current) return;
      if (current.ply >= current.position.solution.length) {
        finishReveal();
        return;
      }
      var move = findLegalMove(current.state, expectedUci());
      if (!move) { finishReveal(); return; }
      current.history.push(moveNotation(current.state, move));
      current.state = applyMove(current.state, move);
      current.ply += 1;
      current.lastMove = move;
      current.flash = null;
      renderBoardAnimated(move);
      renderMoveList();
      playSound('click');
      updateTurnObjective();
      later(step, REVEAL_STEP_MS);
    };
    later(step, 350);
  }

  function finishReveal() {
    // Idem resolvePosition: acumula ANTES do done p/ não perder o
    // rabo desde o último tick de 250ms; o done depois pausa o
    // relógio, então a espera pelo Próxima não conta.
    accumulateClock(nowMs());
    current.done = true;
    current.locked = false;
    current.ratingDelta = settleRating(current.position, false);
    recordResult(false, false, true);
    var note = ratingNote(current.ratingDelta);
    setMessage('👁 Era essa a tática.' + note);
    var explanation = explanationText();
    setExplanation(explanation);
    // Igual ao resolver: fica visível rotulada na posição seguinte
    // (avanço manual pelo Próxima), com o rating, até o 1º gesto nela.
    carriedExplanation = explanation + (note.trim() ? ' ' + note.trim() : '');
    session.reviewInfo[session.index] = {
      explanation: carriedExplanation
    };
    updateTurnObjective();
    renderBoard();
    updateHud();
    updateActionButtons();
    updateFeedbackLink();
    persist();
    focusNextButton();
  }

  function focusNextButton() {
    var next = $('btnNext');
    if (next && !next.hidden) {
      try { next.focus({ preventScroll: true }); } catch (e) { next.focus(); }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Fim de sessão: diário e ciclo                                       */
  /* ------------------------------------------------------------------ */

  // autoAdvance/refocus vêm do advance() automático (decididos antes
  // de qualquer reconstrução): no fim automático, o Jogar de novo só
  // recebe foco se ele já estava no tabuleiro/body/Próxima escondido.
  // Fim manual (Próxima após revelar na última) foca como antes.
  function finishSession(autoAdvance, refocus) {
    if (!session || session.finished || session.mode === 'tutorial') return;
    setSolvedCelebration(false);
    // Só chega aqui via advance() com a última posição done, e o rabo
    // dela já foi acumulado em resolvePosition/finishReveal: este
    // accumulate não soma a celebração nem a espera pós-revelar
    // (counting exige !done), só fecha o lastTickAt.
    accumulateClock(nowMs());
    session.finished = true;
    session.reviewing = false;
    session.viewIndex = session.index;
    clearTimers();
    if (session.pendingSuffer) {
      session.pendingSuffer = false;
      unlockAchievement('ta-pouco');
    }
    if (session.mode === 'daily') finishDaily();
    else if (session.mode === 'cycle') finishCycle();
    // A explicação+rating da última posição fica visível junto do
    // resultado, já rotulada como anterior (a mensagem de fim
    // sobrescreve a de celebração, que trazia o rating).
    if (carriedExplanation) {
      setExplanation('Posição anterior: ' + carriedExplanation);
    }
    playSound('finish');
    updateHud();
    updateActionButtons();
    persist();
    var again = $('btnAgain');
    if (again && (!autoAdvance || refocus)) {
      try { again.focus({ preventScroll: true }); } catch (e) { again.focus(); }
    }
  }

  // Linha sem depender de cor: ✓ limpa · ◐ resolvida com erro · ✕ revelada.
  function marksLine(results, total) {
    var line = '';
    for (var i = 0; i < total; i++) {
      var r = results[i];
      line += !r ? '—' : r.clean ? '✓' : r.resolved ? '◐' : '✕';
    }
    return line;
  }

  var MARKS_LEGEND = '✓ limpa · ◐ resolvida com erro · ✕ revelada';

  function achievementsNote() {
    if (!session.newAchievements.length) return '';
    return '\n🏆 Conquista nova: ' + session.newAchievements.join(' · ');
  }

  function startDaily(dateStr) {
    var positions = dailyPositions(dateStr);
    if (!positions.length) {
      setMessage('Nenhuma posição carregada ainda. Tente de novo em instantes.');
      return;
    }
    var isReplay = !!save.dailyResults[dateStr];
    startSession('daily', positions, { dateStr: dateStr, isReplay: isReplay });
    if (isReplay) {
      setMessage('Rejogando ' + formatDayMonth(dateStr) +
        ' — vale treino: o resultado salvo do dia não muda, mas o ' +
        'rating vale a cada apresentação (ganho com teto por posição; ' +
        'errar derruba). Faça o lance tático.');
    }
    updateFeedbackLink();
  }

  function finishDaily() {
    var total = session.positions.length;
    var timeSec = Math.round(session.activeMs / 100) / 10;
    var isOfficial = !session.isReplay && session.dateStr === todayKey();

    if (isOfficial && total === DAILY_COUNT && session.cleanCount === total) {
      unlockAchievement('dez-de-dez');
    }
    markDayPlayed();

    var stored = save.dailyResults[session.dateStr];
    if (!stored) {
      stored = {
        date: session.dateStr,
        clean: session.cleanCount,
        resolved: session.resolvedCount,
        total: total,
        timeSec: timeSec,
        marks: marksLine(session.results, total),
        ratingAfter: Math.round(save.rating),
        completedAt: new Date().toISOString()
      };
      save.dailyResults[session.dateStr] = stored;
    }

    lastResultMode = 'daily';
    var shown = isOfficial ? stored : {
      clean: session.cleanCount, resolved: session.resolvedCount,
      total: total, timeSec: timeSec, marks: marksLine(session.results, total)
    };
    lastCopyText = 'Peão Fraco — Diário ' + formatDayMonth(session.dateStr) +
      (isOfficial ? '' : ' (treino)') + '\n' +
      shown.marks + ' ' + shown.clean + '/' + shown.total + ' limpas · ' +
      shown.resolved + ' resolvidas em ' + formatTime(shown.timeSec) + '\n' +
      MARKS_LEGEND + '\n' +
      'rating local: ' + Math.round(save.rating);

    var text = 'Diário de ' + formatDayMonth(session.dateStr) + ': ' +
      session.cleanCount + '/' + total + ' limpas, ' +
      session.resolvedCount + ' resolvidas em ' + formatTime(timeSec) +
      ' (sem limite de tempo — o cronômetro só registra).\n';
    if (session.isReplay) {
      text += 'Esse dia já estava feito (' + stored.clean + '/' + stored.total +
        ' limpas em ' + formatTime(stored.timeSec) +
        ') — o resultado salvo não mudou.\n';
    }
    text += '\n' + lastCopyText + achievementsNote() +
      '\n\nQuer mais? Comece um ciclo de ' + CYCLE_COUNT +
      ' posições na aba Ciclo, ou volte amanhã para o diário novo.';
    showResult(text);

    var again = $('btnAgain');
    if (again) again.textContent = 'Rejogar este dia (treino)';
    setMessage('Diário terminado: ' + session.cleanCount + '/' + total +
      ' limpas em ' + formatTime(timeSec) + '.');
    setCaption('Diário de ' + formatDayMonth(session.dateStr) + ' terminado.');
    renderDailyArchive(session.dateStr);
    updateDailyPanel();
    updateFeedbackLink();
  }

  function renderDailyArchive(selectedKey) {
    var select = $('dailyArchive');
    if (!select) return;
    var today = todayKey(); // America/Sao_Paulo
    var keep = selectedKey || select.value || today;
    select.innerHTML = '';
    for (var i = 0; i < DAILY_ARCHIVE_DAYS; i++) {
      var key = keyAddDays(today, -i);
      var opt = document.createElement('option');
      opt.value = key;
      opt.textContent = formatDateBR(key) +
        (i === 0 ? ' (hoje)' : '') +
        (save.dailyResults[key] ? ' ✓ feito' : '');
      select.appendChild(opt);
    }
    select.value = keep;
    if (select.value !== keep) select.value = today;
  }

  function updateDailyPanel() {
    var select = $('dailyArchive');
    var key = (select && select.value) || todayKey();
    var dateEl = $('dailyDate');
    if (dateEl) {
      dateEl.textContent = 'Diário de ' + formatDateBR(key) +
        (key === todayKey() ? ' (hoje)' : ' (arquivo)');
    }
    var statusEl = $('dailyStatus');
    if (statusEl) {
      var done = save.dailyResults[key];
      statusEl.textContent = (done
        ? '✓ Já feito: ' + done.clean + '/' + done.total + ' limpas, ' +
          done.resolved + ' resolvidas em ' + formatTime(done.timeSec) +
          '. Rejogar é treino e não muda o resultado salvo.'
        : 'Ainda não feito: ' + DAILY_COUNT + ' posições táticas, sem ' +
          'limite de tempo — faça o lance certo em cada uma.') +
        ' Dias jogados (acumulados): ' + save.daysPlayed + '.';
    }
  }

  function startCycle() {
    var cycleNumber = save.cycleHistory.length + 1;
    var positions = cyclePositions(cycleNumber);
    if (!positions.length) {
      setMessage('Nenhuma posição carregada ainda. Tente de novo em instantes.');
      return;
    }
    startSession('cycle', positions, { cycleNumber: cycleNumber });
    updateFeedbackLink();
  }

  function finishCycle() {
    var total = session.positions.length;
    var timeSec = Math.round(session.activeMs / 100) / 10;
    var recordMin = total === CYCLE_COUNT
      ? CYCLE_RECORD_MIN : Math.ceil(total * 0.9);
    // Recorde: tempo só vale com >= 27/30 LIMPAS — sem erro, sem
    // revelar e sem dica nível 2 (cleanCount já exclui os três).
    var qualifies = session.cleanCount >= recordMin;
    var firstCycle = save.cycleHistory.length ? save.cycleHistory[0] : null;

    var entry = {
      cycle: session.cycleNumber,
      clean: session.cleanCount,
      resolved: session.resolvedCount,
      total: total,
      timeSec: timeSec,
      date: todayKey(),
      qualifies: qualifies,
      completedAt: new Date().toISOString()
    };
    save.cycleHistory.push(entry);
    markDayPlayed();
    unlockAchievement('loop-fechado');
    if (firstCycle && timeSec <= firstCycle.timeSec / 2) {
      unlockAchievement('metade-do-tempo');
    }

    var isNewBest = false;
    if (qualifies && (!save.bestCycle || timeSec < save.bestCycle.timeSec)) {
      save.bestCycle = {
        timeSec: timeSec, clean: entry.clean, resolved: entry.resolved,
        total: total, cycle: entry.cycle, date: entry.date
      };
      isNewBest = true;
    }

    lastResultMode = 'cycle';
    lastCopyText = 'Peão Fraco — Ciclo ' + entry.cycle + '\n' +
      marksLine(session.results, total) + '\n' +
      entry.clean + '/' + total + ' limpas · ' + entry.resolved +
      ' resolvidas em ' + formatTime(timeSec) + '\n' +
      MARKS_LEGEND + '\n' +
      'rating local: ' + Math.round(save.rating);

    var text = 'Ciclo ' + entry.cycle + ' fechado: ' + entry.clean + '/' +
      total + ' limpas, ' + entry.resolved + ' resolvidas em ' +
      formatTime(timeSec) + ' de tempo ativo.\n';
    if (isNewBest) {
      text += '🏆 Novo recorde válido (≥' + recordMin + '/' + total +
        ' limpas, sem erro nem revelar)! A meta agora é baixar esse tempo no próximo ciclo.\n';
    } else if (qualifies) {
      text += 'Tempo válido para recorde (≥' + recordMin + '/' + total +
        '), mas seu melhor continua ' + formatTime(save.bestCycle.timeSec) +
        ' (ciclo ' + save.bestCycle.cycle + ').\n';
    } else {
      text += 'Para o tempo valer recorde precisa de pelo menos ' + recordMin +
        '/' + total + ' limpas (sem erro, sem revelar e sem dica forte) — o próximo ciclo é o mesmo conjunto.\n';
    }
    text += '\n' + lastCopyText + achievementsNote() +
      '\n\nQuer outro ciclo agora, ou prefere o diário de hoje? Você escolhe.';
    showResult(text);

    var again = $('btnAgain');
    if (again) again.textContent = 'Começar outro ciclo';
    setMessage('Ciclo ' + entry.cycle + ' terminado: ' + entry.resolved + '/' +
      total + ' resolvidas em ' + formatTime(timeSec) + '.');
    setCaption('Ciclo ' + entry.cycle + ' terminado.');
    renderCyclePanel();
    updateFeedbackLink();
  }

  function renderCyclePanel() {
    var info = $('cycleInfo');
    if (info) {
      var best = save.bestCycle;
      info.textContent = 'As mesmas ' + CYCLE_COUNT + ' posições táticas a ' +
        'cada ciclo, em ordem embaralhada: faça o lance certo em cada uma ' +
        '(errou, tenta de novo; revelar e dica forte custam o limpa). ' +
        'Ao fechar a tática, o jogo celebra rapidinho e avança sozinho ' +
        'para a próxima posição, sem botão de continuar; o botão ' +
        'Próxima posição só aparece depois de você revelar a solução. ' +
        'No fim do ciclo, aparece o resultado. ' +
        'O cronômetro mede o tempo ativo total e o recorde só vale com ≥' +
        CYCLE_RECORD_MIN + '/' + CYCLE_COUNT + ' limpas (sem erro nem revelar). ' +
        (best
          ? 'Melhor tempo válido: ' + formatTime(best.timeSec) + ' (ciclo ' +
            best.cycle + ', ' + best.clean + '/' + best.total +
            ' limpas). Meta: baixar esse tempo.'
          : 'Nenhum recorde válido ainda. Meta: fechar um ciclo com ≥' +
            CYCLE_RECORD_MIN + '/' + CYCLE_COUNT + ' limpas e depois ' +
            'baixar o próprio tempo.') +
        ' Ciclos completos: ' + save.cycleHistory.length + '.';
    }
    var list = $('cycleHistory');
    if (list) {
      list.innerHTML = '';
      if (!save.cycleHistory.length) {
        var empty = document.createElement('li');
        empty.textContent = 'Nenhum ciclo completo ainda.';
        list.appendChild(empty);
      }
      save.cycleHistory.slice().reverse().forEach(function (entry) {
        var li = document.createElement('li');
        var isBest = save.bestCycle && entry.cycle === save.bestCycle.cycle &&
          entry.timeSec === save.bestCycle.timeSec;
        li.className = isBest ? 'cycle-entry record' : 'cycle-entry';
        li.textContent = 'Ciclo ' + entry.cycle + ' — ' + entry.clean + '/' +
          entry.total + ' limpas, ' + entry.resolved + ' resolvidas em ' +
          formatTime(entry.timeSec) + ' (' + formatDateBR(entry.date) + ') ' +
          (isBest ? '★ recorde atual'
            : entry.qualifies ? '✓ tempo válido'
            : '✕ não vale recorde (<' + CYCLE_RECORD_MIN + ' limpas)');
        list.appendChild(li);
      });
    }
    drawCycleChart();
  }

  // Gráfico de tempos por ciclo, com acertos escritos sobre cada barra
  // (símbolo + número: nunca só cor).
  function drawCycleChart() {
    var canvas = $('cycleChart');
    if (!canvas || typeof canvas.getContext !== 'function') return;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    var width = canvas.clientWidth || 520;
    var height = canvas.clientHeight || 160;
    var dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    var highContrast = document.body.classList.contains('high-contrast');
    var ink = highContrast ? '#ffffff' : '#222222';
    var barOk = highContrast ? '#00e676' : '#2e9e4f';
    var barBad = highContrast ? '#ff5252' : '#b0b0b0';
    var barBest = highContrast ? '#ffff00' : '#e6a817';
    ctx.font = '12px sans-serif';
    ctx.fillStyle = ink;

    var history = save.cycleHistory;
    if (!history.length) {
      ctx.fillText('Complete um ciclo para ver o gráfico de tempos aqui.', 12, 24);
      canvas.setAttribute('aria-label', 'Gráfico de ciclos: nenhum ciclo completo ainda.');
      return;
    }

    var padL = 44, padR = 12, padT = 34, padB = 26;
    var plotW = Math.max(10, width - padL - padR);
    var plotH = Math.max(10, height - padT - padB);
    var maxTime = 0;
    history.forEach(function (e) { if (e.timeSec > maxTime) maxTime = e.timeSec; });
    maxTime = maxTime * 1.15 || 1;

    ctx.strokeStyle = ink;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, padT + plotH);
    ctx.lineTo(padL + plotW, padT + plotH);
    ctx.stroke();
    ctx.fillText(formatTime(maxTime / 1.15), 4, padT + 4);
    ctx.fillText('0:00', 4, padT + plotH);

    var slot = plotW / history.length;
    var barW = Math.max(3, Math.min(36, slot * 0.7));
    history.forEach(function (entry, i) {
      var h = (entry.timeSec / maxTime) * plotH;
      var x = padL + slot * i + (slot - barW) / 2;
      var y = padT + plotH - h;
      var isBest = save.bestCycle && entry.cycle === save.bestCycle.cycle &&
        entry.timeSec === save.bestCycle.timeSec;
      ctx.fillStyle = isBest ? barBest : entry.qualifies ? barOk : barBad;
      ctx.fillRect(x, y, barW, h);
      if (isBest) {
        ctx.strokeStyle = ink;
        ctx.strokeRect(x, y, barW, h);
      }
      ctx.fillStyle = ink;
      // Símbolo + limpas/total sobre a barra (sem depender de cor).
      var label = (isBest ? '★' : entry.qualifies ? '✓' : '✕') +
        entry.clean + '/' + entry.total;
      ctx.fillText(label, Math.max(padL, x + barW / 2 - 14), Math.max(10, y - 4));
      if (history.length <= 20 || i % Math.ceil(history.length / 20) === 0) {
        ctx.fillText(String(entry.cycle), x, padT + plotH + 16);
      }
    });
    ctx.fillText('tempo por ciclo — ★ recorde · ✓ vale · ✕ não vale (nº = limpas)', padL, 12);
    if (save.bestCycle) {
      var bestY = padT + plotH - (save.bestCycle.timeSec / maxTime) * plotH;
      ctx.strokeStyle = ink;
      if (typeof ctx.setLineDash === 'function') ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(padL, bestY);
      ctx.lineTo(padL + plotW, bestY);
      ctx.stroke();
      if (typeof ctx.setLineDash === 'function') ctx.setLineDash([]);
      ctx.fillStyle = ink;
      ctx.fillText('★ recorde: ' + formatTime(save.bestCycle.timeSec) +
        ' (ciclo ' + save.bestCycle.cycle + ')', padL + 4, Math.max(24, bestY - 4));
    }

    var last = history[history.length - 1];
    canvas.setAttribute('aria-label',
      'Gráfico de tempos de ' + history.length + ' ciclo(s). Último: ciclo ' +
      last.cycle + ', ' + last.clean + '/' + last.total +
      ' limpas em ' + formatTime(last.timeSec) + '.' +
      (save.bestCycle ? ' Recorde: ' + formatTime(save.bestCycle.timeSec) +
        ' no ciclo ' + save.bestCycle.cycle + '.' : ''));
  }

  function startTutorial() {
    startSession('tutorial', TUTORIAL_POSITIONS.slice(), {});
  }

  /* ------------------------------------------------------------------ */
  /* Copiar resultado / jogar de novo                                    */
  /* ------------------------------------------------------------------ */

  function copyResult() {
    if (!lastCopyText) {
      setMessage('Termine um diário ou ciclo para copiar o resultado.');
      return;
    }
    function done(ok) {
      setMessage(ok ? '✓ Resultado copiado. É só colar onde quiser.'
        : 'Não consegui copiar automaticamente — o texto está no painel de resultado.');
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(lastCopyText).then(
        function () { done(true); },
        function () { done(fallbackCopy(lastCopyText)); }
      );
    } else {
      done(fallbackCopy(lastCopyText));
    }
  }

  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'absolute';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand && document.execCommand('copy');
      document.body.removeChild(ta);
      return !!ok;
    } catch (e) {
      return false;
    }
  }

  function playAgain() {
    if (lastResultMode === 'daily' && session && session.dateStr) {
      startDaily(session.dateStr);
    } else if (lastResultMode === 'cycle') {
      startCycle();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Abas, tutorial, preferências, feedback                              */
  /* ------------------------------------------------------------------ */

  function selectTab(name) {
    var isDaily = name === 'daily';
    var tabDaily = $('tabDaily'), tabCycle = $('tabCycle');
    var panelDaily = $('panelDaily'), panelCycle = $('panelCycle');
    if (tabDaily) {
      tabDaily.setAttribute('aria-selected', isDaily ? 'true' : 'false');
      tabDaily.classList.toggle('active', isDaily);
    }
    if (tabCycle) {
      tabCycle.setAttribute('aria-selected', isDaily ? 'false' : 'true');
      tabCycle.classList.toggle('active', !isDaily);
    }
    if (panelDaily) {
      panelDaily.hidden = !isDaily;
      panelDaily.style.display = isDaily ? '' : 'none';
      panelDaily.classList.toggle('active', isDaily);
    }
    if (panelCycle) {
      panelCycle.hidden = isDaily;
      panelCycle.style.display = isDaily ? 'none' : '';
      panelCycle.classList.toggle('active', !isDaily);
    }
    if (!isDaily) drawCycleChart(); // canvas escondido tinha tamanho 0
  }

  // Cartão dispensável, NÃO modal: o jogo continua jogável atrás dele.
  function showTutorial(focusButton) {
    var tutorial = $('tutorial');
    if (!tutorial) return;
    tutorial.hidden = false;
    tutorial.style.display = '';
    tutorial.classList.add('open');
    tutorial.classList.add('dismissible');
    tutorial.removeAttribute('aria-modal');
    if (focusButton) {
      var btn = $('btnTutorialStart');
      if (btn) {
        try { btn.focus({ preventScroll: true }); } catch (e) { btn.focus(); }
      }
    }
  }

  function hideTutorial(saveFlag) {
    var tutorial = $('tutorial');
    if (!tutorial) return;
    tutorial.hidden = true;
    tutorial.style.display = 'none';
    tutorial.classList.remove('open');
    if (saveFlag) {
      save.settings.tutorialSeen = true;
      persist();
    }
    setCursor(cursorSq, true);
  }

  function tutorialOpen() {
    var tutorial = $('tutorial');
    return !!tutorial && !tutorial.hidden;
  }

  // O alvo está dentro do cartão do tutorial (ou é o botão de ajuda,
  // que abre o cartão — o clique dele não pode fechar na mesma hora)?
  function insideTutorialCard(target) {
    var node = target;
    while (node) {
      if (node.id === 'btnHelp') return true;
      if (node.classList && node.classList.contains &&
          node.classList.contains('tutorial-card')) return true;
      node = node.parentNode;
    }
    return false;
  }

  // Pular: fecha, marca visto e, se estava no tutorial jogável
  // automático, cai direto no Diário do dia.
  function skipTutorial() {
    var wasTutorial = !!session && session.mode === 'tutorial';
    hideTutorial(true);
    if (wasTutorial && dailyPositions(todayKey()).length) {
      selectTab('daily');
      startDaily(todayKey());
      setCursor(cursorSq, true);
    }
  }

  function applyContrast() {
    document.body.classList.toggle('high-contrast', save.settings.highContrast);
    var btn = $('btnContrast');
    if (btn) {
      btn.setAttribute('aria-pressed', save.settings.highContrast ? 'true' : 'false');
      btn.textContent = save.settings.highContrast
        ? 'Contraste alto: ligado' : 'Contraste alto: desligado';
    }
    renderBoard();
    drawCycleChart();
  }

  // EU SOU ESSE: marca as peças do jogador com selo VOCÊ + moldura.
  // Só aria-pressed/classe no botão — o texto dele é do HTML.
  function applyYouAreThis() {
    var btn = $('btnYouAreThis');
    if (btn) {
      btn.setAttribute('aria-pressed', save.settings.youAreThis ? 'true' : 'false');
      btn.classList.toggle('active', save.settings.youAreThis);
    }
    renderBoard();
  }

  // Feedback por issue pré-preenchida, com o id da posição atual.
  function updateFeedbackLink() {
    var link = $('feedbackLink');
    if (!link) return;
    var mode = session ? session.mode : 'tutorial';
    var modeLabel = mode === 'daily' ? 'diário' : mode === 'cycle' ? 'ciclo' : 'tutorial';
    var position = displayedPosition();
    var title = '[Feedback] Peão Fraco' +
      (position && position.id ? ' — posição ' + position.id : '');
    var body = 'O que aconteceu:\n\n' +
      'O que eu esperava:\n\n' +
      '---\nModo: ' + modeLabel +
      (position && position.id ? '\nPosição: ' + position.id : '') +
      (position && position.theme ? '\nTema: ' + position.theme : '') +
      '\nRating local: ' + Math.round(save.rating);
    link.href = 'https://github.com/vyg7ujk/peao-fraco/issues/new?title=' +
      encodeURIComponent(title) + '&body=' + encodeURIComponent(body);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }

  /* ------------------------------------------------------------------ */
  /* Diálogo de promoção (padrão: dama)                                  */
  /* ------------------------------------------------------------------ */

  function openPromotion(from, to) {
    var dialog = $('promotionDialog');
    if (!dialog) {
      attemptMove(from, to, 'q'); // sem diálogo no HTML: promove a dama
      return;
    }
    promotionPending = { from: from, to: to };
    // Desenha as peças na cor do jogador (SVG + nome, nunca só símbolo).
    var choices = dialog.querySelectorAll
      ? dialog.querySelectorAll('.promotion-choice') : [];
    Array.prototype.forEach.call(choices, function (btn) {
      var type = normalizeType(btn.getAttribute('data-piece'));
      btn.innerHTML = '<span class="piece" aria-hidden="true">' +
        pieceSvg(type, current.playerColor) + '</span> ' +
        PIECE_NAME[type].charAt(0).toUpperCase() + PIECE_NAME[type].slice(1);
      btn.setAttribute('aria-label',
        'Promover para ' + pieceWithArticle(type));
    });
    dialog.hidden = false;
    dialog.classList.add('open');
    updateActionButtons(); // trava Dica/Revelar/Próxima enquanto aberto
    setMessage('Promover o peão a…? Escolha com clique ou Tab + Enter ' +
      '(Esc = dama).');
    var first = choices[0];
    if (first) {
      try { first.focus({ preventScroll: true }); } catch (e) { first.focus(); }
    }
  }

  // Fecha o diálogo; choice null = cancelado sem lance (troca de sessão).
  // Ao fechar com escolha (inclusive Esc = dama), o foco volta ao
  // tabuleiro, na casa de destino da promoção.
  function closePromotion(choice) {
    var dialog = $('promotionDialog');
    if (dialog) {
      dialog.hidden = true;
      dialog.classList.remove('open');
    }
    var pending = promotionPending;
    promotionPending = null;
    updateActionButtons();
    if (pending && choice) {
      attemptMove(pending.from, pending.to, choice);
      updateActionButtons();
      setCursor(pending.to, true); // foco de volta ao tabuleiro
    }
  }

  function promotionOpen() {
    var dialog = $('promotionDialog');
    return !!dialog && !dialog.hidden && !!promotionPending;
  }

  /* ------------------------------------------------------------------ */
  /* Entrada: selecionar, clicar no destino, arrastar, teclado           */
  /* ------------------------------------------------------------------ */

  function canPlay() {
    return !!session && !session.finished && !!current &&
      !current.done && !current.locked && !promotionPending &&
      !session.reviewing;
  }

  function selectSquare(sq) {
    current.selected = sq;
    playSound('click');
    var piece = current.state.board[sq];
    setMessage((piece && PIECE_FEMININE[piece.type]
        ? 'Selecionada: ' : 'Selecionado: ') +
      describePieceWithArticle(piece) + ' em ' + sq +
      '. Agora clique na casa de destino (os destinos legais estão marcados).');
    renderBoard();
  }

  function clearSelection(message) {
    if (!current) return;
    current.selected = null;
    renderBoard();
    if (message) setMessage(message);
  }

  // Gesto "ativar casa" (clique, toque ou Enter): seleciona peça própria,
  // troca de seleção, ou faz o lance para a casa de destino.
  function activateSquare(sq) {
    if (!current) return;
    setCursor(sq, false);
    // Resolvida avança sozinha; revelada/quebrada, pelo botão Próxima.
    if (current.done) return;
    if (!canPlay()) return;
    startClockIfNeeded();
    var piece = current.state.board[sq];
    if (piece && piece.color === current.playerColor) {
      if (current.selected === sq) {
        clearSelection('Seleção cancelada. Selecione uma peça sua para fazer o lance.');
      } else {
        selectSquare(sq);
      }
      return;
    }
    if (current.selected) {
      var from = current.selected;
      attemptMove(from, sq, null);
      // Lance ilegal mantém a seleção (dá p/ corrigir o destino);
      // lance feito ou errado limpa dentro do próprio fluxo.
      if (current && !current.done && current.selected === from &&
          !promotionPending) {
        renderBoard();
      }
      return;
    }
    if (piece) {
      setMessage('Essa peça é do adversário. Selecione uma peça sua ' +
        '(' + (current.playerColor === 'w' ? 'brancas' : 'pretas') + ') para fazer o lance.');
      playSound('wrong');
    } else {
      setMessage('Casa vazia. Primeiro selecione uma peça sua.');
    }
  }

  function squareFromPoint(clientX, clientY) {
    var board = $('board');
    if (!board || !board.getBoundingClientRect) return null;
    var rect = board.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    var col = Math.floor((clientX - rect.left) / rect.width * 8);
    var row = Math.floor((clientY - rect.top) / rect.height * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    var file = orientation === 'w' ? col : 7 - col;
    var rank = orientation === 'w' ? 8 - row : row + 1;
    return FILES.charAt(file) + rank;
  }

  function onPointerDown(event) {
    var sq = event.currentTarget.getAttribute('data-sq');
    if (!sq || (event.button !== undefined && event.button !== 0)) return;
    setCursor(sq, false);
    if (!canPlay()) return;
    startClockIfNeeded();
    var piece = current.state.board[sq];
    if (piece && piece.color === current.playerColor) {
      // Começa um possível arrastar (e já seleciona a peça).
      if (current.selected !== sq) selectSquare(sq);
      drag = {
        from: sq, pointerId: event.pointerId,
        startX: event.clientX, startY: event.clientY, active: false
      };
      try { event.currentTarget.setPointerCapture(event.pointerId); }
      catch (e) { /* captura é opcional */ }
    } else if (current.selected) {
      // Clique direto na casa de destino.
      suppressClickUntil = nowMs() + 400;
      activateSquare(sq);
    } else {
      suppressClickUntil = nowMs() + 400;
      activateSquare(sq);
    }
  }

  // Contrato do CSS: .dragging vai na .piece (position:fixed, o CSS
  // centraliza com translate(-50%,-50%)); o JS posiciona SÓ com
  // left/top = clientX/clientY em px, sem transform inline (senão
  // sobrescreve a centragem). .drag-source vai na casa de origem.
  function clearDragVisuals(from) {
    var cell = squares[from];
    if (cell) {
      cell.classList.remove('drag-source');
      cell.classList.remove('dragging'); // legado: nunca na casa
      var pieceEl = cell.querySelector ? cell.querySelector('.piece') : null;
      if (pieceEl) {
        pieceEl.classList.remove('dragging');
        pieceEl.style.left = '';
        pieceEl.style.top = '';
        pieceEl.style.transform = '';
        pieceEl.style.zIndex = '';
        pieceEl.style.pointerEvents = '';
        if (pieceEl.style.removeProperty) {
          pieceEl.style.removeProperty('--drag-size');
        }
      }
    }
    // Se a peça arrastada foi substituída por um render no meio do
    // gesto, limpa também a referência guardada.
    if (drag && drag.pieceEl) {
      drag.pieceEl.classList.remove('dragging');
      drag.pieceEl.style.left = '';
      drag.pieceEl.style.top = '';
      drag.pieceEl.style.transform = '';
      drag.pieceEl.style.zIndex = '';
      drag.pieceEl.style.pointerEvents = '';
      if (drag.pieceEl.style.removeProperty) {
        drag.pieceEl.style.removeProperty('--drag-size');
      }
    }
  }

  function onPointerMove(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    var dx = event.clientX - drag.startX;
    var dy = event.clientY - drag.startY;
    if (!drag.active && Math.sqrt(dx * dx + dy * dy) < 6) return;
    drag.active = true;
    var cell = squares[drag.from];
    if (!cell) return;
    cell.classList.add('drag-source');
    var pieceEl = cell.querySelector ? cell.querySelector('.piece') : null;
    if (pieceEl) {
      drag.pieceEl = pieceEl;
      pieceEl.classList.add('dragging');
      // Tamanho da casa atual (o CSS usa --drag-size, padrão 88px).
      try {
        var rect = cell.getBoundingClientRect
          ? cell.getBoundingClientRect() : null;
        if (rect && rect.width && pieceEl.style.setProperty) {
          pieceEl.style.setProperty(
            '--drag-size', Math.round(rect.width * 0.86) + 'px');
        }
      } catch (e) { /* tamanho padrão do CSS serve */ }
      pieceEl.style.left = event.clientX + 'px';
      pieceEl.style.top = event.clientY + 'px';
      pieceEl.style.transform = ''; // centragem é do CSS, não inline
      pieceEl.style.pointerEvents = 'none';
    }
    var hover = squareFromPoint(event.clientX, event.clientY);
    if (hover) setCursor(hover, false);
  }

  function endDrag(event, cancelled) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    var wasActive = drag.active;
    var from = drag.from;
    clearDragVisuals(from); // limpa .dragging/.drag-source/left/top
    drag = null;
    suppressClickUntil = nowMs() + 400; // o clique nativo que vem depois
    if (cancelled) {
      renderBoard();
      return;
    }
    if (wasActive) {
      var target = squareFromPoint(event.clientX, event.clientY);
      renderBoard(); // redesenha sem resíduo do arrastar
      if (target && target !== from) {
        setCursor(target, false);
        attemptMove(from, target, null);
        if (current && !current.done && current.selected === from &&
            !promotionPending) {
          renderBoard();
        }
      }
      // Soltou na mesma casa/fora do tabuleiro: peça continua
      // selecionada p/ clicar depois; nenhum lance é feito.
    }
    // Sem arrastar foi só o clique de seleção (já tratado no pointerdown).
  }

  function onPointerUp(event) { endDrag(event, false); }
  function onPointerCancel(event) { endDrag(event, true); }

  // Clique nativo: normalmente já tratado pelos pointer events; só age
  // quando vem sem pointer (ex.: tecnologia assistiva disparando click).
  function onSquareClick(event) {
    if (nowMs() < suppressClickUntil) return;
    var sq = event.currentTarget.getAttribute('data-sq');
    if (sq) activateSquare(sq);
  }

  // Setas movem o cursor na tela (respeitando a orientação do tabuleiro).
  function moveCursorVisual(dCol, dRow) {
    var f = sqX(cursorSq);
    var r = Number(cursorSq.charAt(1));
    var col = orientation === 'w' ? f : 7 - f;
    var row = orientation === 'w' ? 8 - r : r - 1;
    col = Math.max(0, Math.min(7, col + dCol));
    row = Math.max(0, Math.min(7, row + dRow));
    var file = orientation === 'w' ? col : 7 - col;
    var rank = orientation === 'w' ? 8 - row : row + 1;
    setCursor(FILES.charAt(file) + rank, true);
  }

  function onKeyDown(event) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    // Diálogo de promoção: Esc = dama (documentado na mensagem);
    // Tab/Shift+Tab circula só entre as 4 escolhas (foco preso).
    if (promotionOpen()) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closePromotion('q');
      } else if (event.key === 'Tab') {
        event.preventDefault();
        var dialog = $('promotionDialog');
        var choices = dialog && dialog.querySelectorAll
          ? Array.prototype.slice.call(
              dialog.querySelectorAll('.promotion-choice'))
          : [];
        if (choices.length) {
          var idx = choices.indexOf(document.activeElement);
          var nextIdx = event.shiftKey
            ? (idx <= 0 ? choices.length - 1 : idx - 1)
            : (idx === -1 || idx >= choices.length - 1 ? 0 : idx + 1);
          try { choices[nextIdx].focus({ preventScroll: true }); }
          catch (e) { choices[nextIdx].focus(); }
        }
      }
      return; // resto do teclado não age atrás do diálogo
    }
    if (tutorialOpen() && event.key === 'Escape') {
      event.preventDefault();
      hideTutorial(true);
      return;
    }

    var target = event.target;
    var tag = target && target.tagName ? target.tagName.toLowerCase() : '';
    if (tag === 'select' || tag === 'input' || tag === 'textarea') return;
    var onSquare = !!(target && target.classList && target.classList.contains('square'));
    var onBoardOrBody = onSquare || target === document.body || target === $('board');
    if (!onBoardOrBody) return; // botões/abas mantêm o comportamento nativo

    var key = event.key;
    var lower = key.length === 1 ? key.toLowerCase() : key;
    var handled = true;

    if (key === 'ArrowUp' || lower === 'w') moveCursorVisual(0, -1);
    else if (key === 'ArrowDown' || lower === 's') moveCursorVisual(0, 1);
    else if (key === 'ArrowLeft' || lower === 'a') moveCursorVisual(-1, 0);
    else if (key === 'ArrowRight' || lower === 'd') moveCursorVisual(1, 0);
    else if (key === 'Enter' || key === ' ' || key === 'Spacebar') {
      if (!event.repeat) activateSquare(cursorSq);
    } else if (key === 'Escape') {
      if (current && current.selected) {
        clearSelection('Seleção cancelada. Selecione uma peça sua para fazer o lance.');
      } else {
        handled = false;
      }
    } else {
      handled = false;
    }
    if (handled) event.preventDefault();
  }

  // Espaço numa casa: o clique nativo do botão dispara no keyup e
  // duplicaria o gesto — preventDefault aqui mata esse segundo "clique".
  function onKeyUp(event) {
    if (event.key !== ' ' && event.key !== 'Spacebar') return;
    var target = event.target;
    if (target && target.classList && target.classList.contains('square')) {
      event.preventDefault();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Ligação dos controles + inicialização                               */
  /* ------------------------------------------------------------------ */

  function bindControls() {
    var btnSound = $('btnSound');
    if (btnSound) btnSound.addEventListener('click', function () {
      var audio = window.GameAudio;
      if (audio && typeof audio.toggle === 'function') {
        try { audio.toggle(); } catch (e) { /* ignora */ }
        save.settings.sound = soundEnabled();
      } else {
        save.settings.sound = !save.settings.sound;
      }
      persist();
      updateSoundButton();
      if (save.settings.sound) playSound('click');
    });

    var btnContrast = $('btnContrast');
    if (btnContrast) btnContrast.addEventListener('click', function () {
      save.settings.highContrast = !save.settings.highContrast;
      persist();
      applyContrast();
      playSound('click');
    });

    var btnYouAreThis = $('btnYouAreThis');
    if (btnYouAreThis) btnYouAreThis.addEventListener('click', function () {
      save.settings.youAreThis = !save.settings.youAreThis;
      persist();
      applyYouAreThis();
      playSound('click');
    });

    var btnHelp = $('btnHelp');
    if (btnHelp) btnHelp.addEventListener('click', function () {
      playSound('click');
      showTutorial(true);
    });

    var btnTutorialStart = $('btnTutorialStart');
    if (btnTutorialStart) btnTutorialStart.addEventListener('click', function () {
      playSound('click');
      hideTutorial(true);
      startTutorial(); // começa o tutorial jogável da lição 1
      setCursor(cursorSq, true);
    });

    var btnTutorialSkip = $('btnTutorialSkip');
    if (btnTutorialSkip) btnTutorialSkip.addEventListener('click', function () {
      playSound('click');
      skipTutorial();
    });

    var tutorial = $('tutorial');
    if (tutorial) tutorial.addEventListener('click', function (event) {
      if (event.target === tutorial) hideTutorial(true);
    });
    // Clique fora do cartão fecha (e marca visto). O overlay é
    // pointer-events:none no CSS, então o clique fora cai na página
    // e precisa ser ouvido no document.
    document.addEventListener('click', function (event) {
      if (!tutorialOpen()) return;
      if (insideTutorialCard(event.target)) return;
      hideTutorial(true);
    });

    var tabDaily = $('tabDaily');
    if (tabDaily) tabDaily.addEventListener('click', function () {
      playSound('click');
      selectTab('daily');
    });
    var tabCycle = $('tabCycle');
    if (tabCycle) tabCycle.addEventListener('click', function () {
      playSound('click');
      selectTab('cycle');
    });
    [tabDaily, tabCycle].forEach(function (tab) {
      if (!tab) return;
      tab.addEventListener('keydown', function (event) {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        var next = tab === tabDaily ? 'cycle' : 'daily';
        selectTab(next);
        var nextTab = next === 'daily' ? tabDaily : tabCycle;
        if (nextTab) nextTab.focus();
      });
    });

    var archive = $('dailyArchive');
    if (archive) archive.addEventListener('change', updateDailyPanel);

    var btnStartDaily = $('btnStartDaily');
    if (btnStartDaily) btnStartDaily.addEventListener('click', function () {
      playSound('click');
      var key = (archive && archive.value) || todayKey();
      startDaily(key);
      setCursor(cursorSq, true);
    });

    var btnStartCycle = $('btnStartCycle');
    if (btnStartCycle) btnStartCycle.addEventListener('click', function () {
      playSound('click');
      startCycle();
      setCursor(cursorSq, true);
    });

    var btnHint = $('btnHint');
    if (btnHint) btnHint.addEventListener('click', useHint);

    var btnReveal = $('btnReveal');
    if (btnReveal) btnReveal.addEventListener('click', revealSolution);

    var btnNext = $('btnNext');
    if (btnNext) btnNext.addEventListener('click', function () {
      playSound('click');
      advance();
    });

    // Voltar/avançar: botões de verdade (foco/Enter/Espaço nativos);
    // o onKeyDown global só age no tabuleiro/body, então setas/WASD
    // do tabuleiro e o teclado dos botões não se atropelam.
    var btnPrev = $('btnPrevPosition');
    if (btnPrev) btnPrev.addEventListener('click', function () {
      playSound('click');
      goPrevPosition();
    });
    var btnForward = $('btnForwardPosition');
    if (btnForward) btnForward.addEventListener('click', function () {
      playSound('click');
      goForwardPosition();
    });

    var dialog = $('promotionDialog');
    if (dialog) {
      var choices = dialog.querySelectorAll
        ? dialog.querySelectorAll('.promotion-choice') : [];
      Array.prototype.forEach.call(choices, function (btn) {
        btn.addEventListener('click', function () {
          playSound('click');
          closePromotion(normalizeType(btn.getAttribute('data-piece')));
        });
      });
      dialog.addEventListener('click', function (event) {
        if (event.target === dialog) closePromotion('q'); // fora = dama
      });
    }

    var btnCopy = $('btnCopyResult');
    if (btnCopy) btnCopy.addEventListener('click', copyResult);

    var btnAgain = $('btnAgain');
    if (btnAgain) btnAgain.addEventListener('click', function () {
      playSound('click');
      playAgain();
      setCursor(cursorSq, true);
    });

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    document.addEventListener('visibilitychange', function () {
      // Fecha o tempo ativo até aqui: aba oculta não conta.
      accumulateClock(nowMs());
      updateTimerDisplay();
    });
    window.addEventListener('resize', drawCycleChart);
  }

  function init() {
    bindControls();
    updateRatingDisplay(); // #ratingDelta começa em "—"
    updateActionButtons();
    checkRatingAchievements();
    renderAchievements();
    renderDailyArchive(todayKey());
    updateDailyPanel();
    renderCyclePanel();
    selectTab('daily');
    syncSoundFromSave();
    hideResult();
    // Preferências antes da primeira renderização da posição, para a
    // animação de entrada das peças ser a dessa renderização.
    applyContrast();
    applyYouAreThis();
    if (save.settings.tutorialSeen && dailyPositions(todayKey()).length) {
      // Quem já viu o tutorial NÃO reabre nele: cai no Diário do dia.
      hideTutorial(false);
      startDaily(todayKey());
    } else {
      // Primeira visita: tutorial jogável + cartão dispensável sobre
      // ele, sem modal bloqueando e sem roubar o foco.
      startTutorial();
      showTutorial(false);
    }
    updateFeedbackLink();
  }

  // API mínima p/ depuração/integração/testes (sem efeito no jogo).
  window.PEAO_GAME = {
    version: 2,
    cycleIds: function () {
      return cycleSet().map(function (pos) { return pos.id; });
    },
    tutorialIds: TUTORIAL_POSITIONS.map(function (pos) { return pos.id; }),
    getCopyText: function () { return lastCopyText; },
    startDaily: startDaily,
    startCycle: startCycle,
    startTutorial: startTutorial,
    getState: function () {
      if (!session) return null;
      var position = currentPosition();
      return {
        mode: session.mode,
        index: session.index,
        total: session.positions.length,
        cleanCount: session.cleanCount,
        resolvedCount: session.resolvedCount,
        finished: session.finished,
        positionId: position ? position.id : null,
        ply: current ? current.ply : null,
        done: current ? current.done : null,
        failed: current ? current.failed : null,
        hintLevel: current ? current.hintLevel : null,
        hintCost: current ? current.hintCost : null,
        isDebut: current ? current.isDebut : null,
        ratingSettled: current ? current.ratingSettled : null,
        ratingDelta: current ? current.ratingDelta : null,
        ratingCapped: current ? !!current.ratingCapped : null,
        rating: Math.round(save.rating),
        viewIndex: session.viewIndex,
        reviewing: !!session.reviewing,
        lastRatingDelta: lastRatingDelta,
        turn: current && current.state ? current.state.turn : null,
        objective: current ? objectiveText(current.position) : null,
        wrongCount: current ? current.wrongCount : null,
        history: current ? current.history.slice() : null,
        dateStr: session.dateStr,
        cycleNumber: session.cycleNumber
      };
    },
    getSave: function () { return JSON.parse(JSON.stringify(save)); },
    // Motor exposto p/ o validador/testes conferirem lances legais.
    _engine: {
      stateFromPosition: stateFromPosition,
      legalMoves: legalMoves,
      applyMove: applyMove,
      findLegalMove: findLegalMove,
      moveToUci: moveToUci,
      moveNotation: moveNotation,
      inCheck: inCheck,
      isAttacked: isAttacked
    },
    _test: {
      activateSquare: activateSquare,
      attemptMove: attemptMove,
      useHint: useHint,
      revealSolution: revealSolution,
      advance: advance,
      goPrevPosition: goPrevPosition,
      goForwardPosition: goForwardPosition,
      objectiveText: objectiveText,
      squareFromPoint: squareFromPoint,
      promotionOpen: promotionOpen,
      tutorialOpen: tutorialOpen,
      skipTutorial: skipTutorial
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
