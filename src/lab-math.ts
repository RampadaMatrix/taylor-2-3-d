import type { PendulumMode, Point2D, ZoomMag } from './types.js';

// Pure, dependency-free math helpers for the 3D Taylor Spatial Lab
// (unit-tested with node:test in src/lab-math.test.ts)

const FACT: readonly number[] = [1, 1, 2, 6, 24, 120, 720, 5040];

function clampNum(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function evalTaylorE(t: number, deg: number, c2 = 0.5, c3 = 1 / 6): number {
  let y = 1;
  if (deg >= 1) y += t;
  if (deg >= 2) y += c2 * t * t;
  if (deg >= 3) y += c3 * t * t * t;
  for (let k = 4; k <= deg; k++) y += Math.pow(t, k) / FACT[k];
  return y;
}

function evalTaylorEDerivOrder(t: number, deg: number, order: number, c2 = 0.5, c3 = 1 / 6): number {
  // Exact k-th derivative of the polynomial T_deg(t) with custom c2, c3
  let dy = 0;
  for (let m = order; m <= deg; m++) {
    const coeff = m <= 1 ? 1 : m === 2 ? c2 : m === 3 ? c3 : 1 / FACT[m];
    let mult = 1;
    for (let j = 0; j < order; j++) mult *= (m - j);
    dy += coeff * mult * Math.pow(t, m - order);
  }
  return dy;
}

export interface SafeCorridorInput {
  deg?: number;
  c2?: number;
  c3?: number;
  tol?: number;
  tMin?: number;
  tMax?: number;
  steps?: number;
}

export interface SafeCorridorResult {
  lo: number;
  hi: number;
  width: number;
}

/**
 * Computes the contiguous accuracy corridor [lo, hi] around t = 0
 * where |e^t - T_deg(t)| <= tol.
 */
export function computeSafeCorridor({
  deg = 1,
  c2 = 0.5,
  c3 = 1 / 6,
  tol = 0.05,
  tMin = -1.4,
  tMax = 1.5,
  steps = 120,
}: SafeCorridorInput): SafeCorridorResult {
  const stepR = tMax / steps;
  const stepL = Math.abs(tMin) / steps;
  let hi = 0;
  for (let i = 1; i <= steps; i++) {
    const t = i * stepR;
    if (Math.abs(Math.exp(t) - evalTaylorE(t, deg, c2, c3)) <= tol) hi = t;
    else break;
  }
  let lo = 0;
  for (let i = 1; i <= steps; i++) {
    const t = -i * stepL;
    if (Math.abs(Math.exp(t) - evalTaylorE(t, deg, c2, c3)) <= tol) lo = t;
    else break;
  }
  return { lo: Number(lo.toFixed(4)), hi: Number(hi.toFixed(4)), width: Number((hi - lo).toFixed(4)) };
}

/**
 * Evaluates |1 / (1 - (x + iy))| clamped smoothly for 3D terrain rendering.
 */
export function computeComplexPoleHeight(x: number, y: number, maxH = 3.2): number {
  const dx = 1 - x;
  const dist = Math.hypot(dx, y);
  if (dist < 1e-4) return maxH;
  return Math.min(maxH, 1 / dist);
}

export interface ExplodeOffsets {
  trueZ: number;
  p0Z: number;
  p1Z: number;
  p2Z: number;
  p3Z: number;
  band1Z: number;
  band2Z: number;
  band3Z: number;
  gapPx: number;
}

/**
 * Computes smooth CAD exploded-layer Z offsets separating P₀..P₃ & ribbons.
 */
export function computeExplodeOffsets(explodeAmount: number): ExplodeOffsets {
  const k = clampNum(explodeAmount, 0, 1);
  return {
    trueZ: 0.18 + k * 4.2,
    p0Z: 0.18 - k * 4.8,
    p1Z: 0.19 - k * 2.4,
    p2Z: 0.20 + k * 0.4,
    p3Z: 0.21 + k * 2.8,
    band1Z: 0.15 - k * 1.4,
    band2Z: 0.15 + k * 1.4,
    band3Z: 0.15 + k * 3.8,
    gapPx: k,
  };
}

export interface DerivativeStackPlane {
  order: number;
  label: string;
  z: number;
  opacity: number;
}

/**
 * Computes depth spacing & visibility for the 3D Derivative Stack glass planes.
 */
export function computeDerivativeStackPlanes(unfoldAmount: number): DerivativeStackPlane[] {
  const k = clampNum(unfoldAmount, 0, 1);
  const gap = 8.6 * k;
  return [
    { order: 0, label: 'f(t)', z: 0, opacity: 1.0 },
    { order: 1, label: "f'(t)", z: -gap, opacity: k },
    { order: 2, label: "f''(t)", z: -gap * 2, opacity: k },
    { order: 3, label: "f'''(t)", z: -gap * 3, opacity: k },
  ];
}

/**
 * Evaluates target derivative order value for polynomial T_deg(t).
 */
export { evalTaylorEDerivOrder };

export interface ErrorToneInput {
  error?: number;
  locked?: boolean;
}

export interface ErrorToneParams {
  baseHz: number;
  harmonyHz: number;
  detuneCents: number;
  gain: number;
}

/**
 * Computes gentle harmonic audio parameters mapping error magnitude -> consonance.
 */
export function computeErrorToneParams({ error = 0, locked = false }: ErrorToneInput): ErrorToneParams {
  const e = clampNum(error, 0, 4);
  const norm = clampNum(e / 2.5, 0, 1);
  const baseHz = locked ? 523.25 : 293.66; // C5 chime when locked, warm D4 root otherwise
  const harmonyHz = locked ? 659.25 : baseHz * (1.5 - norm * 0.18); // resolves to pure major 3rd / 5th
  const detuneCents = locked ? 0 : Math.round(norm * 28);
  const gain = locked ? 0.08 : 0.025 + norm * 0.025;
  return { baseHz, harmonyHz, detuneCents, gain };
}

export interface ZoomScaleFactor {
  mag: ZoomMag;
  spanT: number;
  spanH: number;
  tickStep: number;
}

/**
 * Computes camera framing span for the interactive Local-Flatness Microscope Dive.
 */
export function computeZoomScaleFactor(mag: number): ZoomScaleFactor {
  const m: ZoomMag = mag === 100 ? 100 : mag === 10 ? 10 : 1;
  return {
    mag: m,
    spanT: 1.4 / m,
    spanH: 1.4 / m,
    tickStep: m === 100 ? 0.005 : m === 10 ? 0.05 : 0.5,
  };
}

function sampleCubic(p0: Point2D, p1: Point2D, p2: Point2D, p3: Point2D, n: number): Point2D[] {
  const out: Point2D[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    out.push({
      x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
      y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
    });
  }
  return out;
}

export interface CurlyBraceInput {
  xBase?: number;
  yLo?: number;
  yHi?: number;
  side?: number;
  width?: number;
  segPerCurve?: number;
}

export interface CurlyBraceResult {
  pts: Point2D[];
  cusp: Point2D;
  width: number;
}

/**
 * Generates exact 2D calligraphic curly brace points ("}" for side=+1, "{" for side=-1)
 * spanning [yLo, yHi] flush against xBase with its sharp center cusp at (xBase + side*w, midY).
 */
export function computeCurlyBracePoints({
  xBase = 0,
  yLo = 0,
  yHi = 1,
  side = 1,
  width = 1.05,
  segPerCurve = 8,
}: CurlyBraceInput): CurlyBraceResult {
  const s = side < 0 ? -1 : 1;
  const span = Math.max(0.08, yHi - yLo);
  const midY = (yLo + yHi) * 0.5;
  const w = Math.min(width, Math.max(0.38, span * 0.36));
  const cTop = Math.min(span * 0.24, w * 0.88);
  const cMid = Math.min(span * 0.26, w * 0.96);
  const xStem = xBase + s * w * 0.50;
  const xTip = xBase + s * w;

  const seg1 = sampleCubic(
    { x: xBase, y: yHi },
    { x: xBase + s * w * 0.55, y: yHi },
    { x: xStem, y: yHi - cTop * 0.22 },
    { x: xStem, y: yHi - cTop },
    segPerCurve
  );
  const seg2 = sampleCubic(
    { x: xStem, y: midY + cMid },
    { x: xStem, y: midY + cMid * 0.26 },
    { x: xBase + s * w * 0.72, y: midY + cMid * 0.03 },
    { x: xTip, y: midY },
    segPerCurve
  );
  const seg3 = sampleCubic(
    { x: xTip, y: midY },
    { x: xBase + s * w * 0.72, y: midY - cMid * 0.03 },
    { x: xStem, y: midY - cMid * 0.26 },
    { x: xStem, y: midY - cMid },
    segPerCurve
  );
  const seg4 = sampleCubic(
    { x: xStem, y: yLo + cTop },
    { x: xStem, y: yLo + cTop * 0.22 },
    { x: xBase + s * w * 0.55, y: yLo },
    { x: xBase, y: yLo },
    segPerCurve
  );

  const pts = [...seg1, ...seg2, ...seg3.slice(1), ...seg4];
  return { pts, cusp: { x: xTip, y: midY }, width: w };
}

export interface LagrangeBoundInput {
  t?: number;
  deg?: number;
}

export interface LagrangeBoundResult {
  M: number;
  bound: number;
  center: number;
  lo: number;
  hi: number;
}

/**
 * Computes exact Lagrange remainder bound for T_n(t) approximating e^t at a = 0:
 * |R_n(t)| <= max(1, e^t) * |t|^(n+1) / (n+1)!
 */
export function computeLagrangeBound({ t = 0, deg = 1 }: LagrangeBoundInput): LagrangeBoundResult {
  const n = Math.max(0, Math.min(7, Math.floor(deg)));
  const M = Math.max(1, Math.exp(t));
  const denom = (n + 1) <= 7 ? FACT[n + 1] : 40320;
  const bound = M * Math.pow(Math.abs(t), n + 1) / denom;
  const center = evalTaylorE(t, n, 0.5, 1 / 6);
  return {
    M,
    bound,
    center,
    lo: center - bound,
    hi: center + bound,
  };
}

export interface PendulumStateInput {
  mode?: PendulumMode;
  x?: number;
  length?: number;
}

export interface PendulumState {
  angle: number;
  bobX: number;
  bobY: number;
  projY: number;
}

/**
 * Computes small-angle & exact pendulum bob coordinates for the physical cos/sin oscillator.
 */
export function computePendulumState({ mode = 'cos', x = 0, length = 3.6 }: PendulumStateInput): PendulumState {
  const angle = mode === 'sin' ? Math.sin(x) : Math.cos(x);
  const sinA = Math.sin(angle);
  const cosA = Math.cos(angle);
  return {
    angle,
    bobX: sinA * length,
    bobY: -cosA * length,
    projY: mode === 'sin' ? Math.sin(x) : Math.cos(x),
  };
}

export interface CoeffMatchInput {
  value?: number;
  target?: number;
  derivFactor?: number;
  exactTol?: number;
  closeTol?: number;
}

export interface CoeffMatchResult {
  status: 'exact' | 'close' | 'off';
  exact: boolean;
  close: boolean;
  err: number;
  deriv: number;
  targetDeriv: number;
}

/**
 * Evaluates a learner's tuned polynomial coefficient honestly against its exact target.
 * Distinguishes 'exact' (true mathematical match within slider precision) from 'close'
 * (near the target, never mislabeled as an exact match) and 'off', always returning
 * the exact resulting derivative derivFactor * value (e.g. 2*c2 = 0.94 when c2 = 0.47).
 */
export function evaluateCoeffMatch({
  value = 0,
  target = 0.5,
  derivFactor = 2,
  exactTol = 0.005,
  closeTol = 0.035,
}: CoeffMatchInput = {}): CoeffMatchResult {
  const err = Math.abs(value - target);
  const deriv = derivFactor * value;
  const targetDeriv = derivFactor * target;
  const exact = err <= exactTol + 1e-9;
  const close = !exact && err <= closeTol + 1e-9;
  const status: CoeffMatchResult['status'] = exact ? 'exact' : close ? 'close' : 'off';
  return { status, exact, close, err, deriv, targetDeriv };
}
