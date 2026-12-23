import * as THREE from 'three';
import { clamp, lerp } from './config.js';

function makeRng(seedStart) {
  let s = seedStart;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeHash2(seedOffset = 0) {
  return (x, y) => {
    const n = Math.sin((x + seedOffset) * 127.1 + (y + seedOffset * 0.7) * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  };
}

function makeNoise2(seedOffset = 0) {
  const hash = makeHash2(seedOffset);
  return (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    return lerp(
      lerp(hash(ix, iy), hash(ix + 1, iy), ux),
      lerp(hash(ix, iy + 1), hash(ix + 1, iy + 1), ux),
      uy
    );
  };
}

function fbm(noiseFn, x, y, octaves = 4) {
  let val = 0, amp = 0.5, freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * noiseFn(x * freq, y * freq);
    freq *= 2.04;
    amp *= 0.5;
  }
  return val;
}

/**
 * High-detail procedural concrete launch pad apron:
 * expansion joints, aggregate grain, blast scorch crater, yellow hazard perimeter,
 * drainage stains, pad markings, plus matched roughness & bump maps.
 */
export function makePadTextures(maxAniso = 4) {
  const s = 512;
  const col = document.createElement('canvas'); col.width = col.height = s;
  const rough = document.createElement('canvas'); rough.width = rough.height = s;
  const bump = document.createElement('canvas'); bump.width = bump.height = s;
  const cc = col.getContext('2d');
  const rc = rough.getContext('2d');
  const bc = bump.getContext('2d');
  const rand = makeRng(9012);

  cc.fillStyle = '#c8c4b9';
  cc.fillRect(0, 0, s, s);
  rc.fillStyle = '#d8d8d8';
  rc.fillRect(0, 0, s, s);
  bc.fillStyle = '#808080';
  bc.fillRect(0, 0, s, s);

  // Aggregate concrete grain + weathering patches
  for (let i = 0; i < 6500; i++) {
    const x = rand() * s, y = rand() * s, sz = 0.8 + rand() * 2.8;
    const v = 165 + Math.floor(rand() * 58);
    cc.fillStyle = `rgba(${v},${v - 4},${v - 11},0.17)`;
    cc.fillRect(x, y, sz, sz);
    const rv = 180 + Math.floor(rand() * 64);
    rc.fillStyle = `rgba(${rv},${rv},${rv},0.22)`;
    rc.fillRect(x, y, sz, sz);
    const bv = 100 + Math.floor(rand() * 56);
    bc.fillStyle = `rgba(${bv},${bv},${bv},0.28)`;
    bc.fillRect(x, y, sz, sz);
  }

  // Subtle weathered concrete slabs
  for (let sy = 0; sy < 8; sy++) {
    for (let sx = 0; sx < 8; sx++) {
      const tint = (rand() - 0.5) * 18;
      cc.fillStyle = tint > 0 ? `rgba(255,252,244,${tint / 255})` : `rgba(38,34,30,${-tint / 255})`;
      cc.fillRect(sx * 64, sy * 64, 64, 64);
    }
  }

  // Expansion joints (albedo + groove bump)
  cc.strokeStyle = 'rgba(56,52,46,0.44)';
  cc.lineWidth = 2;
  bc.strokeStyle = '#282828';
  bc.lineWidth = 3;
  for (let g = 64; g < s; g += 64) {
    cc.beginPath(); cc.moveTo(g, 0); cc.lineTo(g, s); cc.stroke();
    cc.beginPath(); cc.moveTo(0, g); cc.lineTo(s, g); cc.stroke();
    bc.beginPath(); bc.moveTo(g, 0); bc.lineTo(g, s); bc.stroke();
    bc.beginPath(); bc.moveTo(0, g); bc.lineTo(s, g); bc.stroke();
  }

  // Diagonal yellow/charcoal hazard perimeter border
  cc.save();
  cc.strokeStyle = '#c89b2b';
  cc.lineWidth = 10;
  cc.strokeRect(18, 18, s - 36, s - 36);
  cc.strokeStyle = '#2a2d30';
  cc.setLineDash([14, 14]);
  cc.strokeRect(18, 18, s - 36, s - 36);
  cc.restore();

  // Safety ring around center launch mount
  cc.save();
  cc.strokeStyle = 'rgba(204,158,42,0.8)';
  cc.lineWidth = 6;
  cc.beginPath();
  cc.arc(s * 0.5, s * 0.5, 118, 0, Math.PI * 2);
  cc.stroke();
  cc.restore();

  // Subtle stencil label on apron front edge
  cc.save();
  cc.fillStyle = 'rgba(42,46,50,0.62)';
  cc.font = 'bold 28px monospace';
  cc.textAlign = 'center';
  cc.fillText('PAD A  ·  eᵗ', s * 0.5, s - 42);
  cc.restore();

  // Deep radial exhaust blast scorch & heat glazing
  const scorch = cc.createRadialGradient(s * 0.5, s * 0.5, 18, s * 0.5, s * 0.5, 168);
  scorch.addColorStop(0, 'rgba(22,19,17,0.86)');
  scorch.addColorStop(0.45, 'rgba(44,39,34,0.48)');
  scorch.addColorStop(0.78, 'rgba(72,64,56,0.16)');
  scorch.addColorStop(1, 'rgba(72,64,56,0.0)');
  cc.fillStyle = scorch;
  cc.fillRect(0, 0, s, s);

  // Smoother vitrified roughness inside scorched blast zone
  const rScorch = rc.createRadialGradient(s * 0.5, s * 0.5, 14, s * 0.5, s * 0.5, 140);
  rScorch.addColorStop(0, 'rgba(130,130,130,0.75)');
  rScorch.addColorStop(1, 'rgba(130,130,130,0.0)');
  rc.fillStyle = rScorch;
  rc.fillRect(0, 0, s, s);

  const colorTex = new THREE.CanvasTexture(col);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.anisotropy = maxAniso;

  const roughTex = new THREE.CanvasTexture(rough);
  roughTex.anisotropy = maxAniso;

  const bumpTex = new THREE.CanvasTexture(bump);
  bumpTex.anisotropy = maxAniso;
  return { colorTex, roughTex, bumpTex };
}

/**
 * Aerospace rocket hull panel-line, rivet, roll-pattern & thermal soot textures.
 */
export function makeRocketTextures(maxAniso = 4) {
  const w = 512, h = 512;
  const col = document.createElement('canvas'); col.width = w; col.height = h;
  const bump = document.createElement('canvas'); bump.width = w; bump.height = h;
  const rough = document.createElement('canvas'); rough.width = w; rough.height = h;
  const cc = col.getContext('2d');
  const bc = bump.getContext('2d');
  const rc = rough.getContext('2d');
  const rand = makeRng(3311);

  cc.fillStyle = '#f2efe9';
  cc.fillRect(0, 0, w, h);
  bc.fillStyle = '#808080';
  bc.fillRect(0, 0, w, h);
  rc.fillStyle = '#5c5c5c';
  rc.fillRect(0, 0, w, h);

  // Subtle brushed metal / paint micro-variation
  for (let i = 0; i < 2400; i++) {
    const x = rand() * w, y = rand() * h;
    const v = 228 + Math.floor(rand() * 24);
    cc.fillStyle = `rgba(${v},${v - 2},${v - 6},0.16)`;
    cc.fillRect(x, y, 2 + rand() * 8, 1.5);
  }

  // Horizontal tank weld seams & vertical panel lines
  cc.strokeStyle = 'rgba(130,136,142,0.42)';
  cc.lineWidth = 1.5;
  bc.strokeStyle = '#404040';
  bc.lineWidth = 2;
  for (const py of [80, 165, 255, 345, 430]) {
    cc.beginPath(); cc.moveTo(0, py); cc.lineTo(w, py); cc.stroke();
    bc.beginPath(); bc.moveTo(0, py); bc.lineTo(w, py); bc.stroke();
    // Rivet dots along weld seams
    cc.fillStyle = 'rgba(95,102,110,0.45)';
    for (let rx = 8; rx < w; rx += 16) {
      cc.fillRect(rx, py - 4, 2, 2);
      cc.fillRect(rx, py + 3, 2, 2);
    }
  }
  for (const px of [0, 128, 256, 384]) {
    cc.strokeStyle = 'rgba(145,150,156,0.28)';
    cc.beginPath(); cc.moveTo(px, 0); cc.lineTo(px, h); cc.stroke();
    bc.beginPath(); bc.moveTo(px, 0); bc.lineTo(px, h); bc.stroke();
  }

  // Classic Saturn / sounding-rocket black-and-white optical roll-pattern checkers
  const rollY = 250, rollH = 54;
  for (let i = 0; i < 8; i++) {
    cc.fillStyle = i % 2 === 0 ? '#1d2630' : '#f2efe9';
    cc.fillRect(i * (w / 8), rollY, w / 8, rollH);
  }

  // Crisp aerospace crimson-oxide band
  cc.fillStyle = '#a34432';
  cc.fillRect(0, 152, w, 34);

  // Subtle thermal exhaust soot gradient near aft skirt (high v in lathe -> bottom y)
  const soot = cc.createLinearGradient(0, h, 0, h - 140);
  soot.addColorStop(0, 'rgba(34,29,25,0.62)');
  soot.addColorStop(0.55, 'rgba(60,54,48,0.18)');
  soot.addColorStop(1, 'rgba(60,54,48,0.0)');
  cc.fillStyle = soot;
  cc.fillRect(0, h - 140, w, 140);

  // Higher roughness on soot band
  const rSoot = rc.createLinearGradient(0, h, 0, h - 140);
  rSoot.addColorStop(0, 'rgba(210,210,210,0.85)');
  rSoot.addColorStop(1, 'rgba(210,210,210,0.0)');
  rc.fillStyle = rSoot;
  rc.fillRect(0, h - 140, w, 140);

  // Crisp vertical mission stencil
  cc.save();
  cc.fillStyle = 'rgba(24,32,42,0.72)';
  cc.font = 'bold 26px monospace';
  cc.textAlign = 'center';
  cc.fillText('TAYLOR-1', w * 0.25, 224);
  cc.fillText('TAYLOR-1', w * 0.75, 224);
  cc.restore();

  const colorTex = new THREE.CanvasTexture(col);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.wrapS = THREE.RepeatWrapping;
  colorTex.anisotropy = maxAniso;

  const bumpTex = new THREE.CanvasTexture(bump);
  bumpTex.wrapS = THREE.RepeatWrapping;
  bumpTex.anisotropy = maxAniso;

  const roughTex = new THREE.CanvasTexture(rough);
  roughTex.wrapS = THREE.RepeatWrapping;
  roughTex.anisotropy = maxAniso;
  return { colorTex, bumpTex, roughTex };
}

/**
 * Red-and-white aviation warning stripe texture for lightning protection masts.
 */
export function makeHazardMastTex(maxAniso = 4) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256;
  const ctx = c.getContext('2d');
  const bands = 8;
  for (let i = 0; i < bands; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#a93a2b' : '#ebe8e1';
    ctx.fillRect(0, (i * 256) / bands, 64, 256 / bands + 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Procedural coastal grass / dune sand bump & detail texture.
 */
export function makeTerrainDetailTex(maxAniso = 4) {
  const s = 256;
  const c = document.createElement('canvas'); c.width = c.height = s;
  const ctx = c.getContext('2d');
  const noise = makeNoise2(17.3);
  const img = ctx.createImageData(s, s);
  const d = img.data;
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const n = fbm(noise, (x / s) * 14, (y / s) * 14, 4);
      const v = Math.round(clamp(85 + n * 130, 0, 255));
      const i = (y * s + x) * 4;
      d[i] = v; d[i + 1] = v; d[i + 2] = v; d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 6);
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Rich multi-octave turbulent cumulus cloud sprite texture:
 * sunlit cream crown, warm midtone scattering, cool slate-blue flat belly.
 */
export function makeCloudTex() {
  const s = 256;
  const c = document.createElement('canvas'); c.width = c.height = s;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(s, s);
  const d = img.data;
  const n1 = makeNoise2(5.1);
  const n2 = makeNoise2(29.7);
  for (let py = 0; py < s; py++) {
    for (let px = 0; px < s; px++) {
      const u = px / s, v = py / s;
      // Asymmetric puff envelope: billowing rounded crown, flatter stratus bottom
      const dx = (u - 0.5) * 1.92;
      const dy = (v - 0.56) * (v < 0.56 ? 1.85 : 2.55);
      const baseEnv = clamp(1 - Math.hypot(dx, dy), 0, 1);
      const billows = fbm(n1, u * 4.6, v * 4.2, 5);
      const wisps = fbm(n2, u * 9.5 + 3.1, v * 7.8, 3);
      const density = clamp(baseEnv * (billows * 1.25 + wisps * 0.42 + 0.16) - 0.14, 0, 1);
      const alpha = Math.pow(density, 1.05);

      // Directional sunlight from upper-right + silver lining rim on top billows
      const sunTop = clamp(1 - v * 1.15 + (u - 0.5) * 0.32, 0, 1);
      const silver = Math.pow(clamp(sunTop * (0.45 + billows * 0.72), 0, 1), 1.15);
      const r = Math.round(lerp(154, 253, silver));
      const g = Math.round(lerp(168, 250, silver));
      const b = Math.round(lerp(188, 245, silver));

      const i = (py * s + px) * 4;
      d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Shared terrain height function (single source of truth for shoreline, dunes,
 * pad apron flattening, trees, scrub bushes & rip-rap boulders!).
 */
export function terrainHeightAt(x, z, padX = -12, padZ = -72) {
  const dz = padZ - z; // 0 at shoreline, positive moving inland (-z)
  if (dz < -5.8) return -1.8;

  // Smooth beach ramp rising from water (-0.8) to coastal plain (0.12) behind shoreline
  const beachSlope = clamp((dz + 4.8) / 8.2, 0, 1);
  const smoothBeach = beachSlope * beachSlope * (3 - 2 * beachSlope);
  let h = lerp(-0.95, 0.12, smoothBeach);

  // Rolling dunes & coastal ridges inland (zero amplitude right around concrete launch pad!)
  const duneA = Math.sin(x * 0.048 + 0.8) * Math.cos(dz * 0.085) * 1.25;
  const duneB = Math.sin(x * 0.11 - dz * 0.06) * 0.52;
  const inland = clamp((dz - 3.5) / 14.0, 0, 1);
  h += (duneA + duneB + 0.95) * inland * inland;

  // Flat engineered pad foundation so the concrete apron (y=0.05..0.52) NEVER clips!
  const px = Math.abs(x - padX);
  const pz = Math.abs(z - padZ);
  const padDist = Math.max(px - 7.8, pz - 6.0, 0);
  const padFlat = clamp(padDist / 5.5, 0, 1);
  const smoothFlat = padFlat * padFlat * (3 - 2 * padFlat);
  // Keep pad site level at y = 0.06 (cleanly beneath apron bottom y=0.05..top=0.52)
  h = lerp(0.04, h, smoothFlat);

  return h;
}
