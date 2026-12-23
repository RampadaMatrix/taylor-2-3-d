import { clamp } from './config.js';
import { camera } from './world.js';
import { state, setHoverPiece } from './state.js';

// ============================================================================
// 5. PROJECTED 3D LABELS (Strictly Anchored to Live THREE.Vector3 Positions!)
// ============================================================================
const labelLayer = document.getElementById('label-layer');
const labelPool = new Map();
function beginLabels() {
  for (const el of labelPool.values()) el.dataset.used = '0';
}
function putLabel(id, worldPos, html, cls = '', accent = '', piece = '', ox = 0, oy = 0, alpha = 1) {
  if (alpha <= 0.03) return;
  const v = worldPos.clone().project(camera);
  if (v.z > 1 || v.z < -1) return;
  const x = (v.x * 0.5 + 0.5) * window.innerWidth + ox;
  const y = (-v.y * 0.5 + 0.5) * window.innerHeight + oy;
  if (x < -80 || x > window.innerWidth + 80 || y < -40 || y > window.innerHeight + 40) return;
  let el = labelPool.get(id);
  if (!el) {
    el = document.createElement('div');
    el.className = 'lbl-3d';
    labelLayer.appendChild(el);
    labelPool.set(id, el);
    el.addEventListener('pointerenter', () => { if (el.dataset.piece) setHoverPiece(el.dataset.piece); });
    el.addEventListener('pointerleave', () => { if (el.dataset.piece) setHoverPiece(null); });
  }
  el.className = `lbl-3d ${cls} ${piece ? 'is-hoverable' : ''}`;
  if (state.hoverPiece && piece && state.hoverPiece !== piece) el.classList.add('is-dim');
  if (state.hoverPiece && piece && state.hoverPiece === piece) el.classList.add('is-lit');
  if (accent) el.style.setProperty('--lbl-c', accent);
  el.dataset.piece = piece || '';
  el.dataset.used = '1';
  if (el.innerHTML !== html) el.innerHTML = html;
  el.style.display = '';
  el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
  el.style.opacity = String(alpha > 0.16 ? clamp(alpha * 2.2, 0, 1) : clamp(alpha, 0, 1));
}
function endLabels() {
  // 4-pass 2D anti-overlap solver across ALL visible pills AND tick/axis guards!
  const active = [];
  for (const el of labelPool.values()) {
    if (el.dataset.used === '0') { el.style.display = 'none'; el.style.opacity = '0'; continue; }
    const m = el.style.transform.match(/translate\(([-\d.]+)px,\s*([-\d.]+)px\)/);
    if (!m) continue;
    const pinned = el.classList.contains('is-tick') || el.classList.contains('is-axis');
    active.push({ el, pinned, x: parseFloat(m[1]), y: parseFloat(m[2]), w: el.offsetWidth || 84, h: el.offsetHeight || 24 });
  }
  active.sort((a, b) => a.y - b.y);
  for (let pass = 0; pass < 4; pass++) {
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const A = active[i], B = active[j];
        if (A.pinned && B.pinned) continue;
        const dx = Math.abs(A.x - B.x), minX = (A.w + B.w) * 0.5 + 8;
        const dy = B.y - A.y, minY = (A.h + B.h) * 0.5 + 6;
        if (dx < minX && Math.abs(dy) < minY) {
          const push = minY - dy;
          if (A.pinned) B.y += push;
          else if (B.pinned) A.y -= push;
          else { A.y -= push * 0.5; B.y += push * 0.5; }
        }
      }
    }
  }
  for (const item of active) {
    if (item.pinned) continue;
    item.el.style.transform = `translate(${item.x.toFixed(1)}px, ${item.y.toFixed(1)}px) translate(-50%, -50%)`;
  }
}

export { beginLabels, putLabel, endLabels };
