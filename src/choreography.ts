import type { EvalResult } from './types.js';

// ============================================================================
// PURE REAL-TIME CHOREOGRAPHY KERNEL (DOM-free, THREE-free, unit-testable)
// Single source of truth linking every spoken phrase boundary to exact canvas
// state, shutter flash, fog mystery gating, and live teacher action cues.
// ============================================================================

const c01 = (v: number): number => Math.max(0, Math.min(1, v));
const cl = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const smIO = (t: number): number => {
  const x = c01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
const smOut = (t: number): number => 1 - Math.pow(1 - c01(t), 3);

export interface PhraseTimingLike {
  at: number;
}

export interface PhraseStateResult<T extends PhraseTimingLike> {
  pIdx: number;
  pu: number;
  activePh: T | null;
  startAt: number;
  endAt: number;
}

/**
 * Resolve active phrase index and normalized 0..1 progress within that phrase.
 */
export function getPhraseState<T extends PhraseTimingLike>(phrases: readonly T[] | null | undefined, u: number): PhraseStateResult<T> {
  if (!Array.isArray(phrases) || phrases.length === 0) {
    return { pIdx: 0, pu: c01(u), activePh: null, startAt: 0, endAt: 1 };
  }
  const uC = c01(u);
  let pIdx = 0;
  for (let i = 0; i < phrases.length; i++) {
    if (uC >= phrases[i].at) pIdx = i;
  }
  const startAt = phrases[pIdx].at ?? 0;
  const endAt = pIdx + 1 < phrases.length ? phrases[pIdx + 1].at : 1.0;
  const pu = endAt > startAt ? c01((uC - startAt) / (endAt - startAt)) : 1;
  return { pIdx, pu, activePh: phrases[pIdx], startAt, endAt };
}

/**
 * Exact Act 1 b01 ("Into the Fog") choreography:
 *   - 0.00..0.04: Rocket rests cold on pad (no mystery pill!)
 *   - 0.04..0.14: Ignition + hold-down arms retract
 *   - 0.08..0.52: Smooth steady climb through clear sky, reaching cloud deck right at u = 0.50
 *   - 0.52..0.72: Vanishes fully into thick clouds -> "Where is it now?" fades in gently
 */
export function evalB01(u: number): EvalResult {
  const uC = c01(u);
  const ignited = uC >= 0.04;
  const arms = c01((uC - 0.04) / 0.10);
  let launchU = 0;
  if (uC > 0.08 && uC <= 0.58) {
    const k = (uC - 0.08) / 0.50;
    launchU = 1.18 * Math.pow(k, 1.18);
  } else if (uC > 0.58) {
    launchU = 1.18 + 0.08 * c01((uC - 0.58) / 0.42);
  }
  const pIdx = uC >= 0.50 ? 1 : 0;
  const fogQuestionVis = computeFogQuestionVis({
    pIdx,
    u: uC,
    launchU,
    rocketVis: estimateRocketVisFromLaunchU(launchU),
    cloudLift: 0,
  });
  return {
    launchU,
    arms,
    ignited,
    cloudLift: 0,
    axesAlpha: 0,
    tAxisGrow: 0,
    focusA: 0,
    drawT: 0,
    strobeAlpha: 0,
    photoFlash: 0,
    fogQuestionVis,
  };
}

/**
 * Match world.ts/config.ts cloud fade geometry purely numerically so unit tests
 * stay decoupled from Three.js.
 *   rp.y = launchU <= 1 ? 0.72 + 22.28 * launchU : 23 + (launchU - 1) * 32 * M_END.y
 *   M_END.y = (23 - 0.72) / hypot(12 * 2.6, 22.28) = 22.28 / 38.34 ≈ 0.5811
 */
export function estimateRocketVisFromLaunchU(launchU: number): number {
  const mEndY = 22.28 / Math.hypot(12 * 2.6, 22.28);
  const y = launchU <= 1.0
    ? 0.72 + 22.28 * Math.max(0, launchU)
    : 23.0 + (launchU - 1.0) * 32.0 * mEndY;
  return c01(1 - (y - 21.0) / 6.5);
}

export interface FogQuestionInput {
  pIdx: number;
  u: number;
  launchU: number;
  rocketVis: number;
  cloudLift?: number;
}

/**
 * Strictly gate the Act 1 "Where is it now?" mystery marker so it is ZERO on
 * the pad and ZERO throughout clear-sky climb — only fading in once Phrase 2
 * begins AND the rocket has actually disappeared into the clouds.
 */
export function computeFogQuestionVis({ pIdx, u, launchU, rocketVis, cloudLift = 0 }: FogQuestionInput): number {
  if (pIdx < 1 || u < 0.52 || launchU < 0.96 || cloudLift > 0.2) return 0;
  if (rocketVis > 0.45) return 0;
  const timeGate = c01((u - 0.52) / 0.16);
  const hideGate = c01((0.45 - rocketVis) / 0.35);
  return smOut(Math.min(timeGate, hideGate));
}

/**
 * Crisp 3D camera shutter flash ring/halo peaking right at centerU (when the
 * rocket arrives at A(0, 1) in b02).
 */
export function computePhotoFlash(u: number, centerU = 0.44): number {
  const d = u - centerU;
  if (d < -0.05 || d > 0.18) return 0;
  if (d < 0) return smOut((d + 0.05) / 0.05);
  return Math.pow(1 - d / 0.18, 1.85);
}

/**
 * Exact Act 1 b02 ("The Last Clear Photo") choreography:
 *   - 0.00..0.44: Rocket glides into exact A(0, 1) (launchU: 0.84 -> 1.00)
 *                 STRICTLY zero axes, zero time ruler, zero "Start photo" label yet!
 *   - 0.42..0.60: Camera shutter flashes right at A(0, 1) as Phrase 1 completes.
 *   - 0.48..1.00: Phrase 2 begins — axes, time ruler & "Start photo" unfold OUT OF A(0, 1).
 */
export function evalB02(u: number): EvalResult {
  const uC = c01(u);
  const approachU = smIO(c01(uC / 0.44));
  const launchU = uC <= 0.44
    ? mix(0.84, 1.0, approachU)
    : mix(1.0, 1.18, smIO(c01((uC - 0.52) / 0.48)));
  const photoFlash = computePhotoFlash(uC, 0.44);
  const axesAlpha = uC < 0.48 ? 0 : smOut((uC - 0.48) / 0.28);
  const tAxisGrow = uC < 0.56 ? 0 : smOut((uC - 0.56) / 0.30);
  const focusA = uC < 0.47 ? 0 : smOut((uC - 0.47) / 0.26);
  return {
    launchU,
    arms: 1,
    ignited: true,
    cloudLift: 0,
    axesAlpha,
    tAxisGrow,
    focusA,
    drawT: 0,
    showP0: 0,
    strobeAlpha: 0,
    photoFlash,
    fogQuestionVis: 0,
  };
}

/**
 * Exact Act 1 b02b ("Reading This Picture") choreography:
 *   - Clouds STAY DOWN over the future (t > 0) so the hidden climb is NEVER spoiled!
 *   - Phrase 1 (0..0.50): Past observed snapshots (t <= 0) sweep into A(0, 1).
 *   - Phrase 2 (0.50..1.00): Settles on an observed past bead showing clock ↓ & height ←
 *     plus the live physical-climb elevator dot on the vertical h-axis.
 */
export function evalB02b(u: number): EvalResult {
  const uC = c01(u);
  const drawT = mix(-0.72, -0.25, smIO(c01(uC / 0.50)));
  return {
    launchU: 1.0,
    arms: 1,
    ignited: true,
    cloudLift: 0,
    unknownFog: true,
    physBridge: true,
    axesAlpha: 1,
    tAxisGrow: 1,
    showTrue: c01((uC - 0.08) / 0.20),
    showTrueMinT: -0.78,
    showTrueMaxT: 0.0,
    drawT,
    strobeAlpha: c01((uC - 0.08) / 0.22),
    focusA: uC < 0.50 ? 0.24 : 0.14,
    photoFlash: 0,
    fogQuestionVis: 0,
  };
}

/**
 * Exact Act 2 b03 ("Zooming Way In") choreography:
 *   - Inspects local straightness on the known pre-cloud approach (t <= 0.08)
 *     while keeping the future (t > 0) veiled behind clouds.
 */
export function evalB03(u: number): EvalResult {
  const uC = c01(u);
  return {
    launchU: 1.0,
    arms: 1,
    ignited: true,
    axesAlpha: 1,
    tAxisGrow: 1,
    cloudLift: 0.06,
    unknownFog: true,
    showTrue: 1,
    showTrueMinT: -0.58,
    showTrueMaxT: 0.08,
    drawT: mix(-0.46, -0.14, smIO(c01(uC / 0.78))),
    strobeAlpha: 0.65,
    focusA: 0.62,
    plate: null,
    plateAlpha: 0,
  };
}

/**
 * Exact Act 2 b04 ("The Big Secret") choreography:
 *   - Zoom Box stays veiled over t > 0.08 so the future exponential curve is NOT revealed
 *     before the learner makes their first flat prediction P0 in b05.
 */
export function evalB04(u: number): EvalResult {
  const uC = c01(u);
  return {
    launchU: 1.0,
    arms: 1,
    ignited: true,
    axesAlpha: 1,
    tAxisGrow: 1,
    cloudLift: 0.06,
    unknownFog: true,
    showTrue: 1,
    showTrueMinT: -0.52,
    showTrueMaxT: 0.08,
    showP1: c01((uC - 0.30) / 0.30),
    showP1MinT: -0.45,
    showP1MaxT: 0.08,
    drawT: mix(-0.42, -0.12, smIO(c01(uC / 0.72))),
    strobeAlpha: 0.42,
    focusA: 0.45,
    plate: 'loupe',
    plateAlpha: 1,
    clipFutureLoupe: true,
  };
}

/**
 * Exact Act 3 b06 ("Lift the Clouds"): gate gapDeg strictly until true curve
 * has meaningfully appeared so no phantom brace hangs in empty air.
 */
export function evalB06(u: number, overrideT: number | null = null): EvalResult {
  const uC = c01(u);
  const cloudLift = smIO(c01(uC / 0.44));
  const showTrue = c01((uC - 0.12) / 0.26);
  const gapDeg = showTrue > 0.42 && cloudLift > 0.35 ? 0 : null;
  return {
    launchU: 1.25,
    arms: 1,
    ignited: true,
    axesAlpha: 1,
    tAxisGrow: 1,
    showP0: 1,
    drawT: overrideT ?? mix(0.45, 1.5, smIO(c01(uC / 0.58))),
    cloudLift,
    showTrue,
    focusA: 0.20,
    gapDeg,
  };
}

/**
 * Exact Act 4 b07 ("Cruise Control"): keep green slope triangle centered during
 * Phrase 1; introduce steady line P1 & its gap brace ONLY in Phrase 2!
 */
export function evalB07(u: number, overrideT: number | null = null): EvalResult {
  const uC = c01(u);
  const showP1 = uC < 0.48 ? 0 : c01((uC - 0.48) / 0.24);
  const drawT = overrideT ?? (uC < 0.50
    ? mix(0.95, 1.02, smIO(c01(uC / 0.40)))
    : mix(1.02, 1.28, smIO(c01((uC - 0.50) / 0.42))));
  return {
    launchU: 1.25,
    arms: 1,
    ignited: true,
    axesAlpha: 1,
    tAxisGrow: 1,
    cloudLift: 1.0,
    showP0: 0.78,
    showSlopeTri: c01(uC / 0.26),
    showP1,
    drawT,
    showTrue: 1,
    gapDeg: showP1 > 0.35 ? 1 : null,
  };
}

/**
 * Exact Act 5 b11 ("A Wrong Bend First"):
 *   - Phrase 1 (0..0.50): Gently dial c2 from 0 -> 0.5 to introduce the bend dial.
 *   - Phrase 2 (0.50..1.00): Crank c2 from 0.5 -> 1.0 right on "tempting guess c2 = 1" and HOLD at 1.0.
 */
export function evalB11(u: number, overrideC2: number | null = null): EvalResult {
  const uC = c01(u);
  const autoC2 = uC < 0.50
    ? mix(0.0, 0.5, smIO(c01((uC - 0.12) / 0.34)))
    : mix(0.5, 1.0, smIO(c01((uC - 0.50) / 0.22)));
  return {
    launchU: 1.25,
    arms: 1,
    ignited: true,
    axesAlpha: 1,
    tAxisGrow: 1,
    cloudLift: 1.0,
    showP1: 0.85,
    showP2: 1,
    ribbonP2: c01(uC / 0.38),
    drawT: 1.5,
    c2: overrideC2 ?? autoC2,
    showTrue: 1,
    gapDeg: 2,
    plate: null,
    plateAlpha: 0,
  };
}

/**
 * Exact Act 5 b12 ("The Seesaw Clue"):
 *   - Phrase 1 (0..0.50): Rock c2 gently across 0.5 like a seesaw (0.28 <-> 0.78).
 *   - Phrase 2 (0.50..1.00): Smoothly swing up and HOLD c2 = 1.0 as narration explains
 *     "When c2 = 1, the speed line tilts twice as fast—that is why it overshot!"
 */
export function evalB12(u: number, overrideC2: number | null = null): EvalResult {
  const uC = c01(u);
  let autoC2: number;
  if (uC < 0.50) {
    const k = uC / 0.50;
    autoC2 = 0.53 + 0.26 * Math.sin(k * Math.PI * 2.0);
  } else {
    autoC2 = mix(0.53, 1.0, smIO(c01((uC - 0.50) / 0.22)));
  }
  return {
    launchU: 1.25,
    arms: 1,
    ignited: true,
    axesAlpha: 1,
    tAxisGrow: 1,
    cloudLift: 1.0,
    showP1: 0.80,
    showP2: 1,
    ribbonP2: 0.90,
    drawT: 1.5,
    c2: overrideC2 ?? autoC2,
    showTrue: 1,
    gapDeg: 2,
    plate: 'deriv',
    plateAlpha: 1,
  };
}

/**
 * Exact Act 6 b16 ("The 1/3 Trap"):
 *   - Phrase 1 (0..0.48): Hold c3 = 1/3 so learner clearly sees overshoot.
 *   - Phrase 2 (0.48..1.00): Smoothly peel down 1/3 -> 1/6 and lock with subtle bead flash.
 */
export function evalB16(u: number, overrideC3: number | null = null): EvalResult {
  const uC = c01(u);
  const autoC3 = uC < 0.48
    ? 1 / 3
    : mix(1 / 3, 1 / 6, smIO(c01((uC - 0.48) / 0.26)));
  return {
    launchU: 1.25,
    arms: 1,
    ignited: true,
    axesAlpha: 1,
    tAxisGrow: 1,
    cloudLift: 1.0,
    showP2: 0.85,
    showP3: 1,
    ribbonP3: 0.92,
    drawT: 1.5,
    c2: 0.5,
    c3: overrideC3 ?? autoC3,
    showTrue: 1,
    gapDeg: 3,
    plate: 'd2',
    plateAlpha: 1,
    flashCurve: uC > 0.76 && uC < 0.96 ? 'p3' : null,
    flashU: c01((uC - 0.76) / 0.20),
  };
}

/**
 * Exact Act 6 b17 ("Drop & Restore"):
 *   - Phrase 1 (0..0.50): Strictly HOLD c3 = 0 so forecast sits at 3.625.
 *   - Phrase 2 (0.50..1.00): Smoothly restore c3: 0 -> 1/6 and hold.
 */
export function evalB17(u: number): EvalResult {
  const uC = c01(u);
  const c3 = uC < 0.50
    ? 0.0
    : mix(0.0, 1 / 6, smIO(c01((uC - 0.50) / 0.22)));
  return {
    launchU: 1.25,
    arms: 1,
    ignited: true,
    axesAlpha: 1,
    tAxisGrow: 1,
    cloudLift: 1.0,
    showP1: 0.45,
    showP2: 0.85,
    showP3: 1,
    ribbonP3: uC >= 0.50 ? mix(0.08, 0.88, smOut(c01((uC - 0.50) / 0.24))) : 0.08,
    drawT: 1.5,
    c2: 0.5,
    c3,
    showTrue: 1,
    gapDeg: 3,
  };
}

/**
 * Exact Act 6 b19 ("Shrinking the Error Band"):
 *   - Automatically enables the amber Error Band (autoErrorBand: true) so prose
 *     matches canvas even without clicking the bottom-right toggle!
 *   - Stacks n = 0 -> 4 in Phrase 1, 5 -> 7 in Phrase 2, locking at n = 7 by u = 0.78.
 */
export function evalB19(u: number, overrideDegN: number | null = null): EvalResult {
  const uC = c01(u);
  let autoN: number;
  if (uC < 0.50) {
    autoN = Math.min(4, Math.floor((uC / 0.50) * 5));
  } else {
    autoN = Math.min(7, 5 + Math.floor(((uC - 0.50) / 0.28) * 3));
  }
  const n = overrideDegN ?? autoN;
  return {
    launchU: 1.25,
    arms: 1,
    ignited: true,
    axesAlpha: 1,
    tAxisGrow: 1,
    cloudLift: 1.0,
    showGhosts: true,
    ghostN: n,
    autoErrorBand: true,
    showP1: 0.32,
    showP2: 0.42,
    showP3: 0.62,
    drawT: 1.5,
    c2: 0.5,
    c3: 1 / 6,
    showTrue: 1,
    gapDeg: n,
    plate: 'rem',
    plateAlpha: 1,
  };
}

/**
 * Calm, plain-language teacher action cue describing what is actively happening
 * on the canvas right this moment (no telemetry, no debug jargon, stage-safe!).
 */
export function getTeacherCue(sceneId: string, u: number, ev: Partial<EvalResult> = {}): string {
  const uC = c01(u);
  switch (sceneId) {
    case 'b01':
      if (uC < 0.06) return 'Rocket ready on the pad';
      if (uC < 0.50) return 'Climbing downrange into the sky…';
      if ((ev.fogQuestionVis ?? 0) < 0.15) return 'Entering the cloud deck…';
      return 'Hidden inside thick clouds';
    case 'b02':
      if (uC < 0.40) return 'Framing the last clear moment…';
      if (uC < 0.52) return 'Snapping photo · resetting clock to 0 s';
      return 'Switching to time–height graph…';
    case 'b02b':
      if (uC < 0.50) return 'Mapping climb onto time–height strip…';
      return 'Future stays hidden · reading past bead';
    case 'b03':
      return 'Zooming in on the clear approach…';
    case 'b04':
      return uC < 0.45 ? 'Peeking inside Zoom Box (future veiled)' : 'Spotting the simple start clue';
    case 'b05':
      return 'Holding a flat level guess at 1 m';
    case 'b06':
      return uC < 0.36 ? 'Lifting the clouds for the first time…' : 'Measuring the gap to P₀';
    case 'b07':
      return uC < 0.48 ? 'Highlighting rise over run step' : 'Extending steady line P₁';
    case 'b08':
      return uC < 0.52 ? 'Pivoting flat guess into a line…' : 'Locking P₁ = 1 + t';
    case 'b09':
      return 'Checking closeness near 0.25 s';
    case 'b10':
      return (ev.drawT ?? 0) < 0 ? 'Rewinding backward to inspect bend' : 'Stretching time forward to see gap grow';
    case 'b11a':
      return uC < 0.50 ? 'Comparing equal +1 steps' : 'Stacking growing jumps +1, +3, +5';
    case 'b11':
      if (uC < 0.50) return `Dialing bend c₂ → ${(ev.c2 ?? 0).toFixed(2)}`;
      return (ev.c2 ?? 0) >= 0.98 ? 'Holding overshoot at c₂ = 1.00' : `Cranking bend c₂ → ${(ev.c2 ?? 1).toFixed(2)}`;
    case 'b12':
      if (uC < 0.50) return 'Rocking speed line like a seesaw…';
      return (ev.c2 ?? 0) >= 0.98 ? 'Holding c₂ = 1.00 (tilts 2× too fast)' : 'Swinging dial up to c₂ = 1.00…';
    case 'b13':
      return uC < 0.50 ? 'Tracing triangle under speed ramp' : 'Locking half-rectangle area = ½ t²';
    case 'b14': {
      const c2 = ev.c2 ?? 0.5;
      return Math.abs(c2 - 0.5) <= 0.005 ? 'Exact lock at c₂ = 0.50 (2c₂ = 1.00)' : `Exploring c₂ = ${c2.toFixed(2)} (2c₂ = ${(2 * c2).toFixed(2)})`;
    }
    case 'b15':
      return uC < 0.50 ? 'Adding cubic twist t³…' : 'Checking gas-pedal seesaw';
    case 'b16':
      if (uC < 0.48) return 'Holding 1/3 trap (overshoots rocket)';
      return Math.abs((ev.c3 ?? 0) - 1 / 6) < 0.006 ? 'Locked at c₃ = 1/6 (÷ 3!)' : 'Dialing c₃ down from 1/3 → 1/6…';
    case 'b17':
      if (uC < 0.50) return 'Cubic piece switched off (3.625)';
      return Math.abs((ev.c3 ?? 0) - 1 / 6) < 0.006 ? 'Restored ÷ 3! = 6' : 'Restoring cubic piece…';
    case 'b18':
      return 'Stacking height, speed, push & twist';
    case 'b19': {
      const n = ev.ghostN ?? 0;
      return n >= 7 ? 'Error Band locked at n = 7 (< 0.001)' : `Stacking n = ${n} with Error Band…`;
    }
    case 'b20':
    case 'b21':
    case 'b22':
      return `Swinging wave · showing ${ev.altN ?? 2} even terms`;
    case 'b23':
      return `Recentering at a = ${(ev.altA ?? 0).toFixed(2)} · updating f⁽ᵏ⁾(a)`;
    case 'b24':
    case 'b25':
      return `Testing wall at x = 1 · n = ${ev.altN ?? 4}`;
    case 'b26':
      return 'Free sandbox — try any curve & degree';
    default:
      return '';
  }
}

export { cl };
