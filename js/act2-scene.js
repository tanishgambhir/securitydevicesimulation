/* ============================================================================
 * act2-scene.js — ACT 2: the 3D explainer (Three.js).
 *
 * A focused 3D "stage": the scanner's sensing COIL and a METAL OBJECT (a coin),
 * side by side. On top of the models we animate the ACTUAL physics, kept as
 * faithful to a real solenoid as a schematic reasonably can be:
 *
 *   - Current in the coil: I = I0 sin(ωt)              (alternating current)
 *   - Magnetic field of the coil drawn as proper closed field lines that run
 *     straight & dense INSIDE the coil and loop back around the OUTSIDE, exactly
 *     like a bar magnet. Their brightness ∝ |I|, and their DIRECTION REVERSES
 *     every half-cycle because the current reverses (that "changing field" is
 *     the whole point).
 *   - A metal object in that changing field develops EDDY CURRENTS. By Lenz's
 *     law their magnetic field OPPOSES the coil's field — shown by an explicit
 *     opposing (orange) field arrow pointing back at the coil.
 *   - The metal disturbs the flux linked with the coil; the closer it is, the
 *     bigger the disturbance (the detector "signal").
 *   - Faraday: a changing flux induces an EMF,  ε = −N (dΦ/dt).
 *
 * After the narration the scene stays INTERACTIVE: drag the coin (or use the
 * slider) and everything responds live.
 * ==========================================================================*/
(function (global) {
  'use strict';

  var THREE;
  var renderer, scene, camera, clock;
  var coil, coilMat, coin, fieldGroup, eddyGroup, fluxBar, sineLine, sineData = [];
  var coilAxisArrow, eddyAxisArrow, fieldLines = [];
  var labels = {};
  var raf = null;

  // Coil geometry constants (shared by the coil mesh AND the field lines so the
  // field genuinely fits the coil).
  var COIL_X = -2.2;   // coil centre
  var COIL_R = 0.62;   // coil radius
  var COIL_H = 1.5;    // coil length (along X = axis)
  var AC_OMEGA = 2.4;  // visual angular frequency of the AC

  // Spherical camera orbit (custom, so we don't need OrbitControls dependency)
  var orbit = { radius: 9.6, theta: 0.62, phi: 1.12, target: null };

  // Live simulation state
  var state = {
    showAC: false, showField: false, showEddy: false, showFlux: false,
    interactive: false,
    gap: 2.8, strength: 0, phase: 0
  };

  // ---------------------------------------------------------------------------
  // Text sprite sized to its text (never clipped).
  // ---------------------------------------------------------------------------
  function makeTextSprite(text, opts) {
    opts = opts || {};
    var font = opts.font || 30, pad = 14;
    var m = document.createElement('canvas').getContext('2d');
    m.font = 'bold ' + font + 'px Segoe UI, sans-serif';
    var w = Math.ceil(m.measureText(text).width) + pad * 2;
    var h = font + pad * 2;
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var g = c.getContext('2d');
    g.font = 'bold ' + font + 'px Segoe UI, sans-serif';
    g.fillStyle = opts.color || '#bfe6ff';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = 'rgba(0,0,0,0.95)'; g.shadowBlur = 7;
    g.fillText(text, w / 2, h / 2);
    var tex = new THREE.CanvasTexture(c); tex.needsUpdate = true;
    var mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    var sp = new THREE.Sprite(mat);
    var hWorld = (opts.scale || 1.6) * 0.25;
    sp.scale.set(hWorld * (w / h), hWorld, 1);
    return sp;
  }

  // Orient a +Y-pointing cone/arrow along an arbitrary direction vector.
  function orient(obj, dir) {
    obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  }

  // ---------------------------------------------------------------------------
  // THE COIL — a wound helix, axis along X, pointing toward the metal object.
  // ---------------------------------------------------------------------------
  function buildCoil() {
    var group = new THREE.Group();
    var turns = 7, seg = turns * 44;
    var pts = [];
    for (var i = 0; i <= seg; i++) {
      var a = (i / 44) * Math.PI * 2;
      var x = -COIL_H / 2 + (i / seg) * COIL_H;
      pts.push(new THREE.Vector3(x, Math.cos(a) * COIL_R, Math.sin(a) * COIL_R));
    }
    var curve = new THREE.CatmullRomCurve3(pts);
    var geo = new THREE.TubeGeometry(curve, 480, 0.055, 10, false);
    coilMat = new THREE.MeshStandardMaterial({
      color: 0xc9772f, metalness: 0.85, roughness: 0.32, emissive: 0x2a1400
    });
    group.add(new THREE.Mesh(geo, coilMat));

    // core rod
    var core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.2, COIL_H + 0.2, 20),
      new THREE.MeshStandardMaterial({ color: 0x2a3543, metalness: 0.4, roughness: 0.6 })
    );
    core.rotation.z = Math.PI / 2;
    group.add(core);

    // handle so it reads as the handheld wand
    var handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.2, 1.7, 16),
      new THREE.MeshStandardMaterial({ color: 0x1f2b38, metalness: 0.5, roughness: 0.5 })
    );
    handle.position.set(-0.2, -1.35, 0); handle.rotation.z = 0.25;
    group.add(handle);

    group.position.x = COIL_X;
    scene.add(group);
    coil = group;

    labels.coil = makeTextSprite('Coil (many turns) — driven by AC', { color: '#ffcf8a', scale: 1.85 });
    labels.coil.position.set(COIL_X, 1.75, 0);
    scene.add(labels.coil);

    labels.ac = makeTextSprite('∿ AC source', { color: '#7affc0', scale: 1.9 });
    labels.ac.position.set(COIL_X - 0.1, -2.55, 0);
    labels.ac.visible = false;
    scene.add(labels.ac);

    // The instantaneous magnetic field INSIDE the coil, drawn as one bold axis
    // arrow. Length ∝ |current|, direction flips when the current reverses.
    coilAxisArrow = makeArrow(0x66e6ff, 1.0, 0.16);
    coilAxisArrow.position.x = COIL_X;
    coilAxisArrow.visible = false;
    scene.add(coilAxisArrow);
  }

  // A simple 3D arrow (shaft + head), pointing +X by default, length ~1.
  function makeArrow(color, len, headR) {
    var g = new THREE.Group();
    var mat = new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.95, depthTest: false });
    var shaft = new THREE.Mesh(new THREE.CylinderGeometry(headR * 0.35, headR * 0.35, len, 12), mat);
    shaft.rotation.z = -Math.PI / 2; shaft.position.x = len / 2;
    var head = new THREE.Mesh(new THREE.ConeGeometry(headR, headR * 2.2, 14), mat);
    head.rotation.z = -Math.PI / 2; head.position.x = len + headR * 1.1;
    g.add(shaft); g.add(head);
    g.userData.mat = mat; g.userData.len = len; g.renderOrder = 20;
    return g;
  }

  // ---------------------------------------------------------------------------
  // THE METAL OBJECT — a coin, flat face toward the coil so eddy currents show.
  // ---------------------------------------------------------------------------
  function buildCoin() {
    var group = new THREE.Group();
    var disc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.85, 0.85, 0.16, 48),
      new THREE.MeshStandardMaterial({ color: 0xd6dde4, metalness: 0.55, roughness: 0.42 })
    );
    disc.rotation.z = Math.PI / 2;
    group.add(disc);
    var rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.8, 0.05, 10, 48),
      new THREE.MeshStandardMaterial({ color: 0xaeb7bf, metalness: 0.55, roughness: 0.4 })
    );
    rim.rotation.y = Math.PI / 2;
    group.add(rim);

    group.position.set(COIL_X + state.gap, 0, 0);
    scene.add(group);
    coin = group;

    labels.metal = makeTextSprite('Metal object', { color: '#dfe8f0', scale: 1.5 });
    labels.metal.position.set(coin.position.x, 1.35, 0);
    scene.add(labels.metal);

    // "Eddy currents oppose the field" — shown INSTEAD of the metal label when
    // eddy currents appear, so the two never overlap.
    labels.eddy = makeTextSprite('Eddy currents (Lenz)', { color: '#ffb060', scale: 1.5 });
    labels.eddy.position.set(coin.position.x, 1.35, 0);
    labels.eddy.visible = false;
    scene.add(labels.eddy);

    // The eddy currents' own magnetic field, drawn as an arrow that ALWAYS
    // points opposite to the coil's field arrow (that is Lenz's law).
    eddyAxisArrow = makeArrow(0xff7a3c, 0.9, 0.15);
    eddyAxisArrow.visible = false;
    scene.add(eddyAxisArrow);
  }

  // ---------------------------------------------------------------------------
  // PHYSICALLY-SHAPED MAGNETIC FIELD LINES.
  // Each line is a CLOSED loop: straight & dense through the inside of the coil,
  // then flaring out and looping back around the outside — the standard solenoid
  // / bar-magnet picture (field lines are always closed). We build nested loops
  // of increasing size, mirrored top/bottom, in several planes around the axis.
  // ---------------------------------------------------------------------------
  function makeFieldLine(a, spread, sideY) {
    // a: inside radius; spread: how far it bulges outside; sideY: +1 upper, -1 lower
    var xL = -COIL_H / 2, xR = COIL_H / 2;
    var b = a + spread, capX = 0.3;
    var pts = [];
    // inside: straight, several samples so it stays a clean parallel line
    var nIn = 6;
    for (var i = 0; i <= nIn; i++) {
      var x = xL + (xR - xL) * (i / nIn);
      pts.push(new THREE.Vector3(x, sideY * a, 0));
    }
    // right end cap flares outward
    pts.push(new THREE.Vector3(xR + capX, sideY * (a + spread * 0.3), 0));
    // outside return arc: right -> far -> left, bulging to radius b
    pts.push(new THREE.Vector3(xR * 0.55, sideY * b, 0));
    pts.push(new THREE.Vector3(0, sideY * b * 1.06, 0));
    pts.push(new THREE.Vector3(xL * 0.55, sideY * b, 0));
    // left end cap
    pts.push(new THREE.Vector3(xL - capX, sideY * (a + spread * 0.3), 0));
    var curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.5);
    var linePts = curve.getPoints(90);
    var geo = new THREE.BufferGeometry().setFromPoints(linePts);
    var mat = new THREE.LineBasicMaterial({ color: 0x66e0ff, transparent: true, opacity: 0 });
    var line = new THREE.LineLoop(geo, mat);

    // one direction arrowhead on the outside arc (most visible part)
    var t0 = 0.5;
    var p0 = curve.getPointAt(t0);
    var tan = curve.getTangentAt(t0); // local tangent = field circulation direction
    var cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.055, 0.16, 10),
      new THREE.MeshBasicMaterial({ color: 0x9fefff, transparent: true, opacity: 0 })
    );
    cone.position.copy(p0);
    line.add(cone);
    return { line: line, cone: cone, tan: tan.clone(), curve: curve };
  }

  function buildField() {
    fieldGroup = new THREE.Group();
    fieldGroup.position.x = COIL_X;
    fieldLines = [];

    var rolls = [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4]; // 4 planes -> full cage
    // three nested loop sizes (inside radius a, outside bulge spread)
    var shells = [
      { a: 0.26, spread: 0.55 },
      { a: 0.44, spread: 1.05 },
      { a: 0.6,  spread: 1.7  }
    ];
    rolls.forEach(function (roll) {
      var plane = new THREE.Group();
      plane.rotation.x = roll;
      shells.forEach(function (sh) {
        [1, -1].forEach(function (side) {          // upper & lower loops
          var fl = makeFieldLine(sh.a, sh.spread, side);
          fl.side = side;
          plane.add(fl.line);
          fieldLines.push(fl);
        });
      });
      fieldGroup.add(plane);
    });
    fieldGroup.visible = false;
    scene.add(fieldGroup);
  }

  // ---------------------------------------------------------------------------
  // EDDY CURRENTS — concentric current loops on the coin face, with arrows.
  // ---------------------------------------------------------------------------
  function buildEddy() {
    eddyGroup = new THREE.Group();
    var radii = [0.34, 0.55, 0.74];
    radii.forEach(function (r) {
      var curve = new THREE.EllipseCurve(0, 0, r, r, 0, Math.PI * 2, false, 0);
      var pts = curve.getPoints(48).map(function (p) { return new THREE.Vector3(p.x, p.y, 0); });
      var geo = new THREE.BufferGeometry().setFromPoints(pts);
      var mat = new THREE.LineBasicMaterial({ color: 0xff7a3c, transparent: true,
        opacity: 0, depthTest: false, depthWrite: false });
      var loop = new THREE.LineLoop(geo, mat); loop.renderOrder = 12;
      var cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.07, 0.18, 10),
        new THREE.MeshBasicMaterial({ color: 0xffd090, transparent: true, opacity: 0,
          depthTest: false, depthWrite: false })
      );
      cone.renderOrder = 13; cone.userData.r = r;
      loop.add(cone);
      loop.userData.cone = cone; loop.userData.r = r;
      eddyGroup.add(loop);
    });
    eddyGroup.rotation.y = Math.PI / 2; // lie in the coin's face plane, facing the coil
    eddyGroup.visible = false;
    scene.add(eddyGroup);
  }

  // ---------------------------------------------------------------------------
  // DETECTOR-SIGNAL bar — how much the metal disturbs the flux linked with the
  // coil. Grows as the metal gets closer (stronger coupling).
  // ---------------------------------------------------------------------------
  function buildFlux() {
    var g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.0, 0.1),
      new THREE.MeshBasicMaterial({ color: 0x14202c })));
    var fill = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.0, 0.12),
      new THREE.MeshBasicMaterial({ color: 0xffd257 }));
    fill.geometry.translate(0, 1.0, 0); fill.position.y = -1.0; fill.scale.y = 0.02;
    g.add(fill);
    g.position.set(COIL_X - 1.9, 0, 0); g.visible = false;
    scene.add(g);
    fluxBar = g; fluxBar.userData.fill = fill;

    labels.flux = makeTextSprite('Detector signal (∝ ΔΦ)', { color: '#ffd257', scale: 1.5 });
    labels.flux.position.set(COIL_X - 1.9, -1.55, 0); // below the bar, clear of the coil label
    labels.flux.visible = false;
    scene.add(labels.flux);
  }

  // ---------------------------------------------------------------------------
  // Live sine wave (the AC current), drawn near the coil.
  // ---------------------------------------------------------------------------
  function buildSine() {
    var N = 90;
    for (var i = 0; i < N; i++) sineData.push(0);
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    var mat = new THREE.LineBasicMaterial({ color: 0x7affc0, transparent: true, opacity: 0.95 });
    sineLine = new THREE.Line(geo, mat);
    sineLine.position.set(COIL_X - 0.05, -2.1, 0);
    sineLine.visible = false;
    scene.add(sineLine);
  }
  function updateSine() {
    var N = sineData.length, pos = sineLine.geometry.attributes.position.array;
    sineData.push(Math.sin(state.phase)); sineData.shift();
    for (var i = 0; i < N; i++) {
      pos[i * 3] = (i / (N - 1)) * 2.6 - 1.3;
      pos[i * 3 + 1] = sineData[i] * 0.32;
      pos[i * 3 + 2] = 0;
    }
    sineLine.geometry.attributes.position.needsUpdate = true;
  }

  // ---------------------------------------------------------------------------
  // SETUP
  // ---------------------------------------------------------------------------
  function init(onReady) {
    THREE = global.THREE;
    var canvas = document.getElementById('act2-canvas');
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    resize();

    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0a0e14, 0.02);
    orbit.target = new THREE.Vector3(-0.3, 0, 0);

    camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 100);
    positionCamera();

    scene.add(new THREE.AmbientLight(0x5a6b7d, 0.9));
    scene.add(new THREE.HemisphereLight(0x9fc4ff, 0x243040, 0.7));
    var key = new THREE.DirectionalLight(0xffffff, 1.1); key.position.set(4, 6, 6); scene.add(key);
    var rim = new THREE.DirectionalLight(0x66aaff, 0.6); rim.position.set(-6, 2, -4); scene.add(rim);
    var pt = new THREE.PointLight(0x57e0ff, 0.7, 20); pt.position.set(COIL_X, 0, 2); scene.add(pt);

    var grid = new THREE.GridHelper(24, 24, 0x2a4053, 0x1a2836);
    grid.position.y = -2.7; scene.add(grid);

    buildField();
    buildCoil();
    buildCoin();
    buildEddy();
    buildFlux();
    buildSine();

    clock = new THREE.Clock();
    _tmp = new THREE.Vector3();
    window.addEventListener('resize', resize);
    setupInteraction(canvas);

    animate();
    requestAnimationFrame(function () { if (onReady) onReady(); startNarration(); });
  }

  function positionCamera() {
    var t = orbit.target;
    camera.position.set(
      t.x + orbit.radius * Math.sin(orbit.phi) * Math.sin(orbit.theta),
      t.y + orbit.radius * Math.cos(orbit.phi),
      t.z + orbit.radius * Math.sin(orbit.phi) * Math.cos(orbit.theta)
    );
    camera.lookAt(t);
  }
  function resize() {
    var w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    if (camera) { camera.aspect = w / h; camera.updateProjectionMatrix(); }
  }

  // ---------------------------------------------------------------------------
  // RENDER LOOP — everything is driven by the single AC phase, so the visuals
  // stay physically consistent with each other.
  // ---------------------------------------------------------------------------
  var _tmp;
  function animate() {
    raf = requestAnimationFrame(animate);
    var dt = clock.getDelta();
    state.phase += AC_OMEGA * dt;

    var I  = Math.sin(state.phase);   // coil current  ∝ sin(ωt)
    var dI = Math.cos(state.phase);   // dI/dt  ∝ cos(ωt)  -> drives induction
    var absI = Math.abs(I);
    var sgnI = I >= 0 ? 1 : -1;

    // coupling with the metal (falls off with distance)
    state.gap = coin ? (coin.position.x - COIL_X) : state.gap;
    state.strength = clamp(Math.pow(1.7 / Math.max(0.7, state.gap), 2), 0, 1);

    // Coil glow pulses with |current|
    if (state.showAC && coilMat) {
      var glow = 0.12 + 0.9 * absI;
      coilMat.emissive.setRGB(glow * 0.55, glow * 0.28, 0.02);
    }

    // Coil's magnetic field: axis arrow length ∝ |I|, direction flips with I.
    // Kept short (near the coil) so it never overlaps the eddy arrow at the coin.
    if (coilAxisArrow && coilAxisArrow.visible) {
      var L = 0.45 + 0.65 * absI;
      coilAxisArrow.scale.x = sgnI * (L / coilAxisArrow.userData.len);
      coilAxisArrow.userData.mat.opacity = 0.35 + 0.6 * absI;
    }

    // Field lines: brightness ∝ |I|; arrowheads flip direction with I.
    if (fieldGroup && fieldGroup.visible) {
      var op = 0.12 + 0.7 * absI;
      for (var i = 0; i < fieldLines.length; i++) {
        var fl = fieldLines[i];
        fl.line.material.opacity = op;
        fl.cone.material.opacity = op;
        // point the arrowhead along the circulation direction (× current sign)
        orient(fl.cone, fl.tan.clone().multiplyScalar(sgnI));
      }
    }

    // Eddy currents & Lenz's opposing field
    if (eddyGroup && eddyGroup.visible) {
      coin.getWorldPosition(_tmp);
      eddyGroup.position.copy(_tmp);
      eddyGroup.position.x -= 0.12;                 // sit on the coil-facing face
      var eddyOp = clamp(0.2 + state.strength * 0.9, 0, 1) * (0.5 + 0.5 * Math.abs(dI));
      // Eddy currents oppose the CHANGE, so their sense tracks -dI/dt.
      var eddyDir = dI >= 0 ? -1 : 1;
      state._spin = (state._spin || 0) + eddyDir * dt * 2.6 * (0.4 + state.strength);
      for (var j = 0; j < eddyGroup.children.length; j++) {
        var loop = eddyGroup.children[j], r = loop.userData.r, cone = loop.userData.cone;
        loop.material.opacity = eddyOp; cone.material.opacity = eddyOp;
        var ang = state._spin + j * 0.7;
        cone.position.set(Math.cos(ang) * r, Math.sin(ang) * r, 0);
        cone.rotation.z = ang + (eddyDir > 0 ? Math.PI / 2 : -Math.PI / 2);
      }
      // The opposing field arrow: sits at the coin, points OPPOSITE the coil
      // field arrow (this is the visual statement of Lenz's law).
      if (eddyAxisArrow.visible) {
        // sits just off the coin's face and points OPPOSITE to the coil field
        // arrow — kept short so the two arrows read as clearly opposing.
        eddyAxisArrow.position.copy(_tmp); eddyAxisArrow.position.x -= 0.22;
        var eL = (0.3 + 0.5 * state.strength * absI);
        eddyAxisArrow.scale.x = -sgnI * (eL / eddyAxisArrow.userData.len);
        eddyAxisArrow.userData.mat.opacity = clamp(0.3 + state.strength, 0, 1) * (0.4 + 0.6 * absI);
      }
      if (labels.eddy.visible) labels.eddy.position.set(coin.position.x, 1.35, 0);
    }

    // Detector-signal bar: grows with coupling (proximity), small AC shimmer.
    if (fluxBar && fluxBar.visible) {
      var sig = clamp(state.strength * (0.85 + 0.15 * absI), 0.02, 1);
      fluxBar.userData.fill.scale.y = sig;
      fluxBar.userData.fill.material.color.setHSL(0.14 - 0.14 * sig, 0.9, 0.55);
      updateSignalReadout(sig);
    }

    if (state.showAC && sineLine.visible) updateSine();
    if (labels.metal && coin && labels.metal.visible) labels.metal.position.set(coin.position.x, 1.35, 0);

    renderer.render(scene, camera);
  }

  function updateSignalReadout(sig) {
    var el = document.getElementById('coil-label');
    if (!el.classList.contains('visible')) return;
    project(new THREE.Vector3(COIL_X - 1.9, 1.25, 0), el);   // sits just above the signal bar
    el.innerHTML = 'signal ≈ ' + Math.round(sig * 100) + '%';
  }
  function project(v3, el) {
    var v = v3.clone().project(camera);
    el.style.left = (v.x * 0.5 + 0.5) * window.innerWidth + 'px';
    el.style.top = (-v.y * 0.5 + 0.5) * window.innerHeight + 'px';
    el.style.transform = 'translate(-50%,-50%)';
  }

  // ---------------------------------------------------------------------------
  // INTERACTION — drag the coin along X (or orbit the camera on empty space).
  // ---------------------------------------------------------------------------
  var dragging = null, lastPointer = { x: 0, y: 0 }, ray, ndc, dragPlane;
  function setupInteraction(canvas) {
    ray = new THREE.Raycaster(); ndc = new THREE.Vector2();
    dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

    canvas.addEventListener('pointerdown', function (e) {
      lastPointer.x = e.clientX; lastPointer.y = e.clientY;
      ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
      ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;
      ray.setFromCamera(ndc, camera);
      var hit = state.interactive && coin ? ray.intersectObject(coin, true) : [];
      dragging = hit.length ? 'coin' : 'orbit';
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      if (dragging === 'coin') {
        ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
        ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;
        ray.setFromCamera(ndc, camera);
        var pt = new THREE.Vector3();
        if (ray.ray.intersectPlane(dragPlane, pt)) {
          var gap = clamp(pt.x - COIL_X, 1.2, 4.0); // keep the coin nicely framed
          coin.position.x = COIL_X + gap; syncSliderFromGap(gap);
        }
      } else {
        var dx = e.clientX - lastPointer.x, dy = e.clientY - lastPointer.y;
        orbit.theta -= dx * 0.005;
        orbit.phi = clamp(orbit.phi - dy * 0.005, 0.35, Math.PI - 0.35);
        positionCamera();
        lastPointer.x = e.clientX; lastPointer.y = e.clientY;
      }
    });
    var end = function () { dragging = null; };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointerleave', end);
    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      orbit.radius = clamp(orbit.radius + (e.deltaY > 0 ? 0.5 : -0.5), 4, 16);
      positionCamera();
    }, { passive: false });

    var slider = document.getElementById('dist-slider');
    slider.addEventListener('input', function () {
      var gap = 1.2 + (slider.value / 100) * 2.8; // 1.2 (close) .. 4.0 (far)
      if (coin) coin.position.x = COIL_X + gap;
    });
  }
  function syncSliderFromGap(gap) {
    document.getElementById('dist-slider').value = Math.round(((gap - 1.2) / 2.8) * 100);
  }

  // ---------------------------------------------------------------------------
  // NARRATION — one clear line per beat, no jargon codes. Each beat switches on
  // the matching visuals so words and picture always agree.
  // ---------------------------------------------------------------------------
  function startNarration() {
    Dialogue.show('Guard', 'This is the heart of the scanner — a <b>coil</b> made of many turns of copper wire.',
      { color: '#ffd36b' });
    Dialogue.onNext(b_ac, 'Next ▸');
  }
  function b_ac() {
    state.showAC = true; labels.ac.visible = true; sineLine.visible = true;
    Dialogue.show('Guard', 'The coil is fed with <b>alternating current</b> — the current keeps reversing back and forth, as the sine wave shows.',
      { color: '#ffd36b' });
    Dialogue.onNext(b_field, 'Next ▸');
  }
  function b_field() {
    state.showField = true; fieldGroup.visible = true; coilAxisArrow.visible = true;
    Dialogue.show('Guard', 'A current makes a <b>magnetic field</b>. Because the current keeps changing, the field grows, collapses and <b>reverses</b> — watch the field lines and the central arrow flip.',
      { color: '#ffd36b' });
    Dialogue.onNext(b_eddy, 'Next ▸');
  }
  function b_eddy() {
    state.showEddy = true; eddyGroup.visible = true;
    labels.metal.visible = false; labels.eddy.visible = true;   // swap label (no overlap)
    Dialogue.show('Guard', 'Put metal in that changing field and it stirs up little circulating currents inside the metal — <b>eddy currents</b>.',
      { color: '#ffd36b' });
    Dialogue.onNext(b_lenz, 'Next ▸');
  }
  function b_lenz() {
    eddyAxisArrow.visible = true;
    Dialogue.show('Guard', '<b>Lenz\'s law:</b> the eddy currents flow so their own field (orange arrow) points <b>opposite</b> to the coil\'s field (blue arrow) — they always oppose the change.',
      { color: '#ffd36b' });
    Dialogue.onNext(b_flux, 'Next ▸');
  }
  function b_flux() {
    state.showFlux = true; fluxBar.visible = true; labels.flux.visible = true;
    document.getElementById('coil-label').classList.add('visible');
    Dialogue.show('Guard', 'This opposition changes the <b>magnetic flux</b> linked with the coil. The nearer the metal, the bigger the change — see the signal bar rise.',
      { color: '#ffd36b' });
    Dialogue.onNext(b_formula, 'Next ▸');
  }
  function b_formula() {
    Dialogue.show('', 'ε = −N (dΦ/dt)', { formula: true });
    Dialogue.onNext(b_faraday, 'What does it mean? ▸');
  }
  function b_faraday() {
    Dialogue.show('Guard', 'A changing flux induces a <b>voltage (EMF)</b> in the coil — that is <b>Faraday\'s law</b>. The circuit senses this change and sets off the alarm you heard.',
      { color: '#ffd36b' });
    Dialogue.onNext(b_interactive, 'Try it myself ▸');
  }
  function b_interactive() {
    state.interactive = true;
    document.getElementById('lab-controls').classList.add('visible');
    Dialogue.show('', '🧪 <b>Your turn:</b> drag the coin (or use the slider) to change the distance. Closer ⇒ stronger eddy currents and a bigger flux change. Drag empty space to orbit.');
    Dialogue.hideNext();
  }

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function stop() { if (raf) cancelAnimationFrame(raf); }

  global.SIM = global.SIM || {};
  global.SIM.Act2 = { init: init, stop: stop };
})(window);
