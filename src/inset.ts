import { INK, clamp, lerp, taylorE, taylorCos, taylorSin, taylorGeom } from './config.js';
import { evaluateCoeffMatch } from './lab-math.js';
import { renderTex, state, setHoverPiece, togglePinPiece, bindCrossHover } from './state.js';
import { formatInsetMeta } from './notation.js';
import { getInsetLegendPiece } from './director.js';
import type { PaletteColors, PieceId, PlateKind } from './types.js';

// 4H. Razor-Sharp HiDPI Adaptive Linked Proof Inset (Top-Right DOM Panel!)
//     Matches the 2D Math Studio DERIVATIVE VIEW — keeps the 3D sky unobstructed!
const linkedInsetEl = document.getElementById('linked-inset')!;
const insetTitleEl = document.getElementById('inset-title')!;
const insetSubEl = document.getElementById('inset-sub')!;
const insetLegendEl = document.getElementById('inset-legend')!;
const insetFootEl = document.getElementById('inset-foot')!;
const insetCanvas = document.getElementById('inset-canvas') as HTMLCanvasElement;
const insetCtx = insetCanvas.getContext('2d')!;
insetCtx.scale(2, 2); // crisp 2× Retina on 266×158 logical px!

const SPACE_INK: PaletteColors = {
  true: '#8ab8e6',
  p0: '#e2be72',
  p1: '#c8afe6',
  p2: '#88c4aa',
  p3: '#83c2ce',
  err: '#e29481',
};

interface HitSeries {
  piece: PieceId;
  fn: (t: number) => number;
}

interface InsetHitSpec {
  px0: number;
  px1: number;
  py0: number;
  py1: number;
  d0: number;
  d1: number;
  y0: number;
  y1: number;
  series: HitSeries[];
  lastHover: PieceId | null;
}

let insetHitSpec: InsetHitSpec | null = null;

function hitTestInset(clientX: number, clientY: number): PieceId | null {
  if (!insetHitSpec) return null;
  const r = insetCanvas.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  const lx = ((clientX - r.left) / r.width) * 266;
  const ly = ((clientY - r.top) / r.height) * 158;
  const { px0, px1, py0, py1, d0, d1, y0, y1, series } = insetHitSpec;
  if (lx < px0 - 6 || lx > px1 + 6 || ly < py1 - 6 || ly > py0 + 6) return null;
  const t = d0 + ((lx - px0) / (px1 - px0)) * (d1 - d0);
  let bestPiece: PieceId | null = null;
  let bestDist = 14; // generous logical-px hit band
  for (const s of series) {
    const val = s.fn(t);
    if (!Number.isFinite(val)) continue;
    const sy = py0 - ((val - y0) / (y1 - y0)) * (py0 - py1);
    const d = Math.abs(ly - sy);
    if (d < bestDist) {
      bestDist = d;
      bestPiece = s.piece;
    }
  }
  return bestPiece;
}

insetCanvas.addEventListener('pointermove', (e) => {
  const hit = hitTestInset(e.clientX, e.clientY);
  insetCanvas.style.cursor = hit ? 'pointer' : '';
  if (hit !== (insetHitSpec?.lastHover ?? null)) {
    if (insetHitSpec) insetHitSpec.lastHover = hit;
    setHoverPiece(hit);
  }
});
insetCanvas.addEventListener('pointerleave', () => {
  insetCanvas.style.cursor = '';
  const prev = insetHitSpec?.lastHover ?? null;
  if (insetHitSpec) insetHitSpec.lastHover = null;
  if (prev && state.hoverPiece === prev) setHoverPiece(null);
});
insetCanvas.addEventListener('click', (e) => {
  const hit = hitTestInset(e.clientX, e.clientY);
  if (hit) {
    e.stopPropagation();
    togglePinPiece(hit);
  }
});

let lastPlateKey = '';
function drawProofPlate(
  kind: PlateKind,
  c2: number,
  c3: number,
  nDeg: number,
  drawT = 0.25,
  stage = 4,
  isSpace = false,
  focusPiece: PieceId | null = null,
  clipFuture = false
): void {
  const key = `${kind}|${c2.toFixed(3)}|${c3.toFixed(3)}|${nDeg}|${drawT.toFixed(2)}|${stage}|${isSpace ? 1 : 0}|${focusPiece || ''}|${state.pinnedPiece || ''}|${clipFuture ? 1 : 0}`;
  if (key === lastPlateKey) return;
  lastPlateKey = key;
  const ctx = insetCtx, W = 266, H = 158;
  const pal: PaletteColors = isSpace ? SPACE_INK : INK;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = isSpace ? '#0d1624' : '#fdfcf9';
  ctx.fillRect(0, 0, W, H);

  const meta = formatInsetMeta(kind, stage, pal);
  insetTitleEl.textContent = meta.title;
  insetSubEl.textContent = meta.sub;
  linkedInsetEl.style.setProperty('--inset-c', meta.acc);
  const derivMatch = kind === 'deriv'
    ? evaluateCoeffMatch({ value: c2, target: 0.5, derivFactor: 2, exactTol: 0.005, closeTol: 0.035 })
    : null;
  const d2Match = kind === 'd2'
    ? evaluateCoeffMatch({ value: c3, target: 1 / 6, derivFactor: 6, exactTol: 0.005, closeTol: 0.022 })
    : null;
  const dynamicLineCol = derivMatch
    ? (derivMatch.exact ? pal.p2 : derivMatch.close ? pal.p0 : pal.err)
    : d2Match
      ? (d2Match.exact ? pal.p3 : d2Match.close ? pal.p0 : pal.err)
      : null;
  const legItems = (kind === 'loupe' && clipFuture) ? meta.legend.slice(0, 2) : meta.legend;
  const legHtml = legItems.map(([col, lbl, dash, fmt], i) => {
    const swatchCol = (dynamicLineCol && i === 1) ? dynamicLineCol : col;
    const piece = getInsetLegendPiece(kind, i);
    const pAttr = piece ? ` data-piece="${piece}"` : '';
    const isHit = Boolean(focusPiece && piece === focusPiece);
    const isDim = Boolean(focusPiece && piece && piece !== focusPiece);
    const isPin = Boolean(state.pinnedPiece && piece === state.pinnedPiece);
    const cls = `inset-leg-item${piece ? ' is-interactive' : ''}${isHit ? ' is-lit' : ''}${isDim ? ' is-dim' : ''}${isPin ? ' is-pinned' : ''}`;
    return `<span class="${cls}"${pAttr}><span class="inset-sw" style="background:${dash ? 'transparent' : swatchCol};border-top:${dash ? `2px dashed ${swatchCol}` : '0'}"></span>${fmt === 'html' ? lbl : renderTex(lbl)}</span>`;
  }).join('');
  if (insetLegendEl.innerHTML !== legHtml) {
    insetLegendEl.innerHTML = legHtml;
    bindCrossHover(insetLegendEl);
  }

  const px0 = 28, px1 = W - 12, py0 = H - 22, py1 = 18;
  const mapX = (t: number, d0: number, d1: number): number => px0 + ((t - d0) / (d1 - d0)) * (px1 - px0);
  const mapY = (v: number, y0: number, y1: number): number => py0 - ((v - y0) / (y1 - y0)) * (py0 - py1);
  // Subtle graph paper grid
  ctx.strokeStyle = isSpace ? 'rgba(176, 208, 240, 0.085)' : 'rgba(30, 42, 54, 0.055)';
  ctx.lineWidth = 0.75;
  for (let i = 0; i <= 4; i++) {
    const gx = lerp(px0, px1, i / 4), gy = lerp(py1, py0, i / 4);
    ctx.beginPath(); ctx.moveTo(gx, py1); ctx.lineTo(gx, py0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px0, gy); ctx.lineTo(px1, gy); ctx.stroke();
  }
  const haloText = (txt: string, x: number, y: number, font: string, fill: string): void => {
    ctx.save();
    ctx.font = font;
    ctx.lineWidth = 3.2;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = isSpace ? 'rgba(13, 22, 36, 0.94)' : 'rgba(253, 252, 249, 0.94)';
    ctx.strokeText(txt, x, y);
    ctx.fillStyle = fill;
    ctx.fillText(txt, x, y);
    ctx.restore();
  };
  const drawAxes = (d0: number, d1: number, y0: number, y1: number, xl: string, yl: string): void => {
    ctx.strokeStyle = isSpace ? 'rgba(196, 218, 242, 0.42)' : 'rgba(30, 42, 54, 0.42)';
    ctx.lineWidth = 1.1;
    const ox = mapX(0, d0, d1), oy = mapY(0, y0, y1);
    ctx.beginPath();
    if (oy >= py1 - 4 && oy <= py0 + 4) { ctx.moveTo(px0, oy); ctx.lineTo(px1, oy); }
    if (ox >= px0 - 4 && ox <= px1 + 4) { ctx.moveTo(ox, py0 + 3); ctx.lineTo(ox, py1 - 3); }
    ctx.stroke();
    const axFill = isSpace ? '#d6e5f5' : '#334250';
    if (oy >= py1 - 4 && oy <= py0 + 4) haloText(xl, px1 - 26, Math.min(py0 + 13, oy + 12), 'italic 500 10.8px "Newsreader", serif', axFill);
    if (ox >= px0 - 4 && ox <= px1 + 4) haloText(yl, Math.min(px1 - 38, ox + 5), py1 - 4, 'italic 500 10.8px "Newsreader", serif', axFill);
    else haloText(yl, px0, py1 - 5, 'italic 500 10.8px "Newsreader", serif', axFill);
  };
  const activeSeries: HitSeries[] = [];
  const plot = (
    fn: (t: number) => number,
    d0: number,
    d1: number,
    y0: number,
    y1: number,
    col: string,
    lw = 2.0,
    dash: number[] = [],
    piece: PieceId | null = null
  ): void => {
    if (piece) activeSeries.push({ piece, fn });
    const hasMatch = Boolean(focusPiece && piece && focusPiece === piece);
    const shouldDim = Boolean(focusPiece && piece && focusPiece !== piece);
    ctx.save();
    ctx.strokeStyle = col;
    ctx.globalAlpha = shouldDim ? 0.24 : 1.0;
    ctx.lineWidth = hasMatch ? lw + 1.35 : lw;
    if (hasMatch) {
      ctx.shadowColor = col;
      ctx.shadowBlur = isSpace ? 8 : 5;
    }
    ctx.setLineDash(dash);
    ctx.beginPath(); let started = false;
    for (let i = 0; i <= 80; i++) {
      const t = lerp(d0, d1, i / 80), val = fn(t);
      if (!Number.isFinite(val)) { started = false; continue; }
      const x = mapX(t, d0, d1), y = mapY(val, y0, y1);
      if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
    }
    ctx.stroke(); ctx.restore();
  };
  const pinDot = (x: number, y: number, col: string, label: string, ox = -44, oy = -6): void => {
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = isSpace ? '#0d1624' : '#ffffff'; ctx.lineWidth = 1.25; ctx.stroke();
    if (label) {
      haloText(label, x + ox, y + oy, '600 10px "JetBrains Mono", monospace', isSpace ? '#edf4fb' : '#1a242e');
    }
  };
  const guideStroke = isSpace ? 'rgba(196, 218, 242, 0.28)' : 'rgba(30, 42, 54, 0.28)';
  const refLine = isSpace ? 'rgba(138, 184, 230, 0.36)' : 'rgba(30, 75, 133, 0.42)';
  const okCol2 = isSpace ? '#88c4aa' : '#265c48';
  const okCol3 = isSpace ? '#83c2ce' : '#1a5663';

  let foot = '';
  let d0 = 0, d1 = 1, y0 = 0, y1 = 1;
  if (kind === 'loupe') {
    d0 = -0.36; d1 = 0.56; y0 = 0.68; y1 = 1.78;
    const maxShowT = clipFuture ? 0.08 : d1;
    drawAxes(d0, d1, y0, y1, meta.xLabel, meta.yLabel);
    plot((t) => (t <= maxShowT ? Math.exp(t) : NaN), d0, d1, y0, y1, pal.true, 2.1, [4, 3], 'true');
    plot((t) => (t <= maxShowT ? 1 + t : NaN), d0, d1, y0, y1, pal.p1, 1.8, [], 'p1');
    if (!clipFuture) {
      plot((t) => taylorE(t, Math.min(nDeg, 3), c2, c3), d0, d1, y0, y1, pal.p2, 2.2, [], 'p2');
    } else {
      const fx = mapX(0.08, d0, d1);
      ctx.save();
      const fg = ctx.createLinearGradient(fx, 0, px1, 0);
      fg.addColorStop(0, isSpace ? 'rgba(20, 32, 48, 0.28)' : 'rgba(232, 236, 240, 0.65)');
      fg.addColorStop(0.22, isSpace ? 'rgba(20, 32, 48, 0.88)' : 'rgba(222, 229, 236, 0.94)');
      fg.addColorStop(1, isSpace ? 'rgba(18, 29, 44, 0.96)' : 'rgba(218, 226, 234, 0.98)');
      ctx.fillStyle = fg;
      ctx.fillRect(fx, py1, px1 - fx, py0 - py1);
      ctx.strokeStyle = isSpace ? 'rgba(196, 218, 240, 0.42)' : 'rgba(60, 78, 96, 0.34)';
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(fx, py1); ctx.lineTo(fx, py0); ctx.stroke();
      ctx.setLineDash([]);
      haloText('in clouds (?)', fx + 18, (py0 + py1) * 0.5 + 3, 'italic 500 11px "Newsreader", serif', isSpace ? '#d4e2f0' : '#405060');
      ctx.restore();
    }
    pinDot(mapX(0, d0, d1), mapY(1, y0, y1), pal.p0, meta.pinLabel, stage <= 1 ? -34 : -38, -6);
    const tp = clamp(drawT, -0.3, clipFuture ? 0.0 : 0.52);
    ctx.save(); ctx.strokeStyle = guideStroke; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(mapX(tp, d0, d1), py0); ctx.lineTo(mapX(tp, d0, d1), py1); ctx.stroke();
    ctx.restore();
    pinDot(mapX(tp, d0, d1), mapY(Math.exp(tp), y0, y1), pal.true, '');
    if (!clipFuture) pinDot(mapX(tp, d0, d1), mapY(1 + tp, y0, y1), pal.p1, '');
    foot = clipFuture
      ? `past ${tp.toFixed(2)} s · height ${Math.exp(tp).toFixed(2)} m · future veiled in clouds`
      : stage <= 1
        ? `time ${tp.toFixed(2)} s · straight ${(1 + tp).toFixed(2)} · actual ${Math.exp(tp).toFixed(2)} · miss ${Math.abs(Math.exp(tp) - (1 + tp)).toFixed(3)}`
        : renderTex(`t=${tp.toFixed(2)}\\;\\cdot\\;P_1=${(1 + tp).toFixed(2)}\\;\\cdot\\;${stage >= 4 ? 'e^t' : '\\text{real}'}=${Math.exp(tp).toFixed(2)}\\;\\cdot\\;\\Delta=${Math.abs(Math.exp(tp) - (1 + tp)).toFixed(3)}`);
  } else if (kind === 'deriv') {
    d0 = -0.95; d1 = 1.32; y0 = -0.2; y1 = 3.6;
    drawAxes(d0, d1, y0, y1, meta.xLabel, meta.yLabel);
    plot((t) => 1 + t, d0, d1, y0, y1, refLine, 1.25, [4, 3], 'true');
    plot((t) => Math.exp(t), d0, d1, y0, y1, pal.true, 2.1, [], 'true');
    const m = derivMatch!;
    const lineCol = dynamicLineCol!;
    plot((t) => 1 + 2 * c2 * t, d0, d1, y0, y1, lineCol, 2.3, [], 'p2');
    pinDot(mapX(0, d0, d1), mapY(1, y0, y1), pal.p0, meta.pinLabel, stage <= 1 ? -36 : -52, -4);
    const statusTxt = m.exact ? `\\textcolor{${okCol2}}{\\checkmark\\;\\text{exact}}` : m.close ? `\\textcolor{${pal.p0}}{\\approx\\;\\text{close}}` : '\\text{(target }1.00\\text{)}';
    foot = stage <= 1
      ? `speed tilt = ${m.deriv.toFixed(2)} ${m.exact ? '✓ exact!' : m.close ? '≈ close (target 1.00)' : '(target 1.00)'}`
      : renderTex(`\\text{Pin }(0,1)\\;\\cdot\\;2c_2=${m.deriv.toFixed(2)}\\;${statusTxt}`);
  } else if (kind === 'area') {
    d0 = -0.1; d1 = 1.48; y0 = -0.1; y1 = 1.55;
    drawAxes(d0, d1, y0, y1, meta.xLabel, meta.yLabel);
    ctx.fillStyle = isSpace ? 'rgba(136, 196, 170, 0.22)' : 'rgba(38, 92, 72, 0.20)';
    ctx.beginPath();
    ctx.moveTo(mapX(0, d0, d1), mapY(0, y0, y1));
    ctx.lineTo(mapX(1.2, d0, d1), mapY(0, y0, y1));
    ctx.lineTo(mapX(1.2, d0, d1), mapY(1.2, y0, y1));
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = pal.p0; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.2;
    ctx.strokeRect(mapX(0, d0, d1), mapY(1.2, y0, y1), mapX(1.2, d0, d1) - mapX(0, d0, d1), mapY(0, y0, y1) - mapY(1.2, y0, y1));
    ctx.setLineDash([]);
    plot((t) => (t >= 0 && t <= 1.2 ? t : NaN), d0, d1, y0, y1, pal.p2, 2.3, [], 'p2');
    pinDot(mapX(1.2, d0, d1), mapY(1.2, y0, y1), pal.p0, meta.pinLabel, stage <= 1 ? -48 : -44, -7);
    foot = stage <= 1
      ? 'Triangle = exactly half of the dashed box'
      : renderTex(`\\text{Area} = \\tfrac{1}{2} t (at) = \\tfrac{1}{2}at^2 \\quad (c_2 = \\tfrac{1}{2})`);
  } else if (kind === 'd2') {
    d0 = -0.95; d1 = 1.32; y0 = -0.2; y1 = 3.6;
    drawAxes(d0, d1, y0, y1, meta.xLabel, meta.yLabel);
    plot((t) => 1 + t, d0, d1, y0, y1, refLine, 1.25, [4, 3], 'true');
    plot((t) => Math.exp(t), d0, d1, y0, y1, pal.true, 2.1, [], 'true');
    const m = d2Match!;
    const lineCol = dynamicLineCol!;
    plot((t) => 1 + 6 * c3 * t, d0, d1, y0, y1, lineCol, 2.3, [], 'p3');
    pinDot(mapX(0, d0, d1), mapY(1, y0, y1), pal.p0, meta.pinLabel, stage <= 1 ? -36 : -52, -4);
    const statusTxt = m.exact ? `\\textcolor{${okCol3}}{\\checkmark\\;3!=6\\;\\text{lock!}}` : m.close ? `\\textcolor{${pal.p0}}{\\approx\\;\\text{close}}` : '\\text{(target }1.00\\text{)}';
    foot = stage <= 1
      ? `push tilt = ${m.deriv.toFixed(2)} ${m.exact ? '✓ exact!' : m.close ? '≈ close (target 1.00)' : '(target 1.00)'}`
      : renderTex(`\\text{Pin }(0,1)\\;\\cdot\\;6c_3=${m.deriv.toFixed(2)}\\;${statusTxt}`);
  } else if (kind === 'cosrem') {
    d0 = -3.0; d1 = 3.0; y0 = -2.1; y1 = 1.6;
    drawAxes(d0, d1, y0, y1, meta.xLabel, meta.yLabel);
    plot((t) => Math.cos(t) - taylorCos(t, nDeg, 0), d0, d1, y0, y1, pal.err, 2.1, [], 'err');
    const e2 = Math.abs(Math.cos(2) - taylorCos(2, nDeg, 0));
    pinDot(mapX(2, d0, d1), mapY(Math.cos(2) - taylorCos(2, nDeg, 0), y0, y1), pal.err, '');
    foot = stage <= 1
      ? `Even wave · ${nDeg} terms · miss ${e2 < 0.001 ? '< 0.001' : `= ${e2.toFixed(3)}`}`
      : renderTex(`\\text{Even}\\;\\cdot\\;n=${nDeg}\\;\\cdot\\;|\\text{err}(\\pm 2)|${e2 < 0.001 ? '<0.001' : `=${e2.toFixed(3)}`}`);
  } else if (kind === 'sinrem') {
    d0 = -3.0; d1 = 3.0; y0 = -2.1; y1 = 2.1;
    drawAxes(d0, d1, y0, y1, meta.xLabel, meta.yLabel);
    plot((t) => Math.sin(t) - taylorSin(t, nDeg), d0, d1, y0, y1, pal.err, 2.1, [], 'err');
    const e15 = Math.abs(Math.sin(1.5) - taylorSin(1.5, nDeg));
    pinDot(mapX(1.5, d0, d1), mapY(Math.sin(1.5) - taylorSin(1.5, nDeg), y0, y1), pal.err, '');
    foot = stage <= 1
      ? `Odd wave · ${nDeg} terms · miss ${e15 < 0.001 ? '< 0.001' : `= ${e15.toFixed(3)}`}`
      : renderTex(`\\text{Odd}\\;\\cdot\\;n=${nDeg}\\;\\cdot\\;|\\text{err}(1.5)|${e15 < 0.001 ? '<0.001' : `=${e15.toFixed(3)}`}`);
  } else if (kind === 'cliff') {
    d0 = -1.65; d1 = 1.65; y0 = -0.35; y1 = 4.6;
    const xL = mapX(-1, d0, d1), xR = mapX(1, d0, d1);
    ctx.fillStyle = isSpace ? 'rgba(136, 196, 170, 0.14)' : 'rgba(38, 92, 72, 0.12)';
    ctx.fillRect(xL, py1, xR - xL, py0 - py1);
    drawAxes(d0, d1, y0, y1, meta.xLabel, meta.yLabel);
    ctx.save(); ctx.strokeStyle = pal.p0; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(xL, py0); ctx.lineTo(xL, py1); ctx.stroke();
    ctx.restore();
    ctx.save(); ctx.strokeStyle = pal.err; ctx.lineWidth = 2.0; ctx.setLineDash([3, 2]);
    ctx.beginPath(); ctx.moveTo(xR, py0); ctx.lineTo(xR, py1); ctx.stroke();
    ctx.restore();
    plot((t) => (Math.abs(1 - t) < 0.08 ? NaN : 1 / (1 - t)), d0, d1, y0, y1, pal.true, 1.9, [], 'true');
    plot((t) => taylorGeom(t, nDeg), d0, d1, y0, y1, pal.p2, 1.6, [], 'p2');
    pinDot(xR, mapY(3.8, y0, y1), pal.err, '1/0!', -31, -5);
    pinDot(xL, mapY(0.5, y0, y1), pal.p0, '−1', -21, -8);
    foot = stage <= 1
      ? `Safe from −1 to 1 · ${nDeg} terms · outside = ${taylorGeom(1.2, nDeg).toFixed(1)}`
      : renderTex(`\\text{safe }(-1,1)\\;\\cdot\\;n=${nDeg}\\;\\cdot\\;T_{${nDeg}}(1.2)=${taylorGeom(1.2, nDeg).toFixed(1)}`);
  } else {
    d0 = -0.6; d1 = 1.58; y0 = -0.15; y1 = 2.0;
    drawAxes(d0, d1, y0, y1, meta.xLabel, meta.yLabel);
    const tc = clamp(drawT, d0, d1);
    ctx.save(); ctx.strokeStyle = guideStroke; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(mapX(tc, d0, d1), py0); ctx.lineTo(mapX(tc, d0, d1), py1); ctx.stroke();
    ctx.restore();
    plot((t) => Math.exp(t) - taylorE(t, nDeg), d0, d1, y0, y1, pal.err, 2.1, [], 'err');
    const err = Math.abs(Math.exp(tc) - taylorE(tc, nDeg));
    pinDot(mapX(tc, d0, d1), mapY(Math.min(1.9, Math.max(-0.1, Math.exp(tc) - taylorE(tc, nDeg))), y0, y1), pal.err, '');
    foot = stage <= 1
      ? `time ${tc.toFixed(1)} s · leftover miss ${err < 0.001 ? '< 0.001' : `= ${err.toFixed(3)}`}`
      : renderTex(`O(t^{${nDeg + 1}})\\;\\cdot\\;|R_{${nDeg}}(${tc.toFixed(1)})|${err < 0.001 ? '<0.001' : `=${err.toFixed(3)}`}`);
  }
  insetHitSpec = { px0, px1, py0, py1, d0, d1, y0, y1, series: activeSeries, lastHover: insetHitSpec?.lastHover ?? null };
  if (insetFootEl.innerHTML !== foot) insetFootEl.innerHTML = foot;
}

export { linkedInsetEl, drawProofPlate };
