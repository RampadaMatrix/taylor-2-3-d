import * as THREE from 'three';
import { clamp } from './config.js';
import { camera } from './world.js';
import { state, getFocusPiece, setHoverPiece, togglePinPiece } from './state.js';
import type { LabelRect, PieceId } from './types.js';

// ============================================================================
// 5. UNIFIED ATOMIC HiDPI CANVAS CALLOUT ENGINE
//    Draws leaders, micro-dots, hairline baseline shelves, and all typography
//    in a SINGLE 2D canvas pass above WebGL. Zero DOM layer eviction / ghosting
//    across Brave/Chrome/Wayland/Firefox/Safari, zero per-frame layout thrash.
// ============================================================================
const canvas = document.getElementById('callout-canvas') as HTMLCanvasElement | null;
const ctx = canvas ? canvas.getContext('2d') : null;

const FONT_SANS_KEY = '500 11.2px "Inter", -apple-system, BlinkMacSystemFont, sans-serif';
const FONT_SANS_BOLD = '600 11.2px "Inter", -apple-system, BlinkMacSystemFont, sans-serif';
const FONT_MONO_VAL = '600 11.2px "JetBrains Mono", ui-monospace, monospace';
const FONT_MONO_TICK = '500 10.4px "JetBrains Mono", ui-monospace, monospace';
const FONT_SERIF_AXIS = 'italic 500 13px "Newsreader", Georgia, serif';
const FONT_SERIF_MYST = 'italic 500 20px "Newsreader", Georgia, serif';
const FONT_MATH = '500 11.6px "Newsreader", Georgia, serif';
const FONT_MATH_ITALIC = 'italic 500 11.8px "Newsreader", Georgia, serif';
const FONT_SCRIPT = '600 8.6px "JetBrains Mono", ui-monospace, monospace';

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

type LabelKind = 'card' | 'axis' | 'tick' | 'mystery';

interface TextRun {
  text: string;
  font: string;
  color: string;
  dy: number;
  padBefore?: number;
}

interface ParsedContent {
  runs: TextRun[];
  width: number;
  height: number;
  hasDot?: boolean;
}

interface LabelEntryState {
  id: string;
  x: number;
  y: number;
  z: number;
  ox: number;
  oy: number;
  alpha: number;
  accent: string;
  piece: PieceId | '';
  isFocus: boolean;
  kind: LabelKind;
  pinned: boolean;
  wantsLeader: boolean;
  html: string;
  rect?: LabelRect;
}

interface ActiveLabelItem {
  id: string;
  st: LabelEntryState;
  parsed: ParsedContent;
  op: number;
  ax: number;
  ay: number;
  pinned: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
}

const labelFrame = new Map<string, LabelEntryState>();
const lastRects = new Map<string, LabelRect>();
const smoothPos = new Map<string, { x: number; y: number }>();
const parseCache = new Map<string, ParsedContent>();
const _projVec = new THREE.Vector3();

let lastInteractiveItems: Array<{ rect: LabelRect; piece: PieceId }> = [];
let hoverIdHit: PieceId | null = null;
let dpr = 1;
let cssW = 0;
let cssH = 0;

function ensureCanvasSize(): { w: number; h: number } {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas && (w !== cssW || h !== cssH || nextDpr !== dpr)) {
    cssW = w;
    cssH = h;
    dpr = nextDpr;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    parseCache.clear();
  }
  return { w, h };
}

// ---------- General HTML / KaTeX -> Styled Typographic Run Parser ----------

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&le;/g, '≤')
    .replace(/&ge;/g, '≥')
    .replace(/&minus;/g, '−')
    .replace(/&middot;/g, '·')
    .replace(/&rarr;/g, '→')
    .replace(/&larr;/g, '←')
    .replace(/&uarr;/g, '↑')
    .replace(/&darr;/g, '↓');
}

function readBraced(src: string, start: number): { value: string; end: number } {
  if (src[start] !== '{') return { value: src[start] || '', end: start + 1 };
  let depth = 1;
  let i = start + 1;
  while (i < src.length && depth > 0) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') depth--;
    i++;
  }
  return { value: src.slice(start + 1, Math.max(start + 1, i - 1)), end: i };
}

function normalizeMathPunct(s: string): string {
  return s
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\theta/g, 'θ')
    .replace(/\\le/g, '≤')
    .replace(/\\ge/g, '≥')
    .replace(/\\to/g, '→')
    .replace(/\\approx/g, '≈')
    .replace(/\\cdot/g, '·')
    .replace(/\\cos/g, 'cos')
    .replace(/\\sin/g, 'sin')
    .replace(/\\;/g, ' ')
    .replace(/\\,/g, ' ')
    .replace(/\\!/g, '')
    .replace(/\\quad/g, '  ')
    .replace(/\{-\}/g, '−');
}

function parseTexToRuns(
  tex: string,
  baseColor: string,
  inSpace: boolean,
  kind: LabelKind,
  out: TextRun[]
): void {
  const s = normalizeMathPunct(tex);
  const normalFont = kind === 'tick' ? FONT_MONO_TICK : kind === 'axis' ? FONT_SERIF_AXIS : FONT_MATH;
  const italicFont = kind === 'tick' ? FONT_MONO_TICK : kind === 'axis' ? FONT_SERIF_AXIS : FONT_MATH_ITALIC;
  const valFont = kind === 'tick' ? FONT_MONO_TICK : FONT_MONO_VAL;

  let i = 0;
  let buf = '';
  const flush = (font = normalFont, color = baseColor, dy = 0): void => {
    if (!buf) return;
    out.push({ text: buf, font, color, dy });
    buf = '';
  };

  while (i < s.length) {
    if (s.startsWith('\\textcolor{', i)) {
      flush();
      const c = readBraced(s, i + 10);
      const body = readBraced(s, c.end);
      const col = adaptColorForSpace(c.value.trim(), inSpace);
      parseTexToRuns(body.value, col, inSpace, kind, out);
      i = body.end;
      continue;
    }
    if (s.startsWith('\\text{', i)) {
      flush();
      const body = readBraced(s, i + 5);
      out.push({
        text: body.value,
        font: kind === 'axis' ? FONT_SERIF_AXIS : kind === 'tick' ? FONT_MONO_TICK : FONT_SANS_KEY,
        color: baseColor,
        dy: 0,
      });
      i = body.end;
      continue;
    }
    if (s[i] === '^') {
      flush();
      const body = readBraced(s, i + 1);
      out.push({ text: body.value, font: FONT_SCRIPT, color: baseColor, dy: -4.2 });
      i = body.end;
      continue;
    }
    if (s[i] === '_') {
      flush();
      const body = readBraced(s, i + 1);
      out.push({ text: body.value, font: FONT_SCRIPT, color: baseColor, dy: 2.6 });
      i = body.end;
      continue;
    }
    if (s[i] === '{') {
      flush();
      const body = readBraced(s, i);
      parseTexToRuns(body.value, baseColor, inSpace, kind, out);
      i = body.end;
      continue;
    }
    // Style single math variables (e.g. e, t, h, x, a, n, P, A, R, T) slightly italic in non-tick labels
    const ch = s[i];
    if (kind !== 'tick' && /[A-Za-z]/.test(ch)) {
      // Keep multi-letter words (like cos, sin) upright
      const prevAlpha = i > 0 && /[A-Za-z]/.test(s[i - 1]);
      const nextAlpha = i + 1 < s.length && /[A-Za-z]/.test(s[i + 1]);
      if (!prevAlpha && !nextAlpha) {
        flush();
        out.push({ text: ch, font: italicFont, color: baseColor, dy: 0 });
        i++;
        continue;
      }
    }
    if (/[0-9.]/.test(ch) && kind !== 'axis') {
      flush();
      let num = '';
      while (i < s.length && /[0-9.]/.test(s[i])) {
        num += s[i++];
      }
      out.push({ text: num, font: valFont, color: baseColor, dy: 0 });
      continue;
    }
    if (ch === '=' && kind === 'card') {
      flush();
      out.push({ text: ' = ', font: normalFont, color: inSpace ? 'rgba(226,236,248,0.68)' : 'rgba(24,34,46,0.58)', dy: 0 });
      i++;
      while (i < s.length && s[i] === ' ') i++;
      continue;
    }
    if (ch === '-') {
      buf += '−';
      i++;
      continue;
    }
    buf += ch;
    i++;
  }
  flush();
}

function measureRuns(runs: TextRun[]): { width: number; height: number } {
  if (!ctx) return { width: 64, height: 18 };
  let width = 0;
  for (const r of runs) {
    if (r.padBefore) width += r.padBefore;
    ctx.font = r.font;
    width += ctx.measureText(r.text).width;
  }
  return { width, height: 16 };
}

function parseLabelContent(html: string, kind: LabelKind, inSpace: boolean): ParsedContent {
  const cacheKey = `${inSpace ? 1 : 0}|${kind}|${html}`;
  const cached = parseCache.get(cacheKey);
  if (cached) return cached;

  const baseInk = inSpace ? '#edf4fb' : '#141c24';
  const keyInk = inSpace ? 'rgba(226, 236, 248, 0.90)' : 'rgba(22, 32, 44, 0.88)';
  const valInk = inSpace ? '#ffffff' : '#0f1720';
  const tickInk = inSpace ? 'rgba(220, 232, 246, 0.90)' : 'rgba(22, 34, 46, 0.86)';
  const axisInk = inSpace ? 'rgba(235, 244, 254, 0.96)' : 'rgba(20, 32, 44, 0.92)';

  const runs: TextRun[] = [];
  let hasDot = false;

  if (kind === 'mystery') {
    hasDot = true;
    const txt = decodeEntities(html.replace(/<[^>]+>/g, '')).trim();
    runs.push({ text: txt, font: FONT_SERIF_MYST, color: inSpace ? 'rgba(242,246,252,0.96)' : 'rgba(18,28,40,0.92)', dy: 0, padBefore: 14 });
    const m = measureRuns(runs);
    const res: ParsedContent = { runs, width: m.width + 12, height: 28, hasDot };
    parseCache.set(cacheKey, res);
    return res;
  }

  // KaTeX HTML contains <annotation encoding="application/x-tex">...</annotation>
  const texMatch = html.match(/<annotation[^>]*>([\s\S]*?)<\/annotation>/i);
  if (texMatch) {
    const tex = decodeEntities(texMatch[1]).trim();
    const col = kind === 'tick' ? tickInk : kind === 'axis' ? axisInk : baseInk;
    parseTexToRuns(tex, col, inSpace, kind, runs);
    const m = measureRuns(runs);
    const res: ParsedContent = {
      runs,
      width: m.width + (kind === 'card' ? 6 : 2),
      height: kind === 'axis' ? 16 : kind === 'tick' ? 13 : 18,
    };
    parseCache.set(cacheKey, res);
    return res;
  }

  // Plain HTML spans (two-part callout lc-k / lc-sep / lc-v / colored spans / inline text)
  const tmp = document.createElement('div');
  tmp.innerHTML = html;

  const walk = (node: Node, curColor: string, curFont: string, padNext: { v: number }): void => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent || '';
      if (!text) return;
      runs.push({
        text,
        font: curFont,
        color: curColor,
        dy: 0,
        padBefore: padNext.v > 0 ? padNext.v : undefined,
      });
      padNext.v = 0;
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    const cl = el.classList;
    if (cl.contains('lc-sep')) {
      padNext.v += 8;
      return;
    }
    if (cl.contains('lc-gap')) {
      padNext.v += 7;
      return;
    }
    let nextColor = curColor;
    let nextFont = curFont;
    if (el.style?.color) {
      const hex = el.style.color.match(/#[0-9a-fA-F]{6}/);
      nextColor = hex ? adaptColorForSpace(hex[0], inSpace) : el.style.color;
    }
    if (cl.contains('lc-k')) {
      nextFont = FONT_SANS_KEY;
      if (!el.style?.color) nextColor = keyInk;
    } else if (cl.contains('lc-v')) {
      nextFont = FONT_MONO_VAL;
      if (!el.style?.color) nextColor = valInk;
    } else if (el.style?.fontWeight === '600' || el.style?.fontWeight === 'bold') {
      nextFont = kind === 'tick' ? FONT_MONO_TICK : FONT_SANS_BOLD;
    }
    for (const child of el.childNodes) {
      walk(child, nextColor, nextFont, padNext);
    }
  };

  const defaultFont = kind === 'tick' ? FONT_MONO_TICK : kind === 'axis' ? FONT_SERIF_AXIS : FONT_SANS_KEY;
  const defaultColor = kind === 'tick' ? tickInk : kind === 'axis' ? axisInk : baseInk;
  const padNext = { v: 0 };
  for (const child of tmp.childNodes) {
    walk(child, defaultColor, defaultFont, padNext);
  }

  const m = measureRuns(runs);
  const res: ParsedContent = {
    runs,
    width: m.width + (kind === 'card' ? 6 : 2),
    height: kind === 'axis' ? 16 : kind === 'tick' ? 13 : 18,
  };
  parseCache.set(cacheKey, res);
  return res;
}

// ---------- Panel Anti-Occlusion Helpers ----------

function getPanelObstacles(): Array<{ left: number; top: number; right: number; bottom: number }> {
  const obs: Array<{ left: number; top: number; right: number; bottom: number }> = [];
  const heroEl = document.getElementById('hero-card');
  if (heroEl && !heroEl.classList.contains('is-hidden')) {
    const r = heroEl.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      obs.push({ left: r.left - 8, top: r.top - 8, right: r.right + 10, bottom: r.bottom + 8 });
    }
  }
  const insetEl = document.getElementById('linked-inset');
  if (insetEl && insetEl.classList.contains('is-open')) {
    const r = insetEl.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      obs.push({ left: r.left - 10, top: r.top - 8, right: r.right + 8, bottom: r.bottom + 8 });
    }
  }
  return obs;
}

function overlapsRect(
  cx: number,
  cy: number,
  hw: number,
  hh: number,
  r: { left: number; top: number; right: number; bottom: number }
): boolean {
  return cx + hw > r.left && cx - hw < r.right && cy + hh > r.top && cy - hh < r.bottom;
}

function roundRectPath(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  c.beginPath();
  c.moveTo(x + rr, y);
  c.arcTo(x + w, y, x + w, y + h, rr);
  c.arcTo(x + w, y + h, x, y + h, rr);
  c.arcTo(x, y + h, x, y, rr);
  c.arcTo(x, y, x + w, y, rr);
  c.closePath();
}

// ---------- Public Label Frame API ----------

function beginLabels(): void {
  labelFrame.clear();
  lastRects.clear();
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
  const kind: LabelKind = cls.includes('is-mystery')
    ? 'mystery'
    : cls.includes('is-axis')
      ? 'axis'
      : cls.includes('is-tick')
        ? 'tick'
        : 'card';
  const displayAccent = adaptColorForSpace(accent, inSpace) || (inSpace ? '#cbdcf0' : '#3a4c5e');
  const isPinned = kind === 'tick' || kind === 'axis';

  labelFrame.set(id, {
    id,
    x: worldPos.x,
    y: worldPos.y,
    z: worldPos.z,
    ox,
    oy,
    alpha,
    accent: displayAccent,
    piece: piece || '',
    isFocus,
    kind,
    pinned: isPinned,
    wantsLeader: !isPinned && kind !== 'mystery' && Math.hypot(ox, oy) >= 18,
    html,
  });
}

function endLabels(): void {
  const { w, h } = ensureCanvasSize();
  if (!ctx || !canvas) return;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const inSpace = document.body.classList.contains('in-space');
  const panels = getPanelObstacles();
  const focusPiece = getFocusPiece();
  const active: ActiveLabelItem[] = [];

  for (const [id, st] of labelFrame.entries()) {
    _projVec.set(st.x, st.y, st.z).project(camera);
    if (_projVec.z > 1 || _projVec.z < -1) {
      smoothPos.delete(id);
      continue;
    }
    const ax = (_projVec.x * 0.5 + 0.5) * w;
    const ay = (-_projVec.y * 0.5 + 0.5) * h;
    let tx = ax + st.ox;
    let ty = ay + st.oy;
    if (tx < -120 || tx > w + 120 || ty < -60 || ty > h + 60) {
      smoothPos.delete(id);
      continue;
    }
    const op = st.alpha > 0.16 ? clamp(st.alpha * 2.2, 0, 1) : clamp(st.alpha, 0, 1);
    const parsed = parseLabelContent(st.html, st.kind, inSpace);
    const lw = parsed.width;
    const lh = parsed.height;

    if (st.wantsLeader) {
      const hw = lw * 0.5;
      const hh = lh * 0.5;
      const edgeGap = 30;
      if (st.ox <= -20) {
        tx = Math.min(tx, ax - hw - edgeGap);
      } else if (st.ox >= 20) {
        tx = Math.max(tx, ax + hw + edgeGap);
      }
      // Automatically flip side if default placement lands under an open HUD panel
      for (const p of panels) {
        if (!overlapsRect(tx, ty, hw, hh, p)) continue;
        const isRightPanel = p.left > w * 0.45;
        if (isRightPanel) {
          const flipX = ax - hw - edgeGap;
          const leftClear = panels.every((q) => !overlapsRect(flipX, ty, hw, hh, q));
          if (flipX - hw >= 14 && leftClear) {
            tx = flipX;
          } else {
            tx = Math.max(14 + hw, Math.min(tx, p.left - hw - 4));
          }
        } else {
          const flipX = ax + hw + edgeGap;
          const rightClear = panels.every((q) => !overlapsRect(flipX, ty, hw, hh, q));
          if (flipX + hw <= w - 14 && rightClear) {
            tx = flipX;
          } else {
            tx = Math.min(w - 14 - hw, Math.max(tx, p.right + hw + 4));
          }
        }
      }
      tx = clamp(tx, 14 + hw, w - 14 - hw);
      ty = clamp(ty, 64 + hh, h - 72 - hh);
    }

    active.push({
      id,
      st,
      parsed,
      op,
      ax,
      ay,
      pinned: st.pinned,
      x: tx,
      y: ty,
      w: lw,
      h: lh,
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
        const minY = (A.h + B.h) * 0.5 + (A.pinned || B.pinned ? 7 : 10);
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

  const nextHits: Array<{ rect: LabelRect; piece: PieceId }> = [];
  const haloColor = inSpace ? 'rgba(6, 11, 20, 0.94)' : 'rgba(252, 251, 248, 0.94)';
  const dotStroke = inSpace ? '#0b121d' : '#f8fafc';

  // Render in stable z-order: ticks/axes first, then normal cards, then hot/focused/pinned on top
  const drawOrder = [...active].sort((a, b) => {
    const score = (it: ActiveLabelItem): number => {
      if (it.st.piece && state.pinnedPiece === it.st.piece) return 4;
      if (it.st.piece && focusPiece === it.st.piece) return 3;
      if (it.st.isFocus && !focusPiece) return 2;
      if (it.st.kind === 'card' || it.st.kind === 'mystery') return 1;
      return 0;
    };
    return score(a) - score(b);
  });

  for (const item of drawOrder) {
    let fx = item.x;
    let fy = item.y;
    const prev = smoothPos.get(item.id);
    if (prev && !item.pinned && Math.hypot(item.x - prev.x, item.y - prev.y) < 120) {
      fx = prev.x + (item.x - prev.x) * 0.34;
      fy = prev.y + (item.y - prev.y) * 0.34;
    }
    smoothPos.set(item.id, { x: fx, y: fy });

    const left = fx - item.w * 0.5;
    const right = fx + item.w * 0.5;
    const top = fy - item.h * 0.5;
    const bottom = fy + item.h * 0.5;
    const rect: LabelRect = { left, right, top, bottom, cx: fx, cy: fy };
    item.st.rect = rect;
    lastRects.set(item.id, rect);
    if (item.st.piece) nextHits.push({ rect, piece: item.st.piece });

    const isDim = Boolean(focusPiece && item.st.piece && focusPiece !== item.st.piece);
    const isHot = Boolean((focusPiece && item.st.piece === focusPiece) || (item.st.isFocus && !focusPiece));
    const effOp = (isDim ? 0.24 : 1) * item.op;
    if (effOp <= 0.02) continue;

    const isRight = fx >= item.ax;
    const shelfY = Math.round(bottom + 1.5) + 0.5;
    const ex = isRight ? left : right;
    const spanX = ex - item.ax;
    const edgeDist = Math.hypot(ex - item.ax, shelfY - item.ay);
    const clearEnough = isRight ? spanX >= 8 : spanX <= -8;
    const showLeader = item.st.wantsLeader && clearEnough && edgeDist < 380;

    ctx.save();
    ctx.globalAlpha = effOp;

    // 1. Atomic leader line + anchor micro-dot + continuous horizontal datum shelf
    if (showLeader) {
      ctx.strokeStyle = item.st.accent;
      ctx.lineWidth = isHot ? 1.35 : 1.05;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.beginPath();
      // Single continuous path: anchor dot -> diagonal leader -> horizontal baseline underline under text
      ctx.moveTo(item.ax, item.ay);
      ctx.lineTo(ex, shelfY);
      ctx.lineTo(isRight ? right : left, shelfY);
      ctx.stroke();

      if (isHot) {
        ctx.save();
        ctx.globalAlpha = effOp * 0.65;
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.arc(item.ax, item.ay, 6.0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.fillStyle = item.st.accent;
      ctx.strokeStyle = dotStroke;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(item.ax, item.ay, isHot ? 3.1 : 2.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 2. Subtle clean backing pill ONLY for unconnected cards or active hover/pin/focus
    if (item.st.kind === 'card' && (!showLeader || isHot)) {
      const padX = showLeader ? 4 : 7;
      const padY = 2.5;
      roundRectPath(
        ctx,
        left - padX,
        top - padY,
        item.w + padX * 2,
        item.h + padY * 2,
        showLeader ? 3 : 4
      );
      ctx.fillStyle = inSpace ? 'rgba(11, 18, 29, 0.88)' : 'rgba(252, 251, 248, 0.90)';
      ctx.fill();
      if (!showLeader) {
        ctx.strokeStyle = inSpace ? 'rgba(188, 216, 244, 0.22)' : 'rgba(20, 32, 44, 0.14)';
        ctx.lineWidth = 1;
        ctx.stroke();
        // Tiny left accent rule on unconnected cards
        ctx.fillStyle = item.st.accent;
        ctx.fillRect(left - padX, top - padY + 2, 2.2, item.h + padY * 2 - 4);
      }
    }

    // 3. Mystery prompt crimson dot + quiet hairline rule
    if (item.st.kind === 'mystery') {
      ctx.fillStyle = '#c04b38';
      ctx.beginPath();
      ctx.arc(left + 4, fy, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = inSpace ? 'rgba(220, 234, 248, 0.42)' : 'rgba(26, 40, 56, 0.34)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(left, bottom + 4);
      ctx.lineTo(right, bottom + 4);
      ctx.stroke();
    }

    // 4. Crisp typography with smooth knockout halo (100% immune to background shifts)
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const textStartX = left + (item.st.kind === 'card' ? 3 : 1);
    let cursorX = textStartX;
    const drawHalo = !(item.st.kind === 'card' && (!showLeader || isHot));

    for (const r of item.parsed.runs) {
      if (r.padBefore) cursorX += r.padBefore;
      ctx.font = r.font;
      if (drawHalo) {
        ctx.lineWidth = item.st.kind === 'mystery' ? 4.5 : 3.2;
        ctx.strokeStyle = haloColor;
        ctx.strokeText(r.text, cursorX, fy + r.dy);
      }
      ctx.fillStyle = r.color;
      ctx.fillText(r.text, cursorX, fy + r.dy);
      cursorX += ctx.measureText(r.text).width;
    }

    ctx.restore();
  }

  ctx.restore();
  lastInteractiveItems = nextHits;
}

function getLabelRect(id: string): LabelRect | null {
  return lastRects.get(id) || null;
}

// ---------- Pointer Hit-Testing for Interactive Callouts ----------

function hitTestCallout(clientX: number, clientY: number): PieceId | null {
  for (let i = lastInteractiveItems.length - 1; i >= 0; i--) {
    const it = lastInteractiveItems[i];
    if (
      clientX >= it.rect.left - 4 &&
      clientX <= it.rect.right + 4 &&
      clientY >= it.rect.top - 4 &&
      clientY <= it.rect.bottom + 4
    ) {
      return it.piece;
    }
  }
  return null;
}

if (typeof window !== 'undefined') {
  window.addEventListener('pointermove', (e) => {
    const target = e.target as HTMLElement | null;
    if (target && target.closest('.hero-card, .linked-inset, .transport, .lab-pill, .cam-pill, .topbar, .drawer')) {
      if (hoverIdHit) {
        if (state.hoverPiece === hoverIdHit) setHoverPiece(null);
        hoverIdHit = null;
      }
      return;
    }
    const hit = hitTestCallout(e.clientX, e.clientY);
    if (hit !== hoverIdHit) {
      if (hoverIdHit && state.hoverPiece === hoverIdHit) setHoverPiece(null);
      hoverIdHit = hit;
      if (hit) setHoverPiece(hit);
    }
    const stage = document.getElementById('stage');
    if (stage) stage.style.cursor = hit ? 'pointer' : '';
  });

  window.addEventListener('click', (e) => {
    const target = e.target as HTMLElement | null;
    if (target && target.closest('.hero-card, .linked-inset, .transport, .lab-pill, .cam-pill, .topbar, .drawer')) return;
    const hit = hitTestCallout(e.clientX, e.clientY);
    if (hit) {
      e.stopPropagation();
      togglePinPiece(hit);
    }
  });
}

export { beginLabels, putLabel, endLabels, getLabelRect };
