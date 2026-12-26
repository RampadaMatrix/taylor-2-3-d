import * as THREE from 'three';
import { clamp } from './config.js';
import { camera } from './world.js';
import { state, getFocusPiece, setHoverPiece, togglePinPiece } from './state.js';
import type { LabelRect, PieceId } from './types.js';

// ============================================================================
// 5. PROJECTED 3D LABELS (Borderless Editorial Halo Type + Hairline SVG Leaders)
// ============================================================================
const labelLayer = document.getElementById('label-layer')!;
const leaderLayer = document.getElementById('leader-layer');
const SVG_NS = 'http://www.w3.org/2000/svg';

interface PooledLabelEl extends HTMLDivElement {
  _cls?: string;
  _accent?: string;
  _html?: string;
  _op?: string;
  _w?: number;
  _h?: number;
  _sizeDirty?: boolean;
}

interface LabelEntryState {
  x: number;
  y: number;
  z: number;
  ox: number;
  oy: number;
  alpha: number;
  accent: string;
  piece: string;
  isFocus: boolean;
  pinned: boolean;
  wantsLeader: boolean;
  rect?: LabelRect;
}

interface LeaderPair {
  line: SVGPathElement;
  ring: SVGCircleElement;
  dot: SVGCircleElement;
}

interface ActiveLabelItem {
  id: string;
  el: PooledLabelEl;
  st: LabelEntryState;
  op: number;
  ax: number;
  ay: number;
  pinned: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
}

const labelPool = new Map<string, PooledLabelEl>();
const labelState = new Map<string, LabelEntryState>();
const smoothPos = new Map<string, { x: number; y: number }>();
const leaderPool = new Map<string, LeaderPair>();
const _projVec = new THREE.Vector3();

// Map textbook dark inks (for warm paper / coastal sky) -> luminous space twins
const SPACE_COLOR_MAP = new Map<string, string>([
  ['#1e4b85', '#92c0f0'],
  ['#7d5a1c', '#e6c57a'],
  ['#573a78', '#cdb5ea'],
  ['#265c48', '#8ecfb4'],
  ['#1a5663', '#8ad0dc'],
  ['#8b3626', '#eba08e'],
  ['#b05421', '#f0aa72'],
  ['#c4642f', '#f0aa72'],
  ['#1b5e46', '#8ecfb4'],
  ['#141c24', '#edf3fa'],
]);

function adaptColorForSpace(hex: string, inSpace: boolean): string {
  if (!inSpace || !hex) return hex;
  return SPACE_COLOR_MAP.get(hex.toLowerCase()) || hex;
}

function adaptHtmlForSpace(html: string, inSpace: boolean): string {
  if (!inSpace || !html) return html;
  return html.replace(/color\s*:\s*(#[0-9a-fA-F]{6})/gi, (_m, c: string) => {
    const hi = SPACE_COLOR_MAP.get(c.toLowerCase());
    return hi ? `color:${hi}` : _m;
  });
}

function getOrCreateLeader(id: string): LeaderPair | undefined {
  let pair = leaderPool.get(id);
  if (!pair && leaderLayer) {
    const line = document.createElementNS(SVG_NS, 'path');
    line.setAttribute('class', 'ldr-line');
    const ring = document.createElementNS(SVG_NS, 'circle');
    ring.setAttribute('class', 'ldr-ring');
    ring.setAttribute('r', '5.0');
    const dot = document.createElementNS(SVG_NS, 'circle');
    dot.setAttribute('class', 'ldr-dot');
    dot.setAttribute('r', '2.4');
    leaderLayer.appendChild(line);
    leaderLayer.appendChild(ring);
    leaderLayer.appendChild(dot);
    pair = { line, ring, dot };
    leaderPool.set(id, pair);
  }
  return pair;
}

function beginLabels(): void {
  for (const el of labelPool.values()) el.dataset.used = '0';
  for (const pair of leaderPool.values()) {
    pair.line.style.display = 'none';
    pair.ring.style.display = 'none';
    pair.dot.style.display = 'none';
  }
}

function putLabel(
  id: string,
  worldPos: THREE.Vector3,
  html: string,
  cls = '',
  accent = '',
  piece: PieceId | '' = '',
  ox = 0,
  oy = 0,
  alpha = 1,
  isFocus = false
): void {
  if (alpha <= 0.03) return;
  const inSpace = document.body.classList.contains('in-space');
  let el = labelPool.get(id);
  if (!el) {
    el = document.createElement('div') as PooledLabelEl;
    el.className = 'lbl-3d';
    labelLayer.appendChild(el);
    labelPool.set(id, el);
    el.addEventListener('pointerenter', () => {
      const p = el!.dataset.piece as PieceId | '';
      if (p) setHoverPiece(p);
    });
    el.addEventListener('pointerleave', () => {
      const p = el!.dataset.piece as PieceId | '';
      if (p && state.hoverPiece === p) setHoverPiece(null);
    });
    el.addEventListener('click', (e) => {
      const p = el!.dataset.piece as PieceId | '';
      if (!p) return;
      e.stopPropagation();
      togglePinPiece(p);
    });
  }
  const hasDot = Boolean(accent) && !cls.includes('is-axis') && !cls.includes('is-tick') && !cls.includes('is-mystery');
  const focusPiece = getFocusPiece();
  const nextCls = `lbl-3d ${cls} ${piece ? 'is-hoverable' : ''} ${hasDot ? '' : 'no-dot'}${focusPiece && piece && focusPiece !== piece ? ' is-dim' : ''}${focusPiece && piece && focusPiece === piece ? ' is-lit' : ''}${state.pinnedPiece && piece && state.pinnedPiece === piece ? ' is-pinned' : ''}${isFocus && !focusPiece ? ' is-focus' : ''}`;
  if (el._cls !== nextCls) {
    el._cls = nextCls;
    const hadLeader = el.classList.contains('has-leader');
    el.className = nextCls;
    if (hadLeader) el.classList.add('has-leader');
    el._sizeDirty = true;
  }
  const displayAccent = adaptColorForSpace(accent, inSpace);
  if (el._accent !== displayAccent) {
    el._accent = displayAccent;
    if (displayAccent) el.style.setProperty('--lbl-c', displayAccent);
    else el.style.removeProperty('--lbl-c');
  }
  el.dataset.piece = piece || '';
  el.dataset.used = '1';

  const finalHtml = adaptHtmlForSpace(html, inSpace);
  if (el._html !== finalHtml) {
    el._html = finalHtml;
    el.innerHTML = finalHtml;
    el._sizeDirty = true;
  }

  const isPinned = el.classList.contains('is-tick') || el.classList.contains('is-axis');
  const isMystery = el.classList.contains('is-mystery');
  labelState.set(id, {
    x: worldPos.x,
    y: worldPos.y,
    z: worldPos.z,
    ox,
    oy,
    alpha,
    accent: displayAccent || (inSpace ? '#cbdcf0' : '#3a4c5e'),
    piece: piece || '',
    isFocus,
    pinned: isPinned,
    wantsLeader: !isPinned && !isMystery && Math.hypot(ox, oy) >= 18,
  });
}

function endLabels(): void {
  const active: ActiveLabelItem[] = [];
  const w = window.innerWidth;
  const h = window.innerHeight;
  const inSpace = document.body.classList.contains('in-space');

  for (const [id, el] of labelPool.entries()) {
    if (el.dataset.used === '0') {
      el.style.display = 'none';
      el.style.opacity = '0';
      smoothPos.delete(id);
      continue;
    }
    const st = labelState.get(id);
    if (!st) {
      el.style.display = 'none';
      el.style.opacity = '0';
      continue;
    }
    _projVec.set(st.x, st.y, st.z).project(camera);
    if (_projVec.z > 1 || _projVec.z < -1) {
      el.style.display = 'none';
      el.style.opacity = '0';
      continue;
    }
    const ax = (_projVec.x * 0.5 + 0.5) * w;
    const ay = (-_projVec.y * 0.5 + 0.5) * h;
    let tx = ax + st.ox;
    let ty = ay + st.oy;
    if (tx < -120 || tx > w + 120 || ty < -60 || ty > h + 60) {
      el.style.display = 'none';
      el.style.opacity = '0';
      continue;
    }
    el.style.display = '';
    const op = st.alpha > 0.16 ? clamp(st.alpha * 2.2, 0, 1) : clamp(st.alpha, 0, 1);
    const opStr = op.toFixed(2);
    if (el._op !== opStr) { el._op = opStr; el.style.opacity = opStr; }
    if (el._sizeDirty || !el._w) {
      el._w = el.offsetWidth || 72;
      el._h = el.offsetHeight || 22;
      el._sizeDirty = false;
    }
    // Enforce outer-edge clearance so wide drafting plates NEVER straddle their anchor dot or axis pole
    if (st.wantsLeader) {
      const edgeGap = 28;
      if (st.ox <= -20) {
        tx = Math.min(tx, ax - el._w * 0.5 - edgeGap);
      } else if (st.ox >= 20) {
        tx = Math.max(tx, ax + el._w * 0.5 + edgeGap);
      }
      tx = clamp(tx, 14 + el._w * 0.5, w - 14 - el._w * 0.5);
      ty = clamp(ty, 64 + (el._h ?? 22) * 0.5, h - 72 - (el._h ?? 22) * 0.5);
    }
    active.push({
      id,
      el,
      st,
      op,
      ax,
      ay,
      pinned: st.pinned,
      x: tx,
      y: ty,
      w: el._w,
      h: el._h ?? 22,
    });
  }

  // Sort top-to-bottom and resolve vertical overlap cleanly with generous breathing room
  active.sort((a, b) => a.y - b.y);
  for (let pass = 0; pass < 5; pass++) {
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const A = active[i], B = active[j];
        if (A.pinned && B.pinned) continue;
        const dx = Math.abs(A.x - B.x);
        const minX = (A.w + B.w) * 0.5 + 12;
        const dy = B.y - A.y;
        const minY = (A.h + B.h) * 0.5 + (A.pinned || B.pinned ? 7 : 9);
        if (dx < minX && Math.abs(dy) < minY) {
          const push = minY - dy;
          if (A.pinned) B.y += push;
          else if (B.pinned) A.y -= push;
          else {
            A.y -= push * 0.5;
            B.y += push * 0.5;
          }
        }
      }
    }
  }

  for (const item of active) {
    // Gentle exponential smoothing on displaced callouts so orbiting feels buttery
    let fx = item.x;
    let fy = item.y;
    const prev = smoothPos.get(item.id);
    if (prev && !item.pinned && Math.hypot(item.x - prev.x, item.y - prev.y) < 120) {
      fx = prev.x + (item.x - prev.x) * 0.34;
      fy = prev.y + (item.y - prev.y) * 0.34;
    }
    smoothPos.set(item.id, { x: fx, y: fy });

    item.el.style.transform = `translate(${fx.toFixed(1)}px, ${fy.toFixed(1)}px) translate(-50%, -50%)`;
    const left = fx - item.w * 0.5;
    const right = fx + item.w * 0.5;
    const top = fy - item.h * 0.5;
    const bottom = fy + item.h * 0.5;
    item.st.rect = { left, right, top, bottom, cx: fx, cy: fy };

    // Architectural drafting leader: anchor target reticle -> 45° chamfer -> short horizontal shoulder -> plate edge
    const isRight = fx >= item.ax;
    const ex = isRight ? left : right;
    const ey = fy;
    const edgeDist = Math.hypot(ex - item.ax, ey - item.ay);
    const spanX = ex - item.ax;
    const clearEnough = isRight ? spanX >= 8 : spanX <= -8;
    const showLeader = Boolean(item.st.wantsLeader && leaderLayer && clearEnough && edgeDist < 360);
    if (item.el.classList.contains('has-leader') !== showLeader) {
      item.el.classList.toggle('has-leader', showLeader);
      item.el._sizeDirty = true;
    }
    if (showLeader) {
      const pair = getOrCreateLeader(item.id);
      if (!pair) continue;
      const shoulderDir = isRight ? -1 : 1;
      const shoulderLen = Math.min(11, Math.abs(spanX) * 0.45);
      const sx = ex + shoulderDir * shoulderLen;
      const dPath = Math.abs(ey - item.ay) > 4
        ? `M ${ex.toFixed(1)} ${ey.toFixed(1)} L ${sx.toFixed(1)} ${ey.toFixed(1)} L ${item.ax.toFixed(1)} ${item.ay.toFixed(1)}`
        : `M ${ex.toFixed(1)} ${ey.toFixed(1)} L ${item.ax.toFixed(1)} ${item.ay.toFixed(1)}`;

      const focusPiece = getFocusPiece();
      const isDim = focusPiece && item.st.piece && focusPiece !== item.st.piece;
      const isHot = (focusPiece && item.st.piece === focusPiece) || (item.st.isFocus && !focusPiece);
      const strokeOp = isDim ? 0.16 : isHot ? 0.92 : (inSpace ? 0.72 : 0.62);

      pair.line.setAttribute('d', dPath);
      pair.line.setAttribute('stroke', item.st.accent);
      pair.line.setAttribute('stroke-width', isHot ? '1.3' : '1.0');
      pair.line.style.opacity = (strokeOp * item.op).toFixed(3);
      pair.line.style.display = '';

      pair.ring.setAttribute('cx', item.ax.toFixed(1));
      pair.ring.setAttribute('cy', item.ay.toFixed(1));
      pair.ring.setAttribute('r', isHot ? '6.2' : '4.8');
      pair.ring.setAttribute('stroke', item.st.accent);
      pair.ring.style.opacity = ((isDim ? 0.18 : isHot ? 0.72 : 0.48) * item.op).toFixed(3);
      pair.ring.style.display = '';

      pair.dot.setAttribute('cx', item.ax.toFixed(1));
      pair.dot.setAttribute('cy', item.ay.toFixed(1));
      pair.dot.setAttribute('r', isHot ? '2.9' : '2.2');
      pair.dot.setAttribute('fill', item.st.accent);
      pair.dot.style.opacity = ((isDim ? 0.28 : 0.96) * item.op).toFixed(3);
      pair.dot.style.display = '';
    }
  }
}

function getLabelRect(id: string): LabelRect | null {
  const el = labelPool.get(id);
  if (!el || el.dataset.used === '0' || el.style.display === 'none') return null;
  const st = labelState.get(id);
  return st?.rect || null;
}

export { beginLabels, putLabel, endLabels, getLabelRect };
