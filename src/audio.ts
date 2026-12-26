import { computeErrorToneParams } from './lab-math.js';

let ctx: AudioContext | null = null;
let lastPing = 0;

function ensureCtx(): AudioContext | null {
  if (!ctx && typeof window !== 'undefined') {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) ctx = new AudioCtx();
  }
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

export interface PlayErrorToneInput {
  enabled: boolean;
  error?: number;
  locked?: boolean;
  force?: boolean;
}

export function playErrorTone({ enabled, error = 0, locked = false, force = false }: PlayErrorToneInput): void {
  if (!enabled) return;
  const nowMs = performance.now();
  if (!force && nowMs - lastPing < 95) return;
  lastPing = nowMs;
  const ac = ensureCtx();
  if (!ac) return;
  const { baseHz, harmonyHz, detuneCents, gain } = computeErrorToneParams({ error, locked });
  const t0 = ac.currentTime;
  const dur = locked ? 0.55 : 0.16;

  for (const [freq, det] of [[baseHz, 0], [harmonyHz, detuneCents]] as const) {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = locked ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, t0);
    osc.detune.setValueAtTime(det, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }
}

export function unlockAudio(): void {
  ensureCtx();
}
