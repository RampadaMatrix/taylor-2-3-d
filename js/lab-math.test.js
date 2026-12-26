import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSafeCorridor,
  computeComplexPoleHeight,
  computeExplodeOffsets,
  computeDerivativeStackPlanes,
  evalTaylorEDerivOrder,
  computeErrorToneParams,
  computeZoomScaleFactor,
  computeCurlyBracePoints,
  computeLagrangeBound,
  computePendulumState,
  evaluateCoeffMatch,
} from './lab-math.js';

test('safe accuracy corridor expands monotonically as polynomial degree n climbs 0 -> 7', () => {
  const c0 = computeSafeCorridor({ deg: 0, tol: 0.05 });
  const c1 = computeSafeCorridor({ deg: 1, tol: 0.05 });
  const c2 = computeSafeCorridor({ deg: 2, tol: 0.05 });
  const c3 = computeSafeCorridor({ deg: 3, tol: 0.05 });
  const c7 = computeSafeCorridor({ deg: 7, tol: 0.05 });
  assert.ok(c0.width < c1.width, `P0 width ${c0.width} should be < P1 width ${c1.width}`);
  assert.ok(c1.width < c2.width, `P1 width ${c1.width} should be < P2 width ${c2.width}`);
  assert.ok(c2.width < c3.width, `P2 width ${c2.width} should be < P3 width ${c3.width}`);
  assert.ok(c3.width <= c7.width, `P3 width ${c3.width} should be <= P7 width ${c7.width}`);
  assert.ok(c7.hi >= 1.49 && c7.lo <= -1.39, `T7 should cover almost full [-1.4, 1.5], got [${c7.lo}, ${c7.hi}]`);
});

test('complex pole height spikes at z = +1 and stays bounded near z = 0 and mirror z = -1', () => {
  assert.equal(computeComplexPoleHeight(0, 0, 3.2), 1);
  assert.equal(computeComplexPoleHeight(-1, 0, 3.2), 0.5);
  assert.equal(computeComplexPoleHeight(1, 0, 3.2), 3.2);
  assert.ok(computeComplexPoleHeight(0.95, 0, 3.2) > 2.5);
  assert.equal(computeComplexPoleHeight(0, 1, 3.2), 1 / Math.SQRT2);
});

test('exploded CAD offsets collapse to coplanar Z when 0 and separate strictly in order when 1', () => {
  const flat = computeExplodeOffsets(0);
  const exp = computeExplodeOffsets(1);
  assert.ok(Math.abs(flat.p3Z - flat.p0Z) < 0.05);
  assert.ok(exp.p0Z < exp.p1Z && exp.p1Z < exp.p2Z && exp.p2Z < exp.p3Z && exp.p3Z < exp.trueZ);
});

test('derivative stack fans out 4 planes along negative Z and evaluates exact derivatives', () => {
  const folded = computeDerivativeStackPlanes(0);
  const open = computeDerivativeStackPlanes(1);
  assert.equal(folded.length, 4);
  assert.equal(open[0].z, 0);
  assert.ok(open[1].z < open[0].z && open[2].z < open[1].z && open[3].z < open[2].z);
  assert.equal(open[1].opacity, 1);
  // T2(t) = 1 + t + 0.5*t^2 -> T2'(0) = 1, T2''(0) = 1, T2'''(0) = 0
  assert.equal(evalTaylorEDerivOrder(0, 2, 1, 0.5, 1 / 6), 1);
  assert.equal(evalTaylorEDerivOrder(0, 2, 2, 0.5, 1 / 6), 1);
  assert.equal(evalTaylorEDerivOrder(0, 2, 3, 0.5, 1 / 6), 0);
  // T3(t) with c3 = 1/3 -> T3'''(0) = 6 * (1/3) = 2
  assert.ok(Math.abs(evalTaylorEDerivOrder(0, 3, 3, 0.5, 1 / 3) - 2) < 1e-6);
});

test('audio consonance resolves detune to zero on lock and zoom magnifications scale cleanly', () => {
  const off = computeErrorToneParams({ error: 2.2, locked: false });
  const locked = computeErrorToneParams({ error: 0.001, locked: true });
  assert.ok(off.detuneCents > 0);
  assert.equal(locked.detuneCents, 0);
  assert.ok(locked.baseHz > off.baseHz);

  const z1 = computeZoomScaleFactor(1);
  const z10 = computeZoomScaleFactor(10);
  const z100 = computeZoomScaleFactor(100);
  assert.ok(z1.spanT > z10.spanT && z10.spanT > z100.spanT);
  assert.ok(z1.tickStep > z10.tickStep && z10.tickStep > z100.tickStep);
});

test('curly brace points anchor flush at endpoints and mirror cusp for { and }', () => {
  const right = computeCurlyBracePoints({ xBase: 2, yLo: 1, yHi: 5, side: 1, width: 1.1 });
  const left = computeCurlyBracePoints({ xBase: 2, yLo: 1, yHi: 5, side: -1, width: 1.1 });
  assert.ok(Math.abs(right.pts[0].x - 2) < 1e-6 && Math.abs(right.pts[0].y - 5) < 1e-6);
  const lastR = right.pts[right.pts.length - 1];
  assert.ok(Math.abs(lastR.x - 2) < 1e-6 && Math.abs(lastR.y - 1) < 1e-6);
  assert.ok(right.cusp.x > 2.8 && Math.abs(right.cusp.y - 3) < 1e-6);
  assert.ok(left.cusp.x < 1.2 && Math.abs(left.cusp.y - 3) < 1e-6);

  const tiny = computeCurlyBracePoints({ xBase: 0, yLo: 2, yHi: 2.4, side: 1, width: 1.1 });
  assert.ok(tiny.width < 0.6, `tiny brace width should compact gracefully, got ${tiny.width}`);
});

test('Lagrange remainder bound always encloses exact error and shrinks as degree n rises', () => {
  const t = 1.2;
  const exact = Math.exp(t);
  let prev = Infinity;
  for (let n = 0; n <= 7; n++) {
    const r = computeLagrangeBound({ t, deg: n });
    assert.ok(exact >= r.lo - 1e-9 && exact <= r.hi + 1e-9, `n=${n}: exact ${exact} outside [${r.lo}, ${r.hi}]`);
    assert.ok(r.bound <= prev, `bound should decrease with n: ${r.bound} <= ${prev}`);
    prev = r.bound;
  }
  const neg = computeLagrangeBound({ t: -0.8, deg: 2 });
  assert.ok(Math.exp(-0.8) >= neg.lo - 1e-9 && Math.exp(-0.8) <= neg.hi + 1e-9);
});

test('pendulum state projects cos and sin angles onto consistent bob coordinates', () => {
  const pCos = computePendulumState({ mode: 'cos', x: 0, length: 4 });
  assert.ok(Math.abs(pCos.angle - 1) < 1e-6);
  assert.ok(Math.abs(Math.hypot(pCos.bobX, pCos.bobY) - 4) < 1e-6);
  const pSin = computePendulumState({ mode: 'sin', x: 0, length: 4 });
  assert.ok(Math.abs(pSin.angle) < 1e-6 && Math.abs(pSin.bobY + 4) < 1e-6);
});

test('evaluateCoeffMatch never labels c2=0.47 as exact and reports true second derivative 0.94', () => {
  const near = evaluateCoeffMatch({ value: 0.47, target: 0.5, derivFactor: 2, exactTol: 0.005, closeTol: 0.035 });
  assert.equal(near.exact, false, 'c2 = 0.47 must NOT be marked as an exact match');
  assert.equal(near.close, true, 'c2 = 0.47 should be marked close');
  assert.equal(near.status, 'close');
  assert.ok(Math.abs(near.deriv - 0.94) < 1e-9, `expected 2*c2 = 0.94, got ${near.deriv}`);

  const exact = evaluateCoeffMatch({ value: 0.5, target: 0.5, derivFactor: 2, exactTol: 0.005, closeTol: 0.035 });
  assert.equal(exact.exact, true);
  assert.equal(exact.status, 'exact');
  assert.equal(exact.deriv, 1);

  const far = evaluateCoeffMatch({ value: 0.8, target: 0.5, derivFactor: 2, exactTol: 0.005, closeTol: 0.035 });
  assert.equal(far.status, 'off');

  const c3Trap = evaluateCoeffMatch({ value: 0.185, target: 1 / 6, derivFactor: 6, exactTol: 0.005, closeTol: 0.022 });
  assert.equal(c3Trap.exact, false, 'c3 = 0.185 (6*c3 = 1.11) must NOT be marked exact');
  assert.equal(c3Trap.close, true);
  assert.ok(Math.abs(c3Trap.deriv - 1.11) < 1e-9);

  const cosNear = evaluateCoeffMatch({ value: -0.46, target: -0.5, derivFactor: 2, exactTol: 0.005, closeTol: 0.04 });
  assert.equal(cosNear.exact, false, 'cos c2 = -0.46 must NOT be marked exact');
  assert.ok(Math.abs(cosNear.deriv + 0.92) < 1e-9);
});



