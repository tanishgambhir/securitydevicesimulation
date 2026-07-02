/* ============================================================================
 * tween.js — a tiny, dependency-free animation/timeline engine.
 *
 * WHY THIS EXISTS (viva point):
 *   Act 1 must run even if the exam room has NO internet and NO vendored
 *   libraries. Rather than depend on GSAP/anime.js, I hand-wrote this small
 *   keyframe tween engine. It gives smooth easing for limbs, the camera and
 *   UI without any external download. (Only Three.js in Act 2 is external.)
 *
 * It is NOT physics — it is purely presentational (moving pixels smoothly).
 * ==========================================================================*/
(function (global) {
  'use strict';

  // ---- Easing functions -----------------------------------------------------
  // Standard cubic/quad easings. t goes 0..1, returns eased 0..1.
  var Ease = {
    linear:   function (t) { return t; },
    quadIn:   function (t) { return t * t; },
    quadOut:  function (t) { return t * (2 - t); },
    quadInOut:function (t) { return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t; },
    cubicIn:  function (t) { return t * t * t; },
    cubicOut: function (t) { return (--t) * t * t + 1; },
    cubicInOut:function (t){ return t < 0.5 ? 4*t*t*t : (t-1)*(2*t-2)*(2*t-2)+1; },
    sineInOut:function (t) { return -(Math.cos(Math.PI * t) - 1) / 2; },
    backOut:  function (t) { var c1=1.70158, c3=c1+1; return 1 + c3*Math.pow(t-1,3) + c1*Math.pow(t-1,2); },
    elasticOut: function (t) {
      var c4 = (2 * Math.PI) / 3;
      return t === 0 ? 0 : t === 1 ? 1 :
        Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
    }
  };

  // ---- A single tween -------------------------------------------------------
  // Interpolates a set of numeric properties on `target` over `duration` ms.
  function Tween(target, props, duration, opts) {
    opts = opts || {};
    this.target = target;
    this.props = props;                 // { key: endValue }
    this.duration = Math.max(1, duration);
    this.ease = opts.ease || Ease.quadInOut;
    this.delay = opts.delay || 0;
    this.onUpdate = opts.onUpdate || null;
    this.onComplete = opts.onComplete || null;
    this._elapsed = 0;
    this._started = false;
    this._from = {};
    this.done = false;
  }
  Tween.prototype._begin = function () {
    for (var k in this.props) { this._from[k] = this.target[k] || 0; }
    this._started = true;
  };
  Tween.prototype.update = function (dt) {
    if (this.done) return true;
    this._elapsed += dt;
    if (this._elapsed < this.delay) return false;
    if (!this._started) this._begin();
    var t = (this._elapsed - this.delay) / this.duration;
    if (t > 1) t = 1;
    var e = this.ease(t);
    for (var k in this.props) {
      this.target[k] = this._from[k] + (this.props[k] - this._from[k]) * e;
    }
    if (this.onUpdate) this.onUpdate(e, this.target);
    if (t >= 1) {
      this.done = true;
      if (this.onComplete) this.onComplete();
      return true;
    }
    return false;
  };

  // ---- Timeline -------------------------------------------------------------
  // A queue of steps that run in sequence. Each step is either a Tween, a
  // "wait" (pause), or a callback. This is what scripts the Act 1 cinematic
  // beats (walk -> approach -> scan -> beep) and keeps pacing controllable.
  function Timeline() {
    this.steps = [];
    this.index = 0;
    this.current = null;
    this.playing = false;
    this.onFinish = null;
    this._paused = false;
  }
  Timeline.prototype.to = function (target, props, duration, opts) {
    this.steps.push({ type: 'tween', tween: new Tween(target, props, duration, opts) });
    return this;
  };
  Timeline.prototype.call = function (fn) {
    this.steps.push({ type: 'call', fn: fn });
    return this;
  };
  Timeline.prototype.wait = function (ms) {
    this.steps.push({ type: 'wait', remaining: ms });
    return this;
  };
  // Pause the timeline until resume() is called — used to hold on a beat until
  // the presenter clicks "continue" (so I control pacing during the demo).
  Timeline.prototype.hold = function () {
    this.steps.push({ type: 'hold' });
    return this;
  };
  Timeline.prototype.play = function (onFinish) {
    this.playing = true; this.onFinish = onFinish || this.onFinish; return this;
  };
  Timeline.prototype.pause = function () { this._paused = true; };
  Timeline.prototype.resume = function () {
    this._paused = false;
    if (this.current && this.current.type === 'hold') this.current = null; // release hold
  };
  Timeline.prototype.update = function (dt) {
    if (!this.playing || this._paused) return;
    // advance up to a few steps per frame (waits/tweens consume time)
    var guard = 0;
    while (guard++ < 64) {
      if (!this.current) {
        if (this.index >= this.steps.length) {
          this.playing = false;
          if (this.onFinish) { var f = this.onFinish; this.onFinish = null; f(); }
          return;
        }
        this.current = this.steps[this.index++];
        if (this.current.type === 'call') { this.current.fn(); this.current = null; continue; }
      }
      var c = this.current;
      if (c.type === 'tween') {
        if (c.tween.update(dt)) { this.current = null; continue; }
        return;
      } else if (c.type === 'wait') {
        c.remaining -= dt;
        if (c.remaining <= 0) { this.current = null; continue; }
        return;
      } else if (c.type === 'hold') {
        return; // wait for resume()
      }
    }
  };

  // ---- Global ticker --------------------------------------------------------
  // One requestAnimationFrame loop drives every registered updater. Each act
  // registers/unregisters its update function here.
  var _updaters = [];
  var _last = 0;
  var _running = false;
  function _loop(ts) {
    if (!_running) return;
    if (!_last) _last = ts;
    var dt = ts - _last;
    _last = ts;
    if (dt > 60) dt = 60; // clamp after tab-switch so nothing jumps
    for (var i = 0; i < _updaters.length; i++) {
      try { _updaters[i](dt, ts); } catch (e) { console.error('updater error', e); }
    }
    requestAnimationFrame(_loop);
  }
  var Ticker = {
    add: function (fn) { if (_updaters.indexOf(fn) < 0) _updaters.push(fn); this.start(); },
    remove: function (fn) { var i = _updaters.indexOf(fn); if (i >= 0) _updaters.splice(i, 1); },
    start: function () { if (!_running) { _running = true; _last = 0; requestAnimationFrame(_loop); } }
  };

  global.Tween = Tween;
  global.Timeline = Timeline;
  global.Ease = Ease;
  global.Ticker = Ticker;
})(window);
