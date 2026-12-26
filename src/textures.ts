import * as THREE from 'three';
import { clamp, lerp } from './config.js';

function makeRng(seedStart: number): () => number {
  let s = seedStart;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeHash2(seedOffset = 0): (x: number, y: number) => number {
  return (x: number, y: number): number => {
    const n = Math.sin((x + seedOffset) * 127.1 + (y + seedOffset * 0.7) * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  };
}

function makeNoise2(seedOffset = 0): (x: number, y: number) => number {
  const hash = makeHash2(seedOffset);
  return (x: number, y: number): number => {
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

function fbm(noiseFn: (x: number, y: number) => number, x: number, y: number, octaves = 4): number {
  let val = 0, amp = 0.5, freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * noiseFn(x * freq, y * freq);
    freq *= 2.04;
    amp *= 0.5;
  }
  return val;
}

export interface PbrTextureSet {
  colorTex: THREE.CanvasTexture;
  roughTex: THREE.CanvasTexture;
  bumpTex: THREE.CanvasTexture;
}

function get2dCtx(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Failed to acquire 2D canvas context');
  return ctx;
}

type LetterSpacingCtx = CanvasRenderingContext2D & { letterSpacing?: string };

/**
 * High-detail procedural concrete launch pad apron:
 * expansion joints, aggregate grain, blast scorch crater, yellow hazard perimeter,
 * drainage stains, pad markings, plus matched roughness & bump maps.
 */
export function makePadTextures(maxAniso = 4): PbrTextureSet {
  const s = 1024;
  const scale = s / 512;
  const col = document.createElement('canvas'); col.width = col.height = s;
  const rough = document.createElement('canvas'); rough.width = rough.height = s;
  const bump = document.createElement('canvas'); bump.width = bump.height = s;
  const cc = get2dCtx(col) as LetterSpacingCtx;
  const rc = get2dCtx(rough);
  const bc = get2dCtx(bump);
  const rand = makeRng(9012);

  cc.fillStyle = '#b4b0a5';
  cc.fillRect(0, 0, s, s);
  rc.fillStyle = '#dcdcdc';
  rc.fillRect(0, 0, s, s);
  bc.fillStyle = '#808080';
  bc.fillRect(0, 0, s, s);

  // Aggregate concrete grain + weathering patches
  for (let i = 0; i < 12000; i++) {
    const x = rand() * s, y = rand() * s, sz = (0.8 + rand() * 2.8) * scale;
    const v = 148 + Math.floor(rand() * 58);
    cc.fillStyle = `rgba(${v},${v - 4},${v - 11},0.17)`;
    cc.fillRect(x, y, sz, sz);
    const rv = 185 + Math.floor(rand() * 60);
    rc.fillStyle = `rgba(${rv},${rv},${rv},0.22)`;
    rc.fillRect(x, y, sz, sz);
    const bv = 98 + Math.floor(rand() * 60);
    bc.fillStyle = `rgba(${bv},${bv},${bv},0.28)`;
    bc.fillRect(x, y, sz, sz);
  }

  // Subtle weathered concrete slabs
  const slab = 64 * scale;
  for (let sy = 0; sy < 8; sy++) {
    for (let sx = 0; sx < 8; sx++) {
      const tint = (rand() - 0.5) * 20;
      cc.fillStyle = tint > 0 ? `rgba(255,250,240,${tint / 255})` : `rgba(34,30,26,${-tint / 255})`;
      cc.fillRect(sx * slab, sy * slab, slab, slab);
    }
  }

  // Soft perimeter edge grime / weathering framing the apron slab
  const edgeGrad = cc.createRadialGradient(s * 0.5, s * 0.5, s * 0.30, s * 0.5, s * 0.5, s * 0.68);
  edgeGrad.addColorStop(0, 'rgba(34,32,28,0.0)');
  edgeGrad.addColorStop(1, 'rgba(34,32,28,0.22)');
  cc.fillStyle = edgeGrad;
  cc.fillRect(0, 0, s, s);

  // Expansion joints (albedo + groove bump)
  cc.strokeStyle = 'rgba(46,43,38,0.46)';
  cc.lineWidth = 2 * scale;
  bc.strokeStyle = '#282828';
  bc.lineWidth = 3 * scale;
  for (let g = slab; g < s; g += slab) {
    cc.beginPath(); cc.moveTo(g, 0); cc.lineTo(g, s); cc.stroke();
    cc.beginPath(); cc.moveTo(0, g); cc.lineTo(s, g); cc.stroke();
    bc.beginPath(); bc.moveTo(g, 0); bc.lineTo(g, s); bc.stroke();
    bc.beginPath(); bc.moveTo(0, g); bc.lineTo(s, g); bc.stroke();
  }

  // Muted ochre/charcoal aerospace hazard perimeter border
  cc.save();
  cc.strokeStyle = '#b68e32';
  cc.lineWidth = 9 * scale;
  cc.strokeRect(18 * scale, 18 * scale, s - 36 * scale, s - 36 * scale);
  cc.strokeStyle = '#282c30';
  cc.setLineDash([14 * scale, 14 * scale]);
  cc.strokeRect(18 * scale, 18 * scale, s - 36 * scale, s - 36 * scale);
  cc.restore();

  // Safety ring around center launch mount
  cc.save();
  cc.strokeStyle = 'rgba(182,142,50,0.72)';
  cc.lineWidth = 4.5 * scale;
  cc.beginPath();
  cc.arc(s * 0.5, s * 0.5, 122 * scale, 0, Math.PI * 2);
  cc.stroke();
  cc.restore();

  // Deep radial exhaust blast scorch & heat glazing (rendered BEFORE crisp front apron stencil!)
  const scorch = cc.createRadialGradient(s * 0.5, s * 0.5, 18 * scale, s * 0.5, s * 0.5, 174 * scale);
  scorch.addColorStop(0, 'rgba(18,16,14,0.88)');
  scorch.addColorStop(0.45, 'rgba(38,34,30,0.52)');
  scorch.addColorStop(0.76, 'rgba(64,58,50,0.18)');
  scorch.addColorStop(1, 'rgba(64,58,50,0.0)');
  cc.fillStyle = scorch;
  cc.fillRect(0, 0, s, s);

  // Smoother vitrified roughness inside scorched blast zone
  const rScorch = rc.createRadialGradient(s * 0.5, s * 0.5, 14 * scale, s * 0.5, s * 0.5, 136 * scale);
  rScorch.addColorStop(0, 'rgba(130,130,130,0.75)');
  rScorch.addColorStop(1, 'rgba(130,130,130,0.0)');
  rc.fillStyle = rScorch;
  rc.fillRect(0, 0, s, s);

  // Crisp aerospace stencil painted cleanly along the un-scorched front concrete edge
  cc.save();
  const textY = s - 46 * scale;
  cc.strokeStyle = 'rgba(38,44,50,0.34)';
  cc.lineWidth = 2.5 * scale;
  cc.beginPath();
  cc.moveTo(s * 0.5 - 148 * scale, textY - 9 * scale);
  cc.lineTo(s * 0.5 - 104 * scale, textY - 9 * scale);
  cc.moveTo(s * 0.5 + 104 * scale, textY - 9 * scale);
  cc.lineTo(s * 0.5 + 148 * scale, textY - 9 * scale);
  cc.stroke();

  cc.fillStyle = 'rgba(28,34,40,0.78)';
  cc.font = `700 ${Math.round(23 * scale)}px "Inter", "Helvetica Neue", Arial, sans-serif`;
  cc.textAlign = 'center';
  cc.textBaseline = 'alphabetic';
  if ('letterSpacing' in cc) cc.letterSpacing = `${Math.round(5 * scale)}px`;
  cc.fillText('PAD 01 · EXP(t)', s * 0.5 + 2 * scale, textY);
  cc.restore();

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
export function makeRocketTextures(maxAniso = 4): PbrTextureSet {
  const w = 1024, h = 1024;
  const sc = 2;
  const col = document.createElement('canvas'); col.width = w; col.height = h;
  const bump = document.createElement('canvas'); bump.width = w; bump.height = h;
  const rough = document.createElement('canvas'); rough.width = w; rough.height = h;
  const cc = get2dCtx(col) as LetterSpacingCtx;
  const bc = get2dCtx(bump);
  const rc = get2dCtx(rough);
  const rand = makeRng(3311);

  cc.fillStyle = '#eae6de';
  cc.fillRect(0, 0, w, h);
  bc.fillStyle = '#808080';
  bc.fillRect(0, 0, w, h);
  rc.fillStyle = '#626262';
  rc.fillRect(0, 0, w, h);

  // Subtle brushed metal / paint micro-variation
  for (let i = 0; i < 4200; i++) {
    const x = rand() * w, y = rand() * h;
    const v = 228 + Math.floor(rand() * 24);
    cc.fillStyle = `rgba(${v},${v - 2},${v - 6},0.16)`;
    cc.fillRect(x, y, (2 + rand() * 8) * sc, 1.5 * sc);
  }

  // Horizontal tank weld seams & vertical panel lines
  cc.strokeStyle = 'rgba(130,136,142,0.42)';
  cc.lineWidth = 1.5 * sc;
  bc.strokeStyle = '#404040';
  bc.lineWidth = 2 * sc;
  for (const py0 of [80, 165, 255, 345, 430]) {
    const py = py0 * sc;
    cc.beginPath(); cc.moveTo(0, py); cc.lineTo(w, py); cc.stroke();
    bc.beginPath(); bc.moveTo(0, py); bc.lineTo(w, py); bc.stroke();
    // Rivet dots along weld seams
    cc.fillStyle = 'rgba(95,102,110,0.45)';
    for (let rx = 8 * sc; rx < w; rx += 16 * sc) {
      cc.fillRect(rx, py - 4 * sc, 2 * sc, 2 * sc);
      cc.fillRect(rx, py + 3 * sc, 2 * sc, 2 * sc);
    }
  }
  for (const px0 of [0, 128, 256, 384]) {
    const px = px0 * sc;
    cc.strokeStyle = 'rgba(145,150,156,0.28)';
    cc.beginPath(); cc.moveTo(px, 0); cc.lineTo(px, h); cc.stroke();
    bc.beginPath(); bc.moveTo(px, 0); bc.lineTo(px, h); bc.stroke();
  }

  // Classic Saturn / sounding-rocket black-and-white optical roll-pattern checkers
  const rollY = 250 * sc, rollH = 54 * sc;
  for (let i = 0; i < 8; i++) {
    cc.fillStyle = i % 2 === 0 ? '#1d2630' : '#f2efe9';
    cc.fillRect(i * (w / 8), rollY, w / 8, rollH);
  }

  // Crisp aerospace crimson-oxide band
  cc.fillStyle = '#a34432';
  cc.fillRect(0, 152 * sc, w, 34 * sc);

  // Subtle thermal exhaust soot gradient near aft skirt (high v in lathe -> bottom y)
  const soot = cc.createLinearGradient(0, h, 0, h - 140 * sc);
  soot.addColorStop(0, 'rgba(34,29,25,0.62)');
  soot.addColorStop(0.55, 'rgba(60,54,48,0.18)');
  soot.addColorStop(1, 'rgba(60,54,48,0.0)');
  cc.fillStyle = soot;
  cc.fillRect(0, h - 140 * sc, w, 140 * sc);

  // Higher roughness on soot band
  const rSoot = rc.createLinearGradient(0, h, 0, h - 140 * sc);
  rSoot.addColorStop(0, 'rgba(210,210,210,0.85)');
  rSoot.addColorStop(1, 'rgba(210,210,210,0.0)');
  rc.fillStyle = rSoot;
  rc.fillRect(0, h - 140 * sc, w, 140 * sc);

  // Crisp aerospace mission stencil with tracking & hairline rules
  cc.save();
  cc.fillStyle = 'rgba(24,32,42,0.82)';
  cc.font = `700 ${21 * sc}px "Inter", "Helvetica Neue", Arial, sans-serif`;
  cc.textAlign = 'center';
  if ('letterSpacing' in cc) cc.letterSpacing = `${4 * sc}px`;
  for (const cx of [w * 0.25, w * 0.75]) {
    cc.fillText('TAYLOR-1', cx, 224 * sc);
    cc.strokeStyle = 'rgba(163,68,50,0.72)';
    cc.lineWidth = 1.6 * sc;
    cc.beginPath();
    cc.moveTo(cx - 58 * sc, 232 * sc);
    cc.lineTo(cx + 58 * sc, 232 * sc);
    cc.stroke();
  }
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
export function makeHazardMastTex(maxAniso = 4): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256;
  const ctx = get2dCtx(c);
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
export function makeTerrainDetailTex(maxAniso = 4): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas'); c.width = c.height = s;
  const ctx = get2dCtx(c);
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
export function makeCloudTex(): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas'); c.width = c.height = s;
  const ctx = get2dCtx(c);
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
export function terrainHeightAt(x: number, z: number, padX = -12, padZ = -72): number {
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
