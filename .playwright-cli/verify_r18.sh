#!/usr/bin/env bash
set -euo pipefail
mkdir -p .playwright-cli
trap 'playwright-cli close >/dev/null 2>&1 || true' EXIT

playwright-cli open http://localhost:3000
playwright-cli resize 1440 900

for i in $(seq 1 25); do
  ok=$(playwright-cli eval "!!document.getElementById('stage')?.querySelector('canvas') && document.querySelectorAll('.scene-btn').length >= 10" 2>/dev/null || echo false)
  if [[ "$ok" == *"true"* ]]; then break; fi
  sleep 1
done

# 1. Left curly brace "{" at t = -1.0 (b06 + click Test t = -1.0)
playwright-cli eval "(() => {
  const b = [...document.querySelectorAll('.scene-btn')].find(x => x.textContent.includes('Fails Farther Out'));
  if (b) b.click();
  const p = document.getElementById('btn-play');
  if (p && p.textContent.trim() === '❚❚') p.click();
  return document.getElementById('tray-title')?.textContent;
})()"
sleep 2
playwright-cli eval "(() => {
  const btns = [...document.querySelectorAll('button')];
  const t = btns.find(x => x.textContent.includes('Test') && x.textContent.includes('1.0')) || btns.find(x => x.textContent.includes('−1.0') || x.textContent.includes('-1.0'));
  if (t) t.click();
  return t ? t.textContent : 'NOT_FOUND:' + btns.map(x => x.textContent.trim()).filter(Boolean).slice(0,25).join('|');
})()"
sleep 14
playwright-cli screenshot --filename=.playwright-cli/r18-brace-left.png

# 2. 3D Z-axis z (order) across all 4 Derivative Stack planes (b08 + Stack)
playwright-cli eval "(() => {
  const b = [...document.querySelectorAll('.scene-btn')].find(x => x.textContent.includes('Derivative View Seesaw'));
  if (b) b.click();
  document.getElementById('btn-stack')?.click();
  return document.getElementById('tray-title')?.textContent;
})()"
sleep 14
playwright-cli screenshot --filename=.playwright-cli/r18-stack-z.png

# 3. Complex Pole Terrain with clean foreground Im(z) label (b21)
playwright-cli eval "(() => {
  document.getElementById('btn-stack')?.click();
  const b = [...document.querySelectorAll('.scene-btn')].find(x => x.textContent.includes('The Convergence Wall'));
  if (b) b.click();
  return b?.textContent;
})()"
sleep 14
playwright-cli screenshot --filename=.playwright-cli/r18-complex-axes.png

playwright-cli console
