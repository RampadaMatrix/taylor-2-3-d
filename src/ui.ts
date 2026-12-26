import { CAMS, HEX, INK, STEP_TITLES, clamp, taylorE, taylorCos, taylorSin, taylorGeom } from './config.js';
import { SCENES, TOTAL_DUR } from './curriculum.js';
import { state, runtime, renderTex, getFocusPiece, syncCrossHighlight, setHoverPiece, clearPin, bindCrossHover } from './state.js';
import { getPieceMeta, matchColorToPiece, computeTetherRoute } from './director.js';
import { camera, controls, handleResize } from './world.js';
import { linkedInsetEl } from './inset.js';
import { getLabelRect } from './labels.js';
import { unlockAudio, playErrorTone } from './audio.js';
import { speakNarration, stopNarration } from './narrator.js';
import { resolveEffectiveStage } from './notation.js';
import { getTeacherCue } from './choreography.js';
import { evaluateCoeffMatch } from './lab-math.js';
import type {
  AnchorKey,
  CamKey,
  CamPresetKey,
  EvalResult,
  ExpCurveId,
  LabelLens,
  PhraseSpec,
  PieceId,
  Scene,
  StudioMode,
} from './types.js';

function setCam(k: CamKey): void {
  if (k === 'follow') {
    state.followTeacher = true;
    state.camLerp = true;
  } else {
    state.followTeacher = false;
    const c = CAMS[k as CamPresetKey] || CAMS.shore;
    state.camPos.set(...c.pos);
    state.camLook.set(...c.target);
    state.camLerp = true;
  }
  document.querySelectorAll<HTMLButtonElement>('.cam-btn').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.cam === k));
  });
  refreshStatusRow();
}

controls.addEventListener('start', () => {
  state.camLerp = false;
  if (state.followTeacher) {
    state.followTeacher = false;
    document.querySelectorAll('.cam-btn').forEach((b) => b.setAttribute('aria-pressed', 'false'));
    refreshStatusRow();
  }
});

interface ActiveSceneInfo {
  s: Scene;
  idx: number;
  u: number;
}

function getScene(): ActiveSceneInfo {
  for (let i = 0; i < SCENES.length; i++) {
    const s = SCENES[i];
    if (state.elapsed < s.end || i === SCENES.length - 1) {
      return { s, idx: i, u: clamp((state.elapsed - s.start) / s.dur, 0, 1) };
    }
  }
  return { s: SCENES[0], idx: 0, u: 0 };
}

const heroCard = document.getElementById('hero-card')!;
const heroInner = document.getElementById('hero-inner')!;
const trayStepEl = document.getElementById('tray-step')!;
const trayTitleEl = document.getElementById('tray-title')!;
const trayProgFill = document.getElementById('tray-prog-fill')!;
const trayShowPill = document.getElementById('tray-show-pill')!;
const btnTrayAuto = document.getElementById('tray-auto')!;
const btnTrayDock = document.getElementById('tray-dock')!;
const btnTrayHide = document.getElementById('tray-hide')!;
const tetherPath = document.getElementById('tether-path') as unknown as SVGPathElement;
const tetherOrigin = document.getElementById('tether-origin') as unknown as SVGCircleElement;
const tetherDot = document.getElementById('tether-dot') as unknown as SVGCircleElement;
const tetherArrow = document.getElementById('tether-arrow') as unknown as SVGPolygonElement;
const topScene = document.getElementById('top-scene')!;
const scrubFill = document.getElementById('scrub-fill')!;
const scrubDot = document.getElementById('scrub-dot')!;
const timecodeEl = document.getElementById('timecode')!;
const btnPlay = document.getElementById('btn-play')!;

function setPlaying(flag: boolean, byUser = false): void {
  state.playing = flag;
  if (!flag && byUser) state.pausedByUser = true;
  if (flag) state.pausedByUser = false;
  else stopNarration();
  btnPlay.textContent = state.playing ? '❚❚' : '▶';
}

function clearOverrides(): void {
  state.overrideT = null;
  state.overrideC2 = null;
  state.overrideC3 = null;
  state.overrideDegN = null;
  state.pausedByUser = false;
}

function applyTrayLayout(): void {
  btnTrayAuto.setAttribute('aria-pressed', String(state.trayMode === 'auto'));
  btnTrayDock.setAttribute('aria-pressed', String(state.trayMode === 'dock'));
  heroCard.classList.toggle('is-hidden', state.trayHidden);
  trayShowPill.classList.toggle('is-shown', state.trayHidden);
  const scriptOpen = document.getElementById('drawer-script')!.classList.contains('is-open');
  if (state.trayMode === 'drag' && state.trayPos && !scriptOpen) {
    heroCard.classList.remove('shifted');
    heroCard.style.left = `${state.trayPos.x}px`;
    heroCard.style.top = `${state.trayPos.y}px`;
  } else {
    heroCard.style.left = '';
    heroCard.style.top = '';
    heroCard.classList.toggle('shifted', scriptOpen);
  }
}

// Drag handle on .tray-head
{
  const head = document.getElementById('tray-head')!;
  let dragging = false, offX = 0, offY = 0;
  head.addEventListener('pointerdown', (e: PointerEvent) => {
    if (e.target instanceof Element && e.target.closest('button')) return;
    dragging = true;
    head.setPointerCapture(e.pointerId);
    const r = heroCard.getBoundingClientRect();
    offX = e.clientX - r.left;
    offY = e.clientY - r.top;
    state.trayMode = 'drag';
    heroCard.classList.add('is-dragging');
    applyTrayLayout();
  });
  head.addEventListener('pointermove', (e: PointerEvent) => {
    if (!dragging) return;
    const x = clamp(e.clientX - offX, 12, window.innerWidth - heroCard.offsetWidth - 12);
    const y = clamp(e.clientY - offY, 56, window.innerHeight - 120);
    state.trayPos = { x, y };
    heroCard.style.left = `${x}px`;
    heroCard.style.top = `${y}px`;
  });
  head.addEventListener('pointerup', () => {
    dragging = false;
    heroCard.classList.remove('is-dragging');
  });
}

btnTrayAuto.addEventListener('click', () => { state.trayMode = 'auto'; state.trayPos = null; applyTrayLayout(); });
btnTrayDock.addEventListener('click', () => { state.trayMode = 'dock'; state.trayPos = null; applyTrayLayout(); });
btnTrayHide.addEventListener('click', () => { state.trayHidden = true; applyTrayLayout(); });
trayShowPill.addEventListener('click', () => { state.trayHidden = false; applyTrayLayout(); });

function formatPhraseText(ph: PhraseSpec): string {
  if (!ph.hl || !ph.text.includes(ph.hl)) return ph.text;
  const idx = ph.text.indexOf(ph.hl);
  return `${ph.text.slice(0, idx)}<span class="ph-term" style="--seg-c:${ph.ink}">${ph.hl}</span>${ph.text.slice(idx + ph.hl.length)}`;
}

function buildLiveReadout(s: Scene, ev: Partial<EvalResult>): string {
  const tok = (text: string, color: string, piece: PieceId | '' = '', emph = false): string =>
    `<span class="tr-tok${emph ? ' is-emph' : ''}"${piece ? ` data-piece="${piece}"` : ''} style="color:${color}">${text}</span>`;
  const sep = (ch = ' · '): string => `<span style="color:#85929d">${ch}</span>`;
  const stage = resolveEffectiveStage(s.notationStage ?? 0, state.labelLens);
  const t = ev.drawT ?? 0;
  if (s.step === 1) {
    if (s.id === 'b01') return '';
    if (s.id === 'b02b') {
      return `${tok(`past ${t.toFixed(2)} s →`, INK.p0, 'p0', true)}${sep(' · ')}${tok(`height ${Math.exp(t).toFixed(2)} ↑`, INK.true, 'true', true)}${sep(' · ')}${tok('future in fog', INK.p0, 'p0')}`;
    }
    return `${tok('clock 0 s →', INK.p0, 'p0', true)}${sep(' · ')}${tok('height 1.00 unit ↑', INK.true, 'true', true)}`;
  }
  if (s.step === 2) {
    return `${tok(`past ${t.toFixed(2)} s`, INK.p0, 'p0', true)}${sep(' → ')}${tok('looks nearly straight · future in fog', INK.p2, 'p2', true)}`;
  }
  if (s.step === 3) {
    if (s.id === 'b05') {
      return `${tok(`clock ${t.toFixed(2)} s`, INK.p0, 'p0', true)}${sep(' → ')}${tok('flat guess = 1.00 m', INK.p0, 'p0', true)}`;
    }
    const yT = Math.exp(t), gap = Math.abs(yT - 1);
    const p0Lbl = stage <= 1 ? 'flat guess = 1.00 m' : 'P₀ = 1.00';
    return `${tok(stage <= 1 ? `clock ${t.toFixed(2)} s` : `t = ${t.toFixed(2)} s`, INK.p0, 'p0', true)}${sep()}${tok(`real = ${yT.toFixed(2)}`, INK.true, 'true')}${sep(' vs ')}${tok(p0Lbl, INK.p0, 'p0')}${sep(' → ')}${tok(`miss ${gap.toFixed(2)}`, INK.err, 'err', true)}`;
  }
  if (s.step === 4) {
    const yT = Math.exp(t), yP = 1 + t, gap = Math.abs(yT - yP);
    const p1Lbl = stage <= 1 ? `straight = ${yP.toFixed(2)}` : `P₁ = ${yP.toFixed(2)}`;
    return `${tok(stage <= 1 ? `clock ${t.toFixed(2)} s` : `t = ${t.toFixed(2)} s`, INK.p0, 'p0', true)}${sep()}${tok(`real = ${yT.toFixed(2)}`, INK.true, 'true')}${sep(' vs ')}${tok(p1Lbl, INK.p1, 'p1')}${sep(' → ')}${tok(`miss ${gap.toFixed(2)}`, INK.err, 'err', true)}`;
  }
  if (s.step === 5) {
    if (s.id === 'b11a') {
      return `${tok('+1', INK.p0, 'p0', true)}${sep(' , ')}${tok('+3', INK.p2, 'p2', true)}${sep(' , ')}${tok('+5', INK.p3, 'p3', true)}${sep(' → totals ')}${tok('1, 4, 9', INK.true, 'true', true)}`;
    }
    const c2 = ev.c2 ?? 0.5;
    const m2 = evaluateCoeffMatch({ value: c2, target: 0.5, derivFactor: 2, exactTol: 0.005, closeTol: 0.035 });
    const dCol = m2.exact ? INK.p2 : m2.close ? INK.p0 : INK.err;
    const dTag = m2.exact ? ' (exact)' : m2.close ? ' (close)' : '';
    return `${tok(stage <= 1 ? `bend dial = ${c2.toFixed(2)}` : `c₂ = ${c2.toFixed(2)}`, INK.p2, 'p2', true)}${sep(' → ')}${tok(`2c₂ = ${m2.deriv.toFixed(2)}${dTag}`, dCol, 'p2', true)}${sep()}${tok('target 1.00', INK.true, 'true')}`;
  }
  if (s.step === 6) {
    if (s.id === 'b18') {
      return `${tok('P₀ 1.00', INK.p0, 'p0')}${sep('  ')}${tok('P₁ 2.50', INK.p1, 'p1')}${sep('  ')}${tok('P₂ 3.63', INK.p2, 'p2')}${sep('  ')}${tok('P₃ 4.19', INK.p3, 'p3')}${sep('  ')}${tok('real 4.48', INK.true, 'true', true)}`;
    }
    if (s.id === 'b19') {
      const n = ev.ghostN ?? state.lessonDegN, yP = taylorE(1.5, n), yT = Math.exp(1.5), err = Math.abs(yT - yP);
      return `${tok(`n = ${n}`, INK.p2, 'p2', true)}${sep()}${tok(`guess = ${yP.toFixed(4)}`, INK.p2, 'p2')}${sep()}${tok(`miss ${err < 0.001 ? '<0.001' : err.toFixed(3)}`, err < 0.01 ? INK.p2 : INK.err, 'err', true)}`;
    }
    const c3 = ev.c3 ?? (1 / 6);
    const m3 = evaluateCoeffMatch({ value: c3, target: 1 / 6, derivFactor: 6, exactTol: 0.005, closeTol: 0.025 });
    const d3Col = m3.exact ? INK.p3 : m3.close ? INK.p0 : INK.err;
    const d3Tag = m3.exact ? ' (exact)' : m3.close ? ' (close)' : '';
    return `${tok(`c₃ = ${c3.toFixed(3)}`, INK.p3, 'p3', true)}${sep(' → ')}${tok(`6 × c₃ = ${m3.deriv.toFixed(2)}${d3Tag}`, d3Col, 'p3', true)}${sep()}${tok('target 1.00', INK.true, 'true')}`;
  }
  if (s.altMode === 'cosSym') {
    const n = ev.altN ?? 4, e2 = Math.abs(Math.cos(2) - taylorCos(2, n, 0));
    return `${tok('cos(x)', INK.true, 'true', true)}${sep()}${tok(`terms n = ${n}`, INK.p2, 'p2', true)}${sep()}${tok(`guess(2) = ${taylorCos(2, n, 0).toFixed(3)}`, INK.p2, 'p2')}${sep(' → ')}${tok(`miss ${e2.toFixed(3)}`, e2 < 0.05 ? INK.p2 : INK.err, 'err', true)}`;
  }
  if (s.altMode === 'cosShift') {
    const a = ev.altA ?? 0, curv = -Math.cos(a);
    return `${tok(`center a = ${a.toFixed(2)}`, INK.p0, 'p0', true)}${sep()}${tok(`f″(a) = ${curv.toFixed(2)}`, Math.abs(curv) < 0.14 ? INK.err : INK.p2, 'p2', true)}${sep()}${tok('recomputed f⁽ᵏ⁾(a)', INK.true, 'true')}`;
  }
  if (s.altMode === 'geomWall') {
    const n = ev.altN ?? state.lessonGeomN;
    return `${tok(`n = ${n}`, INK.p2, 'p2', true)}${sep()}${tok(`at 0.5 miss ${Math.abs(2 - taylorGeom(0.5, n)).toFixed(4)}`, INK.p2, 'p2')}${sep()}${tok(`at 1.2 → ${taylorGeom(1.2, n).toFixed(1)}`, INK.err, 'err', true)}`;
  }
  const c = state.expCurve, n = state.expN;
  const xP = c === 'geom' ? 0.5 : 1.5;
  const act = c === 'exp' ? Math.exp(xP) : c === 'cos' ? Math.cos(xP) : c === 'sin' ? Math.sin(xP) : 1 / (1 - xP);
  const pr = c === 'exp' ? taylorE(xP, n) : c === 'cos' ? taylorCos(xP, n, 0) : c === 'sin' ? taylorSin(xP, n) : taylorGeom(xP, n);
  return `${tok(c === 'geom' ? '1/(1−x)' : c === 'exp' ? 'eˣ' : `${c}(x)`, INK.true, 'true', true)}${sep()}${tok(`n = ${n}`, INK.p2, 'p2', true)}${sep()}${tok(`miss(${xP}) ${Math.abs(act - pr).toFixed(4)}`, Math.abs(act - pr) < 0.02 ? INK.p2 : INK.err, 'err', true)}`;
}

let lastLiveCueText: string | null = null;
function refreshLiveCue(s: Scene | null, u = 0, ev: Partial<EvalResult> = {}): void {
  const wrap = document.getElementById('tray-live-cue');
  const txtEl = document.getElementById('tray-live-cue-text');
  if (!wrap || !txtEl) return;
  const text = state.mode === 'lesson' && s ? getTeacherCue(s.id, u, ev) : '';
  if (text === lastLiveCueText) return;
  lastLiveCueText = text;
  txtEl.textContent = text;
  wrap.hidden = !text;
}

let lastPhU = -1;
let lastPulsePiece: PieceId | null = null;
function updateLiveReadoutOnly(s: Scene, ev: Partial<EvalResult>, u = 0, pu = 0): void {
  const el = document.getElementById('tray-readout-live');
  if (el && state.mode === 'lesson') {
    const html = buildLiveReadout(s, ev);
    const htmlChanged = html !== runtime.lastReadoutHtml;
    if (htmlChanged) {
      runtime.lastReadoutHtml = html;
      el.innerHTML = html;
      bindCrossHover(el);
    }
    const now = performance.now();
    const dCue = runtime.dragCue && runtime.dragCue.until > now ? runtime.dragCue : null;
    const pulsePiece: PieceId | null = dCue ? (dCue.kind === 't' ? 'p0' : dCue.kind === 'c2' ? 'p2' : 'p3') : null;
    if (htmlChanged || pulsePiece !== lastPulsePiece) {
      lastPulsePiece = pulsePiece;
      el.querySelectorAll<HTMLElement>('.tr-tok[data-piece]').forEach((tok) => {
        tok.classList.toggle('is-pulsing', Boolean(pulsePiece && tok.dataset.piece === pulsePiece));
      });
    }
  }
  if (state.mode === 'lesson') {
    const qPu = Math.round(clamp(pu, 0, 1) * 50) / 50;
    if (qPu !== lastPhU) {
      lastPhU = qPu;
      const actSeg = heroInner.querySelector<HTMLElement>('.ph-seg.is-active');
      if (actSeg) actSeg.style.setProperty('--ph-u', qPu.toFixed(2));
    }
    if (s.presets) {
      const k = s.presets.key;
      const curVal = k === 'lessonT'
        ? (state.overrideT ?? ev.drawT ?? null)
        : k === 'lessonC2'
          ? (state.overrideC2 ?? ev.c2 ?? null)
          : k === 'lessonC3'
            ? (state.overrideC3 ?? ev.c3 ?? null)
            : (state.overrideDegN ?? ev.ghostN ?? null);
      if (curVal !== null) {
        heroInner.querySelectorAll<HTMLButtonElement>('.preset-chip[data-pk]').forEach((b) => {
          const next = String(Math.abs(curVal - Number(b.dataset.pv)) < 0.01);
          if (b.getAttribute('aria-pressed') !== next) b.setAttribute('aria-pressed', next);
        });
      }
    }
    if (s.inlineSlider && document.activeElement?.id !== 'ls-sl') {
      const sl = heroInner.querySelector<HTMLInputElement>('#ls-sl');
      if (sl) {
        const cfg = s.inlineSlider;
        const cur = cfg.key === 'c2' ? (state.overrideC2 ?? ev.c2 ?? state.lessonC2) : (state.overrideDegN ?? ev.ghostN ?? state.lessonDegN);
        const curStr = String(cur);
        if (sl.value !== curStr) {
          sl.value = curStr;
          const row = sl.previousElementSibling;
          if (row && row.classList.contains('hero-slider-row')) {
            row.children[0].textContent = `${cfg.label} = ${cfg.key === 'c2' ? cur.toFixed(2) : cur}`;
            if (cfg.key === 'c2') {
              const m = evaluateCoeffMatch({ value: cur, target: 0.5, derivFactor: 2, exactTol: 0.005, closeTol: cfg.tol });
              row.children[1].textContent = m.exact ? 'Exact match (2c₂ = 1.00)' : m.close ? `Close (2c₂ = ${m.deriv.toFixed(2)})` : `2c₂ = ${m.deriv.toFixed(2)}`;
            } else {
              const hit = Math.abs(cur - cfg.target) <= cfg.tol;
              row.children[1].textContent = hit ? 'Locked right on' : `miss = ${Math.abs(Math.exp(1.5) - taylorE(1.5, cur)).toFixed(4)}`;
            }
          }
        }
      }
    }
  }
  refreshLiveCue(s, u, ev);
  refreshFocusBar();
}

function getActiveStage(): number {
  if (state.mode === 'lesson') {
    const { s } = getScene();
    return resolveEffectiveStage(s.notationStage ?? 0, state.labelLens);
  }
  return 4;
}

function buildFocusBarHtml(): string {
  const now = performance.now();
  const dCue = runtime.dragCue && runtime.dragCue.until > now ? runtime.dragCue : null;
  const pinned = state.pinnedPiece;
  const parts: string[] = [];
  if (pinned) {
    const meta = getPieceMeta(pinned, getActiveStage());
    if (meta) {
      const inSpace = document.body.classList.contains('in-space');
      const swCol = inSpace ? meta.spaceColor : meta.color;
      parts.push(`<span class="focus-chip" style="--fc:${swCol}"><span class="fc-dot"></span><span>Focused: <b>${meta.displayLabel}</b></span><button type="button" class="fc-clear" data-clear-pin="1" title="Clear focus (Esc)">×</button></span>`);
    }
  }
  if (dCue) {
    const txt = dCue.kind === 't'
      ? `Dragging on canvas · t = ${dCue.val.toFixed(2)}`
      : dCue.kind === 'c2'
        ? `Bending curve on canvas · c₂ = ${dCue.val.toFixed(2)}`
        : `Twisting curve on canvas · c₃ = ${dCue.val.toFixed(3)}`;
    parts.push(`<span class="drag-cue-pill">${txt}</span>`);
  }
  return parts.join('');
}

let lastFocusBarHtml = '';
function refreshFocusBar(): void {
  const bar = document.getElementById('tray-focus-bar');
  if (!bar) return;
  const html = buildFocusBarHtml();
  if (html === lastFocusBarHtml) return;
  lastFocusBarHtml = html;
  bar.innerHTML = html;
  bar.hidden = !html;
  bar.querySelector('[data-clear-pin]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    clearPin();
  });
}

function buildStatusRowHtml(): string {
  const offCam = !state.followTeacher;
  if (!state.pausedByUser && !offCam) return '';
  const bits: string[] = [];
  if (state.pausedByUser) bits.push('<span class="pause-note">Paused while exploring</span>');
  else if (offCam) bits.push('<span class="pause-note">Free camera</span>');
  if (offCam) bits.push('<button type="button" class="snap-view-btn" id="btn-snap-view">Snap back to view</button>');
  return bits.join('');
}

function refreshStatusRow(): void {
  const row = document.getElementById('tray-status-row');
  if (!row) return;
  const html = buildStatusRowHtml();
  row.innerHTML = html;
  row.hidden = !html;
  row.querySelector('#btn-snap-view')?.addEventListener('click', () => {
    setCam('follow');
    refreshStatusRow();
  });
}

function bindEquationTerms(root: ParentNode | null | undefined): void {
  if (!root) return;
  const eq = root.querySelector('.hero-eq');
  if (!eq) return;
  const colored = [...eq.querySelectorAll<HTMLElement>('span[style*="color"]')];
  for (const span of colored) {
    // Only tag the outermost span for a given colored term (avoids nested KaTeX boxes)
    if (span.parentElement?.closest('.eq-term')) continue;
    const piece = matchColorToPiece(span.style.color);
    if (!piece) continue;
    span.dataset.piece = piece;
    span.classList.add('eq-term');
    span.title = 'Hover to highlight · click to pin';
  }
}

function pulseSliderCue(piece: PieceId): void {
  runtime.sliderCue = { piece, until: performance.now() + 1150 };
  syncCrossHighlight();
}

runtime.onPinChange = () => {
  refreshFocusBar();
  syncCrossHighlight();
};
runtime.onFocusChange = (focus) => {
  if (focus) {
    const meta = getPieceMeta(focus, getActiveStage());
    if (meta && state.hoverAnchor !== 'inset') {
      runtime.activeAnchorKey = meta.anchor;
      runtime.activeAnchorInk = meta.color;
    }
  } else if (state.mode === 'lesson') {
    const { s } = getScene();
    const ph = s.phrases[clamp(state.lastPhrase, 0, s.phrases.length - 1)];
    runtime.activeAnchorKey = state.hoverAnchor || ph?.anchor || 'ptA';
    runtime.activeAnchorInk = ph?.ink || s.accent || INK.p0;
  }
  syncCrossHighlight();
};

function updateTether(anchorKey: AnchorKey, inkCol: string, hideAllFlag = false): void {
  const hideAll = (): void => {
    tetherPath.style.opacity = '0';
    tetherOrigin.style.opacity = '0';
    tetherDot.style.opacity = '0';
    tetherArrow.style.opacity = '0';
  };
  if (hideAllFlag || state.trayHidden || window.innerWidth < 720) { hideAll(); return; }
  const tr = heroCard.getBoundingClientRect();
  let tx: number | null = null;
  let ty: number | null = null;
  let toCard = false;
  if (anchorKey === 'inset' && linkedInsetEl.classList.contains('is-open')) {
    const ir = linkedInsetEl.getBoundingClientRect();
    tx = ir.left - 3; ty = ir.top + ir.height * 0.42; toCard = true;
  } else {
    const wp = runtime.anchorPts[anchorKey] || runtime.anchorPts.ptA;
    if (wp) {
      const v = wp.clone().project(camera);
      if (v.z >= -1 && v.z <= 1) {
        tx = (v.x * 0.5 + 0.5) * window.innerWidth;
        ty = (-v.y * 0.5 + 0.5) * window.innerHeight;
      }
    }
  }
  if (tx === null || ty === null) { hideAll(); return; }

  // Avoid slicing across visible axis titles, height ticks, or anchor cards
  const obstacleIds = toCard
    ? ['ax-h', 'tk-h4', 'tk-h3', 'tip-true', 'tip-p2', 'tip-p3', 'gap']
    : ['ax-h', 'tk-h1', 'tk-h2', 'tk-h3', 'tk-h4'];
  const obstacles = obstacleIds.map((id) => getLabelRect(id)).filter((r): r is NonNullable<typeof r> => r !== null);

  const route = computeTetherRoute({
    trayRect: tr,
    targetX: tx,
    targetY: ty,
    toCard,
    obstacles,
  });
  if (!route) { hideAll(); return; }

  const inSpace = document.body.classList.contains('in-space');
  const spaceMap: Record<string, string> = {
    '#1e4b85': '#92c0f0', '#7d5a1c': '#e6c57a', '#573a78': '#cdb5ea',
    '#265c48': '#8ecfb4', '#1a5663': '#8ad0dc', '#8b3626': '#eba08e',
  };
  const strokeCol = (inSpace && spaceMap[String(inkCol).toLowerCase()]) || inkCol;
  const isPinnedOrLit = Boolean(getFocusPiece());

  tetherPath.setAttribute('d', `M ${route.sx.toFixed(1)} ${route.sy.toFixed(1)} Q ${route.cx.toFixed(1)} ${route.cy.toFixed(1)} ${route.ex.toFixed(1)} ${route.ey.toFixed(1)}`);
  tetherPath.style.stroke = strokeCol;
  tetherPath.style.opacity = toCard
    ? (state.hoverAnchor === 'inset' ? '0.56' : '0.34')
    : (isPinnedOrLit ? '0.52' : (inSpace ? '0.34' : '0.28'));
  tetherOrigin.setAttribute('cx', route.sx.toFixed(1));
  tetherOrigin.setAttribute('cy', route.sy.toFixed(1));
  tetherOrigin.style.fill = strokeCol;
  tetherOrigin.style.opacity = isPinnedOrLit ? '0.72' : '0.48';
  tetherArrow.setAttribute('transform', `translate(${route.ex.toFixed(1)}, ${route.ey.toFixed(1)}) rotate(${route.ang.toFixed(1)})`);
  tetherArrow.style.fill = strokeCol;
  tetherArrow.style.opacity = toCard ? '0.58' : '0';
  if (toCard) {
    tetherDot.style.opacity = '0';
  } else {
    tetherDot.setAttribute('cx', tx.toFixed(1));
    tetherDot.setAttribute('cy', ty.toFixed(1));
    tetherDot.setAttribute('r', isPinnedOrLit ? '3.5' : '2.8');
    tetherDot.style.fill = strokeCol;
    tetherDot.style.opacity = isPinnedOrLit ? '0.92' : '0.72';
  }
}

// Build timeline scene tick marks
document.getElementById('scrub-ticks')!.innerHTML = SCENES.slice(1).map((s) =>
  `<span class="scrub-tick" style="left:${((s.start / TOTAL_DUR) * 100).toFixed(2)}%"></span>`
).join('');

function renderHeroCard(sceneObj: Scene = getScene().s, phraseIdx = 0): void {
  if (state.mode === 'lesson') {
    const s = sceneObj;
    const activePh = s.phrases[clamp(phraseIdx, 0, s.phrases.length - 1)];
    const uNow = clamp((state.elapsed - s.start) / s.dur, 0, 1);
    const settling = uNow > s.raw / s.dur;
    heroCard.style.setProperty('--card-accent', s.accent || INK.p0);
    trayStepEl.textContent = `Act ${s.step} / 8`;
    trayTitleEl.textContent = STEP_TITLES[s.step - 1] || s.label;
    trayProgFill.style.width = `${(uNow * 100).toFixed(1)}%`;
    trayProgFill.classList.toggle('is-settle', settling);
    if (!state.hoverAnchor) {
      runtime.activeAnchorKey = activePh.anchor || 'ptA';
      runtime.activeAnchorInk = activePh.ink || s.accent || INK.p0;
    }

    const proseHtml = s.phrases.map((ph, i) => {
      const cls = i === phraseIdx ? 'is-active' : i < phraseIdx ? 'is-past' : '';
      return `<span class="ph-seg ${cls}" data-anchor="${ph.anchor || 'ptA'}" data-piece="${ph.piece || ''}" data-ink="${ph.ink}" style="--seg-c:${ph.ink}">${formatPhraseText(ph)}</span>`;
    }).join(' ');

    let extraHtml = '';
    if (s.inlineSlider) {
      const cfg = s.inlineSlider;
      const cur = cfg.key === 'c2'
        ? (state.overrideC2 ?? runtime.lastEvSnap?.c2 ?? state.lessonC2)
        : (state.overrideDegN ?? runtime.lastEvSnap?.ghostN ?? state.lessonDegN);
      const mCfg = cfg.key === 'c2'
        ? evaluateCoeffMatch({ value: cur, target: 0.5, derivFactor: 2, exactTol: 0.005, closeTol: cfg.tol })
        : null;
      const hitLbl = mCfg
        ? (mCfg.exact ? 'Exact match (2c₂ = 1.00)' : mCfg.close ? `Close (2c₂ = ${mCfg.deriv.toFixed(2)})` : `2c₂ = ${mCfg.deriv.toFixed(2)}`)
        : (Math.abs(cur - cfg.target) <= cfg.tol ? 'Locked right on' : `miss = ${Math.abs(Math.exp(1.5) - taylorE(1.5, cur)).toFixed(4)}`);
      extraHtml += `<div class="chk-box">
        <div class="hero-slider-row"><span>${cfg.label} = ${cfg.key === 'c2' ? cur.toFixed(2) : cur}</span><span>${hitLbl}</span></div>
        <input class="hero-slider" id="ls-sl" type="range" min="${cfg.min}" max="${cfg.max}" step="${cfg.step}" value="${cur}">
      </div>`;
    }
    if (s.presets) {
      const k = s.presets.key;
      const curVal = k === 'lessonT'
        ? state.overrideT
        : k === 'lessonC2'
          ? (state.overrideC2 ?? runtime.lastEvSnap?.c2 ?? (s.inlineSlider?.key === 'c2' ? state.lessonC2 : null))
          : k === 'lessonC3'
            ? (state.overrideC3 ?? runtime.lastEvSnap?.c3 ?? null)
            : (state.overrideDegN ?? runtime.lastEvSnap?.ghostN ?? (s.inlineSlider?.key === 'degN' ? state.lessonDegN : null));
      extraHtml += `<div class="tray-presets"><span class="preset-lbl">${s.presets.label} =</span>${
        s.presets.items.map(([lbl, val]) => `<button class="preset-chip" data-pk="${k}" data-pv="${val}" aria-pressed="${curVal !== null && Math.abs(curVal - val) < 0.01}">${lbl}</button>`).join('')
      }</div>`;
    }
    if (s.step === 1 || s.step === 3 || s.step === 6) {
      if (state.trayMode === 'auto' && !state.trayHidden) {
        const scriptOpen = document.getElementById('drawer-script')!.classList.contains('is-open');
        if (!scriptOpen) { heroCard.style.left = ''; heroCard.style.top = ''; }
      }
    }
    if (s.step === 5 && state.trayMode === 'auto' && !state.trayHidden && !document.getElementById('drawer-script')!.classList.contains('is-open') && window.innerWidth >= 1180) {
      heroCard.style.top = '88px';
    }
    if (s.inlineExplorer) {
      extraHtml += `<div class="chk-box">
        <div class="hero-choices">
          ${([['exp', 'eˣ'], ['cos', 'cos'], ['sin', 'sin'], ['geom', '1/(1−x)']] as const).map(([id, lbl]) =>
            `<button class="hero-chip" data-expc="${id}" aria-pressed="${state.expCurve === id}">${lbl}</button>`).join('')}
        </div>
        <div class="hero-slider-row"><span>degree n = ${state.expN}</span><span>live 3D explorer</span></div>
        <input class="hero-slider" id="exp-n" type="range" min="0" max="7" step="1" value="${state.expN}">
      </div>`;
    }
    const wiBtns = (s.whatIf || []).map((w, i) =>
      `<button class="why-toggle ${state.activeWhatIf === i ? 'is-active' : ''}" data-wi="${i}">${state.activeWhatIf === i ? 'Restore' : w.label}</button>`
    ).join('');
    const wiBox = (state.activeWhatIf !== null && s.whatIf?.[state.activeWhatIf])
      ? `<div class="why-box"><b>Counterfactual: ${s.whatIf[state.activeWhatIf].label}</b>${s.whatIf[state.activeWhatIf].outcome}</div>` : '';

    const LAB_HINTS: Record<string, string> = {
      b03: 'Try Zoom ×10 or ×100 bottom-right anytime to see the path flatten right beside Start.',
      b09: 'Tip: Drag directly on the horizontal time line to slide forward or backward.',
      b19: 'Error Band is on for this beat — toggle Error Band bottom-right anytime.',
      b20: 'Watch the brass pendulum beside the wave — its gentle swing traces cos(x).',
      b26: 'Turn on Sound or Voice bottom-right anytime while you explore.',
    };
    const hintText = LAB_HINTS[s.id] || '';
    if (state.narrateOn && state.playing && activePh?.text) {
      speakNarration({ enabled: true, text: activePh.text, key: `${s.id}-${phraseIdx}` });
    }
    const readoutHtml = buildLiveReadout(s, runtime.lastEvSnap);
    const activeEq = state.labelLens === 'words' && s.eqWords !== undefined ? s.eqWords : s.eq;

    heroInner.innerHTML = `
      <div class="tray-prose">${proseHtml}${settling ? '<span class="settle-dot" title="Pause & absorb"></span>' : ''}</div>
      ${activeEq ? `<div class="hero-eq">${renderTex(activeEq, s.sub)}</div>` : ''}
      ${readoutHtml ? `<div class="tray-readout" id="tray-readout-live">${readoutHtml}</div>` : ''}
      ${extraHtml}
      ${hintText ? `<div class="lab-hint">${hintText}</div>` : ''}
      <div class="hero-why-row">
        <button class="why-toggle" id="btn-why">${state.whyOpen ? 'Hide why' : 'Why?'}</button>
        ${wiBtns}
        ${state.whyOpen ? `<div class="why-box"><b>${s.whyQ}</b>${s.whyA}</div>` : ''}
        ${wiBox}
      </div>`;
    refreshFocusBar();
    refreshStatusRow();
    heroInner.querySelectorAll<HTMLElement>('.ph-seg').forEach((el) => {
      const focusSeg = (): void => {
        const anchor = el.dataset.anchor as AnchorKey | undefined;
        const piece = el.dataset.piece as PieceId | undefined;
        state.hoverAnchor = anchor || null;
        runtime.activeAnchorKey = anchor || 'ptA';
        runtime.activeAnchorInk = el.dataset.ink || INK.p0;
        if (piece) setHoverPiece(piece);
        else syncCrossHighlight();
        updateTether(runtime.activeAnchorKey, runtime.activeAnchorInk);
      };
      el.addEventListener('pointerenter', focusSeg);
      el.addEventListener('click', (e) => {
        focusSeg();
        if (el.dataset.piece) e.stopPropagation();
      });
      el.addEventListener('pointerleave', () => {
        state.hoverAnchor = null;
        const piece = el.dataset.piece as PieceId | undefined;
        if (piece && state.hoverPiece === piece) setHoverPiece(null);
        else {
          runtime.activeAnchorKey = activePh.anchor || 'ptA';
          runtime.activeAnchorInk = activePh.ink || s.accent || INK.p0;
          syncCrossHighlight();
        }
        updateTether(runtime.activeAnchorKey, runtime.activeAnchorInk);
      });
    });
    heroInner.querySelectorAll<HTMLButtonElement>('[data-pk]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.pk, v = Number(b.dataset.pv);
      setPlaying(false, true);
      if (k === 'lessonT') { state.overrideT = v; state.snapCam = true; pulseSliderCue('p0'); }
      else if (k === 'lessonC2') { state.overrideC2 = v; state.lessonC2 = v; pulseSliderCue('p2'); }
      else if (k === 'lessonC3') { state.overrideC3 = v; pulseSliderCue('p3'); }
      else if (k === 'lessonDegN') { state.overrideDegN = v; state.lessonDegN = v; pulseSliderCue('err'); }
      renderHeroCard(s, phraseIdx);
    }));
    heroInner.querySelector('#btn-why')?.addEventListener('click', () => { state.whyOpen = !state.whyOpen; renderHeroCard(s, phraseIdx); });
    heroInner.querySelectorAll<HTMLButtonElement>('[data-wi]').forEach((b) => b.addEventListener('click', () => {
      const i = Number(b.dataset.wi);
      state.activeWhatIf = state.activeWhatIf === i ? null : i;
      if (s.whatIf?.[i]?.key === 'geomN') {
        state.lessonGeomN = state.activeWhatIf !== null ? 8 : 4;
      }
      setPlaying(false, state.activeWhatIf !== null);
      renderHeroCard(s, phraseIdx);
    }));
    heroInner.querySelector<HTMLInputElement>('#ls-sl')?.addEventListener('input', (e) => {
      const input = e.target as HTMLInputElement;
      setPlaying(false, true);
      if (s.inlineSlider?.key === 'c2') {
        state.lessonC2 = Number(input.value); state.overrideC2 = state.lessonC2;
        pulseSliderCue('p2');
      } else {
        state.lessonDegN = Number(input.value); state.overrideDegN = state.lessonDegN;
        pulseSliderCue('err');
      }
      renderHeroCard(s, phraseIdx);
      heroInner.querySelector<HTMLInputElement>('#ls-sl')?.focus();
    });
    heroInner.querySelectorAll<HTMLButtonElement>('[data-expc]').forEach((b) => b.addEventListener('click', () => {
      state.expCurve = b.dataset.expc as ExpCurveId;
      renderHeroCard(s, phraseIdx);
    }));
    heroInner.querySelector<HTMLInputElement>('#exp-n')?.addEventListener('input', (e) => {
      const input = e.target as HTMLInputElement;
      setPlaying(false, true);
      state.expN = Number(input.value);
      pulseSliderCue('p2');
      renderHeroCard(s, phraseIdx);
      heroInner.querySelector<HTMLInputElement>('#exp-n')?.focus();
    });
    bindEquationTerms(heroInner);
    bindCrossHover(heroInner);
    return;
  }

  if (state.mode === 'example') {
    heroCard.style.setProperty('--card-accent', INK.true);
    trayStepEl.textContent = `EX ${state.exTask + 1} / 3`;
    trayTitleEl.textContent = ['Blind Forecast', 'Recenter cos(x)', 'Convergence Wall'][state.exTask];
    trayProgFill.style.width = `${(((state.exTask + 1) / 3) * 100).toFixed(0)}%`;
    trayProgFill.classList.remove('is-settle');
    runtime.activeAnchorKey = state.exTask === 0 ? 'forecast' : state.exTask === 1 ? 'altCenter' : 'altPole';
    runtime.activeAnchorInk = state.exTask === 2 ? INK.err : INK.true;
    refreshLiveCue(null);
    const stepBar = `<div class="hero-stepper">
      <div class="hero-eyebrow" style="margin:0">Example ${state.exTask + 1}/3</div>
      <div class="hero-choices">
        ${[0, 1, 2].map((i) => `<button class="hero-chip" data-ext="${i}" aria-pressed="${state.exTask === i}">${['eᵗ', 'cos', '1/(1−x)'][i]}</button>`).join('')}
      </div></div>`;
    if (state.exTask === 0) {
      const est = taylorE(1.5, state.exDeg), err = Math.abs(Math.exp(1.5) - est);
      heroInner.innerHTML = `${stepBar}<h2>Blind Forecast at t = 1.5</h2>
        <div class="hero-eq">${renderTex(`P_${state.exDeg}(1.5) = ${est.toFixed(3)}`)}</div>
        <div class="hero-controls">
          <div class="hero-choices">${[0, 1, 2, 3].map((d) => `<button class="hero-chip" data-exd="${d}" aria-pressed="${state.exDeg === d}">P${d}</button>`).join('')}</div>
          <button class="hero-btn" id="btn-ex-rev">${state.exReveal ? 'Re-hide clouds' : 'Predict & lift clouds'}</button>
          ${state.exReveal ? `<div class="hero-feedback ${err < 0.35 ? 'ok' : ''}">True <b>e¹·⁵ = 4.482</b> · error = <b>${err.toFixed(3)}</b>. Higher derivatives lock tighter near A!</div>` : `<div class="hero-feedback">Commit to a forecast degree before lifting the clouds above t = 1.5.</div>`}
        </div>`;
      heroInner.querySelectorAll<HTMLButtonElement>('[data-exd]').forEach((b) => b.addEventListener('click', () => { state.exDeg = Number(b.dataset.exd); renderHeroCard(); }));
      heroInner.querySelector('#btn-ex-rev')?.addEventListener('click', () => { state.exReveal = !state.exReveal; renderHeroCard(); });
    } else if (state.exTask === 1) {
      const a = state.cosA, curv = -Math.cos(a), flat = Math.abs(curv) < 0.14;
      heroInner.innerHTML = `${stepBar}<h2>Recenter cos(x) at a</h2>
        <div class="hero-eq">${renderTex(`\\begin{aligned}T_2(x)=\\;&\\cos(a)-\\sin(a)(x-a)\\\\&-\\tfrac{\\cos(a)}{2}(x-a)^2\\end{aligned}`)}</div>
        <div class="hero-controls">
          <div class="hero-slider-row"><span>a = ${a.toFixed(2)} rad</span><span>f″(a) = ${curv.toFixed(2)}</span></div>
          <input class="hero-slider" id="sl-cosa" type="range" min="0" max="3.14" step="0.02" value="${a}">
          <div class="hero-choices">
            <button class="hero-chip" data-seta="0">Peak (0)</button>
            <button class="hero-chip" data-seta="1.57">Inflection (π/2)</button>
            <button class="hero-chip" data-seta="3.0">Trough (3.0)</button>
          </div>
          <div class="hero-feedback ${flat ? 'warn' : 'ok'}">${flat ? 'Inflection trap! At a = π/2, cos(a) = 0 so the recomputed quadratic term vanishes — T₂ flattens into a straight line while the naive (x → x − a) parabola stays bent!' : `Dashed plum shows a naive x → (x − a) shift that keeps stale f⁽ᵏ⁾(0) coefficients. Recomputing f⁽ᵏ⁾(a) at a = ${a.toFixed(2)} matches both slope and bend locally.`}</div>
        </div>`;
      heroInner.querySelector<HTMLInputElement>('#sl-cosa')?.addEventListener('input', (e) => { state.cosA = Number((e.target as HTMLInputElement).value); pulseSliderCue('p0'); renderHeroCard(); heroInner.querySelector<HTMLInputElement>('#sl-cosa')?.focus(); });
      heroInner.querySelectorAll<HTMLButtonElement>('[data-seta]').forEach((b) => b.addEventListener('click', () => { state.cosA = Number(b.dataset.seta); renderHeroCard(); }));
    } else {
      const n = state.geomN, inVal = taylorGeom(0.5, n), outVal = taylorGeom(1.2, n);
      heroInner.innerHTML = `${stepBar}<h2>Real-Line Cliff · 1/(1−x)</h2>
        <div class="hero-eq">${renderTex(`\\frac{1}{1-x} = \\sum_{k=0}^{n} x^k \\quad (-1<x<1)`)}</div>
        <div class="hero-controls">
          <div class="hero-slider-row"><span>terms n = ${n}</span><span>safe (−1, 1)</span></div>
          <input class="hero-slider" id="sl-gn" type="range" min="0" max="7" step="1" value="${n}">
          <div class="hero-feedback ${n >= 4 ? 'warn' : ''}">Inside (x = 0.5): <b>${inVal.toFixed(3)}</b> → 2.000.<br>Outside (x = 1.2): <b>${outVal.toFixed(2)}</b> — exploding! At x = 1, 1/0 makes a cliff, stopping our safe window at −1 and +1.</div>
        </div>`;
      heroInner.querySelector<HTMLInputElement>('#sl-gn')?.addEventListener('input', (e) => { state.geomN = Number((e.target as HTMLInputElement).value); pulseSliderCue('p2'); renderHeroCard(); heroInner.querySelector<HTMLInputElement>('#sl-gn')?.focus(); });
    }
    bindEquationTerms(heroInner);
    bindCrossHover(heroInner);
    heroInner.querySelectorAll<HTMLButtonElement>('[data-ext]').forEach((b) => b.addEventListener('click', () => {
      state.exTask = Number(b.dataset.ext); state.exReveal = false;
      if (!state.followTeacher) setCam(state.exTask === 0 ? 'fan' : 'shore');
      renderHeroCard();
    }));
    return;
  }

  // Constructivist Exercise 1/4
  heroCard.style.setProperty('--card-accent', INK.p2);
  const k = state.taskIdx;
  trayStepEl.textContent = `Q ${k + 1} / 4`;
  trayTitleEl.textContent = ['Tune Curvature c₂', 'Repair Overshoot c₃', 'Match cos(x) Peak', 'sin(θ) Arm Budget'][k];
  trayProgFill.style.width = `${(((k + 1) / 4) * 100).toFixed(0)}%`;
  trayProgFill.classList.remove('is-settle');
  runtime.activeAnchorKey = k < 2 ? 'inset' : k === 2 ? 'altCenter' : 'altProbe';
  runtime.activeAnchorInk = k < 2 ? INK.p2 : INK.err;
  refreshLiveCue(null);
  const exTabs = `<div class="hero-stepper">
    <div class="hero-eyebrow" style="margin:0">Exercise ${k + 1}/4</div>
    <div class="hero-choices">
      ${[0, 1, 2, 3].map((i) => `<button class="hero-chip" data-tk="${i}" aria-pressed="${k === i}">${['c₂', 'c₃', 'cos', 'sin'][i]}${state.exDone[i] ? ' ✓' : ''}</button>`).join('')}
    </div></div>`;

  if (k === 0) {
    const est = taylorE(1.5, 2, state.c2);
    heroInner.innerHTML = `${exTabs}<h2>Tune Curvature c₂ on eᵗ</h2>
      <div class="hero-eq">${renderTex(`P_2(t) = 1 + t + \\textcolor{#265c48}{c_2}\\,t^2`)}</div>
      <div class="hero-controls">
        <div class="hero-slider-row"><span>c₂ = ${state.c2.toFixed(2)}</span><span>P₂(1.5) = ${est.toFixed(3)}</span></div>
        <input class="hero-slider" id="sl-t" type="range" min="0" max="1" step="0.01" value="${state.c2}">
        <div style="display:flex;gap:7px"><button class="hero-btn" id="btn-chk">Check</button><button class="hero-btn ghost" id="btn-nxt">Next →</button></div>
        ${state.exMsg ? `<div class="hero-feedback ${state.exOk ? 'ok' : 'warn'}">${state.exMsg}</div>` : `<div class="hero-feedback">Watch the <b>Derivative View</b> top-right: pivot P′(t) tangent to eᵗ at (0, 1).</div>`}
      </div>`;
    heroInner.querySelector<HTMLInputElement>('#sl-t')?.addEventListener('input', (e) => { state.c2 = Number((e.target as HTMLInputElement).value); pulseSliderCue('p2'); renderHeroCard(); heroInner.querySelector<HTMLInputElement>('#sl-t')?.focus(); });
    heroInner.querySelector('#btn-chk')?.addEventListener('click', () => {
      const m = evaluateCoeffMatch({ value: state.c2, target: 0.5, derivFactor: 2, exactTol: 0.005, closeTol: 0.035 });
      state.exOk = m.exact;
      if (m.exact) {
        state.exDone[0] = true;
        state.exMsg = 'Exact! Dividing by 2! = 2 gives 2(½) = 1.00 = f″(0), matching the ½at² triangle.';
      } else if (m.close) {
        state.exMsg = `Close! Your second derivative is 2c₂ = ${m.deriv.toFixed(2)} (not 1.00 yet). Set c₂ = 0.50 for an exact match.`;
      } else {
        state.exMsg = `Your slope in f′(t) is 2c₂ = ${m.deriv.toFixed(2)}, but e⁰ = 1.00. Adjust c₂ until P′ kisses eᵗ.`;
      }
      renderHeroCard();
    });
  } else if (k === 1) {
    const est = taylorE(1.5, 3, 0.5, state.c3);
    heroInner.innerHTML = `${exTabs}<h2>Repair Jerk Overshoot c₃</h2>
      <div class="hero-eq">${renderTex(`P_3(t) = 1 + t + \\tfrac{t^2}{2} + \\textcolor{#1a5663}{c_3}\\,t^3`)}</div>
      <div class="hero-controls">
        <div class="hero-slider-row"><span>c₃ = ${state.c3.toFixed(3)}</span><span>P₃(1.5) = ${est.toFixed(3)}</span></div>
        <input class="hero-slider" id="sl-t" type="range" min="0" max="0.45" step="0.005" value="${state.c3}">
        <div style="display:flex;gap:7px"><button class="hero-btn" id="btn-chk">Check</button><button class="hero-btn ghost" id="btn-nxt">Next →</button></div>
        ${state.exMsg ? `<div class="hero-feedback ${state.exOk ? 'ok' : 'warn'}">${state.exMsg}</div>` : `<div class="hero-feedback">Starts broken at <b>c₃ = 0.33</b> (common 1/3 trap!). Watch <b>2nd Derivative View</b> top-right.</div>`}
      </div>`;
    heroInner.querySelector<HTMLInputElement>('#sl-t')?.addEventListener('input', (e) => { state.c3 = Number((e.target as HTMLInputElement).value); pulseSliderCue('p3'); renderHeroCard(); heroInner.querySelector<HTMLInputElement>('#sl-t')?.focus(); });
    heroInner.querySelector('#btn-chk')?.addEventListener('click', () => {
      const m = evaluateCoeffMatch({ value: state.c3, target: 1 / 6, derivFactor: 6, exactTol: 0.005, closeTol: 0.022 });
      state.exOk = m.exact;
      if (m.exact) {
        state.exDone[1] = true;
        state.exMsg = 'Exact! Dividing by 3! = 6 yields 0.167 (6c₃ = 1.00), cutting remaining error at t = 1.5 to 0.294.';
      } else if (m.close) {
        state.exMsg = `Close! Your third derivative is 6c₃ = ${m.deriv.toFixed(2)} (not 1.00 yet). Set c₃ = 0.165–0.170 (≈ 1/6) for an exact match.`;
      } else {
        state.exMsg = `Currently 6c₃ = ${m.deriv.toFixed(2)} ≠ 1.00. Remember differentiating t³ brings down 3×2×1 = 6!`;
      }
      renderHeroCard();
    });
  } else if (k === 2) {
    heroInner.innerHTML = `${exTabs}<h2>Twist: Match cos(x) Peak</h2>
      <div class="hero-eq">${renderTex(`P(x) = 1 + \\textcolor{#265c48}{c_2}\\,x^2\\quad\\text{vs}\\;\\cos(x)`)}</div>
      <div class="hero-controls">
        <div class="hero-slider-row"><span>c₂ = ${state.cosC2.toFixed(2)}</span><span>P″(0) = ${(2 * state.cosC2).toFixed(2)}</span></div>
        <input class="hero-slider" id="sl-t" type="range" min="-1.0" max="0.6" step="0.02" value="${state.cosC2}">
        <div style="display:flex;gap:7px"><button class="hero-btn" id="btn-chk">Check</button><button class="hero-btn ghost" id="btn-nxt">Next →</button></div>
        ${state.exMsg ? `<div class="hero-feedback ${state.exOk ? 'ok' : 'warn'}">${state.exMsg}</div>` : `<div class="hero-feedback">Not every Taylor term is positive! Flip curvature downward to kiss the peak of cos(x).</div>`}
      </div>`;
    heroInner.querySelector<HTMLInputElement>('#sl-t')?.addEventListener('input', (e) => { state.cosC2 = Number((e.target as HTMLInputElement).value); pulseSliderCue('p2'); renderHeroCard(); heroInner.querySelector<HTMLInputElement>('#sl-t')?.focus(); });
    heroInner.querySelector('#btn-chk')?.addEventListener('click', () => {
      const m = evaluateCoeffMatch({ value: state.cosC2, target: -0.5, derivFactor: 2, exactTol: 0.005, closeTol: 0.04 });
      state.exOk = m.exact;
      if (m.exact) {
        state.exDone[2] = true;
        state.exMsg = 'Exact! Since cos″(0) = −1.00, dividing by 2! gives c₂ = −0.50 → T₂(x) = 1 − ½x².';
      } else if (m.close) {
        state.exMsg = `Close! Your P″(0) is ${m.deriv.toFixed(2)} (not −1.00 yet). Set c₂ = −0.50 for an exact match.`;
      } else {
        state.exMsg = `At x = 0, cos(x) bends downward (cos″(0) = −1.00). Your P″(0) = ${m.deriv.toFixed(2)}.`;
      }
      renderHeroCard();
    });
  } else {
    const th = state.sinTheta, e1 = Math.abs(Math.sin(th) - th), e3 = Math.abs(Math.sin(th) - (th - Math.pow(th, 3) / 6));
    heroInner.innerHTML = `${exTabs}<h2>Transfer: sin(θ) Arm Budget</h2>
      <div class="hero-eq">${renderTex(`T_1(\\theta)=\\theta\\quad\\text{vs}\\quad T_3(\\theta)=\\theta-\\tfrac{\\theta^3}{6}`)}</div>
      <div class="hero-controls">
        <div class="hero-slider-row"><span>θ = ${th.toFixed(2)} rad</span><span>T₁ err = ${e1.toFixed(3)}</span></div>
        <input class="hero-slider" id="sl-t" type="range" min="0.1" max="1.6" step="0.02" value="${th}">
        <div style="display:flex;gap:7px"><button class="hero-btn" id="btn-chk">Pin 0.05 Limit</button></div>
        ${state.exMsg ? `<div class="hero-feedback ${state.exOk ? 'ok' : 'warn'}">${state.exMsg}</div>` : `<div class="hero-feedback">Slide θ to the largest angle where <b>|sin θ − θ| ≤ 0.05</b>. T₃ error right now: <b>${e3.toFixed(4)}</b>.</div>`}
      </div>`;
    heroInner.querySelector<HTMLInputElement>('#sl-t')?.addEventListener('input', (e) => { state.sinTheta = Number((e.target as HTMLInputElement).value); pulseSliderCue('err'); renderHeroCard(); heroInner.querySelector<HTMLInputElement>('#sl-t')?.focus(); });
    heroInner.querySelector('#btn-chk')?.addEventListener('click', () => {
      state.exOk = th >= 0.60 && th <= 0.72;
      if (state.exOk) state.exDone[3] = true;
      state.exMsg = state.exOk ? `Spot on! Near θ ≈ 0.67 rad (~38°), T₁ hits the 0.05 error limit — while T₃ stays accurate to ${e3.toFixed(4)}!` : `At θ = ${th.toFixed(2)}, T₁ error is ${e1.toFixed(3)} (target ≈ 0.050 near θ ≈ 0.67 rad).`;
      renderHeroCard();
    });
  }
  bindEquationTerms(heroInner);
  bindCrossHover(heroInner);
  heroInner.querySelectorAll<HTMLButtonElement>('[data-tk]').forEach((b) => b.addEventListener('click', () => {
    state.taskIdx = Number(b.dataset.tk); state.exMsg = ''; state.exOk = false;
    if (!state.followTeacher) setCam(state.taskIdx < 2 ? 'plates' : 'shore');
    renderHeroCard();
  }));
  heroInner.querySelector('#btn-nxt')?.addEventListener('click', () => {
    state.taskIdx = Math.min(3, state.taskIdx + 1); state.exMsg = ''; state.exOk = false;
    if (!state.followTeacher) setCam(state.taskIdx < 2 ? 'plates' : 'shore');
    renderHeroCard();
  });
}

function syncDrawerActiveScene(idx: number): void {
  const btns = document.querySelectorAll<HTMLButtonElement>('#script-list .scene-btn[data-jmp]');
  for (let i = 0; i < btns.length; i++) {
    const b = btns[i];
    const active = Number(b.dataset.jmp) === idx && state.mode === 'lesson';
    if (b.classList.contains('is-active') !== active) b.classList.toggle('is-active', active);
  }
}

function jumpToScene(nextIdx: number): void {
  const idx = clamp(nextIdx, 0, SCENES.length - 1);
  const sc = SCENES[idx];
  state.mode = 'lesson';
  syncModeTabs();
  clearOverrides();
  state.elapsed = sc.start + 0.02;
  state.lastIdx = idx;
  state.lastPhrase = 0;
  state.activeWhatIf = null;
  state.hoverAnchor = null;
  runtime.lastReadoutHtml = '';
  lastPhU = -1;
  if (sc.id === 'b14') state.lessonC2 = 0.5;
  state.snapCam = true;
  state.snapSpace = true;
  if (!state.followTeacher) setCam(sc.cam);
  const nextTop = `Taylor Series 3D · ${sc.label}`;
  if (topScene.textContent !== nextTop) topScene.textContent = nextTop;
  syncDrawerActiveScene(idx);
  const ev0 = sc.eval ? sc.eval(0) : {};
  runtime.lastEvSnap = Object.assign({}, runtime.lastEvSnap || {}, ev0);
  renderHeroCard(sc, 0);
  refreshLiveCue(sc, 0, ev0);
}

function renderDrawers(): void {
  const { idx } = getScene();
  document.getElementById('script-list')!.innerHTML = SCENES.map((s, i) => `
    <button class="scene-btn ${i === idx && state.mode === 'lesson' ? 'is-active' : ''}" data-jmp="${i}">
      <span class="num">${String(i + 1).padStart(2, '0')}</span>
      <span><div class="ttl">${s.label}</div><div class="sub">${s.sub}</div></span>
      <span class="dot" style="background:${s.dot}"></span>
    </button>`).join('');
  document.querySelectorAll<HTMLButtonElement>('[data-jmp]').forEach((b) => b.addEventListener('click', () => {
    jumpToScene(Number(b.dataset.jmp));
  }));
  document.getElementById('math-drawer-body')!.innerHTML = ([
    ['p0', HEX.p0, 'P_0 = 1', '1.000'],
    ['p1', HEX.p1, 'P_1 = 1 + t', '2.500'],
    ['p2', HEX.p2, 'P_2 = 1 + t + \\tfrac{t^2}{2!}', '3.625'],
    ['p3', HEX.p3, 'P_3 = 1 + t + \\tfrac{t^2}{2!} + \\tfrac{t^3}{3!}', '4.188'],
    ['true', HEX.true, 'e^t\\;(t=1.5)', '4.482'],
    ['err', HEX.err, '|e^{1.5} - P_3|', '0.294'],
  ] as const).map(([piece, c, tex, v]) =>
    `<div class="math-row" data-piece="${piece}"><span class="dot" style="background:${c}"></span><span>${renderTex(tex)}</span><strong>${v}</strong></div>`
  ).join('');
  bindCrossHover(document.getElementById('drawer-math'));
}

function syncLensButtons(): void {
  document.querySelectorAll<HTMLButtonElement>('.lens-btn').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.lens === state.labelLens));
  });
}
syncLensButtons();
document.querySelectorAll<HTMLButtonElement>('.lens-btn').forEach((b) => b.addEventListener('click', () => {
  state.labelLens = b.dataset.lens as LabelLens;
  try { window.localStorage?.setItem('taylor-label-lens', state.labelLens); } catch { /* ignore storage errors */ }
  syncLensButtons();
  runtime.lastReadoutHtml = '';
  renderHeroCard(getScene().s, Math.max(0, state.lastPhrase));
}));

function syncModeTabs(): void {
  document.querySelectorAll<HTMLButtonElement>('.mode-tab').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === state.mode)));
}
document.querySelectorAll<HTMLButtonElement>('.mode-tab').forEach((b) => b.addEventListener('click', () => {
  state.mode = b.dataset.mode as StudioMode;
  syncModeTabs();
  state.exMsg = '';
  state.exOk = false;
  if (!state.followTeacher) {
    if (state.mode === 'example') setCam(state.exTask === 0 ? 'fan' : 'shore');
    else if (state.mode === 'exercise') setCam(state.taskIdx < 2 ? 'plates' : 'shore');
    else state.lastIdx = -1;
  } else if (state.mode === 'lesson') {
    state.lastIdx = -1;
  }
  renderHeroCard();
}));
document.querySelectorAll<HTMLButtonElement>('.cam-btn').forEach((b) => b.addEventListener('click', () => setCam(b.dataset.cam as CamKey)));

function syncZoomBtn(): void {
  const zb = document.getElementById('btn-zoom');
  if (!zb) return;
  zb.textContent = `Zoom ×${state.zoomMag}`;
  zb.setAttribute('aria-pressed', String(state.zoomMag > 1));
}
document.getElementById('btn-zoom')?.addEventListener('click', () => {
  state.zoomMag = state.zoomMag === 1 ? 10 : state.zoomMag === 10 ? 100 : 1;
  syncZoomBtn();
  setCam('follow');
});
document.getElementById('btn-bounds')?.addEventListener('click', (e) => {
  state.showBounds = !state.showBounds;
  (e.currentTarget as HTMLElement).setAttribute('aria-pressed', String(state.showBounds));
});
document.getElementById('btn-sound')?.addEventListener('click', (e) => {
  state.soundOn = !state.soundOn;
  (e.currentTarget as HTMLElement).setAttribute('aria-pressed', String(state.soundOn));
  if (state.soundOn) {
    unlockAudio();
    playErrorTone({ enabled: true, error: 0, locked: true, force: true });
  }
});
document.getElementById('btn-narrate')?.addEventListener('click', (e) => {
  state.narrateOn = !state.narrateOn;
  (e.currentTarget as HTMLElement).setAttribute('aria-pressed', String(state.narrateOn));
  if (!state.narrateOn) {
    stopNarration();
  } else {
    const { s } = getScene();
    const ph = s?.phrases?.[Math.max(0, state.lastPhrase)] || s?.phrases?.[0];
    if (ph?.text) speakNarration({ enabled: true, text: ph.text, key: `start-${s.id}` });
  }
});
document.getElementById('btn-script')!.addEventListener('click', (e) => {
  const isOpen = document.getElementById('drawer-script')!.classList.toggle('is-open');
  (e.currentTarget as HTMLElement).setAttribute('aria-pressed', String(isOpen));
  applyTrayLayout();
});
document.getElementById('btn-math')!.addEventListener('click', (e) => {
  const isOpen = document.getElementById('drawer-math')!.classList.toggle('is-open');
  (e.currentTarget as HTMLElement).setAttribute('aria-pressed', String(isOpen));
});
btnPlay.addEventListener('click', () => { setPlaying(!state.playing, false); renderHeroCard(); });
document.getElementById('btn-prev')!.addEventListener('click', () => { jumpToScene(getScene().idx - 1); });
document.getElementById('btn-next')!.addEventListener('click', () => { jumpToScene(getScene().idx + 1); });

const scrubEl = document.getElementById('scrub')!;
const scrubAt = (cx: number): void => {
  const r = scrubEl.getBoundingClientRect();
  const prevIdx = getScene().idx;
  state.elapsed = clamp((cx - r.left) / r.width, 0, 1) * TOTAL_DUR;
  const nextIdx = getScene().idx;
  if (nextIdx !== prevIdx) {
    state.lastIdx = -1;
    state.lastPhrase = -1;
    state.snapCam = true;
    state.snapSpace = true;
    syncDrawerActiveScene(nextIdx);
  }
};
scrubEl.addEventListener('pointerdown', (e: PointerEvent) => { runtime.scrub = true; scrubEl.setPointerCapture(e.pointerId); scrubAt(e.clientX); });
scrubEl.addEventListener('pointermove', (e: PointerEvent) => { if (runtime.scrub) scrubAt(e.clientX); });
scrubEl.addEventListener('pointerup', () => { runtime.scrub = false; });

window.addEventListener('keydown', (e: KeyboardEvent) => {
  if (e.target instanceof HTMLElement && e.target.tagName === 'INPUT') return;
  if (e.code === 'Space') { e.preventDefault(); btnPlay.click(); }
  if (e.key === 'ArrowRight') document.getElementById('btn-next')!.click();
  if (e.key === 'ArrowLeft') document.getElementById('btn-prev')!.click();
  if (e.key === 'Escape') clearPin();
});
window.addEventListener('resize', handleResize);

export {
  setCam, getScene, setPlaying, clearOverrides, applyTrayLayout,
  updateLiveReadoutOnly, updateTether, renderHeroCard, renderDrawers, syncDrawerActiveScene,
  heroCard, trayProgFill, topScene, scrubFill, scrubDot, timecodeEl, btnPlay,
};
