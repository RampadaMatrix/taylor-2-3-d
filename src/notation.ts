import type { InsetMeta, LabelLens, LabelSpec, PaletteColors, PlateKind } from './types.js';

/**
 * Pure, DOM-free Single-Source Notation Gate.
 *
 * Enforces concreteness fading across every surface (3D callouts, rocket tips,
 * inset legends, axis names, live readout, and tray formulas):
 *   Stage 0 · Pure World        — zero numbers, axes, or letters
 *   Stage 1 · Living Rulers     — physical readings only ("0 s →, 1 m ↑", "Actual path")
 *   Stage 2 · Plain Nicknames   — earned coordinates + friendly P₀ / P₁ names
 *   Stage 3 · Earned Calculus   — "rate of change" → f'(0), f''(0), P₂, P₃, 3!
 *   Stage 4 · Full Taylor Rigor — eᵗ, ∑, Rₙ, cos(x), (x − a), 1/(1−x)
 */

export const VALID_LENSES: readonly LabelLens[] = ['auto', 'words', 'math'];

export function normalizeLens(lens: string): LabelLens {
  return (VALID_LENSES as readonly string[]).includes(lens) ? (lens as LabelLens) : 'auto';
}

export function resolveEffectiveStage(beatStage = 0, labelLens: string = 'auto'): number {
  const s = Math.max(0, Math.min(4, Math.floor(Number(beatStage) || 0)));
  const lens = normalizeLens(labelLens);
  if (lens === 'words') return Math.min(s, 1);
  if (lens === 'math') return 4;
  return s;
}

export function getCurveWordName(deg: number): string {
  return ['Flat guess', 'Straight helper', 'Curved guess', 'Twist guess'][Math.max(0, Math.min(3, deg))];
}

export function getCurveShortName(stage: number, deg: number): string {
  const d = Math.max(0, Math.min(3, deg));
  if (stage <= 1) return getCurveWordName(d);
  if (stage === 2) return ['Flat P₀', 'Line P₁', 'Curve P₂', 'Twist P₃'][d];
  return ['P₀', 'P₁', 'P₂', 'P₃'][d];
}

export function formatAnchorSpec(stage: number, { compact = false }: { compact?: boolean } = {}): LabelSpec | null {
  if (stage <= 0) return null;
  if (stage === 1) {
    return {
      kind: 'html',
      raw: '<span class="lc-k">Start photo</span><span class="lc-sep"></span><span class="lc-v"><span style="color:#7d5a1c">0 s →</span><span class="lc-gap"></span><span style="color:#1e4b85">1 m ↑</span></span>',
      ox: -40,
      oy: 28,
    };
  }
  if (stage === 2 && !compact) {
    return {
      kind: 'html',
      raw: '<span class="lc-k" style="color:#7d5a1c">A</span><span class="lc-sep"></span><span class="lc-v">0 s →<span class="lc-gap"></span>1 m ↑</span>',
      ox: -40,
      oy: 28,
    };
  }
  return {
    kind: 'tex',
    raw: '\\textcolor{#7d5a1c}{A}(0,\\,1)',
    ox: compact ? -38 : 38,
    oy: compact ? -28 : 24,
  };
}

export function formatAxisSpec(stage: number, which: 'h' | 't'): LabelSpec | null {
  if (stage <= 0) return null;
  if (which === 'h') {
    return stage <= 1
      ? { kind: 'html', raw: '<span style="color:#1e4b85">↑</span> height (m)' }
      : { kind: 'tex', raw: 'h\\;\\text{(height)}' };
  }
  return stage <= 1
    ? { kind: 'html', raw: 'time (s) <span style="color:#7d5a1c">→</span>' }
    : { kind: 'tex', raw: 't\\;\\text{(s)}' };
}

export function formatRocketTipSpec(stage: number, yVal: number): LabelSpec {
  const num = Number(yVal).toFixed(stage >= 4 ? 3 : 2);
  if (stage <= 1) {
    return { kind: 'html', raw: `<span class="lc-k" style="color:#1e4b85">Actual rocket</span><span class="lc-sep"></span><span class="lc-v">${num} m</span>` };
  }
  if (stage <= 3) {
    return { kind: 'html', raw: `<span class="lc-k" style="color:#1e4b85">Real path</span><span class="lc-sep"></span><span class="lc-v">${num}</span>` };
  }
  return { kind: 'tex', raw: `\\textcolor{#1e4b85}{e^{t}} = ${num}` };
}

export function formatForecastTipSpec(stage: number, deg: number, tTip: number, yVal: number, hexCol: string): LabelSpec {
  const d = Math.max(0, Math.min(3, deg));
  const num = Number(yVal).toFixed(2);
  if (stage <= 1) {
    return { kind: 'html', raw: `<span class="lc-k" style="color:${hexCol}">${getCurveWordName(d)}</span><span class="lc-sep"></span><span class="lc-v">${num} m</span>` };
  }
  if (stage === 2) {
    const names = ['Flat P₀', 'Line P₁', 'Curve P₂', 'Twist P₃'];
    return { kind: 'html', raw: `<span class="lc-k" style="color:${hexCol}">${names[d]}</span><span class="lc-sep"></span><span class="lc-v">${num}</span>` };
  }
  return {
    kind: 'tex',
    raw: `\\textcolor{${hexCol}}{P_{${d}}(${Number(tTip).toFixed(2)})} = ${num}`,
  };
}

export function formatAllTipSpec(stage: number, deg: number, yVal: number, hexCol: string): LabelSpec {
  const d = Math.max(0, Math.min(3, deg));
  const num = Number(yVal).toFixed(stage >= 4 ? 3 : 2);
  if (stage <= 1) {
    return { kind: 'html', raw: `<span class="lc-k" style="color:${hexCol}">${getCurveWordName(d)}</span><span class="lc-sep"></span><span class="lc-v">${num} m</span>` };
  }
  if (stage <= 2) {
    return { kind: 'html', raw: `<span class="lc-k" style="color:${hexCol}">${getCurveShortName(stage, d)}</span><span class="lc-sep"></span><span class="lc-v">${num}</span>` };
  }
  return { kind: 'tex', raw: `\\textcolor{${hexCol}}{P_{${d}}} = ${num}` };
}

export function formatGapSpec(stage: number, delta: number): LabelSpec {
  const num = Number(delta).toFixed(stage >= 3 ? 3 : 2);
  if (stage <= 2) {
    return { kind: 'html', raw: `<span class="lc-k" style="color:#8b3626">Miss</span><span class="lc-sep"></span><span class="lc-v">${num}${stage <= 1 ? ' m' : ''}</span>` };
  }
  return { kind: 'tex', raw: `\\textcolor{#8b3626}{\\Delta} = ${num}` };
}

export function formatSlopeLabels(stage: number): { dt: LabelSpec; dh: LabelSpec } {
  if (stage <= 1) {
    return {
      dt: { kind: 'html', raw: '1 s across →' },
      dh: { kind: 'html', raw: '1 m up ↑' },
    };
  }
  return {
    dt: { kind: 'tex', raw: '\\Delta t = 1' },
    dh: { kind: 'tex', raw: '\\Delta h = 1' },
  };
}

export function formatErrorBandSpec(stage: number, bStr: string): LabelSpec {
  if (stage <= 1) {
    return { kind: 'html', raw: `<span class="lc-k" style="color:#b05421">Max miss</span><span class="lc-sep"></span><span class="lc-v">≤ ${bStr} m</span>` };
  }
  return { kind: 'tex', raw: `\\textcolor{#b05421}{\\text{error band }\\le ${bStr}}` };
}

export function formatInsetMeta(kind: PlateKind, stage: number, colors: PaletteColors): InsetMeta {
  if (kind === 'loupe') {
    if (stage <= 1) {
      return {
        title: 'ZOOM BOX',
        sub: 'Right around Start photo',
        acc: colors.p1,
        legend: [
          [colors.true, 'Actual path', true, 'html'],
          [colors.p1, 'Straight helper', false, 'html'],
          [colors.p2, 'Bent helper', false, 'html'],
        ],
        pinLabel: 'Start',
        xLabel: 'time',
        yLabel: 'height',
      };
    }
    if (stage === 2) {
      return {
        title: 'ZOOM LOUPE',
        sub: 'Close to A (0 s, 1 m)',
        acc: colors.p1,
        legend: [
          [colors.true, 'Actual path', true, 'html'],
          [colors.p1, 'Line P₁', false, 'html'],
          [colors.p2, 'Curve P₂', false, 'html'],
        ],
        pinLabel: 'A(0,1)',
        xLabel: 't',
        yLabel: 'h',
      };
    }
    return {
      title: 'ZOOM LOUPE',
      sub: 'Close to A(0, 1)',
      acc: colors.p1,
      legend: [
        [colors.true, 'e^t', true, 'tex'],
        [colors.p1, 'P_1(t)', false, 'tex'],
        [colors.p2, 'P_2(t)', false, 'tex'],
      ],
      pinLabel: '(0,1)',
      xLabel: 't',
      yLabel: 'h',
    };
  }
  if (kind === 'deriv') {
    return {
      title: 'SPEED LINE',
      sub: stage <= 1 ? 'Real speed vs guess' : 'Actual speed vs guess',
      acc: colors.p2,
      legend: [
        [colors.true, stage <= 1 ? 'real speed' : '\\text{real speed}', false, stage <= 1 ? 'html' : 'tex'],
        [colors.p2, stage <= 1 ? 'guess speed' : '\\text{guess speed}', false, stage <= 1 ? 'html' : 'tex'],
      ],
      pinLabel: stage <= 1 ? 'start' : 'pin (0,1)',
      xLabel: stage <= 1 ? 'time' : 't',
      yLabel: 'speed',
    };
  }
  if (kind === 'area') {
    return {
      title: 'SPEED RAMP AREA',
      sub: 'Extra height = triangle',
      acc: colors.p2,
      legend: [
        [colors.p2, stage <= 1 ? 'growing speed' : 'v = at', false, stage <= 1 ? 'html' : 'tex'],
        [colors.p0, stage <= 1 ? 'full rectangle' : '\\text{rect }at^2', true, stage <= 1 ? 'html' : 'tex'],
      ],
      pinLabel: stage <= 1 ? 'ramp top' : '(t, at)',
      xLabel: stage <= 1 ? 'time' : 't',
      yLabel: stage <= 1 ? 'speed' : 'v = at',
    };
  }
  if (kind === 'd2') {
    return {
      title: 'GAS PEDAL LINE',
      sub: 'Changing push vs guess',
      acc: colors.p3,
      legend: [
        [colors.true, stage <= 1 ? 'real push' : '\\text{real push}', false, stage <= 1 ? 'html' : 'tex'],
        [colors.p3, stage <= 1 ? 'guess push' : '\\text{guess push}', false, stage <= 1 ? 'html' : 'tex'],
      ],
      pinLabel: stage <= 1 ? 'start' : 'pin (0,1)',
      xLabel: stage <= 1 ? 'time' : 't',
      yLabel: stage <= 1 ? 'push' : 'accel',
    };
  }
  if (kind === 'rem') {
    return {
      title: 'LEFTOVER MISS',
      sub: 'Real − guess',
      acc: colors.err,
      legend: [
        [colors.err, stage <= 2 ? 'leftover miss' : 'R_n(t) = e^t - T_n(t)', false, stage <= 2 ? 'html' : 'tex'],
      ],
      pinLabel: '',
      xLabel: stage <= 1 ? 'time' : 't',
      yLabel: stage <= 1 ? 'miss' : 'error',
    };
  }
  if (kind === 'cosrem') {
    return {
      title: 'WAVE MISS',
      sub: stage <= 1 ? 'Real wave − guess' : 'cos(x) − guess',
      acc: colors.p1,
      legend: [
        [colors.err, stage <= 1 ? 'wave miss' : '\\cos(x) - T_n(x)', false, stage <= 1 ? 'html' : 'tex'],
      ],
      pinLabel: '',
      xLabel: 'x',
      yLabel: 'miss',
    };
  }
  if (kind === 'sinrem') {
    return {
      title: 'WAVE MISS',
      sub: stage <= 1 ? 'Real wave − guess' : 'sin(x) − guess',
      acc: colors.p1,
      legend: [
        [colors.err, stage <= 1 ? 'wave miss' : '\\sin(x) - T_n(x)', false, stage <= 1 ? 'html' : 'tex'],
      ],
      pinLabel: '',
      xLabel: 'x',
      yLabel: 'miss',
    };
  }
  return {
    title: 'SAFE REAL WINDOW',
    sub: stage <= 1 ? 'Cliff wall at 1' : 'Cliff at x = 1',
    acc: colors.err,
    legend: [
      [colors.p2, stage <= 1 ? 'safe (−1 to 1)' : '\\text{safe }(-1,1)', false, stage <= 1 ? 'html' : 'tex'],
      [colors.err, stage <= 1 ? 'cliff 1/0' : '\\text{cliff }1/0', false, stage <= 1 ? 'html' : 'tex'],
    ],
    pinLabel: '',
    xLabel: 'x',
    yLabel: 'y',
  };
}

/**
 * Returns any forbidden premature symbols found inside a rendered string for the given stage.
 * Used in automated unit tests to guarantee zero notation leaks.
 */
export function findPrematureSymbols(rawText = '', stage = 0): string[] {
  const s = String(rawText);
  const hits: string[] = [];
  if (stage <= 1) {
    if (/\bh'\s*\(|\bf'\s*\(|\bf''\s*\(/.test(s)) hits.push("derivative-prime (h'/f')");
    if (/e\^\{?t\}?|eᵗ|e\^x|eˣ/.test(s)) hits.push('exponential (e^t)');
    if (/\bP_?\{?[0-3]\}?|P₀|P₁|P₂|P₃/.test(s)) hits.push('polynomial-tag (P_n)');
    if (/\(\s*0\s*,\s*1\s*\)/.test(s)) hits.push('raw-coordinate (0,1)');
    if (/\\sum|∑|\bR_n\b|R_\{/.test(s)) hits.push('series-symbol (Σ/R_n)');
  } else if (stage === 2) {
    if (/\bh'\s*\(|\bf'\s*\(|\bf''\s*\(/.test(s)) hits.push("derivative-prime (h'/f')");
    if (/e\^\{?t\}?|eᵗ/.test(s)) hits.push('exponential (e^t)');
    if (/\\sum|∑|\bR_n\b|R_\{/.test(s)) hits.push('series-symbol (Σ/R_n)');
  } else if (stage === 3) {
    if (/\\sum|∑/.test(s)) hits.push('sigma (Σ)');
  }
  return hits;
}
