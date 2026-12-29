/* Peao Fraco - pecas de xadrez em SVG desenhadas do zero para este projeto.
   Silhuetas originais (paths e circulos proprios), sem arte de terceiros. */
(function () {
  'use strict';

  var NAMES = {
    k: { w: 'Rei branco', b: 'Rei preto' },
    q: { w: 'Dama branca', b: 'Dama preta' },
    r: { w: 'Torre branca', b: 'Torre preta' },
    b: { w: 'Bispo branco', b: 'Bispo preto' },
    n: { w: 'Cavalo branco', b: 'Cavalo preto' },
    p: { w: 'Peão branco', b: 'Peão preto' }
  };

  function palette(color, highContrast) {
    if (highContrast) {
      return color === 'b'
        ? { fill: '#000000', stroke: '#ffffff', detail: '#ffffff', accent: '#ffffff' }
        : { fill: '#ffffff', stroke: '#000000', detail: '#000000', accent: '#000000' };
    }
    return color === 'b'
      ? { fill: '#2e2a38', stroke: '#f2e7cf', detail: '#f2e7cf', accent: '#e8b64c' }
      : { fill: '#faf3e3', stroke: '#26221f', detail: '#26221f', accent: '#c98f1b' };
  }

  /* Base comum a todas as pecas: pedestal trapezoidal com friso. */
  function base(c) {
    return '<path d="M26 76 L74 76 L78 88 L22 88 Z" fill="' + c.fill +
      '" stroke="' + c.stroke + '" stroke-width="3.5" stroke-linejoin="round"/>' +
      '<path d="M29 82 L71 82" fill="none" stroke="' + c.detail +
      '" stroke-width="2.4" stroke-linecap="round"/>';
  }

  function shape(d, c) {
    return '<path d="' + d + '" fill="' + c.fill + '" stroke="' + c.stroke +
      '" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>';
  }

  function ball(cx, cy, r, c) {
    return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + c.fill +
      '" stroke="' + c.stroke + '" stroke-width="3.2"/>';
  }

  function line(d, c, width) {
    return '<path d="' + d + '" fill="none" stroke="' + c.detail +
      '" stroke-width="' + (width || 2.6) + '" stroke-linecap="round"/>';
  }

  function dot(cx, cy, r, c, fill) {
    return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' +
      (fill || c.detail) + '"/>';
  }

  var DRAW = {
    p: function (c) {
      return shape('M42 51 C42 61 38 68 32 76 L68 76 C62 68 58 61 58 51 Z', c) +
        shape('M35 42 L65 42 L61 52 L39 52 Z', c) +
        ball(50, 28, 13.5, c) +
        line('M41 47 L59 47', c, 2.2) +
        base(c);
    },

    r: function (c) {
      return shape('M36 47 L64 47 L68 76 L32 76 Z', c) +
        shape('M29 38 L71 38 L69 48 L31 48 Z', c) +
        shape('M30 17 L39 17 L39 27 L46 27 L46 17 L54 17 L54 27 L61 27 L61 17 L70 17 L70 39 L30 39 Z', c) +
        shape('M45.5 56 L54.5 56 L54.5 67 L45.5 67 Z', c) +
        dot(50, 61.5, 2.2, c) +
        base(c);
    },

    n: function (c) {
      return shape(
          'M33 76 C35 66 37 59 40 53 L26 50 C21.5 49 20.5 43.5 24 40.5 ' +
          'L36 23 L41 10 L47 20 C57 22.5 65 31 68.5 43 C71 53 70.5 65 70 76 Z', c) +
        line('M55 28 C61.5 36 63.5 47 62.5 60', c) +
        line('M48.5 26.5 C54 34 56 44 55.5 56', c, 2.2) +
        line('M23 46.5 L34 47.5', c, 2.2) +
        dot(41.5, 33, 2.9, c) +
        dot(28.5, 43.5, 1.9, c) +
        base(c);
    },

    b: function (c) {
      return shape('M50 20 C62 28 68 40 66.5 53 C65.5 61.5 59 66 50 66 ' +
          'C41 66 34.5 61.5 33.5 53 C32 40 38 28 50 20 Z', c) +
        shape('M33 65 L67 65 L63 76 L37 76 Z', c) +
        ball(50, 13.5, 6, c) +
        line('M41.5 37.5 L58.5 52.5', c, 4.2) +
        line('M40 59 C45 62.5 55 62.5 60 59', c, 2.2) +
        base(c);
    },

    q: function (c) {
      return shape(
          'M26 76 C29 65 27 52 20 39 L31.5 50.5 L38 33 L44.5 48.5 L50 27 ' +
          'L55.5 48.5 L62 33 L68.5 50.5 L80 39 C73 52 71 65 74 76 Z', c) +
        ball(20, 32.5, 5.2, c) +
        ball(38, 26.5, 5.2, c) +
        ball(50, 20, 6, c) +
        ball(62, 26.5, 5.2, c) +
        ball(80, 32.5, 5.2, c) +
        line('M31 69 C41 73 59 73 69 69', c, 2.4) +
        dot(50, 60.5, 4, c, c.accent) +
        base(c);
    },

    k: function (c) {
      return shape(
          'M26 76 C28 61 30 48 34 37 C39.5 43 44.5 39.5 50 35.5 ' +
          'C55.5 39.5 60.5 43 66 37 C70 48 72 61 74 76 Z', c) +
        shape('M46 7 L54 7 L54 15 L62 15 L62 23 L54 23 L54 38 L46 38 L46 23 L38 23 L38 15 L46 15 Z', c) +
        line('M33 55 C42 60 58 60 67 55', c, 2.4) +
        '<path d="M50 62 L55.5 68.5 L50 75 L44.5 68.5 Z" fill="' + c.accent +
          '" stroke="' + c.stroke + '" stroke-width="2" stroke-linejoin="round"/>' +
        base(c);
    }
  };

  function svg(type, color, opts) {
    var t = DRAW[type] ? type : 'p';
    var col = color === 'b' ? 'b' : 'w';
    var highContrast = !!(opts && opts.highContrast);
    var name = NAMES[t][col];
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" ' +
      'width="100%" height="100%" preserveAspectRatio="xMidYMid meet" ' +
      'role="img" aria-label="' + name + '">' +
      '<title>' + name + '</title>' +
      DRAW[t](palette(col, highContrast)) +
      '</svg>';
  }

  window.PiecesSVG = { svg: svg };
})();
