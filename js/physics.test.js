import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAtmosphereState,
  computePlumeState,
  computeRocketScale,
  computeNozzleGimbal,
  computeIgnitionShake,
  computeSmokeParticle,
  computeLaunchTraceState,
  shouldUseTransparent,
} from './physics.js';

test('pad ignition and overcast climb stay in coastal daylight with zero premature stars', () => {
  const pad = computeAtmosphereState({ cloudLift: 0, useAlt: false });
  assert.equal(pad.spaceBlend, 0);
  assert.equal(pad.starOpacity, 0);
  assert.equal(pad.limbOpacity, 0);
  assert.ok(pad.fogDensity > 0.002);

  // Mid-veil blind forecast (cloudLift = 0.14) must also stay star-free
  const blind = computeAtmosphereState({ cloudLift: 0.14, useAlt: false });
  assert.equal(blind.starOpacity, 0);
  assert.equal(blind.limbOpacity, 0);
});

test('high-altitude sky math transitions smoothly to one consistent deep-space state', () => {
  const sky = computeAtmosphereState({ cloudLift: 0.96, useAlt: false });
  const alt = computeAtmosphereState({ cloudLift: 0, useAlt: true });
  assert.ok(sky.spaceBlend > 0.99);
  assert.ok(sky.starOpacity > 0.85);
  assert.ok(sky.limbOpacity > 0.5);
  assert.ok(sky.fogDensity < 0.0009);
  assert.ok(Math.abs(sky.spaceBlend - alt.spaceBlend) < 0.01);
  assert.ok(Math.abs(sky.starOpacity - alt.starOpacity) < 0.01);
});

test('rocket plume expands and softens Mach diamonds with altitude', () => {
  const low = computePlumeState({ altitude: 2, accelFactor: 1, ignited: true, visibility: 1 });
  const high = computePlumeState({ altitude: 36, accelFactor: 1.5, ignited: true, visibility: 1 });
  assert.ok(high.radiusScale > low.radiusScale);
  assert.ok(high.lengthScale > low.lengthScale);
  assert.ok(high.diamondSharpness < low.diamondSharpness);
  assert.equal(computePlumeState({ altitude: 2, ignited: false }).opacity, 0);
});

test('rocket scale transitions continuously without abrupt jump', () => {
  const pad = computeRocketScale(0.2, 0, false);
  const preCloud = computeRocketScale(1.1, 0, false);
  const skyStart = computeRocketScale(1.2, 0, true);
  const skyFull = computeRocketScale(1.25, 1, true);
  assert.equal(pad, 2.05);
  assert.ok(Math.abs(preCloud - skyStart) < 0.01);
  assert.equal(skyFull, 0.94);
  const padPlume = computePlumeState({ altitude: 20, accelFactor: 1, ignited: true, visibility: 1, inSkyMath: false });
  const skyPlume = computePlumeState({ altitude: 20, accelFactor: 1, ignited: true, visibility: 1, inSkyMath: true });
  assert.ok(skyPlume.opacity < padPlume.opacity * 0.6);
});

test('ignition shake decays to zero with distance and flight progress', () => {
  assert.ok(computeIgnitionShake(0.05, true, 18) > 0);
  assert.equal(computeIgnitionShake(0.5, true, 18), 0);
  assert.equal(computeIgnitionShake(0.05, true, 90), 0);
  assert.equal(computeIgnitionShake(0.05, false, 18), 0);
});

test('nozzle gimbal stays bounded and smoke expands with age', () => {
  const g = computeNozzleGimbal(0.5, false, 1.0);
  assert.ok(Math.abs(g) < 0.12);
  const young = computeSmokeParticle({ frac: 0.9, uMax: 0.9, sec: 1, baseY: 2 });
  const old = computeSmokeParticle({ frac: 0.1, uMax: 0.9, sec: 1, baseY: 2 });
  assert.ok(old.size > young.size);
  assert.ok(young.warmMix > old.warmMix);
  assert.equal(shouldUseTransparent(1), false);
  assert.equal(shouldUseTransparent(0.95), true);
});

test('launch trace lifts off pad, leaves gap behind exhaust, and connects cleanly at Point A', () => {
  assert.equal(computeLaunchTraceState({ u: 0.02, launchU: 0.5, inSkyMath: false }), 0);
  assert.ok(computeLaunchTraceState({ u: 0.25, launchU: 0.5, inSkyMath: false }) > 0.99);
  // Clean open gap right behind the rocket flame cone during liftoff
  assert.equal(computeLaunchTraceState({ u: 0.47, launchU: 0.5, inSkyMath: false }), 0);
  // Once in sky math above clouds, connects cleanly into Point A (u = 1)
  assert.equal(computeLaunchTraceState({ u: 1.0, launchU: 1.1, inSkyMath: true }), 1);
  assert.equal(computeLaunchTraceState({ u: 0.01, launchU: 1.1, inSkyMath: true }), 0);
});

