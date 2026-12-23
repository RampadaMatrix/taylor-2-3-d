import * as THREE from 'three';
import { clamp } from './config.js';
import { camera } from './world.js';
import { state, setHoverPiece } from './state.js';

// ============================================================================
// 5. PROJECTED 3D LABELS (Strictly Anchored to Live THREE.Vector3 Positions!)
// ============================================================================
const labelLayer = document.getElementById('label-layer');
const labelPool = new Map();
const labelState = new Map();
const _projVec = new THREE.Vector3();
function beginLabels() {
  for (const el of labelPool.values()) el.dataset.used = '0';
}
function putLabel(id, worldPos, html, cls = '', accent = '', piece = '', ox = 0, oy = 0, alpha = 1, isFocus = false) {
  if (alpha <= 0.03) return;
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
  if (isFocus && !state.hoverPiece) el.classList.add('is-focus');
  if (accent) el.style.setProperty('--lbl-c', accent);
  el.dataset.piece = piece || '';
  el.dataset.used = '1';
  if (el.innerHTML !== html) el.innerHTML = html;
  labelState.set(id, {
    x: worldPos.x,
    y: worldPos.y,
    z: worldPos.z,
    ox,
    oy,
    alpha,
    pinned: el.classList.contains('is-tick') || el.classList.contains('is-axis'),
  });
}
function endLabels() {
  // Project all queued labels using the FINAL current-frame camera matrix,
  // then run the 4-pass 2D anti-overlap solver across ALL visible pills & ticks!
  const active = [];
  const w = window.innerWidth;
  const h = window.innerHeight;
  for (const [id, el] of labelPool.entries()) {
    if (el.dataset.used === '0') { el.style.display = 'none'; el.style.opacity = '0'; continue; }
    const st = labelState.get(id);
    if (!st) { el.style.display = 'none'; el.style.opacity = '0'; continue; }
    _projVec.set(st.x, st.y, st.z).project(camera);
    if (_projVec.z > 1 || _projVec.z < -1) { el.style.display = 'none'; el.style.opacity = '0'; continue; }
    const x = (_projVec.x * 0.5 + 0.5) * w + st.ox;
    const y = (-_projVec.y * 0.5 + 0.5) * h + st.oy;
    if (x < -80 || x > w + 80 || y < -40 || y > h + 40) { el.style.display = 'none'; el.style.opacity = '0'; continue; }
    el.style.display = '';
    el.style.opacity = String(st.alpha > 0.16 ? clamp(st.alpha * 2.2, 0, 1) : clamp(st.alpha, 0, 1));
    active.push({ id, el, pinned: st.pinned, x, y, w: el.offsetWidth || 84, h: el.offsetHeight || 24 });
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
    item.el.style.transform = `translate(${item.x.toFixed(1)}px, ${item.y.toFixed(1)}px) translate(-50%, -50%)`;
    const st = labelState.get(item.id);
    if (st) st.rect = { left: item.x - item.w * 0.5, right: item.x + item.w * 0.5, top: item.y - item.h * 0.5, bottom: item.y + item.h * 0.5, cx: item.x, cy: item.y };
  }
}
function getLabelRect(id) {
  const el = labelPool.get(id);
  if (!el || el.dataset.used === '0' || el.style.display === 'none') return null;
  const st = labelState.get(id);
  return st?.rect || null;
}

export { beginLabels, putLabel, endLabels, getLabelRect };
