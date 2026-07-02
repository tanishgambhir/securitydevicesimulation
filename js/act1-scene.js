/* ============================================================================
 * act1-scene.js — ACT 1: the 2D cinematic (mall entrance -> scan -> beep).
 *
 * This is a LINEAR animated scene, not a game. The viewer only clicks to
 * advance key beats (Enter Mall / Approach Gate / Begin Scan) so I can control
 * pacing live during the demo. Everything is drawn as layered SVG and animated
 * with the hand-written tween engine in tween.js (no external library).
 *
 * PHYSICS shown here is only a teaser: the walk-through metal detector gate and
 * the guard's handheld wand both work by ELECTROMAGNETIC INDUCTION (Ch 6). The
 * actual explanation is deferred to Act 2 — here we just get the "beep".
 * ==========================================================================*/
(function (global) {
  'use strict';

  var SVGNS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs) {
    var e = document.createElementNS(SVGNS, tag);
    if (attrs) for (var k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }
  function deg(d) { return d; } // readability helper

  // Scene-wide references
  var root, world, camera = { x: 0, y: 0, scale: 1 };
  var visitor, guard, wand;
  var time = 0;
  var timeline;
  var detection = { active: false, t: 0 };
  var onFinishAct = null;
  var started = false;

  // ---------------------------------------------------------------------------
  // CHARACTER RIG
  // A clean flat-vector figure built from "capsule" limbs (thick round-capped
  // lines). Limbs are nested SVG groups so joint rotations compound naturally,
  // exactly like a real skeleton: shoulder -> elbow -> hand, hip -> knee -> foot.
  // Angles are in degrees; 0 = segment pointing straight down.
  // ---------------------------------------------------------------------------
  function makeSegment(len, width, color) {
    var g = svg('g');
    var line = svg('line', {
      x1: 0, y1: 0, x2: 0, y2: len,
      stroke: color, 'stroke-width': width, 'stroke-linecap': 'round'
    });
    g.appendChild(line);
    return { g: g, len: len, angle: 0, baseXform: '' };
  }

  function makeCharacter(cfg) {
    // cfg: { skin, cloth, clothDark, pants, hair, cap, face }
    var C = {};
    C.pos = { x: cfg.x || 0, y: cfg.y || 404 }; // hip pivot (feet ~156 below)
    C.facing = cfg.facing || 1;                 // +1 faces right, -1 faces left
    C.walking = false;
    C.walkPhase = 0;
    C.bob = 0;
    C.scanArm = null; // when set, overrides front arm angles (guard scanning)

    C.rootG = svg('g'); // translated + flipped for facing

    // Torso capsule (drawn from hip up to shoulders)
    var torso = svg('g');
    C.torso = torso;
    var torsoLine = svg('line', {
      x1: 0, y1: 0, x2: 0, y2: -112,
      stroke: cfg.cloth, 'stroke-width': 44, 'stroke-linecap': 'round'
    });
    torso.appendChild(torsoLine);
    // a lighter collar/zip detail
    torso.appendChild(svg('line', { x1: 0, y1: -20, x2: 0, y2: -100,
      stroke: cfg.clothDark, 'stroke-width': 6, 'stroke-linecap': 'round', opacity: 0.6 }));

    // Hips connector
    var hips = svg('line', { x1: -14, y1: 0, x2: 14, y2: 0,
      stroke: cfg.pants, 'stroke-width': 30, 'stroke-linecap': 'round' });

    // Helper to build a 2-segment limb (upper -> lower) with optional foot/hand
    function limb(upLen, upW, loLen, loW, color, endType) {
      var upper = makeSegment(upLen, upW, color);
      var lower = makeSegment(loLen, loW, color);
      upper.g.appendChild(lower.g);
      if (endType === 'foot') {
        var foot = svg('line', { x1: 0, y1: 0, x2: 22, y2: 0,
          stroke: cfg.shoe || '#222', 'stroke-width': 12, 'stroke-linecap': 'round' });
        var footG = svg('g'); footG.appendChild(foot);
        lower.g.appendChild(footG); lower.foot = footG;
      } else if (endType === 'hand') {
        var hand = svg('circle', { cx: 0, cy: 0, r: 8, fill: cfg.skin });
        var handG = svg('g'); handG.appendChild(hand);
        lower.g.appendChild(handG); lower.hand = handG;
      }
      return { upper: upper, lower: lower };
    }

    // Back limbs (slightly darker so depth reads), then torso, then front limbs
    var darkArm  = cfg.clothDark;
    var darkPant = shade(cfg.pants, -18);

    C.backArm  = limb(46, 15, 42, 12, darkArm, 'hand');
    C.backLeg  = limb(80, 20, 80, 17, darkPant, 'foot');
    C.frontArm = limb(46, 16, 42, 13, cfg.cloth, 'hand');
    C.frontLeg = limb(80, 21, 80, 18, cfg.pants, 'foot');

    // Position shoulders (near top of torso) and hips
    C.backArm.upper.baseX = 0;  C.backArm.upper.baseY = -100;
    C.frontArm.upper.baseX = 0; C.frontArm.upper.baseY = -100;
    C.backLeg.upper.baseX = -11;  C.backLeg.upper.baseY = 2;
    C.frontLeg.upper.baseX = 11;  C.frontLeg.upper.baseY = 2;

    // Head + face
    var headG = svg('g');
    headG.appendChild(svg('circle', { cx: 0, cy: -150, r: 27, fill: cfg.skin }));
    // hair / cap
    if (cfg.cap) {
      headG.appendChild(svg('path', {
        d: 'M -30 -158 A 30 30 0 0 1 30 -158 L 32 -160 L -32 -160 Z',
        fill: cfg.cap }));
      headG.appendChild(svg('rect', { x: -34, y: -162, width: 68, height: 8, rx: 4, fill: shade(cfg.cap, -20) }));
      headG.appendChild(svg('rect', { x: -8, y: -166, width: 16, height: 8, rx: 2, fill: cfg.badge || '#ffcf3f' }));
    } else if (cfg.hair) {
      headG.appendChild(svg('path', {
        d: 'M -28 -152 A 28 28 0 0 1 28 -152 L 28 -168 A 28 20 0 0 0 -28 -168 Z',
        fill: cfg.hair }));
    }
    // simple face (eyes) — direction depends on facing (drawn facing +x, flipped by root)
    headG.appendChild(svg('circle', { cx: 12, cy: -152, r: 3.2, fill: '#26313a' }));
    headG.appendChild(svg('circle', { cx: 20, cy: -152, r: 3.2, fill: '#26313a' }));
    headG.appendChild(svg('path', { d: 'M 10 -142 Q 17 -138 24 -142', stroke: '#b9705a',
      'stroke-width': 2, fill: 'none', 'stroke-linecap': 'round' }));
    C.head = headG;

    // Assemble in back-to-front paint order
    C.rootG.appendChild(C.backArm.upper.g);
    C.rootG.appendChild(C.backLeg.upper.g);
    C.rootG.appendChild(hips);
    C.rootG.appendChild(torso);
    C.rootG.appendChild(C.head);
    C.rootG.appendChild(C.frontLeg.upper.g);
    C.rootG.appendChild(C.frontArm.upper.g);

    // soft contact shadow under the feet
    C.shadow = svg('ellipse', { cx: 0, cy: 158, rx: 46, ry: 9, fill: 'rgba(0,0,0,0.28)' });

    return C;
  }

  // Apply a full pose (called every frame). Angles in degrees.
  function poseCharacter(C, p) {
    // p: { torsoLean, backUA, backLA, frontUA, frontLA,
    //      backThigh, backShin, frontThigh, frontShin, bob }
    var facing = C.facing;
    C.rootG.setAttribute('transform',
      'translate(' + C.pos.x + ',' + (C.pos.y + (p.bob || 0)) + ') scale(' + facing + ',1)');

    C.torso.setAttribute('transform', 'rotate(' + (p.torsoLean || 0) + ')');
    C.head.setAttribute('transform',
      'rotate(' + (p.torsoLean || 0) + ') rotate(' + (p.headTilt || 0) + ' 0 -150)');

    setLimb(C.backArm, C.backArm.upper.baseX, C.backArm.upper.baseY, p.backUA, p.backLA);
    setLimb(C.frontArm, C.frontArm.upper.baseX, C.frontArm.upper.baseY, p.frontUA, p.frontLA);
    setLimb(C.backLeg, C.backLeg.upper.baseX, C.backLeg.upper.baseY, p.backThigh, p.backShin);
    setLimb(C.frontLeg, C.frontLeg.upper.baseX, C.frontLeg.upper.baseY, p.frontThigh, p.frontShin);
  }
  function setLimb(L, bx, by, upAng, loAng) {
    L.upper.g.setAttribute('transform',
      'translate(' + bx + ',' + by + ') rotate(' + upAng + ')');
    L.lower.g.setAttribute('transform',
      'translate(0,' + L.upper.len + ') rotate(' + loAng + ')');
    if (L.lower.foot) L.lower.foot.setAttribute('transform', 'translate(0,' + L.lower.len + ')');
    if (L.lower.hand) L.lower.hand.setAttribute('transform', 'translate(0,' + L.lower.len + ')');
  }

  // Walk-cycle pose from a phase angle (procedural, driven by sine curves).
  function walkPose(phase) {
    var s = Math.sin(phase), s2 = Math.sin(phase + Math.PI);
    return {
      torsoLean: 4,
      bob: -Math.abs(Math.sin(phase)) * 5,
      frontThigh: 28 * s,
      frontShin: -Math.max(0, -22 * Math.sin(phase + 1.4)) - 6,
      backThigh: 28 * s2,
      backShin: -Math.max(0, -22 * Math.sin(phase + Math.PI + 1.4)) - 6,
      frontUA: -20 * s,  frontLA: 10 + 6 * s,
      backUA:  -20 * s2, backLA:  10 + 6 * s2
    };
  }
  // Idle pose with gentle breathing sway.
  function idlePose(t, seed) {
    var b = Math.sin(t * 0.0022 + (seed || 0));
    return {
      torsoLean: 1.2 * b,
      bob: 1.5 * b,
      frontThigh: -3, frontShin: -3,
      backThigh: 4,   backShin: -5,
      frontUA: -9 + 2 * b, frontLA: 8,
      backUA: 8 - 2 * b,   backLA: 7
    };
  }

  // ---------------------------------------------------------------------------
  // BACKGROUND: mall entrance — ceiling, storefronts, tiled floor + reflections,
  // and the walk-through metal-detector gate.
  // ---------------------------------------------------------------------------
  function buildBackground(defs) {
    var g = svg('g');

    // Sky/ceiling gradient
    g.appendChild(svg('rect', { x: -200, y: -200, width: 1680, height: 760, fill: 'url(#skyGrad)' }));

    // Back wall
    g.appendChild(svg('rect', { x: -200, y: 120, width: 1680, height: 300, fill: '#2b3a4d' }));

    // Ceiling light strips
    for (var i = 0; i < 6; i++) {
      var lx = -80 + i * 240;
      g.appendChild(svg('rect', { x: lx, y: 40, width: 150, height: 14, rx: 7, fill: '#eef6ff', opacity: 0.9 }));
      g.appendChild(svg('ellipse', { cx: lx + 75, cy: 60, rx: 120, ry: 40, fill: 'url(#lightGlow)', opacity: 0.5 }));
    }

    // Storefronts along the back wall
    var shops = [
      { x: -120, w: 240, name: 'CAFÉ',    c: '#c0562f' },
      { x: 150,  w: 220, name: 'BOOKS',   c: '#2f7d5b' },
      { x: 980,  w: 220, name: 'FASHION', c: '#7b4fa6' },
      { x: 1230, w: 240, name: 'TECH',    c: '#2f6db0' }
    ];
    shops.forEach(function (sh) {
      g.appendChild(svg('rect', { x: sh.x, y: 175, width: sh.w, height: 165, fill: '#1d2733' }));
      // lit window
      g.appendChild(svg('rect', { x: sh.x + 14, y: 205, width: sh.w - 28, height: 120, rx: 4, fill: 'url(#windowGlow)' }));
      // sign
      g.appendChild(svg('rect', { x: sh.x + 20, y: 178, width: sh.w - 40, height: 26, rx: 6, fill: sh.c }));
      var t = svg('text', { x: sh.x + sh.w / 2, y: 197, 'text-anchor': 'middle',
        'font-family': 'Segoe UI, sans-serif', 'font-size': 16, 'font-weight': 700, fill: '#fff' });
      t.textContent = sh.name; g.appendChild(t);
      // ambient shopper silhouettes (kept cheap for performance)
      g.appendChild(svg('ellipse', { cx: sh.x + 40, cy: 330, rx: 10, ry: 26, fill: 'rgba(10,15,22,0.45)' }));
    });

    // Floor
    g.appendChild(svg('rect', { x: -200, y: 420, width: 1680, height: 340, fill: 'url(#floorGrad)' }));
    // Tile perspective lines
    for (var t2 = 0; t2 < 14; t2++) {
      var fx = -200 + t2 * 130;
      g.appendChild(svg('line', { x1: 560 + (fx - 560) * 0.35, y1: 420, x2: fx, y2: 720,
        stroke: 'rgba(255,255,255,0.06)', 'stroke-width': 2 }));
    }
    for (var r = 0; r < 5; r++) {
      var fy = 440 + r * r * 22 + r * 20;
      g.appendChild(svg('line', { x1: -200, y1: fy, x2: 1480, y2: fy,
        stroke: 'rgba(255,255,255,0.05)', 'stroke-width': 2 }));
    }
    // Floor reflection glow beneath the gate/characters
    g.appendChild(svg('ellipse', { cx: 740, cy: 575, rx: 260, ry: 40, fill: 'url(#floorReflect)', opacity: 0.55 }));

    return g;
  }

  // The walk-through metal-detector gate (an EMI device: it induces eddy
  // currents in any metal passing through — the same physics as the wand).
  function buildGate() {
    var g = svg('g');
    var col = '#c9d4de', colD = '#8a97a3';
    // base pads
    g.appendChild(svg('rect', { x: 636, y: 545, width: 40, height: 22, rx: 4, fill: colD }));
    g.appendChild(svg('rect', { x: 804, y: 545, width: 40, height: 22, rx: 4, fill: colD }));
    // pillars
    g.appendChild(svg('rect', { x: 640, y: 300, width: 32, height: 250, rx: 8, fill: 'url(#gateMetal)' }));
    g.appendChild(svg('rect', { x: 808, y: 300, width: 32, height: 250, rx: 8, fill: 'url(#gateMetal)' }));
    // top bar
    g.appendChild(svg('rect', { x: 632, y: 288, width: 216, height: 30, rx: 10, fill: 'url(#gateMetal)' }));
    // sign
    var sign = svg('rect', { x: 690, y: 260, width: 100, height: 24, rx: 6, fill: '#16324a' });
    g.appendChild(sign);
    var st = svg('text', { x: 740, y: 277, 'text-anchor': 'middle', 'font-family': 'Segoe UI, sans-serif',
      'font-size': 13, 'font-weight': 700, fill: '#9fe6ff' });
    st.textContent = 'SECURITY'; g.appendChild(st);
    // indicator lights running down inner edge of a pillar (the sensing coils)
    for (var i = 0; i < 6; i++) {
      g.appendChild(svg('circle', { cx: 668, cy: 330 + i * 34, r: 5, fill: '#2f6f4a', class: 'gate-led' }));
      g.appendChild(svg('circle', { cx: 812, cy: 330 + i * 34, r: 5, fill: '#2f6f4a', class: 'gate-led' }));
    }
    return g;
  }

  // ---------------------------------------------------------------------------
  // THE HANDHELD WAND (attached to the guard's front hand).
  // Its business end contains a coil driven by AC — the induction sensor that
  // Act 2 explains in detail. Here we just build it and flash it on detection.
  // ---------------------------------------------------------------------------
  function buildWand() {
    var g = svg('g');
    // handle
    g.appendChild(svg('rect', { x: -7, y: -4, width: 14, height: 46, rx: 6, fill: '#22303c' }));
    g.appendChild(svg('rect', { x: -7, y: 6, width: 14, height: 10, rx: 3, fill: '#3a4d5c' }));
    // neck + rounded scanning head (houses the coil)
    g.appendChild(svg('rect', { x: -6, y: 40, width: 12, height: 70, rx: 6, fill: '#2b3a47' }));
    var head = svg('ellipse', { cx: 0, cy: 120, rx: 26, ry: 34, fill: '#33465a', stroke: '#5b7186', 'stroke-width': 3 });
    g.appendChild(head);
    // faint coil winding hint on the head
    for (var i = 0; i < 4; i++) {
      g.appendChild(svg('ellipse', { cx: 0, cy: 105 + i * 10, rx: 18 - i * 0.5, ry: 6,
        fill: 'none', stroke: '#6d8aa3', 'stroke-width': 2, opacity: 0.5 }));
    }
    // LED alert light
    var led = svg('circle', { cx: 0, cy: 90, r: 6, fill: '#3a5', stroke: '#0a140d', 'stroke-width': 1.5 });
    g.appendChild(led);

    // Flux-ripple flourish (hidden until detection) — a brief animated field
    // ripple around the head teasing Act 2's magnetic-field visuals.
    var ripple = svg('g', { opacity: 0 });
    for (var r = 0; r < 3; r++) {
      ripple.appendChild(svg('ellipse', { cx: 0, cy: 120, rx: 30, ry: 38,
        fill: 'none', stroke: '#57e0ff', 'stroke-width': 2.5, class: 'ripple-ring' }));
    }
    g.appendChild(ripple);

    return { g: g, led: led, ripple: ripple, head: head };
  }

  // ---------------------------------------------------------------------------
  // Utility: shade a hex colour by percent (-100..100)
  // ---------------------------------------------------------------------------
  function shade(hex, pct) {
    var n = parseInt(hex.slice(1), 16);
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    var f = pct / 100;
    r = Math.round(r + (f < 0 ? r : 255 - r) * f);
    g = Math.round(g + (f < 0 ? g : 255 - g) * f);
    b = Math.round(b + (f < 0 ? b : 255 - b) * f);
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

  // ---------------------------------------------------------------------------
  // DEFS: gradients & filters for the flat-but-polished look.
  // ---------------------------------------------------------------------------
  function buildDefs() {
    var defs = svg('defs');
    defs.innerHTML =
      '<linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#3a5674"/><stop offset="1" stop-color="#243547"/></linearGradient>' +
      '<linearGradient id="floorGrad" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#4a5b6d"/><stop offset="0.5" stop-color="#38434f"/>' +
        '<stop offset="1" stop-color="#232b33"/></linearGradient>' +
      '<radialGradient id="lightGlow" cx="0.5" cy="0.5" r="0.5">' +
        '<stop offset="0" stop-color="#fff" stop-opacity="0.7"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="windowGlow" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#ffe9b0"/><stop offset="1" stop-color="#c98a3a"/></linearGradient>' +
      '<linearGradient id="gateMetal" x1="0" y1="0" x2="1" y2="0">' +
        '<stop offset="0" stop-color="#7f8c99"/><stop offset="0.5" stop-color="#e7eef4"/>' +
        '<stop offset="1" stop-color="#7f8c99"/></linearGradient>' +
      '<radialGradient id="floorReflect" cx="0.5" cy="0.5" r="0.5">' +
        '<stop offset="0" stop-color="#9fe6ff" stop-opacity="0.5"/><stop offset="1" stop-color="#9fe6ff" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="vignette" cx="0.5" cy="0.5" r="0.7">' +
        '<stop offset="0.6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.45"/></radialGradient>';
    return defs;
  }

  // ---------------------------------------------------------------------------
  // Camera helper: focus the "camera" on a world point at a given zoom.
  // Implemented as a transform on the #world group (SVG has no real camera).
  // ---------------------------------------------------------------------------
  function focusOn(fx, fy, s) { return { x: 640 - fx * s, y: 360 - fy * s, scale: s }; }
  function applyCamera() {
    world.setAttribute('transform',
      'translate(' + camera.x + ',' + camera.y + ') scale(' + camera.scale + ')');
  }

  // ---------------------------------------------------------------------------
  // BUILD the whole Act 1 scene
  // ---------------------------------------------------------------------------
  function build() {
    root = document.getElementById('act1-svg');
    root.appendChild(buildDefs());

    world = svg('g', { id: 'act1-world' });
    root.appendChild(world);

    world.appendChild(buildBackground());
    world.appendChild(buildGate());

    // Guard: navy uniform, cap. Stands left of gate, faces right (toward visitor).
    guard = makeCharacter({
      x: 610, y: 404, facing: 1,
      skin: '#e8b48c', cloth: '#26405e', clothDark: '#16283d', pants: '#1c2c40',
      cap: '#1b2b40', badge: '#ffd34d', shoe: '#141c26'
    });
    world.appendChild(guard.shadow);
    world.appendChild(guard.rootG);
    guard.shadow.setAttribute('transform', 'translate(' + guard.pos.x + ',' + guard.pos.y + ')');

    // Wand attached to guard's FRONT hand (end of front forearm)
    wand = buildWand();
    guard.frontArm.lower.hand.appendChild(wand.g);
    // rotate wand so it hangs naturally from the hand
    wand.g.setAttribute('transform', 'rotate(0) scale(0.9)');

    // Visitor: teal shirt, jeans, hair. Enters from the left, faces right.
    visitor = makeCharacter({
      x: 120, y: 404, facing: 1,
      skin: '#f0c49b', cloth: '#1f9e8f', clothDark: '#12716a', pants: '#38424e',
      hair: '#2c2320', shoe: '#5a4632'
    });
    world.appendChild(visitor.shadow);
    world.appendChild(visitor.rootG);

    // Vignette on top for a cinematic frame
    root.appendChild(svg('rect', { x: 0, y: 0, width: 1280, height: 720, fill: 'url(#vignette)', 'pointer-events': 'none' }));

    // initial camera: wide establishing shot
    var wide = focusOn(700, 360, 0.92);
    camera.x = wide.x; camera.y = wide.y; camera.scale = wide.scale;
    applyCamera();

    // put both characters in a resting pose immediately
    poseCharacter(visitor, idlePose(0, 0));
    poseCharacter(guard, idlePose(0, 1.5));
  }

  // ---------------------------------------------------------------------------
  // Per-frame update: run the active timeline, then compute poses & effects.
  // ---------------------------------------------------------------------------
  function update(dt) {
    time += dt;
    if (timeline) timeline.update(dt);

    // Visitor pose
    if (visitor.walking) {
      visitor.walkPhase += dt * 0.0085; // slower, calmer stride
      poseCharacter(visitor, walkPose(visitor.walkPhase));
    } else {
      poseCharacter(visitor, idlePose(time, 0));
    }
    visitor.shadow.setAttribute('transform', 'translate(' + visitor.pos.x + ',' + visitor.pos.y + ')');

    // Guard pose — idle, unless scanning (front arm driven by tweened scanArm)
    var gp = idlePose(time, 1.5);
    if (guard.scanArm) {
      gp.frontUA = guard.scanArm.ua;
      gp.frontLA = guard.scanArm.la;
      gp.torsoLean = 3;
    }
    poseCharacter(guard, gp);
    guard.shadow.setAttribute('transform', 'translate(' + guard.pos.x + ',' + guard.pos.y + ')');

    // Detection flourish: flashing LED + expanding flux ripple around wand head
    if (detection.active) {
      detection.t += dt;
      var blink = Math.sin(detection.t * 0.02) > 0;
      wand.led.setAttribute('fill', blink ? '#ff3b3b' : '#5a1414');
      wand.ripple.setAttribute('opacity', 1);
      var rings = wand.ripple.querySelectorAll('.ripple-ring');
      for (var i = 0; i < rings.length; i++) {
        var ph = (detection.t * 0.0016 + i / rings.length) % 1;
        rings[i].setAttribute('rx', 22 + ph * 46);
        rings[i].setAttribute('ry', 30 + ph * 46);
        rings[i].setAttribute('opacity', (1 - ph) * 0.8);
      }
    }

    applyCamera();
  }

  // ---------------------------------------------------------------------------
  // SCRIPTED FLOW — the linear cinematic, gated by clicks so I control pacing.
  // Each beat waits for a "continue" click via the shared bottom bar.
  // ---------------------------------------------------------------------------
  function start(onFinish) {
    if (started) return;
    started = true;
    onFinishAct = onFinish;
    Ticker.add(update);

    // Beat 0 — establishing shot
    Dialogue.show('', 'A shopping mall entrance. Every visitor passes through a <b>security gate</b> — a device that works by <b>electromagnetic induction</b>.');
    Dialogue.setPrompt('▶ Click “Enter Mall” to begin');
    Dialogue.onNext(beat1_enter, 'Enter Mall ▸');
  }

  function runTimeline(build, then) {
    timeline = new Timeline();
    build(timeline);
    timeline.play(then);
  }

  // Beat 1 — visitor walks in and approaches the gate
  function beat1_enter() {
    Dialogue.setPrompt('');
    Dialogue.show('', 'A visitor walks in and heads toward the security gate…');
    visitor.walking = true;
    runTimeline(function (tl) {
      // gentle, slow camera push-in while walking
      tl.to(camera, mergeCam(focusOn(580, 350, 1.0)), 3600, { ease: Ease.quadInOut });
    }, null);
    // move the visitor independently (so walk speed reads naturally)
    var moveTl = new Timeline();
    moveTl.to(visitor.pos, { x: 470 }, 3600, { ease: Ease.quadInOut,
      onComplete: function () {
        visitor.walking = false;
        Dialogue.show('', 'The visitor reaches the gate.');
        Dialogue.setPrompt('▶ Click to walk through the gate');
        Dialogue.onNext(beat2_pass, 'Walk Through ▸');
      } });
    moveTl.play();
    // chain the move timeline into the ticker via a wrapper
    chain(moveTl);
  }

  // Beat 2 — visitor passes through the gate; guard steps forward
  function beat2_pass() {
    Dialogue.setPrompt('');
    Dialogue.show('', 'As the visitor walks through, the gate’s built-in coils quietly sense metal…');
    visitor.walking = true;
    var moveTl = new Timeline();
    // pause the gate flash to land right as they pass BETWEEN the pillars
    moveTl.to(visitor.pos, { x: 745 }, 1600, { ease: Ease.quadIn })
          .call(function () { flashGate(); })
          .to(visitor.pos, { x: 900 }, 1600, { ease: Ease.quadOut,
      onComplete: function () {
        visitor.walking = false;
        visitor.facing = -1; // turn to face the guard
        Dialogue.show('', 'Through safely. Now the guard does a closer check with a handheld scanner.');
        beat3_reframe();
      } });
    moveTl.play();
    chain(moveTl);

    // guard steps forward a little toward the aisle
    var g = new Timeline();
    g.wait(1200).to(guard.pos, { x: 705 }, 1800, { ease: Ease.quadInOut });
    g.play(); chain(g);
  }

  // Beat 3 — camera moves to a clean side-on framing showing BOTH full figures
  function beat3_reframe() {
    runTimeline(function (tl) {
      // centre between the two, at mid-body height, wide enough to show them
      // head-to-toe (no cropping, no awkward low framing).
      tl.wait(500);
      tl.to(camera, mergeCam(focusOn(800, 372, 1.32)), 2200, { ease: Ease.cubicInOut });
    }, function () {
      Dialogue.show('', 'The guard raises the handheld scanner.');
      Dialogue.setPrompt('▶ Click to begin the scan');
      Dialogue.onNext(beat4_scan, 'Begin Scan ▸');
    });
  }

  // Beat 4 — guard raises the wand and sweeps it in a smooth arc near the visitor
  function beat4_scan() {
    Dialogue.setPrompt('');
    Dialogue.show('Guard', 'Hold still, please — routine check.', { color: '#ffd36b' });
    guard.scanArm = { ua: -9, la: 8 };

    // Raise the arm and sweep it toward the visitor (who stands to the right).
    // Negative angles swing the front arm to the +x side (SVG rotate convention).
    var tl = new Timeline();
    tl.to(guard.scanArm, { ua: -96, la: -16 }, 1200, { ease: Ease.cubicOut });  // raise toward horizontal
    tl.wait(500);
    tl.to(guard.scanArm, { ua: -60, la: -32 }, 1500, { ease: Ease.sineInOut }); // slow sweep down the body
    tl.call(function () {                                                        // METAL DETECTED here
      triggerDetection();
    });
    tl.to(guard.scanArm, { ua: -82, la: -22 }, 1000, { ease: Ease.sineInOut });  // hover on the spot
    tl.play(function () {
      beat5_dialogue();
    });
    chain(tl);
  }

  // The detection event: beep + flashing LED + flux ripple (brief Act-2 teaser)
  function triggerDetection() {
    detection.active = true;
    detection.t = 0;
    flashGate();
    // Web Audio beep is owned by main.js (no external audio file)
    if (global.SIM && SIM.beep) SIM.beep();
    Dialogue.show('', '<b style="color:#ff6b6b">⚠ METAL DETECTED.</b> The scanner beeps — a change in magnetic flux was sensed.');
  }

  // Beat 5 — the short speech-bubble exchange, then hand off to Act 2
  function beat5_dialogue() {
    Dialogue.show('Player', '“How does this device actually work?”', { color: '#7fe0ff' });
    Dialogue.onNext(function () {
      Dialogue.show('Guard', '“Good question — let me show you.”', { color: '#ffd36b' });
      Dialogue.onNext(function () {
        // stop the alert flourish before the transition
        detection.active = false;
        wand.led.setAttribute('fill', '#3a5');
        wand.ripple.setAttribute('opacity', 0);
        // Push in toward the scanner head — at CHEST height and to the right of
        // the guard (where the raised wand is), so we never frame his hips.
        Dialogue.show('', 'Zooming into the scanner…');
        runTimeline(function (tl) {
          tl.to(camera, mergeCam(focusOn(wandHeadWorldX(), 335, 2.2)), 1700, { ease: Ease.cubicIn });
        }, function () {
          if (onFinishAct) onFinishAct();
        });
      }, 'Show me ▸');
    }, 'Next ▸');
  }

  // Approx world position of the raised wand head (guard's front hand, held out
  // to the right toward the visitor at roughly chest height).
  function wandHeadWorldX() { return guard.pos.x + 95; }

  // ---------------------------------------------------------------------------
  // small helpers
  // ---------------------------------------------------------------------------
  function mergeCam(c) { return { x: c.x, y: c.y, scale: c.scale }; }

  // Run an auxiliary timeline alongside the main one (so movement + camera
  // can progress independently). We register a temporary updater.
  var _aux = [];
  function chain(tl) {
    _aux.push(tl);
    if (_aux.length === 1) Ticker.add(auxUpdate);
  }
  function auxUpdate(dt) {
    for (var i = _aux.length - 1; i >= 0; i--) {
      _aux[i].update(dt);
      if (!_aux[i].playing) _aux.splice(i, 1);
    }
    if (_aux.length === 0) Ticker.remove(auxUpdate);
  }

  function flashGate() {
    var leds = root.querySelectorAll('.gate-led');
    for (var i = 0; i < leds.length; i++) leds[i].setAttribute('fill', '#ff4040');
    setTimeout(function () {
      for (var j = 0; j < leds.length; j++) leds[j].setAttribute('fill', '#2f6f4a');
    }, 700);
  }

  function stop() { Ticker.remove(update); }

  global.SIM = global.SIM || {};
  global.SIM.Act1 = { build: build, start: start, stop: stop };
})(window);
