import * as THREE from 'three';
import {
  COLORS, HEX, PAD_X, PAD_Z, CLOUD_BASE_Y, CLOUD_FADE_SPAN, H_END, M_SX, M_SY, M_END,
  clamp, lerp, easeIO, easeOut, launchPos, launchTan, mathToWorld,
  taylorE, taylorEDeriv, taylorCos, taylorGeom, taylorSin, fmtTime,
} from './config.js';
import { SCENES, TOTAL_DUR } from './curriculum.js';
import { state, runtime, renderTex } from './state.js';
import {
  renderer, scene, camera, controls,
  skyMat, starMat, limbMat, waterMat,
  padGroup, holdArms, cloudSprites,
  rocket, rocketBodyMat, rocketTrimMat, rocketRedMat, plumeMat,
  ghostRocket, ghostBodyMat, ghostRingMat, ghostHalo, realHalo,
  padSteam, smokeTrail,
} from './world.js';
import {
  mathRig, updateTubeGeo, setTubeFrac,
  launchTube, axesGroup, tAxisMat, hTickMat, hConeMat, hShaftMat, dropMat,
  hAxisTop, tShaft, tCone,
  anchorDot, anchorRim, focusRing, flashBead,
  trueDash, p0Tube, p1Tube, p2Tube, p3Tube, ghostTubes,
  pivotBar, pivotRodMat,
  bandP1, bandP2, bandP3, updateRibbonBand,
  slopeTri,
  gapCaliper, gapMat, gapBar, gapCapTop, gapCapBot, guideGeo, guideLine,
  tipTrue, tipP0, tipP1, tipP2, tipP3,
  altGroup, altCenterDot, altProbeDot, setAltCurve,
} from './math-rig.js';
import { beginLabels, putLabel, endLabels } from './labels.js';
import { linkedInsetEl, drawProofPlate } from './inset.js';
import {
  setCam, getScene, clearOverrides, updateLiveReadoutOnly, updateTether,
  renderHeroCard, renderDrawers,
  trayProgFill, topScene, scrubFill, scrubDot, timecodeEl, btnPlay,
} from './ui.js';

// ============================================================================
// 7. MAIN ANIMATION LOOP (Zero Jumps, Zero Washouts, Live 3D Continuity!)
// ============================================================================
let lastC2 = 0.5, lastC3 = 1 / 6;
renderDrawers();
renderHeroCard(SCENES[0], 0);
window.addEventListener('load', () => { renderHeroCard(); renderDrawers(); });

function pieceAlpha(base, piece) {
  if (base <= 0.01) return 0;
  if (!state.hoverPiece) return base;
  return state.hoverPiece === piece ? Math.min(1, base + 0.25) : base * 0.22;
}

let last = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const sec = now / 1000;
  waterMat.uniforms.uTime.value = sec;
  plumeMat.uniforms.uTime.value = sec;

  beginLabels();

  let ev = {
    launchU: 0, arms: 0, ignited: false, cloudLift: 0, axesAlpha: 0, tAxisGrow: 0,
    drawT: 1.5, c2: 0.5, c3: 1 / 6, showTrue: 0, showP0: 0, showP1: 0, showP2: 0, showP3: 0,
    ribbonP1: 0, ribbonP2: 0, ribbonP3: 0, showSlopeTri: 0, pivotT: null,
    plate: null, plateAlpha: 0, gapDeg: null, focusA: 0, flashCurve: null, flashU: 0,
    showGhosts: false, ghostN: 0, showAllTips: false,
  };
  let useAlt = false;

  if (state.mode === 'lesson') {
    if (state.playing && !runtime.scrub) {
      state.elapsed += dt;
      if (state.elapsed >= TOTAL_DUR) { state.elapsed = TOTAL_DUR; state.playing = false; btnPlay.textContent = '▶'; }
    }
    const { s, idx, u } = getScene();
    let pIdx = 0;
    for (let i = 0; i < s.phrases.length; i++) if (u >= s.phrases[i].at) pIdx = i;
    if (idx !== state.lastIdx || pIdx !== state.lastPhrase) {
      if (idx !== state.lastIdx) {
        state.lastIdx = idx;
        state.activeWhatIf = null;
        state.hoverAnchor = null;
        runtime.lastReadoutHtml = '';
        clearOverrides();
        setCam(s.cam);
        topScene.textContent = `Taylor Series 3D · ${s.label}`;
        renderDrawers();
      }
      state.lastPhrase = pIdx;
      renderHeroCard(s, pIdx);
    }
    const uBeat = clamp((state.elapsed - s.start) / s.dur, 0, 1);
    trayProgFill.style.width = `${(uBeat * 100).toFixed(1)}%`;
    trayProgFill.classList.toggle('is-settle', uBeat > s.raw / s.dur);
    ev = Object.assign(ev, s.eval(u));
    // Apply active live whatIf counterfactual directly to the 3D scene & proof plates!
    if (state.activeWhatIf !== null && s.whatIf?.[state.activeWhatIf]) {
      const wi = s.whatIf[state.activeWhatIf];
      if (wi.key === 'backT') { ev.drawT = wi.val; ev.gapDeg = 1; }
      if (wi.key === 'c2') { ev.c2 = wi.val; ev.showP2 = 1; ev.gapDeg = 2; }
      if (wi.key === 'c3') { ev.c3 = wi.val; ev.showP3 = 1; ev.gapDeg = 3; }
      if (wi.key === 'degN') { ev.showGhosts = true; ev.ghostN = wi.val; ev.gapDeg = wi.val; }
      if (wi.key === 'geomN') { ev.altN = wi.val; }
    }
    // Render Steps 8–10 alternate curves seamlessly inside the same 3D sky!
    if (s.altMode) {
      if (s.altMode === 'cosSym') {
        useAlt = true;
        const n = ev.altN ?? 4;
        setAltCurve(Math.cos, (x) => taylorCos(x, n, 0), null, -2.8, 2.8, 5.2, 4.4, [0, 1], null, null);
        putLabel('cos-sym', new THREE.Vector3(10, 29 + 7.2, PAD_Z + 0.5), renderTex(`\\cos(x)\\;\\text{vs}\\;\\textcolor{#265c48}{T_{${n}}(x)}\\;\\text{(even)}`), 'is-card', HEX.p2, '', 0, -10, 1);
      } else if (s.altMode === 'cosShift') {
        useAlt = true;
        const a = ev.altA ?? 0;
        setAltCurve(Math.cos, (x) => taylorCos(x, 2, a), (x) => taylorCos(x, 2, 0), -2.4, 3.8, 5.2, 4.4, [a, Math.cos(a)], null, null);
        putLabel('alt-a', new THREE.Vector3(10 + a * 4.4, 29 + Math.cos(a) * 5.2 + 2.2, PAD_Z + 0.5), renderTex(`\\text{center }a = ${a.toFixed(2)}`), 'is-card', HEX.p0, '', 0, -8, 1);
      } else if (s.altMode === 'geomWall') {
        useAlt = true;
        const n = ev.altN ?? state.lessonGeomN;
        setAltCurve((x) => (Math.abs(1 - x) < 0.08 ? NaN : 1 / (1 - x)), (x) => taylorGeom(x, n), null, -1.6, 1.5, 4.2, 8.2, null, [1.2, Math.min(3.1, taylorGeom(1.2, n))], { pole: 1.0 });
        putLabel('pole-w', new THREE.Vector3(10 + 8.2, 29 + 11.5, PAD_Z + 0.5), renderTex(`\\textcolor{#8b3626}{\\text{pole }x = +1}`), 'is-card', HEX.err, '', 0, 0, 1);
        putLabel('pole-m', new THREE.Vector3(10 - 8.2, 29 + 11.5, PAD_Z + 0.5), renderTex(`\\textcolor{#7d5a1c}{\\text{mirror }x = -1}`), 'is-card', HEX.p0, '', 0, 0, 0.96);
      } else if (s.altMode === 'explorer') {
        const c = state.expCurve, n = state.expN;
        if (c === 'exp') {
          ev.axesAlpha = 1; ev.tAxisGrow = 1; ev.showGhosts = true; ev.ghostN = n;
          ev.showTrue = 1; ev.drawT = 1.5; ev.gapDeg = n; ev.showP1 = 0.25; ev.showP2 = 0.3; ev.showP3 = 0.35;
        } else {
          useAlt = true;
          if (c === 'cos') setAltCurve(Math.cos, (x) => taylorCos(x, n, 0), null, -2.8, 2.8, 5.2, 4.4, [0, 1], null, null);
          else if (c === 'sin') setAltCurve(Math.sin, (x) => taylorSin(x, n), null, -2.8, 2.8, 5.2, 4.4, [0, 0], null, null);
          else setAltCurve((x) => (Math.abs(1 - x) < 0.08 ? NaN : 1 / (1 - x)), (x) => taylorGeom(x, n), null, -1.6, 1.5, 4.2, 8.2, null, [1.2, Math.min(3.1, taylorGeom(1.2, n))], { pole: 1.0 });
        }
      }
    }
    const pct = (state.elapsed / TOTAL_DUR) * 100;
    scrubFill.style.width = `${pct}%`; scrubDot.style.left = `${pct}%`;
    timecodeEl.textContent = `${fmtTime(state.elapsed)} / ${fmtTime(TOTAL_DUR)}`;
  } else if (state.mode === 'example') {
    if (state.exTask === 0) {
      ev.launchU = 1.25; ev.arms = 1; ev.ignited = true; ev.axesAlpha = 1; ev.tAxisGrow = 1;
      ev.cloudLift = state.exReveal ? 0.96 : 0.14;
      ev.showP0 = state.exDeg === 0 ? 1 : 0.3;
      ev.showP1 = state.exDeg >= 1 ? (state.exDeg === 1 ? 1 : 0.45) : 0;
      ev.showP2 = state.exDeg >= 2 ? (state.exDeg === 2 ? 1 : 0.55) : 0;
      ev.showP3 = state.exDeg === 3 ? 1 : 0;
      ev.showTrue = state.exReveal ? 1 : 0;
      ev.gapDeg = state.exReveal ? state.exDeg : null;
      topScene.textContent = 'Taylor Series 3D · Blind Forecast';
    } else {
      useAlt = true; ev.launchU = 1.25; ev.arms = 1; ev.ignited = true; ev.cloudLift = 0.96;
      if (state.exTask === 1) {
        const a = state.cosA;
        setAltCurve(Math.cos, (x) => taylorCos(x, 2, a), (x) => taylorCos(x, 2, 0), -2.4, 3.8, 5.2, 4.4, [a, Math.cos(a)], null, null);
        putLabel('alt-a', new THREE.Vector3(10 + a * 4.4, 29 + Math.cos(a) * 5.2 + 2.2, PAD_Z + 0.5), renderTex(`\\text{center }a = ${a.toFixed(2)}`), 'is-card', HEX.p0, '', 0, -8, 1);
        putLabel('alt-g', new THREE.Vector3(10 + 3.0 * 4.4, 29 + taylorCos(3.0, 2, 0) * 5.2, PAD_Z + 0.5), renderTex(`\\text{stale }a=0\\text{ ghost}`), '', HEX.p1, '', 0, 12, 0.92);
        topScene.textContent = 'Taylor Series 3D · Recenter cos(x)';
      } else {
        const n = state.geomN;
        setAltCurve((x) => (Math.abs(1 - x) < 0.08 ? NaN : 1 / (1 - x)), (x) => taylorGeom(x, n), null, -1.6, 1.5, 4.2, 8.2, null, [1.2, Math.min(3.1, taylorGeom(1.2, n))], { pole: 1.0 });
        putLabel('pole-w', new THREE.Vector3(10 + 8.2, 29 + 11.5, PAD_Z + 0.5), renderTex(`\\textcolor{#8b3626}{\\text{pole }x = +1}`), 'is-card', HEX.err, '', 0, 0, 1);
        putLabel('pole-m', new THREE.Vector3(10 - 8.2, 29 + 11.5, PAD_Z + 0.5), renderTex(`\\textcolor{#7d5a1c}{\\text{mirror }x = -1}`), 'is-card', HEX.p0, '', 0, 0, 0.96);
        putLabel('pole-in', new THREE.Vector3(10 + 0.5 * 8.2, 29 + 2 * 4.2 - 2.0, PAD_Z + 0.5), renderTex(`x=0.5 \\to ${taylorGeom(0.5, n).toFixed(3)}`), '', HEX.p2, '', 0, 12, 1);
        putLabel('pole-out', new THREE.Vector3(10 + 1.2 * 8.2, 29 + Math.min(3.1, taylorGeom(1.2, n)) * 4.2, PAD_Z + 0.5), renderTex(`x=1.2 \\to ${taylorGeom(1.2, n).toFixed(1)}`), '', HEX.err, '', 42, -6, 1);
        topScene.textContent = 'Taylor Series 3D · Convergence Wall';
      }
    }
  } else {
    ev.launchU = 1.25; ev.arms = 1; ev.ignited = true; ev.cloudLift = 0.96;
    if (state.taskIdx < 2) {
      ev.axesAlpha = 1; ev.tAxisGrow = 1; ev.showTrue = 1; ev.showP1 = 0.45;
      ev.c2 = state.taskIdx === 0 ? state.c2 : 0.5;
      ev.c3 = state.taskIdx === 1 ? state.c3 : 1 / 6;
      ev.showP2 = 1; ev.showP3 = state.taskIdx === 1 ? 1 : 0;
      ev.ribbonP2 = state.taskIdx === 0 ? 1 : 0;
      ev.ribbonP3 = state.taskIdx === 1 ? 1 : 0;
      ev.plate = state.taskIdx === 0 ? 'deriv' : 'd2'; ev.plateAlpha = 1;
      ev.gapDeg = state.taskIdx === 0 ? 2 : 3;
      topScene.textContent = `Taylor Series 3D · Exercise ${state.taskIdx + 1}/4`;
    } else {
      useAlt = true;
      if (state.taskIdx === 2) {
        setAltCurve(Math.cos, (x) => 1 + state.cosC2 * x * x, null, -2.5, 2.5, 5.8, 5.4, [0, 1], null, null);
        putLabel('cos-p', new THREE.Vector3(10, 29 + 5.8 + 1.8, PAD_Z + 0.5), renderTex(`P(x) = 1 + (${state.cosC2.toFixed(2)})x^2`), 'is-card', HEX.p2, '', 0, -10, 1);
        topScene.textContent = 'Taylor Series 3D · Exercise 3/4 (cos)';
      } else {
        const th = state.sinTheta;
        setAltCurve(Math.sin, (x) => x, (x) => taylorSin(x, 3), -0.4, 2.0, 6.2, 7.6, [0, 0], [th, Math.sin(th)], null);
        putLabel('sin-t', new THREE.Vector3(10 + th * 7.6, 29 + Math.sin(th) * 6.2, PAD_Z + 0.5), renderTex(`\\theta = ${th.toFixed(2)},\\;\\Delta = ${Math.abs(Math.sin(th) - th).toFixed(3)}`), 'is-card', HEX.err, '', 16, -24, 1);
        topScene.textContent = 'Taylor Series 3D · Exercise 4/4 (sin)';
      }
    }
  }

  // Dual-phase rocket continuity:
  //   (A) Launch Phase (s1–s2): 90° vertical liftoff -> smooth pitchover -> LOCKED fade into clouds at A!
  //   (B) Cloud-Lift Analysis (s3–s8, Example 1/3, Exercise 1–2): Real rocket REAPPEARS at the tip of true eᵗ,
  //       and the translucent Ghost Forecast rocket tracks the active Pₙ(t) tip (matching the 2D studio!).
  const inSkyMath = !useAlt && ev.axesAlpha > 0.5 && Math.abs(ev.drawT) > 0.04;
  if (!inSkyMath) {
    const uC = clamp(ev.launchU, 0, 1);
    const rp = ev.launchU <= 1.0 ? launchPos(uC) : H_END.clone().addScaledVector(M_END, (ev.launchU - 1.0) * 32);
    const rtan = ev.launchU <= 1.0 ? launchTan(uC) : M_END;
    rocket.position.copy(rp);
    rocket.scale.setScalar(2.05);
    rocket.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), rtan);
    const vis = useAlt ? 0 : clamp(1 - (rp.y - (CLOUD_BASE_Y - 2.0)) / CLOUD_FADE_SPAN, 0, 1);
    rocketBodyMat.opacity = vis; rocketTrimMat.opacity = vis; rocketRedMat.opacity = vis;
    plumeMat.uniforms.uOpacity.value = ev.ignited ? vis : 0;
    rocket.visible = vis > 0.02;
    realHalo.visible = false;
    ghostRocket.visible = false; ghostHalo.visible = false;
  } else {
    const tTip = ev.drawT;
    // Real rocket emerges seamlessly as cloud veil lifts over the forecast zone!
    const revealVis = clamp(ev.showTrue * easeOut(clamp(ev.cloudLift * 1.45, 0, 1)), 0, 1);
    const realPt = mathToWorld(tTip, Math.exp(tTip), 0.34);
    const realTan = new THREE.Vector3(M_SX, Math.exp(tTip) * M_SY, 0).normalize();
    rocket.scale.setScalar(1.88);
    rocket.position.copy(realPt).addScaledVector(realTan, -1.32);
    rocket.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), realTan);
    rocketBodyMat.opacity = revealVis; rocketTrimMat.opacity = revealVis; rocketRedMat.opacity = revealVis;
    plumeMat.uniforms.uOpacity.value = revealVis * 0.85;
    rocket.visible = revealVis > 0.02;
    realHalo.visible = revealVis > 0.2;
    realHalo.position.set(realPt.x, realPt.y, realPt.z + 0.14);
    realHalo.material.opacity = revealVis * 0.78;

    // Ghost Forecast rocket riding the active approximation Pₙ(t) tip!
    const fDeg = ev.gapDeg !== null ? ev.gapDeg : (ev.showP3 > 0.4 ? 3 : ev.showP2 > 0.4 ? 2 : ev.showP1 > 0.4 ? 1 : 0);
    const fColors = [COLORS.p0, COLORS.p1, COLORS.p2, COLORS.p3];
    const fHex = [HEX.p0, HEX.p1, HEX.p2, HEX.p3];
    const degClamped = clamp(fDeg, 0, 3);
    const fVal = taylorE(tTip, fDeg, ev.c2, ev.c3);
    const fSlope = taylorEDeriv(tTip, fDeg, ev.c2, ev.c3);
    const fPt = mathToWorld(tTip, fVal, 0.28);
    const fTan = new THREE.Vector3(M_SX, fSlope * M_SY, 0).normalize();
    const showGhost = ev.drawT > 0.18 && (ev.showP0 > 0.2 || ev.showP1 > 0.2 || ev.showP2 > 0.2 || ev.showP3 > 0.2);
    ghostRocket.visible = showGhost;
    ghostHalo.visible = showGhost;
    if (showGhost) {
      ghostBodyMat.color.setHex(fColors[degClamped]);
      ghostRingMat.color.setHex(fColors[degClamped]);
      ghostRocket.position.copy(fPt).addScaledVector(fTan, -1.24);
      ghostRocket.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), fTan);
      ghostHalo.position.set(fPt.x, fPt.y, fPt.z + 0.12);
      // Unified single textbook KaTeX callout on the active ghost Forecast rocket (zero duplicate pills!)
      if (fDeg <= 3 && !ev.showAllTips) {
        const fTex = `\\text{Forecast }\\textcolor{${fHex[degClamped]}}{P_{${degClamped}}(${tTip.toFixed(2)})} = ${fVal.toFixed(2)}`;
        putLabel('fc-tag', fPt, renderTex(fTex), 'is-card', fHex[degClamped], `p${degClamped}`, 96, -2, 0.98);
      }
    }
  }
  holdArms.forEach((a) => { a.rotation.z = -a.userData.side * ev.arms * 0.85; });
  const beacon = padGroup.getObjectByName('beacon'); if (beacon) beacon.visible = Math.sin(sec * 4.5) > -0.15;

  // Pad steam & soft curved smoke trail
  padSteam.forEach((sp) => {
    const cyc = (sec * 0.52 + sp.userData.phase) % 1;
    const active = ev.ignited && ev.launchU < 0.85;
    if (!active) { sp.visible = false; return; }
    const rad = 1.2 + cyc * 7.2;
    sp.position.set(PAD_X + Math.cos(sp.userData.ang) * rad, 0.8 + cyc * 1.5, PAD_Z + Math.sin(sp.userData.ang) * rad * 0.55);
    sp.scale.set(2.8 + cyc * 5.0, 1.8 + cyc * 2.6, 1);
    sp.material.opacity = Math.sin(cyc * Math.PI) * 0.72;
    sp.visible = true;
  });
  const uMax = Math.min(ev.launchU, 1.0);
  smokeTrail.forEach((sp) => {
    if (!ev.ignited || uMax < 0.04) { sp.visible = false; return; }
    const uu = sp.userData.frac * uMax, pos = launchPos(uu);
    const fadeTop = clamp(1 - (pos.y - (CLOUD_BASE_Y - 2.2)) / 5.5, 0, 1);
    const age = 1 - sp.userData.frac;
    sp.position.set(pos.x + Math.sin(sec * 0.5 + uu * 6) * age * 0.55, pos.y, pos.z + 0.15);
    const sz = 1.1 + age * 2.4; sp.scale.set(sz, sz * 0.9, 1);
    sp.material.opacity = clamp((0.30 + sp.userData.frac * 0.45) * fadeTop, 0, 0.68);
    sp.visible = sp.material.opacity > 0.02;
  });

  // ONE physically consistent sky across the entire 00:00 → 03:26 animation & all modes:
  // Earth's Rayleigh blue limb and quiet deep space always sit above the cloud deck;
  // clouds part smoothly at b03 and stay parted for ALL sky-math beats (eᵗ, cos, sin, 1/(1−x)).
  const spaceBlend = 1.0;
  skyMat.uniforms.uSpace.value = spaceBlend;
  starMat.opacity = 0.82;
  limbMat.uniforms.uOpacity.value = 0.42;
  document.body.classList.add('in-space');

  // Keep rich high-contrast textbook print inks over bright clouds; only lift top h-axis cone inside deep space!
  hShaftMat.uniforms.uSpace.value = spaceBlend;
  hConeMat.color.lerpColors(new THREE.Color(0x1b2733), new THREE.Color(0xf1f6fb), clamp((spaceBlend - 0.18) / 0.47, 0, 1));
  p0Tube.material.color.setHex(COLORS.p0);
  p1Tube.material.color.setHex(COLORS.p1);
  p2Tube.material.color.setHex(COLORS.p2);
  p3Tube.material.color.setHex(COLORS.p3);
  gapMat.color.setHex(COLORS.err);
  trueDash.children.forEach((c) => c.material.color.setHex(COLORS.true));

  // Clear upper clouds smoothly above y = 26 while preserving the solid luminous cloud rim below!
  cloudSprites.forEach((sp) => {
    const dx = (sp.userData.x - 13.0) / 48.0;
    const dy = (sp.userData.y - 31.0) / 18.0;
    const inZone = clamp(1 - Math.hypot(dx, dy) * 0.85, 0, 1);
    const highClear = clamp((sp.userData.y - 25.0) / 9.0, 0, 1);
    const thin = Math.max(inZone * 0.86, highClear * 0.90);
    sp.material.opacity = sp.userData.baseOp * (1 - ev.cloudLift * thin);
  });

  // Switch cleanly between main eᵗ launch math rig and alternate Example/Exercise sky curves
  mathRig.visible = !useAlt;
  altGroup.visible = useAlt;

  if (!useAlt) {
    // Real blue launch path trace leading right into Point A!
    const launchFrac = clamp(ev.launchU, 0, 1);
    setTubeFrac(launchTube, launchFrac);
    launchTube.material.opacity = pieceAlpha(state.mode === 'lesson' && ev.axesAlpha > 0.8 ? 0.72 : 0.88, 'true');

    // Rebuild P₂/P₃ geometry smoothly only when interactive c₂ or c₃ changed
    if (Math.abs(ev.c2 - lastC2) > 0.0005 || Math.abs(ev.c3 - lastC3) > 0.0005) {
      lastC2 = ev.c2; lastC3 = ev.c3;
      updateTubeGeo(p2Tube, (t) => taylorE(t, 2, ev.c2), 0, 1.5, 0.22);
      updateTubeGeo(p3Tube, (t) => taylorE(t, 3, ev.c2, ev.c3), 0, 1.5, 0.26);
    }

    // 3D Axes & anchor A unfolding smoothly with 0 px jump at 00:16!
    const aa = ev.axesAlpha;
    hShaftMat.uniforms.uOpacity.value = aa * 0.94;
    hTickMat.opacity = aa * 0.94;
    hConeMat.opacity = aa * 0.94;
    tAxisMat.opacity = aa * 0.94;
    dropMat.opacity = aa * 0.78;
    axesGroup.visible = aa > 0.02;
    const txLen = Math.max(0.2, 16.5 * (ev.tAxisGrow || 0.01));
    tShaft.scale.set(1, txLen, 1);
    tShaft.position.set(txLen / 2, CLOUD_BASE_Y - M_SY, PAD_Z + 0.1);
    tCone.position.set(txLen + 0.25, CLOUD_BASE_Y - M_SY, PAD_Z + 0.1);
    tCone.visible = (ev.tAxisGrow || 0) > 0.08;
    anchorDot.visible = aa > 0.02; anchorRim.visible = aa > 0.02;
    anchorDot.material.opacity = aa; anchorRim.material.opacity = aa;

    // Pulsing focusRing around A
    if (ev.focusA > 0.02) {
      focusRing.visible = true;
      const p = 1 + 0.18 * Math.sin(sec * 5.0);
      focusRing.scale.setScalar(p);
      focusRing.material.opacity = ev.focusA * (0.45 + 0.3 * Math.sin(sec * 5.0));
    } else focusRing.visible = false;

    // Smooth pivot bar morphing P₀ into P₁ around A
    if (ev.pivotT !== null && ev.pivotT < 0.98) {
      pivotBar.visible = true;
      pivotBar.rotation.z = ev.pivotT * Math.atan2(M_SY, M_SX);
      pivotRodMat.opacity = 1 - ev.pivotT * 0.25;
      pivotRodMat.color.lerpColors(new THREE.Color(COLORS.p0), new THREE.Color(COLORS.p1), ev.pivotT);
    } else pivotBar.visible = false;

    // Draw curves up to live drawT!
    const dFrac = clamp(ev.drawT / 1.5, 0, 1);
    p0Tube.material.opacity = pieceAlpha(ev.showP0, 'p0'); setTubeFrac(p0Tube, ev.showP0 > 0 ? dFrac : 0);
    p1Tube.material.opacity = pieceAlpha(ev.showP1, 'p1'); setTubeFrac(p1Tube, ev.showP1 > 0 ? dFrac : 0);
    p2Tube.material.opacity = pieceAlpha(ev.showP2, 'p2'); setTubeFrac(p2Tube, ev.showP2 > 0 ? dFrac : 0);
    p3Tube.material.opacity = pieceAlpha(ev.showP3, 'p3'); setTubeFrac(p3Tube, ev.showP3 > 0 ? dFrac : 0);

    trueDash.visible = ev.showTrue > 0.02;
    trueDash.children.forEach((c) => {
      c.visible = c.userData.uMid <= dFrac + 0.02;
      c.material.opacity = pieceAlpha(ev.showTrue, 'true');
    });

    // Ghost trails (Scene 7 Blueprint n = 0..7)
    ghostTubes.forEach((g, n) => {
      const show = ev.showGhosts && n <= ev.ghostN;
      g.visible = show;
      if (show) { g.material.opacity = n === ev.ghostN ? 0.85 : 0.24; setTubeFrac(g, 1); }
    });

    // 3D Ribbed term bands
    updateRibbonBand(bandP1, () => 1, (t) => 1 + t, ev.drawT, pieceAlpha(ev.ribbonP1, 'p1'));
    updateRibbonBand(bandP2, (t) => 1 + t, (t) => taylorE(t, 2, ev.c2), ev.drawT, pieceAlpha(ev.ribbonP2, 'p2'));
    updateRibbonBand(bandP3, (t) => taylorE(t, 2, ev.c2), (t) => taylorE(t, 3, ev.c2, ev.c3), ev.drawT, pieceAlpha(ev.ribbonP3, 'p3'));

    // 3D Slope triangle
    slopeTri.visible = ev.showSlopeTri > 0.02;
    if (slopeTri.visible) slopeTri.children.forEach((c) => c.material.opacity = ev.showSlopeTri * 0.92);

    // Endpoint tips locked strictly to live curve tips!
    const tTip = ev.drawT;
    tipTrue.visible = ev.showTrue > 0.05 && tTip > 0.04; tipTrue.position.copy(mathToWorld(tTip, Math.exp(tTip), 0.22));
    tipP0.visible = ev.showP0 > 0.05 && tTip > 0.04; tipP0.position.copy(mathToWorld(tTip, 1, 0.22));
    tipP1.visible = ev.showP1 > 0.05 && tTip > 0.04; tipP1.position.copy(mathToWorld(tTip, 1 + tTip, 0.24));
    tipP2.visible = ev.showP2 > 0.05 && tTip > 0.04; tipP2.position.copy(mathToWorld(tTip, taylorE(tTip, 2, ev.c2), 0.28));
    tipP3.visible = ev.showP3 > 0.05 && tTip > 0.04; tipP3.position.copy(mathToWorld(tTip, taylorE(tTip, 3, ev.c2, ev.c3), 0.30));

    // Passing flash bead sweeping along locked curve
    if (ev.flashCurve) {
      flashBead.visible = true;
      const ft = ev.flashU * 1.5;
      const fv = ev.flashCurve === 'p1' ? 1 + ft : ev.flashCurve === 'p2' ? taylorE(ft, 2, ev.c2) : ev.flashCurve === 'p3' ? taylorE(ft, 3, ev.c2, ev.c3) : Math.exp(ft);
      flashBead.position.copy(mathToWorld(ft, fv, 0.42));
      flashBead.material.opacity = Math.sin(ev.flashU * Math.PI);
    } else flashBead.visible = false;

    // Bold physical 3D Gap-Gauge Caliper anchored right at drawT (supports negative t too!)
    if (ev.gapDeg !== null && ev.showTrue > 0.35 && Math.abs(tTip) > 0.22) {
      const yT = Math.exp(tTip), yP = taylorE(tTip, ev.gapDeg, ev.c2, ev.c3);
      const pTop = mathToWorld(tTip, yT, 0.34), pBot = mathToWorld(tTip, yP, 0.34);
      const off = 0.85, span = Math.abs(pTop.y - pBot.y);
      gapBar.scale.set(1, Math.max(0.05, span), 1);
      gapBar.position.set(pTop.x + off, (pTop.y + pBot.y) * 0.5, pTop.z);
      gapCapTop.position.set(pTop.x + off * 0.5, pTop.y, pTop.z);
      gapCapBot.position.set(pBot.x + off * 0.5, pBot.y, pBot.z);
      gapMat.opacity = pieceAlpha(0.96, 'err');
      gapCaliper.visible = Math.abs(yT - yP) > 0.04;
      const gArr = guideGeo.attributes.position.array;
      const g0 = mathToWorld(tTip, 0, 0.05);
      gArr[0]=g0.x; gArr[1]=g0.y; gArr[2]=g0.z; gArr[3]=pTop.x; gArr[4]=pTop.y; gArr[5]=pTop.z;
      guideGeo.attributes.position.needsUpdate = true; guideLine.computeLineDistances();
      const mid = pTop.clone().lerp(pBot, 0.5).add(new THREE.Vector3(off + 0.3, 0, 0));
      putLabel('gap', mid, renderTex(`\\textcolor{#8b3626}{\\Delta} = ${Math.abs(yT - yP).toFixed(3)}`), '', HEX.err, 'err', 58, 0, 0.98);
    } else gapCaliper.visible = false;

    // Textbook KaTeX callout labels anchored strictly to live 3D coordinates (zero overlaps!)
    if (aa > 0.25) {
      putLabel('ax-h', hAxisTop, renderTex(`h\\;\\text{(altitude)}`), 'is-axis', '', '', 0, -22, aa);
      putLabel('ax-t', mathToWorld(Math.max(0.4, (ev.tAxisGrow || 0) * 1.68), 0, 0.1), renderTex(`t\\;\\text{(s)}`), 'is-axis', '', '', 26, 2, aa * (ev.tAxisGrow || 0));
      putLabel('tk-0', mathToWorld(0, 0, 0.15), renderTex('0'), 'is-tick', '', '', 0, 18, aa * (ev.tAxisGrow || 0));
      if ((ev.tAxisGrow || 0) > 0.72) putLabel('tk-15', mathToWorld(1.5, 0, 0.15), renderTex('1.5'), 'is-tick', '', '', 0, 18, aa);
      putLabel('tk-h1', mathToWorld(0, 1, 0.15), renderTex('1.0'), 'is-tick', '', '', -28, 4, aa);
      putLabel('pt-a', mathToWorld(0, 1, 0.35), (ev.showP0 > 0 || ev.showP1 > 0 || ev.showP2 > 0) ? renderTex(`\\textcolor{#7d5a1c}{A}(0,\\,1)`) : renderTex(`A(0,\\,1)\\;\\cdot\\;h'(0)=1`), 'is-card', HEX.p0, 'p0', (ev.showP0 > 0 || ev.showP1 > 0 || ev.showP2 > 0) ? -58 : 88, (ev.showP0 > 0 || ev.showP1 > 0 || ev.showP2 > 0) ? -28 : 26, aa);
    }
    if (ev.showSlopeTri > 0.5 && ev.plate !== 'loupe') {
      putLabel('st-dt', mathToWorld(0.5, 1, 0.3), renderTex(`\\Delta t = 1`), 'is-tick', '', '', 0, 18, ev.showSlopeTri);
      putLabel('st-dh', mathToWorld(1.0, 1.5, 0.3), renderTex(`\\Delta h = 1`), 'is-tick', '', '', 34, 0, ev.showSlopeTri);
    }
    if (ev.showAllTips) {
      if (ev.showP0 > 0.45 && tTip > 0.2) putLabel('tip-p0', tipP0.position, renderTex(`\\textcolor{#7d5a1c}{P_0} = 1.000`), '', HEX.p0, 'p0', 64, 2, ev.showP0);
      if (ev.showP1 > 0.45 && Math.abs(tTip) > 0.2) putLabel('tip-p1', tipP1.position, renderTex(`\\textcolor{#573a78}{P_1} = ${(1 + tTip).toFixed(3)}`), '', HEX.p1, 'p1', tTip < 0 ? -64 : 64, 2, ev.showP1);
      if (ev.showP2 > 0.45 && tTip > 0.2) putLabel('tip-p2', tipP2.position, renderTex(`\\textcolor{#265c48}{P_2} = ${taylorE(tTip, 2, ev.c2).toFixed(3)}`), '', HEX.p2, 'p2', 64, 2, ev.showP2);
      if (ev.showP3 > 0.45 && tTip > 0.2) putLabel('tip-p3', tipP3.position, renderTex(`\\textcolor{#1a5663}{P_3} = ${taylorE(tTip, 3, ev.c2, ev.c3).toFixed(3)}`), '', HEX.p3, 'p3', -68, 8, ev.showP3);
    }
    if (ev.showTrue > 0.45 && Math.abs(tTip) > 0.2) {
      putLabel('tip-true', tipTrue.position, renderTex(`\\textcolor{#1e4b85}{e^{t}} = ${Math.exp(tTip).toFixed(3)}`), 'is-card', HEX.true, 'true', tTip < 0.7 ? -64 : 66, -18, ev.showTrue);
    }
  }

  // Populate live 3D focal anchor table for the curved SVG leader tether!
  runtime.anchorPts = {
    ptA: mathToWorld(0, 1, 0.35),
    rocket: rocket.position.clone(),
    forecast: ghostRocket.visible ? ghostRocket.position.clone() : mathToWorld(ev.drawT || 0, 1, 0.3),
    gap: mathToWorld(ev.drawT || 0, (Math.exp(ev.drawT || 0) + taylorE(ev.drawT || 0, ev.gapDeg ?? 1, ev.c2, ev.c3)) * 0.5, 0.34),
    slopeTri: mathToWorld(0.5, 1.25, 0.3),
    bandP1: mathToWorld(0.7, 1.35, 0.2),
    bandP2: mathToWorld(0.95, taylorE(0.95, 2, ev.c2) - 0.15, 0.24),
    bandP3: mathToWorld(1.15, taylorE(1.15, 3, ev.c2, ev.c3) - 0.12, 0.28),
    altCenter: altCenterDot.getWorldPosition(new THREE.Vector3()),
    altProbe: altProbeDot.getWorldPosition(new THREE.Vector3()),
    altPole: new THREE.Vector3(10 + 8.2, 29 + 3.5, PAD_Z + 0.3),
  };
  runtime.lastEvSnap = ev;
  if (state.mode === 'lesson') {
    updateLiveReadoutOnly(getScene().s, ev);
  }

  // Crisp HiDPI Warm-Paper Linked Proof Inset (Top-Right DOM, hides only if Math drawer opens!)
  const mathDrawerOpen = document.getElementById('drawer-math').classList.contains('is-open');
  if (ev.plate && ev.plateAlpha > 0.02 && !mathDrawerOpen) {
    const plateN = useAlt ? (ev.altN ?? state.expN) : (ev.showGhosts ? ev.ghostN : 3);
    drawProofPlate(ev.plate, ev.c2, ev.c3, plateN, ev.drawT);
    linkedInsetEl.classList.add('is-open');
  } else {
    linkedInsetEl.classList.remove('is-open');
  }
  updateTether(runtime.activeAnchorKey, runtime.activeAnchorInk);

  if (state.camLerp) {
    camera.position.lerp(state.camPos, 0.055);
    controls.target.lerp(state.camLook, 0.06);
    if (camera.position.distanceTo(state.camPos) < 0.14) state.camLerp = false;
  }
  controls.update();
  endLabels();
  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
