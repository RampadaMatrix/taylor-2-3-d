import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  getPhraseState,
  estimateRocketVisFromLaunchU,
  computeFogQuestionVis,
  computePhotoFlash,
  evalB01,
  evalB02,
  evalB02b,
  evalB03,
  evalB04,
  evalB06,
  evalB07,
  evalB11,
  evalB12,
  evalB16,
  evalB17,
  evalB19,
  getTeacherCue,
} from './choreography.js';
import { findPrematureSymbols } from './notation.js';

test('getPhraseState tracks active phrase index and smooth 0..1 progress within each phrase', () => {
  const phrases = [{ at: 0.0 }, { at: 0.5 }];
  const s0 = getPhraseState(phrases, 0.25);
  assert.equal(s0.pIdx, 0);
  assert.ok(Math.abs(s0.pu - 0.5) < 1e-6);

  const s1 = getPhraseState(phrases, 0.75);
  assert.equal(s1.pIdx, 1);
  assert.ok(Math.abs(s1.pu - 0.5) < 1e-6);

  const sEnd = getPhraseState(phrases, 1.0);
  assert.equal(sEnd.pIdx, 1);
  assert.equal(sEnd.pu, 1.0);
});

test('b01 keeps "Where is it now?" strictly hidden on pad and during clear-sky climb', () => {
  for (const u of [0, 0.04, 0.12, 0.25, 0.35, 0.48]) {
    const ev = evalB01(u);
    assert.equal(ev.fogQuestionVis, 0, `fogQuestionVis must be 0 at b01 u=${u}, got ${ev.fogQuestionVis}`);
  }
  const onPad = evalB01(0);
  assert.equal(onPad.launchU, 0);
  assert.equal(onPad.ignited, false);

  const vanished = evalB01(0.75);
  assert.ok(estimateRocketVisFromLaunchU(vanished.launchU ?? 0) < 0.25, 'rocket must be hidden inside clouds by u=0.75');
  assert.ok((vanished.fogQuestionVis ?? 0) > 0.7, `mystery prompt must fade in once hidden in clouds, got ${vanished.fogQuestionVis}`);
});

test('computeFogQuestionVis rejects premature triggers even if u >= 0.52', () => {
  assert.equal(computeFogQuestionVis({ pIdx: 0, u: 0.6, launchU: 1.2, rocketVis: 0, cloudLift: 0 }), 0);
  assert.equal(computeFogQuestionVis({ pIdx: 1, u: 0.7, launchU: 0.6, rocketVis: 0.9, cloudLift: 0 }), 0);
  assert.equal(computeFogQuestionVis({ pIdx: 1, u: 0.7, launchU: 1.2, rocketVis: 0.1, cloudLift: 0.5 }), 0);
});

test('b02 approaches A(0, 1) without premature axes or Start photo label, then flashes shutter', () => {
  for (const u of [0, 0.15, 0.30, 0.42]) {
    const ev = evalB02(u);
    assert.equal(ev.axesAlpha, 0, `b02 axesAlpha must stay 0 before photo capture at u=${u}`);
    assert.equal(ev.tAxisGrow, 0, `b02 tAxisGrow must stay 0 before photo capture at u=${u}`);
    assert.equal(ev.focusA, 0, `b02 focusA must stay 0 before photo capture at u=${u}`);
  }
  const atCapture = evalB02(0.44);
  assert.ok(Math.abs((atCapture.launchU ?? 0) - 1.0) < 0.001, `rocket must hit exact A(0,1) at u=0.44, got launchU=${atCapture.launchU}`);
  assert.ok((atCapture.photoFlash ?? 0) > 0.9, `shutter flash must peak at u=0.44, got ${atCapture.photoFlash}`);

  const p2 = evalB02(0.75);
  assert.ok((p2.axesAlpha ?? 0) > 0.85, 'axes must be unfolding cleanly in Phrase 2');
  assert.ok((p2.tAxisGrow ?? 0) > 0.75, 'time ruler must unfold in Phrase 2');
  assert.ok((p2.focusA ?? 0) > 0.85, 'Start photo callout must reveal after shutter flash');
  assert.equal(computePhotoFlash(0.05), 0);
  assert.equal(computePhotoFlash(0.95), 0);
});

test('b02 never jumps back down to launchU=0.32 near the pad', () => {
  assert.ok((evalB02(0).launchU ?? 0) >= 0.80, 'b02 must open close to the cloud deck capture point');
});

test('b02b keeps future veiled in fog while sweeping only past observed beads', () => {
  const start = evalB02b(0.10);
  const mid = evalB02b(0.50);
  const end = evalB02b(0.90);
  assert.equal(start.cloudLift, 0);
  assert.equal(start.unknownFog, true);
  assert.equal(start.physBridge, true);
  assert.ok((start.showTrueMaxT ?? 1) <= 0, `b02b must not reveal future t>0, got ${start.showTrueMaxT}`);
  assert.ok((mid.drawT ?? 0) > (start.drawT ?? 0));
  assert.ok((end.drawT ?? 1) <= 0, `b02b drawT must stay in past t<=0, got ${end.drawT}`);
  assert.equal(end.unknownFog, true);
});

test('b03 and b04 veil the future behind clouds and b04 clips the Zoom Box', () => {
  for (const u of [0.1, 0.5, 0.9]) {
    const e3 = evalB03(u);
    const e4 = evalB04(u);
    assert.equal(e3.unknownFog, true);
    assert.ok((e3.showTrueMaxT ?? 1) <= 0.1, `b03 leaked future true curve: ${e3.showTrueMaxT}`);
    assert.equal(e4.unknownFog, true);
    assert.equal(e4.clipFutureLoupe, true);
    assert.ok((e4.showTrueMaxT ?? 1) <= 0.1, `b04 leaked future true curve: ${e4.showTrueMaxT}`);
    assert.ok((e4.showP1MaxT ?? 1) <= 0.1, `b04 leaked future P1 line: ${e4.showP1MaxT}`);
  }
});

test('curriculum fixes inaccurate launch, smoothness, and shifted-center claims', () => {
  const curr = fs.readFileSync(new URL('../../src/curriculum.ts', import.meta.url), 'utf8');
  assert.ok(!curr.includes('straight up into the sky'), 'b01 must not claim the curving rocket flies straight up');
  assert.ok(curr.includes('e^(−1/x²)'), 'b20 must cite the smooth non-analytic counterexample');
  assert.ok(curr.includes('recompute every derivative'), 'b23 must require recomputing derivatives at a');
  assert.ok(curr.includes('1/(1 + x²)'), 'b24 must note complex poles limit convergence');
  assert.ok(!curr.includes('Anything smooth'), 'curriculum must not claim every smooth function equals its Taylor series');
});

test('b06 and b07 never show a phantom gap brace before the compared curve appears', () => {
  assert.equal(evalB06(0.05).gapDeg, null);
  assert.equal(evalB06(0.80).gapDeg, 0);

  assert.equal(evalB07(0.20).showP1, 0);
  assert.equal(evalB07(0.20).gapDeg, null);
  assert.ok((evalB07(0.80).showP1 ?? 0) > 0.9);
  assert.equal(evalB07(0.80).gapDeg, 1);
});

test('b11 and b12 match spoken c2 values verbatim (b12 holds c2 = 1.0 in Phrase 2)', () => {
  assert.ok((evalB11(0.10).c2 ?? 1) < 0.05);
  assert.ok(Math.abs((evalB11(0.85).c2 ?? 0) - 1.0) < 0.001);

  const p1A = evalB12(0.125).c2 ?? 0;
  const p1B = evalB12(0.375).c2 ?? 0;
  assert.ok(p1A > p1B + 0.3, 'b12 Phrase 1 must rock like a seesaw');
  assert.equal(evalB12(0.85).c2, 1.0, 'b12 Phrase 2 must hold c2 = 1.0 while explaining 2x overshoot');
});

test('b16 holds 1/3 trap during Phrase 1 then locks 1/6; b17 holds c3 = 0 throughout Phrase 1', () => {
  assert.ok(Math.abs((evalB16(0.20).c3 ?? 0) - 1 / 3) < 0.001);
  assert.ok(Math.abs((evalB16(0.85).c3 ?? 0) - 1 / 6) < 0.001);

  for (const u of [0, 0.2, 0.35, 0.49]) {
    assert.equal(evalB17(u).c3, 0, `b17 Phrase 1 must keep c3=0 at u=${u}`);
  }
  assert.ok(Math.abs((evalB17(0.85).c3 ?? 0) - 1 / 6) < 0.001, 'b17 Phrase 2 must restore c3=1/6');
});

test('b19 automatically enables Error Band and finishes locked at n = 7', () => {
  const start = evalB19(0.05);
  const mid = evalB19(0.45);
  const end = evalB19(0.85);
  assert.equal(start.autoErrorBand, true);
  assert.equal(end.autoErrorBand, true);
  assert.ok((mid.ghostN ?? 99) <= 4);
  assert.equal(end.ghostN, 7);
});

test('Stage 0-1 teacher action cues stay 100% plain English with zero premature symbols', () => {
  for (const id of ['b01', 'b02', 'b02b', 'b03', 'b04', 'b05']) {
    for (const u of [0.02, 0.25, 0.55, 0.85]) {
      const cue = getTeacherCue(id, u, { fogQuestionVis: u > 0.65 ? 0.9 : 0 });
      assert.ok(cue.length > 0, `expected calm cue for ${id} at u=${u}`);
      assert.deepEqual(findPrematureSymbols(cue, 1), [], `premature symbol in cue "${cue}" for ${id}`);
    }
  }
});

test('main.ts enforces choreography fixes: no fog-q 0.45 floor, b14 locks c2=0.5, autoErrorBand wired', () => {
  const mainSrc = fs.readFileSync(new URL('../../src/main.ts', import.meta.url), 'utf8');
  assert.ok(!mainSrc.includes('clamp((ev.launchU - 0.14) / 0.28, 0.45, 1)'), 'old 0.45 fog-q floor must be removed');
  assert.ok(mainSrc.includes("if (s.id === 'b14') state.lessonC2 = 0.5;"), 'b14 must lock lessonC2 = 0.5 on entry');
  assert.ok(mainSrc.includes('ev.autoErrorBand'), 'main.ts must honor ev.autoErrorBand');
  assert.ok(mainSrc.includes('photoFlashGroup'), 'main.ts must render b02 shutter flash');
});
