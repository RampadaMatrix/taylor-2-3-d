import * as THREE from 'three';
import type { CamPreset, CamPresetKey, PaletteColors } from './types.js';

// ============================================================================
// 1. EXACT SHARED GEOMETRY & C¹ LAUNCH-TO-MATH ANCHOR
//    Single source of truth: pad -> vertical 90° liftoff -> monotonic pitchover
//    -> exact Point A = (0, 23.0, -72) -> exact C¹ continuation into P₁(t) = 1 + t!
// ============================================================================
const FACT: readonly number[] = [1, 1, 2, 6, 24, 120, 720, 5040];
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const easeIO = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t: number): number => 1 - Math.pow(1 - clamp(t, 0, 1), 3);

const COLORS = {
  true: 0x1e4b85,
  p0: 0x8f6620,
  p1: 0x573a78,
  p2: 0x265c48,
  p3: 0x1a5663,
  err: 0x9c2e1e,
  axis: 0x1b2733,
  axisDim: 0x16202a,
} as const;

const HEX = {
  true: '#1e4b85', trueHi: '#8ab8e6',
  p0: '#7d5a1c', p0Hi: '#e2be72',
  p1: '#573a78', p1Hi: '#c8afe6',
  p2: '#265c48', p2Hi: '#88c4aa',
  p3: '#1a5663', p3Hi: '#83c2ce',
  err: '#8b3626', errHi: '#e29481',
  point: '#141c24',
} as const;

const PAD_X = -12.0;
const PAD_Z = -72.0;
const CLOUD_BASE_Y = 23.0;
const CLOUD_FADE_SPAN = 6.5;
const GT_POW = 2.6;

// Launch path: strictly 90.0° vertical at u=0, clears all 4 lightning masts (y=8.6, drift=+0.78 << 5.2)
const H_START = new THREE.Vector3(PAD_X, 0.72, PAD_Z);
const H_END = new THREE.Vector3(0, CLOUD_BASE_Y, PAD_Z);

function launchPos(u: number): THREE.Vector3 {
  const uu = Math.max(0, u);
  return new THREE.Vector3(
    PAD_X + (-PAD_X) * Math.pow(uu, GT_POW),
    0.72 + (CLOUD_BASE_Y - 0.72) * uu,
    PAD_Z
  );
}

function launchTan(u: number): THREE.Vector3 {
  const uu = Math.max(0.0001, u);
  return new THREE.Vector3(
    (-PAD_X) * GT_POW * Math.pow(uu, GT_POW - 1),
    CLOUD_BASE_Y - 0.72,
    0
  ).normalize();
}

const M_END = launchTan(1.0);

// Exact C¹ Scale so P₁(t) = 1 + t matches the rocket's exiting pitch angle (35.5°, slope = 0.7141)
const M_SX = 10.0;
const M_SY = ((CLOUD_BASE_Y - 0.72) / ((-PAD_X) * GT_POW)) * M_SX; // 7.1410256...
const mathToWorld = (t: number, h: number, zOff = 0): THREE.Vector3 =>
  new THREE.Vector3(t * M_SX, (CLOUD_BASE_Y - M_SY) + h * M_SY, PAD_Z + zOff);

function taylorE(t: number, deg: number, c2 = 0.5, c3 = 1 / 6): number {
  let y = 1;
  if (deg >= 1) y += t;
  if (deg >= 2) y += c2 * t * t;
  if (deg >= 3) y += c3 * t * t * t;
  for (let k = 4; k <= deg; k++) y += Math.pow(t, k) / FACT[k];
  return y;
}

function taylorEDeriv(t: number, deg: number, c2 = 0.5, c3 = 1 / 6): number {
  if (deg <= 0) return 0;
  let dy = 1;
  if (deg >= 2) dy += 2 * c2 * t;
  if (deg >= 3) dy += 3 * c3 * t * t;
  for (let k = 4; k <= deg; k++) dy += Math.pow(t, k - 1) / FACT[k - 1];
  return dy;
}

function taylorCos(x: number, deg: number, a = 0, customC2: number | null = null): number {
  const dx = x - a;
  let y = 0;
  for (let k = 0; k <= deg; k++) {
    if (k === 2 && customC2 !== null && a === 0) {
      y += customC2 * dx * dx;
      continue;
    }
    const d = [Math.cos(a), -Math.sin(a), -Math.cos(a), Math.sin(a)][k % 4];
    y += (d / FACT[k]) * Math.pow(dx, k);
  }
  return y;
}

function taylorGeom(x: number, deg: number): number {
  let y = 0;
  for (let k = 0; k <= deg; k++) y += Math.pow(x, k);
  return y;
}

function taylorSin(x: number, deg: number): number {
  let y = 0;
  for (let k = 0; k <= deg; k++) {
    const d = [0, 1, 0, -1][k % 4];
    y += (d / FACT[k]) * Math.pow(x, k);
  }
  return y;
}

const fmtTime = (s: number): string =>
  `${String(Math.floor(Math.max(0, s) / 60)).padStart(2, '0')}:${String(Math.floor(Math.max(0, s)) % 60).padStart(2, '0')}`;

// Act titles for the calm 8-act Class 10 guided discovery film
const STEP_TITLES: readonly string[] = [
  'The Foggy Launch',
  'Up Close Secret',
  'Just the Height',
  'Steady Speed',
  'Pressing the Gas',
  'Changing Push',
  'Real Waves',
  'Where It Stops',
];

// High-contrast textbook print inks for KaTeX, phrases, tether & linked inset
const INK: Required<PaletteColors> = {
  true: '#1e4b85',
  p0: '#7d5a1c',
  p1: '#573a78',
  p2: '#265c48',
  p3: '#1a5663',
  err: '#8b3626',
  muted: '#3d4a56',
};

export const CAMS: Record<CamPresetKey, CamPreset> = {
  pad:    { pos: [PAD_X + 11.5, 4.2, PAD_Z + 19.5], target: [PAD_X, 5.2, PAD_Z] },
  shore:  { pos: [0, 6.4, 34], target: [5.5, 26.8, PAD_Z] },
  plates: { pos: [14, 24.5, 16], target: [16.5, 28.0, PAD_Z] },
  fan:    { pos: [5.5, 9.5, 32], target: [6.0, 28.5, PAD_Z] },
};

export {
  FACT, clamp, lerp, easeIO, easeOut,
  COLORS, HEX, INK, STEP_TITLES,
  PAD_X, PAD_Z, CLOUD_BASE_Y, CLOUD_FADE_SPAN, GT_POW,
  H_START, H_END, M_SX, M_SY, M_END,
  launchPos, launchTan, mathToWorld,
  taylorE, taylorEDeriv, taylorCos, taylorGeom, taylorSin,
  fmtTime,
};
