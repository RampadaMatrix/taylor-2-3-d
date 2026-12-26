import * as THREE from 'three';
import {
  COLORS, HEX, PAD_X, PAD_Z, CLOUD_BASE_Y, CLOUD_FADE_SPAN, H_END, M_SX, M_SY, M_END,
  clamp, lerp, easeIO, easeOut, launchPos, launchTan, mathToWorld,
  taylorE, taylorEDeriv, taylorCos, taylorGeom, taylorSin, fmtTime,
} from './config.js';
import {
  computeAtmosphereState, computePlumeState, computeRocketScale,
  computeNozzleGimbal, computeIgnitionShake, computeSmokeParticle, shouldUseTransparent,
} from './physics.js';
import { computePieceWeights, computeCameraGoal } from './director.js';
import { getPhraseState } from './choreography.js';
import { SCENES, TOTAL_DUR } from './curriculum.js';
import { state, runtime, renderTex, getFocusPiece, setHoverPiece, togglePinPiece, clearPin } from './state.js';
import {
  isSoftwareGl, renderFrame, afterDraw,
  renderer, scene, camera, controls,
  hemiLight, keyLight, rimLight, plumeLight,
  skyMat, starMat, limbMat, waterMat, ridgeMats,
  padGroup, holdArms, cloudSprites,
  rocket, rocketBodyMat, rocketTrimMat, rocketRedMat, plumePivot, plumeGroup, plumeMat, rcsPuffs,
  ghostRocket, ghostBodyMat,
  padSteam, smokeTrail,
} from './world.js';
import {
  Z_MATH, CURVE_T_MIN, CURVE_T_MAX,
  mathRig, updateTubeGeo, setTubeRange,
  updateLaunchTrace, axesGroup, gridMinorMat, gridMajorMat,
  tAxisMat, hTickMat, hConeMat, hShaftMat, dropMat,
  hAxisTop, hShaft, tShaft, tCone,
  anchorDot, spotGlow, spotGlowMat, flashBead,
  trueDash, p0Tube, p1Tube, p2Tube, p3Tube, ghostTubes,
  pivotBar, pivotRodMat,
  bandP1, bandP2, bandP3, updateRibbonBand,
  slopeTri,
  gapCaliper, gapMat, gapBraceMesh, gapBridgeTop, gapBridgeBot, bridgeMat, guideGeo, guideLine,
  tipTrue, tipP0, tipP1, tipP2, tipP3,
  updateStrobeGuides, updateFutureFog, updatePhysBridge, updateStepBlocks,
  altGroup, altWallMat, altCenterDot, altProbeDot, setAltCurve,
  type DashMesh,
} from './math-rig.js';
import {
  resolveEffectiveStage, formatAnchorSpec, formatAxisSpec,
  formatRocketTipSpec, formatForecastTipSpec, formatAllTipSpec,
  formatGapSpec, formatSlopeLabels, formatErrorBandSpec,
} from './notation.js';
import { computeCurlyBracePoints } from './lab-math.js';
import { playErrorTone } from './audio.js';
import {
  updateSafeCorridor, updateMicroGrid,
  updateLagrangeFunnel, updatePendulumRig,
} from './spatial-lab.js';
import { beginLabels, putLabel, endLabels } from './labels.js';
import { linkedInsetEl, drawProofPlate } from './inset.js';
import {
  setCam, getScene, clearOverrides, updateLiveReadoutOnly, updateTether,
  renderHeroCard, renderDrawers, syncDrawerActiveScene,
  trayProgFill, topScene, scrubFill, scrubDot, timecodeEl, btnPlay,
} from './ui.js';
import type {
  AltMode,
  AnchorKey,
  DragKind,
  EvSnap,
  FullEvalState,
  LabelSpec,
  PendulumMode,
  PieceId,
} from './types.js';

// ============================================================================
// 7. MAIN ANIMATION LOOP (Physically Consistent Atmosphere, Lighting & Motion)
// ============================================================================
let lastC2 = 0.5, lastC3 = 1 / 6;
let lastZoomMag = 1;
let lastBraceSig = '';
let smoothSpace = 0;
let lastGapDeg: number | null = null;
let rcsPulse = 0;
let wasC2Locked = false;
let wasC3Locked = false;
let wasN7Locked = false;
let lastProgStr = '';
let lastScrubStr = '';
let lastTimecodeStr = '';
let lastInSpace: boolean | null = null;
let lastBodyMode = '';
let lastBodySpace = '';
let lastBodyAlt = '';
let snapSpaceOnJump = false;

// Pre-allocated scratch helpers (zero per-frame allocations)
const _upAxis = new THREE.Vector3(0, 1, 0);
const _tmpTan = new THREE.Vector3();
const _tmpVec = new THREE.Vector3();
const _fogDayCol = new THREE.Color().setRGB(0.79, 0.85, 0.89, THREE.SRGBColorSpace);
const _fogSpaceCol = new THREE.Color().setRGB(0.135, 0.215, 0.315, THREE.SRGBColorSpace);
const _inkDark = new THREE.Color(0x1b2733);
const _inkLight = new THREE.Color(0xf1f6fb);
const _ridgeDayCol = new THREE.Color(0xffffff);
const _ridgeSpaceCol = new THREE.Color(0x283e54);
const _curveDayTrue = new THREE.Color(COLORS.true);
const _curveDayP0 = new THREE.Color(COLORS.p0);
const _curveDayP1 = new THREE.Color(COLORS.p1);
const _curveDayP2 = new THREE.Color(COLORS.p2);
const _curveDayP3 = new THREE.Color(COLORS.p3);
const _curveDayErr = new THREE.Color(COLORS.err);
const _curveSpaceTrue = new THREE.Color(0x6eaef2);
const _curveSpaceP0 = new THREE.Color(0xe6c373);
const _curveSpaceP1 = new THREE.Color(0xcab0ee);
const _curveSpaceP2 = new THREE.Color(0x78cfa8);
const _curveSpaceP3 = new THREE.Color(0x72c8d8);
const _curveSpaceErr = new THREE.Color(0xea8f7a);
const _smokeCool = new THREE.Color(0xdbe4ee);
const _smokeWarm = new THREE.Color(0xf5d6b0);
const _steamCool = new THREE.Color(0xeef2f6);
const _steamWarm = new THREE.Color(0xfcdab0);
const _p0Col = new THREE.Color(COLORS.p0);
const _p1Col = new THREE.Color(COLORS.p1);
const _camShakeOff = new THREE.Vector3();

const _gridDayMinor = new THREE.Color(0x283848);
const _gridDayMajor = new THREE.Color(0x1f3042);
const _gridSpaceMinor = new THREE.Color(0x527496);
const _gridSpaceMajor = new THREE.Color(0x7aa4c8);
const _camGoalPos = new THREE.Vector3();
const _camGoalLook = new THREE.Vector3();
const _spotTarget = new THREE.Vector3();
const _lastGapAnchor = new THREE.Vector3();
let _lastSpotKey: AnchorKey | null = null;
let _wasSpotVisible = false;

// Crisp 3D camera shutter flash halo at A(0, 1) for Act 1 b02 ("one last clear photo")
const photoFlashGroup = new THREE.Group();
const photoFlashRingMat = new THREE.MeshBasicMaterial({
  color: 0xfff8ea, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false,
});
const photoFlashCoreMat = new THREE.MeshBasicMaterial({
  color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false,
});
const photoFlashRing = new THREE.Mesh(new THREE.RingGeometry(0.68, 0.92, 48), photoFlashRingMat);
const photoFlashCore = new THREE.Mesh(new THREE.CircleGeometry(0.66, 36), photoFlashCoreMat);
photoFlashGroup.add(photoFlashCore, photoFlashRing);
photoFlashGroup.position.copy(mathToWorld(0, 1, Z_MATH + 0.08));
photoFlashGroup.renderOrder = 14;
photoFlashGroup.visible = false;
mathRig.add(photoFlashGroup);

renderDrawers();
renderHeroCard(SCENES[0], 0);
window.addEventListener('load', () => { renderHeroCard(); renderDrawers(); });

let activePiece: PieceId | null = null;
function pieceAlpha(base: number, piece: PieceId): number {
  return computePieceWeights({ activePiece, hoverPiece: getFocusPiece(), piece, base });
}

function setRocketMaterialOpacity(vis: number): void {
  const tr = shouldUseTransparent(vis);
  for (const m of [rocketBodyMat, rocketTrimMat, rocketRedMat]) {
    if (m.transparent !== tr) {
      m.transparent = tr;
      m.depthWrite = !tr;
      m.needsUpdate = true;
    }
    m.opacity = vis;
  }
}

function scheduleNext(): void {
  if (isSoftwareGl) afterDraw(animate);
  else requestAnimationFrame(animate);
}

// ── Direct 3D Raycast Manipulation (grab forecast bead to bend P₂/P₃, or drag t-axis!) ──
const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -PAD_Z);
const _hitPt = new THREE.Vector3();
let _dragKind: DragKind | null = null;
let _downPos: { x: number; y: number } | null = null;
let _lastCanvasHover: PieceId | null = null;

interface MathCoords {
  t: number;
  h: number;
}

function pointerToMath(clientX: number, clientY: number): MathCoords | null {
  const rect = renderer.domElement.getBoundingClientRect();
  _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  _raycaster.setFromCamera(_ndc, camera);
  if (!_raycaster.ray.intersectPlane(_dragPlane, _hitPt)) return null;
  return {
    t: _hitPt.x / M_SX,
    h: (_hitPt.y - (CLOUD_BASE_Y - M_SY)) / M_SY,
  };
}

function hitTestMathCurve(m: MathCoords | null, evS: EvSnap | null): PieceId | null {
  if (!m || !evS || (evS.axesAlpha ?? 0) < 0.4) return null;
  const tNow = evS.drawT ?? 1.5;
  const tLo = Math.min(0, tNow) - 0.08;
  const tHi = Math.max(0, tNow) + 0.08;
  // Check error brace proximity near tTip first
  if (evS.gapDeg !== null && evS.gapDeg !== undefined && (evS.showTrue ?? 0) > 0.35 && Math.abs(tNow) > 0.22) {
    const yT = Math.exp(tNow), yP = taylorE(tNow, evS.gapDeg, evS.c2, evS.c3);
    const side = tNow < 0 ? -1 : 1;
    if (Math.abs(m.t - (tNow + side * 0.08)) < 0.14 && m.h >= Math.min(yT, yP) - 0.12 && m.h <= Math.max(yT, yP) + 0.12) {
      return 'err';
    }
  }
  if (m.t < tLo || m.t > tHi) return null;
  const cands: Array<[PieceId, number]> = [];
  if ((evS.showTrue ?? 0) > 0.4) cands.push(['true', Math.exp(m.t)]);
  if ((evS.showP3 ?? 0) > 0.4) cands.push(['p3', taylorE(m.t, 3, evS.c2, evS.c3)]);
  if ((evS.showP2 ?? 0) > 0.4) cands.push(['p2', taylorE(m.t, 2, evS.c2)]);
  if ((evS.showP1 ?? 0) > 0.4) cands.push(['p1', 1 + m.t]);
  if ((evS.showP0 ?? 0) > 0.4) cands.push(['p0', 1]);
  let best: PieceId | null = null;
  let bestD = 0.16;
  for (const [piece, yVal] of cands) {
    const d = Math.abs(m.h - yVal);
    if (d < bestD) { bestD = d; best = piece; }
  }
  return best;
}

renderer.domElement.addEventListener('pointerdown', (e: PointerEvent) => {
  if (e.button !== 0 || (runtime.lastEvSnap?.plate as string | null) === 'wall') return;
  _downPos = { x: e.clientX, y: e.clientY };
  const evS = runtime.lastEvSnap;
  if (!evS || (evS.axesAlpha ?? 0) < 0.4) return;
  const m = pointerToMath(e.clientX, e.clientY);
  if (!m) return;
  const tNow = evS.drawT ?? 1.5;
  if (Math.abs(tNow) > 0.25 && Math.abs(m.t - tNow) < 0.16) {
    const yP2 = taylorE(tNow, 2, evS.c2 ?? 0.5);
    const yP3 = taylorE(tNow, 3, evS.c2 ?? 0.5, evS.c3 ?? 1 / 6);
    if ((evS.showP3 ?? 0) > 0.4 && Math.abs(m.h - yP3) < 0.26) _dragKind = 'c3';
    else if ((evS.showP2 ?? 0) > 0.4 && Math.abs(m.h - yP2) < 0.26) _dragKind = 'c2';
  }
  if (!_dragKind && Math.abs(m.h) < 0.22 && m.t >= -1.35 && m.t <= 1.55) {
    _dragKind = 't';
  }
  if (_dragKind) {
    controls.enabled = false;
    renderer.domElement.style.cursor = _dragKind === 't' ? 'ew-resize' : 'ns-resize';
    renderer.domElement.setPointerCapture?.(e.pointerId);
  }
});

renderer.domElement.addEventListener('pointermove', (e: PointerEvent) => {
  const m = pointerToMath(e.clientX, e.clientY);
  if (!_dragKind) {
    if ((runtime.lastEvSnap?.plate as string | null) === 'wall') return;
    const hit = hitTestMathCurve(m, runtime.lastEvSnap);
    if (hit !== _lastCanvasHover) {
      _lastCanvasHover = hit;
      renderer.domElement.style.cursor = hit ? 'pointer' : '';
      setHoverPiece(hit);
    }
    return;
  }
  if (!m) return;
  const evS = runtime.lastEvSnap;
  const tNow = evS?.drawT ?? 1.5;
  if (_dragKind === 't') {
    const nt = clamp(m.t, -1.25, 1.5);
    state.overrideT = nt;
    state.playing = false; btnPlay.textContent = '▶';
    runtime.dragCue = { kind: 't', val: nt, until: performance.now() + 950 };
    playErrorTone({ enabled: state.soundOn, error: Math.abs(Math.exp(nt) - taylorE(nt, evS.gapDeg ?? 1, evS.c2, evS.c3)), locked: Math.abs(nt) < 0.08 });
  } else if (_dragKind === 'c2' && Math.abs(tNow) > 0.2) {
    const c2Next = clamp((m.h - 1 - tNow) / (tNow * tNow), -0.2, 1.25);
    if (state.mode === 'exercise') state.c2 = c2Next;
    else { state.lessonC2 = c2Next; state.overrideC2 = c2Next; }
    runtime.dragCue = { kind: 'c2', val: c2Next, until: performance.now() + 950 };
    setHoverPiece('p2');
    const hit = Math.abs(c2Next - 0.5) < 0.03;
    playErrorTone({ enabled: state.soundOn, error: Math.abs(2 * c2Next - 1), locked: hit && !wasC2Locked });
    wasC2Locked = hit;
  } else if (_dragKind === 'c3' && Math.abs(tNow) > 0.2) {
    const c3Next = clamp((m.h - 1 - tNow - (evS.c2 ?? 0.5) * tNow * tNow) / (tNow * tNow * tNow), -0.1, 0.55);
    if (state.mode === 'exercise') state.c3 = c3Next;
    else { state.overrideC3 = c3Next; }
    runtime.dragCue = { kind: 'c3', val: c3Next, until: performance.now() + 950 };
    setHoverPiece('p3');
    const hit = Math.abs(c3Next - 1 / 6) < 0.02;
    playErrorTone({ enabled: state.soundOn, error: Math.abs(6 * c3Next - 1), locked: hit && !wasC3Locked });
    wasC3Locked = hit;
  }
});

renderer.domElement.addEventListener('pointerleave', () => {
  if (_lastCanvasHover) {
    if (state.hoverPiece === _lastCanvasHover) setHoverPiece(null);
    _lastCanvasHover = null;
  }
  if (!_dragKind) renderer.domElement.style.cursor = '';
});

const endDrag = (e?: PointerEvent): void => {
  if (!_dragKind) {
    if (_downPos && e && Math.hypot(e.clientX - _downPos.x, e.clientY - _downPos.y) < 5) {
      const m = pointerToMath(e.clientX, e.clientY);
      const hit = (runtime.lastEvSnap?.plate as string | null) === 'wall' ? null : hitTestMathCurve(m, runtime.lastEvSnap);
      if (hit) togglePinPiece(hit);
      else if (state.pinnedPiece) clearPin();
    }
    _downPos = null;
    return;
  }
  _dragKind = null;
  _downPos = null;
  controls.enabled = true;
  renderer.domElement.style.cursor = '';
};
renderer.domElement.addEventListener('pointerup', endDrag);
renderer.domElement.addEventListener('pointercancel', endDrag);

let last = performance.now();
function animate(now = performance.now()): void {
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now;
  const sec = now / 1000;
  waterMat.uniforms.uTime.value = sec;
  plumeMat.uniforms.uTime.value = sec;
  altWallMat.uniforms.uTime.value = sec;

  beginLabels();

  const ev: FullEvalState = {
    launchU: 0, arms: 0, ignited: false, cloudLift: 0, axesAlpha: 0, tAxisGrow: 0,
    drawT: 1.5, c2: 0.5, c3: 1 / 6, showTrue: 0, showP0: 0, showP1: 0, showP2: 0, showP3: 0,
    ribbonP1: 0, ribbonP2: 0, ribbonP3: 0, showSlopeTri: 0, pivotT: null,
    plate: null, plateAlpha: 0, gapDeg: null, focusA: 0, flashCurve: null, flashU: 0,
    showGhosts: false, ghostN: 0, showAllTips: false,
    strobeAlpha: 0, stepBlocksAlpha: 0, stepBlocksProgress: 0,
    photoFlash: 0, fogQuestionVis: 0, autoErrorBand: false,
    unknownFog: false, physBridge: false, clipFutureLoupe: false,
    showTrueMinT: null, showTrueMaxT: null, showP1MinT: null, showP1MaxT: null,
  };
  let useAlt = false;
  let curSceneId = 'b01';
  let curAltMode: AltMode | null = null;
  let curSceneU = 0;
  let curPhraseU = 0;
  let curFogMystery = false;
  let curBeatStage = 4;
  let activeAnchor: AnchorKey = 'ptA';
  activePiece = null;

  if (state.mode === 'lesson') {
    if (state.playing && !runtime.scrub) {
      state.elapsed += dt;
      if (state.elapsed >= TOTAL_DUR) { state.elapsed = TOTAL_DUR; state.playing = false; btnPlay.textContent = '▶'; }
    }
    const { s, idx, u } = getScene();
    curSceneId = s.id;
    curAltMode = s.altMode || null;
    curSceneU = u;
    curFogMystery = Boolean(s.fogMystery);
    curBeatStage = s.notationStage ?? 0;
    const { pIdx, pu, activePh } = getPhraseState(s.phrases, u);
    curPhraseU = pu;
    activePiece = getFocusPiece() ? null : (activePh?.piece || null);
    activeAnchor = state.hoverAnchor || activePh?.anchor || 'ptA';
    const beatChanged = idx !== state.lastIdx;
    const phraseChanged = pIdx !== state.lastPhrase;
    if (beatChanged) {
      state.lastIdx = idx;
      state.activeWhatIf = null;
      state.hoverAnchor = null;
      runtime.lastReadoutHtml = '';
      clearOverrides();
      if (s.id === 'b14') state.lessonC2 = 0.5;
      if (state.snapCam) snapSpaceOnJump = true;
      if (!state.followTeacher) setCam(s.cam);
      const nextTop = `Taylor Series 3D · ${s.label}`;
      if (topScene.textContent !== nextTop) topScene.textContent = nextTop;
      syncDrawerActiveScene(idx);
    }
    Object.assign(ev, s.eval(u));
    if (state.activeWhatIf !== null && s.whatIf?.[state.activeWhatIf]) {
      const wi = s.whatIf[state.activeWhatIf];
      if (wi.key === 'backT') { ev.drawT = wi.val; ev.gapDeg = 1; }
      if (wi.key === 'c2') { ev.c2 = wi.val; ev.showP2 = 1; ev.gapDeg = 2; }
      if (wi.key === 'c3') { ev.c3 = wi.val; ev.showP3 = 1; ev.gapDeg = 3; }
      if (wi.key === 'degN') { ev.showGhosts = true; ev.ghostN = wi.val; ev.gapDeg = wi.val; }
      if (wi.key === 'geomN') { ev.altN = wi.val; }
    }
    if (beatChanged || phraseChanged) {
      runtime.lastEvSnap = ev;
      state.lastPhrase = pIdx;
      renderHeroCard(s, pIdx);
    }
    const uBeat = clamp((state.elapsed - s.start) / s.dur, 0, 1);
    const progStr = `${(uBeat * 100).toFixed(1)}%`;
    if (progStr !== lastProgStr) {
      lastProgStr = progStr;
      trayProgFill.style.width = progStr;
    }
    const isSettle = uBeat > s.raw / s.dur;
    if (trayProgFill.classList.contains('is-settle') !== isSettle) trayProgFill.classList.toggle('is-settle', isSettle);
    if (s.altMode) {
      if (s.altMode === 'cosSym') {
        useAlt = true;
        const n = ev.altN ?? 4;
        setAltCurve(Math.cos, (x) => taylorCos(x, n, 0), null, -2.8, 2.8, 5.2, 4.4, [0, 1], null, null, `cosSym|${n}`);
        putLabel('cos-sym', _tmpVec.set(10, 29 + 7.2, PAD_Z + 0.5), renderTex(`\\cos(x)\\;\\text{vs}\\;\\textcolor{#265c48}{T_{${n}}(x)}\\;\\text{(even)}`), 'is-card', HEX.p2, '', 0, -10, 1, activeAnchor === 'altCenter');
      } else if (s.altMode === 'cosShift') {
        useAlt = true;
        const a = ev.altA ?? 0;
        setAltCurve(Math.cos, (x) => taylorCos(x, 2, a), (x) => taylorCos(x - a, 2, 0), -2.4, 3.8, 5.2, 4.4, [a, Math.cos(a)], null, null, `cosShift|${a.toFixed(2)}`);
        putLabel('alt-a', _tmpVec.set(10 + a * 4.4, 29 + Math.cos(a) * 5.2 + 2.4, PAD_Z + 0.5), renderTex(`\\text{center }a = ${a.toFixed(2)}\\;(\\text{recomputed }f^{(k)}(a))`), 'is-card', HEX.p0, '', 0, -10, 1, activeAnchor === 'altCenter');
        if (a > 0.35) {
          putLabel('alt-g', _tmpVec.set(10 + (a + 1.55) * 4.4, 29 + taylorCos(1.55, 2, 0) * 5.2, PAD_Z + 0.5), renderTex(`\\text{naive }x\\!\\to\\!(x{-}a)\\text{ only}`), 'is-card', HEX.p1, '', 0, 18, 0.94);
        }
      } else if (s.altMode === 'geomWall') {
        useAlt = true;
        const n = ev.altN ?? state.lessonGeomN;
        setAltCurve((x) => 1 / (1 - x), (x) => taylorGeom(x, n), null, -1.65, 1.85, 2.2, 7.2, [0, 1], [0.5, 2], { pole: 1 }, `geomWall|${n}`);
        putLabel('pole-w', _tmpVec.set(10 + 1 * 7.2, 29 + 3.6 * 2.2, PAD_Z + 0.5), renderTex(`\\textcolor{#8b3626}{x = 1\\;\\;(1/0\\text{ cliff})}`), 'is-card', HEX.err, '', 0, -8, 1, activeAnchor === 'altPole');
        putLabel('pole-m', _tmpVec.set(10 - 1 * 7.2, 29 + 1.2 * 2.2, PAD_Z + 0.5), renderTex(`\\textcolor{#7d5a1c}{x = -1}`), 'is-card', HEX.p0, '', -16, -6, 0.96);
        putLabel('disk-lbl', _tmpVec.set(10, 29 + 0.1 * 2.2, PAD_Z + 0.5), renderTex(`\\textcolor{#1b5e46}{\\text{safe }(-1,\\,1)}`), 'is-card', HEX.p2, '', 0, 20, 0.96);
      } else if (s.altMode === 'explorer') {
        const c = state.expCurve, n = state.expN;
        if (c === 'exp') {
          ev.axesAlpha = 1; ev.tAxisGrow = 1; ev.showGhosts = true; ev.ghostN = n;
          ev.showTrue = 1; ev.drawT = 1.5; ev.gapDeg = n; ev.showP1 = 0.25; ev.showP2 = 0.3; ev.showP3 = 0.35;
        } else {
          useAlt = true;
          if (c === 'cos') setAltCurve(Math.cos, (x) => taylorCos(x, n, 0), null, -2.8, 2.8, 5.2, 4.4, [0, 1], null, null, `expCos|${n}`);
          else if (c === 'sin') setAltCurve(Math.sin, (x) => taylorSin(x, n), null, -2.8, 2.8, 5.2, 4.4, [0, 0], null, null, `expSin|${n}`);
          else {
            setAltCurve((x) => 1 / (1 - x), (x) => taylorGeom(x, n), null, -1.65, 1.85, 2.2, 7.2, [0, 1], [0.5, 2], { pole: 1 }, `expGeom|${n}`);
            putLabel('pole-w', _tmpVec.set(10 + 1 * 7.2, 29 + 3.6 * 2.2, PAD_Z + 0.5), renderTex(`\\textcolor{#8b3626}{x = 1\\;\\;(1/0\\text{ cliff})}`), 'is-card', HEX.err, '', 0, -8, 1);
            putLabel('pole-m', _tmpVec.set(10 - 1 * 7.2, 29 + 1.2 * 2.2, PAD_Z + 0.5), renderTex(`\\textcolor{#7d5a1c}{x = -1}`), 'is-card', HEX.p0, '', -16, -6, 0.96);
            putLabel('disk-lbl', _tmpVec.set(10, 29 + 0.1 * 2.2, PAD_Z + 0.5), renderTex(`\\textcolor{#1b5e46}{\\text{safe }(-1,\\,1)}`), 'is-card', HEX.p2, '', 0, 20, 0.96);
          }
        }
      }
    }
    const pctStr = `${((state.elapsed / TOTAL_DUR) * 100).toFixed(2)}%`;
    if (pctStr !== lastScrubStr) {
      lastScrubStr = pctStr;
      scrubFill.style.width = pctStr; scrubDot.style.left = pctStr;
    }
    const tcStr = `${fmtTime(state.elapsed)} / ${fmtTime(TOTAL_DUR)}`;
    if (tcStr !== lastTimecodeStr) {
      lastTimecodeStr = tcStr;
      timecodeEl.textContent = tcStr;
    }
  } else if (state.mode === 'example') {
    if (state.exTask === 0) {
      ev.launchU = 1.25; ev.arms = 1; ev.ignited = true; ev.axesAlpha = 1; ev.tAxisGrow = 1;
      ev.cloudLift = state.exReveal ? 1.0 : 0.14;
      ev.showP0 = state.exDeg === 0 ? 1 : 0.3;
      ev.showP1 = state.exDeg >= 1 ? (state.exDeg === 1 ? 1 : 0.45) : 0;
      ev.showP2 = state.exDeg >= 2 ? (state.exDeg === 2 ? 1 : 0.55) : 0;
      ev.showP3 = state.exDeg === 3 ? 1 : 0;
      ev.showTrue = state.exReveal ? 1 : 0;
      ev.gapDeg = state.exReveal ? state.exDeg : null;
      if (topScene.textContent !== 'Taylor Series 3D · Blind Forecast') topScene.textContent = 'Taylor Series 3D · Blind Forecast';
    } else {
      useAlt = true; ev.launchU = 1.25; ev.arms = 1; ev.ignited = true; ev.cloudLift = 1.0;
      if (state.exTask === 1) {
        const a = state.cosA;
        setAltCurve(Math.cos, (x) => taylorCos(x, 2, a), (x) => taylorCos(x - a, 2, 0), -2.4, 3.8, 5.2, 4.4, [a, Math.cos(a)], null, null, `exCos|${a.toFixed(2)}`);
        putLabel('alt-a', _tmpVec.set(10 + a * 4.4, 29 + Math.cos(a) * 5.2 + 2.4, PAD_Z + 0.5), renderTex(`\\text{center }a = ${a.toFixed(2)}\\;(\\text{recomputed }f^{(k)}(a))`), 'is-card', HEX.p0, '', 0, -10, 1);
        if (a > 0.35) {
          putLabel('alt-g', _tmpVec.set(10 + (a + 1.55) * 4.4, 29 + taylorCos(1.55, 2, 0) * 5.2, PAD_Z + 0.5), renderTex(`\\text{naive }x\\!\\to\\!(x{-}a)\\text{ only}`), 'is-card', HEX.p1, '', 0, 18, 0.94);
        }
        if (topScene.textContent !== 'Taylor Series 3D · Recenter cos(x)') topScene.textContent = 'Taylor Series 3D · Recenter cos(x)';
      } else {
        setAltCurve((x) => 1 / (1 - x), (x) => taylorGeom(x, state.geomN), null, -1.65, 1.85, 2.2, 7.2, [0, 1], [0.5, 2], { pole: 1 }, `exGeom|${state.geomN}`);
        putLabel('pole-w', _tmpVec.set(10 + 1 * 7.2, 29 + 3.6 * 2.2, PAD_Z + 0.5), renderTex(`\\textcolor{#8b3626}{x = 1\\;\\;(1/0\\text{ cliff})}`), 'is-card', HEX.err, '', 0, -8, 1);
        putLabel('pole-m', _tmpVec.set(10 - 1 * 7.2, 29 + 1.2 * 2.2, PAD_Z + 0.5), renderTex(`\\textcolor{#7d5a1c}{x = -1}`), 'is-card', HEX.p0, '', -16, -6, 0.96);
        putLabel('disk-lbl', _tmpVec.set(10, 29 + 0.1 * 2.2, PAD_Z + 0.5), renderTex(`\\textcolor{#1b5e46}{\\text{safe }(-1,\\,1)}`), 'is-card', HEX.p2, '', 0, 20, 0.96);
        if (topScene.textContent !== 'Taylor Series 3D · Real-Line Cliff') topScene.textContent = 'Taylor Series 3D · Real-Line Cliff';
      }
    }
  } else {
    ev.launchU = 1.25; ev.arms = 1; ev.ignited = true; ev.cloudLift = 1.0;
    if (state.taskIdx < 2) {
      ev.axesAlpha = 1; ev.tAxisGrow = 1; ev.showTrue = 1; ev.showP1 = 0.45;
      ev.c2 = state.taskIdx === 0 ? state.c2 : 0.5;
      ev.c3 = state.taskIdx === 1 ? state.c3 : 1 / 6;
      ev.showP2 = 1; ev.showP3 = state.taskIdx === 1 ? 1 : 0;
      ev.ribbonP2 = state.taskIdx === 0 ? 1 : 0;
      ev.ribbonP3 = state.taskIdx === 1 ? 1 : 0;
      ev.plate = state.taskIdx === 0 ? 'deriv' : 'd2'; ev.plateAlpha = 1;
      ev.gapDeg = state.taskIdx === 0 ? 2 : 3;
      const exTxt = `Taylor Series 3D · Exercise ${state.taskIdx + 1}/4`;
      if (topScene.textContent !== exTxt) topScene.textContent = exTxt;
    } else {
      useAlt = true;
      if (state.taskIdx === 2) {
        setAltCurve(Math.cos, (x) => 1 + state.cosC2 * x * x, null, -2.5, 2.5, 5.8, 5.4, [0, 1], null, null, `taskCos|${state.cosC2.toFixed(2)}`);
        putLabel('cos-p', _tmpVec.set(10, 29 + 5.8 + 1.8, PAD_Z + 0.5), renderTex(`P(x) = 1 + (${state.cosC2.toFixed(2)})x^2`), 'is-card', HEX.p2, '', 0, -10, 1);
        if (topScene.textContent !== 'Taylor Series 3D · Exercise 3/4 (cos)') topScene.textContent = 'Taylor Series 3D · Exercise 3/4 (cos)';
      } else {
        const th = state.sinTheta;
        setAltCurve(Math.sin, (x) => x, (x) => taylorSin(x, 3), -0.4, 2.0, 6.2, 7.6, [0, 0], [th, Math.sin(th)], null, `taskSin|${th.toFixed(2)}`);
        putLabel('sin-t', _tmpVec.set(10 + th * 7.6, 29 + Math.sin(th) * 6.2, PAD_Z + 0.5), renderTex(`\\theta = ${th.toFixed(2)},\\;\\Delta = ${Math.abs(Math.sin(th) - th).toFixed(3)}`), 'is-card', HEX.err, '', 16, -24, 1);
        if (topScene.textContent !== 'Taylor Series 3D · Exercise 4/4 (sin)') topScene.textContent = 'Taylor Series 3D · Exercise 4/4 (sin)';
      }
    }
  }
  if (state.mode !== 'lesson') {
    activeAnchor = runtime.activeAnchorKey || 'ptA';
    curBeatStage = 4;
  }
  const effectiveStage = resolveEffectiveStage(curBeatStage, state.labelLens);
  const specHtml = (spec: LabelSpec | null): string => (!spec ? '' : spec.kind === 'tex' ? renderTex(spec.raw) : spec.raw);

  // Detect Taylor degree switches to fire subtle RCS attitude puffs
  if (ev.gapDeg !== lastGapDeg && ev.gapDeg !== null) {
    lastGapDeg = ev.gapDeg;
    rcsPulse = 1.0;
  }
  rcsPulse = Math.max(0, rcsPulse - dt * 1.45);

  // Dual-phase rocket continuity with smooth scale handoff & nozzle gimbal
  const inSkyMath = !useAlt && ev.axesAlpha > 0.5 && Math.abs(ev.drawT) > 0.04;
  let rocketVis = 0;
  let rocketAlt = 1;
  let accelFactor = 1;
  if (!inSkyMath) {
    const uC = clamp(ev.launchU, 0, 1);
    const rp = ev.launchU <= 1.0 ? launchPos(uC) : H_END.clone().addScaledVector(M_END, (ev.launchU - 1.0) * 32);
    const rtan = ev.launchU <= 1.0 ? launchTan(uC) : M_END;
    rocket.position.copy(rp);
    rocket.scale.setScalar(computeRocketScale(ev.launchU, ev.cloudLift, false));
    rocket.quaternion.setFromUnitVectors(_upAxis, rtan);
    rocketVis = useAlt ? 0 : clamp(1 - (rp.y - (CLOUD_BASE_Y - 2.0)) / CLOUD_FADE_SPAN, 0, 1);
    rocketAlt = rp.y;
    accelFactor = 0.7 + uC * 0.9;
    setRocketMaterialOpacity(rocketVis);
    rocket.visible = rocketVis > 0.02;
    ghostRocket.visible = false;
  } else {
    const tTip = ev.drawT;
    const revealVis = clamp(ev.showTrue * easeOut(clamp(ev.cloudLift * 1.45, 0, 1)), 0, 1);
    const realPt = mathToWorld(tTip, Math.exp(tTip), Z_MATH);
    _tmpTan.set(M_SX, Math.exp(tTip) * M_SY, 0).normalize();
    const rScale = computeRocketScale(ev.launchU, ev.cloudLift, true);
    rocket.scale.setScalar(rScale);
    // Align the bell nozzle exit dead-on the exact mathematical point (t, e^t)
    rocket.position.copy(realPt).addScaledVector(_tmpTan, 0.19 * rScale);
    rocket.quaternion.setFromUnitVectors(_upAxis, _tmpTan);
    rocketVis = revealVis;
    rocketAlt = realPt.y;
    accelFactor = clamp(Math.exp(tTip) * 0.38, 0.7, 2.0);
    setRocketMaterialOpacity(revealVis);
    rocket.visible = revealVis > 0.02;

    const fDeg = ev.gapDeg !== null ? ev.gapDeg : (ev.showP3 > 0.4 ? 3 : ev.showP2 > 0.4 ? 2 : ev.showP1 > 0.4 ? 1 : 0);
    const fColors = [COLORS.p0, COLORS.p1, COLORS.p2, COLORS.p3];
    const fHex = [HEX.p0, HEX.p1, HEX.p2, HEX.p3];
    const degClamped = clamp(fDeg, 0, 3);
    const fVal = taylorE(tTip, fDeg, ev.c2, ev.c3);
    const fSlope = taylorEDeriv(tTip, fDeg, ev.c2, ev.c3);
    const fPt = mathToWorld(tTip, fVal, Z_MATH + degClamped * 0.01);
    _tmpTan.set(M_SX, fSlope * M_SY, 0).normalize();
    const showGhost = Math.abs(ev.drawT) > 0.18 && (ev.showP0 > 0.2 || ev.showP1 > 0.2 || ev.showP2 > 0.2 || ev.showP3 > 0.2);
    ghostRocket.visible = showGhost;
    if (showGhost) {
      ghostBodyMat.color.setHex(fColors[degClamped]);
      // Seat ghost aft skirt cleanly on the exact forecast tip dot (t, P_n(t))
      ghostRocket.position.copy(fPt).addScaledVector(_tmpTan, -0.04);
      ghostRocket.quaternion.setFromUnitVectors(_upAxis, _tmpTan);
      if (fDeg <= 3 && !ev.showAllTips) {
        const fcSpec = formatForecastTipSpec(effectiveStage, degClamped, tTip, fVal, fHex[degClamped]);
        const platePush = ev.plate && tTip > 0 && tTip < 0.78;
        putLabel('fc-tag', fPt, specHtml(fcSpec), 'is-card', fHex[degClamped], `p${degClamped}` as PieceId, platePush ? -34 : (tTip < 0 ? -36 : 36), platePush ? 26 : -14, 0.98, activeAnchor === 'forecast');
      }
    }
  }

  // Altitude-aware expanding plume (softened in sky-math close-ups so ink curves shine!)
  const plumeSt = computePlumeState({ altitude: rocketAlt, accelFactor, ignited: ev.ignited, visibility: rocketVis, inSkyMath });
  plumePivot.rotation.z = computeNozzleGimbal(ev.launchU, inSkyMath, sec);
  plumeGroup.scale.set(plumeSt.radiusScale, plumeSt.lengthScale, plumeSt.radiusScale);
  plumeGroup.visible = plumeSt.opacity > 0.02;
  plumeMat.uniforms.uOpacity.value = plumeSt.opacity;
  plumeMat.uniforms.uDiamond.value = plumeSt.diamondSharpness;
  plumeMat.uniforms.uGlow.value = plumeSt.coreGlow;

  // Dynamic flickering warm ignition PointLight (lights apron, gantry, steam & lagoon)
  const flicker = 0.86 + 0.14 * Math.sin(sec * 37.0) + 0.08 * Math.cos(sec * 59.0);
  const padProx = clamp(1 - (rocketAlt - 1.0) / 14.0, 0, 1);
  if (ev.ignited && !useAlt && padProx > 0.02) {
    plumeLight.position.set(rocket.position.x, Math.max(1.2, rocket.position.y - 1.2), rocket.position.z + 0.4);
    plumeLight.intensity = 44.0 * padProx * flicker * rocketVis;
  } else {
    plumeLight.intensity = 0;
  }
  const ignStrength = ev.ignited && !useAlt ? clamp(1 - (ev.launchU - 0.15) / 0.95, 0, 1) : 0;
  waterMat.uniforms.uIgnition.value = ignStrength * 0.9;
  waterMat.uniforms.uPlumePower.value = padProx * (ev.ignited && !useAlt ? flicker : 0);

  // Subtle RCS cold-gas attitude puffs on pitchover & degree transitions
  const rcsActive = (rcsPulse > 0.04 && rocket.visible) || (!inSkyMath && ev.launchU > 0.25 && ev.launchU < 0.72 && rocket.visible);
  rcsPuffs.forEach((sp) => {
    if (!rcsActive) { sp.visible = false; return; }
    const age = rcsPulse > 0.04 ? (1 - rcsPulse) : ((sec * 2.2 + (sp.userData.phase as number)) % 1);
    const side = sp.userData.side as number;
    _tmpVec.set(side * (0.42 + age * 1.1), 1.08 + age * 0.25, 0).applyQuaternion(rocket.quaternion).add(rocket.position);
    sp.position.copy(_tmpVec);
    const sz = 0.45 + age * 1.4;
    sp.scale.set(sz, sz, 1);
    sp.material.opacity = Math.sin(age * Math.PI) * (rcsPulse > 0.04 ? 0.55 : 0.26) * rocketVis;
    sp.visible = sp.material.opacity > 0.02;
  });

  holdArms.forEach((a) => { a.rotation.z = -(a.userData.side as number) * ev.arms * 0.85; });
  const beacon = padGroup.getObjectByName('beacon');
  if (beacon) beacon.visible = Math.sin(sec * 4.5) > -0.15;

  // Pad deluge steam (warm-tinted by ignition plume near flame trench)
  padSteam.forEach((sp) => {
    const cyc = (sec * 0.52 + (sp.userData.phase as number)) % 1;
    const active = ev.ignited && ev.launchU < 0.88 && !useAlt;
    if (!active) { sp.visible = false; return; }
    const rad = 1.1 + cyc * 7.8;
    const ang = sp.userData.ang as number;
    sp.position.set(PAD_X + Math.cos(ang) * rad, 0.85 + cyc * 1.85, PAD_Z + Math.sin(ang) * rad * 0.55);
    sp.scale.set(2.9 + cyc * 5.6, 1.9 + cyc * 2.9, 1);
    sp.material.color.lerpColors(_steamCool, _steamWarm, clamp(1 - cyc * 1.15, 0, 1) * padProx);
    sp.material.opacity = Math.sin(cyc * Math.PI) * 0.72;
    sp.visible = true;
  });

  // Advected buoyant smoke trail (starts cleanly aft of the hot flame cone, drifts gently downwind)
  const uMax = Math.max(0, Math.min(ev.launchU, 1.0) - (inSkyMath ? 0 : 0.032));
  smokeTrail.forEach((sp) => {
    if (!ev.ignited || uMax < 0.04 || useAlt) { sp.visible = false; return; }
    const uu = (sp.userData.frac as number) * uMax;
    const pos = launchPos(uu);
    const sm = computeSmokeParticle({
      frac: uu, uMax, sec, cloudBaseY: CLOUD_BASE_Y,
      baseX: pos.x, baseY: pos.y, baseZ: pos.z + 0.15,
    });
    sp.position.set(sm.x, sm.y, sm.z);
    sp.scale.set(sm.size, sm.size * 0.92, 1);
    sp.material.color.lerpColors(_smokeCool, _smokeWarm, sm.warmMix);
    sp.material.opacity = sm.opacity;
    sp.visible = sm.opacity > 0.02;
  });

  // Poetic zero-equation fog-mystery marker on b01 — STRICTLY zero until rocket enters clouds
  const fogQVis = ev.fogQuestionVis || 0;
  if (state.mode === 'lesson' && curFogMystery && ev.cloudLift < 0.2 && fogQVis > 0.01) {
    const bob = Math.sin(sec * 2.1) * 0.42;
    putLabel('fog-q', _tmpVec.set(PAD_X + 2.2, Math.max(21.5, Math.min(26.5, rocket.position.y + 1.8)) + bob, PAD_Z + 0.5), `<span class="myst-q"><span class="myst-dot"></span>Where is it now?</span>`, 'is-mystery', '', '', 0, 0, fogQVis);
  }

  // Camera shutter flash pulse at exact A(0, 1) during b02 ("one last clear photo")
  const pf = ev.photoFlash || 0;
  if (!useAlt && pf > 0.01) {
    photoFlashGroup.visible = true;
    const expand = 0.85 + (1 - pf) * 2.4;
    photoFlashRing.scale.setScalar(expand);
    photoFlashRingMat.opacity = pf * 0.92;
    photoFlashCore.scale.setScalar(0.55 + pf * 0.85);
    photoFlashCoreMat.opacity = Math.pow(pf, 1.6) * 0.65;
  } else {
    photoFlashGroup.visible = false;
  }

  // Dynamic, physically consistent atmosphere (strictly driven by cloudLift / useAlt — zero daylight star leak!)
  const rawSpaceTarget = useAlt ? 1.0 : clamp(ev.cloudLift, 0, 1);
  if (snapSpaceOnJump || state.snapSpace) {
    smoothSpace = rawSpaceTarget;
    snapSpaceOnJump = false;
    state.snapSpace = false;
  } else {
    smoothSpace = lerp(smoothSpace, rawSpaceTarget, clamp(dt * 4.2, 0, 1));
  }
  const atm = computeAtmosphereState({
    cloudLift: smoothSpace,
    useAlt: false,
  });
  const s = atm.spaceBlend;
  skyMat.uniforms.uSpace.value = s;
  waterMat.uniforms.uSpace.value = s;
  starMat.uniforms.uOpacity.value = atm.starOpacity;
  starMat.uniforms.uTime.value = sec;
  limbMat.uniforms.uOpacity.value = atm.limbOpacity;
  if (scene.fog instanceof THREE.FogExp2) {
    scene.fog.density = atm.fogDensity;
    scene.fog.color.lerpColors(_fogDayCol, _fogSpaceCol, s);
  }
  ridgeMats.forEach((rm) => rm.color.lerpColors(_ridgeDayCol, _ridgeSpaceCol, s));
  hemiLight.intensity = atm.hemiIntensity + (useAlt ? 0.16 : 0);
  keyLight.intensity = atm.keyIntensity + (useAlt ? 0.42 : 0);
  rimLight.intensity = atm.rimIntensity + (useAlt ? 0.35 : 0);
  scene.environmentIntensity = atm.envIntensity + (useAlt ? 0.18 : 0);
  const inSpaceNow = s > 0.26;
  if (inSpaceNow !== lastInSpace) {
    lastInSpace = inSpaceNow;
    document.body.classList.toggle('in-space', inSpaceNow);
  }
  if (state.mode !== lastBodyMode) {
    lastBodyMode = state.mode;
    document.body.dataset.mode = state.mode;
  }
  const spaceStr = s.toFixed(2);
  if (spaceStr !== lastBodySpace) {
    lastBodySpace = spaceStr;
    document.body.dataset.space = spaceStr;
  }
  const altStr = useAlt ? '1' : '0';
  if (altStr !== lastBodyAlt) {
    lastBodyAlt = altStr;
    document.body.dataset.alt = altStr;
  }

  // Sync ALL coordinate axes, grid, ticks, cones & drop lines uniformly from slate ink (day) to blueprint (space)
  hShaftMat.uniforms.uSpace.value = s;
  const inkBlend = clamp((s - 0.22) / 0.50, 0, 1);
  hConeMat.color.lerpColors(_inkDark, _inkLight, inkBlend);
  hTickMat.color.lerpColors(_inkDark, _inkLight, inkBlend);
  tAxisMat.color.lerpColors(_inkDark, _inkLight, inkBlend);
  dropMat.color.lerpColors(_inkDark, _inkLight, inkBlend);
  gridMinorMat.color.lerpColors(_gridDayMinor, _gridSpaceMinor, inkBlend);
  gridMajorMat.color.lerpColors(_gridDayMajor, _gridSpaceMajor, inkBlend);

  // Elevate 3D curve ink colors & subtle emissive luminosity against deep observatory sky
  const cEm = lerp(0.28, 0.52, inkBlend);
  p0Tube.material.color.lerpColors(_curveDayP0, _curveSpaceP0, inkBlend);
  p0Tube.material.emissive.copy(p0Tube.material.color); p0Tube.material.emissiveIntensity = cEm;
  p1Tube.material.color.lerpColors(_curveDayP1, _curveSpaceP1, inkBlend);
  p1Tube.material.emissive.copy(p1Tube.material.color); p1Tube.material.emissiveIntensity = cEm;
  p2Tube.material.color.lerpColors(_curveDayP2, _curveSpaceP2, inkBlend);
  p2Tube.material.emissive.copy(p2Tube.material.color); p2Tube.material.emissiveIntensity = cEm;
  p3Tube.material.color.lerpColors(_curveDayP3, _curveSpaceP3, inkBlend);
  p3Tube.material.emissive.copy(p3Tube.material.color); p3Tube.material.emissiveIntensity = cEm;
  gapMat.color.lerpColors(_curveDayErr, _curveSpaceErr, inkBlend);
  gapMat.emissive.copy(gapMat.color);
  tipTrue.material.color.lerpColors(_curveDayTrue, _curveSpaceTrue, inkBlend);
  tipTrue.material.emissive.copy(tipTrue.material.color);
  tipP0.material.color.copy(p0Tube.material.color); tipP0.material.emissive.copy(p0Tube.material.color);
  tipP1.material.color.copy(p1Tube.material.color); tipP1.material.emissive.copy(p1Tube.material.color);
  tipP2.material.color.copy(p2Tube.material.color); tipP2.material.emissive.copy(p2Tube.material.color);
  tipP3.material.color.copy(p3Tube.material.color); tipP3.material.emissive.copy(p3Tube.material.color);
  trueDash.children.forEach((child) => {
    const d = child as DashMesh;
    d.material.color.lerpColors(_curveDayTrue, _curveSpaceTrue, inkBlend);
    d.material.emissive.copy(d.material.color);
    d.material.emissiveIntensity = lerp(0.32, 0.56, inkBlend);
  });

  // Clear cloud veil smoothly & completely behind the orbital math stage (no dirty gray streak in space!)
  cloudSprites.forEach((sp) => {
    const sx = sp.userData.x as number;
    const sy = sp.userData.y as number;
    const dx = (sx - (useAlt ? 10.0 : 8.0)) / (useAlt ? 88.0 : 82.0);
    const dy = (sy - 28.0) / 28.0;
    const inStage = clamp(1 - Math.hypot(dx, dy) * 0.65, 0, 1);
    const clearAll = clamp(ev.cloudLift * 1.12, 0, 1);
    const veilClear = Math.max(inStage * clearAll, clearAll * 0.96);
    sp.position.x = sx + Math.sin(sec * 0.08 * (sp.userData.driftSpeed as number) + (sp.userData.driftPhase as number)) * 2.2;
    const camFade = clamp((camera.position.distanceTo(sp.position) - 6.0) / 14.0, 0, 1);
    sp.material.opacity = (sp.userData.baseOp as number) * (1 - veilClear) * camFade;
  });

  // Switch cleanly between main eᵗ launch math rig and pure 2D alternate curve plate
  mathRig.visible = !useAlt;
  altGroup.visible = useAlt;
  const pendMode: PendulumMode | null = useAlt
    ? (curAltMode === 'cosSym' || curAltMode === 'cosShift' || (state.mode === 'example' && state.exTask === 1) || (state.mode === 'exercise' && state.taskIdx === 2) || (curAltMode === 'explorer' && state.expCurve === 'cos')
        ? 'cos'
        : ((state.mode === 'exercise' && state.taskIdx === 3) || (curAltMode === 'explorer' && state.expCurve === 'sin') ? 'sin' : null))
    : null;
  const pendRes = updatePendulumRig({
    visible: !!pendMode,
    mode: pendMode || 'cos',
    sec,
    a: state.mode === 'example' ? state.cosA : (ev.altA ?? 0),
  });
  if (pendRes.active) {
    putLabel('pend-lbl', _tmpVec.set(pendRes.pivot.x, pendRes.pivot.y + 1.35, pendRes.pivot.z), renderTex(`\\text{pendulum }\\theta(t)`), 'is-card', HEX.p0, '', 0, -6, 0.94);
  }
  if (useAlt) {
    updateLagrangeFunnel({ visible: false, deg: 0, drawT: 0, alpha: 0 });
  }
  updateMicroGrid(!useAlt ? state.zoomMag : 1);

  if (!useAlt) {
    const launchDim = (ev.physBridge || ev.unknownFog) ? 0.20 : (state.mode === 'lesson' && ev.axesAlpha > 0.8 ? 0.68 : 0.82);
    const launchOp = pieceAlpha(launchDim, 'true');
    updateLaunchTrace(ev.launchU, launchOp, s, inSkyMath);

    const zScale = state.zoomMag >= 100 ? 0.22 : state.zoomMag >= 10 ? 0.48 : 1.0;
    const zoomChanged = state.zoomMag !== lastZoomMag;
    if (zoomChanged || Math.abs(ev.c2 - lastC2) > 0.004 || Math.abs(ev.c3 - lastC3) > 0.004) {
      lastC2 = ev.c2; lastC3 = ev.c3; lastZoomMag = state.zoomMag;
      const r0 = 0.062 * zScale, r1 = 0.064 * zScale, r2 = 0.066 * zScale, r3 = 0.070 * zScale;
      if (zoomChanged) {
        updateTubeGeo(p0Tube, () => 1, CURVE_T_MIN, CURVE_T_MAX, Z_MATH, r0);
        updateTubeGeo(p1Tube, (t) => 1 + t, CURVE_T_MIN, CURVE_T_MAX, Z_MATH + 0.01, r1);
      }
      updateTubeGeo(p2Tube, (t) => taylorE(t, 2, ev.c2), CURVE_T_MIN, CURVE_T_MAX, Z_MATH + 0.02, r2);
      updateTubeGeo(p3Tube, (t) => taylorE(t, 3, ev.c2, ev.c3), CURVE_T_MIN, CURVE_T_MAX, Z_MATH + 0.03, r3);
    }

    const aa = ev.axesAlpha;
    hShaftMat.uniforms.uOpacity.value = aa * 0.94;
    hTickMat.opacity = aa * 0.94;
    hConeMat.opacity = aa * 0.94;
    tAxisMat.opacity = aa * 0.94;
    dropMat.opacity = aa * 0.78;
    gridMinorMat.opacity = aa * lerp(0.11, 0.14, inkBlend);
    gridMajorMat.opacity = aa * lerp(0.20, 0.26, inkBlend);
    axesGroup.visible = aa > 0.02;
    const tGrow = clamp(ev.tAxisGrow || 0, 0, 1);
    const tAxisMin = -1.5 * tGrow;
    const tAxisMax = Math.max(0.4, 1.68 * (tGrow || 0.01));
    const tLenWorld = Math.max(0.2, (tAxisMax - tAxisMin) * M_SX);
    const axR = state.zoomMag >= 100 ? 0.18 : state.zoomMag >= 10 ? 0.36 : 1.0;
    hShaft.scale.set(axR, 1, axR);
    tShaft.scale.set(axR, tLenWorld, axR);
    tShaft.position.set((tAxisMin + tAxisMax) * 0.5 * M_SX, CLOUD_BASE_Y - M_SY, PAD_Z + Z_MATH);
    tCone.position.set(tAxisMax * M_SX + 0.25, CLOUD_BASE_Y - M_SY, PAD_Z + Z_MATH);
    tCone.visible = tGrow > 0.08;

    anchorDot.visible = aa > 0.02 || pf > 0.02;
    anchorDot.material.opacity = Math.max(aa, pf * 0.9);
    const isPtAFocus = activeAnchor === 'ptA' || ev.focusA > 0.2;
    const aScaleBase = state.zoomMag >= 100 ? 0.24 : state.zoomMag >= 10 ? 0.44 : 1.0;
    const aPulse = aScaleBase * (isPtAFocus ? 1.06 + 0.06 * Math.sin(sec * 4.2) : 1.0);
    anchorDot.scale.setScalar(aPulse);
    anchorDot.material.emissiveIntensity = isPtAFocus ? 0.56 + 0.18 * Math.sin(sec * 4.2) : 0.34;

    if (ev.pivotT !== null && ev.pivotT < 0.98) {
      pivotBar.visible = true;
      pivotBar.rotation.z = ev.pivotT * Math.atan2(M_SY, M_SX);
      pivotRodMat.opacity = 1 - ev.pivotT * 0.25;
      pivotRodMat.color.lerpColors(_p0Col, _p1Col, ev.pivotT);
      pivotRodMat.emissive.copy(pivotRodMat.color);
    } else pivotBar.visible = false;

    const dT = ev.drawT;
    p0Tube.material.opacity = pieceAlpha(ev.showP0, 'p0'); setTubeRange(p0Tube, ev.showP0 > 0 ? dT : 0);
    p1Tube.material.opacity = pieceAlpha(ev.showP1, 'p1');
    if (ev.showP1 > 0 && (ev.showP1MinT !== null || ev.showP1MaxT !== null)) {
      const p1Lo = ev.showP1MinT ?? Math.min(0, dT);
      const p1Hi = ev.showP1MaxT ?? Math.max(0, dT);
      const segs = p1Tube.userData.segs as number;
      const radSegs = p1Tube.userData.radSegs as number;
      const t0 = p1Tube.userData.t0 as number;
      const t1 = p1Tube.userData.t1 as number;
      const span = Math.max(0.001, t1 - t0);
      const s0 = clamp(Math.round(((p1Lo - t0) / span) * segs), 0, segs);
      const s1 = clamp(Math.round(((p1Hi - t0) / span) * segs), 0, segs);
      const cnt = Math.max(0, s1 - s0) * radSegs * 6;
      p1Tube.geometry.setDrawRange(s0 * radSegs * 6, cnt);
      const op = p1Tube.material.opacity;
      p1Tube.material.transparent = op < 0.985;
      p1Tube.material.depthWrite = op >= 0.72;
      p1Tube.visible = cnt > 0 && op > 0.015;
    } else {
      setTubeRange(p1Tube, ev.showP1 > 0 ? dT : 0);
    }
    p2Tube.material.opacity = pieceAlpha(ev.showP2, 'p2'); setTubeRange(p2Tube, ev.showP2 > 0 ? dT : 0);
    p3Tube.material.opacity = pieceAlpha(ev.showP3, 'p3'); setTubeRange(p3Tube, ev.showP3 > 0 ? dT : 0);

    trueDash.visible = ev.showTrue > 0.02;
    const tLo = ev.showTrueMinT !== null ? ev.showTrueMinT - 0.02 : Math.min(0, dT) - 0.02;
    const tHi = ev.showTrueMaxT !== null ? ev.showTrueMaxT + 0.02 : Math.max(0, dT) + 0.02;
    trueDash.children.forEach((child) => {
      const c = child as DashMesh;
      c.visible = (c.userData.tMid as number) >= tLo && (c.userData.tMid as number) <= tHi;
      c.material.opacity = pieceAlpha(ev.showTrue, 'true');
      c.material.transparent = c.material.opacity < 0.985;
      c.material.depthWrite = c.material.opacity >= 0.72;
    });

    ghostTubes.forEach((g, n) => {
      const show = ev.showGhosts && n <= ev.ghostN;
      g.visible = show;
      if (show) { g.material.opacity = n === ev.ghostN ? 0.88 : 0.24; setTubeRange(g, dT, true); }
    });

    const ribP1Boost = activeAnchor === 'bandP1' ? 1.45 : 1.0;
    const ribP2Boost = activeAnchor === 'bandP2' ? 1.45 : 1.0;
    const ribP3Boost = activeAnchor === 'bandP3' ? 1.45 : 1.0;
    updateRibbonBand(bandP1, () => 1, (t) => 1 + t, dT, clamp(pieceAlpha(ev.ribbonP1, 'p1') * ribP1Boost, 0, 1.3), Z_MATH - 0.02);
    updateRibbonBand(bandP2, (t) => 1 + t, (t) => taylorE(t, 2, ev.c2), dT, clamp(pieceAlpha(ev.ribbonP2, 'p2') * ribP2Boost, 0, 1.3), Z_MATH - 0.01);
    updateRibbonBand(bandP3, (t) => taylorE(t, 2, ev.c2), (t) => taylorE(t, 3, ev.c2, ev.c3), dT, clamp(pieceAlpha(ev.ribbonP3, 'p3') * ribP3Boost, 0, 1.3), Z_MATH);

    // Expanding emerald Accuracy Corridor directly on the t-axis floor
    const corrDeg = ev.showGhosts ? ev.ghostN : (ev.gapDeg !== null ? ev.gapDeg : (ev.showP3 > 0.4 ? 3 : ev.showP2 > 0.4 ? 2 : ev.showP1 > 0.4 ? 1 : 0));
    updateSafeCorridor({ visible: aa > 0.35 && (ev.tAxisGrow || 0) > 0.5 && (ev.showP0 > 0.2 || ev.showP1 > 0.2 || ev.showP2 > 0.2 || ev.showP3 > 0.2 || ev.showGhosts), deg: corrDeg, c2: ev.c2, c3: ev.c3, alpha: aa });

    // Amber Error Band funnel (auto-shown via choreography on b19, or when toggled)
    const autoBounds = Boolean(ev.autoErrorBand) || (state.mode === 'lesson' && curSceneId === 'b19');
    const remRes = updateLagrangeFunnel({
      visible: aa > 0.35 && (state.showBounds || autoBounds) && state.zoomMag === 1,
      deg: corrDeg,
      drawT: dT,
      alpha: aa,
      zOff: Z_MATH - 0.05,
    });
    if (remRes.active && remRes.labelPos) {
      const bStr = remRes.bound < 0.001 ? '<0.001' : remRes.bound.toFixed(3);
      putLabel('rem-bnd', remRes.labelPos, specHtml(formatErrorBandSpec(effectiveStage, bStr)), 'is-card', '#c4642f', '', -86, -24, 0.94);
    }

    if (ev.showGhosts && ev.ghostN >= 7 && !wasN7Locked) {
      wasN7Locked = true;
      playErrorTone({ enabled: state.soundOn, error: 0, locked: true, force: true });
    } else if (!ev.showGhosts || ev.ghostN < 7) {
      wasN7Locked = false;
    }

    slopeTri.visible = ev.showSlopeTri > 0.02;
    if (slopeTri.visible) {
      const fillOp = activeAnchor === 'slopeTri' ? 0.26 + 0.04 * Math.sin(sec * 4.2) : 0.16;
      slopeTri.children.forEach((child) => {
        const c = child as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
        c.material.opacity = ev.showSlopeTri * (c.userData.isFill ? fillOp : 0.94);
      });
    }

    const tTip = dT;
    const tipVis = Math.abs(tTip) > 0.04;
    const breath = 1.24 + 0.10 * Math.sin(sec * 5.0);
    const fDegTip = ev.gapDeg !== null ? ev.gapDeg : (ev.showP3 > 0.4 ? 3 : ev.showP2 > 0.4 ? 2 : ev.showP1 > 0.4 ? 1 : 0);
    tipTrue.visible = ev.showTrue > 0.05 && tipVis; tipTrue.position.copy(mathToWorld(tTip, Math.exp(tTip), Z_MATH));
    tipTrue.scale.setScalar((activeAnchor === 'rocket' ? breath : 1.0) * aScaleBase);
    tipTrue.material.emissiveIntensity = activeAnchor === 'rocket' ? 0.80 : 0.38;
    tipP0.visible = ev.showP0 > 0.05 && tipVis; tipP0.position.copy(mathToWorld(tTip, 1, Z_MATH));
    tipP0.scale.setScalar((activeAnchor === 'forecast' && fDegTip === 0 ? breath : 1.0) * aScaleBase);
    tipP1.visible = ev.showP1 > 0.05 && tipVis; tipP1.position.copy(mathToWorld(tTip, 1 + tTip, Z_MATH + 0.01));
    tipP1.scale.setScalar((activeAnchor === 'forecast' && fDegTip === 1 ? breath : 1.0) * aScaleBase);
    tipP2.visible = ev.showP2 > 0.05 && tipVis; tipP2.position.copy(mathToWorld(tTip, taylorE(tTip, 2, ev.c2), Z_MATH + 0.02));
    tipP2.scale.setScalar((activeAnchor === 'forecast' && fDegTip === 2 ? breath : 1.0) * aScaleBase);
    tipP3.visible = ev.showP3 > 0.05 && tipVis; tipP3.position.copy(mathToWorld(tTip, taylorE(tTip, 3, ev.c2, ev.c3), Z_MATH + 0.03));
    tipP3.scale.setScalar((activeAnchor === 'forecast' && fDegTip === 3 ? breath : 1.0) * aScaleBase);

    if (ev.flashCurve) {
      flashBead.visible = true;
      const ft = ev.flashU * 1.5;
      const fv = ev.flashCurve === 'p1' ? 1 + ft : ev.flashCurve === 'p2' ? taylorE(ft, 2, ev.c2) : ev.flashCurve === 'p3' ? taylorE(ft, 3, ev.c2, ev.c3) : Math.exp(ft);
      flashBead.position.copy(mathToWorld(ft, fv, Z_MATH + 0.04));
      flashBead.material.opacity = Math.sin(ev.flashU * Math.PI);
    } else flashBead.visible = false;

    // Sculpted 3D curly brace ("}" on right, "{" on left) linking exact rocket & forecast points
    if (ev.gapDeg !== null && ev.showTrue > 0.35 && Math.abs(tTip) > 0.22) {
      const yT = Math.exp(tTip), yP = taylorE(tTip, ev.gapDeg, ev.c2, ev.c3);
      const hiY = Math.max(yT, yP), loY = Math.min(yT, yP);
      const gapZ = Z_MATH + 0.01;
      const pHi = mathToWorld(tTip, hiY, gapZ), pLo = mathToWorld(tTip, loY, gapZ);
      const side = tTip < 0 ? -1 : 1;
      const xBase = pHi.x + side * 0.42;
      const gapHot = activeAnchor === 'gap';
      const braceRad = (gapHot ? 0.082 : 0.062) * (state.zoomMag >= 10 ? 0.55 : 1.0);
      const braceW = state.zoomMag >= 10 ? 0.48 : 1.05;
      const bSig = `${xBase.toFixed(1)}|${pLo.y.toFixed(1)}|${pHi.y.toFixed(1)}|${pHi.z.toFixed(1)}|${side}|${braceRad.toFixed(3)}|${braceW.toFixed(2)}`;
      const braceRes = computeCurlyBracePoints({ xBase, yLo: pLo.y, yHi: pHi.y, side, width: braceW, segPerCurve: 8 });
      if (bSig !== lastBraceSig) {
        lastBraceSig = bSig;
        const pts3 = braceRes.pts.map((pt) => new THREE.Vector3(pt.x, pt.y, pHi.z));
        const nextGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts3), 32, braceRad, 8, false);
        gapBraceMesh.geometry.dispose();
        gapBraceMesh.geometry = nextGeo;
      }
      gapBridgeTop.position.set(pHi.x, pHi.y, pHi.z + 0.01);
      gapBridgeBot.position.set(pLo.x, pLo.y, pLo.z + 0.01);
      _lastGapAnchor.set(braceRes.cusp.x, braceRes.cusp.y, pHi.z);
      const ga = pieceAlpha(0.97, 'err');
      gapMat.opacity = ga;
      gapMat.emissiveIntensity = gapHot ? 0.68 + 0.16 * Math.sin(sec * 5.0) : 0.34;
      bridgeMat.opacity = ga * 0.94;
      gapCaliper.visible = Math.abs(yT - yP) > 0.04;
      const gAttr = guideGeo.attributes.position as THREE.BufferAttribute;
      const gArr = gAttr.array as Float32Array;
      const g0 = mathToWorld(tTip, 0, Z_MATH);
      gArr[0] = g0.x; gArr[1] = g0.y; gArr[2] = g0.z; gArr[3] = pHi.x; gArr[4] = pHi.y; gArr[5] = pHi.z;
      gAttr.needsUpdate = true; guideLine.computeLineDistances();
      const mid = _tmpVec.set(braceRes.cusp.x + side * 0.25, braceRes.cusp.y, pHi.z);
      putLabel('gap', mid, specHtml(formatGapSpec(effectiveStage, Math.abs(yT - yP))), 'is-card', HEX.err, 'err', side < 0 ? -34 : 34, 0, 0.98, activeAnchor === 'gap');
    } else gapCaliper.visible = false;

    // Living Instruments: Future fog veil (hides t > 0 through b05) & Physical-to-Graph Bridge
    const fogAlpha = ev.unknownFog ? clamp(1 - ev.cloudLift * 2.5, 0, 1) : 0;
    updateFutureFog(fogAlpha, sec);
    if (fogAlpha > 0.22 && aa > 0.25) {
      const fogX = ev.clipFutureLoupe ? 0.56 : 0.76;
      putLabel('fog-veil', mathToWorld(fogX, 1.85, Z_MATH + 0.08), `<span style="font-weight:600">Future in clouds (?)</span>`, 'is-card', HEX.p0, '', 0, 0, fogAlpha * 0.96);
    }
    const pbRes = updatePhysBridge(ev.physBridge ? 1 : 0, ev.drawT || 0, sec);
    if (pbRes && curSceneId === 'b02b') {
      putLabel('pb-climb', pbRes.pAxis, `<span style="font-weight:600">Climb ↑</span>`, 'is-tick', HEX.true, 'true', 36, 0, 0.94);
    }
    if (curSceneId === 'b02' && (ev.focusA || 0) > 0.45) {
      putLabel('pb-datum', mathToWorld(0.32, 1.0, Z_MATH + 0.05), `<span style="font-weight:600">Cloud edge = 0 s, 1 unit</span>`, 'is-card', HEX.p0, 'p0', 48, -22, clamp((ev.focusA - 0.45) / 0.35, 0, 1));
    }

    // Living Instruments: Strobe photo beads + dual ruler hairlines (Acts 1 & 2, past-only in b02b)
    const activeStrobes = curSceneId === 'b02b'
      ? updateStrobeGuides(ev.strobeAlpha || 0, 0.0, sec, -0.95)
      : updateStrobeGuides(ev.strobeAlpha || 0, ev.drawT || 0, sec);
    if (curSceneId === 'b02b' && activeStrobes.length > 0) {
      const sPick = activeStrobes.find((st) => st.t <= (ev.drawT || 0) + 0.08 && st.t >= -0.75) || activeStrobes[0];
      if (sPick) {
        putLabel('str-clk', sPick.pBot, `<span style="font-weight:600">${sPick.t.toFixed(2)} s ↓</span>`, 'is-tick', HEX.p0, 'p0', 0, -24, sPick.vis);
        putLabel('str-hgt', sPick.pLeft, `<span style="font-weight:600">← ${sPick.h.toFixed(2)}</span>`, 'is-tick', HEX.true, 'true', -46, 0, sPick.vis);
      }
    }

    // Act 5 Physical "Why Curves Bend" Step Blocks (+1, +3, +5 → totals 1, 4, 9)
    const stepLabels = updateStepBlocks(ev.stepBlocksAlpha || 0, ev.stepBlocksProgress || 0);
    for (const sl of stepLabels) {
      const col = [HEX.p0, HEX.p2, HEX.p3][sl.k];
      putLabel(`sb-top-${sl.k}`, sl.topPos, `<span style="color:${col};font-weight:600">+${sl.delta}</span> · total ${sl.total}`, 'is-card', col, 'p2', 0, -24, sl.vis);
      putLabel(`sb-sec-${sl.k}`, sl.botPos, `<span style="font-weight:600">${sl.k + 1} s</span>`, 'is-tick', HEX.p0, '', 0, 22, sl.vis);
    }

    if (aa > 0.25) {
      const hAx = formatAxisSpec(effectiveStage, 'h');
      const tAx = formatAxisSpec(effectiveStage, 't');
      if (hAx) putLabel('ax-h', hAxisTop, specHtml(hAx), 'is-axis', '', '', 0, -18, aa);
      if (tAx) putLabel('ax-t', mathToWorld(tAxisMax, 0, Z_MATH), specHtml(tAx), 'is-axis', '', '', 30, 1, aa * (ev.tAxisGrow || 0));
      putLabel('tk-0', mathToWorld(0, 0, Z_MATH + 0.01), renderTex('0'), 'is-tick', '', '', 0, 16, aa * (ev.tAxisGrow || 0));
      if ((ev.tAxisGrow || 0) > 0.55) putLabel('tk-m1', mathToWorld(-1.0, 0, Z_MATH + 0.01), renderTex('{-}1.0'), 'is-tick', '', '', 0, 16, aa * 0.88);
      if ((ev.tAxisGrow || 0) > 0.42) putLabel('tk-05', mathToWorld(0.5, 0, Z_MATH + 0.01), renderTex('0.5'), 'is-tick', '', '', 0, 16, aa * 0.82);
      if ((ev.tAxisGrow || 0) > 0.62) putLabel('tk-10', mathToWorld(1.0, 0, Z_MATH + 0.01), renderTex('1.0'), 'is-tick', '', '', 0, 16, aa * 0.82);
      if ((ev.tAxisGrow || 0) > 0.72) putLabel('tk-15', mathToWorld(1.5, 0, Z_MATH + 0.01), renderTex('1.5'), 'is-tick', '', '', 0, 16, aa * 0.96);
      putLabel('tk-h1', mathToWorld(0, 1, Z_MATH + 0.01), renderTex('1.0'), 'is-tick', '', '', -24, 0, aa);
      putLabel('tk-h2', mathToWorld(0, 2, Z_MATH + 0.01), renderTex('2.0'), 'is-tick', '', '', -24, 0, aa * 0.80);
      putLabel('tk-h3', mathToWorld(0, 3, Z_MATH + 0.01), renderTex('3.0'), 'is-tick', '', '', -24, 0, aa * 0.80);
      putLabel('tk-h4', mathToWorld(0, 4, Z_MATH + 0.01), renderTex('4.0'), 'is-tick', '', '', -24, 0, aa * 0.80);
      const showCompactA = ev.showP0 > 0 || ev.showP1 > 0 || ev.showP2 > 0 || curSceneId === 'b11a';
      const aSpec = formatAnchorSpec(effectiveStage, { compact: showCompactA });
      if (aSpec && (curSceneId !== 'b02' || (ev.focusA || 0) > 0.12)) {
        const aOx = curSceneId === 'b02' ? -38 : (curSceneId === 'b11a' ? -36 : -36);
        const aOy = curSceneId === 'b02' ? 28 : (curSceneId === 'b11a' ? -24 : 30);
        putLabel('pt-a', mathToWorld(0, 1, Z_MATH + 0.01), specHtml(aSpec), 'is-card', HEX.p0, 'p0', aOx, aOy, curSceneId === 'b02' ? clamp((ev.focusA - 0.12) / 0.32, 0, 1) : aa, activeAnchor === 'ptA');
      }
    }
    if (ev.showSlopeTri > 0.5 && ev.plate !== 'loupe') {
      const sLbl = formatSlopeLabels(effectiveStage);
      putLabel('st-dt', mathToWorld(0.5, 1, Z_MATH + 0.01), specHtml(sLbl.dt), 'is-tick', '', '', 0, 16, ev.showSlopeTri);
      putLabel('st-dh', mathToWorld(1.0, 1.5, Z_MATH + 0.01), specHtml(sLbl.dh), 'is-tick', '', '', 34, 0, ev.showSlopeTri);
    }
    // Keep ALL curve end-labels aligned on one tidy outer rail (right when t >= 0, left when t < 0)
    const railSide = tTip < 0 ? -1 : 1;
    const railOx = railSide * 42;
    if (ev.showAllTips) {
      if (ev.showP0 > 0.45 && tTip > 0.2) putLabel('tip-p0', tipP0.position, specHtml(formatAllTipSpec(effectiveStage, 0, 1, HEX.p0)), 'is-card', HEX.p0, 'p0', railOx, 0, ev.showP0, activePiece === 'p0');
      if (ev.showP1 > 0.45 && Math.abs(tTip) > 0.2) putLabel('tip-p1', tipP1.position, specHtml(formatAllTipSpec(effectiveStage, 1, 1 + tTip, HEX.p1)), 'is-card', HEX.p1, 'p1', railOx, 0, ev.showP1, activePiece === 'p1');
      if (ev.showP2 > 0.45 && tTip > 0.2) putLabel('tip-p2', tipP2.position, specHtml(formatAllTipSpec(effectiveStage, 2, taylorE(tTip, 2, ev.c2), HEX.p2)), 'is-card', HEX.p2, 'p2', railOx, 0, ev.showP2, activePiece === 'p2');
      if (ev.showP3 > 0.45 && tTip > 0.2) putLabel('tip-p3', tipP3.position, specHtml(formatAllTipSpec(effectiveStage, 3, taylorE(tTip, 3, ev.c2, ev.c3), HEX.p3)), 'is-card', HEX.p3, 'p3', railOx, 4, ev.showP3, activePiece === 'p3');
    }
    if (ev.showTrue > 0.45 && Math.abs(tTip) > 0.2) {
      const ox = tTip < 0 ? -38 : 38;
      const oy = tTip < 0 ? -18 : -22;
      putLabel('tip-true', tipTrue.position, specHtml(formatRocketTipSpec(effectiveStage, Math.exp(tTip))), 'is-card', HEX.true, 'true', ox, oy, ev.showTrue, activeAnchor === 'rocket');
    }
  } else {
    updateFutureFog(0, sec);
    updatePhysBridge(0, 0, sec);
    updateStrobeGuides(0, 0, sec);
    updateStepBlocks(0, 0);
  }

  const fDegNow = ev.gapDeg !== null ? ev.gapDeg : (ev.showP3 > 0.4 ? 3 : ev.showP2 > 0.4 ? 2 : ev.showP1 > 0.4 ? 1 : 0);
  runtime.anchorPts = {
    ptA: mathToWorld(0, 1, Z_MATH + 0.01),
    rocket: (!useAlt && inSkyMath) ? mathToWorld(ev.drawT || 0, Math.exp(ev.drawT || 0), Z_MATH + 0.01) : rocket.position.clone(),
    forecast: (!useAlt && ghostRocket.visible) ? mathToWorld(ev.drawT || 0, taylorE(ev.drawT || 0, fDegNow, ev.c2, ev.c3), Z_MATH + 0.01 + clamp(fDegNow, 0, 3) * 0.01) : mathToWorld(ev.drawT || 0, 1, Z_MATH + 0.01),
    gap: gapCaliper.visible ? _lastGapAnchor.clone() : mathToWorld(ev.drawT || 0, (Math.exp(ev.drawT || 0) + taylorE(ev.drawT || 0, ev.gapDeg ?? 1, ev.c2, ev.c3)) * 0.5, Z_MATH + 0.01),
    slopeTri: mathToWorld(0.667, 1.333, Z_MATH + 0.01),
    bandP1: mathToWorld(0.7, 1.35, Z_MATH),
    bandP2: mathToWorld(0.95, taylorE(0.95, 2, ev.c2) - 0.15, Z_MATH),
    bandP3: mathToWorld(1.15, taylorE(1.15, 3, ev.c2, ev.c3) - 0.12, Z_MATH),
    altCenter: altCenterDot.getWorldPosition(new THREE.Vector3()),
    altProbe: altProbeDot.getWorldPosition(new THREE.Vector3()),
    altPole: new THREE.Vector3(10 + 8.2, 29 + 3.5, PAD_Z + Z_MATH),
  };
  runtime.lastEvSnap = ev;
  if (state.mode === 'lesson') {
    updateLiveReadoutOnly(getScene().s, ev, curSceneU, curPhraseU);
  }

  // Soft featherless optical glow ONLY behind discrete focal points (ZERO hard flat rings!)
  const sKey = runtime.activeAnchorKey;
  const sVisMap: Record<AnchorKey, boolean> = {
    ptA: ev.axesAlpha > 0.25,
    rocket: rocket.visible,
    forecast: ghostRocket.visible,
    gap: gapCaliper.visible,
    slopeTri: slopeTri.visible,
    bandP1: bandP1.visible,
    bandP2: bandP2.visible,
    bandP3: bandP3.visible,
    altCenter: useAlt && altCenterDot.visible,
    altProbe: useAlt && altProbeDot.visible,
    altPole: useAlt,
    inset: false,
  };
  const useGlow = sKey === 'ptA' || sKey === 'rocket' || sKey === 'forecast' || sKey === 'gap' || sKey === 'altCenter' || sKey === 'altProbe';
  const sPt = useGlow && sVisMap[sKey] ? runtime.anchorPts[sKey] : null;
  if (sPt && (ev.axesAlpha > 0.25 || useAlt)) {
    spotGlow.visible = true;
    _spotTarget.copy(sPt);
    _spotTarget.z -= 0.08;
    if (!_wasSpotVisible || _lastSpotKey !== sKey || spotGlow.position.lengthSq() < 1) {
      spotGlow.position.copy(_spotTarget);
    } else {
      spotGlow.position.lerp(_spotTarget, 1 - Math.exp(-14.0 * dt));
    }
    _lastSpotKey = sKey;
    _wasSpotVisible = true;
    const gScale = 2.0 + 0.28 * Math.sin(sec * 4.4);
    spotGlow.scale.set(gScale, gScale, 1);
    spotGlowMat.color.set(runtime.activeAnchorInk || HEX.p0);
    spotGlowMat.opacity = 0.36 + 0.14 * Math.sin(sec * 4.4);
  } else {
    spotGlow.visible = false;
    _wasSpotVisible = false;
  }
  const hasVisibleTarget = sKey === 'inset' || Boolean(sVisMap[sKey]);

  const mathDrawerOpen = document.getElementById('drawer-math')!.classList.contains('is-open');
  const plateOpen = Boolean(ev.plate && ev.plateAlpha > 0.02 && !mathDrawerOpen);
  if (plateOpen && ev.plate) {
    const plateN = useAlt ? (ev.altN ?? state.expN) : (ev.showGhosts ? ev.ghostN : 3);
    drawProofPlate(ev.plate, ev.c2, ev.c3, plateN, ev.drawT, effectiveStage, s > 0.26, getFocusPiece(), Boolean(ev.clipFutureLoupe));
    linkedInsetEl.classList.add('is-open');
  } else {
    linkedInsetEl.classList.remove('is-open');
  }

  // Autonomous Follow Teacher multiplex cinema camera (dynamic tight 3/4 framing & micro-orbit!)
  if (state.followTeacher) {
    const goal = computeCameraGoal({
      mode: state.mode,
      sceneId: curSceneId,
      u: curSceneU,
      launchU: ev.launchU,
      rocketPos: { x: rocket.position.x, y: rocket.position.y, z: rocket.position.z },
      drawT: ev.drawT,
      c2: ev.c2,
      c3: ev.c3,
      gapDeg: ev.gapDeg,
      activeAnchor,
      altA: ev.altA ?? state.cosA,
      useAlt,
      exTask: state.exTask,
      taskIdx: state.taskIdx,
      plateOpen,
      sec,
      padX: PAD_X,
      padZ: PAD_Z,
      cloudBaseY: CLOUD_BASE_Y,
      mSx: M_SX,
      mSy: M_SY,
      zoomMag: state.zoomMag,
    });
    _camGoalPos.set(...goal.pos);
    _camGoalLook.set(...goal.target);
    if (state.snapCam) {
      camera.position.copy(_camGoalPos);
      controls.target.copy(_camGoalLook);
      state.snapCam = false;
    } else {
      const kCam = 1 - Math.exp(-3.4 * dt);
      camera.position.lerp(_camGoalPos, kCam);
      controls.target.lerp(_camGoalLook, kCam * 1.15);
    }
    state.camPos.copy(_camGoalPos);
    state.camLook.copy(_camGoalLook);
    state.camLerp = false;
  } else if (state.camLerp) {
    const lerpK = 1 - Math.exp(-3.4 * dt);
    camera.position.lerp(state.camPos, lerpK);
    controls.target.lerp(state.camLook, lerpK * 1.08);
    if (camera.position.distanceTo(state.camPos) < 0.14) state.camLerp = false;
  }
  controls.update();

  // Subtle decaying pad ignition rumble (applied strictly during render, never corrupts OrbitControls!)
  const shakeAmp = useAlt ? 0 : computeIgnitionShake(ev.launchU, ev.ignited, camera.position.distanceTo(padGroup.position));
  if (shakeAmp > 0.001) {
    _camShakeOff.set(
      (Math.sin(sec * 67.0) + Math.cos(sec * 43.0)) * 0.5 * shakeAmp,
      (Math.cos(sec * 59.0) + Math.sin(sec * 71.0)) * 0.5 * shakeAmp,
      0
    );
    camera.position.add(_camShakeOff);
  } else {
    _camShakeOff.set(0, 0, 0);
  }

  // Sync camera world matrix BEFORE projecting labels & snapping leader tether to card edges!
  camera.updateMatrixWorld();
  endLabels();
  const hideTether = !hasVisibleTarget || (!useAlt && ev.axesAlpha <= 0.25 && sKey !== 'inset');
  updateTether(runtime.activeAnchorKey, runtime.activeAnchorInk, hideTether);
  renderFrame();
  if (shakeAmp > 0.001) camera.position.sub(_camShakeOff);
  scheduleNext();
}

scheduleNext();
