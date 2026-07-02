# Handheld Security Scanner — Electromagnetic Induction in Action

A self-contained, two-act interactive web app for a CBSE Class 12 Physics
project.

- **Act 1** — a 2D animated cinematic (SVG): a visitor walks through a mall
  security gate, the guard sweeps a handheld scanner, and it beeps on detecting
  metal.
- **Act 2** — a 3D explainer (Three.js): the scanner coil and a metal object,
  with the induction physics (AC current → changing field → eddy currents →
  changing flux → induced EMF) animated on top, then left **interactive**.

---

## How to run

### Simplest (what you'll do at the exam)
Just **double-click `index.html`** to open it in any modern browser
(Chrome/Edge/Firefox). No install, no build step, no server needed.

- **Turn your volume on** — the beep and the coil hum use the Web Audio API
  (generated in code, no sound files).
- Click **▶ Begin**, then use the on-screen buttons (**Enter Mall**,
  **Approach Gate**, **Begin Scan**, **Next**) to control the pacing yourself.

### Optional: run via a tiny local server (for development)
```
node server.js
```
then open `http://localhost:5050`. This is only a convenience for editing; the
project does **not** need it to run.

---

## ⚠ Internet / offline (READ THIS before the board practical)

- **Act 1 needs NOTHING external.** It uses only my own code and works fully
  offline. The 2D scene, character animation, walk cycle, scan, beep and
  dialogue all run with zero libraries.
- **Act 2 needs Three.js**, loaded from a CDN. The app tries three CDNs and
  then a **local `/vendor/three.min.js`** fallback, in this order:
  1. cdnjs, 2. unpkg, 3. jsDelivr, 4. `vendor/three.min.js` (offline copy).

### To guarantee Act 2 works with NO internet (do this at home once):
1. Open this URL in a browser:
   `https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js`
2. Save the page as **`three.min.js`** (Ctrl+S → "Save as").
3. Put that file into the **`vendor/`** folder next to `index.html`, so the
   path is `vendor/three.min.js`.

Once that file is present, the whole project (both acts) runs with the
network cable unplugged. See `vendor/README.txt` for the same steps.

> Tip: test it offline at home — disable Wi-Fi, open `index.html`, and confirm
> Act 2 still loads the 3D coil.

---

## Controls

| Where | Control | Does |
|---|---|---|
| Both acts | Buttons in the bottom bar / Enter or Space | advance to the next beat |
| Act 2 lab | **drag the coin** | move metal closer/farther |
| Act 2 lab | **distance slider** | same, via a slider |
| Act 2 lab | **drag empty space** | orbit the camera |
| Act 2 lab | **mouse wheel** | zoom in/out |

---

## File structure

```
index.html          Entry point + the Three.js CDN/vendor loader
style.css           Layout + the slim bottom dialogue bar + lab controls
js/tween.js         Hand-written tween/timeline/ticker engine (no libraries)
js/dialogue.js      The shared slim bottom subtitle bar (both acts use it)
js/act1-scene.js    Act 1: SVG mall scene, characters, walk cycle, scan, beep
js/act2-scene.js    Act 2: Three.js coil + coin + field/eddy/flux physics
js/main.js          Orchestrator: Web Audio beep, Act 1 → Act 2 hand-off
vendor/             Put three.min.js here for offline use (see above)
server.js           Optional dev-only static server (not needed to run)
NOTES_FOR_VIVA.md   CBSE-term explanation of every animation + all formulas
```

All physics is commented **inline** in the JS files (search for "Ch 4/5/6/7")
so you can explain any part of the code to the examiner.

---

## Physics shown (summary — full detail in NOTES_FOR_VIVA.md)

- **Ch 7:** the coil is driven by **alternating current** (sine wave; peak/RMS).
- **Ch 4/5:** a coil produces a **magnetic field** (field lines).
- **Ch 6 (core):** a **changing** field induces **eddy currents** in the metal
  (**Lenz's law** — they oppose the change); this changes the **flux Φ** /
  **mutual inductance**, inducing an **EMF**: **ε = −N (dΦ/dt)** (**Faraday's
  law**). This is what the detector senses.
- **Ch 8:** deliberately *not* invoked — this is near-field induction, not an
  EM wave.

---

## Browser support
Any current Chrome, Edge, or Firefox. Needs WebGL (for Act 2) and Web Audio
(for the beep) — both standard for years. If Act 2 shows a "Three.js could not
load" message, follow the offline/vendor steps above.
