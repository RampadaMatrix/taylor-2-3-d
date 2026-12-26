import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  resolveEffectiveStage,
  formatAnchorSpec,
  formatAxisSpec,
  formatRocketTipSpec,
  formatForecastTipSpec,
  formatAllTipSpec,
  formatGapSpec,
  formatSlopeLabels,
  formatErrorBandSpec,
  formatInsetMeta,
  findPrematureSymbols,
} from './notation.js';

const COLORS = {
  true: '#1e4b85', p0: '#7d5a1c', p1: '#573a78', p2: '#265c48', p3: '#1a5663', err: '#8b3626',
};

test('resolveEffectiveStage respects auto, words, and math lens choices', () => {
  assert.equal(resolveEffectiveStage(0, 'words'), 0);
  assert.equal(resolveEffectiveStage(4, 'words'), 1);
  assert.equal(resolveEffectiveStage(1, 'auto'), 1);
  assert.equal(resolveEffectiveStage(3, 'auto'), 3);
  assert.equal(resolveEffectiveStage(0, 'math'), 4);
  assert.equal(resolveEffectiveStage(1, 'math'), 4);
});

test('Stage 1 leaks ZERO formal coordinate, derivative, e^t, or P_n symbols across all label builders', () => {
  const outputs = [
    formatAnchorSpec(1)?.raw ?? '',
    formatAxisSpec(1, 'h')?.raw ?? '',
    formatAxisSpec(1, 't')?.raw ?? '',
    formatRocketTipSpec(1, 1.584).raw,
    formatForecastTipSpec(1, 1, 0.46, 1.46, COLORS.p1).raw,
    formatAllTipSpec(1, 0, 1.0, COLORS.p0).raw,
    formatAllTipSpec(1, 2, 1.56, COLORS.p2).raw,
    formatGapSpec(1, 0.124).raw,
    formatSlopeLabels(1).dt.raw,
    formatSlopeLabels(1).dh.raw,
    formatErrorBandSpec(1, '0.025').raw,
  ];
  for (const out of outputs) {
    assert.deepEqual(findPrematureSymbols(out, 1), [], `Leaked forbidden symbol in Stage 1: ${out}`);
  }
  assert.ok(outputs[0].includes('0 s →') && outputs[0].includes('1 m ↑'), 'Stage 1 anchor must show plain directional readings');
});

test('Stage 1 Zoom Box and Leftover Miss insets stay 100% plain English', () => {
  const loupe = formatInsetMeta('loupe', 1, COLORS);
  const rem = formatInsetMeta('rem', 1, COLORS);
  for (const item of [loupe.title, loupe.sub, loupe.pinLabel, ...loupe.legend.map((l) => l[1]), rem.title, rem.sub, ...rem.legend.map((l) => l[1])]) {
    assert.deepEqual(findPrematureSymbols(item, 1), [], `Inset leaked symbol at Stage 1: ${item}`);
  }
});

test('Stage 4 unlocks full professional Taylor shorthand cleanly', () => {
  assert.ok(formatAnchorSpec(4)?.raw.includes('A'));
  assert.ok(formatRocketTipSpec(4, 1.584).raw.includes('e^{t}'));
  assert.ok(formatForecastTipSpec(4, 2, 1.5, 3.625, COLORS.p2).raw.includes('P_{2}'));
  assert.ok(formatGapSpec(4, 0.294).raw.includes('\\Delta'));
  assert.equal(formatInsetMeta('loupe', 4, COLORS).legend[0][1], 'e^t');
});

test('Every curriculum beat declares notationStage and Stage 0-1 beats leak zero premature math', () => {
  const src = fs.readFileSync(new URL('../../src/curriculum.ts', import.meta.url), 'utf8');
  const blocks = src.split(/\n  \{\n    id: '/).slice(1);
  assert.equal(blocks.length, 28, `expected 28 guided beats, found ${blocks.length}`);
  for (const blk of blocks) {
    const idMatch = blk.match(/^([^']+)'/);
    const stageMatch = blk.match(/notationStage:\s*(\d+)/);
    assert.ok(idMatch && stageMatch, `Beat missing notationStage: ${blk.slice(0, 60)}`);
    const id = idMatch[1];
    const stage = Number(stageMatch[1]);
    if (stage <= 1) {
      const label = (blk.match(/label:\s*'([^']*)'/) || [])[1] || '';
      const sub = (blk.match(/sub:\s*'([^']*)'/) || [])[1] || '';
      const eq = (blk.match(/\beq:\s*(?:String\.raw`([^`]*)`|'([^']*)')/) || []).slice(1).find(Boolean) || '';
      const texts = [...blk.matchAll(/text:\s*'([^']*)'/g)].map((m) => m[1]);
      for (const txt of [label, sub, eq, ...texts]) {
        assert.deepEqual(
          findPrematureSymbols(txt, stage),
          [],
          `Beat ${id} (stage ${stage}) leaked premature math in: ${txt}`
        );
      }
    }
  }
});
