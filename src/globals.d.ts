interface KatexGlobal {
  renderToString(
    tex: string,
    options?: { throwOnError?: boolean; displayMode?: boolean }
  ): string;
}

interface Window {
  katex?: KatexGlobal;
  webkitAudioContext?: typeof AudioContext;
}
