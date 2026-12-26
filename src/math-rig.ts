import * as THREE from 'three';
import { COLORS, PAD_Z, CLOUD_BASE_Y, M_SY, clamp, lerp, mathToWorld, launchPos, taylorE } from './config.js';
import { computeCurveDrawRange } from './director.js';
import { computeLaunchTraceState } from './physics.js';
import { scene } from './world.js';

// ============================================================================
// 4. CONTINUOUS 3D MATH RIG (Anchored to Exact Point A = (0, 23.0, -72)!)
//    Clearcoat lacquered drafting tubes, precision Point-A target assembly,
//    machined error caliper, optical HUD plate frame & crisp pole barrier.
// ============================================================================
const mathRig = new THREE.Group();
scene.add(mathRig);

export type TubeMesh = THREE.Mesh<THREE.TubeGeometry, THREE.MeshPhysicalMaterial>;
export type DashMesh = THREE.Mesh<THREE.CylinderGeometry, THREE.MeshPhysicalMaterial>;
export type DotMesh = THREE.Mesh<THREE.SphereGeometry, THREE.MeshPhysicalMaterial>;

export interface RibbonBandGroup extends THREE.Group {
  userData: {
    mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    ribs: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
    segs: number;
  };
}

export interface StrobeEntry {
  t: number;
  h: number;
  pDot: THREE.Vector3;
  pLeft: THREE.Vector3;
  pBot: THREE.Vector3;
  bead: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  hLine: THREE.Line;
  hMat: THREE.LineDashedMaterial;
  vLine: THREE.Line;
  vMat: THREE.LineDashedMaterial;
  footTick: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  poleTick: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
}

export interface ActiveStrobe extends StrobeEntry {
  vis: number;
}

export interface StepBlockLabel {
  k: number;
  delta: number;
  total: number;
  topPos: THREE.Vector3;
  botPos: THREE.Vector3;
  vis: number;
}

function makeInkTubeMat(color: number, opacity = 1, emissiveScale = 0.34): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color,
    emissive: color,
    emissiveIntensity: emissiveScale,
    roughness: 0.24,
    metalness: 0.14,
    clearcoat: 0.72,
    clearcoatRoughness: 0.18,
    transparent: opacity < 0.99,
    opacity,
    depthWrite: opacity >= 0.75,
  });
}

const Z_MATH = 0.18;
const CURVE_T_MIN = -1.4;
const CURVE_T_MAX = 1.5;

function makeTubeCurve(
  fn: (t: number) => number,
  t0: number,
  t1: number,
  segs: number,
  radius: number,
  color: number,
  opacity = 1,
  zOff = 0
): TubeMesh {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segs; i++) {
    const tt = lerp(t0, t1, i / segs);
    const val = fn(tt);
    pts.push(mathToWorld(tt, clamp(val, -2.2, 6.2), zOff));
  }
  const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segs, radius, 12, false);
  const mat = makeInkTubeMat(color, opacity, 0.30);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData = { segs, radSegs: 12, baseOpacity: opacity, radius, t0, t1 };
  return mesh;
}

function updateTubeGeo(
  mesh: TubeMesh,
  fn: (t: number) => number,
  t0: number,
  t1: number,
  zOff = 0,
  radiusOverride: number | null = null
): void {
  const segs = mesh.userData.segs as number;
  const radius = radiusOverride ?? (mesh.userData.radius as number | undefined) ?? 0.16;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segs; i++) {
    const tt = lerp(t0, t1, i / segs);
    pts.push(mathToWorld(tt, clamp(fn(tt), -2.2, 6.2), zOff));
  }
  const next = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segs, radius, 12, false);
  mesh.geometry.dispose();
  mesh.geometry = next;
}

function setTubeRange(mesh: TubeMesh, drawT: number, forceFull = false): void {
  const segs = mesh.userData.segs as number;
  const radSegs = mesh.userData.radSegs as number;
  const t0 = (mesh.userData.t0 as number | undefined) ?? CURVE_T_MIN;
  const t1 = (mesh.userData.t1 as number | undefined) ?? CURVE_T_MAX;
  let startIdx = 0;
  let cnt = segs * radSegs * 6;
  if (!forceFull) {
    const r = computeCurveDrawRange({ tMin: t0, tMax: t1, drawT, segs, radSegs });
    startIdx = r.startIdx;
    cnt = r.count;
  }
  mesh.geometry.setDrawRange(startIdx, cnt);
  const op = mesh.material.opacity;
  mesh.material.transparent = op < 0.985;
  mesh.material.depthWrite = op >= 0.72;
  mesh.visible = cnt > 0 && op > 0.015;
}

function setTubeFrac(mesh: TubeMesh, frac: number): void {
  const f = clamp(frac, 0, 1);
  const cnt = Math.floor(f * (mesh.userData.segs as number)) * (mesh.userData.radSegs as number) * 6;
  mesh.geometry.setDrawRange(0, cnt);
  const op = mesh.material.opacity;
  mesh.material.transparent = op < 0.985;
  mesh.material.depthWrite = op >= 0.72;
  mesh.visible = cnt > 0 && op > 0.015;
}

function makeDashedCurve(
  fn: (t: number) => number,
  t0: number,
  t1: number,
  dashes: number,
  color: number,
  radius = 0.145,
  zOff = 0.06
): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < dashes; i++) {
    const u0 = i / dashes;
    const u1 = u0 + 0.56 / dashes;
    const tt0 = lerp(t0, t1, u0);
    const tt1 = lerp(t0, t1, u1);
    const p0 = mathToWorld(tt0, fn(tt0), zOff);
    const p1 = mathToWorld(tt1, fn(tt1), zOff);
    const len = p0.distanceTo(p1);
    const m: DashMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, len, 12),
      makeInkTubeMat(color, 0.96, 0.34)
    );
    m.position.copy(p0).lerp(p1, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.clone().sub(p0).normalize());
    m.userData = { tMid: (tt0 + tt1) * 0.5 };
    g.add(m);
  }
  return g;
}

// 4A. Abstract Unlit Dashed Mathematical Trajectory Projection (never a physical pipe!)
const launchTube = new THREE.Group();
const launchRibbonMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  uniforms: {
    uTip: { value: 0 },
    uOpacity: { value: 0.9 },
    uSpace: { value: 0 },
    uInSky: { value: 0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform float uTip;
    uniform float uOpacity;
    uniform float uSpace;
    uniform float uInSky;
    varying vec2 vUv;
    void main() {
      float u = vUv.x;
      if (uTip <= 0.06 || u > min(uTip, 1.0)) discard;

      // Soft lift off the steel launchpad mount
      float baseFade = smoothstep(0.045, 0.13, u);

      // Clean open gap behind the hot rocket exhaust during liftoff;
      // seamlessly hand off into Point A (u = 1) once in orbital sky math
      float gapEnd = uTip - 0.055;
      float gapStart = uTip - 0.155;
      float headFade = mix(clamp((gapEnd - u) / max(0.001, gapEnd - gapStart), 0.0, 1.0), 1.0, step(0.5, uInSky) + (1.0 - step(0.5, uInSky)) * smoothstep(0.96, 0.995, uTip));
      float spanMask = baseFade * headFade;
      if (spanMask <= 0.01) discard;

      // Crisp textbook dashes (matching dashed e^t above Point A)
      float seg = fract(u * 24.0);
      float dash = smoothstep(0.04, 0.11, seg) * (1.0 - smoothstep(0.50, 0.57, seg));

      // Flat vector anti-aliased edge (ZERO 3D pipe shading or specular shine)
      float edge = abs(vUv.y - 0.5) * 2.0;
      float core = 1.0 - smoothstep(0.32, 0.96, edge);

      float alpha = spanMask * dash * core * uOpacity;
      if (alpha <= 0.01) discard;

      vec3 colDay   = vec3(0.118, 0.294, 0.522); // #1e4b85 sapphire cobalt ink
      vec3 colSpace = vec3(0.340, 0.610, 0.900); // crisp luminous cobalt in space
      vec3 col = mix(colDay, colSpace, smoothstep(0.22, 0.72, uSpace));
      gl_FragColor = vec4(col, alpha);
    }
  `,
});
{
  const segs = 96;
  const halfW = 0.068;
  const pos = new Float32Array((segs + 1) * 2 * 3);
  const uv = new Float32Array((segs + 1) * 2 * 2);
  const idx: number[] = [];
  const pPrev = new THREE.Vector3();
  const pNext = new THREE.Vector3();
  const tang = new THREE.Vector3();
  const perp = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const p = launchPos(u);
    pPrev.copy(launchPos(Math.max(0, u - 0.01)));
    pNext.copy(launchPos(Math.min(1, u + 0.01)));
    tang.subVectors(pNext, pPrev).normalize();
    perp.set(-tang.y, tang.x, 0).normalize();
    const o = i * 6;
    pos[o]     = p.x - perp.x * halfW; pos[o + 1] = p.y - perp.y * halfW; pos[o + 2] = p.z + 0.20;
    pos[o + 3] = p.x + perp.x * halfW; pos[o + 4] = p.y + perp.y * halfW; pos[o + 5] = p.z + 0.20;
    const uo = i * 4;
    uv[uo] = u; uv[uo + 1] = 0;
    uv[uo + 2] = u; uv[uo + 3] = 1;
    if (i < segs) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const rib = new THREE.Mesh(geo, launchRibbonMat);
  rib.renderOrder = 3;
  launchTube.add(rib);
}
// Subtle unlit telemetry interval dots along the hypothetical flight path
const launchDots: Array<THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>> = [];
const launchDotGeo = new THREE.CircleGeometry(0.11, 16);
for (const u of [0.18, 0.34, 0.50, 0.66, 0.82]) {
  const mat = new THREE.MeshBasicMaterial({
    color: COLORS.true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const dot = new THREE.Mesh(launchDotGeo, mat);
  const p = launchPos(u);
  dot.position.set(p.x, p.y, p.z + 0.22);
  dot.renderOrder = 4;
  dot.userData = { u };
  dot.visible = false;
  launchTube.add(dot);
  launchDots.push(dot);
}
const _dotDayCol = new THREE.Color(COLORS.true);
const _dotSpaceCol = new THREE.Color(0x579be6);
function updateLaunchTrace(launchU: number, opacity: number, spaceBlend: number, inSkyMath: boolean): void {
  launchRibbonMat.uniforms.uTip.value = clamp(launchU, 0, 1.25);
  launchRibbonMat.uniforms.uOpacity.value = opacity;
  launchRibbonMat.uniforms.uSpace.value = spaceBlend;
  launchRibbonMat.uniforms.uInSky.value = inSkyMath ? 1 : 0;
  launchTube.visible = opacity > 0.015 && launchU > 0.06;
  const inkB = clamp((spaceBlend - 0.22) / 0.50, 0, 1);
  for (const d of launchDots) {
    const a = computeLaunchTraceState({ u: d.userData.u as number, launchU, inSkyMath }) * opacity * 0.78;
    d.visible = a > 0.02;
    d.material.opacity = a;
    d.material.color.lerpColors(_dotDayCol, _dotSpaceCol, inkB);
  }
}
mathRig.add(launchTube);

// 4B. 3D Coordinate Axes anchored directly to Point A (0, 23.0, -72)
const axesGroup = new THREE.Group();
const tAxisMat = new THREE.MeshStandardMaterial({ color: 0x1b2733, roughness: 0.36, metalness: 0.55, transparent: true, opacity: 0 });
const hTickMat = new THREE.MeshStandardMaterial({ color: 0x1b2733, roughness: 0.36, metalness: 0.55, transparent: true, opacity: 0 });
const hConeMat = new THREE.MeshStandardMaterial({ color: 0x1b2733, roughness: 0.35, metalness: 0.45, transparent: true, opacity: 0 });
const hShaftMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { uOpacity: { value: 0 }, uSpace: { value: 0 } },
  vertexShader: `void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform float uOpacity, uSpace;
    void main(){
      vec3 inkDay   = vec3(0.106, 0.153, 0.200);
      vec3 inkSpace = vec3(0.90, 0.94, 0.98);
      float k = smoothstep(0.22, 0.72, uSpace);
      gl_FragColor = vec4(mix(inkDay, inkSpace, k), uOpacity);
    }
  `,
});
const dropMat = new THREE.LineDashedMaterial({ color: 0x1b2733, transparent: true, opacity: 0, dashSize: 0.6, gapSize: 0.4 });
const hOriginBase = mathToWorld(0, 0, Z_MATH);
const hAxisTop = mathToWorld(0, 5.05, Z_MATH);
const hShaftLen = hAxisTop.y - hOriginBase.y;
const hShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, hShaftLen, 12), hShaftMat);
hShaft.position.set(0, (hOriginBase.y + hAxisTop.y) / 2, PAD_Z + Z_MATH);
const hCone = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.62, 14), hConeMat);
hCone.position.copy(hAxisTop);
axesGroup.add(hShaft, hCone);

const tShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 1, 12), tAxisMat);
tShaft.rotation.z = -Math.PI / 2;
const tCone = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.62, 14), tAxisMat);
tCone.rotation.z = -Math.PI / 2;
axesGroup.add(tShaft, tCone);

const dropLineGeo = new THREE.BufferGeometry().setFromPoints([mathToWorld(0, 0, Z_MATH), mathToWorld(0, 1, Z_MATH)]);
const dropLine = new THREE.Line(dropLineGeo, dropMat);
dropLine.computeLineDistances();
axesGroup.add(dropLine);

const tickGroup = new THREE.Group();
for (const tv of [-1.0, 0, 0.5, 1.0, 1.5]) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.075, tv % 1 === 0 ? 0.48 : 0.32, 0.075), tAxisMat);
  m.position.copy(mathToWorld(tv, 0, Z_MATH)); tickGroup.add(m);
}
for (const hv of [1.0, 2.0, 3.0, 4.0, 5.0]) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.075, 0.075), hv >= 3.5 ? hConeMat : hTickMat);
  m.position.copy(mathToWorld(0, hv, Z_MATH)); tickGroup.add(m);
}
axesGroup.add(tickGroup);

// Crisp 3D Cartesian Blueprint Coordinate Grid (coplanar backdrop directly behind axes)
const skyGridGroup = new THREE.Group();
const gridMinorMat = new THREE.LineBasicMaterial({ color: 0x6f92b2, transparent: true, opacity: 0, depthWrite: false });
const gridMajorMat = new THREE.LineBasicMaterial({ color: 0x8fb5d6, transparent: true, opacity: 0, depthWrite: false });
{
  const minorPts: THREE.Vector3[] = [];
  const majorPts: THREE.Vector3[] = [];
  for (let tv = -1.5; tv <= 1.75; tv += 0.5) {
    const isMaj = Math.abs(tv - Math.round(tv)) < 0.01;
    const arr = isMaj ? majorPts : minorPts;
    arr.push(mathToWorld(tv, 0, Z_MATH - 0.16), mathToWorld(tv, 5.0, Z_MATH - 0.16));
  }
  for (let hv = 0; hv <= 5.05; hv += 0.5) {
    const isMaj = Math.abs(hv - Math.round(hv)) < 0.01;
    const arr = isMaj ? majorPts : minorPts;
    arr.push(mathToWorld(-1.5, hv, Z_MATH - 0.16), mathToWorld(1.75, hv, Z_MATH - 0.16));
  }
  skyGridGroup.add(
    new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(minorPts), gridMinorMat),
    new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(majorPts), gridMajorMat)
  );
}
axesGroup.add(skyGridGroup);
mathRig.add(axesGroup);

// 4C. Clean Jewel-Like Point A Anchor Dot (zero bulky ring collar!) & Soft Optical Glow
const anchorPos = mathToWorld(0, 1, Z_MATH + 0.01);
const anchorDot: DotMesh = new THREE.Mesh(
  new THREE.SphereGeometry(0.22, 24, 18),
  makeInkTubeMat(COLORS.true, 1, 0.42)
);
anchorDot.position.copy(anchorPos);
// Feather-soft optical glow sprite (zero hard ring edges — blends softly behind the active 3D point!)
const _glowCanvas = document.createElement('canvas');
_glowCanvas.width = 64; _glowCanvas.height = 64;
{
  const gCtx = _glowCanvas.getContext('2d')!;
  const grad = gCtx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0.0, 'rgba(255,255,255,0.92)');
  grad.addColorStop(0.28, 'rgba(255,255,255,0.48)');
  grad.addColorStop(0.62, 'rgba(255,255,255,0.12)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  gCtx.fillStyle = grad;
  gCtx.fillRect(0, 0, 64, 64);
}
const _glowTex = new THREE.CanvasTexture(_glowCanvas);
const spotGlowMat = new THREE.SpriteMaterial({
  map: _glowTex, color: 0xf0c975, transparent: true, opacity: 0, depthWrite: false,
});
const spotGlow = new THREE.Sprite(spotGlowMat);
spotGlow.renderOrder = 2;
spotGlow.visible = false;
scene.add(spotGlow);

const flashBead = new THREE.Mesh(
  new THREE.SphereGeometry(0.26, 18, 14),
  new THREE.MeshBasicMaterial({ color: new THREE.Color(2.0, 1.72, 1.18), toneMapped: false, transparent: true, opacity: 0 })
);
mathRig.add(anchorDot, flashBead);

// 4D. Precision Optical Drafting Curves covering t ∈ [-1.4, 1.5]
const trueDash = makeDashedCurve((t) => Math.exp(t), CURVE_T_MIN, CURVE_T_MAX, 48, COLORS.true, 0.062, Z_MATH);
const p0Tube = makeTubeCurve(() => 1, CURVE_T_MIN, CURVE_T_MAX, 58, 0.062, COLORS.p0, 1, Z_MATH);
const p1Tube = makeTubeCurve((t) => 1 + t, CURVE_T_MIN, CURVE_T_MAX, 58, 0.064, COLORS.p1, 1, Z_MATH + 0.01);
const p2Tube = makeTubeCurve((t) => taylorE(t, 2, 0.5), CURVE_T_MIN, CURVE_T_MAX, 72, 0.066, COLORS.p2, 1, Z_MATH + 0.02);
const p3Tube = makeTubeCurve((t) => taylorE(t, 3, 0.5, 1 / 6), CURVE_T_MIN, CURVE_T_MAX, 76, 0.070, COLORS.p3, 1, Z_MATH + 0.03);
mathRig.add(trueDash, p0Tube, p1Tube, p2Tube, p3Tube);

const ghostTubes: TubeMesh[] = [];
for (let n = 0; n <= 7; n++) {
  const m = makeTubeCurve((t) => taylorE(t, n), CURVE_T_MIN, CURVE_T_MAX, 64, 0.036, n === 7 ? COLORS.p3 : COLORS.p1, 0.42, Z_MATH - 0.04 + n * 0.004);
  m.visible = false;
  mathRig.add(m);
  ghostTubes.push(m);
}

const pivotBar = new THREE.Group();
pivotBar.position.copy(mathToWorld(0, 1, Z_MATH + 0.02));
const pivotRodMat = makeInkTubeMat(COLORS.p0, 0, 0.28);
const pivotRod = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.050, 15.2, 10), pivotRodMat);
pivotRod.rotation.z = -Math.PI / 2; pivotRod.position.x = 7.6;
pivotBar.add(pivotRod);
mathRig.add(pivotBar);

// 4E. 3D Ribbed Term Bands (+t, +c₂t², +c₃t³)
function makeRibbonBand(color: number, opacity: number, segs = 36): RibbonBandGroup {
  const g = new THREE.BufferGeometry();
  const verts = new Float32Array(segs * 6 * 3);
  g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
    color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false,
  }));
  const rGeo = new THREE.BufferGeometry();
  const rVerts = new Float32Array((segs + 1) * 2 * 3);
  rGeo.setAttribute('position', new THREE.BufferAttribute(rVerts, 3));
  const ribs = new THREE.LineSegments(rGeo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: opacity * 2.1 }));
  const grp = new THREE.Group() as RibbonBandGroup;
  grp.add(mesh, ribs);
  grp.userData = { mesh, ribs, segs };
  return grp;
}

function updateRibbonBand(
  grp: RibbonBandGroup,
  fnLo: (t: number) => number,
  fnHi: (t: number) => number,
  tEnd: number,
  alpha: number,
  zOff = 0.14
): void {
  if (alpha <= 0.02 || tEnd <= 0.02) { grp.visible = false; return; }
  grp.visible = true;
  const segs = grp.userData.segs;
  const posAttr = grp.userData.mesh.geometry.attributes.position as THREE.BufferAttribute;
  const rPosAttr = grp.userData.ribs.geometry.attributes.position as THREE.BufferAttribute;
  const pos = posAttr.array as Float32Array;
  const rPos = rPosAttr.array as Float32Array;
  for (let i = 0; i < segs; i++) {
    const t0 = (i / segs) * tEnd, t1 = ((i + 1) / segs) * tEnd;
    const bl = mathToWorld(t0, fnLo(t0), zOff), tl = mathToWorld(t0, fnHi(t0), zOff);
    const br = mathToWorld(t1, fnLo(t1), zOff), tr = mathToWorld(t1, fnHi(t1), zOff);
    const o = i * 18;
    pos[o] = bl.x; pos[o + 1] = bl.y; pos[o + 2] = bl.z;
    pos[o + 3] = br.x; pos[o + 4] = br.y; pos[o + 5] = br.z;
    pos[o + 6] = tr.x; pos[o + 7] = tr.y; pos[o + 8] = tr.z;
    pos[o + 9] = bl.x; pos[o + 10] = bl.y; pos[o + 11] = bl.z;
    pos[o + 12] = tr.x; pos[o + 13] = tr.y; pos[o + 14] = tr.z;
    pos[o + 15] = tl.x; pos[o + 16] = tl.y; pos[o + 17] = tl.z;
  }
  for (let i = 0; i <= segs; i++) {
    const t = (i / segs) * tEnd;
    const b = mathToWorld(t, fnLo(t), zOff + 0.02), hi = mathToWorld(t, fnHi(t), zOff + 0.02);
    const o = i * 6;
    if (i % 3 === 0) {
      rPos[o] = b.x; rPos[o + 1] = b.y; rPos[o + 2] = b.z;
      rPos[o + 3] = hi.x; rPos[o + 4] = hi.y; rPos[o + 5] = hi.z;
    } else {
      rPos[o] = rPos[o + 1] = rPos[o + 2] = rPos[o + 3] = rPos[o + 4] = rPos[o + 5] = 0;
    }
  }
  posAttr.needsUpdate = true;
  rPosAttr.needsUpdate = true;
  grp.userData.mesh.material.opacity = 0.16 * alpha;
  grp.userData.ribs.material.opacity = 0.44 * alpha;
}
const bandP1 = makeRibbonBand(COLORS.p1, 0.16);
const bandP2 = makeRibbonBand(COLORS.p2, 0.18);
const bandP3 = makeRibbonBand(COLORS.p3, 0.18);
mathRig.add(bandP1, bandP2, bandP3);

// 4F. Crisp 3D Slope Triangle at A (solid translucent sage wedge + bold unlit bars — zero 1px hairline invisibility!)
const slopeTri = new THREE.Group();
{
  const pA = mathToWorld(0, 1, Z_MATH + 0.01);
  const pB = mathToWorld(1, 1, Z_MATH + 0.01);
  const pC = mathToWorld(1, 2, Z_MATH + 0.01);
  const triGeo = new THREE.BufferGeometry().setFromPoints([pA, pB, pC]);
  const triFill = new THREE.Mesh(triGeo, new THREE.MeshBasicMaterial({
    color: COLORS.p2, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false,
  }));
  triFill.userData.isFill = true;
  slopeTri.add(triFill);

  const barMat = new THREE.MeshBasicMaterial({ color: 0x3eb085, transparent: true, opacity: 0.92, depthWrite: false });
  const runBar = new THREE.Mesh(new THREE.BoxGeometry(pB.x - pA.x, 0.10, 0.04), barMat);
  runBar.position.set((pA.x + pB.x) * 0.5, pA.y, pA.z + 0.005);
  const riseBar = new THREE.Mesh(new THREE.BoxGeometry(0.10, pC.y - pB.y, 0.04), barMat);
  riseBar.position.set(pB.x, (pB.y + pC.y) * 0.5, pB.z + 0.005);
  const cSz = 0.72;
  const cornerH = new THREE.Mesh(new THREE.BoxGeometry(cSz, 0.065, 0.04), barMat);
  cornerH.position.set(pB.x - cSz * 0.5, pB.y + cSz, pB.z + 0.006);
  const cornerV = new THREE.Mesh(new THREE.BoxGeometry(0.065, cSz, 0.04), barMat);
  cornerV.position.set(pB.x - cSz, pB.y + cSz * 0.5, pB.z + 0.006);
  slopeTri.add(runBar, riseBar, cornerH, cornerV);
}
mathRig.add(slopeTri);

// 4G. Sculpted 3D Curly Brace Error Caliper ("}" on right, "{" on left) spanning Δ cleanly!
const gapCaliper = new THREE.Group();
const gapMat = new THREE.MeshPhysicalMaterial({
  color: COLORS.err, emissive: COLORS.err, emissiveIntensity: 0.34,
  roughness: 0.24, metalness: 0.42, clearcoat: 0.48, transparent: true, opacity: 0.97,
});
const gapBraceMesh = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>(new THREE.BufferGeometry(), gapMat);
const bridgeMat = new THREE.MeshStandardMaterial({
  color: 0xd4ad5a, roughness: 0.28, metalness: 0.85, transparent: true, opacity: 0.95,
});
const gapBridgeTop = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 10), bridgeMat);
const gapBridgeBot = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 10), bridgeMat);
gapCaliper.add(gapBraceMesh, gapBridgeTop, gapBridgeBot);
const guideGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
const guideLine = new THREE.Line(guideGeo, new THREE.LineDashedMaterial({ color: 0x8fa8c2, transparent: true, opacity: 0.65, dashSize: 0.55, gapSize: 0.38 }));
gapCaliper.add(guideLine);
mathRig.add(gapCaliper);

// Delicate pinhead endpoint dots
const makeTipDot = (col: number): DotMesh => new THREE.Mesh(
  new THREE.SphereGeometry(0.155, 18, 14),
  makeInkTubeMat(col, 1, 0.45)
);
const tipTrue = makeTipDot(COLORS.true);
const tipP0 = makeTipDot(COLORS.p0);
const tipP1 = makeTipDot(COLORS.p1);
const tipP2 = makeTipDot(COLORS.p2);
const tipP3 = makeTipDot(COLORS.p3);
mathRig.add(tipTrue, tipP0, tipP1, tipP2, tipP3);

// 4G2. Living Instruments: Strobe Photo Beads + Dual Reading Hairlines (time floor ↓ & height pole ←)
const strobeGroup = new THREE.Group();
const strobeTimes = [-0.6, -0.3, 0.25, 0.5, 1.0];
const strobeEntries: StrobeEntry[] = strobeTimes.map((ts) => {
  const hy = Math.exp(ts);
  const pDot = mathToWorld(ts, hy, Z_MATH + 0.04);
  const pLeft = mathToWorld(0, hy, Z_MATH + 0.01);
  const pBot = mathToWorld(ts, 0, Z_MATH + 0.01);

  const bead = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 18, 14),
    new THREE.MeshBasicMaterial({ color: COLORS.true, transparent: true, opacity: 0, depthWrite: false })
  );
  bead.position.copy(pDot);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.24, 0.30, 24),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
  );
  ring.position.copy(pDot);

  const hGeo = new THREE.BufferGeometry().setFromPoints([pDot, pLeft]);
  const hMat = new THREE.LineDashedMaterial({ color: 0x1e4b85, transparent: true, opacity: 0, dashSize: 0.38, gapSize: 0.28 });
  const hLine = new THREE.Line(hGeo, hMat);
  hLine.computeLineDistances();

  const vGeo = new THREE.BufferGeometry().setFromPoints([pDot, pBot]);
  const vMat = new THREE.LineDashedMaterial({ color: 0x8f6620, transparent: true, opacity: 0, dashSize: 0.38, gapSize: 0.28 });
  const vLine = new THREE.Line(vGeo, vMat);
  vLine.computeLineDistances();

  const footTick = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0x8f6620, transparent: true, opacity: 0, depthWrite: false })
  );
  footTick.position.copy(pBot);

  const poleTick = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0x1e4b85, transparent: true, opacity: 0, depthWrite: false })
  );
  poleTick.position.copy(pLeft);

  strobeGroup.add(bead, ring, hLine, vLine, footTick, poleTick);
  return { t: ts, h: hy, pDot, pLeft, pBot, bead, ring, hLine, hMat, vLine, vMat, footTick, poleTick };
});
strobeGroup.visible = false;
mathRig.add(strobeGroup);

function updateStrobeGuides(alpha: number, maxT: number, sec = 0, minT = -Infinity): ActiveStrobe[] {
  strobeGroup.visible = alpha > 0.02;
  if (!strobeGroup.visible) return [];
  const active: ActiveStrobe[] = [];
  for (let i = 0; i < strobeEntries.length; i++) {
    const e = strobeEntries[i];
    const inRange = e.t >= minT && e.t <= maxT + 0.04;
    const distOk = minT < 0 && maxT <= 0.05
      ? clamp((e.t - minT + 0.05) / 0.14, 0, 1) * clamp((maxT - e.t + 0.05) / 0.14, 0, 1)
      : clamp((maxT - e.t + 0.04) / 0.14, 0, 1);
    const vis = (inRange ? distOk : 0) * alpha;
    e.bead.visible = vis > 0.02;
    e.ring.visible = vis > 0.02;
    e.hLine.visible = vis > 0.02;
    e.vLine.visible = vis > 0.02;
    e.footTick.visible = vis > 0.02;
    e.poleTick.visible = vis > 0.02;
    if (vis > 0.02) {
      e.bead.material.opacity = vis * 0.92;
      const pulse = 1.0 + 0.16 * Math.sin(sec * 3.4 - i * 1.1);
      e.ring.scale.setScalar(pulse);
      e.ring.material.opacity = vis * 0.72;
      e.hMat.opacity = vis * 0.85;
      e.vMat.opacity = vis * 0.88;
      e.footTick.material.opacity = vis * 0.95;
      e.poleTick.material.opacity = vis * 0.95;
      active.push({ ...e, vis });
    }
  }
  return active;
}

// 4G2b. Translucent Frosted Future-Fog Curtain (keeps t > 0 veiled behind clouds through b05)
const futureFogGroup = new THREE.Group();
const futureFogMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  uniforms: {
    uOpacity: { value: 0 },
    uTime: { value: 0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform float uOpacity;
    uniform float uTime;
    varying vec2 vUv;
    void main() {
      if (uOpacity <= 0.01) discard;
      float leftRamp = smoothstep(0.0, 0.055, vUv.x);
      float rightFade = 1.0 - smoothstep(0.90, 1.0, vUv.x);
      float botFade = smoothstep(0.0, 0.06, vUv.y);
      float topFade = 1.0 - smoothstep(0.92, 1.0, vUv.y);
      // Soft drifting mist layers + crisp architectural left boundary stripe
      float mist = 0.05 * sin(vUv.y * 14.0 + uTime * 0.45) * cos(vUv.x * 8.0 - uTime * 0.3);
      float hatch = smoothstep(0.86, 0.96, sin((vUv.x * 26.0 + vUv.y * 22.0) * 3.14159)) * 0.055;
      float edgeLine = exp(-pow((vUv.x - 0.012) / 0.008, 2.0)) * 0.62;
      vec3 fogBase = vec3(0.87, 0.90, 0.93);
      vec3 edgeCol = vec3(0.49, 0.35, 0.11); // warm ochre cloud-edge datum
      vec3 col = mix(fogBase, edgeCol, edgeLine * 0.55);
      float a = clamp(leftRamp * rightFade * botFade * topFade * (0.76 + mist + hatch) + edgeLine * 0.52, 0.0, 0.90) * uOpacity;
      gl_FragColor = vec4(col, a);
    }
  `,
});
let futureFogSeamMat: THREE.LineDashedMaterial;
{
  const pBL = mathToWorld(0.06, -0.15, Z_MATH + 0.06);
  const pTR = mathToWorld(1.85, 5.10, Z_MATH + 0.06);
  const fogMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(pTR.x - pBL.x, pTR.y - pBL.y),
    futureFogMat
  );
  fogMesh.position.set((pBL.x + pTR.x) * 0.5, (pBL.y + pTR.y) * 0.5, PAD_Z + Z_MATH + 0.06);
  fogMesh.renderOrder = 6;
  futureFogGroup.add(fogMesh);
  // Crisp dashed left seam along cloud boundary t = 0.06
  futureFogSeamMat = new THREE.LineDashedMaterial({ color: 0x7d5a1c, transparent: true, opacity: 0, dashSize: 0.48, gapSize: 0.32 });
  const seamLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([
      mathToWorld(0.06, -0.08, Z_MATH + 0.08),
      mathToWorld(0.06, 4.95, Z_MATH + 0.08),
    ]),
    futureFogSeamMat
  );
  seamLine.computeLineDistances();
  futureFogGroup.add(seamLine);
  futureFogGroup.userData.seamLine = seamLine;
}
futureFogGroup.visible = false;
mathRig.add(futureFogGroup);

function updateFutureFog(alpha: number, sec = 0): void {
  const a = clamp(alpha, 0, 1);
  futureFogGroup.visible = a > 0.015;
  if (!futureFogGroup.visible) return;
  futureFogMat.uniforms.uOpacity.value = a;
  futureFogMat.uniforms.uTime.value = sec;
  futureFogSeamMat.opacity = a * 0.72;
}

// 4G2c. Physical -> Graph Bridge (maps 1D vertical climb onto the (t, h) coordinate chart)
export interface PhysBridgeResult {
  pAxis: THREE.Vector3;
  pCurve: THREE.Vector3;
  tSafe: number;
  hVal: number;
}

const physBridgeGroup = new THREE.Group();
const pbDatumMat = new THREE.LineDashedMaterial({ color: 0x7d5a1c, transparent: true, opacity: 0, dashSize: 0.45, gapSize: 0.32 });
const pbConnMat = new THREE.LineDashedMaterial({ color: 0x1e4b85, transparent: true, opacity: 0, dashSize: 0.32, gapSize: 0.24 });
const pbRailMat = new THREE.MeshBasicMaterial({ color: 0x1e4b85, transparent: true, opacity: 0, depthWrite: false });
const pbDotMat = new THREE.MeshBasicMaterial({ color: 0x1e4b85, transparent: true, opacity: 0, depthWrite: false });
const pbDotRingMat = new THREE.MeshBasicMaterial({ color: 0xfaf9f6, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
const pbCurveDotMat = new THREE.MeshBasicMaterial({ color: 0x1e4b85, transparent: true, opacity: 0, depthWrite: false });
const pbConnGeo = new THREE.BufferGeometry().setFromPoints([mathToWorld(-0.4, 0.67, Z_MATH + 0.05), mathToWorld(0, 0.67, Z_MATH + 0.05)]);
const pbConnPosAttr = pbConnGeo.attributes.position as THREE.BufferAttribute;
const pbConnLine = new THREE.Line(pbConnGeo, pbConnMat);
const pbElevDot = new THREE.Mesh(new THREE.SphereGeometry(0.20, 18, 14), pbDotMat);
const pbElevRing = new THREE.Mesh(new THREE.RingGeometry(0.27, 0.34, 24), pbDotRingMat);
const pbCurveDot = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), pbCurveDotMat);
{
  // Horizontal cloud-edge datum line at h = 1 spanning across the chart
  const datumLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([
      mathToWorld(-1.25, 1.0, Z_MATH + 0.02),
      mathToWorld(1.55, 1.0, Z_MATH + 0.02),
    ]),
    pbDatumMat
  );
  datumLine.computeLineDistances();
  // Vertical climb highlight rail along t = 0 from h = 0 to h = 1.65
  const railBot = mathToWorld(0, 0, Z_MATH + 0.03);
  const railTop = mathToWorld(0, 1.65, Z_MATH + 0.03);
  const railMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.085, railTop.y - railBot.y, 10),
    pbRailMat
  );
  railMesh.position.set(0, (railBot.y + railTop.y) * 0.5, PAD_Z + Z_MATH + 0.03);
  physBridgeGroup.add(datumLine, railMesh, pbConnLine, pbElevDot, pbElevRing, pbCurveDot);
}
physBridgeGroup.visible = false;
mathRig.add(physBridgeGroup);

function updatePhysBridge(alpha: number, drawT = 0, sec = 0): PhysBridgeResult | null {
  const a = clamp(alpha, 0, 1);
  physBridgeGroup.visible = a > 0.02;
  if (!physBridgeGroup.visible) return null;
  pbDatumMat.opacity = a * 0.62;
  pbRailMat.opacity = a * 0.32;
  const tSafe = clamp(drawT, -0.95, 0.0);
  const hVal = Math.exp(tSafe);
  const pCurve = mathToWorld(tSafe, hVal, Z_MATH + 0.06);
  const pAxis = mathToWorld(0, hVal, Z_MATH + 0.06);
  pbElevDot.position.copy(pAxis);
  pbElevRing.position.copy(pAxis);
  const pulse = 1.0 + 0.14 * Math.sin(sec * 3.8);
  pbElevRing.scale.setScalar(pulse);
  pbCurveDot.position.copy(pCurve);
  pbDotMat.opacity = a * 0.94;
  pbDotRingMat.opacity = a * 0.85;
  const showSpan = Math.abs(tSafe) > 0.05;
  pbConnLine.visible = showSpan;
  pbCurveDot.visible = showSpan;
  if (showSpan) {
    const arr = pbConnPosAttr.array as Float32Array;
    arr[0] = pCurve.x; arr[1] = pCurve.y; arr[2] = pCurve.z;
    arr[3] = pAxis.x; arr[4] = pAxis.y; arr[5] = pAxis.z;
    pbConnPosAttr.needsUpdate = true;
    pbConnLine.computeLineDistances();
    pbConnMat.opacity = a * 0.82;
    pbCurveDotMat.opacity = a * 0.88;
  }
  return { pAxis, pCurve, tSafe, hVal };
}

// 4G3. Act 5 Physical "Why Curves Bend" Step Blocks (+1, +3, +5 → totals 1, 4, 9)
interface StepSliceEntry {
  k: number;
  sIdx: number;
  isTop: boolean;
  mesh: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;
  mat: THREE.MeshBasicMaterial;
  edges: THREE.LineSegments<THREE.EdgesGeometry, THREE.LineBasicMaterial>;
  tNow: number;
  hHi: number;
  delta: number;
  total: number;
}

const stepBlocksGroup = new THREE.Group();
const STEP_T_LIST = [0.42, 0.84, 1.26];
const STEP_UNIT_H = 0.24; // total rise = 1, 4, 9 units => +0.24, +0.96, +2.16 (max h = 3.16, generous sky headroom!)
const STEP_SLICE_COLS = [0x8f6620, 0x265c48, 0x1a5663];
const STEP_SLICES: StepSliceEntry[] = [];
let stepRefLine: THREE.Line<THREE.BufferGeometry, THREE.LineDashedMaterial>;
let stepTopCurveMat: THREE.MeshBasicMaterial;
{
  const baseLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([
      mathToWorld(0, 1, Z_MATH - 0.03),
      mathToWorld(1.32, 1 + 3 * STEP_UNIT_H, Z_MATH - 0.03),
    ]),
    new THREE.LineDashedMaterial({ color: 0x573a78, transparent: true, opacity: 0, dashSize: 0.45, gapSize: 0.30 })
  );
  baseLine.computeLineDistances();
  stepBlocksGroup.add(baseLine);
  stepRefLine = baseLine;
  stepBlocksGroup.userData.refLine = baseLine;

  const wBar = 2.05;
  for (let k = 0; k < 3; k++) {
    const tNow = STEP_T_LIST[k];
    const pStart = mathToWorld(tNow, 1, Z_MATH + 0.02);
    // Build stacked jump slices so learner literally counts prev + new slice!
    for (let sIdx = 0; sIdx <= k; sIdx++) {
      const hLo = 1 + sIdx * sIdx * STEP_UNIT_H;
      const hHi = 1 + (sIdx + 1) * (sIdx + 1) * STEP_UNIT_H;
      const yLo = mathToWorld(tNow, hLo, 0).y;
      const yHi = mathToWorld(tNow, hHi, 0).y;
      const boxH = Math.max(0.1, yHi - yLo - 0.06);
      const isTop = sIdx === k;
      const mat = new THREE.MeshBasicMaterial({
        color: STEP_SLICE_COLS[sIdx],
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(wBar, boxH, 0.22), mat);
      mesh.position.set(pStart.x, (yLo + yHi) * 0.5, PAD_Z + Z_MATH + 0.02);
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(wBar, boxH, 0.22)),
        new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 })
      );
      edges.position.copy(mesh.position);
      stepBlocksGroup.add(mesh, edges);
      STEP_SLICES.push({ k, sIdx, isTop, mesh, mat, edges, tNow, hHi, delta: 2 * sIdx + 1, total: (k + 1) * (k + 1) });
    }
  }
  // Smooth curve connecting the tops (0, 1) -> (1, 1+1u) -> (2, 1+4u) -> (3, 1+9u)
  const curvePts: THREE.Vector3[] = [];
  for (let i = 0; i <= 36; i++) {
    const f = i / 36;
    const tC = f * 1.26;
    const kC = f * 3;
    curvePts.push(mathToWorld(tC, 1 + kC * kC * STEP_UNIT_H, Z_MATH + 0.16));
  }
  stepTopCurveMat = new THREE.MeshBasicMaterial({ color: COLORS.p2, transparent: true, opacity: 0, depthWrite: false });
  const topCurve = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curvePts), 40, 0.068, 10, false), stepTopCurveMat);
  stepBlocksGroup.add(topCurve);
  stepBlocksGroup.userData.topCurve = topCurve;
  stepBlocksGroup.userData.topCurveMat = stepTopCurveMat;
}
stepBlocksGroup.visible = false;
mathRig.add(stepBlocksGroup);

function updateStepBlocks(alpha: number, progress = 1): StepBlockLabel[] {
  stepBlocksGroup.visible = alpha > 0.02;
  if (!stepBlocksGroup.visible) return [];
  const p = clamp(progress, 0, 1);
  stepRefLine.material.opacity = alpha * 0.72 * clamp(p * 1.4, 0, 1);
  stepTopCurveMat.opacity = alpha * 0.90 * clamp((p - 0.52) / 0.35, 0, 1);
  const labels: StepBlockLabel[] = [];
  for (const sl of STEP_SLICES) {
    const appearAt = sl.k * 0.24;
    const vis = clamp((p - appearAt) / 0.20, 0, 1) * alpha;
    sl.mesh.visible = vis > 0.02;
    sl.edges.visible = vis > 0.02;
    sl.mat.opacity = vis * (sl.isTop ? 0.78 : 0.34);
    sl.edges.material.opacity = vis * (sl.isTop ? 0.55 : 0.24);
    if (sl.isTop && vis > 0.25) {
      labels.push({
        k: sl.k,
        delta: sl.delta,
        total: sl.total,
        topPos: mathToWorld(sl.tNow, sl.hHi, Z_MATH + 0.18),
        botPos: mathToWorld(sl.tNow, 1, Z_MATH + 0.18),
        vis,
      });
    }
  }
  return labels;
}

// 4I. Alternate 3D Sky Curve Optical HUD Plate (clean grid, crisp cliff barrier!)
const altGroup = new THREE.Group();
scene.add(altGroup);
const altTrueTube = makeTubeCurve(() => 0, -2, 2, 72, 0.072, COLORS.true, 0.96, 0.16);
const altTrueTubeR = makeTubeCurve(() => 0, 1.2, 2, 24, 0.072, COLORS.true, 0.96, 0.16);
altTrueTubeR.visible = false;
const altPolyTube = makeTubeCurve(() => 0, -2, 2, 72, 0.078, COLORS.p2, 0.96, 0.34);
const altGhostTube = makeTubeCurve(() => 0, -2, 2, 72, 0.052, COLORS.p1, 0.54, 0.04);

// Observatory Optical Drafting Frame behind alternate curves (Acts 7–8 continuity)
const altBackPlane = new THREE.Mesh(
  new THREE.PlaneGeometry(42, 28),
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {},
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      varying vec2 vUv;
      void main() {
        vec2 c = vUv - vec2(0.5);
        float d = length(c * vec2(1.0, 1.28));
        vec3 centerCol = vec3(0.11, 0.165, 0.245); // warm-lit slate observatory glass
        vec3 edgeCol = vec3(0.055, 0.09, 0.15);    // deep twilight indigo perimeter
        vec3 col = mix(centerCol, edgeCol, smoothstep(0.08, 0.74, d));
        // Subtle warm horizon lift at lower third to echo the coastal glow below
        float warmGlow = exp(-pow((vUv.y - 0.10) * 3.6, 2.0)) * 0.18;
        col += vec3(0.45, 0.34, 0.20) * warmGlow;
        float a = mix(0.70, 0.86, smoothstep(0.15, 0.85, d));
        gl_FragColor = vec4(col, a);
      }
    `,
  })
);
altBackPlane.position.set(0, 0, -0.44);

// Machined brushed-brass perimeter molding & corner L-brackets
const altBrassMat = new THREE.MeshStandardMaterial({
  color: 0xc9a55b,
  emissive: 0x3b2c12,
  emissiveIntensity: 0.22,
  roughness: 0.34,
  metalness: 0.82,
});
const altTrimGroup = new THREE.Group();
{
  const w = 42.3, h = 28.3, zT = -0.34, t = 0.16;
  const topB = new THREE.Mesh(new THREE.BoxGeometry(w, t, 0.18), altBrassMat); topB.position.set(0, h * 0.5, zT);
  const botB = new THREE.Mesh(new THREE.BoxGeometry(w, t, 0.18), altBrassMat); botB.position.set(0, -h * 0.5, zT);
  const lftB = new THREE.Mesh(new THREE.BoxGeometry(t, h, 0.18), altBrassMat); lftB.position.set(-w * 0.5, 0, zT);
  const rgtB = new THREE.Mesh(new THREE.BoxGeometry(t, h, 0.18), altBrassMat); rgtB.position.set(w * 0.5, 0, zT);
  altTrimGroup.add(topB, botB, lftB, rgtB);
  // Corner L-brackets
  const bl = 2.6, bt = 0.34;
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const ch = new THREE.Mesh(new THREE.BoxGeometry(bl, bt, 0.24), altBrassMat);
      ch.position.set(sx * (w * 0.5 - bl * 0.5 + 0.08), sy * (h * 0.5 + 0.04), zT + 0.03);
      const cv = new THREE.Mesh(new THREE.BoxGeometry(bt, bl, 0.24), altBrassMat);
      cv.position.set(sx * (w * 0.5 + 0.04), sy * (h * 0.5 - bl * 0.5 + 0.08), zT + 0.03);
      altTrimGroup.add(ch, cv);
    }
  }
  // Vertical brass support stanchions tapering down into horizon haze
  const stanMat = new THREE.MeshBasicMaterial({ color: 0xb99652, transparent: true, opacity: 0.26, depthWrite: false });
  for (const sx of [-18.5, 18.5]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 30, 8), stanMat);
    leg.position.set(sx, -h * 0.5 - 15.0, zT - 0.12);
    altTrimGroup.add(leg);
  }
}

const altFrameEdges = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.PlaneGeometry(41.2, 27.2)),
  new THREE.LineBasicMaterial({ color: 0x8ea9c4, transparent: true, opacity: 0.28 })
);
altFrameEdges.position.set(0, 0, -0.36);

const altGridMat = new THREE.LineBasicMaterial({ color: 0x6f92b2, transparent: true, opacity: 0.18, depthWrite: false });
const altGridPts: THREE.Vector3[] = [];
for (let gx = -20; gx <= 20; gx += 4) {
  altGridPts.push(new THREE.Vector3(gx, -13.5, -0.35), new THREE.Vector3(gx, 13.5, -0.35));
}
for (let gy = -12; gy <= 12; gy += 4) {
  altGridPts.push(new THREE.Vector3(-20, gy, -0.35), new THREE.Vector3(20, gy, -0.35));
}
const altGrid = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(altGridPts), altGridMat);

// Crisp Laser-Cut Crimson Energy-Contour Asymptote Barrier for x = +1
const altWallMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(COLORS.err) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform float uTime; uniform vec3 uColor; varying vec2 vUv;
    void main(){
      float edge = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
      float xDist = abs(vUv.x - 0.5) * 2.0;
      float filament = smoothstep(0.15, 0.02, xDist);
      float halo = exp(-pow(xDist * 2.2, 2.0)) * 0.28;
      float ticks = smoothstep(0.25, 0.95, sin(vUv.y * 44.0 - uTime * 2.6)) * smoothstep(0.45, 0.08, xDist) * 0.22;
      float a = edge * clamp(filament * 0.88 + halo + ticks, 0.0, 1.0);
      vec3 col = mix(uColor, vec3(1.0, 0.86, 0.80), filament * 0.34);
      gl_FragColor = vec4(col * (1.02 + filament * 0.2), a);
    }
  `,
});
const altWall = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 27.6), altWallMat);
const altMirror = new THREE.Mesh(
  new THREE.PlaneGeometry(0.12, 27.6),
  new THREE.MeshBasicMaterial({ color: COLORS.p0, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false })
);
const altSafeZone = new THREE.Mesh(
  new THREE.PlaneGeometry(10, 27.2),
  new THREE.MeshBasicMaterial({ color: COLORS.p2, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false })
);
const altCenterDot: DotMesh = new THREE.Mesh(new THREE.SphereGeometry(0.45, 20, 16), makeInkTubeMat(COLORS.p0, 1, 0.46));
const altProbeDot: DotMesh = new THREE.Mesh(new THREE.SphereGeometry(0.40, 20, 16), makeInkTubeMat(COLORS.err, 1, 0.48));
const altAxes = new THREE.Group();
const altYMat = new THREE.MeshStandardMaterial({ color: 0xe6eff8, roughness: 0.34, metalness: 0.42, transparent: true, opacity: 0.92 });
{
  const xa = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 39.2, 10), altYMat); xa.rotation.z = -Math.PI / 2;
  const xCone = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.72, 12), altYMat); xCone.rotation.z = -Math.PI / 2; xCone.position.set(19.8, 0, 0);
  const ya = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 26.2, 10), altYMat);
  const yCone = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.72, 12), altYMat); yCone.position.set(0, 13.3, 0);
  altAxes.add(xa, xCone, ya, yCone);
  for (let gx = -16; gx <= 16; gx += 4) {
    if (gx === 0) continue;
    const tk = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 0.08), altYMat);
    tk.position.set(gx, 0, 0);
    altAxes.add(tk);
  }
  for (let gy = -12; gy <= 12; gy += 4) {
    if (gy === 0) continue;
    const tk = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.08, 0.08), altYMat);
    tk.position.set(0, gy, 0);
    altAxes.add(tk);
  }
}
altGroup.add(altBackPlane, altTrimGroup, altFrameEdges, altGrid, altAxes, altSafeZone, altWall, altMirror, altTrueTube, altTrueTubeR, altGhostTube, altPolyTube, altCenterDot, altProbeDot);
altGroup.position.set(10, 29, PAD_Z);
altGroup.visible = false;

// Cleanly clip branch curves at yMin/yMax instead of flattening vertices sideways along ceiling!
function buildBranchPts(
  fn: (x: number) => number,
  x0: number,
  x1: number,
  segs: number,
  yScale: number,
  xScale: number,
  yMin = -2.4,
  yMax = 2.95
): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segs; i++) {
    const x = lerp(x0, x1, i / segs);
    const raw = fn(x);
    if (!Number.isFinite(raw) || raw < yMin || raw > yMax) continue;
    pts.push(new THREE.Vector3(x * xScale, raw * yScale, 0.18));
  }
  return pts;
}

let lastAltSig = '';
function setAltCurve(
  fnTrue: (x: number) => number,
  fnPoly: (x: number) => number,
  fnGhost: ((x: number) => number) | null,
  xMin: number,
  xMax: number,
  yScale: number,
  xScale: number,
  centerPt: [number, number] | null,
  probePt: [number, number] | null,
  poleCfg: { pole: number } | null,
  cacheKey: string | null = null
): void {
  if (cacheKey && cacheKey === lastAltSig) {
    return;
  }
  if (cacheKey) lastAltSig = cacheKey;

  const leftMax = poleCfg ? poleCfg.pole - 0.18 : xMax;
  const lPts = buildBranchPts(fnTrue, xMin, leftMax, poleCfg ? 48 : 56, yScale, xScale);
  if (lPts.length >= 2) {
    altTrueTube.geometry.dispose();
    altTrueTube.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lPts), poleCfg ? 48 : 56, 0.072, 10, false);
    altTrueTube.visible = true;
  } else altTrueTube.visible = false;

  if (poleCfg && xMax > poleCfg.pole + 0.18) {
    const rPts = buildBranchPts(fnTrue, poleCfg.pole + 0.18, xMax, 28, yScale, xScale, -2.9, 2.95);
    if (rPts.length >= 2) {
      altTrueTubeR.geometry.dispose();
      altTrueTubeR.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rPts), 28, 0.072, 10, false);
      altTrueTubeR.visible = true;
    } else altTrueTubeR.visible = false;
  } else altTrueTubeR.visible = false;

  const pPts = buildBranchPts(fnPoly, xMin, xMax, 60, yScale, xScale);
  if (pPts.length >= 2) {
    altPolyTube.geometry.dispose();
    altPolyTube.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pPts), 56, 0.078, 10, false);
    altPolyTube.visible = true;
  }
  altGhostTube.visible = !!fnGhost;
  if (fnGhost) {
    const gPts = buildBranchPts(fnGhost, xMin, xMax, 52, yScale, xScale);
    if (gPts.length >= 2) {
      altGhostTube.geometry.dispose();
      altGhostTube.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(gPts), 52, 0.052, 8, false);
    }
  }
  altCenterDot.visible = !!centerPt;
  if (centerPt) altCenterDot.position.set(centerPt[0] * xScale, clamp(centerPt[1], -2.4, 2.95) * yScale, 0.44);
  altProbeDot.visible = !!probePt;
  if (probePt) altProbeDot.position.set(probePt[0] * xScale, clamp(probePt[1], -2.4, 2.95) * yScale, 0.48);
  altWall.visible = !!poleCfg; altMirror.visible = !!poleCfg; altSafeZone.visible = !!poleCfg;
  if (poleCfg) {
    altWall.position.set(poleCfg.pole * xScale, 0, 0);
    altMirror.position.set(-poleCfg.pole * xScale, 0, 0);
    altSafeZone.scale.set((2 * poleCfg.pole * xScale) / 10, 1, 1);
    altSafeZone.position.set(0, 0, -0.18);
  }
}

export {
  Z_MATH, CURVE_T_MIN, CURVE_T_MAX,
  mathRig, makeTubeCurve, updateTubeGeo, setTubeRange, setTubeFrac, makeDashedCurve,
  launchTube, updateLaunchTrace, axesGroup, skyGridGroup, gridMinorMat, gridMajorMat,
  tAxisMat, hTickMat, hConeMat, hShaftMat, dropMat,
  hOriginBase, hAxisTop, hShaft, tShaft, tCone, dropLine, tickGroup,
  anchorDot, spotGlow, spotGlowMat, flashBead,
  trueDash, p0Tube, p1Tube, p2Tube, p3Tube, ghostTubes,
  pivotBar, pivotRodMat,
  bandP1, bandP2, bandP3, updateRibbonBand,
  slopeTri,
  gapCaliper, gapMat, gapBraceMesh, gapBridgeTop, gapBridgeBot, bridgeMat, guideGeo, guideLine,
  tipTrue, tipP0, tipP1, tipP2, tipP3,
  strobeGroup, updateStrobeGuides, updateFutureFog, updatePhysBridge, stepBlocksGroup, updateStepBlocks,
  altGroup, altYMat, altWallMat, altCenterDot, altProbeDot, setAltCurve,
};
