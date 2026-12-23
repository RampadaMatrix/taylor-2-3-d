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

# 1. Lagrange Remainder Error Funnel (b15 auto-shows funnel + guided hint)
playwright-cli eval "(() => {
  const b = [...document.querySelectorAll('.scene-btn')].find(x => x.textContent.includes('Contact Order'));
  if (b) b.click();
  const p = document.getElementById('btn-play');
  if (p && p.textContent.trim() === '❚❚') p.click();
  return document.getElementById('tray-title')?.textContent;
})()"
sleep 14
playwright-cli screenshot --filename=.playwright-cli/r19-bounds.png

# 2. Physical 3D Brass Pendulum Rig beside cos(x) (b18)
playwright-cli eval "(() => {
  const b = [...document.querySelectorAll('.scene-btn')].find(x => x.textContent.includes('Why cos(x) Is Even'));
  if (b) b.click();
  return b?.textContent;
})()"
sleep 14
playwright-cli screenshot --filename=.playwright-cli/r19-pendulum.png

# 3. Responsive narrow-screen view (820x900) checking lab-pill stays visible cleanly
playwright-cli resize 820 900
playwright-cli eval "(() => {
  const b = [...document.querySelectorAll('.scene-btn')].find(x => x.textContent.includes('Contact Order'));
  if (b) b.click();
  return document.querySelectorAll('.lab-btn').length;
})()"
sleep 10
playwright-cli screenshot --filename=.playwright-cli/r19-mobile.png

playwright-cli console
