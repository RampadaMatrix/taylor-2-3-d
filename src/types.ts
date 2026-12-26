import type * as THREE from 'three';

export type PieceId = 'true' | 'p0' | 'p1' | 'p2' | 'p3' | 'err';
export type StudioMode = 'lesson' | 'example' | 'exercise';
export type CamPresetKey = 'pad' | 'shore' | 'plates' | 'fan';
export type CamKey = CamPresetKey | 'follow';
export type LabelLens = 'auto' | 'words' | 'math';
export type NotationStage = 0 | 1 | 2 | 3 | 4;
export type ExpCurveId = 'exp' | 'cos' | 'sin' | 'geom';
export type AltMode = 'cosSym' | 'cosShift' | 'geomWall' | 'explorer';
export type PlateKind = 'loupe' | 'deriv' | 'area' | 'd2' | 'rem' | 'cosrem' | 'sinrem' | 'cliff';
export type AnchorKey =
  | 'ptA'
  | 'rocket'
  | 'forecast'
  | 'gap'
  | 'slopeTri'
  | 'bandP1'
  | 'bandP2'
  | 'bandP3'
  | 'altCenter'
  | 'altProbe'
  | 'altPole'
  | 'inset';
export type ZoomMag = 1 | 10 | 100;
export type DragKind = 't' | 'c2' | 'c3';
export type PresetKey = 'lessonT' | 'lessonC2' | 'lessonC3' | 'lessonDegN';
export type WhatIfKey = 'backT' | 'c2' | 'c3' | 'degN' | 'geomN';
export type SliderKey = 'c2' | 'degN';
export type PendulumMode = 'cos' | 'sin';

export type Vec3Tuple = [number, number, number];

export interface CamPreset {
  pos: Vec3Tuple;
  target: Vec3Tuple;
}

export interface EvalResult {
  launchU?: number;
  arms?: number;
  ignited?: boolean;
  cloudLift?: number;
  axesAlpha?: number;
  tAxisGrow?: number;
  drawT?: number;
  c2?: number;
  c3?: number;
  showTrue?: number;
  showP0?: number;
  showP1?: number;
  showP2?: number;
  showP3?: number;
  ribbonP1?: number;
  ribbonP2?: number;
  ribbonP3?: number;
  showSlopeTri?: number;
  pivotT?: number | null;
  plate?: PlateKind | null;
  plateAlpha?: number;
  gapDeg?: number | null;
  focusA?: number;
  flashCurve?: Exclude<PieceId, 'err' | 'p0'> | null;
  flashU?: number;
  showGhosts?: boolean;
  ghostN?: number;
  showAllTips?: boolean;
  altN?: number;
  altA?: number;
  strobeAlpha?: number;
  stepBlocksAlpha?: number;
  stepBlocksProgress?: number;
  photoFlash?: number;
  fogQuestionVis?: number;
  autoErrorBand?: boolean;
  unknownFog?: boolean;
  physBridge?: boolean;
  clipFutureLoupe?: boolean;
  showTrueMinT?: number | null;
  showTrueMaxT?: number | null;
  showP1MinT?: number | null;
  showP1MaxT?: number | null;
}

export interface FullEvalState {
  launchU: number;
  arms: number;
  ignited: boolean;
  cloudLift: number;
  axesAlpha: number;
  tAxisGrow: number;
  drawT: number;
  c2: number;
  c3: number;
  showTrue: number;
  showP0: number;
  showP1: number;
  showP2: number;
  showP3: number;
  ribbonP1: number;
  ribbonP2: number;
  ribbonP3: number;
  showSlopeTri: number;
  pivotT: number | null;
  plate: PlateKind | null;
  plateAlpha: number;
  gapDeg: number | null;
  focusA: number;
  flashCurve: Exclude<PieceId, 'err' | 'p0'> | null;
  flashU: number;
  showGhosts: boolean;
  ghostN: number;
  showAllTips: boolean;
  altN?: number;
  altA?: number;
  strobeAlpha: number;
  stepBlocksAlpha: number;
  stepBlocksProgress: number;
  photoFlash: number;
  fogQuestionVis: number;
  autoErrorBand: boolean;
  unknownFog: boolean;
  physBridge: boolean;
  clipFutureLoupe: boolean;
  showTrueMinT: number | null;
  showTrueMaxT: number | null;
  showP1MinT: number | null;
  showP1MaxT: number | null;
}

export interface PhraseSpec {
  at: number;
  ink: string;
  anchor: AnchorKey;
  piece: PieceId;
  hl: string;
  text: string;
}

export interface WhatIfSpec {
  label: string;
  key: WhatIfKey;
  val: number;
  outcome: string;
}

export interface PresetSpec {
  label: string;
  key: PresetKey;
  items: Array<[string, number]>;
}

export interface InlineSliderSpec {
  key: SliderKey;
  label: string;
  min: number;
  max: number;
  step: number;
  target: number;
  tol: number;
}

export interface SceneDef {
  id: string;
  step: number;
  notationStage: NotationStage;
  raw: number;
  settle: number;
  label: string;
  sub: string;
  dot: string;
  accent: string;
  cam: CamPresetKey;
  eq: string;
  eqWords: string;
  fogMystery?: boolean;
  whyQ: string;
  whyA: string;
  presets?: PresetSpec;
  whatIf?: WhatIfSpec[];
  inlineSlider?: InlineSliderSpec;
  inlineExplorer?: boolean;
  altMode?: AltMode;
  phrases: PhraseSpec[];
  eval: (u: number) => EvalResult;
}

export interface Scene extends SceneDef {
  dur: number;
  start: number;
  end: number;
}

export interface LabelSpec {
  kind: 'html' | 'tex';
  raw: string;
  ox?: number;
  oy?: number;
}

export type InsetLegendEntry = [color: string, label: string, dashed: boolean, fmt: 'html' | 'tex'];

export interface InsetMeta {
  title: string;
  sub: string;
  acc: string;
  legend: InsetLegendEntry[];
  pinLabel: string;
  xLabel: string;
  yLabel: string;
}

export interface PieceMeta {
  label: string;
  short: string;
  word: string;
  anchor: AnchorKey;
  color: string;
  spaceColor: string;
}

export interface PieceMetaWithDisplay extends PieceMeta {
  displayLabel: string;
}

export interface RectLike {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface ObstacleRect extends RectLike {
  cy: number;
}

export interface LabelRect extends ObstacleRect {
  cx: number;
}

export interface TetherRoute {
  sx: number;
  sy: number;
  cx: number;
  cy: number;
  ex: number;
  ey: number;
  dist: number;
  ang: number;
}

export interface DragCue {
  kind: DragKind;
  val: number;
  until: number;
}

export interface SliderCue {
  piece: PieceId;
  until: number;
}

export interface TrayPos {
  x: number;
  y: number;
}

export interface AppState {
  mode: StudioMode;
  playing: boolean;
  elapsed: number;
  lastIdx: number;
  lastPhrase: number;
  whyOpen: boolean;
  hoverPiece: PieceId | null;
  pinnedPiece: PieceId | null;
  hoverAnchor: AnchorKey | null;
  activeWhatIf: number | null;
  lessonC2: number;
  lessonDegN: number;
  lessonGeomN: number;
  overrideT: number | null;
  overrideC2: number | null;
  overrideC3: number | null;
  overrideDegN: number | null;
  pausedByUser: boolean;
  trayMode: 'auto' | 'dock' | 'drag';
  trayHidden: boolean;
  trayPos: TrayPos | null;
  expCurve: ExpCurveId;
  expN: number;
  camPos: THREE.Vector3;
  camLook: THREE.Vector3;
  camLerp: boolean;
  snapCam: boolean;
  snapSpace: boolean;
  followTeacher: boolean;
  exTask: number;
  exDeg: number;
  exReveal: boolean;
  cosA: number;
  geomN: number;
  taskIdx: number;
  c2: number;
  c3: number;
  cosC2: number;
  sinTheta: number;
  exMsg: string;
  exOk: boolean;
  exDone: [boolean, boolean, boolean, boolean];
  showBounds: boolean;
  zoomMag: ZoomMag;
  soundOn: boolean;
  narrateOn: boolean;
  labelLens: LabelLens;
}

export interface EvSnap extends Partial<FullEvalState> {
  drawT: number;
  c2: number;
  c3: number;
  ghostN: number;
  altN?: number;
  altA?: number;
  plate: PlateKind | null;
}

export interface RuntimeState {
  lastEvSnap: EvSnap;
  anchorPts: Partial<Record<AnchorKey, THREE.Vector3>>;
  activeAnchorKey: AnchorKey;
  activeAnchorInk: string;
  lastReadoutHtml: string;
  scrub: boolean;
  dragCue: DragCue | null;
  sliderCue: SliderCue | null;
  insetHoverPiece: PieceId | null;
  onFocusChange: ((focus: PieceId | null) => void) | null;
  onPinChange: ((pin: PieceId | null) => void) | null;
}

export interface PaletteColors {
  true: string;
  p0: string;
  p1: string;
  p2: string;
  p3: string;
  err: string;
  muted?: string;
}

export interface Point2D {
  x: number;
  y: number;
}

