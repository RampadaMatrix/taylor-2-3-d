// Optional calm Web Speech API narrator synced to lesson beats & phrases.
// Off by default until the learner clicks "Voice".

let lastSpoken = '';

function pickVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  const preferred: Array<(v: SpeechSynthesisVoice) => boolean> = [
    (v) => /Google UK English Male|Daniel|Aaron|Arthur/i.test(v.name),
    (v) => /Samantha|Karen|Moira|Google US English/i.test(v.name),
    (v) => /^en(-|_)/i.test(v.lang),
  ];
  for (const fn of preferred) {
    const hit = voices.find(fn);
    if (hit) return hit;
  }
  return null;
}

export function stopNarration(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore speechSynthesis errors in restricted contexts
  }
  lastSpoken = '';
}

export interface SpeakNarrationInput {
  enabled: boolean;
  text: string;
  key?: string;
}

export function speakNarration({ enabled, text, key = '' }: SpeakNarrationInput): void {
  if (!enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return;
  const sig = `${key}|${clean}`;
  if (sig === lastSpoken) return;
  lastSpoken = sig;
  try {
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(clean);
    const voice = pickVoice();
    if (voice) utt.voice = voice;
    utt.rate = 0.89;
    utt.pitch = 0.99;
    utt.volume = 0.90;
    window.speechSynthesis.speak(utt);
  } catch {
    // ignore speechSynthesis errors in restricted contexts
  }
}
