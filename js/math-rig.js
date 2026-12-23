import * as THREE from 'three';
import { COLORS, PAD_Z, CLOUD_BASE_Y, M_SY, clamp, lerp, mathToWorld, launchPos, taylorE } from './config.js';
import { scene } from './world.js';

// ============================================================================
// 4. CONTINUOUS 3D MATH RIG (Anchored to Exact Point A = (0, 23.0, -72)!)
// ============================================================================
const mathRig = new THREE.Group();
scene.add(mathRig);

function makeTubeCurve(fn, t0, t1, segs, radius, color, opacity = 1, zOff = 0) {
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const tt = lerp(t0, t1, i / segs);
    const val = fn(tt);
    pts.push(mathToWorld(tt, clamp(val, -2.2, 6.2), zOff));
  }
  const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segs, radius, 8, false);
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData = { segs, radSegs: 8, baseOpacity: opacity };
  return mesh;
}
function updateTubeGeo(mesh, fn, t0, t1, zOff = 0) {
  const segs = mesh.userData.segs;
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const tt = lerp(t0, t1, i / segs);
    pts.push(mathToWorld(tt, clamp(fn(tt), -2.2, 6.2), zOff));
  }
  const next = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segs, 0.14, 8, false);
  mesh.geometry.dispose();
  mesh.geometry = next;
}
function setTubeFrac(mesh, frac) {
  const f = clamp(frac, 0, 1);
  const cnt = Math.floor(f * mesh.userData.segs) * mesh.userData.radSegs * 6;
  mesh.geometry.setDrawRange(0, cnt);
  mesh.visible = cnt > 0 && mesh.material.opacity > 0.015;
}
function makeDashedCurve(fn, t0, t1, dashes, color, radius = 0.115, zOff = 0.05) {
  const g = new THREE.Group();
  for (let i = 0; i < dashes; i++) {
    const u0 = i / dashes;
    const u1 = u0 + 0.56 / dashes;
    const p0 = mathToWorld(lerp(t0, t1, u0), fn(lerp(t0, t1, u0)), zOff);
    const p1 = mathToWorld(lerp(t0, t1, u1), fn(lerp(t0, t1, u1)), zOff);
    const len = p0.distanceTo(p1);
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, len, 8),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 })
    );
    m.position.copy(p0).lerp(p1, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.clone().sub(p0).normalize());
    m.userData = { uMid: (u0 + u1) * 0.5 };
    g.add(m);
  }
  return g;
}

// 4A. Real 3D Launch Vapor Trace (continuous into Point A)
const launchPts = [];
for (let i = 0; i <= 48; i++) launchPts.push(launchPos(i / 48).add(new THREE.Vector3(0, 0, 0.2)));
const launchTube = new THREE.Mesh(
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(launchPts), 48, 0.135, 8, false),
  new THREE.MeshBasicMaterial({ color: COLORS.true, transparent: true, opacity: 0.92 })
);
launchTube.userData = { segs: 48, radSegs: 8 };
mathRig.add(launchTube);

// 4B. 3D Coordinate Axes anchored directly to Point A (0, 23.0, -72)
//     Dark graphite over white clouds; upper h-axis fades cleanly to crisp ivory ONLY in deep space!
const axesGroup = new THREE.Group();
const tAxisMat = new THREE.MeshBasicMaterial({ color: 0x1b2733, transparent: true, opacity: 0 });
const hTickMat = new THREE.MeshBasicMaterial({ color: 0x1b2733, transparent: true, opacity: 0 });
const hConeMat = new THREE.MeshBasicMaterial({ color: 0x1b2733, transparent: true, opacity: 0 });
const hShaftMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { uOpacity: { value: 0 }, uSpace: { value: 0 } },
  vertexShader: `varying float vWorldY; void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vWorldY = wp.y; gl_Position = projectionMatrix * viewMatrix * wp; }`,
  fragmentShader: `
    uniform float uOpacity, uSpace;
    varying float vWorldY;
    void main(){
      vec3 inkCloud = vec3(0.106, 0.153, 0.200); // crisp graphite #1b2733 over bright clouds
      vec3 inkSpace = vec3(0.945, 0.965, 0.985); // crisp ivory #f1f6fb in deep indigo space
      float upper = smoothstep(32.5, 38.5, vWorldY) * uSpace;
      gl_FragColor = vec4(mix(inkCloud, inkSpace, upper), uOpacity);
    }
  `,
});
const dropMat  = new THREE.LineDashedMaterial({ color: 0x1b2733, transparent: true, opacity: 0, dashSize: 0.6, gapSize: 0.4 });
const hOriginBase = mathToWorld(0, 0, 0.1);
const hAxisTop = mathToWorld(0, 5.05, 0.1);
const hShaftLen = hAxisTop.y - hOriginBase.y;
const hShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, hShaftLen, 10), hShaftMat);
hShaft.position.set(0, (hOriginBase.y + hAxisTop.y) / 2, PAD_Z + 0.1);
const hCone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.78, 12), hConeMat);
hCone.position.copy(hAxisTop);
axesGroup.add(hShaft, hCone);

const tShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 1, 10), tAxisMat);
tShaft.rotation.z = -Math.PI / 2;
const tCone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.78, 12), tAxisMat);
tCone.rotation.z = -Math.PI / 2;
axesGroup.add(tShaft, tCone);

const dropLineGeo = new THREE.BufferGeometry().setFromPoints([mathToWorld(0, 0, 0.15), mathToWorld(0, 1, 0.15)]);
const dropLine = new THREE.Line(dropLineGeo, dropMat);
dropLine.computeLineDistances();
axesGroup.add(dropLine);

// Clean crisp ticks at t = 0, 1.0, 1.5 and h = 1.0, 2.5, 4.0
const tickGroup = new THREE.Group();
for (const tv of [0, 1.0, 1.5]) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.65, 0.11), tAxisMat);
  m.position.copy(mathToWorld(tv, 0, 0.15)); tickGroup.add(m);
}
for (const hv of [1.0, 2.5, 4.0]) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.11, 0.11), hv >= 3.5 ? hConeMat : hTickMat);
  m.position.copy(mathToWorld(0, hv, 0.15)); tickGroup.add(m);
}
axesGroup.add(tickGroup);
mathRig.add(axesGroup);

// 4C. Point A Anchor Bead, Pulsing Focus Ring, & Passing Flash Bead
const anchorDot = new THREE.Mesh(
  new THREE.SphereGeometry(0.42, 18, 14),
  new THREE.MeshBasicMaterial({ color: COLORS.true, transparent: true, opacity: 1 })
);
anchorDot.position.copy(mathToWorld(0, 1, 0.35));
const anchorRim = new THREE.Mesh(
  new THREE.RingGeometry(0.44, 0.60, 28),
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, side: THREE.DoubleSide })
);
anchorRim.position.copy(mathToWorld(0, 1, 0.38));
const focusRing = new THREE.Mesh(
  new THREE.RingGeometry(0.68, 0.90, 36),
  new THREE.MeshBasicMaterial({ color: 0xdfbb72, transparent: true, opacity: 0, side: THREE.DoubleSide })
);
focusRing.position.copy(mathToWorld(0, 1, 0.40));
const flashBead = new THREE.Mesh(
  new THREE.SphereGeometry(0.46, 16, 12),
  new THREE.MeshBasicMaterial({ color: 0xfff3d4, transparent: true, opacity: 0 })
);
mathRig.add(anchorDot, anchorRim, focusRing, flashBead);

// 4D. 3D Forecast Curves & Smooth Pivot Rod (P₀ → P₁ morph!)
const trueDash = makeDashedCurve((t) => Math.exp(t), 0, 1.5, 22, COLORS.true, 0.175, 0.04);
const p0Tube = makeTubeCurve(() => 1, 0, 1.5, 40, 0.165, COLORS.p0, 1, 0.14);
const p1Tube = makeTubeCurve((t) => 1 + t, 0, 1.5, 40, 0.165, COLORS.p1, 1, 0.18);
const p2Tube = makeTubeCurve((t) => taylorE(t, 2, 0.5), 0, 1.5, 52, 0.165, COLORS.p2, 1, 0.22);
const p3Tube = makeTubeCurve((t) => taylorE(t, 3, 0.5, 1/6), 0, 1.5, 56, 0.17, COLORS.p3, 1, 0.26);
mathRig.add(trueDash, p0Tube, p1Tube, p2Tube, p3Tube);

// Ghost trail tubes (n = 0..7 for Blueprint Scene 7)
const ghostTubes = [];
for (let n = 0; n <= 7; n++) {
  const m = makeTubeCurve((t) => taylorE(t, n), 0, 1.5, 48, 0.085, n === 7 ? COLORS.p3 : COLORS.p1, 0.36, -0.15 + n * 0.01);
  m.visible = false;
  mathRig.add(m);
  ghostTubes.push(m);
}

// Smooth pivot bar anchored strictly at A(0, 1) — visually rotates P₀ into P₁!
const pivotBar = new THREE.Group();
pivotBar.position.copy(mathToWorld(0, 1, 0.30));
const pivotRodMat = new THREE.MeshBasicMaterial({ color: COLORS.p0, transparent: true, opacity: 0 });
const pivotRod = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 15.2, 10), pivotRodMat);
pivotRod.rotation.z = -Math.PI / 2; pivotRod.position.x = 7.6;
pivotBar.add(pivotRod);
mathRig.add(pivotBar);

// 4E. 3D Ribbed Term Bands (+t, +c₂t², +c₃t³)
function makeRibbonBand(color, opacity, segs = 36) {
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
  const grp = new THREE.Group(); grp.add(mesh, ribs);
  grp.userData = { mesh, ribs, segs };
  return grp;
}
function updateRibbonBand(grp, fnLo, fnHi, tEnd, alpha, zOff = 0.08) {
  if (alpha <= 0.02 || tEnd <= 0.02) { grp.visible = false; return; }
  grp.visible = true;
  const segs = grp.userData.segs;
  const pos = grp.userData.mesh.geometry.attributes.position.array;
  const rPos = grp.userData.ribs.geometry.attributes.position.array;
  for (let i = 0; i < segs; i++) {
    const t0 = (i / segs) * tEnd, t1 = ((i + 1) / segs) * tEnd;
    const bl = mathToWorld(t0, fnLo(t0), zOff), tl = mathToWorld(t0, fnHi(t0), zOff);
    const br = mathToWorld(t1, fnLo(t1), zOff), tr = mathToWorld(t1, fnHi(t1), zOff);
    const o = i * 18;
    pos[o]=bl.x; pos[o+1]=bl.y; pos[o+2]=bl.z;
    pos[o+3]=br.x; pos[o+4]=br.y; pos[o+5]=br.z;
    pos[o+6]=tr.x; pos[o+7]=tr.y; pos[o+8]=tr.z;
    pos[o+9]=bl.x; pos[o+10]=bl.y; pos[o+11]=bl.z;
    pos[o+12]=tr.x; pos[o+13]=tr.y; pos[o+14]=tr.z;
    pos[o+15]=tl.x; pos[o+16]=tl.y; pos[o+17]=tl.z;
  }
  for (let i = 0; i <= segs; i++) {
    const t = (i / segs) * tEnd;
    const b = mathToWorld(t, fnLo(t), zOff + 0.02), hi = mathToWorld(t, fnHi(t), zOff + 0.02);
    const o = i * 6;
    if (i % 3 === 0) {
      rPos[o]=b.x; rPos[o+1]=b.y; rPos[o+2]=b.z;
      rPos[o+3]=hi.x; rPos[o+4]=hi.y; rPos[o+5]=hi.z;
    } else {
      rPos[o]=rPos[o+1]=rPos[o+2]=rPos[o+3]=rPos[o+4]=rPos[o+5]=0;
    }
  }
  grp.userData.mesh.geometry.attributes.position.needsUpdate = true;
  grp.userData.ribs.geometry.attributes.position.needsUpdate = true;
  grp.userData.mesh.material.opacity = 0.16 * alpha;
  grp.userData.ribs.material.opacity = 0.44 * alpha;
}
const bandP1 = makeRibbonBand(COLORS.p1, 0.16);
const bandP2 = makeRibbonBand(COLORS.p2, 0.18);
const bandP3 = makeRibbonBand(COLORS.p3, 0.18);
mathRig.add(bandP1, bandP2, bandP3);

// 4F. 3D Slope Triangle at A (Δt = 1, Δh = 1) — crisp dark sage-graphite!
const slopeTri = new THREE.Group();
{
  const pA = mathToWorld(0, 1, 0.28), pB = mathToWorld(1, 1, 0.28), pC = mathToWorld(1, 2, 0.28);
  const mat = new THREE.LineDashedMaterial({ color: 0x1c352d, transparent: true, opacity: 0.92, dashSize: 0.45, gapSize: 0.28 });
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([pA, pB, pC]), mat);
  l.computeLineDistances();
  slopeTri.add(l);
  const corner = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(pB.x - 0.65, pB.y, pB.z),
      new THREE.Vector3(pB.x - 0.65, pB.y + 0.65, pB.z),
      new THREE.Vector3(pB.x, pB.y + 0.65, pB.z),
    ]),
    new THREE.LineBasicMaterial({ color: 0x1c352d, transparent: true, opacity: 0.88 })
  );
  slopeTri.add(corner);
}
mathRig.add(slopeTri);

// 4G. Bold Physical 3D Gap-Gauge Caliper (thick crimson bars + end caps — never 1px WebGL hairlines!)
const gapCaliper = new THREE.Group();
const gapMat = new THREE.MeshBasicMaterial({ color: COLORS.err, transparent: true, opacity: 0.96 });
const gapBar = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 1, 8), gapMat);
const gapCapTop = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 0.14), gapMat);
const gapCapBot = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 0.14), gapMat);
gapCaliper.add(gapBar, gapCapTop, gapCapBot);
const guideGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
const guideLine = new THREE.Line(guideGeo, new THREE.LineDashedMaterial({ color: 0x243342, transparent: true, opacity: 0.62, dashSize: 0.55, gapSize: 0.38 }));
gapCaliper.add(guideLine);
mathRig.add(gapCaliper);

// Endpoint glowing tip spheres (locked to exact 3D curve ends!)
const makeTipDot = (col) => new THREE.Mesh(
  new THREE.SphereGeometry(0.30, 14, 10),
  new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 1 })
);
const tipTrue = makeTipDot(COLORS.true);
const tipP0 = makeTipDot(COLORS.p0);
const tipP1 = makeTipDot(COLORS.p1);
const tipP2 = makeTipDot(COLORS.p2);
const tipP3 = makeTipDot(COLORS.p3);
mathRig.add(tipTrue, tipP0, tipP1, tipP2, tipP3);

// 4I. Alternate 3D Sky Curve Group (cos recentering, 1/(1-x) pole wall, sin robot arm!)
const altGroup = new THREE.Group();
scene.add(altGroup);
let altAxesDrawn = false;
const altTrueTube = makeTubeCurve(() => 0, -2, 2, 72, 0.14, COLORS.true, 0.95, 0.1);
const altTrueTubeR = makeTubeCurve(() => 0, 1.2, 2, 24, 0.14, COLORS.true, 0.95, 0.1);
altTrueTubeR.visible = false;
const altPolyTube = makeTubeCurve(() => 0, -2, 2, 72, 0.155, COLORS.p2, 0.95, 0.22);
const altGhostTube = makeTubeCurve(() => 0, -2, 2, 72, 0.10, COLORS.p1, 0.50, 0.04);
const altWall = new THREE.Mesh(
  new THREE.PlaneGeometry(0.18, 30),
  new THREE.MeshBasicMaterial({ color: COLORS.err, transparent: true, opacity: 0.42, side: THREE.DoubleSide })
);
const altMirror = new THREE.Mesh(
  new THREE.PlaneGeometry(0.10, 30),
  new THREE.MeshBasicMaterial({ color: COLORS.p0, transparent: true, opacity: 0.36, side: THREE.DoubleSide })
);
const altSafeZone = new THREE.Mesh(
  new THREE.PlaneGeometry(10, 30),
  new THREE.MeshBasicMaterial({ color: COLORS.p2, transparent: true, opacity: 0.10, side: THREE.DoubleSide, depthWrite: false })
);
const altCenterDot = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), new THREE.MeshBasicMaterial({ color: COLORS.p0 }));
const altProbeDot = new THREE.Mesh(new THREE.SphereGeometry(0.40, 16, 12), new THREE.MeshBasicMaterial({ color: COLORS.err }));
const altAxes = new THREE.Group();
const altYMat = hShaftMat.clone();
altYMat.uniforms = { uOpacity: { value: 0.92 }, uSpace: { value: 1.0 } };
{
  const m = new THREE.MeshBasicMaterial({ color: 0x1b2733, transparent: true, opacity: 0.88 });
  const xa = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 40, 8), m); xa.rotation.z = -Math.PI / 2;
  const ya = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 28, 8), altYMat);
  altAxes.add(xa, ya);
}
altGroup.add(altAxes, altSafeZone, altWall, altMirror, altTrueTube, altTrueTubeR, altGhostTube, altPolyTube, altCenterDot, altProbeDot);
altGroup.position.set(10, 29, PAD_Z);
altGroup.visible = false;

function buildBranchPts(fn, x0, x1, segs, yScale, xScale, yMin = -2.4, yMax = 3.2) {
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const x = lerp(x0, x1, i / segs);
    const raw = fn(x);
    if (!Number.isFinite(raw)) continue;
    pts.push(new THREE.Vector3(x * xScale, clamp(raw, yMin, yMax) * yScale, 0.18));
  }
  return pts;
}
function setAltCurve(fnTrue, fnPoly, fnGhost, xMin, xMax, yScale, xScale, centerPt, probePt, poleCfg) {
  // Split around asymptote pole so CatmullRomCurve3 never receives NaN or bridges the wall!
  const leftMax = poleCfg ? poleCfg.pole - 0.26 : xMax;
  const lPts = buildBranchPts(fnTrue, xMin, leftMax, poleCfg ? 52 : 72, yScale, xScale);
  if (lPts.length >= 2) {
    altTrueTube.geometry.dispose();
    altTrueTube.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lPts), 56, 0.145, 8, false);
    altTrueTube.visible = true;
  } else altTrueTube.visible = false;

  if (poleCfg && xMax > poleCfg.pole + 0.26) {
    const rPts = buildBranchPts(fnTrue, poleCfg.pole + 0.26, xMax, 24, yScale, xScale);
    if (rPts.length >= 2) {
      altTrueTubeR.geometry.dispose();
      altTrueTubeR.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rPts), 24, 0.145, 8, false);
      altTrueTubeR.visible = true;
    } else altTrueTubeR.visible = false;
  } else altTrueTubeR.visible = false;

  const pPts = buildBranchPts(fnPoly, xMin, xMax, 72, yScale, xScale);
  if (pPts.length >= 2) {
    altPolyTube.geometry.dispose();
    altPolyTube.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pPts), 72, 0.155, 8, false);
    altPolyTube.visible = true;
  }
  altGhostTube.visible = !!fnGhost;
  if (fnGhost) {
    const gPts = buildBranchPts(fnGhost, xMin, xMax, 72, yScale, xScale);
    if (gPts.length >= 2) {
      altGhostTube.geometry.dispose();
      altGhostTube.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(gPts), 72, 0.10, 8, false);
    }
  }
  altCenterDot.visible = !!centerPt;
  if (centerPt) altCenterDot.position.set(centerPt[0] * xScale, clamp(centerPt[1], -2.4, 3.2) * yScale, 0.34);
  altProbeDot.visible = !!probePt;
  if (probePt) altProbeDot.position.set(probePt[0] * xScale, clamp(probePt[1], -2.4, 3.2) * yScale, 0.38);
  altWall.visible = !!poleCfg; altMirror.visible = !!poleCfg; altSafeZone.visible = !!poleCfg;
  if (poleCfg) {
    altWall.position.set(poleCfg.pole * xScale, 2, 0);
    altMirror.position.set(-poleCfg.pole * xScale, 2, 0);
    altSafeZone.scale.set((2 * poleCfg.pole * xScale) / 10, 1, 1);
    altSafeZone.position.set(0, 2, -0.1);
  }
}

export {
  mathRig, makeTubeCurve, updateTubeGeo, setTubeFrac, makeDashedCurve,
  launchTube, axesGroup, tAxisMat, hTickMat, hConeMat, hShaftMat, dropMat,
  hOriginBase, hAxisTop, tShaft, tCone, dropLine, tickGroup,
  anchorDot, anchorRim, focusRing, flashBead,
  trueDash, p0Tube, p1Tube, p2Tube, p3Tube, ghostTubes,
  pivotBar, pivotRodMat,
  bandP1, bandP2, bandP3, updateRibbonBand,
  slopeTri,
  gapCaliper, gapMat, gapBar, gapCapTop, gapCapBot, guideGeo, guideLine,
  tipTrue, tipP0, tipP1, tipP2, tipP3,
  altGroup, altYMat, altCenterDot, altProbeDot, setAltCurve,
};
