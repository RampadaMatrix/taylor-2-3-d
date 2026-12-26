import { clamp, lerp, easeIO, easeOut } from './config.js';
import { state } from './state.js';
import {
  evalB01, evalB02, evalB02b, evalB03, evalB04, evalB06, evalB07,
  evalB11, evalB12, evalB16, evalB17, evalB19,
} from './choreography.js';
import type { Scene, SceneDef } from './types.js';

// ============================================================================
// 8-ACT, 28-BEAT, 498s (08:18) BEGINNER-TO-MASTERY GUIDED FILM
// Living Instruments -> Plain Words -> Earned Shorthand (Stages 0..4).
// Every beat declares `notationStage` so premature symbols CANNOT leak.
// ============================================================================
const SCENE_DEFS: SceneDef[] = [
  // ── ACT 1: THE FOGGY LAUNCH (54s) ─────────────────────────────────────────
  {
    id: 'b01', step: 1, notationStage: 0, raw: 14.4, settle: 3.6, label: 'Into the Fog', sub: 'One quiet question · zero formulas', dot: '#8b3626', accent: '#7d5a1c', cam: 'pad',
    eq: '',
    eqWords: '',
    fogMystery: true,
    whyQ: 'Why start with clouds and no equations?',
    whyA: 'Every big idea in math starts with a real human puzzle. Here is ours: once the clouds hide the rocket, how could you still tell where it is?',
    phrases: [
      { at: 0.00, ink: '#7d5a1c', anchor: 'rocket', piece: 'p0', hl: 'arc gently downrange', text: 'Watch this rocket lift off the pad and arc gently downrange into the sky.' },
      { at: 0.50, ink: '#8b3626', anchor: 'rocket', piece: 'true', hl: 'vanishes into thick clouds', text: 'Now it vanishes into thick clouds. Without seeing it, where do you think it is right now?' },
    ],
    eval: (u) => evalB01(u),
  },
  {
    id: 'b02', step: 1, notationStage: 1, raw: 14.4, settle: 3.6, label: 'The Last Clear Photo', sub: 'Reset clock to 0 s at cloud edge · scale height to 1', dot: '#1e4b85', accent: '#1e4b85', cam: 'shore',
    eq: String.raw`\textcolor{#7d5a1c}{0\text{ s at cloud edge}}\quad\text{and}\quad\textcolor{#1e4b85}{1\text{ unit height}}`,
    eqWords: String.raw`\textcolor{#7d5a1c}{0\text{ s at cloud edge}}\quad\text{and}\quad\textcolor{#1e4b85}{1\text{ unit height}}`,
    whyQ: 'Wait — why is 0 s at the clouds instead of the launch pad?',
    whyA: 'This is a deliberate shift from sky space into a time–height graph. At the last clear frame entering the clouds, we reset our stopwatch to 0 s and define that altitude as 1 height unit so our math starts right where sight disappears.',
    phrases: [
      { at: 0.00, ink: '#1e4b85', anchor: 'rocket', piece: 'true', hl: 'one last clear photo', text: 'Before the fog hides everything, our camera catches one last clear photo at the cloud boundary.' },
      { at: 0.50, ink: '#7d5a1c', anchor: 'ptA', piece: 'p0', hl: 'reset our stopwatch to 0 s', text: 'Right here we leave physical sky and switch to a graph: reset our stopwatch to 0 s and call this height 1 unit.' },
    ],
    eval: (u) => evalB02(u),
  },
  {
    id: 'b02b', step: 1, notationStage: 1, raw: 14.4, settle: 3.6, label: 'Reading This Picture', sub: 'Physical height ↑ mapped onto a time–height graph', dot: '#7d5a1c', accent: '#7d5a1c', cam: 'shore',
    eq: String.raw`\begin{aligned}\text{across} &= \textcolor{#7d5a1c}{\text{time from cloud edge}}\\\text{up} &= \textcolor{#1e4b85}{\text{scaled height}}\end{aligned}`,
    eqWords: String.raw`\begin{aligned}\text{across} &= \textcolor{#7d5a1c}{\text{time from cloud edge}}\\\text{up} &= \textcolor{#1e4b85}{\text{scaled height}}\end{aligned}`,
    whyQ: 'Did the rocket really fly sideways across the graph?',
    whyA: 'No! In physical space the rocket climbed upward past the pad tower, then curved slightly downrange. On this graph, left-to-right measures ONLY time relative to the cloud boundary—negative seconds are the clear climb we already saw, and positive seconds stay hidden behind the clouds.',
    phrases: [
      { at: 0.00, ink: '#7d5a1c', anchor: 'ptA', piece: 'p0', hl: 'left-to-right is time, not sideways sky', text: 'Keep the two worlds distinct: on this chart, left-to-right is time, not sideways sky. Past seconds sit to the left.' },
      { at: 0.50, ink: '#1e4b85', anchor: 'ptA', piece: 'true', hl: 'future stays hidden in fog', text: 'Pick any clear past bead: amber drops to the clock, blue points left to height—while the future stays hidden in fog.' },
    ],
    eval: (u) => evalB02b(u),
  },

  // ── ACT 2: THE SECRET OF UP CLOSE (34s) ───────────────────────────────────
  {
    id: 'b03', step: 2, notationStage: 1, raw: 12.8, settle: 3.2, label: 'Zooming Way In', sub: 'Every smooth curve looks nearly straight close up', dot: '#1e4b85', accent: '#1e4b85', cam: 'plates',
    eq: '',
    eqWords: '',
    whyQ: 'Why does zooming in make curves easier?',
    whyA: 'Stand on Earth and the ground feels flat, even though the planet is a giant sphere. Smooth paths behave the exact same way when you look closely right beside your starting photo—even before you know what happens ahead inside the clouds.',
    phrases: [
      { at: 0.00, ink: '#1e4b85', anchor: 'ptA', piece: 'p0', hl: 'looks flat beneath your feet', text: 'Earth is round, yet right outside your door it looks flat beneath your feet.' },
      { at: 0.50, ink: '#265c48', anchor: 'ptA', piece: 'p2', hl: 'looks nearly straight', text: 'Look closely at the clear approach into our start photo: zoom in tight, and the curve looks nearly straight.' },
    ],
    eval: (u) => evalB03(u),
  },
  {
    id: 'b04', step: 2, notationStage: 1, raw: 14.4, settle: 3.6, label: 'The Big Secret', sub: 'One spot hides local clues for what comes next', dot: '#265c48', accent: '#265c48', cam: 'plates',
    eq: String.raw`\text{Close to Start, simple lines work}`,
    eqWords: String.raw`\text{Close to Start, simple lines work}`,
    whyQ: 'What does a Taylor series really do?',
    whyA: 'Instead of guessing the whole hidden sky at once, it stacks simple building blocks—height, steady speed, gentle bend—one careful clue at a time measured right at our starting photo.',
    phrases: [
      { at: 0.00, ink: '#265c48', anchor: 'inset', piece: 'p1', hl: 'Zoom Box', text: 'Peek inside the Zoom Box top-right: even with the future still hidden, the bend right beside Start almost disappears.' },
      { at: 0.48, ink: '#7d5a1c', anchor: 'ptA', piece: 'p0', hl: 'one simple clue at a time', text: 'That is our plan: predict the hidden climb ahead using one simple clue at a time from our last clear photo.' },
    ],
    eval: (u) => evalB04(u),
  },

  // ── ACT 3: GUESS 1 · JUST THE HEIGHT (34s) ────────────────────────────────
  {
    id: 'b05', step: 3, notationStage: 1, raw: 13.6, settle: 3.4, label: 'Freeze It Flat', sub: 'The simplest guess: nothing changed', dot: '#7d5a1c', accent: '#7d5a1c', cam: 'shore',
    eq: String.raw`\text{Guess 1: }\;\textcolor{#7d5a1c}{1\text{ m}}\quad(\text{height only})`,
    eqWords: String.raw`\text{Guess 1: }\;\textcolor{#7d5a1c}{1\text{ m}}\quad(\text{height only})`,
    whyQ: 'Why start with a guess we know is wrong?',
    whyA: 'Seeing how a simple guess breaks teaches us exactly which missing clue to add next. A flat guess ignores motion—so the gap instantly reveals speed.',
    presets: { label: 'time', key: 'lessonT', items: [['0 s', 0], ['0.5 s', 0.5], ['1.5 s', 1.5]] },
    phrases: [
      { at: 0.00, ink: '#7d5a1c', anchor: 'ptA', piece: 'p0', hl: 'height 1 m', text: 'Suppose all we know from our photo is height 1 m. Our simplest guess freezes the rocket flat at 1 m.' },
      { at: 0.50, ink: '#7d5a1c', anchor: 'forecast', piece: 'p0', hl: 'stays level', text: 'While clouds hide the sky, that flat line stays level—pretending the rocket stopped climbing.' },
    ],
    eval: (u) => ({
      launchU: 1.25, arms: 1, ignited: true, axesAlpha: 1, tAxisGrow: 1,
      showP0: 1, drawT: state.overrideT ?? lerp(0.08, 1.35, easeIO(clamp(u / 0.78, 0, 1))),
      cloudLift: 0.08, unknownFog: true, showTrue: 0, focusA: 0.30, gapDeg: null,
    }),
  },
  {
    id: 'b06', step: 3, notationStage: 2, raw: 13.6, settle: 3.4, label: 'Lift the Clouds', sub: 'Name our flat guess P₀', dot: '#8b3626', accent: '#8b3626', cam: 'shore',
    eq: String.raw`\textcolor{#7d5a1c}{P_0 = 1}\qquad\text{vs}\qquad \textcolor{#1e4b85}{\text{actual climb}}`,
    eqWords: String.raw`\textcolor{#7d5a1c}{\text{Flat guess} = 1\text{ m}}\quad\text{vs}\quad\textcolor{#1e4b85}{\text{actual climb}}`,
    whyQ: 'What does P₀ mean?',
    whyA: 'P simply stands for Polynomial (a friendly formula made of +, −, and ×). The tiny 0 means it uses zero powers of time—just one constant starting height.',
    presets: { label: 't', key: 'lessonT', items: [['0 s', 0], ['0.5 s', 0.5], ['1.5 s', 1.5]] },
    phrases: [
      { at: 0.00, ink: '#8b3626', anchor: 'gap', piece: 'err', hl: 'far higher', text: 'Lift the clouds for the first time—and look at that huge gap! The real rocket climbed far higher than our flat guess.' },
      { at: 0.50, ink: '#7d5a1c', anchor: 'forecast', piece: 'p0', hl: 'call it P₀', text: 'We give that flat guess a short nickname: P₀ = 1. Clearly, height alone misses one big fact: it was moving!' },
    ],
    eval: (u) => evalB06(u, state.overrideT),
  },

  // ── ACT 4: GUESS 2 · ADD STEADY SPEED (68s) ───────────────────────────────
  {
    id: 'b07', step: 4, notationStage: 2, raw: 14.4, settle: 3.6, label: 'Cruise Control', sub: 'Start height + steady speed × time', dot: '#265c48', accent: '#265c48', cam: 'shore',
    eq: String.raw`\text{height} = \textcolor{#7d5a1c}{1} + \textcolor{#265c48}{1}\cdot \textcolor{#7d5a1c}{t}`,
    eqWords: String.raw`\text{height} = \textcolor{#7d5a1c}{1\text{ m}} + \textcolor{#265c48}{1\text{ m/s}}\times\textcolor{#7d5a1c}{\text{time}}`,
    whyQ: 'Where does 1 + 1·t come from?',
    whyA: 'You already know this from everyday driving! Distance = start + speed × time. If you climb 1 unit up for every 1 second across, after t seconds you add 1·t.',
    presets: { label: 't', key: 'lessonT', items: [['0.25 s', 0.25], ['1.0 s', 1.0], ['1.5 s', 1.5]] },
    phrases: [
      { at: 0.00, ink: '#265c48', anchor: 'slopeTri', piece: 'p2', hl: '1 second across, 1 up', text: 'Look at the green corner step: for every 1 second across, the rocket rises 1 unit up—classic rise over run.' },
      { at: 0.50, ink: '#573a78', anchor: 'ptA', piece: 'p1', hl: 'like cruise control', text: 'Just like cruise control on a road trip: start height plus steady speed times time.' },
    ],
    eval: (u) => evalB07(u, state.overrideT),
  },
  {
    id: 'b08', step: 4, notationStage: 2, raw: 12.8, settle: 3.2, label: 'Pivot Into a Line', sub: 'Name our steady-speed line P₁', dot: '#573a78', accent: '#573a78', cam: 'shore',
    eq: String.raw`\textcolor{#573a78}{P_1(t)} = 1 + t`,
    eqWords: String.raw`\textcolor{#573a78}{\text{Steady line}} = 1 + \text{time}`,
    whyQ: 'Why call this tilted line a tangent?',
    whyA: 'Tangent just means "just touching." It kisses the real path at our start photo with the exact same starting height and starting tilt.',
    phrases: [
      { at: 0.00, ink: '#573a78', anchor: 'forecast', piece: 'p1', hl: 'tilts smoothly upward', text: 'Watch our flat line swing around the start photo until it tilts smoothly upward at that exact speed.' },
      { at: 0.50, ink: '#573a78', anchor: 'forecast', piece: 'p1', hl: 'nickname P₁ = 1 + t', text: 'That gives us Guess 2, nickname P₁ = 1 + t (1 power of time). Already a huge leap closer!' },
    ],
    eval: (u) => ({
      launchU: 1.25, arms: 1, ignited: true, axesAlpha: 1, tAxisGrow: 1, cloudLift: 1.0,
      pivotT: easeIO(clamp(u / 0.52, 0, 1)),
      showP0: 0.6, showSlopeTri: 0.85,
      showP1: clamp((u - 0.18) / 0.25, 0, 1), ribbonP1: clamp((u - 0.30) / 0.38, 0, 1),
      drawT: state.overrideT ?? lerp(0.10, 1.0, easeIO(clamp((u - 0.18) / 0.62, 0, 1))),
      showTrue: 1, gapDeg: 1,
      flashCurve: u > 0.62 && u < 0.90 ? 'p1' : null, flashU: clamp((u - 0.62) / 0.28, 0, 1),
    }),
  },
  {
    id: 'b09', step: 4, notationStage: 2, raw: 13.6, settle: 3.4, label: 'Close Up, It Shines', sub: 'At 0.25 s, the miss drops to 0.03', dot: '#573a78', accent: '#573a78', cam: 'plates',
    eq: String.raw`\textcolor{#573a78}{P_1(0.25) = 1.25}\;\approx\;\textcolor{#1e4b85}{1.28}`,
    eqWords: String.raw`\textcolor{#573a78}{\text{line }1.25}\;\approx\;\textcolor{#1e4b85}{\text{actual }1.28}`,
    whyQ: 'Why does a straight line work so well at 0.25 s?',
    whyA: 'In a quarter of a second, the rocket barely has time to change speed. That is why steady speed nails 1.25 out of 1.28—almost dead-on!',
    presets: { label: 't', key: 'lessonT', items: [['0.1 s', 0.1], ['0.25 s', 0.25], ['0.46 s', 0.46]] },
    phrases: [
      { at: 0.00, ink: '#573a78', anchor: 'inset', piece: 'p1', hl: 'almost touching', text: 'Look closely at 0.25 seconds: the guess rocket and the real rocket are almost touching.' },
      { at: 0.50, ink: '#265c48', anchor: 'gap', piece: 'err', hl: 'from 0.28 down to 0.03', text: 'Just by adding steady speed, our miss drops from 0.28 down to 0.03!' },
    ],
    eval: (u) => ({
      launchU: 1.25, arms: 1, ignited: true, axesAlpha: 1, tAxisGrow: 1, cloudLift: 1.0,
      showP0: 0.25, showP1: 1, ribbonP1: 0.72, showSlopeTri: 0.4,
      drawT: state.overrideT ?? lerp(0.18, 0.46, easeIO(clamp(u / 0.72, 0, 1))),
      showTrue: 1, gapDeg: 1, plate: 'loupe', plateAlpha: 1,
    }),
  },
  {
    id: 'b10', step: 4, notationStage: 2, raw: 13.6, settle: 3.4, label: 'Where Straight Lines Fail', sub: 'Real rockets bend upward both ways', dot: '#8b3626', accent: '#8b3626', cam: 'shore',
    eq: String.raw`\text{A straight line can never }\textcolor{#8b3626}{\text{bend}}`,
    eqWords: String.raw`\text{A straight line can never }\textcolor{#8b3626}{\text{bend}}`,
    whyQ: 'Why does the straight line miss both forward and backward?',
    whyA: 'Because the real path keeps curving upward everywhere. A ruler cannot bend—whether you step forward into the future or rewind into the past.',
    presets: { label: 't', key: 'lessonT', items: [['−1.0 s', -1.0], ['0.46 s', 0.46], ['1.5 s', 1.5]] },
    whatIf: [{ label: 'Peek backward (t = −1.0)', key: 'backT', val: -1.0, outcome: 'Even rewinding to t = −1.0, our straight line drops down to 0 while the real curve stays up at 0.37!' }],
    phrases: [
      { at: 0.00, ink: '#8b3626', anchor: 'gap', piece: 'err', hl: 'keeps widening', text: 'Wait longer and look at the curly brace: the miss between the rockets keeps widening.' },
      { at: 0.50, ink: '#8b3626', anchor: 'rocket', piece: 'true', hl: 'needs to bend', text: 'Why? Cruise control never presses the gas. To hug a real climb, our guess needs to bend!' },
    ],
    eval: (u) => ({
      launchU: 1.25, arms: 1, ignited: true, axesAlpha: 1, tAxisGrow: 1, cloudLift: 1.0,
      showP0: 0.22, showP1: 1, ribbonP1: 0.68,
      drawT: state.overrideT ?? lerp(0.46, 1.5, easeIO(clamp((u - 0.16) / 0.64, 0, 1))),
      showTrue: 1, gapDeg: 1,
    }),
  },

  // ── ACT 5: GUESS 3 · PRESSING THE GAS (90s) ───────────────────────────────
  {
    id: 'b11a', step: 5, notationStage: 2, raw: 14.4, settle: 3.6, label: 'Why Curves Bend', sub: 'Bigger jump every equal second → t²', dot: '#265c48', accent: '#265c48', cam: 'shore',
    eq: String.raw`\text{jumps: }\textcolor{#7d5a1c}{+1},\;\textcolor{#265c48}{+3},\;\textcolor{#1a5663}{+5}\;\longrightarrow\;\text{totals }1,\,4,\,9\;(t^2)`,
    eqWords: String.raw`\text{same second, bigger jump: }\textcolor{#7d5a1c}{+1},\;\textcolor{#265c48}{+3},\;\textcolor{#1a5663}{+5}`,
    whyQ: 'Why does multiplying time by itself (t²) draw a curve?',
    whyA: 'A straight line adds the same step every second (+1, +1, +1). When you press the gas, each extra second jumps further than the last (+1, +3, +5). Adding those up gives 1, 4, 9—the famous t² bowl!',
    phrases: [
      { at: 0.00, ink: '#7d5a1c', anchor: 'ptA', piece: 'p0', hl: 'same jump every second', text: 'The dashed plum line adds the same jump every second: +1, +1, +1. That always stays straight.' },
      { at: 0.50, ink: '#265c48', anchor: 'bandP2', piece: 'p2', hl: 'bigger jump every time', text: 'Press the gas and each second takes a bigger jump: +1, +3, +5. Totals 1, 4, 9—that upward bend is t²!' },
    ],
    eval: (u) => ({
      launchU: 1.25, arms: 1, ignited: true, axesAlpha: 1, tAxisGrow: 1, cloudLift: 1.0,
      showTrue: 0, showP0: 0, showP1: 0, showP2: 0,
      stepBlocksAlpha: 1, stepBlocksProgress: easeOut(clamp(u / 0.78, 0, 1)),
      drawT: 0, gapDeg: null,
    }),
  },
  {
    id: 'b11', step: 5, notationStage: 2, raw: 14.4, settle: 3.6, label: 'A Wrong Bend First', sub: 'Adding t² bends the line — how much?', dot: '#265c48', accent: '#265c48', cam: 'plates',
    eq: String.raw`1 + t + \textcolor{#265c48}{c_2}\,t^2`,
    eqWords: String.raw`\text{start} + \text{steady} + \textcolor{#265c48}{\text{dial}}\times\text{bend}`,
    whyQ: 'Why put a dial c₂ in front of t²?',
    whyA: 'Adding a dash of t² bends our straight line smoothly upward without moving our start photo. The dial c₂ simply controls how sharply it bends.',
    presets: { label: 'c₂', key: 'lessonC2', items: [['0', 0], ['0.5', 0.5], ['1.0', 1.0]] },
    phrases: [
      { at: 0.00, ink: '#265c48', anchor: 'bandP2', piece: 'p2', hl: 'dial called c₂', text: 'Stack that upward t² bend on top of our line, controlled by a dial called c₂.' },
      { at: 0.50, ink: '#8b3626', anchor: 'gap', piece: 'err', hl: 'too hard!', text: 'Try the tempting guess c₂ = 1 first. Whoa—it bends too hard and shoots right above the real rocket!' },
    ],
    eval: (u) => evalB11(u, state.overrideC2),
  },
  {
    id: 'b12', step: 5, notationStage: 2, raw: 14.4, settle: 3.6, label: 'The Seesaw Clue', sub: 'How speed changes as you turn c₂', dot: '#265c48', accent: '#265c48', cam: 'plates',
    eq: String.raw`\text{speed} = 1 + \textcolor{#265c48}{2c_2}\,t`,
    eqWords: String.raw`\text{speed} = \text{start speed} + \textcolor{#265c48}{\text{double dial}}\times\text{time}`,
    whyQ: 'Why does turning c₂ never ruin our starting speed?',
    whyA: 'At time 0, the extra term 2c₂ × 0 equals zero! Turning c₂ acts like a seesaw pinned right at our start point: it only tilts how fast the speed grows.',
    presets: { label: 'c₂', key: 'lessonC2', items: [['0', 0], ['0.5', 0.5], ['1.0', 1.0]] },
    whatIf: [
      { label: 'Overshoot c₂ = 1.0', key: 'c2', val: 1.0, outcome: 'Speed grows twice as fast as the real rocket—our curve climbs way too steeply!' },
      { label: 'Zero out c₂ = 0', key: 'c2', val: 0.0, outcome: 'With no bend at all, we fall straight back onto the flat ruler P₁.' },
    ],
    phrases: [
      { at: 0.00, ink: '#265c48', anchor: 'inset', piece: 'p2', hl: 'Speed Line panel', text: 'Peek at the Speed Line panel top-right: notice it stays pinned at the start like a seesaw.' },
      { at: 0.50, ink: '#7d5a1c', anchor: 'forecast', piece: 'p2', hl: 'tilts twice as fast', text: 'When c₂ = 1, the speed line tilts twice as fast—that is why it overshot! We need a smaller dial.' },
    ],
    eval: (u) => evalB12(u, state.overrideC2),
  },
  {
    id: 'b13', step: 5, notationStage: 2, raw: 14.4, settle: 3.6, label: 'Half a Rectangle', sub: 'Why the secret number is ½', dot: '#265c48', accent: '#265c48', cam: 'plates',
    eq: String.raw`\text{triangle area} = \textcolor{#265c48}{\frac{1}{2}} \cdot \text{base} \cdot \text{height} = \textcolor{#265c48}{\frac{1}{2}} t^2`,
    eqWords: String.raw`\text{triangle area} = \textcolor{#265c48}{\text{half}}\text{ base}\times\text{height}`,
    whyQ: 'Where does that famous ½ really come from?',
    whyA: 'When you steadily press the gas, your speed ramps smoothly from 0 up to t. The extra distance you cover is the triangle under that ramp—literally half the rectangle!',
    phrases: [
      { at: 0.00, ink: '#265c48', anchor: 'inset', piece: 'p2', hl: 'triangle', text: 'When you steadily press the gas, your extra speed draws a neat triangle on the Speed Ramp.' },
      { at: 0.50, ink: '#7d5a1c', anchor: 'bandP2', piece: 'p2', hl: 'half base times height', text: 'Remember triangle area: half base times height! That triangle is exactly ½ t².' },
    ],
    eval: (u) => ({
      launchU: 1.25, arms: 1, ignited: true, axesAlpha: 1, tAxisGrow: 1, cloudLift: 1.0,
      showP1: 0.72, showP2: 1, ribbonP2: 0.92, drawT: 1.5, c2: 0.5,
      showTrue: 1, gapDeg: 2, plate: 'area', plateAlpha: 1,
      flashCurve: u > 0.62 && u < 0.90 ? 'p2' : null, flashU: clamp((u - 0.62) / 0.28, 0, 1),
    }),
  },
  {
    id: 'b14', step: 5, notationStage: 3, raw: 14.4, settle: 3.6, label: 'Meet the Derivative', sub: 'Lock c₂ = ½ · name “rate of change”', dot: '#265c48', accent: '#265c48', cam: 'plates',
    eq: String.raw`\textcolor{#265c48}{P_2(t)} = 1 + t + \textcolor{#265c48}{\frac{t^2}{2}}\quad(\text{speed}=f'(0))`,
    eqWords: String.raw`\text{Curved guess} = 1 + \text{time} + \textcolor{#265c48}{\tfrac{1}{2}}\text{bend}`,
    whyQ: 'So a derivative is just a fancy word for rate of change?',
    whyA: 'Exactly! Speed is the 1st derivative of height, written f′(0) (how fast height changes). Pressing the gas—acceleration—is the 2nd derivative, written f″(0) (how fast speed changes).',
    inlineSlider: { key: 'c2', label: 'c₂', min: 0, max: 1, step: 0.01, target: 0.5, tol: 0.04 },
    presets: { label: 'c₂', key: 'lessonC2', items: [['0', 0], ['0.5', 0.5], ['1.0', 1.0]] },
    phrases: [
      { at: 0.00, ink: '#265c48', anchor: 'forecast', piece: 'p2', hl: 'derivative', text: 'Congratulations—you just used calculus! Mathematicians write “how fast it changes at 0” as f′(0)—the derivative.' },
      { at: 0.50, ink: '#8b3626', anchor: 'gap', piece: 'err', hl: 'tiny gap left', text: 'Locking c₂ = ½ gives P₂(t) = 1 + t + ½t². Play with the slider if you like—and notice a tiny gap left!' },
    ],
    eval: () => ({
      launchU: 1.25, arms: 1, ignited: true, axesAlpha: 1, tAxisGrow: 1, cloudLift: 1.0,
      showP1: 0.62, showP2: 1, ribbonP2: 0.88, drawT: 1.5, c2: state.lessonC2,
      showTrue: 1, gapDeg: 2, plate: 'deriv', plateAlpha: 1,
    }),
  },

  // ── ACT 6: GUESS 4 · A CHANGING PUSH (94s) ────────────────────────────────
  {
    id: 'b15', step: 6, notationStage: 3, raw: 14.4, settle: 3.6, label: 'Adding a Cubic Twist', sub: 'When even the gas pedal keeps pressing harder', dot: '#1a5663', accent: '#1a5663', cam: 'plates',
    eq: String.raw`1 + t + \tfrac{t^2}{2} + \textcolor{#1a5663}{c_3}\,t^3`,
    eqWords: String.raw`\text{curved guess} + \textcolor{#1a5663}{\text{twist}}`,
    whyQ: 'Why does a parabola still fall a little short?',
    whyA: 'A parabola assumes a steady push on the gas. On a real climb, fuel burns off so the rocket gets lighter and pushes even harder each second!',
    presets: { label: 'c₃', key: 'lessonC3', items: [['0', 0], ['1/6', 1 / 6], ['1/3', 1 / 3]] },
    phrases: [
      { at: 0.00, ink: '#1a5663', anchor: 'bandP3', piece: 'p3', hl: 'cubic twist t³', text: 'Our parabola still falls slightly behind because the push keeps growing. Stack a teal cubic twist t³ on top.' },
      { at: 0.50, ink: '#1a5663', anchor: 'inset', piece: 'p3', hl: 'exact same seesaw', text: 'Look at the Gas Pedal Line top-right: it is the exact same seesaw trick, pinned at (0, 1).' },
    ],
    eval: (u) => ({
      launchU: 1.25, arms: 1, ignited: true, axesAlpha: 1, tAxisGrow: 1, cloudLift: 1.0,
      showP1: 0.42, showP2: 0.88, showP3: 1, ribbonP3: clamp(u / 0.35, 0, 1),
      drawT: 1.5, c2: 0.5, c3: state.overrideC3 ?? lerp(0.0, 0.25, easeIO(clamp(u / 0.65, 0, 1))),
      showTrue: 1, gapDeg: 3, plate: 'd2', plateAlpha: 1,
    }),
  },
  {
    id: 'b16', step: 6, notationStage: 3, raw: 16.0, settle: 4.0, label: 'The 1/3 Trap', sub: 'Why we divide by 3 × 2 × 1 = 6', dot: '#1a5663', accent: '#1a5663', cam: 'plates',
    eq: String.raw`3 \times 2 \times 1 = \textcolor{#1a5663}{3! = 6}\;\Longrightarrow\; c_3 = \textcolor{#1a5663}{\frac{1}{6}}`,
    eqWords: String.raw`3 \times 2 \times 1 = 6\;\text{so twist dial} = \tfrac{1}{6}`,
    whyQ: 'Why does the pattern jump from ÷2 to ÷6 instead of ÷3?',
    whyA: 'Every step multiplies by the current power: t³ drops a 3 (making 3t²), then drops a 2 (making 6t), then drops a 1 (making 6). Dividing by 3! = 6 undoes all three!',
    presets: { label: 'c₃', key: 'lessonC3', items: [['0', 0], ['1/6', 1 / 6], ['1/3', 1 / 3]] },
    whatIf: [{ label: 'Try c₃ = 1/3 (overshoot)', key: 'c3', val: 0.333, outcome: 'Multiplying 1/3 by 6 gives 2—twice the real push! It flies right past the rocket.' }],
    phrases: [
      { at: 0.00, ink: '#8b3626', anchor: 'inset', piece: 'err', hl: '1/3 overshoots', text: 'You might expect c₃ = 1/3 next. Try it—and watch 1/3 overshoot above the real rocket!' },
      { at: 0.48, ink: '#1a5663', anchor: 'forecast', piece: 'p3', hl: '3 × 2 × 1 = 6', text: 'Each round peels off the exponent: 3, then 2, then 1. That is 3 × 2 × 1 = 6, written 3! — so c₃ = 1/6!' },
    ],
    eval: (u) => evalB16(u, state.overrideC3),
  },
  {
    id: 'b17', step: 6, notationStage: 3, raw: 14.4, settle: 3.6, label: 'Drop & Restore', sub: 'Feel how each piece carries its share', dot: '#1a5663', accent: '#1a5663', cam: 'shore',
    eq: String.raw`c_k = \frac{\textcolor{#1e4b85}{\text{clue }k\text{ at }A}}{\textcolor{#265c48}{k!}}`,
    eqWords: String.raw`\text{each piece} = \frac{\text{clue at start}}{\text{countdown multiply}}`,
    whyQ: 'What is k! (pronounced “k factorial”)?',
    whyA: 'Just shorthand for multiplying every counting number from k down to 1: 1! = 1, 2! = 2, 3! = 6, 4! = 24. And 0! = 1 so the first term stays pure height.',
    phrases: [
      { at: 0.00, ink: '#8b3626', anchor: 'gap', piece: 'err', hl: 'falls back down', text: 'Switch off that cubic piece and watch the forecast fall back down to 3.625.' },
      { at: 0.50, ink: '#1a5663', anchor: 'forecast', piece: 'p3', hl: '÷ 3! = 6', text: 'Put ÷ 3! = 6 right back in. Every power carries its own factorial to stay honest at point A.' },
    ],
    eval: (u) => evalB17(u),
  },
  {
    id: 'b18', step: 6, notationStage: 4, raw: 16.0, settle: 4.0, label: 'The Full Recipe', sub: 'You just built Taylor’s formula by hand', dot: '#1e4b85', accent: '#1e4b85', cam: 'shore',
    eq: String.raw`T_n(x) = \sum_{k=0}^{n} \frac{\textcolor{#1e4b85}{f^{(k)}(0)}}{\textcolor{#265c48}{k!}}\,x^k`,
    eqWords: String.raw`\text{height} + \text{speed} + \text{push} + \text{twist} + \cdots`,
    whyQ: 'Should this scary Sigma symbol worry me?',
    whyA: 'Not at all! Σ just means “add up a list.” Plug in k = 0, 1, 2, 3 one by one, and it writes the exact same height + speed + gas + twist recipe you just built!',
    phrases: [
      { at: 0.00, ink: '#1e4b85', anchor: 'ptA', piece: 'true', hl: 'every piece yourself', text: 'Stand back and smile—you just earned every piece yourself! That big Σ simply means “add them all up.”' },
      { at: 0.50, ink: '#7d5a1c', anchor: 'rocket', piece: 'p3', hl: 'height, speed, push, twist', text: 'Height, speed, push, twist… one clear instant builds a whole curve across the sky.' },
    ],
    eval: (u) => ({
      launchU: 1.25, arms: 1, ignited: true, axesAlpha: 1, tAxisGrow: 1, cloudLift: 1.0,
      showP0: 0.72, showP1: 0.80, showP2: 0.88, showP3: 1, showAllTips: true,
      drawT: 1.5, c2: 0.5, c3: 1 / 6, showTrue: 1, gapDeg: 3,
      flashCurve: u > 0.2 && u < 0.82 ? 'true' : null, flashU: clamp((u - 0.2) / 0.62, 0, 1),
    }),
  },
  {
    id: 'b19', step: 6, notationStage: 4, raw: 14.4, settle: 3.6, label: 'Shrinking the Error Band', sub: 'From n = 0 to n = 7 · miss under 0.001', dot: '#c4642f', accent: '#c4642f', cam: 'plates',
    eq: String.raw`T_n(1.5) = 1 + 1.5 + \tfrac{1.5^2}{2!} + \cdots + \textcolor{#265c48}{\tfrac{1.5^n}{n!}}`,
    eqWords: String.raw`\text{More simple pieces }\longrightarrow\text{ miss under }0.001`,
    whyQ: 'Why does the amber Error Band collapse to nothing?',
    whyA: 'Factorials grow unimaginably fast (7! = 5,040!). Dividing by such huge numbers crushes any leftover miss until the guess hugs the rocket tighter than a hair.',
    inlineSlider: { key: 'degN', label: 'terms n', min: 0, max: 7, step: 1, target: 7, tol: 0.2 },
    presets: { label: 'n', key: 'lessonDegN', items: [['1', 1], ['3', 3], ['5', 5], ['7', 7]] },
    whatIf: [{ label: 'Compare n = 1 vs n = 7', key: 'degN', val: 1, outcome: 'With just 1 term, the miss is 1.98! With 7 terms, the miss collapses below 0.001.' }],
    phrases: [
      { at: 0.00, ink: '#c4642f', anchor: 'inset', piece: 'err', hl: 'amber Error Band', text: 'Watch the amber Error Band hug our rocket as we stack more terms from 0 to 7.' },
      { at: 0.50, ink: '#265c48', anchor: 'gap', piece: 'p2', hl: 'under 0.001', text: 'By term 7, the miss drops under 0.001—even your phone calculator uses simple sums just like this!' },
    ],
    eval: (u) => evalB19(u, state.overrideDegN),
  },

  // ── ACT 7: BEYOND ROCKETS · REAL WAVES (72s) ──────────────────────────────
  {
    id: 'b20', step: 7, notationStage: 4, raw: 14.4, settle: 3.6, label: 'A Swinging Pendulum', sub: 'The exact same recipe traces real waves', dot: '#573a78', accent: '#573a78', cam: 'plates',
    eq: String.raw`\cos(x)`,
    eqWords: String.raw`\text{Swinging wave}`,
    whyQ: 'Does this trick work on every smooth function?',
    whyA: 'Surprisingly, no! Smoothness alone is not enough—a famous counterexample is e^(−1/x²), which is infinitely smooth yet completely flat at x = 0 so its Taylor series stays 0 everywhere. Taylor series only rebuild a function where its leftover remainder shrinks to zero (called real analytic), such as eˣ, sin(x), and cos(x).',
    altMode: 'cosSym',
    phrases: [
      { at: 0.00, ink: '#7d5a1c', anchor: 'altCenter', piece: 'p0', hl: 'brass pendulum', text: 'This recipe is not just for rockets. Watch this brass pendulum trace a smooth wave, cos(x).' },
      { at: 0.50, ink: '#573a78', anchor: 'altCenter', piece: 'p1', hl: 'exact same height', text: 'Left side, right side—swing the same angle either way, and the height is identical.' },
    ],
    eval: (u) => ({ launchU: 1.25, arms: 1, ignited: true, cloudLift: 1.0, altN: u < 0.5 ? 2 : 4, plate: null, plateAlpha: 0 }),
  },
  {
    id: 'b21', step: 7, notationStage: 4, raw: 14.4, settle: 3.6, label: 'Mirror Symmetry', sub: 'Why odd powers vanish on cos(x)', dot: '#573a78', accent: '#573a78', cam: 'plates',
    eq: String.raw`\cos(x) \approx 1 - \textcolor{#265c48}{\frac{x^2}{2!}} + \textcolor{#265c48}{\frac{x^4}{4!}} - \cdots`,
    eqWords: String.raw`\text{Mirror wave}\;\longrightarrow\;\text{even bends only}`,
    whyQ: 'Why are x and x³ completely missing from cos(x)?',
    whyA: 'Odd powers flip upside-down on the left side (like (−2)³ = −8 vs 2³ = +8). Since a pendulum swings symmetrically, only even mirror-friendly powers survive!',
    altMode: 'cosSym',
    phrases: [
      { at: 0.00, ink: '#573a78', anchor: 'inset', piece: 'p1', hl: 'mirror image', text: 'Because cos(x) is a perfect mirror image left and right, odd powers like x and x³ would break the balance.' },
      { at: 0.50, ink: '#265c48', anchor: 'altCenter', piece: 'p2', hl: 'only even powers', text: 'So only even powers survive: 1, x², x⁴, x⁶—each one perfectly symmetric!' },
    ],
    eval: (u) => ({ launchU: 1.25, arms: 1, ignited: true, cloudLift: 1.0, altN: Math.min(6, Math.floor(u * 3.5) * 2), plate: 'cosrem', plateAlpha: 1 }),
  },
  {
    id: 'b22', step: 7, notationStage: 4, raw: 14.4, settle: 3.6, label: 'Balancing the Wave', sub: 'Alternating +, − signs hug back', dot: '#265c48', accent: '#265c48', cam: 'plates',
    eq: String.raw`T_6(x) = 1 - \tfrac{x^2}{2!} + \tfrac{x^4}{4!} - \textcolor{#265c48}{\tfrac{x^6}{6!}}`,
    eqWords: String.raw`\text{Down, up, down again hugs the swing}`,
    whyQ: 'Why do the signs flip +, −, +, −?',
    whyA: 'Subtracting x² bends the curve downward off the peak; adding x⁴ curls it back up at the troughs; subtracting x⁶ pulls it down again. A tug-of-war that hugs the wave!',
    altMode: 'cosSym',
    phrases: [
      { at: 0.00, ink: '#8b3626', anchor: 'inset', piece: 'err', hl: 'Wave Miss panel', text: 'Look at the Wave Miss panel: every time a parabola tries to fly away, the next opposite sign pulls it back.' },
      { at: 0.50, ink: '#265c48', anchor: 'altCenter', piece: 'p2', hl: 'wraps smoothly around', text: 'Down, up, down again—alternating signs wrap the polynomial smoothly around the real swing!' },
    ],
    eval: (u) => ({ launchU: 1.25, arms: 1, ignited: true, cloudLift: 1.0, altN: u < 0.35 ? 2 : u < 0.68 ? 4 : 6, plate: 'cosrem', plateAlpha: 1 }),
  },
  {
    id: 'b23', step: 7, notationStage: 4, raw: 14.4, settle: 3.6, label: 'Pick Any Starting Point', sub: 'Use (x − a) AND recompute derivatives at a', dot: '#7d5a1c', accent: '#7d5a1c', cam: 'shore',
    eq: String.raw`T_n(x) = \sum_{k=0}^{n} \frac{f^{(k)}(\textcolor{#7d5a1c}{a})}{k!}\,(x - \textcolor{#7d5a1c}{a})^k`,
    eqWords: String.raw`\text{Shift to }a\text{ and re-measure height, slope, and bend at }a`,
    whyQ: 'Can I just replace x with (x − a) in my old formula?',
    whyA: 'No! Replacing x with (x − a) alone only slides the old shape sideways (dashed curve). To match cos(x) near a new center a, you must ALSO recompute every derivative coefficient f⁽ᵏ⁾(a) at a—for instance at a = π/2, cos(π/2) = 0 and the curvature −cos(π/2) vanishes!',
    altMode: 'cosShift',
    phrases: [
      { at: 0.00, ink: '#7d5a1c', anchor: 'altCenter', piece: 'p0', hl: 'recompute every derivative at a', text: 'To start at a new center a, shift to (x − a) and recompute every derivative at a—just replacing x alone only slides the old parabola.' },
      { at: 0.50, ink: '#8b3626', anchor: 'altCenter', piece: 'err', hl: 'turns straight at π/2', text: 'Watch at π/2: because the recomputed curvature −cos(π/2) is zero, our guess turns straight while the stale shifted parabola stays bent!' },
    ],
    eval: (u) => ({ launchU: 1.25, arms: 1, ignited: true, cloudLift: 1.0, altA: lerp(0, 2.6, easeIO(u)), plate: null, plateAlpha: 0 }),
  },

  // ── ACT 8: WHERE GUESSING STOPS (52s) ─────────────────────────────────────
  {
    id: 'b24', step: 8, notationStage: 4, raw: 14.4, settle: 3.6, label: 'The Division-by-Zero Cliff', sub: 'A surprise wall on 1/(1 − x)', dot: '#8b3626', accent: '#8b3626', cam: 'plates',
    eq: String.raw`\frac{1}{1 - x} = 1 + x + x^2 + \cdots`,
    eqWords: String.raw`\text{A wall at }1\text{ where dividing by }0\text{ breaks}`,
    whyQ: 'Why does guessing fail here when it worked everywhere for rockets and waves?',
    whyA: 'Plug in x = 1 and you get 1/0—a mathematical cliff! No polynomial can cross an infinite pole. Even smoother functions with no real cliff—like 1/(1 + x²)—can hit hidden poles in the complex plane and still stop converging outside (−1, 1).',
    altMode: 'geomWall',
    phrases: [
      { at: 0.00, ink: '#8b3626', anchor: 'altPole', piece: 'err', hl: '1 divided by 0', text: 'Now test one honest surprise: 1/(1 − x). At x = 1, the bottom hits zero—1 divided by 0 shoots straight up a cliff!' },
      { at: 0.50, ink: '#8b3626', anchor: 'altPole', piece: 'err', hl: 'cannot cross that wall', text: 'Smooth guesses built at x = 0 simply cannot cross that crimson wall.' },
    ],
    eval: (u) => ({ launchU: 1.25, arms: 1, ignited: true, cloudLift: 1.0, altN: Math.min(7, 1 + Math.floor(u * 6.5)), plate: 'cliff', plateAlpha: 1 }),
  },
  {
    id: 'b25', step: 8, notationStage: 4, raw: 12.8, settle: 3.2, label: 'The Safe Window (−1, 1)', sub: 'Equal reach left and right of zero', dot: '#265c48', accent: '#265c48', cam: 'plates',
    eq: String.raw`\text{safe window: }\;\textcolor{#265c48}{-1 < x < 1}`,
    eqWords: String.raw`\text{Safe window: between }-1\text{ and }+1`,
    whyQ: 'Wait—if the cliff is at +1, why does guessing also break at −1?',
    whyA: 'A Taylor guess centered at 0 reaches equally far left and right, like opening a compass. Since the cliff at +1 is distance 1 away, the safe window stops at −1 too!',
    altMode: 'geomWall',
    whatIf: [{ label: 'Crank to n = 8', key: 'geomN', val: 8, outcome: 'Inside (−1, 1) the guess hugs tighter and tighter—while outside it swings wildly away!' }],
    phrases: [
      { at: 0.00, ink: '#265c48', anchor: 'altProbe', piece: 'p2', hl: 'distance 1', text: 'Because the cliff sits at distance 1 on the right, our safe window reaches distance 1 left and right: from −1 to +1.' },
      { at: 0.50, ink: '#8b3626', anchor: 'altPole', piece: 'err', hl: 'outside that window', text: 'Inside (−1, 1), more terms hug tighter. Outside that window, the powers grow forever and explode!' },
    ],
    eval: () => ({ launchU: 1.25, arms: 1, ignited: true, cloudLift: 1.0, altN: state.lessonGeomN, plate: 'cliff', plateAlpha: 1 }),
  },
  {
    id: 'b26', step: 8, notationStage: 4, raw: 14.4, settle: 3.6, label: 'Your Open Lab', sub: 'Explore any curve · n = 0 to 7', dot: '#7d5a1c', accent: '#7d5a1c', cam: 'shore',
    eq: String.raw`T_n(x) = \sum_{k=0}^{n} \frac{f^{(k)}(0)}{k!}\,x^k`,
    eqWords: String.raw`\text{One clear snapshot rebuilds a curve}`,
    whyQ: 'What is the one sentence to take with you forever?',
    whyA: 'One clear snapshot—height, speed, push, twist—rebuilds an analytic function wherever its leftover remainder vanishes, not just any smooth curve. Check both the remainder and nearby cliffs (even in the complex plane) to know where the recipe truly holds.',
    altMode: 'explorer',
    inlineExplorer: true,
    phrases: [
      { at: 0.00, ink: '#7d5a1c', anchor: 'inset', piece: 'p0', hl: 'switch curves below', text: 'Now it is yours. Switch curves below and slide the number of terms to watch them snap into place.' },
      { at: 0.50, ink: '#265c48', anchor: 'ptA', piece: 'p2', hl: 'one clear moment', text: 'You started with clouds and zero formulas—and now you truly understand the Taylor series.' },
    ],
    eval: () => ({ launchU: 1.25, arms: 1, ignited: true, cloudLift: 1.0, plate: state.expCurve === 'geom' ? 'cliff' : state.expCurve === 'cos' ? 'cosrem' : state.expCurve === 'sin' ? 'sinrem' : 'rem', plateAlpha: 0.96 }),
  },
];

let TOTAL_DUR = 0;
const SCENES: Scene[] = SCENE_DEFS.map((def) => {
  const dur = def.raw + def.settle;
  const start = TOTAL_DUR;
  TOTAL_DUR += dur;
  return { ...def, dur, start, end: TOTAL_DUR };
});

export { SCENES, TOTAL_DUR };
