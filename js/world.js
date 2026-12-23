import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CAMS, COLORS, PAD_X, PAD_Z, CLOUD_BASE_Y, clamp, lerp } from './config.js';

// ============================================================================
// 3. THREE.JS WORLD: COASTAL LAGOON, OVERCAST DECK, LAUNCHPAD & LATHE ROCKET
// ============================================================================
const stageEl = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.03;
stageEl.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xc4d3df, 0.0024);

const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.4, 700);

camera.position.set(...CAMS.pad.pos);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI * 0.495; controls.minDistance = 8; controls.maxDistance = 170;
controls.target.set(...CAMS.pad.target);

scene.add(new THREE.HemisphereLight(0xdce6f0, 0x6f7b71, 1.18));
const keyLight = new THREE.DirectionalLight(0xfaf6ee, 1.55);
keyLight.position.set(22, 34, PAD_Z + 42);
keyLight.castShadow = true; keyLight.shadow.mapSize.set(1024, 1024);
scene.add(keyLight);

// Unified Daylight -> Stratosphere Rayleigh Limb -> Quiet Deep-Space Sky Dome
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false,
  uniforms: { uSpace: { value: 0 } },
  vertexShader: `varying vec3 vDir; void main(){ vDir=normalize((modelMatrix*vec4(position,1.)).xyz); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `
    uniform float uSpace;
    varying vec3 vDir;
    void main(){
      float h = clamp(vDir.y, 0.0, 1.0);
      // Coastal daylight sky below clouds (preserved during launch!)
      vec3 hor = vec3(0.83, 0.87, 0.90);
      vec3 mid = vec3(0.57, 0.72, 0.85);
      vec3 top = vec3(0.41, 0.58, 0.74);
      vec3 day = mix(hor, mid, smoothstep(0.0, 0.24, h));
      day = mix(day, top, smoothstep(0.22, 0.72, h));

      // Scientific upper-atmosphere -> deep space gradient above the cloud deck!
      vec3 limb  = vec3(0.50, 0.69, 0.86);   // thin Rayleigh blue atmospheric limb
      vec3 strat = vec3(0.14, 0.23, 0.36);   // upper stratosphere indigo
      vec3 space = vec3(0.055, 0.088, 0.145);// quiet editorial deep space (no harsh #000)
      vec3 upper = mix(limb, strat, smoothstep(0.15, 0.28, h));
      upper = mix(upper, space, smoothstep(0.25, 0.44, h));

      // Subtle atmospheric glow band hugging the transition horizon right above clouds
      float glow = exp(-pow((h - 0.165) / 0.042, 2.0)) * uSpace * 0.24;
      vec3 c = mix(day, upper, smoothstep(0.14, 0.28, h) * uSpace);
      c += vec3(0.42, 0.68, 0.96) * glow;
      gl_FragColor = vec4(c, 1.0);
    }
  `,
});
scene.add(new THREE.Mesh(new THREE.SphereGeometry(500, 32, 24), skyMat));

// Subtle quiet starfield strictly in upper space above the cloud deck (fades in with uSpace)
const starMat = new THREE.PointsMaterial({
  color: 0xe6eef6, size: 1.85, sizeAttenuation: true,
  transparent: true, opacity: 0, depthWrite: false,
});
{
  let sSeed = 31415;
  const srand = () => { sSeed = (sSeed * 16807) % 2147483647; return (sSeed - 1) / 2147483646; };
  const nStars = 280;
  const pos = new Float32Array(nStars * 3);
  for (let i = 0; i < nStars; i++) {
    const az = (srand() - 0.5) * Math.PI * 1.15;
    const el = 0.24 + srand() * 0.62;
    const r = 380;
    pos[i * 3]     = Math.sin(az) * Math.cos(el) * r;
    pos[i * 3 + 1] = Math.sin(el) * r;
    pos[i * 3 + 2] = -Math.cos(az) * Math.cos(el) * r;
  }
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  scene.add(new THREE.Points(sGeo, starMat));
}

// Soft feathered Rayleigh atmospheric horizon limb above the clouds (gentle Earth curvature!)
const limbMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  uniforms: { uOpacity: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform float uOpacity; varying vec2 vUv;
    void main(){
      float arch = 0.5 - 0.14 * pow((vUv.x - 0.5) * 2.0, 2.0);
      float band = exp(-pow((vUv.y - arch) / 0.19, 2.0));
      float edge = smoothstep(0.0, 0.15, vUv.x) * smoothstep(1.0, 0.85, vUv.x);
      gl_FragColor = vec4(0.48, 0.72, 0.96, band * edge * uOpacity);
    }
  `,
});
const limbArc = new THREE.Mesh(new THREE.PlaneGeometry(380, 14), limbMat);
limbArc.position.set(6, CLOUD_BASE_Y + 4.0, PAD_Z - 62);
scene.add(limbArc);

// Calm Organic Rippling Foreground Lagoon ending cleanly at PAD_Z
const waterMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 } },
  vertexShader: `varying vec3 vWp; void main(){ vec4 wp=modelMatrix*vec4(position,1.); vWp=wp.xyz; gl_Position=projectionMatrix*viewMatrix*wp; }`,
  fragmentShader: `
    uniform float uTime; varying vec3 vWp;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
    float noise(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),u.x),u.y); }
    void main(){
      vec2 p = vWp.xz * vec2(0.16, 0.42);
      float r = noise(p + vec2(uTime*0.16, uTime*0.08))*0.6 + noise(p*2.6 - vec2(uTime*0.2,-uTime*0.09))*0.4;
      vec3 c = mix(vec3(0.22, 0.35, 0.46), vec3(0.50, 0.64, 0.74), r*0.44 + 0.14);
      gl_FragColor = vec4(c, 1.0);
    }
  `,
});
const water = new THREE.Mesh(new THREE.PlaneGeometry(860, 260), waterMat);
water.rotation.x = -Math.PI / 2; water.position.set(0, 0, PAD_Z + 130);
scene.add(water);

// Barrier-island treeline strictly behind lagoon at PAD_Z
const shore = new THREE.Group();
{
  const land = new THREE.Mesh(new THREE.BoxGeometry(860, 1.8, 30), new THREE.MeshBasicMaterial({ color: 0x394d3b }));
  land.position.set(0, -0.35, PAD_Z - 6); shore.add(land);
  const t1 = new THREE.MeshBasicMaterial({ color: 0x2f4132 });
  const t2 = new THREE.MeshBasicMaterial({ color: 0x3c523f });
  for (let x = -220; x <= 220; x += 3.2) {
    if (Math.abs(x - PAD_X) < 10) continue;
    const h = 1.6 + Math.abs(Math.sin(x * 0.29) * Math.cos(x * 0.13)) * 1.9;
    const lump = new THREE.Mesh(new THREE.BoxGeometry(3.6, h, 3.2), (Math.round(x) & 1) ? t1 : t2);
    lump.position.set(x, h * 0.42, PAD_Z - 1.8); shore.add(lump);
  }
}
scene.add(shore);

// Detailed Concrete Launch Pad, Lattice Gantry & 4 Lightning Masts at PAD_X
const padGroup = new THREE.Group(); padGroup.position.set(PAD_X, 0, PAD_Z);
const steelMat = new THREE.MeshStandardMaterial({ color: 0x4f5a64, roughness: 0.45, metalness: 0.62 });
const darkSteel = new THREE.MeshStandardMaterial({ color: 0x30373e, roughness: 0.5, metalness: 0.7 });
const holdArms = [];
{
  const apron = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.45, 9.6), new THREE.MeshStandardMaterial({ color: 0xd0ccc2, roughness: 0.9 }));
  apron.position.y = 0.22; apron.receiveShadow = true; padGroup.add(apron);
  const trench = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.28, 3.6), darkSteel); trench.position.y = 0.46; padGroup.add(trench);
  const mount = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.25, 0.48, 24), steelMat); mount.position.y = 0.68; padGroup.add(mount);
  for (const s of [-1, 1]) {
    const piv = new THREE.Group(); piv.position.set(s * 0.95, 0.88, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.22, 0.18), new THREE.MeshStandardMaterial({ color: 0x9e4f3d, roughness: 0.4 }));
    arm.position.set(-s * 0.28, 0, 0); piv.add(arm); piv.userData.side = s;
    padGroup.add(piv); holdArms.push(piv);
  }
  const tx = -2.25, tz = -1.25;
  for (const dx of [-0.42, 0.42]) for (const dz of [-0.42, 0.42]) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.062, 6.8, 8), steelMat); c.position.set(tx + dx, 3.65, tz + dz); padGroup.add(c);
  }
  for (let y = 1.1; y <= 6.8; y += 1.05) {
    const br = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.07, 0.95), steelMat); br.position.set(tx, y, tz); padGroup.add(br);
  }
  const bMast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.32, 8), darkSteel); bMast.position.set(tx, 7.12, tz);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), new THREE.MeshBasicMaterial({ color: 0xb84336 }));
  beacon.position.set(tx, 7.34, tz); beacon.name = 'beacon';
  padGroup.add(bMast, beacon);
  for (const [lx, lz] of [[-5.2, -3.9], [5.2, -3.9], [-5.2, 3.9], [5.2, 3.9]]) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.11, 8.6, 10), steelMat); m.position.set(lx, 4.3, lz); padGroup.add(m);
  }
}
scene.add(padGroup);

// Soft Procedural Overcast Cloud Deck (LOCKED fade at s1–s2; soft radial aperture in s3–s8)
function makeCloudTex() {
  const s = 256, c = document.createElement('canvas'); c.width = c.height = s;
  const ctx = c.getContext('2d'); const img = ctx.createImageData(s, s); const d = img.data;
  const hash = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
  const noise = (x, y) => { const ix=Math.floor(x), iy=Math.floor(y), fx=x-ix, fy=y-iy, ux=fx*fx*(3-2*fx), uy=fy*fy*(3-2*fy); return lerp(lerp(hash(ix,iy),hash(ix+1,iy),ux),lerp(hash(ix,iy+1),hash(ix+1,iy+1),ux),uy); };
  for (let py = 0; py < s; py++) for (let px = 0; px < s; px++) {
    const u = px / s, v = py / s;
    const rad = clamp(1 - Math.hypot((u - 0.5) * 1.85, (v - 0.5) * 2.05), 0, 1);
    const n = noise(u * 4.4, v * 4.4) * 0.62 + noise(u * 9.2, v * 9.2) * 0.38;
    const a = Math.pow(clamp(rad * (n * 1.25 + 0.32), 0, 1), 1.15);
    const topL = clamp(1 - v * 0.8, 0, 1);
    const r = Math.round(lerp(182, 248, topL * 0.65 + n * 0.35));
    const i = (py * s + px) * 4;
    d[i] = r; d[i+1] = Math.min(255, r + 4); d[i+2] = Math.min(255, r + 9); d[i+3] = Math.round(a * 255);
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const cloudTex = makeCloudTex();

const cloudSprites = [];
{
  let seed = 77; const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < 120; i++) {
    const x = -140 + rand() * 280;
    const z = PAD_Z - 64 + rand() * 88;
    const y = CLOUD_BASE_Y + 0.6 + rand() * 16.5;
    const baseOp = 0.72 + rand() * 0.22;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: cloudTex, transparent: true, depthWrite: false,
      color: i % 3 === 0 ? 0xe6ecf0 : i % 3 === 1 ? 0xcfd7df : 0xbec8d2,
      opacity: baseOp,
    }));
    sp.position.set(x, y, z);
    sp.scale.set(24 + rand() * 28, 8.8 + rand() * 7.5, 1);
    sp.userData = { baseOp, x, y };
    scene.add(sp);
    cloudSprites.push(sp);
  }
}

// Multi-Stage Lathe Rocket (smooth fade into overcast deck)
const rocketBodyMat = new THREE.MeshStandardMaterial({ color: 0xeeeae3, roughness: 0.34, metalness: 0.28, transparent: true, opacity: 1 });
const rocketTrimMat = new THREE.MeshStandardMaterial({ color: 0x242e38, roughness: 0.42, metalness: 0.5, transparent: true, opacity: 1 });
const rocketRedMat  = new THREE.MeshStandardMaterial({ color: 0x9e4f3d, roughness: 0.4, transparent: true, opacity: 1 });
const plumeMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { uTime: { value: 0 }, uOpacity: { value: 1 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `
    uniform float uTime, uOpacity; varying vec2 vUv;
    void main(){
      float y = 1.0 - vUv.y;
      float diamonds = 0.5 + 0.5 * sin(y * 28.0 - uTime * 48.0);
      float core = pow(clamp(y, 0.0, 1.0), 0.72) * diamonds;
      float a = smoothstep(0.0, 0.25, y) * smoothstep(1.0, 0.86, y) * uOpacity;
      gl_FragColor = vec4(mix(vec3(1.0, 0.65, 0.32), vec3(1.0, 0.97, 0.86), clamp(core*0.9,0.,1.)) * 1.35, clamp(a*0.94, 0., 1.));
    }
  `,
});

const rocket = new THREE.Group();
{
  const pts = [new THREE.Vector2(0.001,1.62),new THREE.Vector2(0.05,1.48),new THREE.Vector2(0.12,1.28),new THREE.Vector2(0.16,1.05),new THREE.Vector2(0.16,0.16),new THREE.Vector2(0.19,0.04)];
  rocket.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 28), rocketBodyMat));
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.164, 0.164, 0.18, 28), rocketRedMat); band.position.y = 0.95; rocket.add(band);
  const finS = new THREE.Shape([new THREE.Vector2(0,0),new THREE.Vector2(0.28,-0.08),new THREE.Vector2(0.24,0.18),new THREE.Vector2(0,0.44)]);
  const finG = new THREE.ExtrudeGeometry(finS, { depth: 0.024, bevelEnabled: false }); finG.translate(0.13, 0.02, -0.012);
  for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(finG, rocketTrimMat); f.rotation.y = (i*Math.PI)/2 + Math.PI/4; rocket.add(f); }
  const plumeG = new THREE.ConeGeometry(0.17, 1.65, 22, 1, true); plumeG.rotateX(Math.PI); plumeG.translate(0, -0.825, 0);
  const plume = new THREE.Mesh(plumeG, plumeMat); plume.position.y = -0.14; rocket.add(plume);
  rocket.scale.setScalar(2.05);
}
scene.add(rocket);

// Translucent Ghost "Forecast" Rocket riding the active Pₙ(t) tip (matches 2D autopilot!)
const ghostBodyMat = new THREE.MeshStandardMaterial({ color: COLORS.p0, roughness: 0.48, metalness: 0.15, transparent: true, opacity: 0.56, depthWrite: false });
const ghostTrimMat = new THREE.MeshStandardMaterial({ color: 0x26313c, roughness: 0.55, metalness: 0.25, transparent: true, opacity: 0.48, depthWrite: false });
const ghostRingMat = new THREE.MeshBasicMaterial({ color: COLORS.p0, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
const ghostRocket = new THREE.Group();
{
  const pts = [new THREE.Vector2(0.001,1.62),new THREE.Vector2(0.05,1.48),new THREE.Vector2(0.12,1.28),new THREE.Vector2(0.16,1.05),new THREE.Vector2(0.16,0.16),new THREE.Vector2(0.19,0.04)];
  ghostRocket.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 20), ghostBodyMat));
  const finS = new THREE.Shape([new THREE.Vector2(0,0),new THREE.Vector2(0.28,-0.08),new THREE.Vector2(0.24,0.18),new THREE.Vector2(0,0.44)]);
  const finG = new THREE.ExtrudeGeometry(finS, { depth: 0.024, bevelEnabled: false }); finG.translate(0.13, 0.02, -0.012);
  for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(finG, ghostTrimMat); f.rotation.y = (i*Math.PI)/2 + Math.PI/4; ghostRocket.add(f); }
  ghostRocket.scale.setScalar(1.78);
}
const ghostHalo = new THREE.Mesh(new THREE.RingGeometry(0.66, 0.82, 32), ghostRingMat);
const realHalo = new THREE.Mesh(
  new THREE.RingGeometry(0.72, 0.88, 32),
  new THREE.MeshBasicMaterial({ color: COLORS.true, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
);
ghostRocket.visible = false; ghostHalo.visible = false; realHalo.visible = false;
scene.add(ghostRocket, ghostHalo, realHalo);

// Pad Steam + Delicate Curved Smoke Trail + Crisp Blue Launch Trace Tube up to Point A
const padSteam = [];
for (let i = 0; i < 16; i++) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, transparent: true, depthWrite: false, opacity: 0 }));
  sp.userData = { phase: i / 16, ang: (i / 16) * Math.PI * 2 }; scene.add(sp); padSteam.push(sp);
}
const smokeTrail = [];
for (let i = 0; i < 44; i++) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, transparent: true, depthWrite: false, opacity: 0 }));
  sp.userData = { frac: i / 43 }; scene.add(sp); smokeTrail.push(sp);
}


export {
  renderer, scene, camera, controls,
  skyMat, starMat, limbMat, waterMat,
  padGroup, holdArms, cloudSprites,
  rocket, rocketBodyMat, rocketTrimMat, rocketRedMat, plumeMat,
  ghostRocket, ghostBodyMat, ghostTrimMat, ghostRingMat, ghostHalo, realHalo,
  padSteam, smokeTrail,
};
