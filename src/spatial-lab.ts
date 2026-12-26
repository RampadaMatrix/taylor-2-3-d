import * as THREE from 'three';
import { PAD_Z, CLOUD_BASE_Y, M_SX, M_SY, clamp, lerp, mathToWorld } from './config.js';
import {
  computeSafeCorridor,
  computeLagrangeBound,
  computePendulumState,
  type SafeCorridorResult,
} from './lab-math.js';
import { scene } from './world.js';
import { mathRig, Z_MATH, CURVE_T_MIN, CURVE_T_MAX } from './math-rig.js';
import type { PendulumMode } from './types.js';

// ============================================================================
// PURE STUDY HELPERS (No complex terrain, no Stack, no CAD Layers clutter):
//  1) Expanding emerald Safe Window directly on the t-axis
//  2) Local-Flatness Zoom sub-grid around A(0, 1)
//  3) Optional translucent amber Error Band (Lagrange remainder funnel)
//  4) Physical brass harmonic pendulum rig beside the cos(x)/sin(x) wave plate
// ============================================================================

// ── 1. EXPANDING SAFE WINDOW ON t-AXIS ──────────────────────────────────────
const corridorGroup = new THREE.Group();
const corrOuterMat = new THREE.MeshBasicMaterial({ color: 0x3eb085, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
const corrOuter = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.42), corrOuterMat);
const corrCoreMat = new THREE.MeshBasicMaterial({ color: 0x63e0b0, transparent: true, opacity: 0.50, side: THREE.DoubleSide, depthWrite: false });
const corrCore = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.14), corrCoreMat);
const corrCapMat = new THREE.MeshBasicMaterial({ color: 0x63e0b0, transparent: true, opacity: 0.85, depthWrite: false });
const corrCapL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.06), corrCapMat);
const corrCapR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.06), corrCapMat);
corridorGroup.add(corrOuter, corrCore, corrCapL, corrCapR);
corridorGroup.visible = false;
mathRig.add(corridorGroup);

function updateSafeCorridor({
  visible,
  deg,
  c2,
  c3,
  alpha = 1,
}: {
  visible: boolean;
  deg: number;
  c2: number;
  c3: number;
  alpha?: number;
}): SafeCorridorResult {
  if (!visible || alpha <= 0.05) { corridorGroup.visible = false; return { lo: 0, hi: 0, width: 0 }; }
  const outer = computeSafeCorridor({ deg, c2, c3, tol: 0.08, tMin: CURVE_T_MIN, tMax: CURVE_T_MAX });
  const inner = computeSafeCorridor({ deg, c2, c3, tol: 0.02, tMin: CURVE_T_MIN, tMax: CURVE_T_MAX });
  corridorGroup.visible = outer.width > 0.04;
  if (!corridorGroup.visible) return outer;

  const yAxis = CLOUD_BASE_Y - M_SY;
  const zPos = PAD_Z + Z_MATH + 0.015;
  corrOuter.scale.set(Math.max(0.1, outer.width * M_SX), 1, 1);
  corrOuter.position.set(((outer.lo + outer.hi) * 0.5) * M_SX, yAxis, zPos);
  corrOuterMat.opacity = 0.20 * alpha;

  const iW = Math.max(0.06, inner.width * M_SX);
  corrCore.scale.set(iW, 1, 1);
  corrCore.position.set(((inner.lo + inner.hi) * 0.5) * M_SX, yAxis, zPos + 0.004);
  corrCoreMat.opacity = 0.48 * alpha;

  corrCapL.position.set(outer.lo * M_SX, yAxis, zPos + 0.006);
  corrCapR.position.set(outer.hi * M_SX, yAxis, zPos + 0.006);
  corrCapMat.opacity = 0.80 * alpha;
  return outer;
}

// ── 2. LOCAL-FLATNESS ZOOM SUB-GRID AROUND A(0, 1) ───────────────────────────
const microGridGroup = new THREE.Group();
const microMat = new THREE.LineBasicMaterial({ color: 0x8be2be, transparent: true, opacity: 0, depthWrite: false });
{
  const mPts: THREE.Vector3[] = [];
  const half = 0.25;
  const step = 0.025;
  for (let d = -half; d <= half + 1e-4; d += step) {
    mPts.push(mathToWorld(d, 1 - half, Z_MATH - 0.05), mathToWorld(d, 1 + half, Z_MATH - 0.05));
    mPts.push(mathToWorld(-half, 1 + d, Z_MATH - 0.05), mathToWorld(half, 1 + d, Z_MATH - 0.05));
  }
  microGridGroup.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(mPts), microMat));
}
microGridGroup.visible = false;
mathRig.add(microGridGroup);

function updateMicroGrid(mag: number): void {
  const show = mag >= 10;
  microGridGroup.visible = show;
  microMat.opacity = mag >= 100 ? 0.34 : show ? 0.24 : 0;
}

// ── 3. OPTIONAL AMBER ERROR BAND (LAGRANGE REMAINDER FUNNEL) ─────────────────
const remainderGroup = new THREE.Group();
const REM_SEGS = 48;
const remPosArr = new Float32Array(REM_SEGS * 6 * 3);
const remGeo = new THREE.BufferGeometry();
const remPosAttr = new THREE.BufferAttribute(remPosArr, 3);
remGeo.setAttribute('position', remPosAttr);
const remMat = new THREE.MeshBasicMaterial({
  color: 0xf08c46, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false,
});
const remMesh = new THREE.Mesh(remGeo, remMat);
remMesh.frustumCulled = false;

const remEdgeMat = new THREE.LineBasicMaterial({ color: 0xffbc7d, transparent: true, opacity: 0.88, depthWrite: false });
const remHiArr = new Float32Array((REM_SEGS + 1) * 3);
const remLoArr = new Float32Array((REM_SEGS + 1) * 3);
const remHiGeo = new THREE.BufferGeometry();
const remHiAttr = new THREE.BufferAttribute(remHiArr, 3);
remHiGeo.setAttribute('position', remHiAttr);
const remLoGeo = new THREE.BufferGeometry();
const remLoAttr = new THREE.BufferAttribute(remLoArr, 3);
remLoGeo.setAttribute('position', remLoAttr);
const remHiLine = new THREE.Line(remHiGeo, remEdgeMat);
const remLoLine = new THREE.Line(remLoGeo, remEdgeMat);
remHiLine.frustumCulled = false;
remLoLine.frustumCulled = false;

const remRibArr = new Float32Array((REM_SEGS + 1) * 2 * 3);
const remRibGeo = new THREE.BufferGeometry();
const remRibAttr = new THREE.BufferAttribute(remRibArr, 3);
remRibGeo.setAttribute('position', remRibAttr);
const remRibMat = new THREE.LineBasicMaterial({ color: 0xf5ad69, transparent: true, opacity: 0.44, depthWrite: false });
const remRibs = new THREE.LineSegments(remRibGeo, remRibMat);
remRibs.frustumCulled = false;

remainderGroup.add(remMesh, remHiLine, remLoLine, remRibs);
remainderGroup.visible = false;
mathRig.add(remainderGroup);

export interface LagrangeFunnelResult {
  active: boolean;
  bound: number;
  labelPos: THREE.Vector3 | null;
}

function updateLagrangeFunnel({
  visible,
  deg,
  drawT,
  alpha = 1,
  zOff = Z_MATH - 0.04,
}: {
  visible: boolean;
  deg: number;
  drawT: number;
  alpha?: number;
  zOff?: number;
}): LagrangeFunnelResult {
  if (!visible || Math.abs(drawT) < 0.08 || alpha <= 0.04) {
    remainderGroup.visible = false;
    return { active: false, bound: 0, labelPos: null };
  }
  remainderGroup.visible = true;
  const n = clamp(Math.round(deg), 0, 7);
  const tEnd = drawT;
  const clampY = (y: number): number => clamp(y, -0.75, 5.25);

  for (let i = 0; i <= REM_SEGS; i++) {
    const t = (i / REM_SEGS) * tEnd;
    const b = computeLagrangeBound({ t, deg: n });
    const pHi = mathToWorld(t, clampY(b.hi), zOff);
    const pLo = mathToWorld(t, clampY(b.lo), zOff);
    const o3 = i * 3;
    remHiArr[o3] = pHi.x; remHiArr[o3 + 1] = pHi.y; remHiArr[o3 + 2] = pHi.z;
    remLoArr[o3] = pLo.x; remLoArr[o3 + 1] = pLo.y; remLoArr[o3 + 2] = pLo.z;
    const o6 = i * 6;
    if (i > 0 && i % 6 === 0) {
      remRibArr[o6] = pLo.x; remRibArr[o6 + 1] = pLo.y; remRibArr[o6 + 2] = pLo.z + 0.01;
      remRibArr[o6 + 3] = pHi.x; remRibArr[o6 + 4] = pHi.y; remRibArr[o6 + 5] = pHi.z + 0.01;
    } else {
      remRibArr[o6] = remRibArr[o6 + 1] = remRibArr[o6 + 2] = 0;
      remRibArr[o6 + 3] = remRibArr[o6 + 4] = remRibArr[o6 + 5] = 0;
    }
  }
  for (let i = 0; i < REM_SEGS; i++) {
    const t0 = (i / REM_SEGS) * tEnd;
    const t1 = ((i + 1) / REM_SEGS) * tEnd;
    const b0 = computeLagrangeBound({ t: t0, deg: n });
    const b1 = computeLagrangeBound({ t: t1, deg: n });
    const bl = mathToWorld(t0, clampY(b0.lo), zOff);
    const tl = mathToWorld(t0, clampY(b0.hi), zOff);
    const br = mathToWorld(t1, clampY(b1.lo), zOff);
    const tr = mathToWorld(t1, clampY(b1.hi), zOff);
    const o = i * 18;
    remPosArr[o] = bl.x; remPosArr[o + 1] = bl.y; remPosArr[o + 2] = bl.z;
    remPosArr[o + 3] = br.x; remPosArr[o + 4] = br.y; remPosArr[o + 5] = br.z;
    remPosArr[o + 6] = tr.x; remPosArr[o + 7] = tr.y; remPosArr[o + 8] = tr.z;
    remPosArr[o + 9] = bl.x; remPosArr[o + 10] = bl.y; remPosArr[o + 11] = bl.z;
    remPosArr[o + 12] = tr.x; remPosArr[o + 13] = tr.y; remPosArr[o + 14] = tr.z;
    remPosArr[o + 15] = tl.x; remPosArr[o + 16] = tl.y; remPosArr[o + 17] = tl.z;
  }
  remPosAttr.needsUpdate = true;
  remHiAttr.needsUpdate = true;
  remLoAttr.needsUpdate = true;
  remRibAttr.needsUpdate = true;
  remMat.opacity = 0.22 * alpha;
  remEdgeMat.opacity = 0.88 * alpha;
  remRibMat.opacity = 0.44 * alpha;

  const tipB = computeLagrangeBound({ t: tEnd, deg: n });
  const lblT = tipB.hi > 4.6 ? tEnd * 0.62 : tEnd;
  const lblB = computeLagrangeBound({ t: lblT, deg: n });
  const labelPos = mathToWorld(lblT, clamp(lblB.hi, 0.3, 4.35), zOff + 0.06);
  return { active: true, bound: tipB.bound, labelPos };
}

// ── 4. PHYSICAL 3D BRASS HARMONIC PENDULUM RIG (FOR cos(x) & sin(x)) ─────────
const pendulumGroup = new THREE.Group();
const PEND_PIVOT = new THREE.Vector3(10 + 15.8, 29 + 0.4, PAD_Z + 1.2);
const PEND_LEN = 4.9;

const pBrassMat = new THREE.MeshStandardMaterial({ color: 0xecc66e, emissive: 0x3b2b0a, emissiveIntensity: 0.35, roughness: 0.26, metalness: 0.78 });
const pSlateMat = new THREE.MeshStandardMaterial({ color: 0x627a92, emissive: 0x16222e, emissiveIntensity: 0.28, roughness: 0.42, metalness: 0.55 });
const pBase = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.36, 0.9), pSlateMat);
pBase.position.set(PEND_PIVOT.x, PEND_PIVOT.y + 0.22, PEND_PIVOT.z);
const pPivotCap = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.58, 16), pBrassMat);
pPivotCap.rotation.x = Math.PI / 2;
pPivotCap.position.copy(PEND_PIVOT);

const arcPts: THREE.Vector3[] = [];
for (let i = 0; i <= 32; i++) {
  const a = lerp(-1.12, 1.12, i / 32);
  arcPts.push(new THREE.Vector3(PEND_PIVOT.x + Math.sin(a) * PEND_LEN, PEND_PIVOT.y - Math.cos(a) * PEND_LEN, PEND_PIVOT.z - 0.14));
}
const pArc = new THREE.Line(
  new THREE.BufferGeometry().setFromPoints(arcPts),
  new THREE.LineBasicMaterial({ color: 0xaad0ea, transparent: true, opacity: 0.52 })
);

const pArmPivot = new THREE.Group();
pArmPivot.position.copy(PEND_PIVOT);
const pRod = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, PEND_LEN, 10), pSlateMat);
pRod.position.y = -PEND_LEN * 0.5;
const pBob = new THREE.Mesh(new THREE.SphereGeometry(0.68, 24, 18), pBrassMat);
pBob.position.y = -PEND_LEN;
pArmPivot.add(pRod, pBob);

const pTraceGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
const pTraceAttr = pTraceGeo.attributes.position as THREE.BufferAttribute;
const pTraceLine = new THREE.Line(pTraceGeo, new THREE.LineDashedMaterial({ color: 0xf4ce74, transparent: true, opacity: 0.80, dashSize: 0.45, gapSize: 0.32 }));
pTraceLine.frustumCulled = false;

pendulumGroup.add(pBase, pPivotCap, pArc, pArmPivot, pTraceLine);
pendulumGroup.visible = false;
scene.add(pendulumGroup);

export interface PendulumRigResult {
  active: boolean;
  pivot: THREE.Vector3;
  angle?: number;
}

function updatePendulumRig({
  visible,
  mode = 'cos',
  sec = 0,
  a = 0,
}: {
  visible: boolean;
  mode?: PendulumMode;
  sec?: number;
  a?: number;
}): PendulumRigResult {
  pendulumGroup.visible = visible;
  if (!visible) return { active: false, pivot: PEND_PIVOT };
  const phase = sec * 1.15;
  const st = computePendulumState({ mode, x: phase, length: PEND_LEN });
  pArmPivot.rotation.z = st.angle;
  const bobWorld = new THREE.Vector3(PEND_PIVOT.x + st.bobX, PEND_PIVOT.y + st.bobY, PEND_PIVOT.z);
  const targetY = 29 + (mode === 'sin' ? Math.sin(a) : Math.cos(a)) * 5.2;
  const targetX = 10 + a * 4.4;
  const arr = pTraceAttr.array as Float32Array;
  arr[0] = bobWorld.x; arr[1] = bobWorld.y; arr[2] = bobWorld.z;
  arr[3] = targetX; arr[4] = targetY; arr[5] = PAD_Z + 0.5;
  pTraceAttr.needsUpdate = true;
  pTraceLine.computeLineDistances();
  return { active: true, pivot: PEND_PIVOT, angle: st.angle };
}

export {
  corridorGroup, updateSafeCorridor,
  microGridGroup, updateMicroGrid,
  remainderGroup, updateLagrangeFunnel,
  pendulumGroup, updatePendulumRig,
};
