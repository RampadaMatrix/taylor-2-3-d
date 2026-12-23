import { INK, clamp, lerp, taylorE, taylorCos, taylorSin, taylorGeom } from './config.js';
import { renderTex } from './state.js';
import { formatInsetMeta } from './notation.js';

// 4H. Razor-Sharp HiDPI Warm-Paper Linked Proof Inset (Top-Right DOM Panel!)
//     Matches the 2D Math Studio DERIVATIVE VIEW — keeps the 3D sky unobstructed!
const linkedInsetEl = document.getElementById('linked-inset');
const insetTitleEl = document.getElementById('inset-title');
const insetSubEl = document.getElementById('inset-sub');
const insetLegendEl = document.getElementById('inset-legend');
const insetFootEl = document.getElementById('inset-foot');
const insetCanvas = document.getElementById('inset-canvas');
const insetCtx = insetCanvas.getContext('2d');
insetCtx.scale(2, 2); // crisp 2× Retina on 266×158 logical px!

let lastPlateKey = '';
function drawProofPlate(kind, c2, c3, nDeg, drawT = 0.25, stage = 4) {
  const key = `${kind}|${c2.toFixed(3)}|${c3.toFixed(3)}|${nDeg}|${drawT.toFixed(2)}|${stage}`;
  if (key === lastPlateKey) return;
  lastPlateKey = key;
  const ctx = insetCtx, W = 266, H = 158;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  const meta = formatInsetMeta(kind, stage, INK);
  insetTitleEl.textContent = meta.title;
  insetSubEl.textContent = meta.sub;
  linkedInsetEl.style.setProperty('--inset-c', meta.acc);
  insetLegendEl.innerHTML = meta.legend.map(([col, lbl, dash, fmt]) =>
    `<span class="inset-leg-item"><span class="inset-sw" style="background:${dash ? 'transparent' : col};border-top:${dash ? `2px dashed ${col}` : '0'}"></span>${fmt === 'html' ? lbl : renderTex(lbl)}</span>`
  ).join('');

  const px0 = 28, px1 = W - 12, py0 = H - 22, py1 = 18;
  const mapX = (t, d0, d1) => px0 + ((t - d0) / (d1 - d0)) * (px1 - px0);
  const mapY = (v, y0, y1) => py0 - ((v - y0) / (y1 - y0)) * (py0 - py1);
  // Subtle graph paper grid
  ctx.strokeStyle = 'rgba(30, 42, 54, 0.055)'; ctx.lineWidth = 0.75;
  for (let i = 0; i <= 4; i++) {
    const gx = lerp(px0, px1, i / 4), gy = lerp(py1, py0, i / 4);
    ctx.beginPath(); ctx.moveTo(gx, py1); ctx.lineTo(gx, py0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px0, gy); ctx.lineTo(px1, gy); ctx.stroke();
  }
  const drawAxes = (d0, d1, y0, y1, xl, yl) => {
    ctx.strokeStyle = 'rgba(30, 42, 54, 0.42)'; ctx.lineWidth = 1.1;
    const ox = mapX(0, d0, d1), oy = mapY(0, y0, y1);
    ctx.beginPath();
    if (oy >= py1 - 4 && oy <= py0 + 4) { ctx.moveTo(px0, oy); ctx.lineTo(px1, oy); }
    if (ox >= px0 - 4 && ox <= px1 + 4) { ctx.moveTo(ox, py0 + 3); ctx.lineTo(ox, py1 - 3); }
    ctx.stroke();
    ctx.fillStyle = '#5a6672'; ctx.font = 'italic 10px "Newsreader", serif';
    if (oy >= py1 - 4 && oy <= py0 + 4) ctx.fillText(xl, px1 - 24, Math.min(py0 + 13, oy + 11));
    if (ox >= px0 - 4 && ox <= px1 + 4) ctx.fillText(yl, Math.min(px1 - 36, ox + 5), py1 - 4);
    else ctx.fillText(yl, px0, py1 - 5);
  };
  const plot = (fn, d0, d1, y0, y1, col, lw = 2.0, dash = []) => {
    ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.setLineDash(dash);
    ctx.beginPath(); let started = false;
    for (let i = 0; i <= 80; i++) {
      const t = lerp(d0, d1, i / 80), val = fn(t);
      if (!Number.isFinite(val)) { started = false; continue; }
      const x = mapX(t, d0, d1), y = mapY(val, y0, y1);
      if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
    }
    ctx.stroke(); ctx.restore();
  };
  const pinDot = (x, y, col, label, ox = -44, oy = -6) => {
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2; ctx.stroke();
    if (label) {
      ctx.fillStyle = '#222b33'; ctx.font = '600 9.5px "JetBrains Mono", monospace';
      ctx.fillText(label, x + ox, y + oy);
    }
  };

  let foot = '';
  if (kind === 'loupe') {
    const d0 = -0.36, d1 = 0.56, y0 = 0.68, y1 = 1.78;
    drawAxes(d0, d1, y0, y1, meta.xLabel, meta.yLabel);
    plot((t) => Math.exp(t), d0, d1, y0, y1, INK.true, 2.1, [4, 3]);
    plot((t) => 1 + t, d0, d1, y0, y1, INK.p1, 1.8);
    plot((t) => taylorE(t, Math.min(nDeg, 3), c2, c3), d0, d1, y0, y1, INK.p2, 2.2);
    pinDot(mapX(0, d0, d1), mapY(1, y0, y1), INK.p0, meta.pinLabel, stage <= 1 ? -34 : -38, -6);
    const tp = clamp(drawT, -0.3, 0.52);
    ctx.save(); ctx.strokeStyle = 'rgba(30, 42, 54, 0.28)'; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(mapX(tp, d0, d1), py0); ctx.lineTo(mapX(tp, d0, d1), py1); ctx.stroke();
    ctx.restore();
    pinDot(mapX(tp, d0, d1), mapY(Math.exp(tp), y0, y1), INK.true, '');
    pinDot(mapX(tp, d0, d1), mapY(1 + tp, y0, y1), INK.p1, '');
    foot = stage <= 1
      ? `time ${tp.toFixed(2)} s · straight ${(1 + tp).toFixed(2)} · actual ${Math.exp(tp).toFixed(2)} · miss ${Math.abs(Math.exp(tp) - (1 + tp)).toFixed(3)}`
      : renderTex(`t=${tp.toFixed(2)}\\;\\cdot\\;P_1=${(1 + tp).toFixed(2)}\\;\\cdot\\;${stage >= 4 ? 'e^t' : '\\text{real}'}=${Math.exp(tp).toFixed(2)}\\;\\cdot\\;\\Delta=${Math.abs(Math.exp(tp) - (1 + tp)).toFixed(3)}`);
  } else if (kind === 'deriv') {
    const d0 = -0.95, d1 = 1.32, y0 = -0.2, y1 = 3.6;
    drawAxes(d0, d1, y0, y1, meta.xLabel, meta.yLabel);
    plot((t) => 1 + t, d0, d1, y0, y1, 'rgba(30, 75, 133, 0.42)', 1.25, [4, 3]);
    plot((t) => Math.exp(t), d0, d1, y0, y1, INK.true, 2.1);
    const ok = Math.abs(c2 - 0.5) < 0.035;
    plot((t) => 1 + 2 * c2 * t, d0, d1, y0, y1, ok ? INK.p2 : INK.err, 2.3);
    pinDot(mapX(0, d0, d1), mapY(1, y0, y1), INK.p0, meta.pinLabel, stage <= 1 ? -36 : -52, -4);
    foot = stage <= 1
      ? `speed tilt = ${(2 * c2).toFixed(2)} ${ok ? '✓ match!' : '(target 1.00)'}`
      : renderTex(`\\text{Pin }(0,1)\\;\\cdot\\;2c_2=${(2 * c2).toFixed(2)}\\;${ok ? '\\textcolor{#265c48}{\\checkmark\\;\\text{match!}}' : '\\text{(target }1.00\\text{)}'}`);
  } else if (kind === 'area') {
    const d0 = -0.1, d1 = 1.48, y0 = -0.1, y1 = 1.55;
    drawAxes(d0, d1, y0, y1, meta.xLabel, meta.yLabel);
    ctx.fillStyle = 'rgba(38, 92, 72, 0.20)';
    ctx.beginPath();
    ctx.moveTo(mapX(0, d0, d1), mapY(0, y0, y1));
    ctx.lineTo(mapX(1.2, d0, d1), mapY(0, y0, y1));
    ctx.lineTo(mapX(1.2, d0, d1), mapY(1.2, y0, y1));
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = INK.p0; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.2;
    ctx.strokeRect(mapX(0, d0, d1), mapY(1.2, y0, y1), mapX(1.2, d0, d1) - mapX(0, d0, d1), mapY(0, y0, y1) - mapY(1.2, y0, y1));
    ctx.setLineDash([]);
    plot((t) => (t >= 0 && t <= 1.2 ? t : NaN), d0, d1, y0, y1, INK.p2, 2.3);
    pinDot(mapX(1.2, d0, d1), mapY(1.2, y0, y1), INK.p0, meta.pinLabel, stage <= 1 ? -48 : -44, -7);
    foot = stage <= 1
      ? 'Triangle = exactly half of the dashed box'
      : renderTex(`\\text{Area} = \\tfrac{1}{2} t (at) = \\tfrac{1}{2}at^2 \\quad (c_2 = \\tfrac{1}{2})`);
  } else if (kind === 'd2') {
    const d0 = -0.95, d1 = 1.32, y0 = -0.2, y1 = 3.6;
    drawAxes(d0, d1, y0, y1, meta.xLabel, meta.yLabel);
    plot((t) => 1 + t, d0, d1, y0, y1, 'rgba(30, 75, 133, 0.42)', 1.25, [4, 3]);
    plot((t) => Math.exp(t), d0, d1, y0, y1, INK.true, 2.1);
    const ok = Math.abs(c3 - 1 / 6) < 0.025;
    plot((t) => 1 + 6 * c3 * t, d0, d1, y0, y1, ok ? INK.p3 : INK.err, 2.3);
    pinDot(mapX(0, d0, d1), mapY(1, y0, y1), INK.p0, meta.pinLabel, stage <= 1 ? -36 : -52, -4);
    foot = stage <= 1
      ? `push tilt = ${(6 * c3).toFixed(2)} ${ok ? '✓ lock!' : '(target 1.00)'}`
      : renderTex(`\\text{Pin }(0,1)\\;\\cdot\\;6c_3=${(6 * c3).toFixed(2)}\\;${ok ? '\\textcolor{#1a5663}{\\checkmark\\;3!=6\\;\\text{lock!}}' : '\\text{(target }1.00\\text{)}'}`);
  } else if (kind === 'cosrem') {
    const d0 = -3.0, d1 = 3.0, y0 = -2.1, y1 = 1.6;
    drawAxes(d0, d1, y0, y1, meta.xLabel, meta.yLabel);
    plot((t) => Math.cos(t) - taylorCos(t, nDeg, 0), d0, d1, y0, y1, INK.err, 2.1);
    const e2 = Math.abs(Math.cos(2) - taylorCos(2, nDeg, 0));
    pinDot(mapX(2, d0, d1), mapY(Math.cos(2) - taylorCos(2, nDeg, 0), y0, y1), INK.err, '');
    foot = stage <= 1
      ? `Even wave · ${nDeg} terms · miss = ${e2 < 0.001 ? '<0.001' : e2.toFixed(3)}`
      : renderTex(`\\text{Even}\\;\\cdot\\;n=${nDeg}\\;\\cdot\\;|\\text{err}(\\pm 2)|=${e2 < 0.001 ? '<0.001' : e2.toFixed(3)}`);
  } else if (kind === 'sinrem') {
    const d0 = -3.0, d1 = 3.0, y0 = -2.1, y1 = 2.1;
    drawAxes(d0, d1, y0, y1, meta.xLabel, meta.yLabel);
    plot((t) => Math.sin(t) - taylorSin(t, nDeg), d0, d1, y0, y1, INK.err, 2.1);
    const e15 = Math.abs(Math.sin(1.5) - taylorSin(1.5, nDeg));
    pinDot(mapX(1.5, d0, d1), mapY(Math.sin(1.5) - taylorSin(1.5, nDeg), y0, y1), INK.err, '');
    foot = stage <= 1
      ? `Odd wave · ${nDeg} terms · miss = ${e15 < 0.001 ? '<0.001' : e15.toFixed(3)}`
      : renderTex(`\\text{Odd}\\;\\cdot\\;n=${nDeg}\\;\\cdot\\;|\\text{err}(1.5)|=${e15 < 0.001 ? '<0.001' : e15.toFixed(3)}`);
  } else if (kind === 'cliff') {
    const d0 = -1.65, d1 = 1.65, y0 = -0.35, y1 = 4.6;
    const xL = mapX(-1, d0, d1), xR = mapX(1, d0, d1);
    ctx.fillStyle = 'rgba(38, 92, 72, 0.12)';
    ctx.fillRect(xL, py1, xR - xL, py0 - py1);
    drawAxes(d0, d1, y0, y1, meta.xLabel, meta.yLabel);
    ctx.save(); ctx.strokeStyle = INK.p0; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(xL, py0); ctx.lineTo(xL, py1); ctx.stroke();
    ctx.restore();
    ctx.save(); ctx.strokeStyle = INK.err; ctx.lineWidth = 2.0; ctx.setLineDash([3, 2]);
    ctx.beginPath(); ctx.moveTo(xR, py0); ctx.lineTo(xR, py1); ctx.stroke();
    ctx.restore();
    plot((t) => (Math.abs(1 - t) < 0.08 ? NaN : 1 / (1 - t)), d0, d1, y0, y1, INK.true, 1.9);
    plot((t) => taylorGeom(t, nDeg), d0, d1, y0, y1, INK.p2, 1.6);
    pinDot(xR, mapY(3.8, y0, y1), INK.err, '1/0!', -31, -5);
    pinDot(xL, mapY(0.5, y0, y1), INK.p0, '−1', -21, -8);
    foot = stage <= 1
      ? `Safe from −1 to 1 · ${nDeg} terms · outside = ${taylorGeom(1.2, nDeg).toFixed(1)}`
      : renderTex(`\\text{safe }(-1,1)\\;\\cdot\\;n=${nDeg}\\;\\cdot\\;T_{${nDeg}}(1.2)=${taylorGeom(1.2, nDeg).toFixed(1)}`);
  } else {
    const d0 = -0.6, d1 = 1.58, y0 = -0.15, y1 = 2.0;
    drawAxes(d0, d1, y0, y1, meta.xLabel, meta.yLabel);
    const tc = clamp(drawT, d0, d1);
    ctx.save(); ctx.strokeStyle = 'rgba(30, 42, 54, 0.28)'; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(mapX(tc, d0, d1), py0); ctx.lineTo(mapX(tc, d0, d1), py1); ctx.stroke();
    ctx.restore();
    plot((t) => Math.exp(t) - taylorE(t, nDeg), d0, d1, y0, y1, INK.err, 2.1);
    const err = Math.abs(Math.exp(tc) - taylorE(tc, nDeg));
    pinDot(mapX(tc, d0, d1), mapY(Math.min(1.9, Math.max(-0.1, Math.exp(tc) - taylorE(tc, nDeg))), y0, y1), INK.err, '');
    foot = stage <= 1
      ? `time ${tc.toFixed(1)} s · leftover miss = ${err < 0.001 ? '<0.001' : err.toFixed(3)}`
      : renderTex(`O(t^{${nDeg + 1}})\\;\\cdot\\;|R_{${nDeg}}(${tc.toFixed(1)})|=${err < 0.001 ? '<0.001' : err.toFixed(3)}`);
  }
  insetFootEl.innerHTML = foot;
}

export { linkedInsetEl, drawProofPlate };
