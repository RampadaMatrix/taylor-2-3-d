import test from 'node:test';
import assert from 'node:assert/strict';
import { computePieceWeights, computeCameraGoal, computeCurveDrawRange } from './director.js';

test('manual hover beats active phrase spotlight, and phrase spotlight beats neutral', () => {
  const hoverHit = computePieceWeights({ activePiece: 'p1', hoverPiece: 'p2', piece: 'p2', base: 0.85 });
  const hoverDim = computePieceWeights({ activePiece: 'p2', hoverPiece: 'p2', piece: 'p1', base: 0.85 });
  const autoHit = computePieceWeights({ activePiece: 'p2', hoverPiece: null, piece: 'p2', base: 0.85 });
  const autoDim = computePieceWeights({ activePiece: 'p2', hoverPiece: null, piece: 'p1', base: 0.85 });

  assert.ok(hoverHit > autoHit - 0.01);
  assert.ok(hoverDim < autoDim);
  assert.ok(autoHit > autoDim);
  assert.equal(computePieceWeights({ activePiece: 'p2', piece: 'p2', base: 0 }), 0);
});

test('b01 director camera rises with ascending rocket so nosecone stays framed', () => {
  const low = computeCameraGoal({ mode: 'lesson', sceneId: 'b01', rocketPos: { x: -12, y: 1.2, z: -72 } });
  const high = computeCameraGoal({ mode: 'lesson', sceneId: 'b01', rocketPos: { x: -9, y: 14, z: -72 } });
  assert.ok(high.target[1] > low.target[1] + 5);
  assert.ok(high.pos[2] > low.pos[2]);
});

test('b10 zooms tightly into small drawT derivation and dynamically pulls back as curve grows', () => {
  const close = computeCameraGoal({ mode: 'lesson', sceneId: 'b10', drawT: 0.46, padZ: -72 });
  const wide = computeCameraGoal({ mode: 'lesson', sceneId: 'b10', drawT: 1.5, padZ: -72 });
  const dClose = Math.hypot(close.pos[0] - close.target[0], close.pos[1] - close.target[1], close.pos[2] - close.target[2]);
  const dWide = Math.hypot(wide.pos[0] - wide.target[0], wide.pos[1] - wide.target[1], wide.pos[2] - wide.target[2]);
  assert.ok(dClose < 36, `expected tight close-up at drawT=0.46, got d=${dClose}`);
  assert.ok(dWide > dClose + 12, `expected crane pullback at drawT=1.5, got dWide=${dWide} vs dClose=${dClose}`);
});

test('b10 director camera pans left when testing negative t = -1.0', () => {
  const fwd = computeCameraGoal({ mode: 'lesson', sceneId: 'b10', drawT: 1.2, padZ: -72 });
  const neg = computeCameraGoal({ mode: 'lesson', sceneId: 'b10', drawT: -1.0, padZ: -72 });
  assert.ok(neg.target[0] < fwd.target[0] - 4);
  assert.ok(neg.pos[0] < fwd.pos[0] - 4);
});

test('altGroup scenes frame the floating curve plate closely with 3/4 parallax angle', () => {
  const wall = computeCameraGoal({ mode: 'lesson', sceneId: 'b24', useAlt: true, padZ: -72 });
  const d = Math.hypot(wall.pos[0] - wall.target[0], wall.pos[1] - wall.target[1], wall.pos[2] - wall.target[2]);
  assert.ok(d < 56, `expected tight alt plate framing, got d=${d}`);
  assert.ok(Math.abs(wall.pos[0] - wall.target[0]) > 4, 'expected 3/4 parallax camera angle');
});

test('bidirectional curve draw range covers strictly [0, drawT] forward and [drawT, 0] backward', () => {
  const fwd = computeCurveDrawRange({ tMin: -1.4, tMax: 1.5, drawT: 1.5, segs: 58, radSegs: 12 });
  const neg = computeCurveDrawRange({ tMin: -1.4, tMax: 1.5, drawT: -1.0, segs: 58, radSegs: 12 });
  const zero = computeCurveDrawRange({ tMin: -1.4, tMax: 1.5, drawT: 0, segs: 58, radSegs: 12 });

  assert.ok(fwd.s0 > 20 && fwd.s1 === 58 && fwd.count > 0);
  assert.ok(neg.s0 < 12 && neg.s1 > 20 && neg.s1 === fwd.s0 && neg.count > 0);
  assert.equal(zero.count, 0);
});

test('Act 2 b03 keeps horizontal stopwatch floor and pole framed instead of cropping onto bare dot', () => {
  const b03 = computeCameraGoal({ mode: 'lesson', sceneId: 'b03', drawT: 0.25, padZ: -72, cloudBaseY: 23, mSx: 10, mSy: 7.141 });
  const dist = Math.hypot(b03.pos[0] - b03.target[0], b03.pos[1] - b03.target[1], b03.pos[2] - b03.target[2]);
  const floorY = 23 - 7.141; // h = 0
  const halfSpanY = dist * Math.tan((42 * Math.PI) / 360);
  assert.ok(dist >= 32, `b03 camera must step back enough to show horizontal time floor and rocket headroom, got d=${dist}`);
  assert.ok(b03.target[1] - halfSpanY < floorY - 1.5, `b03 bottom edge must clear horizontal floor h=0 (floorY=${floorY.toFixed(2)}), got bottom=${(b03.target[1] - halfSpanY).toFixed(2)}`);
  assert.ok(b03.target[1] < 23 + 1.5, `b03 target should stay anchored near A (y=23) without drifting up off the floor, got y=${b03.target[1]}`);
});
