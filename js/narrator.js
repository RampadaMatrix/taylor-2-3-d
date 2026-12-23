// Optional calm Web Speech API narrator synced to lesson beats & phrases.
// Off by default until the learner clicks "Voice".

let lastSpoken = '';

function pickVoice() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  const preferred = [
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

export function stopNarration() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch (_) {}
  lastSpoken = '';
}

export function speakNarration({ enabled, text, key = '' }) {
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
  } catch (_) {}
}
