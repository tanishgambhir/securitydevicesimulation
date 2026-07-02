# NOTES FOR VIVA — Handheld Security Scanner (Electromagnetic Induction)

CBSE Class 12 Physics. Use this to prepare verbal answers. Every on-screen
element below maps to a syllabus concept, with the definition you can give and
the exact formula involved. Chapters: **Ch 4** Moving Charges & Magnetism,
**Ch 5** Magnetism & Matter, **Ch 6** Electromagnetic Induction (core),
**Ch 7** Alternating Current.

---

## 1. The big idea (one-line answer)
> "A metal detector works by **electromagnetic induction**. A coil carrying
> **alternating current** produces a **changing magnetic field**. When metal
> comes near, this changing field induces **eddy currents** in the metal
> (Lenz's law). Those eddy currents change the **magnetic flux** linked with
> the coil, which by **Faraday's law** changes the induced **EMF** — the
> circuit senses this change and sounds the alarm."

---

## 2. What each animation shows

### Act 1 (the 2D scene) — the "what"
- **Walk-through gate + handheld wand:** both are induction devices. The gate
  has sensing coils in its pillars; the wand has a coil in its head.
- **The beep + flux ripple:** a metal object was detected — i.e. the flux
  sensed by the coil changed. (Teaser only; the "why" is Act 2.)

### Act 2 (the 3D explainer) — the "how"

(Note: the on-screen text never shows chapter codes — those are only here, for your prep.)

| On screen | Concept | Chapter | What to say |
|---|---|---|---|
| Copper helix labelled "Coil (many turns) — driven by AC" | A coil / solenoid | Ch 4/6 | "Many turns of wire. Current in it makes a magnetic field like a bar magnet." |
| Green "AC source" + live sine wave | Alternating current | Ch 7 | "The current varies as I = I₀ sin(ωt). It keeps reversing, so it is *changing*." |
| Closed field lines threading the coil (dense inside, looping outside), plus a **blue axis arrow** that grows/shrinks and flips | Magnetic field of a solenoid | Ch 4/5 | "These are the coil's field lines — like a bar magnet: straight and strong inside, looping back outside. The blue arrow is the field's strength and direction; it flips because the AC current reverses." |
| Orange loops + circulating arrows on the coin | **Eddy currents** | Ch 6 | "The changing field induces closed loops of current in the metal — eddy currents." |
| **Orange axis arrow** on the coin, always opposite the blue one | **Lenz's law** | Ch 6 | "By Lenz's law the eddy currents flow so their own field opposes the coil's field — the orange arrow always points opposite to the blue one." |
| "Detector signal (∝ ΔΦ)" bar (yellow→red) | Magnetic flux / mutual inductance | Ch 6 | "The eddy currents disturb the flux Φ linked with the coil — i.e. its mutual inductance changes. The bar shows how big that change is." |
| ε = −N (dΦ/dt) | **Faraday's law** | Ch 6 | "The changing flux induces an EMF in the coil. That change is what the detector's circuit registers." |
| Slider / drag the coin | Distance dependence | Ch 6 | "Closer metal ⇒ stronger coupling ⇒ larger eddy currents ⇒ bigger flux change ⇒ bigger detected signal." |

**One subtlety an examiner might probe:** the animation shows the eddy field as *always* opposite to the coil field (the standard textbook picture of "the induced current opposes the applied field"). Strictly, Lenz's law says the induced current opposes the *change* in flux — so the eddy field is opposite while the coil's field is *rising* and briefly aligned while it is *falling*. The net effect over a cycle is that the eddy currents always drain energy and oppose the coil, which is what the detector senses. The simplified "always opposite" picture is the accepted Class 12 way to show it.

---

## 3. Key formulas (know these cold)

- **Faraday's law (the headline):**
  ε = −N (dΦ/dt)
  ε = induced EMF, N = number of turns, Φ = magnetic flux through one turn,
  t = time. The minus sign is **Lenz's law**.

- **Magnetic flux:** Φ = B·A·cosθ = **B A cosθ** (Wb, weber). Flux is the number
  of field lines through a given area.

- **Lenz's law:** the induced current always flows in the direction that
  **opposes the change** in flux that produced it (energy conservation).

- **AC current:** I = I₀ sin(ωt), where I₀ = peak current, ω = 2πf.
  - **RMS value:** I_rms = I₀/√2 (the "effective" value; ~0.707 I₀).
  - RMS voltage similarly V_rms = V₀/√2.

- **Self-induction:** EMF = −L (dI/dt); L = self-inductance (henry, H).
- **Mutual induction:** EMF₂ = −M (dI₁/dt); M = mutual inductance. The coil and
  the nearby metal are magnetically coupled — the metal's response changes the
  effective inductance the coil "sees", which is what is detected.

---

## 4. Why AC and not DC? (common viva question)
A **steady (DC) current makes a steady field → dΦ/dt = 0 → no induced EMF** and
no eddy currents to detect. Only a **changing** current (AC) gives a changing
flux, which is required by Faraday's law for any induction to happen.

## 5. Why does metal get detected but (say) plastic doesn't?
Eddy currents can only flow in a **conductor**. Metals conduct, so eddy currents
form and disturb the flux. Non-conductors (plastic, cloth) carry no eddy
currents, so the coil's flux is essentially unchanged — no alarm.
(Ferromagnetic metals like iron respond even more strongly because they also
concentrate the field — Ch 5.)

## 6. Where does the minus sign come from?
It is **Lenz's law** expressing **conservation of energy**: if the induced
effect *aided* the change instead of opposing it, energy would be created from
nothing. The induced current must oppose its cause.

## 7. Likely rapid-fire questions & short answers
- *Define EMF.* Energy given per unit charge by the source; here it is
  **induced** by a changing flux. Unit: volt.
- *What is an eddy current?* Circulating induced currents set up in the body of
  a conductor when the magnetic flux through it changes.
- *Unit of magnetic flux?* Weber (Wb). 1 Wb = 1 T·m².
- *Unit of inductance?* Henry (H).
- *What does N stand for and why does it matter?* Number of turns; the EMF is N
  times the per-turn rate of change of flux, so more turns → larger EMF.
- *Peak vs RMS?* Peak = maximum value I₀; RMS = I₀/√2, the DC-equivalent
  heating value.
- *Is any of this an EM wave (Ch 8)?* No — this is near-field induction, not
  radiation. (We deliberately do **not** call it an EM wave.)

## 8. Honest scope note (so you're never caught out)
This project models the detector **qualitatively**. The visuals (field-line
pulsing, eddy loops, the Φ bar) are schematic representations of the correct
physics, not a numerically exact field solution. The relationships shown —
changing current → changing field → eddy currents opposing (Lenz) → changing
flux → induced EMF (Faraday), and stronger effect at shorter distance — are all
faithful to the syllabus.
