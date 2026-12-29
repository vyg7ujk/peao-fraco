/* Peao Fraco - sons sintetizados originais via WebAudio, sem arquivos externos.
   O AudioContext so e criado apos um gesto do usuario (primeira chamada a um
   som, que na pratica vem de um clique/toque), nunca no carregamento. */
(function () {
  'use strict';

  var ctx = null;
  var master = null;

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended' && ctx.resume) {
        ctx.resume();
      }
      return ctx;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) {
      return null;
    }
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.14; /* volume baixo */
      master.connect(ctx.destination);
    } catch (e) {
      ctx = null;
      master = null;
      return null;
    }
    return ctx;
  }

  /* Uma nota com envelope suave (ataque curto, decaimento exponencial). */
  function tone(freq, delay, duration, type, peak) {
    if (!GameAudio.enabled) {
      return;
    }
    var ac = ensureContext();
    if (!ac || !master) {
      return;
    }
    try {
      var start = ac.currentTime + (delay || 0);
      var osc = ac.createOscillator();
      var gain = ac.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peak || 0.6, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain);
      gain.connect(master);
      osc.start(start);
      osc.stop(start + duration + 0.05);
    } catch (e) {
      /* Sem audio, sem quebra: o jogo continua em silencio. */
    }
  }

  var GameAudio = {
    enabled: true,

    click: function () {
      tone(540, 0, 0.07, 'triangle', 0.35);
    },

    correct: function () {
      tone(523.25, 0, 0.16, 'sine', 0.55);    /* Do5 */
      tone(659.25, 0.09, 0.16, 'sine', 0.55); /* Mi5 */
      tone(783.99, 0.18, 0.24, 'sine', 0.6);  /* Sol5 */
    },

    wrong: function () {
      tone(196, 0, 0.16, 'triangle', 0.5);    /* Sol3 */
      tone(146.83, 0.1, 0.22, 'triangle', 0.5); /* Re3 */
    },

    finish: function () {
      tone(523.25, 0, 0.2, 'triangle', 0.6);    /* Do5 */
      tone(659.25, 0.14, 0.2, 'triangle', 0.6); /* Mi5 */
      tone(1046.5, 0.28, 0.42, 'triangle', 0.65); /* Do6 */
    },

    toggle: function () {
      GameAudio.enabled = !GameAudio.enabled;
      return GameAudio.enabled;
    }
  };

  window.GameAudio = GameAudio;
})();
