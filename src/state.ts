import * as THREE from 'three';
import { CAMS, INK } from './config.js';
import { resolveFocusPiece } from './director.js';
import type { AppState, LabelLens, PieceId, RuntimeState } from './types.js';

export const state: AppState = {
  mode: 'lesson', playing: true, elapsed: 0, lastIdx: -1, lastPhrase: -1,
  whyOpen: false, hoverPiece: null, pinnedPiece: null, hoverAnchor: null, activeWhatIf: null,
  lessonC2: 0.20, lessonDegN: 3, lessonGeomN: 4,
  overrideT: null, overrideC2: null, overrideC3: null, overrideDegN: null, pausedByUser: false,
  trayMode: 'auto', trayHidden: false, trayPos: null,
  expCurve: 'exp', expN: 3,
  camPos: new THREE.Vector3(...CAMS.pad.pos),
  camLook: new THREE.Vector3(...CAMS.pad.target),
  camLerp: false,
  snapCam: false,
  snapSpace: false,
  followTeacher: true,
  // Example 1/3
  exTask: 0, exDeg: 0, exReveal: false, cosA: 0, geomN: 3,
  // Exercise 1/4
  taskIdx: 0, c2: 0.15, c3: 0.33, cosC2: 0.25, sinTheta: 0.65,
  exMsg: '', exOk: false, exDone: [false, false, false, false],
  // Pure visual study helpers
  showBounds: false,
  zoomMag: 1,
  soundOn: false,
  narrateOn: false,
  labelLens: ((): LabelLens => {
    try {
      const v = window.localStorage?.getItem('taylor-label-lens');
      return v === 'words' || v === 'math' || v === 'auto' ? v : 'auto';
    } catch {
      return 'auto';
    }
  })(),
};

export const runtime: RuntimeState = {
  lastEvSnap: { drawT: 0.25, c2: 0.5, c3: 1 / 6, ghostN: 3, altN: 4, altA: 0, plate: null },
  anchorPts: {},
  activeAnchorKey: 'rocket',
  activeAnchorInk: INK.true,
  lastReadoutHtml: '',
  scrub: false,
  dragCue: null,
  sliderCue: null,
  insetHoverPiece: null,
  onFocusChange: null,
  onPinChange: null,
};

const texCache = new Map<string, string>();
function renderTex(tex: string, fallback = ''): string {
  if (!window.katex) {
    return fallback || tex.replace(/\\[a-zA-Z]+(\{[^}]*\})?/g, '').replace(/[{}]/g, '');
  }
  const hit = texCache.get(tex);
  if (hit !== undefined) return hit;
  try {
    const html = window.katex.renderToString(tex, { throwOnError: false, displayMode: false });
    if (texCache.size > 500) texCache.clear();
    texCache.set(tex, html);
    return html;
  } catch {
    return fallback || tex;
  }
}

function getFocusPiece(): PieceId | null {
  const now = typeof performance !== 'undefined' ? performance.now() : 0;
  if (runtime.sliderCue && runtime.sliderCue.until > now && !state.hoverPiece && !state.pinnedPiece) {
    return runtime.sliderCue.piece;
  }
  return resolveFocusPiece({ hoverPiece: state.hoverPiece, pinnedPiece: state.pinnedPiece });
}

function syncCrossHighlight(): void {
  if (typeof document === 'undefined') return;
  const focus = getFocusPiece();
  const pinned = state.pinnedPiece;
  const nodes = document.querySelectorAll<HTMLElement>(
    '.ph-seg[data-piece], .tr-tok[data-piece], .math-row[data-piece], .eq-term[data-piece], .inset-leg-item[data-piece]'
  );
  for (const el of nodes) {
    const p = el.dataset.piece;
    if (!p) continue;
    const isHit = Boolean(focus && p === focus);
    const isDim = Boolean(focus && p !== focus);
    el.classList.toggle('is-lit', isHit);
    el.classList.toggle('is-dim', isDim);
    el.classList.toggle('is-pinned', Boolean(pinned && p === pinned));
  }
  const insetEl = document.getElementById('linked-inset');
  if (insetEl) {
    const hasMatch = Boolean(focus && insetEl.querySelector(`.inset-leg-item[data-piece="${focus}"]`));
    const phraseInset = state.hoverAnchor === 'inset';
    insetEl.classList.toggle('is-lit', hasMatch || phraseInset);
  }
}

function setHoverPiece(piece: PieceId | null | undefined): void {
  const next = piece || null;
  if (state.hoverPiece === next) return;
  state.hoverPiece = next;
  syncCrossHighlight();
  if (typeof runtime.onFocusChange === 'function') runtime.onFocusChange(getFocusPiece());
}

function togglePinPiece(piece: PieceId | null | undefined): void {
  const target = piece || null;
  if (!target) return;
  state.pinnedPiece = state.pinnedPiece === target ? null : target;
  syncCrossHighlight();
  if (typeof runtime.onPinChange === 'function') runtime.onPinChange(state.pinnedPiece);
  if (typeof runtime.onFocusChange === 'function') runtime.onFocusChange(getFocusPiece());
}

function clearPin(): void {
  if (!state.pinnedPiece && !state.hoverPiece) return;
  state.pinnedPiece = null;
  state.hoverPiece = null;
  syncCrossHighlight();
  if (typeof runtime.onPinChange === 'function') runtime.onPinChange(null);
  if (typeof runtime.onFocusChange === 'function') runtime.onFocusChange(null);
}

function bindCrossHover(root: ParentNode | null | undefined): void {
  if (!root) return;
  root.querySelectorAll<HTMLElement>('[data-piece]').forEach((el) => {
    const piece = el.dataset.piece as PieceId | undefined;
    if (!piece || el.dataset.xhBound === '1') return;
    el.dataset.xhBound = '1';
    el.addEventListener('pointerenter', () => setHoverPiece(piece));
    el.addEventListener('pointerleave', () => {
      if (state.hoverPiece === piece) setHoverPiece(null);
    });
    el.addEventListener('click', (e) => {
      // Allow interactive buttons/sliders to keep their own behavior unless it's a math/label token
      if (el.tagName === 'BUTTON' || el.tagName === 'INPUT') return;
      e.stopPropagation();
      togglePinPiece(piece);
    });
  });
  syncCrossHighlight();
}

export {
  renderTex, getFocusPiece, syncCrossHighlight,
  setHoverPiece, togglePinPiece, clearPin, bindCrossHover,
};
