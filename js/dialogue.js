/* ============================================================================
 * dialogue.js — the shared slim bottom "subtitle" bar used by BOTH acts.
 *
 * UI RULE (from the brief): narration/dialogue/formulas live ONLY in a slim
 * bar fixed to the bottom of the screen. It never covers more than ~12-15%
 * of the viewport, so the mall / scanner / field-line animation is always
 * fully visible above it. No modals, no sidebars, no big formula cards.
 *
 * This module owns that bar and exposes a tiny API the acts drive:
 *   Dialogue.show(speaker, text, opts)
 *   Dialogue.onNext(callback)   // when the "continue" control is used
 *   Dialogue.setPrompt(text)    // small "click to continue" hint
 * ==========================================================================*/
(function (global) {
  'use strict';

  var el = {};
  var nextCb = null;

  function build() {
    el.bar      = document.getElementById('dialogue-bar');
    el.speaker  = document.getElementById('dlg-speaker');
    el.text     = document.getElementById('dlg-text');
    el.next     = document.getElementById('dlg-next');
    el.prompt   = document.getElementById('click-prompt');

    // The continue control. Also allow Enter / Space for keyboard-friendly demo.
    el.next.addEventListener('click', fire);
    document.addEventListener('keydown', function (e) {
      if ((e.key === 'Enter' || e.key === ' ') && el.next.classList.contains('visible')) {
        e.preventDefault(); fire();
      }
    });
  }

  function fire() {
    if (nextCb) { var f = nextCb; nextCb = null; hideNext(); f(); }
  }

  // Show a line. speaker can be '' for pure narration.
  // opts.formula = true renders the text in a formula style (still in-bar).
  // opts.color tints the speaker name (Player vs Guard).
  function show(speaker, text, opts) {
    opts = opts || {};
    // Clear any stale "click to continue" prompt from a previous beat.
    // Beats that still want a prompt call setPrompt(...) AFTER show().
    el.prompt.classList.remove('visible');
    el.bar.classList.add('visible');
    if (speaker) {
      el.speaker.textContent = speaker;
      el.speaker.style.display = 'inline-block';
      el.speaker.style.color = opts.color || '#7fd4ff';
    } else {
      el.speaker.style.display = 'none';
    }
    el.text.classList.toggle('formula', !!opts.formula);
    el.text.innerHTML = text; // text is author-controlled (our scripts), safe
  }

  function showNext(callback, label) {
    nextCb = callback;
    el.next.textContent = label || 'Next ▸';
    el.next.classList.add('visible');
  }
  function hideNext() { el.next.classList.remove('visible'); }

  function onNext(cb, label) { showNext(cb, label); }

  function hide() { el.bar.classList.remove('visible'); }

  function setPrompt(text) {
    if (!text) { el.prompt.classList.remove('visible'); el.prompt.textContent = ''; return; }
    el.prompt.textContent = text;
    el.prompt.classList.add('visible');
  }

  global.Dialogue = {
    build: build,
    show: show,
    onNext: onNext,
    hideNext: hideNext,
    hide: hide,
    setPrompt: setPrompt
  };
})(window);
