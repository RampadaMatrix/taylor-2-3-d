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

# 1. Lagrange Remainder Error Funnel on b15 (n=0..5) with Bounds active
playwright-cli eval "(() => {
  const b = [...document.querySelectorAll('.scene-btn')].find(x => x.textContent.includes('Contact Order'));
  if (b) b.click();
  const p = document.getElementById('btn-play');
  if (p && p.textContent.trim() === '❚❚') p.click();
  return document.getElementById('tray-title')?.textContent;
})()"
sleep 14
playwright-cli screenshot --filename=.playwright-cli/r20-bounds.png

# 2. Lagrange Remainder Error Funnel on b14 (P3 degree=3 — gorgeous symmetric funnel!)
playwright-cli eval "(() => {
  const b = [...document.querySelectorAll('.scene-btn')].find(x => x.textContent.includes('The Taylor Blueprint'));
  if (b) b.click();
  document.getElementById('btn-bounds')?.click();
  return document.getElementById('tray-title')?.textContent;
})()"
sleep 14
playwright-cli screenshot --filename=.playwright-cli/r20-bounds-p3.png

# 3. Physical 3D Brass Pendulum Rig on b18 cos(x)
playwright-cli eval "(() => {
  document.getElementById('btn-bounds')?.click();
  const b = [...document.querySelectorAll('.scene-btn')].find(x => x.textContent.includes('Why cos(x) Is Even'));
  if (b) b.click();
  return b?.textContent;
})()"
sleep 14
playwright-cli eval "JSON.stringify([...document.querySelectorAll('#label-layer .lbl')].map(el => ({ id: el.dataset.id, op: el.style.opacity, x: el.style.left, y: el.style.top, txt: el.textContent })))"
playwright-cli screenshot --filename=.playwright-cli/r20-pendulum.png

playwright-cli console
