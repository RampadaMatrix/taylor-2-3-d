import { INK, clamp, lerp, taylorE, taylorCos, taylorSin, taylorGeom } from './config.js';
import { renderTex } from './state.js';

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
function drawProofPlate(kind, c2, c3, nDeg, drawT = 0.25) {
  const key = `${kind}|${c2.toFixed(3)}|${c3.toFixed(3)}|${nDeg}|${drawT.toFixed(2)}`;
  if (key === lastPlateKey) return;
  lastPlateKey = key;
  const ctx = insetCtx, W = 266, H = 158;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  const meta = {
    loupe:  ['LAUNCH LOUPE', 'Near (0, 1)', INK.p1, [[INK.true, 'e^t', true], [INK.p1, 'P_1(t)', false], [INK.p2, 'P_2(t)', false]]],
    deriv:  ['DERIVATIVE VIEW', 'f′(t) vs P′(t)', INK.p2, [[INK.true, "f'(t)=e^t", false], [INK.p2, "P'(t)=1+2c_2 t", false]]],
    area:   ['VELOCITY AREA', 'distance = ∫ v dt', INK.p2, [[INK.p2, 'v(t)=at', false], [INK.p0, '\\text{rect}\\;at^2', true]]],
    d2:     ['2ND DERIVATIVE', 'f″(t) vs P″(t)', INK.p3, [[INK.true, "f''(t)=e^t", false], [INK.p3, "P''(t)=1+6c_3 t", false]]],
    rem:    ['REMAINDER Rₙ(t)', 'eᵗ − Tₙ(t)', INK.err, [[INK.err, 'R_n(t)=e^t-T_n(t)', false]]],
    cosrem: ['WAVE REMAINDER', 'cos(x) − Tₙ(x)', INK.p1, [[INK.err, '\\cos(x)-T_n(x)', false]]],
    sinrem: ['WAVE REMAINDER', 'sin(x) − Tₙ(x)', INK.p1, [[INK.err, '\\sin(x)-T_n(x)', false]]],
    disk:   ['COMPLEX DISK |z| < 1', '1/(1 − z)', INK.err, [[INK.p2, '|z|<1', false], [INK.err, '\\text{pole}\\;z=+1', false]]],
  };
  const [title, sub, acc, legend] = meta[kind] || meta.deriv;
  insetTitleEl.textContent = title;
  insetSubEl.textContent = sub;
  linkedInsetEl.style.setProperty('--inset-c', acc);
  insetLegendEl.innerHTML = legend.map(([col, tex, dash]) =>
    `<span class="inset-leg-item"><span class="inset-sw" style="background:${dash ? 'transparent' : col};border-top:${dash ? `2px dashed ${col}` : '0'}"></span>${renderTex(tex)}</span>`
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
    if (oy >= py1 - 4 && oy <= py0 + 4) ctx.fillText(xl, px1 - 10, Math.min(py0 + 13, oy + 11));
    if (ox >= px0 - 4 && ox <= px1 + 4) ctx.fillText(yl, Math.min(px1 - 24, ox + 5), py1 - 4);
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

  const subDigit = (n) => String(n).replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[Number(d)]);
  let foot = '';
  if (kind === 'loupe') {
    const d0 = -0.36, d1 = 0.56, y0 = 0.68, y1 = 1.78;
    drawAxes(d0, d1, y0, y1, 't', 'h');
    plot((t) => Math.exp(t), d0, d1, y0, y1, INK.true, 2.1, [4, 3]);
    plot((t) => 1 + t, d0, d1, y0, y1, INK.p1, 1.8);
    plot((t) => taylorE(t, Math.min(nDeg, 3), c2, c3), d0, d1, y0, y1, INK.p2, 2.2);
    pinDot(mapX(0, d0, d1), mapY(1, y0, y1), INK.p0, '(0,1)', -34, -6);
    const tp = clamp(drawT, -0.3, 0.52);
    pinDot(mapX(tp, d0, d1), mapY(Math.exp(tp), y0, y1), INK.true, '');
    pinDot(mapX(tp, d0, d1), mapY(1 + tp, y0, y1), INK.p1, '');
    foot = renderTex(`t=${tp.toFixed(2)}\\;\\cdot\\;P_1=${(1 + tp).toFixed(2)}\\;\\cdot\\;e^t=${Math.exp(tp).toFixed(2)}\\;\\cdot\\;\\Delta=${Math.abs(Math.exp(tp) - (1 + tp)).toFixed(3)}`);
  } else if (kind === 'deriv') {
    const d0 = -0.95, d1 = 1.32, y0 = -0.2, y1 = 3.6;
    drawAxes(d0, d1, y0, y1, 't', 'speed');
    plot((t) => Math.exp(t), d0, d1, y0, y1, INK.true, 2.1);
    const ok = Math.abs(c2 - 0.5) < 0.035;
    plot((t) => 1 + 2 * c2 * t, d0, d1, y0, y1, ok ? INK.p2 : INK.err, 2.3);
    pinDot(mapX(0, d0, d1), mapY(1, y0, y1), INK.p0, 'pin (0,1)', -52, -4);
    foot = renderTex(`\\text{Pin }(0,1)\\;\\cdot\\;2c_2=${(2 * c2).toFixed(2)}\\;${ok ? '\\textcolor{#265c48}{\\checkmark\\;\\text{match!}}' : '\\text{(target }1.00\\text{)}'}`);
  } else if (kind === 'area') {
    const d0 = -0.1, d1 = 1.48, y0 = -0.1, y1 = 1.55;
    drawAxes(d0, d1, y0, y1, 't', 'v = at');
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
    pinDot(mapX(1.2, d0, d1), mapY(1.2, y0, y1), INK.p0, '(t, at)', -44, -7);
    foot = renderTex(`\\text{Area} = \\tfrac{1}{2} t (at) = \\tfrac{1}{2}at^2 \\quad (c_2 = \\tfrac{1}{2})`);
  } else if (kind === 'd2') {
    const d0 = -0.95, d1 = 1.32, y0 = -0.2, y1 = 3.6;
    drawAxes(d0, d1, y0, y1, 't', 'accel');
    plot((t) => Math.exp(t), d0, d1, y0, y1, INK.true, 2.1);
    const ok = Math.abs(c3 - 1 / 6) < 0.025;
    plot((t) => 1 + 6 * c3 * t, d0, d1, y0, y1, ok ? INK.p3 : INK.err, 2.3);
    pinDot(mapX(0, d0, d1), mapY(1, y0, y1), INK.p0, 'pin (0,1)', -52, -4);
    foot = renderTex(`\\text{Pin }(0,1)\\;\\cdot\\;6c_3=${(6 * c3).toFixed(2)}\\;${ok ? '\\textcolor{#1a5663}{\\checkmark\\;3!=6\\;\\text{lock!}}' : '\\text{(target }1.00\\text{)}'}`);
  } else if (kind === 'cosrem') {
    const d0 = -3.0, d1 = 3.0, y0 = -2.1, y1 = 1.6;
    drawAxes(d0, d1, y0, y1, 'x', 'err');
    plot((t) => Math.cos(t) - taylorCos(t, nDeg, 0), d0, d1, y0, y1, INK.err, 2.1);
    const e2 = Math.abs(Math.cos(2) - taylorCos(2, nDeg, 0));
    pinDot(mapX(2, d0, d1), mapY(Math.cos(2) - taylorCos(2, nDeg, 0), y0, y1), INK.err, '');
    foot = renderTex(`\\text{Even}\\;\\cdot\\;n=${nDeg}\\;\\cdot\\;|\\text{err}(\\pm 2)|=${e2 < 0.001 ? '<0.001' : e2.toFixed(3)}`);
  } else if (kind === 'sinrem') {
    const d0 = -3.0, d1 = 3.0, y0 = -2.1, y1 = 2.1;
    drawAxes(d0, d1, y0, y1, 'x', 'err');
    plot((t) => Math.sin(t) - taylorSin(t, nDeg), d0, d1, y0, y1, INK.err, 2.1);
    const e15 = Math.abs(Math.sin(1.5) - taylorSin(1.5, nDeg));
    pinDot(mapX(1.5, d0, d1), mapY(Math.sin(1.5) - taylorSin(1.5, nDeg), y0, y1), INK.err, '');
    foot = renderTex(`\\text{Odd}\\;\\cdot\\;n=${nDeg}\\;\\cdot\\;|\\text{err}(1.5)|=${e15 < 0.001 ? '<0.001' : e15.toFixed(3)}`);
  } else if (kind === 'disk') {
    const d0 = -2.2, d1 = 2.2, y0 = -1.35, y1 = 1.35;
    drawAxes(d0, d1, y0, y1, 'Re z', 'Im z');
    const cx = mapX(0, d0, d1), cy = mapY(0, y0, y1);
    const rx = mapX(1, d0, d1) - cx, ry = cy - mapY(1, y0, y1);
    ctx.fillStyle = 'rgba(38, 92, 72, 0.14)'; ctx.strokeStyle = INK.p2; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    pinDot(mapX(1, d0, d1), cy, INK.err, 'pole +1', 8, -7);
    pinDot(mapX(-1, d0, d1), cy, INK.p0, 'x=−1', -34, -7);
    foot = renderTex(`R=1\\;\\text{hits }+1\\to x=-1\\;\\cdot\\;T_{${nDeg}}(1.2)=${taylorGeom(1.2, nDeg).toFixed(1)}`);
  } else {
    const d0 = -0.6, d1 = 1.58, y0 = -0.15, y1 = 2.0;
    drawAxes(d0, d1, y0, y1, 't', 'error');
    plot((t) => Math.exp(t) - taylorE(t, nDeg), d0, d1, y0, y1, INK.err, 2.1);
    const err = Math.abs(Math.exp(1.5) - taylorE(1.5, nDeg));
    pinDot(mapX(1.5, d0, d1), mapY(Math.min(1.9, Math.max(-0.1, Math.exp(1.5) - taylorE(1.5, nDeg))), y0, y1), INK.err, '');
    foot = renderTex(`O(t^{${nDeg + 1}})\\;\\cdot\\;|R_{${nDeg}}(1.5)|=${err < 0.001 ? '<0.001' : err.toFixed(3)}`);
  }
  insetFootEl.innerHTML = foot;
}

export { linkedInsetEl, drawProofPlate };
