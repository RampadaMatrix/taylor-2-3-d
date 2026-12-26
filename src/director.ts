import type {
  AnchorKey,
  CamPreset,
  ObstacleRect,
  PieceId,
  PieceMeta,
  PieceMetaWithDisplay,
  PlateKind,
  RectLike,
  StudioMode,
  TetherRoute,
} from './types.js';

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/**
 * Pure, DOM-free cinematic 3D camera director & pedagogical spotlight engine.
 * Computes tight, calm 3/4 dolly framing from exact world bounding boxes so
 * the active derivation fills the unobstructed viewport corridor clearly
 * (away from the left teaching tray and top-right proof inset).
 */

export interface PieceWeightInput {
  activePiece?: PieceId | null;
  hoverPiece?: PieceId | null;
  piece: PieceId;
  base?: number;
}

export function computePieceWeights({ activePiece = null, hoverPiece = null, piece, base = 0 }: PieceWeightInput): number {
  if (base <= 0.01) return 0;
  if (hoverPiece) {
    return hoverPiece === piece ? Math.min(1, base + 0.25) : base * 0.24;
  }
  if (activePiece) {
    return activePiece === piece ? Math.min(1, base + 0.16) : Math.max(0.24, base * 0.56);
  }
  return base;
}

interface FrameMathRegionInput {
  minT: number;
  maxT: number;
  minH: number;
  maxH: number;
  padZ: number;
  cloudBaseY: number;
  mSx: number;
  mSy: number;
  plateOpen?: boolean;
  yawBias?: number;
  pitchDrop?: number;
  zoomScale?: number;
  minDist?: number;
  maxDist?: number;
}

function frameMathRegion({
  minT, maxT, minH, maxH,
  padZ, cloudBaseY, mSx, mSy,
  plateOpen = false,
  yawBias = 0.16,
  pitchDrop = -1.2,
  zoomScale = 1.0,
  minDist = 19,
  maxDist = 66,
}: FrameMathRegionInput): CamPreset {
  const cx = ((minT + maxT) * 0.5) * mSx;
  const cy = cloudBaseY + (((minH + maxH) * 0.5) - 1.0) * mSy;
  const spanX = Math.max(5.5, (maxT - minT) * mSx);
  const spanY = Math.max(5.2, (maxH - minH) * mSy);

  const d = clamp(Math.max(spanY * 1.96, spanX * 1.16) * zoomScale, minDist, maxDist);
  const trayShift = plateOpen ? -d * 0.045 : -d * 0.11;

  const targetX = cx + trayShift;
  const targetY = cy;
  const camX = targetX + Math.sin(yawBias) * d;
  const camY = targetY + pitchDrop;
  const camZ = padZ + Math.cos(yawBias) * d;

  return { pos: [camX, camY, camZ], target: [targetX, targetY, padZ] };
}

function getAnchorAngleBias(activeAnchor: AnchorKey, sec = 0): { yaw: number; pitch: number; zoom: number } {
  const breath = Math.sin(sec * 0.36) * 0.02;
  switch (activeAnchor) {
    case 'ptA':      return { yaw: -0.18 + breath, pitch: -0.7, zoom: 0.92 };
    case 'slopeTri': return { yaw: 0.12 + breath,  pitch: -0.5, zoom: 0.88 };
    case 'bandP1':
    case 'bandP2':
    case 'bandP3':   return { yaw: 0.24 + breath,  pitch: -1.1, zoom: 0.95 };
    case 'gap':      return { yaw: -0.12 + breath, pitch: -0.35, zoom: 0.92 };
    case 'rocket':   return { yaw: 0.18 + breath,  pitch: -2.0, zoom: 0.98 };
    case 'forecast': return { yaw: -0.18 + breath, pitch: -1.0, zoom: 0.94 };
    case 'inset':    return { yaw: 0.12 + breath,  pitch: -0.9, zoom: 1.06 };
    default:         return { yaw: 0.14 + breath,  pitch: -1.0, zoom: 0.98 };
  }
}

export interface CameraGoalInput {
  mode?: StudioMode;
  sceneId?: string;
  u?: number;
  launchU?: number;
  rocketPos?: { x: number; y: number; z: number };
  drawT?: number;
  c2?: number;
  c3?: number;
  gapDeg?: number | null;
  activeAnchor?: AnchorKey;
  altA?: number;
  useAlt?: boolean;
  exTask?: number;
  taskIdx?: number;
  plateOpen?: boolean;
  sec?: number;
  padX?: number;
  padZ?: number;
  cloudBaseY?: number;
  mSx?: number;
  mSy?: number;
  zoomMag?: number;
}

export function computeCameraGoal({
  mode = 'lesson',
  sceneId = 'b01',
  u = 0,
  rocketPos = { x: -12, y: 1, z: -72 },
  drawT = 0,
  c2 = 0.5,
  c3 = 1 / 6,
  gapDeg = null,
  activeAnchor = 'ptA',
  altA = 0,
  useAlt = false,
  exTask = 0,
  taskIdx = 0,
  plateOpen = false,
  sec = 0,
  padX = -12,
  padZ = -72,
  cloudBaseY = 23,
  mSx = 10,
  mSy = 7.141,
  zoomMag = 1,
}: CameraGoalInput = {}): CamPreset {
  const ang = getAnchorAngleBias(activeAnchor, sec);

  const frameAltPlate = (focusX = 0, focusY = 0, dist = 48, yaw = 0.10): CamPreset => {
    const tx = 10 + focusX - (plateOpen ? 1.8 : 4.2);
    const ty = 29 + focusY;
    return {
      pos: [tx + Math.sin(yaw) * dist, ty - 1.4, padZ + Math.cos(yaw) * dist],
      target: [tx, ty, padZ],
    };
  };

  // Interactive Zoom Microscope Dive straight into A(0, 1)
  if (!useAlt && zoomMag > 1) {
    const d = zoomMag >= 100 ? 5.6 : 13.5;
    const ox = zoomMag >= 100 ? -0.45 : -1.2;
    return {
      pos: [ox + 0.6, cloudBaseY + 0.25, padZ + d],
      target: [ox, cloudBaseY, padZ],
    };
  }

  if (mode === 'example') {
    if (exTask === 0) {
      return frameMathRegion({
        minT: -0.15, maxT: 1.65, minH: 0.7, maxH: 4.85,
        padZ, cloudBaseY, mSx, mSy, plateOpen,
        yawBias: 0.18 + Math.sin(sec * 0.30) * 0.025, pitchDrop: -1.8, zoomScale: 1.0, minDist: 42, maxDist: 64,
      });
    }
    if (exTask === 1) {
      return frameAltPlate(altA * 2.2, Math.cos(altA) * 1.4, 44, -0.14 + altA * 0.06);
    }
    return frameAltPlate(0.6, 1.0, 50, 0.12);
  }

  if (mode === 'exercise') {
    if (taskIdx < 2) {
      return frameMathRegion({
        minT: -0.15, maxT: 1.65, minH: 0.75, maxH: 4.85,
        padZ, cloudBaseY, mSx, mSy, plateOpen,
        yawBias: taskIdx === 0 ? 0.20 : -0.18, pitchDrop: -1.6, zoomScale: 1.04, minDist: 44, maxDist: 64,
      });
    }
    return frameAltPlate(0, 0.4, 46, taskIdx === 2 ? 0.12 : -0.12);
  }

  const hTrue = Math.exp(clamp(drawT, -1.4, 1.55));
  const hPoly = (deg: number): number => {
    let sum = 1;
    if (deg >= 1) sum += drawT;
    if (deg >= 2) sum += c2 * drawT * drawT;
    if (deg >= 3) sum += c3 * drawT * drawT * drawT;
    return clamp(sum, -0.4, 5.2);
  };
  const activeDeg = gapDeg !== null ? clamp(gapDeg, 0, 3) : 1;
  const hForecast = hPoly(activeDeg);

  // ── ACT 1: The Foggy Launch (b01, b02) ───────────────────────────────────
  if (sceneId === 'b01') {
    const rise = clamp((rocketPos.y - 3.0) / 15.0, 0, 1);
    const camX = lerp(padX + 10.5, padX + 15.5, rise);
    const camY = lerp(3.5, Math.max(7.6, rocketPos.y + 0.8), rise);
    const camZ = lerp(padZ + 18.0, padZ + 27.0, rise);
    const tgtX = lerp(padX - 1.2, rocketPos.x * 0.7 + padX * 0.3 - 1.6, rise * 0.7);
    const tgtY = lerp(4.8, Math.max(7.0, rocketPos.y + 2.6), rise);
    return { pos: [camX, camY, camZ], target: [tgtX, tgtY, padZ] };
  }

  if (sceneId === 'b02') {
    const kTrack = clamp((u - 0.40) / 0.52, 0, 1);
    const kEase = kTrack * kTrack * (3 - 2 * kTrack);
    const mid = frameMathRegion({
      minT: -0.35, maxT: 0.85, minH: -0.10, maxH: 2.15,
      padZ, cloudBaseY, mSx, mSy, plateOpen: false,
      yawBias: -0.14, pitchDrop: -1.1, zoomScale: 1.02, minDist: 29, maxDist: 44,
    });
    const trackX = clamp(rocketPos.x + 1.4, padX + 4.0, 2.0);
    const trackY = clamp(rocketPos.y, 14.0, cloudBaseY + 1.0);
    return {
      pos: [lerp(trackX + 4.8, mid.pos[0], kEase), lerp(trackY - 1.6, mid.pos[1], kEase), lerp(padZ + 25.0, mid.pos[2], kEase)],
      target: [lerp(rocketPos.x * 0.85, mid.target[0], kEase), lerp(trackY + 0.6, mid.target[1], kEase), padZ],
    };
  }

  if (sceneId === 'b02b') {
    return frameMathRegion({
      minT: -0.22, maxT: 1.28, minH: -0.18, maxH: 3.45,
      padZ, cloudBaseY, mSx, mSy, plateOpen: false,
      yawBias: 0.06 + Math.sin(sec * 0.28) * 0.015, pitchDrop: -0.6, zoomScale: 1.06, minDist: 42, maxDist: 56,
    });
  }

  // ── ACT 2: The Secret of Up Close (b03, b04) — BOTH rulers visible! ──────
  if (sceneId === 'b03' || sceneId === 'b04') {
    return frameMathRegion({
      minT: -0.25, maxT: Math.max(plateOpen ? 1.18 : 0.92, drawT + 0.42), minH: -0.18, maxH: Math.max(2.38, hTrue + 0.68),
      padZ, cloudBaseY, mSx, mSy, plateOpen,
      yawBias: 0.08 + Math.sin(sec * 0.30) * 0.014, pitchDrop: -0.45, zoomScale: plateOpen ? 1.14 : 1.08, minDist: plateOpen ? 36 : 32, maxDist: 48,
    });
  }

  // ── ACT 3: Guess 1 · Just the Height (b05, b06) ──────────────────────────
  if (sceneId === 'b05' || sceneId === 'b06') {
    const rev = sceneId === 'b05' ? 0 : clamp(u / 0.50, 0, 1);
    const minH = lerp(0.55, 0.28, rev);
    const maxH = Math.max(lerp(1.65, 4.78, rev), hTrue + 0.35);
    const maxT = Math.max(lerp(1.45, 1.88, rev), drawT + 0.38);
    return frameMathRegion({
      minT: -0.40, maxT, minH, maxH,
      padZ, cloudBaseY, mSx, mSy, plateOpen,
      yawBias: lerp(-0.14, 0.14, rev), pitchDrop: lerp(-0.5, -1.1, rev),
      zoomScale: 1.0, minDist: 26, maxDist: 65,
    });
  }

  // ── ACT 4: Guess 2 · Add Steady Speed (b07..b10) ─────────────────────────
  if (sceneId === 'b07' || sceneId === 'b08') {
    return frameMathRegion({
      minT: -0.48, maxT: Math.max(1.48, drawT + 0.35), minH: 0.20, maxH: Math.max(2.38, hTrue + 0.32),
      padZ, cloudBaseY, mSx, mSy, plateOpen,
      yawBias: 0.12 + Math.sin(sec * 0.30) * 0.018, pitchDrop: -0.35, zoomScale: 1.0, minDist: 28, maxDist: 52,
    });
  }

  if (sceneId === 'b09') {
    return frameMathRegion({
      minT: -0.18, maxT: Math.max(0.60, drawT + 0.28), minH: 0.70, maxH: Math.max(1.74, hTrue + 0.34),
      padZ, cloudBaseY, mSx, mSy, plateOpen,
      yawBias: 0.10 + Math.sin(sec * 0.32) * 0.015, pitchDrop: -0.35, zoomScale: 1.02, minDist: 21, maxDist: 30,
    });
  }

  if (sceneId === 'b10') {
    const isNeg = drawT < -0.15;
    const minT = Math.min(0, drawT) - (isNeg ? 0.32 : 0.26);
    const maxT = Math.max(0, drawT) + (isNeg ? 0.28 : 0.38);
    const minH = Math.min(0.76, hTrue, hForecast) - (isNeg ? 0.25 : 0.22);
    const maxH = Math.max(1.52, hTrue, hForecast) + (isNeg ? 0.35 : 0.44);
    return frameMathRegion({
      minT, maxT, minH, maxH,
      padZ, cloudBaseY, mSx, mSy, plateOpen,
      yawBias: isNeg ? -0.22 : ang.yaw,
      pitchDrop: isNeg ? -0.55 : ang.pitch,
      zoomScale: 1.02,
      minDist: 24,
      maxDist: 62,
    });
  }

  // ── ACT 5 & 6: Pressing the Gas & Changing Push (b11a, b11..b19) ─────────
  if (sceneId === 'b11a') {
    return frameMathRegion({
      minT: -0.25, maxT: 1.60, minH: -0.18, maxH: 3.92,
      padZ, cloudBaseY, mSx, mSy, plateOpen: false,
      yawBias: 0.06 + Math.sin(sec * 0.28) * 0.015,
      pitchDrop: -0.75,
      zoomScale: 1.06,
      minDist: 44,
      maxDist: 62,
    });
  }

  if (sceneId === 'b11' || sceneId === 'b12' || sceneId === 'b13' || sceneId === 'b14' || sceneId === 'b15' || sceneId === 'b16') {
    const minT = Math.min(0, drawT) - 0.20;
    const maxT = Math.max(1.52, drawT + 0.20);
    const minH = Math.min(0.20, hForecast) - 0.16;
    const maxH = Math.max(4.65, hTrue, hForecast) + 0.30;
    const baseYaw = sceneId === 'b11' || sceneId === 'b15' ? 0.22 : sceneId === 'b12' || sceneId === 'b16' ? -0.16 : ang.yaw;
    return frameMathRegion({
      minT, maxT, minH, maxH,
      padZ, cloudBaseY, mSx, mSy, plateOpen,
      yawBias: baseYaw + Math.sin(sec * 0.30) * 0.02,
      pitchDrop: -0.9,
      zoomScale: 1.02,
      minDist: 44,
      maxDist: 65,
    });
  }

  if (sceneId === 'b17') {
    return frameMathRegion({
      minT: 0.0, maxT: 1.62, minH: 0.85, maxH: 4.82,
      padZ, cloudBaseY, mSx, mSy, plateOpen,
      yawBias: -0.18 + Math.sin(sec * 0.30) * 0.02,
      pitchDrop: -1.6,
      zoomScale: 0.98,
      minDist: 46,
      maxDist: 62,
    });
  }

  if (sceneId === 'b18') {
    return frameMathRegion({
      minT: -0.35, maxT: 1.65, minH: 0.15, maxH: 4.85,
      padZ, cloudBaseY, mSx, mSy, plateOpen,
      yawBias: 0.14 + Math.sin(sec * 0.28) * 0.025,
      pitchDrop: -2.2,
      zoomScale: 0.98,
      minDist: 56,
      maxDist: 72,
    });
  }

  if (sceneId === 'b19') {
    return frameMathRegion({
      minT: -0.25, maxT: 1.72, minH: 0.08, maxH: 5.15,
      padZ, cloudBaseY, mSx, mSy, plateOpen,
      yawBias: 0.14 + Math.sin(sec * 0.30) * 0.02,
      pitchDrop: -0.8,
      zoomScale: 1.06,
      minDist: 56,
      maxDist: 78,
    });
  }

  // ── ACT 7: Beyond Rockets · Real Waves (b20..b23) ────────────────────────
  if (sceneId === 'b20' || sceneId === 'b21' || sceneId === 'b22' || sceneId === 'b23') {
    const fx = sceneId === 'b23' ? altA * 2.2 + 2.4 : 4.8;
    const fy = sceneId === 'b23' ? Math.cos(altA) * 1.1 : 0.0;
    return frameAltPlate(fx, fy, 54, (sceneId === 'b23' ? -0.10 : 0.06) + Math.sin(sec * 0.26) * 0.018);
  }

  // ── ACT 8: Where Guessing Stops · Pure Real-Line Cliff (b24..b26) ────────
  if (sceneId === 'b24' || sceneId === 'b25') {
    return frameAltPlate(0.6, 1.2, 50, 0.10 + Math.sin(sec * 0.26) * 0.02);
  }

  if (useAlt) {
    return frameAltPlate(0.4, 0.8, 48, 0.10 + Math.sin(sec * 0.26) * 0.02);
  }
  return frameMathRegion({
    minT: -0.25, maxT: 1.65, minH: 0.65, maxH: 4.85,
    padZ, cloudBaseY, mSx, mSy, plateOpen,
    yawBias: 0.14 + Math.sin(sec * 0.28) * 0.025,
    pitchDrop: -1.6,
    zoomScale: 1.0,
    minDist: 48,
    maxDist: 66,
  });
}

export interface CurveDrawRangeInput {
  tMin?: number;
  tMax?: number;
  drawT?: number;
  segs?: number;
  radSegs?: number;
}

export interface CurveDrawRange {
  startIdx: number;
  count: number;
  s0: number;
  s1: number;
}

export function computeCurveDrawRange({
  tMin = -1.4,
  tMax = 1.5,
  drawT = 1.5,
  segs = 72,
  radSegs = 12,
}: CurveDrawRangeInput = {}): CurveDrawRange {
  const span = Math.max(0.001, tMax - tMin);
  if (Math.abs(drawT) < 1e-6) {
    const sZero = clamp(Math.round(((0 - tMin) / span) * segs), 0, segs);
    return { startIdx: sZero * radSegs * 6, count: 0, s0: sZero, s1: sZero };
  }
  const sZero = clamp(Math.round(((0 - tMin) / span) * segs), 0, segs);
  const sTarget = clamp(Math.round(((drawT - tMin) / span) * segs), 0, segs);
  const s0 = Math.min(sZero, sTarget);
  const s1 = Math.max(sZero, sTarget);
  const startIdx = s0 * radSegs * 6;
  const count = Math.max(0, s1 - s0) * radSegs * 6;
  return { startIdx, count, s0, s1 };
}

const PIECE_META: Record<PieceId, PieceMeta> = {
  true: { label: 'Actual eᵗ', short: 'eᵗ', word: 'Actual path', anchor: 'rocket', color: '#1e4b85', spaceColor: '#8ab8e6' },
  p0:   { label: 'Flat P₀', short: 'P₀', word: 'Flat guess', anchor: 'ptA', color: '#7d5a1c', spaceColor: '#e2be72' },
  p1:   { label: 'Line P₁', short: 'P₁', word: 'Straight line', anchor: 'forecast', color: '#573a78', spaceColor: '#c8afe6' },
  p2:   { label: 'Curve P₂', short: 'P₂', word: 'Bent curve', anchor: 'forecast', color: '#265c48', spaceColor: '#88c4aa' },
  p3:   { label: 'Cubic P₃', short: 'P₃', word: 'Twist curve', anchor: 'forecast', color: '#1a5663', spaceColor: '#83c2ce' },
  err:  { label: 'Miss Δ', short: 'Δ', word: 'Miss gap', anchor: 'gap', color: '#8b3626', spaceColor: '#e29481' },
};

export function resolveFocusPiece({ hoverPiece = null, pinnedPiece = null }: { hoverPiece?: PieceId | null; pinnedPiece?: PieceId | null } = {}): PieceId | null {
  return hoverPiece || pinnedPiece || null;
}

export function getPieceMeta(piece: string, stage = 4): PieceMetaWithDisplay | null {
  const m = PIECE_META[piece as PieceId];
  if (!m) return null;
  return {
    ...m,
    displayLabel: stage <= 1 ? m.word : m.label,
  };
}

export function getInsetLegendPiece(kind: PlateKind, index: number): PieceId | null {
  const map: Record<PlateKind, PieceId[]> = {
    loupe: ['true', 'p1', 'p2'],
    deriv: ['true', 'p2'],
    area: ['p2', 'p0'],
    d2: ['true', 'p3'],
    rem: ['err'],
    cosrem: ['err'],
    sinrem: ['err'],
    cliff: ['p2', 'err'],
  };
  const arr = map[kind];
  return (arr && arr[index]) || null;
}

const COLOR_TO_PIECE = new Map<string, PieceId>([
  ['#1e4b85', 'true'], ['rgb(30, 75, 133)', 'true'], ['#8ab8e6', 'true'], ['#92c0f0', 'true'], ['rgb(138, 184, 230)', 'true'],
  ['#7d5a1c', 'p0'], ['rgb(125, 90, 28)', 'p0'], ['#e2be72', 'p0'], ['#e6c57a', 'p0'], ['rgb(226, 190, 114)', 'p0'],
  ['#573a78', 'p1'], ['rgb(87, 58, 120)', 'p1'], ['#c8afe6', 'p1'], ['#cdb5ea', 'p1'], ['rgb(200, 175, 230)', 'p1'],
  ['#265c48', 'p2'], ['rgb(38, 92, 72)', 'p2'], ['#1b5e46', 'p2'], ['#88c4aa', 'p2'], ['#8ecfb4', 'p2'], ['rgb(136, 196, 170)', 'p2'],
  ['#1a5663', 'p3'], ['rgb(26, 86, 99)', 'p3'], ['#83c2ce', 'p3'], ['#8ad0dc', 'p3'], ['rgb(131, 194, 206)', 'p3'],
  ['#8b3626', 'err'], ['rgb(139, 54, 38)', 'err'], ['#c4642f', 'err'], ['#b05421', 'err'], ['#e29481', 'err'], ['#eba08e', 'err'], ['rgb(226, 148, 129)', 'err'],
]);

export function matchColorToPiece(rawColor = ''): PieceId | null {
  if (!rawColor) return null;
  return COLOR_TO_PIECE.get(String(rawColor).trim().toLowerCase()) || null;
}

export interface TetherRouteInput {
  trayRect?: RectLike | null;
  targetX: number;
  targetY: number;
  toCard?: boolean;
  obstacles?: Array<ObstacleRect | null | undefined>;
  minDist?: number;
}

/**
 * Pure quadratic tether router that chooses the nearest clean tray edge and
 * arches gently around visible axis/callout label rectangles instead of slicing through text.
 */
export function computeTetherRoute({
  trayRect,
  targetX,
  targetY,
  toCard = false,
  obstacles = [],
  minDist = 28,
}: TetherRouteInput): TetherRoute | null {
  if (!trayRect || !Number.isFinite(targetX) || !Number.isFinite(targetY)) return null;
  // Suppress if target lies inside tray itself
  if (targetX >= trayRect.left + 8 && targetX <= trayRect.right - 8 && targetY >= trayRect.top + 8 && targetY <= trayRect.bottom - 8) {
    return null;
  }
  let sx: number;
  let sy: number;
  if (targetX > trayRect.right + 12) {
    sx = trayRect.right;
    sy = clamp(targetY, trayRect.top + (toCard ? 24 : 38), trayRect.bottom - 26);
  } else if (targetX < trayRect.left - 12) {
    sx = trayRect.left;
    sy = clamp(targetY, trayRect.top + (toCard ? 24 : 38), trayRect.bottom - 26);
  } else if (targetY > trayRect.bottom + 12) {
    sx = clamp(targetX, trayRect.left + 32, trayRect.right - 32);
    sy = trayRect.bottom;
  } else {
    sx = clamp(targetX, trayRect.left + 32, trayRect.right - 32);
    sy = trayRect.top;
  }

  const dx = targetX - sx;
  const dy = targetY - sy;
  const dist = Math.hypot(dx, dy);
  if (dist < minDist) return null;

  const back = toCard ? 3 : 7;
  const ex = targetX - (dx / dist) * back;
  const ey = targetY - (dy / dist) * back;
  const cx = (sx + ex) * 0.5;
  let cy = (sy + ey) * 0.5 + (toCard ? -clamp(Math.abs(dx) * 0.08, 12, 34) : (ey > sy ? clamp(Math.abs(dx) * 0.12, 14, 42) : -clamp(Math.abs(dx) * 0.10, 12, 34)));

  // Evaluate quadratic curve samples against obstacle label rects; if any sample intersects, arch clearly above/below
  const hitsObstacle = (testCy: number): ObstacleRect | null => {
    for (const ob of obstacles) {
      if (!ob) continue;
      const padX = 10, padY = 8;
      for (let i = 1; i <= 11; i++) {
        const t = i / 12;
        const mt = 1 - t;
        const qx = mt * mt * sx + 2 * mt * t * cx + t * t * ex;
        const qy = mt * mt * sy + 2 * mt * t * testCy + t * t * ey;
        if (qx >= ob.left - padX && qx <= ob.right + padX && qy >= ob.top - padY && qy <= ob.bottom + padY) {
          return ob;
        }
      }
    }
    return null;
  };

  const hit = hitsObstacle(cy);
  if (hit) {
    // Prefer arching gracefully ABOVE the highest blocking obstacle (keeps top sky clean)
    let minTop = hit.top;
    let maxBot = hit.bottom;
    for (const ob of obstacles) {
      if (!ob) continue;
      const inSpan = ob.right > Math.min(sx, ex) - 10 && ob.left < Math.max(sx, ex) + 10;
      if (inSpan && Math.abs(ob.cy - (sy + ey) * 0.5) < 90) {
        minTop = Math.min(minTop, ob.top);
        maxBot = Math.max(maxBot, ob.bottom);
      }
    }
    const baseMidY = (sy + ey) * 0.5;
    const neededUp = (minTop - 24 - 0.25 * (sy + ey)) / 0.5; // solve quadratic midpoint at t=0.5
    const neededDown = (maxBot + 24 - 0.25 * (sy + ey)) / 0.5;
    const safeUp = Math.max(58, neededUp);
    // Arch upward if room exists below the topbar (y >= 58); otherwise go underneath
    if (safeUp < baseMidY && !hitsObstacle(safeUp)) {
      cy = safeUp;
    } else if (!hitsObstacle(neededDown)) {
      cy = neededDown;
    } else {
      cy = Math.max(60, Math.min(neededUp, cy - 48));
    }
  }

  return { sx, sy, cx, cy, ex, ey, dist, ang: Math.atan2(ey - cy, ex - cx) * (180 / Math.PI) };
}
