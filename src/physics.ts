const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/**
 * Pure, DOM-free physics & atmospheric consistency calculations.
 * Keeps sky, fog, lighting, plume expansion, smoke advection, rocket scale,
 * nozzle gimbal, and ignition camera shake mathematically coherent.
 */

export interface AtmosphereInput {
  cloudLift?: number;
  useAlt?: boolean;
}

export interface AtmosphereState {
  spaceBlend: number;
  starOpacity: number;
  limbOpacity: number;
  fogDensity: number;
  fogColorMix: number;
  hemiIntensity: number;
  keyIntensity: number;
  rimIntensity: number;
  envIntensity: number;
}

export function computeAtmosphereState({ cloudLift = 0, useAlt = false }: AtmosphereInput = {}): AtmosphereState {
  const spaceBlend = useAlt ? 1.0 : clamp(cloudLift, 0, 1);
  const smoothSpace = spaceBlend * spaceBlend * (3 - 2 * spaceBlend);
  return {
    spaceBlend: smoothSpace,
    starOpacity: clamp((smoothSpace - 0.34) / 0.50, 0, 1) * 0.90,
    limbOpacity: clamp((smoothSpace - 0.22) / 0.46, 0, 1) * 0.56,
    fogDensity: lerp(0.0029, 0.00055, smoothSpace),
    fogColorMix: smoothSpace,
    hemiIntensity: lerp(1.18, 0.86, smoothSpace),
    keyIntensity: lerp(1.78, 1.56, smoothSpace),
    rimIntensity: lerp(0.46, 0.94, smoothSpace),
    envIntensity: lerp(0.55, 0.40, smoothSpace),
  };
}

export interface PlumeInput {
  altitude?: number;
  accelFactor?: number;
  ignited?: boolean;
  visibility?: number;
  inSkyMath?: boolean;
}

export interface PlumeState {
  radiusScale: number;
  lengthScale: number;
  diamondSharpness: number;
  coreGlow: number;
  opacity: number;
}

export function computePlumeState({
  altitude = 1,
  accelFactor = 1,
  ignited = false,
  visibility = 1,
  inSkyMath = false,
}: PlumeInput = {}): PlumeState {
  if (!ignited || visibility <= 0.01) {
    return { radiusScale: 0.9, lengthScale: 0.05, diamondSharpness: 1, coreGlow: 0, opacity: 0 };
  }
  const altNorm = clamp((altitude - 1) / 36, 0, 1);
  // Real rocket exhaust under-expands smoothly as air pressure drops; soften in math close-ups
  const skySoft = inSkyMath ? 0.56 : 1.0;
  const radiusScale = lerp(0.88, 1.34, altNorm) * lerp(0.92, 1.10, clamp(accelFactor, 0, 2) / 2) * (inSkyMath ? 0.72 : 1.0);
  const lengthScale = lerp(0.82, 1.18, altNorm) * lerp(0.90, 1.14, clamp(accelFactor, 0, 2) / 2) * (inSkyMath ? 0.65 : 1.0);
  const diamondSharpness = lerp(1.0, 0.28, altNorm);
  const coreGlow = lerp(1.18, 1.05, altNorm) * skySoft;
  const opacity = clamp(visibility * lerp(0.94, 0.80, altNorm) * (inSkyMath ? 0.48 : 1.0), 0, 1);
  return { radiusScale, lengthScale, diamondSharpness, coreGlow, opacity };
}

export function computeRocketScale(launchU = 0, cloudLift = 0, inSkyMath = false): number {
  const padScale = lerp(2.05, 1.94, clamp((launchU - 0.65) / 0.45, 0, 1));
  if (inSkyMath) return lerp(1.94, 0.94, clamp(cloudLift * 1.6, 0, 1));
  return padScale;
}

export function computeNozzleGimbal(launchU = 0, inSkyMath = false, sec = 0): number {
  if (inSkyMath) {
    return Math.sin(sec * 2.2) * 0.012;
  }
  // Subtle physical steering gimbal aligned gently along curvature (never slashing sideways off-axis!)
  const pitchPhase = Math.sin(clamp((launchU - 0.10) / 0.85, 0, 1) * Math.PI);
  return -0.026 * pitchPhase + Math.sin(sec * 10.0) * 0.008 * (launchU < 0.8 ? 1 : 0);
}

export function computeIgnitionShake(launchU = 0, ignited = false, camDist = 20): number {
  if (!ignited || launchU > 0.34) return 0;
  const distFactor = clamp(1 - (camDist - 14) / 48, 0, 1);
  const rampIn = clamp(launchU / 0.03 + 0.35, 0, 1);
  const decay = clamp(1 - launchU / 0.34, 0, 1);
  const trauma = rampIn * decay * distFactor;
  return trauma * trauma * 0.19;
}

export interface SmokeParticleInput {
  frac?: number;
  uMax?: number;
  sec?: number;
  cloudBaseY?: number;
  baseX?: number;
  baseY?: number;
  baseZ?: number;
}

export interface SmokeParticleState {
  x: number;
  y: number;
  z: number;
  size: number;
  warmMix: number;
  opacity: number;
}

export function computeSmokeParticle({
  frac = 0,
  uMax = 0,
  sec = 0,
  cloudBaseY = 23,
  baseX = 0,
  baseY = 0,
  baseZ = 0,
}: SmokeParticleInput = {}): SmokeParticleState {
  const age = clamp(1 - frac / Math.max(0.001, uMax), 0, 1);
  const driftX = (0.38 + Math.sin(sec * 0.36 + frac * 8.4) * 0.24) * age * age * 1.35;
  const driftY = age * 0.35;
  const driftZ = Math.cos(sec * 0.28 + frac * 5.6) * age * 0.32;
  const size = 0.58 + Math.pow(age, 0.72) * 2.15;
  const fadeTop = clamp(1 - (baseY - (cloudBaseY - 2.4)) / 5.8, 0, 1);
  const warmMix = clamp(1 - (baseY - 0.8) / 8.0, 0, 1) * clamp(1 - age * 0.78, 0, 1);
  const youngFade = clamp((uMax - frac) / 0.055, 0, 1);
  const opacity = clamp((0.20 + (1 - age) * 0.24) * fadeTop * youngFade * clamp(1 - age * 0.62, 0, 1), 0, 0.42);
  return {
    x: baseX + driftX,
    y: baseY + driftY,
    z: baseZ + driftZ,
    size,
    warmMix,
    opacity,
  };
}

export function shouldUseTransparent(opacity: number): boolean {
  return opacity < 0.985;
}

export interface LaunchTraceInput {
  u?: number;
  launchU?: number;
  inSkyMath?: boolean;
}

export function computeLaunchTraceState({ u = 0, launchU = 0, inSkyMath = false }: LaunchTraceInput = {}): number {
  const tip = clamp(launchU, 0, 1);
  if (tip <= 0.06) return 0;
  // Smoothly lift the projected line off the metal launchpad mount
  const baseFade = clamp((u - 0.045) / 0.085, 0, 1);
  // Once in sky math (above clouds), hand off cleanly right into Point A (u = 1)
  if (inSkyMath || tip >= 0.99) {
    return baseFade * (u <= 1.0 ? 1 : 0);
  }
  // During liftoff, fade out cleanly BEFORE the hot flame cone so it never reads like a pipe
  const gapEnd = tip - 0.055;
  const gapStart = tip - 0.155;
  const headFade = clamp((gapEnd - u) / Math.max(0.001, gapEnd - gapStart), 0, 1);
  return baseFade * headFade;
}
