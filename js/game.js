/*
 * Peão Fraco — lógica/integração + salvamento.
 *
 * Contrato com os outros módulos:
 *   window.PEAO_POSITIONS = [{ id, difficulty, theme,
 *                              pieces: [{ sq, type, color }],
 *                              weak, explanation }]
 *   window.PiecesSVG.svg(type, color, { highContrast }) -> string SVG
 *   window.GameAudio = { click, correct, wrong, finish, toggle, enabled }
 *
 * Decisões documentadas:
 *   - Diário: seed determinística da data (YYYY-MM-DD em America/Sao_Paulo)
 *     via hash FNV-1a + PRNG mulberry32 embaralhando as posições ordenadas
 *     por id; as 10 primeiras são o diário daquele dia (igual para todo
 *     mundo). O relógio de 60s mede só o tempo de DECISÃO acumulado
 *     (aguardando clique, aba visível); ler a explicação não custa tempo.
 *   - Ciclo: conjunto curado CYCLE_IDS (30 posições, 600–1800, todos os
 *     temas), embaralhado a cada ciclo com seed do número do ciclo — a
 *     meta é baixar o próprio tempo sem decorar a ordem. O cronômetro do
 *     ciclo mede o tempo ATIVO (só conta enquanto uma posição espera
 *     resposta; a pausa da explicação e a aba oculta não contam).
 *     Recorde só vale com >= 27/30 acertos.
 *   - Tutorial/demo: 3 posições dedicadas (tut-1..3) fora do banco; jogar
 *     o tutorial nunca marca posição como vista nem vaza o diário/ciclo.
 *   - EU SOU ESSE (#btnYouAreThis, separado do contraste): marca com
 *     "VOCÊ" + .you-are-this as peças do lado caçador (cor oposta à da
 *     peça fraca). O texto do botão nunca é sobrescrito pelo JS.
 *   - Rating local (desde 1000, Elo K=32 contra a difficulty) só muda na
 *     estreia de cada posição; tempo não entra na fórmula. Exemplo e
 *     rejogar um dia já feito nunca mudam o rating.
 *   - Clique em casa vazia é ignorado (não é erro), mas conta como o
 *     primeiro clique que dispara o relógio do diário.
 *   - Avançar após a explicação é sempre gesto do jogador (clique no
 *     tabuleiro, Enter ou Espaço), sem avanço automático cronometrado
 *     (DESIGN §7); enquanto aguarda, os relógios de decisão ficam pausados.
 *   - Conquistas só desbloqueiam nos modos diário/ciclo (não no exemplo).
 */
(function () {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* Constantes                                                          */
  /* ------------------------------------------------------------------ */

  var SAVE_KEY = 'peao-fraco-save-v1';
  var DAILY_COUNT = 10;
  var DAILY_SECONDS = 60;
  var DAILY_ARCHIVE_DAYS = 14;
  var CYCLE_COUNT = 30;
  var CYCLE_RECORD_MIN = 27; // acertos mínimos p/ o tempo valer recorde
  var RATING_START = 1000;
  var RATING_K = 32;
  var FILES = 'abcdefgh';

  // Conjunto curado do ciclo: 30 posições cobrindo 600–1800 e todos os
  // temas do banco (peão fraco, peça pendurada, rei exposto, peão isolado,
  // peça presa, peão atrasado, defensor sobrecarregado, defensor cravado),
  // incluindo torre fraca (pf-036, pf-039, pf-045, pf-046). A ORDEM é
  // embaralhada a cada ciclo (seed = número do ciclo).
  var CYCLE_IDS = [
    'pf-001', 'pf-002', 'pf-004', 'pf-007', 'pf-010', 'pf-012',
    'pf-014', 'pf-016', 'pf-018', 'pf-020', 'pf-022', 'pf-024',
    'pf-026', 'pf-027', 'pf-029', 'pf-031', 'pf-033', 'pf-036',
    'pf-039', 'pf-042', 'pf-045', 'pf-046', 'pf-049', 'pf-053',
    'pf-055', 'pf-057', 'pf-060', 'pf-062', 'pf-066', 'pf-072'
  ];

  // Tutorial jogável: 3 posições autorais simples, FORA de PEAO_POSITIONS
  // (não vazam o banco, não marcam vista, não valem rating/conquista).
  var TUTORIAL_POSITIONS = [
    {
      id: 'tut-1', difficulty: 600, theme: 'Tutorial — o olho',
      lesson: 'Tutorial 1 de 3 — o olho: uma peça está pendurada, atacada e sem defensor. Clique nela.',
      pieces: [
        { sq: 'g8', type: 'k', color: 'b' }, { sq: 'f7', type: 'p', color: 'b' },
        { sq: 'g7', type: 'p', color: 'b' }, { sq: 'h7', type: 'p', color: 'b' },
        { sq: 'd5', type: 'n', color: 'b' },
        { sq: 'g1', type: 'k', color: 'w' }, { sq: 'a5', type: 'q', color: 'w' },
        { sq: 'f2', type: 'p', color: 'w' }, { sq: 'g2', type: 'p', color: 'w' },
        { sq: 'h2', type: 'p', color: 'w' }
      ],
      weak: 'd5',
      explanation: 'O cavalo preto em d5 está atacado pela dama e ninguém defende: peça pendurada é a fraca.'
    },
    {
      id: 'tut-2', difficulty: 700, theme: 'Tutorial — a isca defendida',
      lesson: 'Tutorial 2 de 3 — nem tudo que está atacado é fraco: cuidado com a isca defendida.',
      pieces: [
        { sq: 'g8', type: 'k', color: 'b' }, { sq: 'b7', type: 'p', color: 'b' },
        { sq: 'd7', type: 'p', color: 'b' }, { sq: 'f7', type: 'p', color: 'b' },
        { sq: 'g7', type: 'p', color: 'b' }, { sq: 'c6', type: 'b', color: 'b' },
        { sq: 'h5', type: 'n', color: 'b' },
        { sq: 'g1', type: 'k', color: 'w' }, { sq: 'b5', type: 'p', color: 'w' },
        { sq: 'g4', type: 'p', color: 'w' }, { sq: 'f2', type: 'p', color: 'w' },
        { sq: 'h2', type: 'p', color: 'w' }
      ],
      weak: 'h5',
      bait: 'c6',
      baitMessage: 'Essa é a isca: o bispo em c6 está atacado, mas tem defensor (o peão em b7 cobre c6). ' +
        'Peça defendida não é a fraca — ache a fraca de verdade.',
      explanation: 'O cavalo preto em h5 está atacado pelo peão de g4 e sem defensor. ' +
        'O bispo em c6 era só a isca: tinha defensor.'
    },
    {
      id: 'tut-3', difficulty: 800, theme: 'Tutorial — o ritmo',
      lesson: 'Tutorial 3 de 3 — o ritmo: bata o olho, clique, siga. No diário são 10 posições em 60s de decisão (ler a explicação não conta).',
      pieces: [
        { sq: 'g8', type: 'k', color: 'b' }, { sq: 'a7', type: 'p', color: 'b' },
        { sq: 'b7', type: 'p', color: 'b' }, { sq: 'f7', type: 'p', color: 'b' },
        { sq: 'g7', type: 'p', color: 'b' }, { sq: 'h5', type: 'p', color: 'b' },
        { sq: 'e1', type: 'k', color: 'w' }, { sq: 'h1', type: 'r', color: 'w' },
        { sq: 'a2', type: 'p', color: 'w' }, { sq: 'b2', type: 'p', color: 'w' },
        { sq: 'e2', type: 'p', color: 'w' }, { sq: 'f2', type: 'p', color: 'w' },
        { sq: 'g2', type: 'p', color: 'w' }
      ],
      weak: 'h5',
      explanation: 'O peão preto avançado em h5 está na mira da torre e sem defensor. ' +
        'Ritmo é isso: olho, clique, próxima — sem travar numa posição só.'
    }
  ];

  var ACHIEVEMENTS = [
    { id: 'bati-o-olho', name: 'Bati o olho', desc: 'Primeiro acerto.' },
    { id: 'dez-de-dez', name: '10/10 sem sofrer', desc: 'Fechar o diário com 10/10.' },
    { id: 'ta-pouco', name: 'Tá pouco, sofre mais', desc: 'Errar 3 seguidas e continuar jogando.' },
    { id: 'the-rook', name: 'The rooooook!!!', desc: 'Acertar uma torre fraca.' },
    { id: 'rei-pelado', name: 'Rei pelado', desc: 'Acertar um rei fraco.' },
    { id: 'loop-fechado', name: 'Loop fechado', desc: 'Completar 1 ciclo inteiro.' },
    { id: 'metade-do-tempo', name: 'Metade do tempo', desc: 'Terminar um ciclo em até metade do tempo do primeiro.' },
    { id: 'rating-1200', name: 'Rating 1200', desc: 'Chegar a 1200 de rating local.' },
    { id: 'rating-1400', name: 'Rating 1400', desc: 'Chegar a 1400 de rating local.' }
  ];

  // Letras em português: Rei, Dama, Torre, Bispo, Cavalo, Peão.
  var PIECE_LETTER = { k: 'R', q: 'D', r: 'T', b: 'B', n: 'C', p: 'P' };
  var PIECE_NAME = {
    k: 'rei', q: 'dama', r: 'torre', b: 'bispo', n: 'cavalo', p: 'peão'
  };
  var PIECE_FEMININE = { q: true, r: true };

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

  // Soma dias a uma chave YYYY-MM-DD sem depender do fuso local.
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

  // Segundos -> "47,3s" (1 casa decimal, vírgula) p/ resultado copiável.
  function formatSecondsBR(sec) {
    var v = Math.round(Math.max(0, sec) * 10) / 10;
    return v.toFixed(1).replace('.', ',') + 's';
  }

  // Segundos -> "m:ss" (ex.: 187 -> "3:07").
  function formatTime(sec) {
    var total = Math.max(0, Math.round(sec));
    return Math.floor(total / 60) + ':' + pad2(total % 60);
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

  /* ------------------------------------------------------------------ */
  /* Salvamento (localStorage versionado)                                */
  /* ------------------------------------------------------------------ */

  function defaultSave() {
    return {
      version: 1,
      rating: RATING_START,
      seenIds: [],
      dailyResults: {},
      cycleHistory: [],
      bestCycle: null,
      achievements: {},
      settings: { sound: true, highContrast: false, tutorialSeen: false, youAreThis: false },
      daysPlayed: 0,        // dias distintos jogados, acumulados (nunca reseta)
      playedDates: []       // datas (YYYY-MM-DD) que compõem daysPlayed
    };
  }

  function loadSave() {
    var save = defaultSave();
    try {
      var raw = window.localStorage.getItem(SAVE_KEY);
      if (!raw) return save;
      var data = JSON.parse(raw);
      if (!data || typeof data !== 'object') return save;
      // version != 1 (antiga, futura ou ausente): migra só os campos
      // conhecidos e tipados abaixo e descarta o resto, sem quebrar.
      // save.version sai sempre 1 (defaultSave).
      if (typeof data.rating === 'number' && isFinite(data.rating)) {
        save.rating = Math.max(100, Math.round(data.rating)); // piso 100
      }
      if (Array.isArray(data.seenIds)) {
        save.seenIds = data.seenIds.filter(function (id) {
          return typeof id === 'string' || typeof id === 'number';
        }).map(String);
      }
      if (data.dailyResults && typeof data.dailyResults === 'object') save.dailyResults = data.dailyResults;
      if (Array.isArray(data.cycleHistory)) save.cycleHistory = data.cycleHistory;
      if (data.bestCycle && typeof data.bestCycle === 'object') save.bestCycle = data.bestCycle;
      if (data.achievements && typeof data.achievements === 'object') save.achievements = data.achievements;
      if (data.settings && typeof data.settings === 'object') {
        save.settings.sound = data.settings.sound !== false;
        save.settings.highContrast = data.settings.highContrast === true;
        save.settings.tutorialSeen = data.settings.tutorialSeen === true;
        save.settings.youAreThis = data.settings.youAreThis === true;
      }
      if (Array.isArray(data.playedDates)) save.playedDates = data.playedDates;
      save.daysPlayed = Math.max(
        typeof data.daysPlayed === 'number' ? data.daysPlayed : 0,
        save.playedDates.length
      );
    } catch (e) { /* localStorage indisponível: joga sem salvar */ }
    return save;
  }

  var save = loadSave();
  var seenIds = {};
  save.seenIds.forEach(function (id) { seenIds[String(id)] = true; });

  function persist() {
    save.seenIds = Object.keys(seenIds);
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
  /* Dados das posições / peças                                          */
  /* ------------------------------------------------------------------ */

  function allPositions() {
    var list = Array.isArray(window.PEAO_POSITIONS) ? window.PEAO_POSITIONS.slice() : [];
    list.sort(function (a, b) { return compareIds(a.id, b.id); });
    return list;
  }

  // Aceita 'k'/'K'/'king'/'rei' etc. e devolve a letra canônica k/q/r/b/n/p.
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
    return map[t] || t.charAt(0) || 'p';
  }

  function isWhite(color) {
    var c = String(color || '').toLowerCase();
    // 'w'/'b' = white/black (notação padrão); também aceita branco/preto.
    return c === 'w' || c === 'white' || c === 'branco' || c === 'branca';
  }

  function weakSquare(position) {
    if (!position) return null;
    var w = position.weak;
    if (w && typeof w === 'object') return w.sq || null;
    return w || null;
  }

  function pieceAt(position, sq) {
    if (!position || !Array.isArray(position.pieces)) return null;
    for (var i = 0; i < position.pieces.length; i++) {
      if (position.pieces[i].sq === sq) return position.pieces[i];
    }
    return null;
  }

  function describePiece(piece) {
    if (!piece) return 'peça';
    var type = normalizeType(piece.type);
    var colorWord = isWhite(piece.color)
      ? (PIECE_FEMININE[type] ? 'branca' : 'branco')
      : (PIECE_FEMININE[type] ? 'preta' : 'preto');
    return (PIECE_NAME[type] || 'peça') + ' ' + colorWord;
  }

  function dailyPositions(dateStr) {
    var rand = seededRandom('peao-fraco-diario:' + dateStr);
    return shuffled(allPositions(), rand).slice(0, DAILY_COUNT);
  }

  function cyclePositions(cycleNumber) {
    // Conjunto curado CYCLE_IDS, ordem embaralhada com seed do nº do ciclo.
    var byId = {};
    allPositions().forEach(function (pos) { byId[String(pos.id)] = pos; });
    var chosen = [];
    CYCLE_IDS.forEach(function (id) { if (byId[id]) chosen.push(byId[id]); });
    if (chosen.length < CYCLE_COUNT) {
      // Banco menor/diferente do esperado: completa sem repetir.
      allPositions().forEach(function (pos) {
        if (chosen.length < CYCLE_COUNT && CYCLE_IDS.indexOf(String(pos.id)) === -1) {
          chosen.push(pos);
        }
      });
    }
    var rand = seededRandom('peao-fraco-ciclo:' + (cycleNumber || 1));
    return shuffled(chosen.slice(0, CYCLE_COUNT), rand);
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
  /* Estado da sessão                                                    */
  /* ------------------------------------------------------------------ */

  var squares = {};        // sq -> elemento .square
  var cursorSq = 'e4';
  var session = null;      // sessão atual (demo/diário/ciclo)
  var tickInterval = null;
  var lastCopyText = '';
  var lastResultMode = null;

  function newSession(mode, positions, extra) {
    var s = {
      mode: mode,                 // 'demo' | 'daily' | 'cycle'
      positions: positions,
      index: 0,
      score: 0,
      answered: 0,
      results: [],                // true=✓ false=✕ null/undefined=— (sem resposta)
      streak: 0,
      errorStreak: 0,
      pendingSuffer: false,       // errou 3 seguidas; falta "continuar"
      locked: false,              // mostrando explicação, aguardando o gesto de avançar
      finished: false,
      clockStarted: false,        // diário: relógio após o 1º clique
      startedAt: 0,               // performance.now() do 1º clique (diário)
      activeMs: 0,                // ciclo: tempo ativo acumulado
      lastTickAt: 0,
      dateStr: null,              // diário: data jogada
      isReplay: false,            // diário já feito: não muda rating
      cycleNumber: 0,
      newAchievements: []
    };
    for (var i = 0; i < positions.length; i++) s.results.push(null);
    if (extra) {
      for (var k in extra) s[k] = extra[k];
    }
    return s;
  }

  function currentPosition() {
    if (!session || session.index >= session.positions.length) return null;
    return session.positions[session.index];
  }

  /* ------------------------------------------------------------------ */
  /* Tabuleiro                                                           */
  /* ------------------------------------------------------------------ */

  function buildBoard() {
    var board = $('board');
    if (!board) return;
    board.innerHTML = '';
    board.setAttribute('role', 'group');
    board.setAttribute('aria-label',
      'Tabuleiro. Clique numa peça ou use setas/WASD para mover o cursor e Enter/Espaço para confirmar.');
    squares = {};
    for (var rank = 8; rank >= 1; rank--) {
      for (var f = 0; f < 8; f++) {
        var sq = FILES.charAt(f) + rank;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'square ' + (((f + rank) % 2 === 0) ? 'dark' : 'light');
        btn.setAttribute('data-sq', sq);
        btn.tabIndex = sq === cursorSq ? 0 : -1; // roving tabindex
        btn.setAttribute('aria-label', sq + ', casa vazia');
        btn.addEventListener('click', onSquareClick);
        board.appendChild(btn);
        squares[sq] = btn;
      }
    }
  }

  function pieceHtml(piece, isYou) {
    var type = normalizeType(piece.type);
    var letter = PIECE_LETTER[type] || '?';
    var svg = '';
    try {
      if (window.PiecesSVG && typeof window.PiecesSVG.svg === 'function') {
        svg = window.PiecesSVG.svg(piece.type, piece.color, {
          highContrast: save.settings.highContrast
        }) || '';
      }
    } catch (e) { svg = ''; }
    return '<span class="piece' + (isYou ? ' you-are-this' : '') +
      '" aria-hidden="true">' + svg + '</span>' +
      '<span class="piece-label" aria-hidden="true">' + letter + '</span>';
  }

  // Lado caçador = cor oposta à da peça fraca da posição atual.
  function hunterIsWhite(position) {
    var weakPiece = position ? pieceAt(position, weakSquare(position)) : null;
    return weakPiece ? !isWhite(weakPiece.color) : null;
  }

  function isYouPiece(position, piece) {
    if (!save.settings.youAreThis) return false;
    var hunter = hunterIsWhite(position);
    return hunter !== null && isWhite(piece.color) === hunter;
  }

  // (Re)desenha só as peças, preservando as marcas da casa
  // (.correct/.wrong/.weak-reveal = ✓/✕ no CSS ::before) e o cursor.
  // Usado ao trocar contraste/EU SOU ESSE inclusive durante a pausa.
  function redrawPieces(position) {
    var sq;
    for (sq in squares) {
      squares[sq].classList.remove('you-are-this');
      squares[sq].innerHTML = '';
      squares[sq].setAttribute('aria-label', sq + ', casa vazia');
    }
    if (position && Array.isArray(position.pieces)) {
      position.pieces.forEach(function (piece) {
        var cell = squares[piece.sq];
        if (!cell) return;
        var you = isYouPiece(position, piece);
        cell.innerHTML = pieceHtml(piece, you);
        cell.setAttribute('aria-label', piece.sq + ', ' + describePiece(piece) +
          (you ? ', você' : ''));
      });
    }
  }

  function renderPosition(position) {
    var sq;
    for (sq in squares) {
      squares[sq].classList.remove('correct', 'wrong', 'weak-reveal', 'bait');
    }
    redrawPieces(position);
    updateCursor();
  }

  function updateCursor() {
    for (var sq in squares) {
      squares[sq].classList.toggle('cursor', sq === cursorSq);
      squares[sq].tabIndex = sq === cursorSq ? 0 : -1; // roving tabindex
    }
  }

  function setCursor(sq, focus) {
    if (!squares[sq]) return;
    cursorSq = sq;
    updateCursor();
    if (focus) {
      try { squares[sq].focus({ preventScroll: true }); }
      catch (e) { squares[sq].focus(); }
    }
  }

  // ✓/✕ vêm do CSS ::before de .correct/.wrong/.weak-reveal + texto em
  // #message — sem span.feedback-mark duplicado no DOM.

  /* ------------------------------------------------------------------ */
  /* HUD / mensagens                                                     */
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

  function setCaption(text) {
    var el = $('boardCaption');
    if (el) el.textContent = text;
  }

  function updateRatingDisplay() {
    // Contrato: o HTML já rotula ("Rating local (provisório):"); aqui vai
    // só o valor, sem duplicar a palavra Rating.
    var el = $('ratingValue');
    if (el) el.textContent = Math.round(save.rating);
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
      progressEl.textContent = session.mode === 'demo'
        ? 'Tutorial ' + Math.min(session.index + 1, session.positions.length) +
          ' de ' + session.positions.length
        : 'Posição ' + Math.min(session.index + 1, session.positions.length) +
          ' de ' + session.positions.length;
    }
    if (scoreEl) scoreEl.textContent = 'Acertos: ' + session.score;
    if (streakEl) streakEl.textContent = 'Sequência: ' + session.streak;
    updateTimerDisplay();
  }

  // Tempo de decisão acumulado (diário e ciclo): só conta aguardando
  // clique, com a aba visível. Explicação/pausa não custa tempo.
  function accumulateClock(now) {
    if (!session) return;
    var counting = !session.locked && !session.finished && !document.hidden &&
      (session.mode === 'cycle' ||
        (session.mode === 'daily' && session.clockStarted));
    if (counting) session.activeMs += Math.max(0, now - session.lastTickAt);
    session.lastTickAt = now;
  }

  function dailyElapsedSec() {
    if (!session || !session.clockStarted) return 0;
    return session.activeMs / 1000;
  }

  function updateTimerDisplay() {
    var el = $('hudTimer');
    if (!el || !session) return;
    if (session.mode === 'daily') {
      var remaining = Math.max(0, DAILY_SECONDS - dailyElapsedSec());
      el.textContent = formatTime(Math.ceil(remaining));
    } else if (session.mode === 'cycle') {
      el.textContent = formatTime(session.activeMs / 1000);
    } else {
      el.textContent = 'Livre';
    }
  }

  /* ------------------------------------------------------------------ */
  /* Rating + conquistas                                                 */
  /* ------------------------------------------------------------------ */

  // Elo K=32 contra a difficulty; só na estreia da posição. Tempo fora.
  function applyRating(position, correct) {
    // Replay não queima a estreia: só marca vista quem responde valendo.
    // (Timeout sem resposta nem chega aqui — posição sem resposta não marca.)
    if (session && session.mode === 'daily' && session.isReplay) return 0;
    var id = String(position.id);
    var firstTime = !seenIds[id];
    seenIds[id] = true;
    if (!firstTime) return 0;
    var difficulty = typeof position.difficulty === 'number' ? position.difficulty : 1000;
    var expected = 1 / (1 + Math.pow(10, (difficulty - save.rating) / 400));
    var delta = RATING_K * ((correct ? 1 : 0) - expected);
    save.rating = Math.max(100, Math.round(save.rating + delta)); // piso 100
    updateRatingDisplay();
    checkRatingAchievements();
    return delta;
  }

  function unlockAchievement(id) {
    if (save.achievements[id]) return false;
    save.achievements[id] = new Date().toISOString();
    var def = null;
    ACHIEVEMENTS.forEach(function (a) { if (a.id === id) def = a; });
    if (def && session && session.mode !== 'demo') session.newAchievements.push(def.name);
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

  function clearTimers() {
    if (tickInterval !== null) { clearInterval(tickInterval); tickInterval = null; }
  }

  function hideResult() {
    var panel = $('resultPanel');
    if (!panel) return;
    panel.hidden = true;
    panel.style.display = 'none';
    panel.classList.remove('visible');
  }

  function showResult(html) {
    var panel = $('resultPanel');
    var text = $('resultText');
    if (text) text.innerHTML = html;
    if (!panel) return;
    panel.hidden = false;
    panel.style.display = '';
    panel.classList.add('visible');
  }

  function startSession(mode, positions, extra) {
    clearTimers();
    hideResult();
    session = newSession(mode, positions, extra);
    if (mode === 'cycle') {
      session.lastTickAt = performance.now();
      tickInterval = setInterval(onTick, 100);
    } else if (mode === 'daily') {
      tickInterval = setInterval(onTick, 100);
    }
    presentPosition();
  }

  function presentPosition() {
    var position = currentPosition();
    if (!position) { finishSession(false); return; }
    session.locked = false;
    session.lastTickAt = performance.now();
    renderPosition(position);
    setExplanation('');
    if (session.mode === 'demo') {
      setCaption('Tutorial jogável — encontre a peça fraca (não vale rating).');
      setMessage(position.lesson ||
        'Bati o olho: clique na peça fraca. Quando quiser valer, comece o diário ou um ciclo.');
    } else if (session.mode === 'daily') {
      setCaption('Posição ' + (session.index + 1) + ' de ' + session.positions.length +
        ' — encontre a peça fraca.');
      setMessage(session.clockStarted
        ? 'Encontre a peça fraca.'
        : 'Encontre a peça fraca. O relógio de ' + DAILY_SECONDS +
        's de decisão começa no seu primeiro clique; ler a explicação não conta.');
    } else {
      setCaption('Ciclo ' + session.cycleNumber + ' — posição ' + (session.index + 1) +
        ' de ' + session.positions.length + ': encontre a peça fraca.');
      setMessage('Encontre a peça fraca.');
    }
    updateHud();
    updateFeedbackLink();
  }

  function onTick() {
    if (!session || session.finished) return;
    accumulateClock(performance.now());
    updateTimerDisplay();
    if (session.mode === 'daily' && session.clockStarted &&
        dailyElapsedSec() >= DAILY_SECONDS) {
      finishSession(true); // timeout só aguardando clique (pausa não conta)
    }
  }

  function startDailyClockIfNeeded() {
    if (session && session.mode === 'daily' && !session.clockStarted) {
      session.clockStarted = true;
      session.startedAt = performance.now();
      session.lastTickAt = session.startedAt;
      updateTimerDisplay();
    }
  }

  // Só é chamado pelo gesto do jogador (clique/Enter/Espaço com a
  // explicação na tela) — nunca por timer (DESIGN §7). Avançar da última
  // posição encerra o modo (demo volta ao início do tutorial).
  function advance() {
    if (!session || session.finished) return;
    session.index += 1;
    if (session.mode === 'demo') {
      if (session.index >= session.positions.length) session.index = 0;
      presentPosition();
      return;
    }
    if (session.index >= session.positions.length) {
      finishSession(false);
    } else {
      presentPosition();
    }
  }

  // Clique/tecla de confirmação numa casa.
  function answer(sq) {
    if (!session || session.finished) return;
    // Explicação na tela: este clique/Enter/Espaço é o gesto de avançar.
    // O gesto que respondeu não chega aqui de novo (um evento só, Espaço
    // tem o keyup neutralizado e tecla repetida é ignorada no keydown).
    if (session.locked) { advance(); return; }

    var position = currentPosition();
    if (!position) return;

    startDailyClockIfNeeded(); // 1º clique dispara o relógio do diário
    accumulateClock(performance.now()); // fecha o tempo de decisão até aqui

    var piece = pieceAt(position, sq);

    // Tutorial, isca defendida: clicar nela ensina e NÃO encerra a posição.
    if (piece && session.mode === 'demo' && position.bait === sq) {
      playSound('click');
      if (squares[sq]) squares[sq].classList.add('bait');
      setMessage(position.baitMessage ||
        'Essa tem defensor — ache a peça fraca de verdade.');
      return;
    }
    if (!piece) {
      // Casa vazia não conta como erro: só avisa.
      setMessage('Casa vazia não conta — clique numa peça.');
      return;
    }

    playSound('click');
    var weak = weakSquare(position);
    var correct = sq === weak;
    var weakPiece = pieceAt(position, weak);

    if (session.mode !== 'demo') {
      // "Tá pouco, sofre mais": errou 3 seguidas e continuou jogando.
      if (session.pendingSuffer) {
        session.pendingSuffer = false;
        unlockAchievement('ta-pouco');
      }
      session.results[session.index] = correct;
      session.answered += 1;
      applyRating(position, correct);
    }

    if (correct) {
      session.score += 1;
      session.streak += 1;
      session.errorStreak = 0;
      if (squares[sq]) squares[sq].classList.add('correct');
      playSound('correct');
      setMessage('✓ Acertou! A peça fraca era ' +
        (weakPiece ? describePiece(weakPiece) : 'a peça') + ' em ' + weak +
        '. Clique ou aperte Enter para a próxima.');
      if (session.mode !== 'demo') {
        unlockAchievement('bati-o-olho');
        var weakType = weakPiece ? normalizeType(weakPiece.type) : null;
        if (weakType === 'r') unlockAchievement('the-rook');
        if (weakType === 'k') unlockAchievement('rei-pelado');
      }
    } else {
      session.streak = 0;
      session.errorStreak += 1;
      if (session.errorStreak >= 3 && session.mode !== 'demo') {
        session.pendingSuffer = true;
      }
      if (squares[sq]) squares[sq].classList.add('wrong');
      if (weak && squares[weak]) squares[weak].classList.add('weak-reveal');
      playSound('wrong');
      setMessage('✕ Errou. A peça fraca era ' +
        (weakPiece ? describePiece(weakPiece) : 'a peça') + ' em ' + weak +
        '. Clique ou aperte Enter para a próxima.');
    }

    var explanation = '';
    if (position.theme) explanation += 'Tema: ' + position.theme + '. ';
    if (position.explanation) explanation += position.explanation;
    setExplanation(explanation.trim());
    updateHud();
    persist();

    // Fica aguardando o próximo gesto do jogador, sem timer: locked
    // pausa os relógios de decisão (accumulateClock não conta), então
    // ler a explicação nunca custa tempo, no diário nem no ciclo.
    session.locked = true;
    session.lastTickAt = performance.now();
  }

  function finishSession(timedOut) {
    if (!session || session.finished || session.mode === 'demo') return;
    session.finished = true;
    session.locked = true;
    clearTimers();
    if (session.pendingSuffer) {
      // Continuou até o fim mesmo após 3 erros seguidos.
      session.pendingSuffer = false;
      unlockAchievement('ta-pouco');
    }
    if (session.mode === 'daily') finishDaily(timedOut);
    else if (session.mode === 'cycle') finishCycle();
    playSound('finish');
    updateHud();
    persist();
    var again = $('btnAgain');
    if (again) {
      try { again.focus({ preventScroll: true }); } catch (e) { again.focus(); }
    }
  }

  // Linha sem depender de cor: ✓ acerto, ✕ erro, — sem resposta/timeout.
  function marksLine(results, total) {
    var line = '';
    for (var i = 0; i < total; i++) {
      line += results[i] === true ? '✓' : results[i] === false ? '✕' : '—';
    }
    return line;
  }

  function achievementsNote() {
    if (!session.newAchievements.length) return '';
    return '<p>🏆 Conquista nova: ' +
      escapeHtml(session.newAchievements.join(' · ')) + '</p>';
  }

  /* ------------------------------------------------------------------ */
  /* Modo Diário                                                         */
  /* ------------------------------------------------------------------ */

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
        ' — vale treino, mas o rating e o resultado salvo não mudam. ' +
        'O relógio começa no primeiro clique.');
    }
    updateFeedbackLink();
  }

  function finishDaily(timedOut) {
    var total = session.positions.length;
    // Sem resposta continua null (— no resultado) e NÃO marca vista:
    // timeout não queima a estreia das posições não respondidas.
    var timeSec = timedOut ? DAILY_SECONDS
      : Math.min(DAILY_SECONDS, Math.round(dailyElapsedSec() * 10) / 10);
    var score = session.score;
    var isOfficial = !session.isReplay && session.dateStr === todayKey();

    // "10/10 sem sofrer" só no diário oficial (não em replay/arquivo).
    if (isOfficial && total === DAILY_COUNT && score === total) {
      unlockAchievement('dez-de-dez');
    }
    markDayPlayed();

    var stored = save.dailyResults[session.dateStr];
    if (!stored) {
      stored = {
        date: session.dateStr,
        score: score,
        total: total,
        timeSec: timeSec,
        squares: session.results.slice(),
        ratingAfter: Math.round(save.rating),
        completedAt: new Date().toISOString()
      };
      save.dailyResults[session.dateStr] = stored;
    }

    // Copiável: oficial mostra o resultado que vale; replay/arquivo
    // mostra esta rodada marcada como (treino).
    lastResultMode = 'daily';
    var shown = isOfficial
      ? { squares: stored.squares, score: stored.score, total: stored.total, timeSec: stored.timeSec }
      : { squares: session.results, score: score, total: total, timeSec: timeSec };
    lastCopyText = 'Peão Fraco — ' + formatDayMonth(session.dateStr) +
      (isOfficial ? '' : ' (treino)') + '\n' +
      marksLine(shown.squares, shown.total) + ' ' + shown.score + '/' + shown.total +
      ' em ' + formatSecondsBR(shown.timeSec) + '\n' +
      'rating local: ' + Math.round(save.rating);

    var html = '<p><strong>' + (timedOut ? '⏰ Tempo esgotado! ' : '') +
      'Diário de ' + formatDayMonth(session.dateStr) + ': ' +
      score + '/' + total + ' em ' + formatSecondsBR(timeSec) + '.</strong></p>';
    if (session.isReplay) {
      html += '<p>Esse dia já estava feito (' + stored.score + '/' + stored.total +
        ' em ' + formatSecondsBR(stored.timeSec) +
        ') — o resultado salvo e o rating não mudaram.</p>';
    }
    html += '<pre>' + escapeHtml(lastCopyText) + '</pre>';
    html += achievementsNote();
    html += '<p>Quer mais? Comece um ciclo de ' + CYCLE_COUNT +
      ' posições na aba Ciclo, ou volte amanhã para o diário novo. Sem pressa e sem truque.</p>';
    showResult(html);

    var again = $('btnAgain');
    if (again) again.textContent = 'Rejogar este dia (sem mudar o rating)';
    setMessage('Diário terminado: ' + score + '/' + total + ' em ' +
      formatSecondsBR(timeSec) + '.');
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
        ? '✓ Já feito: ' + done.score + '/' + done.total + ' em ' +
          formatSecondsBR(done.timeSec) + '. Rejogar não muda o rating.'
        : 'Ainda não feito: ' + DAILY_COUNT + ' posições em ' + DAILY_SECONDS +
          's, o relógio começa no primeiro clique.') +
        ' Dias jogados (acumulados): ' + save.daysPlayed + '.';
    }
  }

  /* ------------------------------------------------------------------ */
  /* Modo Ciclo                                                          */
  /* ------------------------------------------------------------------ */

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
    var score = session.score;
    var timeSec = Math.round((session.activeMs / 1000) * 10) / 10;
    var recordMin = total === CYCLE_COUNT ? CYCLE_RECORD_MIN : Math.ceil(total * 0.9);
    var qualifies = score >= recordMin;
    var firstCycle = save.cycleHistory.length ? save.cycleHistory[0] : null;

    var entry = {
      cycle: session.cycleNumber,
      score: score,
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
        timeSec: timeSec, score: score, total: total,
        cycle: entry.cycle, date: entry.date
      };
      isNewBest = true;
    }

    lastResultMode = 'cycle';
    lastCopyText = 'Peão Fraco — Ciclo ' + entry.cycle + '\n' +
      marksLine(session.results, total) + ' ' + score + '/' + total +
      ' em ' + formatSecondsBR(timeSec) + '\n' +
      'rating local: ' + Math.round(save.rating);

    var html = '<p><strong>Ciclo ' + entry.cycle + ' fechado: ' + score + '/' + total +
      ' em ' + formatTime(timeSec) + ' de tempo ativo.</strong></p>';
    if (isNewBest) {
      html += '<p>🏆 Novo recorde válido (≥' + recordMin + '/' + total + ')! ' +
        'A meta agora é baixar esse tempo no próximo ciclo.</p>';
    } else if (qualifies) {
      html += '<p>Tempo válido para recorde (≥' + recordMin + '/' + total +
        '), mas seu melhor continua ' + formatTime(save.bestCycle.timeSec) +
        ' (ciclo ' + save.bestCycle.cycle + ').</p>';
    } else {
      html += '<p>Para o tempo valer recorde precisa de pelo menos ' + recordMin +
        '/' + total + ' acertos — faltou pouco, o próximo ciclo é o mesmo conjunto.</p>';
    }
    html += '<pre>' + escapeHtml(lastCopyText) + '</pre>';
    html += achievementsNote();
    html += '<p>Quer outro ciclo agora, ou prefere o diário de hoje? Você escolhe — nada aqui te prende.</p>';
    showResult(html);

    var again = $('btnAgain');
    if (again) again.textContent = 'Começar outro ciclo';
    setMessage('Ciclo ' + entry.cycle + ' terminado: ' + score + '/' + total +
      ' em ' + formatTime(timeSec) + '.');
    setCaption('Ciclo ' + entry.cycle + ' terminado.');
    renderCyclePanel();
    updateFeedbackLink();
  }

  function renderCyclePanel() {
    var info = $('cycleInfo');
    if (info) {
      var best = save.bestCycle;
      info.textContent = 'Conjunto curado de ' + CYCLE_COUNT +
        ' posições (dificuldade 600–1800, todos os temas), embaralhado a ' +
        'cada ciclo para você não decorar a ordem. Sem limite por posição: ' +
        'errou, vê a explicação e segue. Recorde só conta com ≥' + CYCLE_RECORD_MIN +
        '/' + CYCLE_COUNT + ' acertos. ' +
        (best
          ? 'Melhor tempo válido: ' + formatTime(best.timeSec) + ' (ciclo ' + best.cycle +
            ', ' + best.score + '/' + best.total + '). Meta: baixar esse tempo.'
          : 'Nenhum recorde válido ainda. Meta: fechar um ciclo com ≥' +
            CYCLE_RECORD_MIN + '/' + CYCLE_COUNT + ' e depois baixar o próprio tempo.') +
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
        li.textContent = 'Ciclo ' + entry.cycle + ' — ' + entry.score + '/' + entry.total +
          ' em ' + formatTime(entry.timeSec) + ' (' + formatDateBR(entry.date) + ') ' +
          (isBest ? '★ recorde atual'
            : entry.qualifies ? '✓ tempo válido'
            : '✕ não vale recorde (<' + CYCLE_RECORD_MIN + ')');
        list.appendChild(li);
      });
    }
    drawCycleChart();
  }

  function drawCycleChart() {
    var canvas = $('cycleChart');
    if (!canvas || typeof canvas.getContext !== 'function') return;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    var width = canvas.clientWidth || 640;
    var height = canvas.clientHeight || 220;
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

    // Eixos + rótulo do topo.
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
      // Símbolo sobre a barra: informação sem depender só da cor.
      ctx.fillText(isBest ? '★' : entry.qualifies ? '✓' : '✕',
        x + Math.max(0, barW / 2 - 4), Math.max(10, y - 4));
      // Rótulo do ciclo embaixo (espaça se houver muitos).
      if (history.length <= 20 || i % Math.ceil(history.length / 20) === 0) {
        ctx.fillText(String(entry.cycle), x, padT + plotH + 16);
      }
    });
    ctx.fillText('tempo por ciclo — ★ recorde · ✓ vale · ✕ não vale', padL, 12);
    if (save.bestCycle) {
      // Linha do recorde com o valor em texto.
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
      last.cycle + ', ' + last.score + '/' + last.total + ' em ' +
      formatTime(last.timeSec) + '.' +
      (save.bestCycle ? ' Recorde: ' + formatTime(save.bestCycle.timeSec) +
        ' no ciclo ' + save.bestCycle.cycle + '.' : ''));
  }

  /* ------------------------------------------------------------------ */
  /* Exemplo jogável (antes de iniciar um modo)                          */
  /* ------------------------------------------------------------------ */

  function startDemo() {
    // Tutorial jogável com as 3 posições dedicadas (tut-1..3) em loop:
    // não vaza o banco, não conta rating nem marca posição como vista.
    startSession('demo', TUTORIAL_POSITIONS.slice(), {});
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

  function applyContrast() {
    document.body.classList.toggle('high-contrast', save.settings.highContrast);
    var btn = $('btnContrast');
    if (btn) {
      btn.setAttribute('aria-pressed', save.settings.highContrast ? 'true' : 'false');
      btn.textContent = save.settings.highContrast
        ? 'Contraste alto: ligado' : 'Contraste alto: desligado';
    }
    // Redesenha na hora, inclusive durante a pausa, preservando ✓/✕.
    // Nunca toca no #btnYouAreThis (botão e rótulo separados).
    redrawPieces(currentPosition());
    drawCycleChart();
  }

  // EU SOU ESSE: só aria-pressed/classe — o texto do botão é do HTML e
  // nunca é sobrescrito aqui.
  function applyYouAreThis() {
    var btn = $('btnYouAreThis');
    if (btn) {
      btn.setAttribute('aria-pressed', save.settings.youAreThis ? 'true' : 'false');
      btn.classList.toggle('active', save.settings.youAreThis);
    }
    redrawPieces(currentPosition());
  }

  function updateFeedbackLink() {
    var link = $('feedbackLink');
    if (!link) return;
    var mode = session ? session.mode : 'demo';
    var modeLabel = mode === 'daily' ? 'diário' : mode === 'cycle' ? 'ciclo' : 'tutorial';
    var title = '[Feedback] Peão Fraco';
    var position = currentPosition();
    var body = 'O que aconteceu:\n\n' +
      'O que eu esperava:\n\n' +
      '---\nModo: ' + modeLabel +
      (position && position.id ? '\nPosição: ' + position.id : '') +
      '\nRating local: ' + Math.round(save.rating);
    link.href = 'https://github.com/vyg7ujk/peao-fraco/issues/new?title=' +
      encodeURIComponent(title) + '&body=' + encodeURIComponent(body);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }

  /* ------------------------------------------------------------------ */
  /* Entrada: mouse + teclado                                            */
  /* ------------------------------------------------------------------ */

  function onSquareClick(event) {
    var sq = event.currentTarget.getAttribute('data-sq');
    if (!sq) return;
    setCursor(sq, false);
    answer(sq);
  }

  function moveCursor(df, dr) {
    var f = FILES.indexOf(cursorSq.charAt(0));
    var r = Number(cursorSq.charAt(1));
    f = Math.max(0, Math.min(7, f + df));
    r = Math.max(1, Math.min(8, r + dr));
    setCursor(FILES.charAt(f) + r, true);
  }

  function onKeyDown(event) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    // Cartão do tutorial é dispensável e não bloqueia o jogo:
    // só o Escape fecha; o resto segue para o tabuleiro/controles.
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

    if (key === 'ArrowUp' || lower === 'w') moveCursor(0, 1);
    else if (key === 'ArrowDown' || lower === 's') moveCursor(0, -1);
    else if (key === 'ArrowLeft' || lower === 'a') moveCursor(-1, 0);
    else if (key === 'ArrowRight' || lower === 'd') moveCursor(1, 0);
    else if (key === 'Enter' || key === ' ' || key === 'Spacebar') {
      if (!event.repeat) answer(cursorSq);
    } else {
      handled = false;
    }
    if (handled) event.preventDefault();
  }

  // Espaço numa casa: o clique nativo do botão dispara no keyup e pularia
  // a explicação — preventDefault aqui mata esse segundo "clique".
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
      applyYouAreThis(); // remarcar já, preservando ✓/✕ da pausa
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
      startDemo(); // começa o tutorial jogável do tut-1
      setCursor(cursorSq, true);
    });

    var tutorial = $('tutorial');
    if (tutorial) tutorial.addEventListener('click', function (event) {
      if (event.target === tutorial) hideTutorial(true);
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
      // Fecha o tempo de decisão até aqui e recomeça daqui: aba oculta
      // não conta nem no diário nem no ciclo.
      accumulateClock(performance.now());
      if (session && session.mode === 'daily' && !document.hidden) onTick();
    });
    window.addEventListener('resize', drawCycleChart);
  }

  function init() {
    buildBoard();
    bindControls();
    updateRatingDisplay();
    checkRatingAchievements();
    renderAchievements();
    renderDailyArchive(todayKey());
    updateDailyPanel();
    renderCyclePanel();
    selectTab('daily');
    syncSoundFromSave();
    hideResult();
    startDemo();            // mecanismo visível: tutorial jogável ao abrir
    applyContrast();        // redesenha já com a preferência salva
    applyYouAreThis();      // idem p/ EU SOU ESSE (sem tocar no texto)
    updateFeedbackLink();
    // Primeira visita: cartão dispensável sobre o tutorial jogável,
    // sem modal bloqueando e sem roubar o foco.
    if (!save.settings.tutorialSeen) showTutorial(false);
    else hideTutorial(false);
  }

  // API mínima p/ depuração/integração (sem efeito no jogo).
  window.PEAO_GAME = {
    version: 1,
    cycleIds: CYCLE_IDS.slice(),
    tutorialIds: TUTORIAL_POSITIONS.map(function (pos) { return pos.id; }),
    getCopyText: function () { return lastCopyText; },
    startDaily: startDaily,
    startCycle: startCycle,
    getState: function () {
      if (!session) return null;
      var position = currentPosition();
      return {
        mode: session.mode,
        index: session.index,
        total: session.positions.length,
        score: session.score,
        finished: session.finished,
        positionId: position ? position.id : null,
        dateStr: session.dateStr,
        cycleNumber: session.cycleNumber
      };
    },
    getSave: function () { return JSON.parse(JSON.stringify(save)); }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
