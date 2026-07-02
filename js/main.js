/* ============================================================================
 * main.js — the orchestrator: state, audio beep, and the Act 1 -> Act 2
 * hand-off. Vanilla JS; no framework.
 * ==========================================================================*/
(function (global) {
  'use strict';
  global.SIM = global.SIM || {};

  // ---- Web Audio "beep" (Ch 7 idea: the detector is driven by AC; here we
  // synthesise the alert tone with an oscillator — NO external audio file). ---
  var audioCtx = null;
  function ensureAudio() {
    if (!audioCtx) {
      try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); }
      catch (e) { audioCtx = null; }
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }
  // Two short square-wave chirps — the classic metal-detector "bee-beep".
  SIM.beep = function () {
    var ctx = ensureAudio(); if (!ctx) return;
    [0, 0.18].forEach(function (offset, i) {
      var t0 = ctx.currentTime + offset;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(i === 0 ? 880 : 1180, t0); // A5 then ~D6
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.22, t0 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.14);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(t0); osc.stop(t0 + 0.15);
    });
  };
  // A soft "power-up" sweep used when Act 2 energises the coil.
  SIM.hum = function () {
    var ctx = ensureAudio(); if (!ctx) return;
    var t0 = ctx.currentTime;
    var osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(180, t0);
    osc.frequency.exponentialRampToValueAtTime(420, t0 + 0.6);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.12, t0 + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.9);
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start(t0); osc.stop(t0 + 0.95);
  };

  // ---- DOM helpers ----------------------------------------------------------
  function $(id) { return document.getElementById(id); }
  function setActive(sceneId) {
    ['act1', 'act2'].forEach(function (a) {
      $(a).classList.toggle('active', a === sceneId);
    });
  }
  function badge(text) {
    var b = $('act-badge');
    if (!text) { b.classList.remove('visible'); return; }
    b.textContent = text; b.classList.add('visible');
  }

  // ---- Boot -----------------------------------------------------------------
  function boot() {
    Dialogue.build();
    SIM.Act1.build();

    $('start-btn').addEventListener('click', function () {
      ensureAudio(); // must create audio inside a user gesture
      $('overlay').classList.add('hidden');
      setActive('act1');
      badge('Act 1 · Detection');
      SIM.Act1.start(goToAct2);
    });
  }

  // ---- Act 1 -> Act 2 hand-off ---------------------------------------------
  function goToAct2() {
    Dialogue.setPrompt('');   // make sure no Act-1 prompt lingers into Act 2
    var fader = $('fader');
    fader.classList.add('on'); // fade to black
    setTimeout(function () {
      SIM.Act1.stop();
      setActive('act2');
      badge('Act 2 · How it works');
      // Lazy-load Three.js only now (Act 1 needs no external libraries).
      global.__loadThree(function (ok) {
        if (!ok) {
          Dialogue.show('', '<b style="color:#ff9a9a">Three.js could not load.</b> ' +
            'Connect to the internet, or place three.min.js in the /vendor folder (see README).');
          fader.classList.remove('on');
          return;
        }
        SIM.hum();
        SIM.Act2.init(function () {
          fader.classList.remove('on'); // reveal Act 2
        });
      });
    }, 750);
  }

  document.addEventListener('DOMContentLoaded', boot);
})(window);
