import { clamp, lerp, easeIO, easeOut } from './config.js';
import { state } from './state.js';

// ============================================================================
// 2. FULL 23-BEAT, 10-STEP, 206s MASTER LESSON (00:00 → 03:26)
//    1:1 teaching-tray parity with taylor-series.html inside one 3D world:
//    live anchor tethers, inline colored underlines, presets & linked insets!
// ============================================================================
const SCENES = [
  // ── STEP 1: THE FOGGY LAUNCH (20.5s) ──────────────────────────────────────
  {
    id: 'b01', step: 1, raw: 8.2, settle: 1.8, label: 'The Foggy Launch', sub: 'Pad ignition · 90° vertical liftoff', dot: '#8b3626', accent: '#7d5a1c', cam: 'pad',
    eq: String.raw`\textcolor{#1e4b85}{f(t) = e^t}\qquad \textcolor{#7d5a1c}{t}\ \text{(s)}`,
    whyQ: 'What IS a Taylor polynomial in plain English?',
    whyA: 'It is a blind-forecast machine: measure everything you can at ONE clear instant (position, speed, acceleration, jerk…) and extrapolate where the curve must go next.',
    phrases: [
      { at: 0.00, ink: '#7d5a1c', anchor: 'rocket', piece: 'p0', hl: '90° straight up', text: 'The rocket lifts off strictly 90° straight up, clearing all four lightning masts.' },
      { at: 0.50, ink: '#1e4b85', anchor: 'rocket', piece: 'true', hl: 'curved trail upward', text: 'Follow its curved trail upward: time runs right, height climbs toward the clouds.' },
    ],
    eval: (u) => ({ launchU: u < 0.16 ? 0 : Math.pow((u - 0.16) / 0.84, 1.32), arms: clamp((u - 0.12) / 0.14, 0, 1), ignited: u >= 0.10, cloudLift: 0, axesAlpha: 0, drawT: 0 }),
  },
  {
    id: 'b02', step: 1, raw: 8.5, settle: 2.0, label: 'Last Optical Contact', sub: 'Cloud fade at A(0, 1)', dot: '#1e4b85', accent: '#1e4b85', cam: 'shore',
    eq: String.raw`A = (\textcolor{#7d5a1c}{0},\,\textcolor{#1e4b85}{1})\qquad f(\textcolor{#7d5a1c}{0}) = \textcolor{#1e4b85}{1}`,
    whyQ: 'Why start with a rocket vanishing into clouds?',
    whyA: 'A calculator computing eᵗ has the exact same problem: it has no peek inside the cloud — only local arithmetic built from what we know at t = 0.',
    phrases: [
      { at: 0.00, ink: '#1e4b85', anchor: 'rocket', piece: 'true', hl: 'solid overcast clouds', text: 'Pull back across the lagoon: solid overcast clouds swallow the climbing rocket.' },
      { at: 0.48, ink: '#7d5a1c', anchor: 'ptA', piece: 'p0', hl: 'A(0, 1)', text: 'The last clear frame shows A(0, 1). Anchor our coordinate frame right at A.' },
    ],
    eval: (u) => ({
      launchU: lerp(0.28, 1.18, easeIO(u)), arms: 1, ignited: true, cloudLift: 0,
      axesAlpha: easeOut((u - 0.54) / 0.46), focusA: clamp((u - 0.52) / 0.48, 0, 1),
      drawT: 0, showP0: 0,
    }),
  },

  // ── STEP 2: CONSTANT HOLD & SPEEDOMETER (35.0s) ───────────────────────────
  {
    id: 'b03', step: 2, raw: 7.7, settle: 1.8, label: 'Blind Hold · P₀(t) = 1', sub: 'Lift cloud veil → space', dot: '#7d5a1c', accent: '#7d5a1c', cam: 'shore',
    eq: String.raw`\textcolor{#7d5a1c}{P_0(t) = 1}\qquad (\textcolor{#8b3626}{\text{height only}})`,
    whyQ: 'Why does a constant guess fail right away?',
    whyA: 'A single altitude reading assumes zero climb speed. The instant we lift the cloud veil into space, the real accelerating rocket leaves our flat line far below.',
    presets: { label: 't', key: 'lessonT', items: [['0 s', 0], ['0.5 s', 0.5], ['1.5 s', 1.5]] },
    phrases: [
      { at: 0.00, ink: '#7d5a1c', anchor: 'forecast', piece: 'p0', hl: 'P₀(t) = 1', text: 'Blind inside the clouds, height alone freezes our forecast rocket at P₀(t) = 1.' },
      { at: 0.50, ink: '#8b3626', anchor: 'gap', piece: 'err', hl: 'soared far higher', text: 'Lift the veil — above Earth’s atmosphere, the real rocket soared far higher!' },
    ],
    eval: (u) => ({
      launchU: 1.25, arms: 1, ignited: true, axesAlpha: 1, tAxisGrow: easeOut(u / 0.25),
      showP0: 1, drawT: state.overrideT ?? lerp(0.05, 1.5, easeIO(clamp((u - 0.05) / 0.55, 0, 1))),
      cloudLift: easeIO(clamp((u - 0.42) / 0.34, 0, 1)),
      showTrue: clamp((u - 0.44) / 0.22, 0, 1), focusA: 0.35, gapDeg: 0,
    }),
  },
  {
    id: 'b04', step: 2, raw: 6.8, settle: 1.7, label: 'Add the Speedometer', sub: 'Pivot P₀ into P₁(t) = 1 + t', dot: '#573a78', accent: '#573a78', cam: 'shore',
    eq: String.raw`\textcolor{#573a78}{P_1(t)} = 1 + \textcolor{#265c48}{1}\cdot \textcolor{#7d5a1c}{t}`,
    whyQ: 'Wait — the tangent line is just constant-speed forecasting?',
    whyA: 'Yes! Start height (1) plus constant speed (1) times elapsed time (t) draws a line of slope f′(0) through A: P₁(t) = f(0) + f′(0)·t.',
    presets: { label: 't', key: 'lessonT', items: [['0.25 s', 0.25], ['1.0 s', 1.0], ['1.5 s', 1.5]] },
    phrases: [
      { at: 0.00, ink: '#265c48', anchor: 'slopeTri', piece: 'p2', hl: 'climb rate is 1', text: 'Check the speedometer at A: climb rate is 1 (Δh = 1 for every Δt = 1).' },
      { at: 0.42, ink: '#573a78', anchor: 'forecast', piece: 'p1', hl: 'P₁(t) = 1 + t', text: 'Pivot P₀ smoothly around A into the tilted tangent line P₁(t) = 1 + t.' },
    ],
    eval: (u) => ({
      launchU: 1.25, arms: 1, ignited: true, axesAlpha: 1, tAxisGrow: 1, cloudLift: 0.96,
      pivotT: easeIO(clamp((u - 0.20) / 0.34, 0, 1)),
      showP0: 0.75, showSlopeTri: clamp(u / 0.28, 0, 1),
      showP1: clamp((u - 0.28) / 0.16, 0, 1), ribbonP1: clamp((u - 0.36) / 0.30, 0, 1),
      drawT: state.overrideT ?? lerp(0.05, 1.0, easeIO(clamp((u - 0.26) / 0.50, 0, 1))),
      showTrue: 1, gapDeg: 1,
      flashCurve: u > 0.62 && u < 0.90 ? 'p1' : null, flashU: clamp((u - 0.62) / 0.28, 0, 1),
    }),
  },
  {
    id: 'b05', step: 2, raw: 6.4, settle: 1.6, label: 'Why P₁ Shines Locally', sub: 'Launch Loupe · t = 0.25 s', dot: '#573a78', accent: '#573a78', cam: 'plates',
    eq: String.raw`\textcolor{#573a78}{P_1(0.25) = 1.25} \approx \textcolor{#1e4b85}{e^{0.25} = 1.28}`,
    whyQ: 'Why does P₁ stay so accurate near t = 0?',
    whyA: 'At small elapsed times, t² is tiny (0.25² = 0.0625, so ½t² ≈ 0.03). Constant speed dominates close to A — error drops from 28 cm down to just 3 cm!',
    presets: { label: 't', key: 'lessonT', items: [['0.1 s', 0.1], ['0.25 s', 0.25], ['0.5 s', 0.5]] },
    phrases: [
      { at: 0.00, ink: '#573a78', anchor: 'inset', piece: 'p1', hl: 'Launch Loupe', text: 'Zoom in on the Launch Loupe at t = 0.25 s: both rockets sit almost touching.' },
      { at: 0.48, ink: '#265c48', anchor: 'gap', piece: 'err', hl: '0.28 down to just 0.03', text: 'Adding launch speed slashes the miss from 0.28 down to just 0.03!' },
    ],
    eval: (u) => ({
      launchU: 1.25, arms: 1, ignited: true, axesAlpha: 1, tAxisGrow: 1, cloudLift: 0.96,
      showP0: 0.35, showP1: 1, ribbonP1: 0.85, showSlopeTri: 0.45,
      drawT: state.overrideT ?? lerp(0.18, 0.45, easeIO(clamp(u / 0.65, 0, 1))),
      showTrue: 1, gapDeg: 1, plate: 'loupe', plateAlpha: 1,
    }),
  },
  {
    id: 'b06', step: 2, raw: 7.2, settle: 1.8, label: 'P₁ Fails Farther Out', sub: 'Past t = 1.0 & backward t < 0', dot: '#8b3626', accent: '#8b3626', cam: 'shore',
    eq: String.raw`P_1''(t) = 0 \neq 1 \;\Rightarrow\; \textcolor{#8b3626}{\text{gap grows}}`,
    whyQ: 'Why does the straight line miss on both sides of t = 0?',
    whyA: 'Positive acceleration curves eᵗ upward everywhere. A straight line has zero curvature, so it falls beneath eᵗ both forward and backward in time!',
    presets: { label: 't', key: 'lessonT', items: [['−1.0 s', -1.0], ['0.25 s', 0.25], ['1.5 s', 1.5]] },
    whatIf: [{ label: 'Test t = −1.0', key: 'backT', val: -1.0, outcome: 'Even backward at t = −1.0, P₁ dives to 0 while e⁻¹ ≈ 0.37 stays strictly above it!' }],
    checkpoint: 'Click t = −1.0 above to verify P₁ misses on both sides of A.',
    phrases: [
      { at: 0.00, ink: '#8b3626', anchor: 'rocket', piece: 'true', hl: 'pulls steeply above', text: 'Fly P₁ past one second: the accelerating real rocket pulls steeply above.' },
      { at: 0.50, ink: '#8b3626', anchor: 'gap', piece: 'err', hl: 'forecast must bend', text: 'Straight lines have zero curvature — to hug eᵗ, our forecast must bend!' },
    ],
    eval: (u) => ({
      launchU: 1.25, arms: 1, ignited: true, axesAlpha: 1, tAxisGrow: 1, cloudLift: 0.96,
      showP0: 0.3, showP1: 1, ribbonP1: 0.75,
      drawT: state.overrideT ?? lerp(0.45, 1.5, easeIO(clamp(u / 0.58, 0, 1))),
      showTrue: 1, gapDeg: 1,
    }),
  },

  // ── STEP 3: BENDING WITH c₂t² (18.0s) ─────────────────────────────────────
  {
    id: 'b07', step: 3, raw: 6.8, settle: 1.7, label: 'Stacking +c₂t²', sub: 'Bend P₁ with a parabolic ribbon', dot: '#265c48', accent: '#265c48', cam: 'plates',
    eq: String.raw`P(t) = 1 + t + \textcolor{#265c48}{c_2}\,t^2`,
    whyQ: 'Why stack t² specifically for acceleration?',
    whyA: 'A constant has 0 slope, t has constant slope, and t² is the simplest curve whose slope rises steadily — adding a vertical parabolic wedge on top of P₁.',
    presets: { label: 'c₂', key: 'lessonC2', items: [['0', 0], ['0.35', 0.35], ['0.5', 0.5], ['1.0', 1.0]] },
    phrases: [
      { at: 0.00, ink: '#265c48', anchor: 'bandP2', piece: 'p2', hl: 'sage +c₂t² ribbon', text: 'The recorder also measured acceleration f″(0) = 1. Stack a sage +c₂t² ribbon.' },
      { at: 0.48, ink: '#265c48', anchor: 'inset', piece: 'p2', hl: 'Launch Loupe', text: 'Watch the Launch Loupe: t² adds upward bend while keeping A(0, 1) locked.' },
    ],
    eval: (u) => ({
      launchU: 1.25, arms: 1, ignited: true, axesAlpha: 1, tAxisGrow: 1, cloudLift: 0.96,
      showP1: 0.9, showP2: 1, ribbonP2: clamp(u / 0.45, 0, 1),
      drawT: 1.5, c2: state.overrideC2 ?? lerp(0.0, 0.35, easeIO(clamp(u / 0.65, 0, 1))), showTrue: 1, gapDeg: 2,
      plate: 'loupe', plateAlpha: 1,
    }),
  },
  {
    id: 'b08', step: 3, raw: 7.5, settle: 2.0, label: 'Derivative View Seesaw', sub: 'P′(t) stays pinned at (0, 1)', dot: '#265c48', accent: '#265c48', cam: 'plates',
    eq: String.raw`P'(t) = 1 + \textcolor{#265c48}{2c_2}\,t\qquad \bigl(P'(0)=1\bigr)`,
    whyQ: 'Why does P′(t) never leave (0, 1)?',
    whyA: 'Because the derivative of c₂t² is 2c₂t, which equals 0 at t = 0! Changing c₂ pivots the speed line like a seesaw without breaking our locked launch speed.',
    presets: { label: 'c₂', key: 'lessonC2', items: [['0', 0], ['0.5', 0.5], ['1.0', 1.0]] },
    whatIf: [
      { label: 'Overshoot c₂ = 1.0', key: 'c2', val: 1.0, outcome: 'Slope 2c₂ = 2.00 — double the true acceleration! Both rockets pull apart above eᵗ.' },
      { label: 'Zero out c₂ = 0', key: 'c2', val: 0.0, outcome: 'With zero bend, P₂ collapses straight back onto the flat-slope tangent P₁(t) = 1 + t.' },
    ],
    phrases: [
      { at: 0.00, ink: '#265c48', anchor: 'inset', piece: 'p2', hl: 'Derivative View', text: 'Look at the Derivative View top-right: P′(t) = 1 + 2c₂t stays pinned at (0, 1)!' },
      { at: 0.48, ink: '#7d5a1c', anchor: 'forecast', piece: 'p2', hl: 'slope of P′(t)', text: 'Changing c₂ tilts ONLY the slope of P′(t) — leaving position and speed untouched.' },
    ],
    eval: (u) => ({
      launchU: 1.25, arms: 1, ignited: true, axesAlpha: 1, tAxisGrow: 1, cloudLift: 0.96,
      showP1: 0.85, showP2: 1, ribbonP2: 0.95, drawT: 1.5,
      c2: state.overrideC2 ?? lerp(0.12, 0.72, 0.5 - 0.5 * Math.cos(u * Math.PI * 1.4)),
      showTrue: 1, gapDeg: 2, plate: 'deriv', plateAlpha: 1,
    }),
  },

  // ── STEP 4: WHY HALF? ½at² = 1/2! (18.5s) ─────────────────────────────────
  {
    id: 'b09', step: 4, raw: 7.5, settle: 2.0, label: 'Why Half? ½at² = 1/2!', sub: 'Velocity area triangle proof', dot: '#265c48', accent: '#265c48', cam: 'plates',
    eq: String.raw`\textcolor{#265c48}{\frac{1}{2}}at^2 \;\Longleftrightarrow\; P_2(t) = 1 + t + \textcolor{#265c48}{\frac{1}{2!}}t^2`,
    whyQ: 'Why are the triangle area ½at² and calculus 1/2! the exact same half?',
    whyA: 'Steady acceleration ramps speed linearly from 0 to at. The extra distance traveled is the area of that velocity triangle — literally half the speed rectangle!',
    phrases: [
      { at: 0.00, ink: '#265c48', anchor: 'inset', piece: 'p2', hl: 'speed ramp v = at', text: 'Why ½? Extra distance from acceleration is the area under the speed ramp v = at.' },
      { at: 0.48, ink: '#7d5a1c', anchor: 'bandP2', piece: 'p2', hl: 'half the speed rectangle', text: 'That triangle fills exactly half the speed rectangle: ½ · t · (at) = ½at²!' },
    ],
    eval: (u) => ({
      launchU: 1.25, arms: 1, ignited: true, axesAlpha: 1, tAxisGrow: 1, cloudLift: 0.96,
      showP1: 0.75, showP2: 1, ribbonP2: 0.95, drawT: 1.5, c2: 0.5,
      showTrue: 1, gapDeg: 2, plate: 'area', plateAlpha: 1,
      flashCurve: u > 0.62 && u < 0.90 ? 'p2' : null, flashU: clamp((u - 0.62) / 0.28, 0, 1),
    }),
  },
  {
    id: 'b10', step: 4, raw: 7.2, settle: 1.8, label: 'Lock c₂ = 0.50', sub: 'Checkpoint · snap P′ tangent', dot: '#265c48', accent: '#265c48', cam: 'plates',
    eq: String.raw`T_2(t) = 1 + t + \textcolor{#265c48}{\frac{t^2}{2!}}\qquad (2c_2 = 1)`,
    whyQ: 'Why does T₂ still drift slightly below eᵗ at t = 1.5?',
    whyA: 'Because eᵗ keeps increasing its acceleration too (jerk f‴(0) = 1)! A parabola locks acceleration constant, so we need a cubic term next.',
    checkpoint: 'Slide c₂ to 0.50 so P′(t) kisses eᵗ at (0, 1) — or pick a quick preset.',
    inlineSlider: { key: 'c2', label: 'c₂', min: 0, max: 1, step: 0.01, target: 0.5, tol: 0.04 },
    presets: { label: 'c₂', key: 'lessonC2', items: [['0', 0], ['0.5', 0.5], ['1.0', 1.0]] },
    phrases: [
      { at: 0.00, ink: '#265c48', anchor: 'inset', piece: 'p2', hl: 'lock c₂ = 0.50', text: 'Now lock c₂ = 0.50 yourself and watch P′(t) snap tangent to f′(t) = eᵗ!' },
      { at: 0.50, ink: '#8b3626', anchor: 'gap', piece: 'err', hl: 'still higher', text: 'T₂(1.5) = 3.625 closes most of the gap — yet e¹·⁵ = 4.482 is still higher.' },
    ],
    eval: (u) => ({
      launchU: 1.25, arms: 1, ignited: true, axesAlpha: 1, tAxisGrow: 1, cloudLift: 0.96,
      showP1: 0.65, showP2: 1, ribbonP2: 0.9, drawT: 1.5, c2: state.lessonC2,
      showTrue: 1, gapDeg: 2, plate: 'deriv', plateAlpha: 1,
    }),
  },

  // ── STEP 5: JERK & WHY 3! = 6 (26.5s) ─────────────────────────────────────
  {
    id: 'b11', step: 5, raw: 6.8, settle: 1.7, label: 'Stacking +c₃t³', sub: '2nd Derivative View seesaw', dot: '#1a5663', accent: '#1a5663', cam: 'plates',
    eq: String.raw`P(t) = 1 + t + \tfrac{t^2}{2} + \textcolor{#1a5663}{c_3}\,t^3`,
    whyQ: 'Why is the 2nd-derivative plate the exact same seesaw picture?',
    whyA: 'Every time you take another derivative, the previous locked values stay pinned at (0, 1) while the newest coefficient pivots the slope freely!',
    presets: { label: 'c₃', key: 'lessonC3', items: [['0', 0], ['1/6', 1/6], ['1/3', 1/3]] },
    phrases: [
      { at: 0.00, ink: '#1a5663', anchor: 'bandP3', piece: 'p3', hl: 'teal cubic ribbon', text: 'Stack a teal cubic ribbon +c₃t³ directly on top of our quadratic T₂.' },
      { at: 0.48, ink: '#1a5663', anchor: 'inset', piece: 'p3', hl: '2nd Derivative View', text: 'Right panel: P″(t) = 1 + 6c₃t stays pinned at (0, 1) and pivots like a seesaw!' },
    ],
    eval: (u) => ({
      launchU: 1.25, arms: 1, ignited: true, axesAlpha: 1, tAxisGrow: 1, cloudLift: 0.96,
      showP1: 0.45, showP2: 0.9, showP3: 1, ribbonP3: clamp(u / 0.35, 0, 1),
      drawT: 1.5, c2: 0.5, c3: state.overrideC3 ?? lerp(0.0, 0.25, easeIO(clamp(u / 0.65, 0, 1))),
      showTrue: 1, gapDeg: 3, plate: 'd2', plateAlpha: 1,
    }),
  },
  {
    id: 'b12', step: 5, raw: 7.2, settle: 1.8, label: 'Why 3! = 6?', sub: 'Derivative cascade ×3 × 2 × 1', dot: '#1a5663', accent: '#1a5663', cam: 'plates',
    eq: String.raw`T_3(t) = 1 + t + \tfrac{t^2}{2!} + \textcolor{#1a5663}{\tfrac{t^3}{3!}}`,
    whyQ: 'Why does factorial k! appear in EVERY Taylor term?',
    whyA: 'Differentiating tᵏ pulls down k, then k−1, …, down to 1 — producing k!. Dividing by k! cancels that cascade so P⁽ᵏ⁾(0) matches f⁽ᵏ⁾(0) exactly.',
    presets: { label: 'c₃', key: 'lessonC3', items: [['0', 0], ['1/6', 1/6], ['1/3', 1/3]] },
    whatIf: [{ label: 'Try c₃ = 1/3 (forget 3!)', key: 'c3', val: 0.333, outcome: 'Without dividing by the full 3! = 6, c₃ = 1/3 bends TWICE too hard (slope 6c₃ = 2.00)!' }],
    phrases: [
      { at: 0.00, ink: '#8b3626', anchor: 'inset', piece: 'err', hl: 'c₃ = 1/3 overshoots', text: 'Test the classic trap: c₃ = 1/3 overshoots above eᵗ because 6 × 1/3 = 2!' },
      { at: 0.46, ink: '#1a5663', anchor: 'forecast', piece: 'p3', hl: '3! = 6 → c₃ = 1/6', text: 'Each derivative peels an exponent: ×3, ×2, ×1 = 3! = 6 → c₃ = 1/6.' },
    ],
    eval: (u) => ({
      launchU: 1.25, arms: 1, ignited: true, axesAlpha: 1, tAxisGrow: 1, cloudLift: 0.96,
      showP2: 0.85, showP3: 1, ribbonP3: 0.95, drawT: 1.5, c2: 0.5,
      c3: state.overrideC3 ?? (u < 0.42 ? 0.333 : lerp(0.333, 1 / 6, easeIO((u - 0.42) / 0.36))),
      showTrue: 1, gapDeg: 3, plate: 'd2', plateAlpha: 1,
      flashCurve: u > 0.78 && u < 0.98 ? 'p3' : null, flashU: clamp((u - 0.78) / 0.20, 0, 1),
    }),
  },
  {
    id: 'b13', step: 5, raw: 7.2, settle: 1.8, label: 'Drop & Restore c₃', sub: 'Deriving c_k = f⁽ᵏ⁾(0)/k!', dot: '#1a5663', accent: '#1a5663', cam: 'shore',
    eq: String.raw`c_k = \frac{\textcolor{#1e4b85}{f^{(k)}(0)}}{\textcolor{#265c48}{k!}}`,
    whyQ: 'Why does 0! equal 1?',
    whyA: 'So the very first term f⁽⁰⁾(0)/0!·x⁰ simply equals f(0) — matching the exact height at A without any special-case rule!',
    phrases: [
      { at: 0.00, ink: '#8b3626', anchor: 'gap', piece: 'err', hl: 'drop behind to 3.625', text: 'Remove the cubic term and watch the teal Forecast rocket drop behind to 3.625.' },
      { at: 0.48, ink: '#1a5663', anchor: 'forecast', piece: 'p3', hl: '÷ 3! = 6', text: 'Restore ÷ 3! = 6: every power needs its own factorial to match its derivative.' },
    ],
    eval: (u) => ({
      launchU: 1.25, arms: 1, ignited: true, axesAlpha: 1, tAxisGrow: 1, cloudLift: 0.96,
      showP1: 0.45, showP2: 0.85, showP3: 1, ribbonP3: u > 0.46 ? 0.9 : 0.1,
      drawT: 1.5, c2: 0.5, c3: u < 0.35 ? 0.0 : u < 0.62 ? lerp(0.0, 1 / 6, easeIO((u - 0.35) / 0.27)) : 1 / 6,
      showTrue: 1, gapDeg: 3,
    }),
  },

  // ── STEP 6: THE TAYLOR BLUEPRINT (8.5s) ───────────────────────────────────
  {
    id: 'b14', step: 6, raw: 6.7, settle: 1.8, label: 'The Taylor Blueprint', sub: 'One instant builds any polynomial', dot: '#1e4b85', accent: '#1e4b85', cam: 'shore',
    eq: String.raw`T_n(x) = \sum_{k=0}^{n} \frac{\textcolor{#1e4b85}{f^{(k)}(0)}}{\textcolor{#265c48}{k!}}\,x^k`,
    whyQ: 'What is the difference between Taylor and Maclaurin?',
    whyA: 'Maclaurin is just the special case centered at x = 0. Taylor works anywhere — centered at any point x = a!',
    phrases: [
      { at: 0.00, ink: '#1e4b85', anchor: 'ptA', piece: 'true', hl: 'ONE instant A', text: 'Sum those terms up to degree n: an entire polynomial built from ONE instant A.' },
      { at: 0.50, ink: '#7d5a1c', anchor: 'rocket', piece: 'p3', hl: 'next layer of bend', text: 'Position, speed, acceleration, jerk… each derivative adds the next layer of bend.' },
    ],
    eval: (u) => ({
      launchU: 1.25, arms: 1, ignited: true, axesAlpha: 1, tAxisGrow: 1, cloudLift: 0.96,
      showP0: 0.75, showP1: 0.82, showP2: 0.9, showP3: 1, showAllTips: true,
      drawT: 1.5, c2: 0.5, c3: 1 / 6, showTrue: 1, gapDeg: 3,
      flashCurve: u > 0.2 && u < 0.82 ? 'true' : null, flashU: clamp((u - 0.2) / 0.62, 0, 1),
    }),
  },

  // ── STEP 7: CONTACT ORDER & HORIZON (26.5s) ───────────────────────────────
  {
    id: 'b15', step: 7, raw: 6.8, settle: 1.7, label: 'Contact Order O(tⁿ⁺¹)', sub: 'Zoom in + Remainder Rₙ(t)', dot: '#8b3626', accent: '#8b3626', cam: 'plates',
    eq: String.raw`\textcolor{#8b3626}{R_n(t)} = e^t - T_n(t) = O\!\left(t^{n+1}\right)`,
    whyQ: 'What does contact order O(tⁿ⁺¹) actually look like?',
    whyA: 'Near t = 0, the leftover error Rₙ(t) lies flatter and flatter against the horizontal zero axis — hugging A over a wider and wider safe neighborhood.',
    phrases: [
      { at: 0.00, ink: '#8b3626', anchor: 'inset', piece: 'err', hl: 'Remainder panel', text: 'Watch the Remainder panel right: Rₙ(t) = eᵗ − Tₙ(t) flattens around launch!' },
      { at: 0.48, ink: '#265c48', anchor: 'ptA', piece: 'p2', hl: 'wider accurate window', text: 'Every extra term kills one more power of t, widening our accurate window.' },
    ],
    eval: (u) => ({
      launchU: 1.25, arms: 1, ignited: true, axesAlpha: 1, tAxisGrow: 1, cloudLift: 0.96,
      showGhosts: true, ghostN: Math.min(5, Math.floor(u * 6)),
      showP1: 0.4, showP2: 0.55, showP3: 0.75, drawT: 1.5, c2: 0.5, c3: 1 / 6,
      showTrue: 1, gapDeg: Math.min(5, Math.floor(u * 6)), plate: 'rem', plateAlpha: 1,
    }),
  },
  {
    id: 'b16', step: 7, raw: 7.2, settle: 1.8, label: 'Climbing n = 0 → 7', sub: 'Ghost trail hugs eᵗ into space', dot: '#1e4b85', accent: '#1e4b85', cam: 'plates',
    eq: String.raw`e^t \approx 1 + t + \tfrac{t^2}{2!} + \cdots + \textcolor{#265c48}{\tfrac{t^n}{n!}}`,
    whyQ: 'Why does the approximation keep improving everywhere for eᵗ?',
    whyA: 'Because factorials n! eventually crush ANY power tⁿ! Unlike 1/(1−x), eᵗ has zero poles anywhere in the complex plane.',
    presets: { label: 'n', key: 'lessonDegN', items: [['1', 1], ['3', 3], ['5', 5], ['7', 7]] },
    whatIf: [{ label: 'Compare n = 1 vs n = 7', key: 'degN', val: 1, outcome: 'At n = 1 the error at t = 1.5 explodes to 1.982; at n = 7 it collapses below 0.001!' }],
    phrases: [
      { at: 0.00, ink: '#1e4b85', anchor: 'rocket', piece: 'true', hl: 'hugs eᵗ farther', text: 'Climb degree n from 0 to 7: the ghost ribbon hugs eᵗ farther across the sky.' },
      { at: 0.50, ink: '#265c48', anchor: 'inset', piece: 'p2', hl: 'vanishes below 0.001', text: 'By n = 7, R₇(1.5) vanishes below 0.001 — indistinguishable to the naked eye!' },
    ],
    eval: (u) => ({
      launchU: 1.25, arms: 1, ignited: true, axesAlpha: 1, tAxisGrow: 1, cloudLift: 0.96,
      showGhosts: true, ghostN: state.overrideDegN ?? Math.min(7, Math.floor(u * 8)),
      showP1: 0.35, showP2: 0.45, showP3: 0.65, drawT: 1.5, c2: 0.5, c3: 1 / 6,
      showTrue: 1, gapDeg: state.overrideDegN ?? Math.min(7, Math.floor(u * 8)), plate: 'rem', plateAlpha: 1,
    }),
  },
  {
    id: 'b17', step: 7, raw: 7.2, settle: 1.8, label: 'Compute e¹·⁵ to 0.001', sub: 'Checkpoint · find lowest n', dot: '#7d5a1c', accent: '#7d5a1c', cam: 'plates',
    eq: String.raw`T_n(1.5) = \sum_{k=0}^{n} \frac{1.5^k}{k!} \;\longrightarrow\; \textcolor{#1e4b85}{4.4817}`,
    whyQ: 'Is this really how calculators compute eˣ?',
    whyA: 'Yes! With range reduction plus a short Taylor/Chebyshev polynomial, silicon hardware computes eˣ, sin(x), and cos(x) using only multiply-add arithmetic.',
    checkpoint: 'Slide degree n until |e¹·⁵ − Tₙ(1.5)| drops below 0.001.',
    inlineSlider: { key: 'degN', label: 'degree n', min: 0, max: 7, step: 1, target: 7, tol: 0.2 },
    presets: { label: 'n', key: 'lessonDegN', items: [['1', 1], ['3', 3], ['5', 5], ['7', 7]] },
    phrases: [
      { at: 0.00, ink: '#7d5a1c', anchor: 'inset', piece: 'p0', hl: 'within 0.001', text: 'Test your intuition: how many terms bring Tₙ(1.5) within 0.001 of 4.4817?' },
      { at: 0.50, ink: '#265c48', anchor: 'gap', piece: 'err', hl: 'drop flat at n = 7', text: 'Scrub degree n above — watch the Remainder panel drop flat at n = 7!' },
    ],
    eval: () => ({
      launchU: 1.25, arms: 1, ignited: true, axesAlpha: 1, tAxisGrow: 1, cloudLift: 0.96,
      showGhosts: true, ghostN: state.lessonDegN, showP1: 0.25, showP2: 0.3, showP3: 0.4,
      drawT: 1.5, c2: 0.5, c3: 1 / 6, showTrue: 1, gapDeg: state.lessonDegN, plate: 'rem', plateAlpha: 1,
    }),
  },

  // ── STEP 8: WHY cos(x) IS EVEN (26.0s) ────────────────────────────────────
  {
    id: 'b18', step: 8, raw: 7.2, settle: 1.8, label: 'Why cos(x) Is Even', sub: 'Odd terms vanish at x = 0', dot: '#573a78', accent: '#573a78', cam: 'plates',
    eq: String.raw`\cos(x) \approx 1 - \textcolor{#265c48}{\frac{x^2}{2!}} + \textcolor{#265c48}{\frac{x^4}{4!}} - \cdots`,
    whyQ: 'Why does cos(x) have NO x or x³ terms?',
    whyA: 'Because cos(x) is symmetric left-to-right! Odd powers flip sign on −x vs +x and would break that mirror balance; only even powers survive.',
    altMode: 'cosSym',
    phrases: [
      { at: 0.00, ink: '#573a78', anchor: 'altCenter', piece: 'p1', hl: 'exact same height', text: 'Swing equal angles left and right on cos(x): both sides trace the exact same height.' },
      { at: 0.48, ink: '#265c48', anchor: 'inset', piece: 'p2', hl: 'pure even terms', text: 'Because sin(0) = 0, every odd derivative vanishes — leaving pure even terms!' },
    ],
    eval: (u) => ({ launchU: 1.25, arms: 1, ignited: true, cloudLift: 0.96, altN: Math.min(6, Math.floor(u * 3.5) * 2), plate: 'cosrem', plateAlpha: 1 }),
  },
  {
    id: 'b19', step: 8, raw: 6.8, settle: 1.7, label: 'Wave Remainder Balance', sub: 'Alternating signs +, −, +, −', dot: '#573a78', accent: '#573a78', cam: 'plates',
    eq: String.raw`T_6(x) = 1 - \tfrac{x^2}{2!} + \tfrac{x^4}{4!} - \textcolor{#265c48}{\tfrac{x^6}{6!}}`,
    whyQ: 'Why do the signs alternate +, −, +, −?',
    whyA: 'Cosine’s derivatives cycle +1, 0, −1, 0, +1, 0, −1… Every even step bends the curve back toward the wave instead of flying away!',
    altMode: 'cosSym',
    phrases: [
      { at: 0.00, ink: '#8b3626', anchor: 'inset', piece: 'err', hl: 'Wave Remainder panel', text: 'Watch the Wave Remainder panel right: cos(x) − Tₙ(x) flattens identically both sides.' },
      { at: 0.48, ink: '#265c48', anchor: 'altCenter', piece: 'p2', hl: 'back onto the wave', text: 'Each alternating even term pulls the runaway parabola smoothly back onto the wave!' },
    ],
    eval: (u) => ({ launchU: 1.25, arms: 1, ignited: true, cloudLift: 0.96, altN: u < 0.35 ? 2 : u < 0.68 ? 4 : 6, plate: 'cosrem', plateAlpha: 1 }),
  },
  {
    id: 'b20', step: 8, raw: 6.8, settle: 1.7, label: 'Recentering at x = a', sub: 'Replace x with (x − a)', dot: '#7d5a1c', accent: '#7d5a1c', cam: 'shore',
    eq: String.raw`T_n(x) = \sum_{k=0}^{n} \frac{f^{(k)}(\textcolor{#7d5a1c}{a})}{k!}\,(x - \textcolor{#7d5a1c}{a})^k`,
    whyQ: 'Why replace x with (x − a)?',
    whyA: 'So your Taylor polynomial centers its sharp local accuracy wherever YOU need it — e.g. sliding right past π/2 (where curvature vanishes!) toward x = 3.',
    altMode: 'cosShift',
    phrases: [
      { at: 0.00, ink: '#7d5a1c', anchor: 'altCenter', piece: 'p0', hl: 'replace x with (x − a)', text: 'Not starting at 0? Replace x with (x − a) to move the sweet spot along the wave.' },
      { at: 0.48, ink: '#8b3626', anchor: 'altCenter', piece: 'err', hl: 'inflection a = π/2', text: 'Watch T₂ flatten pure straight at inflection a = π/2, then flip upward at a = 2.6!' },
    ],
    eval: (u) => ({ launchU: 1.25, arms: 1, ignited: true, cloudLift: 0.96, altA: lerp(0, 2.6, easeIO(u)), plate: null, plateAlpha: 0 }),
  },

  // ── STEP 9: THE CONVERGENCE WALL (18.0s) ──────────────────────────────────
  {
    id: 'b21', step: 9, raw: 7.5, settle: 2.0, label: 'The Convergence Wall', sub: 'Complex disk |z| < 1 · pole +1', dot: '#8b3626', accent: '#8b3626', cam: 'plates',
    eq: String.raw`\frac{1}{1 - x} = 1 + x + x^2 + \cdots \quad (\textcolor{#265c48}{|x| < 1})`,
    whyQ: 'Why does the series fail at x = −1 when 1/(1−x) = 1/2 is smooth there?',
    whyA: 'Convergence radius R measures the distance from center a = 0 to the nearest singularity in the complex plane. The pole at z = +1 draws a circle of radius 1 — hitting x = −1 too!',
    altMode: 'geomWall',
    phrases: [
      { at: 0.00, ink: '#8b3626', anchor: 'altPole', piece: 'err', hl: 'pole at x = +1', text: 'Test the geometric series 1/(1−x): the pole at x = +1 stops the sum cold.' },
      { at: 0.48, ink: '#7d5a1c', anchor: 'inset', piece: 'p0', hl: 'circle |z| < 1', text: 'Right panel: the circle |z| < 1 hits z = +1, forcing a mirror cutoff at x = −1!' },
    ],
    eval: (u) => ({ launchU: 1.25, arms: 1, ignited: true, cloudLift: 0.96, altN: Math.min(7, 1 + Math.floor(u * 6.5)), plate: 'disk', plateAlpha: 1 }),
  },
  {
    id: 'b22', step: 9, raw: 6.8, settle: 1.7, label: 'Inside vs Outside |z| < R', sub: 'Why eˣ & cos(x) never hit a wall', dot: '#8b3626', accent: '#8b3626', cam: 'plates',
    eq: String.raw`\textcolor{#265c48}{|z - a| < R}\qquad (\text{nearest pole in }\mathbb{C})`,
    whyQ: 'Why did eˣ and cos(x) converge everywhere?',
    whyA: 'They are "entire" functions — zero poles anywhere in the finite complex plane! So R = ∞, and adding more terms works across the whole real line.',
    altMode: 'geomWall',
    whatIf: [{ label: 'Crank to n = 8', key: 'geomN', val: 8, outcome: 'Higher degree hugs 1/(1−x) tighter inside (−1, 1) while exploding wildly past x = +1 and x = −1!' }],
    phrases: [
      { at: 0.00, ink: '#265c48', anchor: 'altProbe', piece: 'p2', hl: 'Inside (−1, 1)', text: 'Inside (−1, 1), terms shrink toward 0 and converge smoothly onto 1/(1−x).' },
      { at: 0.48, ink: '#8b3626', anchor: 'altPole', piece: 'err', hl: 'Outside |x| > 1', text: 'Outside |x| > 1, terms grow forever — crank n = 8 above to watch it explode!' },
    ],
    eval: () => ({ launchU: 1.25, arms: 1, ignited: true, cloudLift: 0.96, altN: state.lessonGeomN, plate: 'disk', plateAlpha: 1 }),
  },

  // ── STEP 10: COMPARE ANY CURVE (8.5s) ─────────────────────────────────────
  {
    id: 'b23', step: 10, raw: 6.8, settle: 1.7, label: 'Compare Any Curve', sub: 'Free explorer · n = 0…7', dot: '#7d5a1c', accent: '#7d5a1c', cam: 'shore',
    eq: String.raw`T_n(x) = \sum_{k=0}^{n} \frac{f^{(k)}(0)}{k!}\,x^k`,
    whyQ: 'What is the one takeaway to remember forever?',
    whyA: 'Every smooth curve hides its local shape inside its derivatives at one point. Taylor turns position, speed, acceleration, and jerk into a polynomial forecast — right up to its nearest singularity.',
    altMode: 'explorer',
    inlineExplorer: true,
    phrases: [
      { at: 0.00, ink: '#7d5a1c', anchor: 'inset', piece: 'p0', hl: 'switch curves below', text: 'Your turn: switch curves below and scrub degree n from 0 → 7 in the live 3D sky.' },
      { at: 0.50, ink: '#265c48', anchor: 'altPole', piece: 'p2', hl: 'hard x = 1 wall', text: 'Compare infinite horizons (eˣ, cos, sin) against the hard x = 1 wall of 1/(1−x).' },
    ],
    eval: () => ({ launchU: 1.25, arms: 1, ignited: true, cloudLift: 0.96, plate: state.expCurve === 'geom' ? 'disk' : state.expCurve === 'cos' ? 'cosrem' : state.expCurve === 'sin' ? 'sinrem' : 'rem', plateAlpha: 0.96 }),
  },
];
let TOTAL_DUR = 0;
SCENES.forEach((s) => { s.dur = s.raw + s.settle; s.start = TOTAL_DUR; TOTAL_DUR += s.dur; s.end = TOTAL_DUR; });

export { SCENES, TOTAL_DUR };
