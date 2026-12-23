import * as THREE from 'three';
import { CAMS, INK } from './config.js';

export const state = {
  mode: 'lesson', playing: true, elapsed: 0, lastIdx: -1, lastPhrase: -1,
  whyOpen: false, hoverPiece: null, hoverAnchor: null, activeWhatIf: null,
  lessonC2: 0.20, lessonDegN: 3, lessonGeomN: 4,
  overrideT: null, overrideC2: null, overrideC3: null, overrideDegN: null, pausedByUser: false,
  trayMode: 'auto', trayHidden: false, trayPos: null,
  expCurve: 'exp', expN: 3,
  camPos: new THREE.Vector3(...CAMS.pad.pos),
  camLook: new THREE.Vector3(...CAMS.pad.target),
  camLerp: false,
  snapCam: false,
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
  labelLens: (() => {
    try {
      const v = window.localStorage?.getItem('taylor-label-lens');
      return v === 'words' || v === 'math' || v === 'auto' ? v : 'auto';
    } catch (_) { return 'auto'; }
  })(),
};

export const runtime = {
  lastEvSnap: { drawT: 0.25, c2: 0.5, c3: 1 / 6, ghostN: 3, altN: 4, altA: 0, plate: null },
  anchorPts: {},
  activeAnchorKey: 'rocket',
  activeAnchorInk: INK.true,
  lastReadoutHtml: '',
  scrub: false,
};

const texCache = new Map();
function renderTex(tex, fallback = '') {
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
  } catch (_) {
    return fallback || tex;
  }
}

function setHoverPiece(piece) {
  state.hoverPiece = piece;
}
function bindCrossHover(root) {
  root.querySelectorAll('[data-piece]').forEach((el) => {
    el.addEventListener('pointerenter', () => setHoverPiece(el.dataset.piece));
    el.addEventListener('pointerleave', () => setHoverPiece(null));
  });
}

export { renderTex, setHoverPiece, bindCrossHover };
