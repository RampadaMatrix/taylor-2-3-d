import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CAMS, COLORS, PAD_X, PAD_Z, CLOUD_BASE_Y, clamp, lerp } from './config.js';
import {
  makePadTextures, makeRocketTextures, makeHazardMastTex,
  makeTerrainDetailTex, makeCloudTex, terrainHeightAt,
} from './textures.js';

// ============================================================================
// 3. THREE.JS WORLD: SCULPTED COAST, LC-39A PAD COMPLEX & AEROSPACE ROCKET
// ============================================================================
const isSoftwareGl = ((): boolean => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
})();

const stageEl = document.getElementById('stage')!;
const renderer = new THREE.WebGLRenderer({
  antialias: !isSoftwareGl,
  powerPreference: 'high-performance',
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = !isSoftwareGl;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
stageEl.appendChild(renderer.domElement);

const maxAniso = renderer.capabilities.getMaxAnisotropy();

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xd0dde6, 0.0029);

// Procedural IBL reflection map for brushed steel, titanium nozzles & glass-coated curves
const pmremGenerator = new THREE.PMREMGenerator(renderer);
const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = envTex;
scene.environmentIntensity = 0.52;
pmremGenerator.dispose();

const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.4, 700);
camera.position.set(...CAMS.pad.pos);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = !isSoftwareGl;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI * 0.495;
controls.minDistance = 8;
controls.maxDistance = 170;
controls.target.set(...CAMS.pad.target);

// Selective high-threshold bloom on GPU only (plume core, beacon & flash bead)
let composer: EffectComposer | null = null;
let bloomPass: UnrealBloomPass | null = null;
if (!isSoftwareGl) {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.26,
    0.36,
    1.08
  );
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
}

function renderFrame(): void {
  if (composer) composer.render();
  else renderer.render(scene, camera);
}

function afterDraw(cb: () => void): number {
  const gl = renderer.getContext() as WebGL2RenderingContext | null;
  if (!gl || !gl.fenceSync) return window.setTimeout(cb, 80);
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  const poll = (): void => {
    const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
    if (status === gl.UNSIGNALED) window.setTimeout(poll, 5);
    else {
      if (sync) gl.deleteSync(sync);
      window.setTimeout(cb, 80);
    }
  };
  return window.setTimeout(poll, 5);
}

function handleResize(): void {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  if (typeof starMat !== 'undefined' && starMat.uniforms) {
    starMat.uniforms.uPixelRatio.value = renderer.getPixelRatio();
  }
  if (composer) composer.setSize(w, h);
  if (bloomPass) bloomPass.resolution.set(w, h);
}

// Balanced 3-Point Coastal Daylight Rig + Dynamic Flickering Ignition PointLight
const hemiLight = new THREE.HemisphereLight(0xc8e0f5, 0x464e44, 1.12);
scene.add(hemiLight);

const SUN_DIR = new THREE.Vector3(34, 38, 42).normalize();
const keyLight = new THREE.DirectionalLight(0xffeacc, 1.88);
keyLight.position.set(PAD_X + 34, 38, PAD_Z + 42);
keyLight.target.position.set(PAD_X, 3.5, PAD_Z);
keyLight.castShadow = !isSoftwareGl;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.left = -22;
keyLight.shadow.camera.right = 22;
keyLight.shadow.camera.top = 26;
keyLight.shadow.camera.bottom = -14;
keyLight.shadow.camera.near = 2;
keyLight.shadow.camera.far = 120;
keyLight.shadow.bias = -0.00045;
keyLight.shadow.normalBias = 0.035;
scene.add(keyLight, keyLight.target);

const rimLight = new THREE.DirectionalLight(0x8bb8e6, 0.62);
rimLight.position.set(PAD_X - 30, 26, PAD_Z - 36);
scene.add(rimLight);

const plumeLight = new THREE.PointLight(0xff9b45, 0, 42, 1.55);
plumeLight.position.set(PAD_X, 2.2, PAD_Z + 0.5);
scene.add(plumeLight);

// Unified Coastal Daylight <-> Orbital Rayleigh Limb & Deep Space Sky Dome
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false,
  uniforms: {
    uSpace: { value: 0 },
    uSunDir: { value: SUN_DIR.clone() },
  },
  vertexShader: `varying vec3 vDir; void main(){ vDir=normalize((modelMatrix*vec4(position,1.)).xyz); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `
    uniform float uSpace;
    uniform vec3 uSunDir;
    varying vec3 vDir;
    void main(){
      float h = clamp(vDir.y, 0.0, 1.0);

      // Calm coastal daylight sky (uSpace = 0)
      vec3 dayHor = vec3(0.79, 0.85, 0.89);
      vec3 dayMid = vec3(0.46, 0.63, 0.80);
      vec3 dayTop = vec3(0.24, 0.41, 0.64);
      vec3 day = mix(dayHor, dayMid, smoothstep(0.0, 0.22, h));
      day = mix(day, dayTop, smoothstep(0.18, 0.72, h));

      float sunDot = max(0.0, dot(normalize(vDir), normalize(uSunDir)));
      float mie = pow(sunDot, 8.0) * 0.16 + pow(sunDot, 220.0) * 0.50;
      day += vec3(1.0, 0.92, 0.78) * mie;

      // Observatory deep twilight sky & low subtle planetary limb (zero neon stripe behind curves!)
      vec3 orbHor   = vec3(0.135, 0.215, 0.315);
      vec3 orbLimb  = vec3(0.155, 0.265, 0.415);
      vec3 orbStrat = vec3(0.052, 0.095, 0.172);
      vec3 orbDeep  = vec3(0.022, 0.038, 0.078);
      vec3 orb = mix(orbHor, orbLimb, smoothstep(0.0, 0.032, h));
      orb = mix(orb, orbStrat, smoothstep(0.032, 0.125, h));
      orb = mix(orb, orbDeep, smoothstep(0.11, 0.30, h));
      float limbBand = exp(-pow((h - 0.026) / 0.024, 2.0));
      orb += vec3(0.10, 0.22, 0.38) * limbBand * 0.24;
      orb += vec3(1.0, 0.93, 0.80) * pow(sunDot, 280.0) * 0.18;

      vec3 c = mix(day, orb, uSpace);
      gl_FragColor = vec4(c, 1.0);
    }
  `,
});
scene.add(new THREE.Mesh(new THREE.SphereGeometry(500, 32, 24), skyMat));

// Elevation-faded Starfield synced directly to skyMat Rayleigh limb (zero cutoff seam, zero daylight leak!)
const starMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: {
    uOpacity: { value: 0 },
    uTime: { value: 0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
  },
  vertexShader: `
    attribute float aSize;
    attribute float aPhase;
    attribute vec3 aColor;
    uniform float uTime;
    uniform float uPixelRatio;
    varying float vElev;
    varying float vTwinkle;
    varying vec3 vCol;
    void main(){
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vElev = normalize(wp.xyz).y;
      vTwinkle = 0.78 + 0.22 * sin(uTime * 1.8 + aPhase);
      vCol = aColor;
      gl_Position = projectionMatrix * viewMatrix * wp;
      gl_PointSize = aSize * uPixelRatio;
    }
  `,
  fragmentShader: `
    uniform float uOpacity;
    varying float vElev;
    varying float vTwinkle;
    varying vec3 vCol;
    void main(){
      vec2 p = gl_PointCoord - 0.5;
      float d = length(p);
      float disc = smoothstep(0.5, 0.08, d);
      float limbFade = smoothstep(0.06, 0.19, vElev);
      float a = disc * limbFade * vTwinkle * uOpacity;
      if (a < 0.01) discard;
      gl_FragColor = vec4(vCol, a);
    }
  `,
});
{
  let sSeed = 31415;
  const srand = (): number => { sSeed = (sSeed * 16807) % 2147483647; return (sSeed - 1) / 2147483646; };
  const nStars = 520;
  const pos = new Float32Array(nStars * 3);
  const sizes = new Float32Array(nStars);
  const phases = new Float32Array(nStars);
  const cols = new Float32Array(nStars * 3);
  const cStar = new THREE.Color();
  for (let i = 0; i < nStars; i++) {
    const az = (srand() - 0.5) * Math.PI * 1.65;
    const el = 0.10 + Math.pow(srand(), 0.78) * 1.08;
    const r = 410;
    pos[i * 3]     = Math.sin(az) * Math.cos(el) * r;
    pos[i * 3 + 1] = Math.sin(el) * r;
    pos[i * 3 + 2] = -Math.cos(az) * Math.cos(el) * r;
    const bright = srand();
    sizes[i] = bright > 0.92 ? 2.8 + srand() * 1.1 : 1.3 + srand() * 1.25;
    phases[i] = srand() * Math.PI * 2;
    const tint = srand();
    if (tint < 0.28) cStar.setRGB(0.84, 0.91, 1.0);
    else if (tint > 0.82) cStar.setRGB(1.0, 0.94, 0.84);
    else cStar.setRGB(0.95, 0.97, 1.0);
    cols[i * 3] = cStar.r; cols[i * 3 + 1] = cStar.g; cols[i * 3 + 2] = cStar.b;
  }
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  sGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  sGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  sGeo.setAttribute('aColor', new THREE.BufferAttribute(cols, 3));
  scene.add(new THREE.Points(sGeo, starMat));
}

// Keep lightweight export stub for compatibility (atmosphere limb now lives seamlessly inside skyMat!)
const limbMat = { uniforms: { uOpacity: { value: 0 } } };

// Realistic Coastal Lagoon: Multi-Octave Waves, Schlick Fresnel, Sun Glint, Pad Reflection & Shockwave Ripples
const waterMat = new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 },
    uSpace: { value: 0 },
    uSunDir: { value: SUN_DIR.clone() },
    uPadXZ: { value: new THREE.Vector2(PAD_X, PAD_Z) },
    uIgnition: { value: 0 },
    uPlumePower: { value: 0 },
  },
  vertexShader: `varying vec3 vWp; void main(){ vec4 wp=modelMatrix*vec4(position,1.); vWp=wp.xyz; gl_Position=projectionMatrix*viewMatrix*wp; }`,
  fragmentShader: `
    uniform float uTime, uSpace, uIgnition, uPlumePower;
    uniform vec3 uSunDir;
    uniform vec2 uPadXZ;
    varying vec3 vWp;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
    float noise(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),u.x),u.y); }
    void main(){
      // Fine multi-directional coastal capillary ripples (zero wide white banding!)
      vec2 p = vWp.xz * vec2(0.28, 0.58);
      float n1 = noise(p + vec2(uTime*0.18, uTime*0.09));
      float n2 = noise(p*2.6 - vec2(uTime*0.24,-uTime*0.11));
      float n3 = noise(p*5.8 + vec2(-uTime*0.15, uTime*0.21));
      float n4 = noise(p*11.5 + vec2(uTime*0.10, -uTime*0.16));
      float r = n1*0.36 + n2*0.30 + n3*0.22 + n4*0.12;

      // Perturbed normal with subtle acoustic ignition shockwave rings
      vec2 toPad = vWp.xz - uPadXZ;
      float dPad = length(toPad);
      float ring = sin(dPad * 1.65 - uTime * 8.2) * exp(-dPad * 0.05) * uIgnition;
      vec2 grad = vec2((n2 - 0.5) * 0.12 + (n3 - 0.5) * 0.08 + (n4 - 0.5) * 0.05,
                       (n1 - 0.5) * 0.15 + (n3 - 0.5) * 0.06)
                + normalize(toPad + 0.001) * ring * 0.16;
      vec3 N = normalize(vec3(grad.x, 1.0, grad.y));
      vec3 V = normalize(cameraPosition - vWp);

      float ndv = max(0.0, dot(N, V));
      float fresnel = 0.05 + 0.95 * pow(1.0 - ndv, 3.6);

      vec3 deepWater = mix(vec3(0.075, 0.175, 0.255), vec3(0.025, 0.056, 0.102), uSpace * 0.72);
      vec3 shallowTeal = mix(vec3(0.145, 0.285, 0.345), vec3(0.065, 0.135, 0.205), uSpace * 0.62);
      vec3 skyReflDay = vec3(0.75, 0.82, 0.87);
      vec3 skyReflSpace = vec3(0.135, 0.215, 0.315);
      vec3 skyRefl = mix(skyReflDay, skyReflSpace, uSpace);

      // Subtle shallow-water gradient toward shoreline beach
      float shoreDist = max(0.0, vWp.z - uPadXZ.y);
      float shallow = exp(-shoreDist * 0.12);
      vec3 body = mix(deepWater, shallowTeal, r * 0.26 + shallow * 0.36);
      vec3 c = mix(body, skyRefl, clamp(fresnel * 0.64, 0.08, 0.72));

      // Subtle gantry/pad reflection column on calm lagoon
      float padShadow = exp(-pow((vWp.x - uPadXZ.x) / 8.0, 2.0)) * exp(-shoreDist * 0.07) * 0.24;
      c *= (1.0 - padShadow * (1.0 - uPlumePower * 0.5));

      // Crisp dual-lobe directional sun specular glint
      vec3 H = normalize(normalize(uSunDir) + V);
      float spec = pow(max(0.0, dot(N, H)), 260.0) * 1.1 + pow(max(0.0, dot(N, H)), 34.0) * 0.12;
      c += vec3(1.0, 0.93, 0.80) * spec * (1.0 - uSpace * 0.45);

      // Flickering warm exhaust shimmer across the water during ignition
      float pFalloff = exp(-pow((vWp.x - uPadXZ.x) / 14.0, 2.0)) * exp(-shoreDist / 42.0);
      float shimmer = 0.60 + 0.40 * sin(vWp.z * 0.95 - uTime * 9.5 + n2 * 6.5);
      c += vec3(1.0, 0.58, 0.22) * pFalloff * shimmer * uPlumePower * 0.55;

      // Delicate lacy surf ribbon tucked strictly at the shoreline edge
      float shoreWave = sin(vWp.x * 0.22 + uTime * 1.15) * 0.35 + (n3 - 0.5) * 0.9;
      float edgeBand = exp(-pow((shoreDist - 3.6 + shoreWave) / 0.85, 2.0));
      float lace = smoothstep(0.40, 0.78, n2 * 0.45 + n4 * 0.55) * edgeBand;
      vec3 foamCol = mix(vec3(0.84, 0.88, 0.91), vec3(0.32, 0.44, 0.56), uSpace * 0.72);
      c = mix(c, foamCol, lace * 0.48);

      // Horizon distance fog match (matches skyMat dayHor/orbHor!)
      float camDist = length(cameraPosition - vWp);
      float fogAmt = 1.0 - exp(-pow(camDist * mix(0.0029, 0.00055, uSpace), 2.0));
      vec3 fogCol = mix(vec3(0.79, 0.85, 0.89), vec3(0.135, 0.215, 0.315), uSpace);
      c = mix(c, fogCol, clamp(fogAmt, 0.0, 0.92));

      gl_FragColor = vec4(c, 1.0);
    }
  `,
});
const water = new THREE.Mesh(new THREE.PlaneGeometry(860, 260), waterMat);
water.rotation.x = -Math.PI / 2;
water.position.set(0, 0, PAD_Z + 130);
scene.add(water);

// Sculpted Coastal Barrier-Island Terrain (strictly flattened under PAD_X/PAD_Z so apron NEVER clips!)
const shore = new THREE.Group();
const terrainBumpTex = makeTerrainDetailTex(maxAniso);
const ridgeMats: THREE.MeshStandardMaterial[] = [];
{
  const segX = 160, segZ = 34;
  const tGeo = new THREE.PlaneGeometry(460, 92, segX, segZ);
  tGeo.rotateX(-Math.PI / 2);
  tGeo.translate(0, 0, PAD_Z - 36);
  const pos = tGeo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const cWetSand = new THREE.Color(0x7c7361);
  const cDrySand = new THREE.Color(0xb6a88d);
  const cGrass   = new THREE.Color(0x283a24);
  const cForest  = new THREE.Color(0x192719);
  const cPadGravel = new THREE.Color(0x7d7971);
  const tmpC = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = terrainHeightAt(x, z, PAD_X, PAD_Z);
    pos.setY(i, h);

    // Key sand vs grass strictly by shoreline distance (prevents inland dune troughs turning beige!)
    const dz = PAD_Z - z;
    const shoreWobble = Math.sin(x * 0.11) * 0.45 + Math.cos(x * 0.27) * 0.22;
    const dShore = dz + shoreWobble;
    if (dShore < 0.35) tmpC.copy(cWetSand);
    else if (dShore < 2.2) tmpC.lerpColors(cWetSand, cDrySand, clamp((dShore - 0.35) / 1.85, 0, 1));
    else if (dShore < 4.9) tmpC.lerpColors(cDrySand, cGrass, clamp((dShore - 2.2) / 2.7, 0, 1));
    else tmpC.lerpColors(cGrass, cForest, clamp((h - 0.15) / 2.4 + (dShore - 4.9) * 0.035, 0, 1));

    // Gravel engineering pad apron shoulder surrounding concrete slab
    const px = Math.abs(x - PAD_X);
    const pz = Math.abs(z - PAD_Z);
    if (px < 10.2 && pz < 8.0) {
      const blend = clamp(1 - Math.max(px - 6.6, pz - 5.1, 0) / 3.2, 0, 1);
      tmpC.lerp(cPadGravel, blend * 0.85);
    }
    cols[i * 3] = tmpC.r; cols[i * 3 + 1] = tmpC.g; cols[i * 3 + 2] = tmpC.b;
  }
  tGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  tGeo.computeVertexNormals();
  const tMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    bumpMap: terrainBumpTex,
    bumpScale: 0.14,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.22,
  });
  const terrainMesh = new THREE.Mesh(tGeo, tMat);
  terrainMesh.receiveShadow = true;
  shore.add(terrainMesh);

  // Layered atmospheric coastal headland ridges (aerial perspective gradient — zero flat gray ribbon!)
  function addHeadlandRidge(
    zOff: number,
    baseY: number,
    ampA: number,
    ampB: number,
    phase: number,
    colLow: number,
    colHigh: number
  ): void {
    const ridgeGeo = new THREE.PlaneGeometry(540, 22, 110, 4);
    const rPos = ridgeGeo.attributes.position;
    const rCol = new Float32Array(rPos.count * 3);
    const cL = new THREE.Color(colLow), cH = new THREE.Color(colHigh), ct = new THREE.Color();
    for (let i = 0; i < rPos.count; i++) {
      const x = rPos.getX(i), y = rPos.getY(i);
      const frac = clamp((y + 11) / 22, 0, 1);
      const peak = (Math.sin(x * 0.020 + phase) * 0.5 + 0.5) * ampA
                 + (Math.sin(x * 0.058 - phase * 0.7) * 0.5 + 0.5) * ampB
                 + (Math.cos(x * 0.13 + phase) * 0.5 + 0.5) * 0.95;
      rPos.setY(i, lerp(-7, peak - 2.2, frac));
      ct.lerpColors(cL, cH, Math.pow(frac, 0.78));
      rCol[i * 3] = ct.r; rCol[i * 3 + 1] = ct.g; rCol[i * 3 + 2] = ct.b;
    }
    ridgeGeo.setAttribute('color', new THREE.BufferAttribute(rCol, 3));
    ridgeGeo.computeVertexNormals();
    const rMat = new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.98, metalness: 0.0, envMapIntensity: 0.06,
    });
    const ridge = new THREE.Mesh(ridgeGeo, rMat);
    ridge.position.set(0, baseY, PAD_Z + zOff);
    shore.add(ridge);
    ridgeMats.push(rMat);
  }
  addHeadlandRidge(-68, 3.6, 5.4, 2.2, 1.4, 0x2c3c3a, 0x3b4e54);
  addHeadlandRidge(-92, 5.2, 8.2, 3.2, 3.7, 0x455864, 0x5c7280);

  // Architectural 4-Tier Organic Coastal Pines (subtle bough notches, lean & boreal spruce hues)
  function sculptBoughGeo(r: number, h: number, segs: number, notchAmp: number, seedOff: number): THREE.ConeGeometry {
    const geo = new THREE.ConeGeometry(r, h, segs, 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
      const rad = Math.hypot(vx, vz);
      if (rad > 0.02) {
        const ang = Math.atan2(vz, vx);
        const mod = 1.0 + Math.sin(ang * 3 + seedOff) * notchAmp + Math.cos(ang * 5 - seedOff * 1.4) * notchAmp * 0.55;
        pos.setX(i, vx * mod);
        pos.setZ(i, vz * mod);
        // Subtle downward coastal bough droop on skirt vertices
        if (vy < -h * 0.25) pos.setY(i, vy - Math.abs(Math.sin(ang * 3 + seedOff)) * 0.14);
      }
    }
    geo.computeVertexNormals();
    return geo;
  }

  interface TreeEntry {
    x: number;
    y: number;
    z: number;
    s: number;
    sy: number;
    h: number;
    rot: number;
    leanX: number;
    leanZ: number;
  }
  const treeList: TreeEntry[] = [];
  let tSeed = 4219;
  const trand = (): number => { tSeed = (tSeed * 16807) % 2147483647; return (tSeed - 1) / 2147483646; };
  for (let x = -180; x <= 180; x += 2.85) {
    for (let row = 0; row < 4; row++) {
      const z = PAD_Z - 2.6 - row * 4.0 - trand() * 2.8;
      // Keep engineered pad clearing & cryo tank yard unobstructed
      if (Math.abs(x - PAD_X) < 11.4 && z > PAD_Z - 11.8) continue;
      if (x > PAD_X - 18.2 && x < PAD_X - 7 && z > PAD_Z - 10.6) continue;
      if (row > 0 && trand() < 0.16) continue;
      const gx = x + (trand() - 0.5) * 2.1;
      const gy = terrainHeightAt(gx, z, PAD_X, PAD_Z);
      if (gy < 0.04) continue;
      treeList.push({
        x: gx, y: gy, z,
        s: 0.72 + trand() * 0.88,
        sy: 0.88 + trand() * 0.36,
        h: trand(),
        rot: trand() * Math.PI * 2,
        leanX: (trand() - 0.5) * 0.08,
        leanZ: (trand() - 0.5) * 0.08,
      });
    }
  }
  const nTrees = treeList.length;
  const trunkGeo = new THREE.CylinderGeometry(0.06, 0.13, 1.75, 6);
  const c1Geo = sculptBoughGeo(1.06, 1.42, 7, 0.16, 0.4);
  const c2Geo = sculptBoughGeo(0.86, 1.38, 7, 0.15, 1.7);
  const c3Geo = sculptBoughGeo(0.64, 1.28, 7, 0.14, 2.9);
  const c4Geo = sculptBoughGeo(0.40, 1.15, 6, 0.11, 4.1);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x33261d, roughness: 0.96, envMapIntensity: 0.08 });
  const needleMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.08, flatShading: true });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, nTrees);
  const tier1 = new THREE.InstancedMesh(c1Geo, needleMat, nTrees);
  const tier2 = new THREE.InstancedMesh(c2Geo, needleMat, nTrees);
  const tier3 = new THREE.InstancedMesh(c3Geo, needleMat, nTrees);
  const tier4 = new THREE.InstancedMesh(c4Geo, needleMat, nTrees);
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();

  treeList.forEach((p, i) => {
    dummy.rotation.set(p.leanX, p.rot, p.leanZ);
    dummy.scale.set(p.s, p.s * p.sy, p.s);
    dummy.position.set(p.x, p.y + 0.72 * p.s * p.sy, p.z);
    dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(p.x, p.y + 1.48 * p.s * p.sy, p.z);
    dummy.updateMatrix(); tier1.setMatrixAt(i, dummy.matrix);

    dummy.rotation.set(p.leanX, p.rot + 0.55, p.leanZ);
    dummy.position.set(p.x, p.y + 2.22 * p.s * p.sy, p.z);
    dummy.updateMatrix(); tier2.setMatrixAt(i, dummy.matrix);

    dummy.rotation.set(p.leanX, p.rot + 1.15, p.leanZ);
    dummy.position.set(p.x, p.y + 2.92 * p.s * p.sy, p.z);
    dummy.updateMatrix(); tier3.setMatrixAt(i, dummy.matrix);

    dummy.rotation.set(p.leanX, p.rot + 1.85, p.leanZ);
    dummy.position.set(p.x, p.y + 3.55 * p.s * p.sy, p.z);
    dummy.updateMatrix(); tier4.setMatrixAt(i, dummy.matrix);

    // Muted coastal boreal spruce / cypress palette with vertical crown light gradient
    const hue = 0.36 + (p.h - 0.5) * 0.085;
    const sat = 0.24 + p.h * 0.10;
    cTmp.setHSL(hue, sat, 0.12 + p.h * 0.04, THREE.SRGBColorSpace);
    tier1.setColorAt(i, cTmp);
    cTmp.setHSL(hue + 0.005, sat + 0.02, 0.155 + p.h * 0.045, THREE.SRGBColorSpace);
    tier2.setColorAt(i, cTmp);
    cTmp.setHSL(hue + 0.01, sat + 0.03, 0.195 + p.h * 0.05, THREE.SRGBColorSpace);
    tier3.setColorAt(i, cTmp);
    cTmp.setHSL(hue + 0.012, sat + 0.03, 0.235 + p.h * 0.055, THREE.SRGBColorSpace);
    tier4.setColorAt(i, cTmp);
  });
  [trunks, tier1, tier2, tier3, tier4].forEach((m) => {
    m.computeBoundingSphere();
    m.receiveShadow = true;
    shore.add(m);
  });

  // Low organic coastal dune scrub & sea-grass tufts tucked along the vegetation line
  const bushGeo = new THREE.DodecahedronGeometry(0.48, 0);
  const bPos = bushGeo.attributes.position;
  for (let i = 0; i < bPos.count; i++) {
    if (bPos.getY(i) < -0.15) bPos.setY(i, -0.18);
  }
  bushGeo.computeVertexNormals();
  const bushMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, envMapIntensity: 0.07, flatShading: true });
  interface BushEntry { x: number; y: number; z: number; sx: number; sy: number; h: number }
  const bushList: BushEntry[] = [];
  for (let x = -95; x <= 95; x += 2.2) {
    if (Math.abs(x - PAD_X) < 9.5) continue;
    if (trand() < 0.28) continue;
    const z = PAD_Z - 1.2 - trand() * 3.6;
    const y = terrainHeightAt(x, z, PAD_X, PAD_Z);
    bushList.push({ x: x + (trand() - 0.5) * 0.8, y, z, sx: 0.65 + trand() * 0.95, sy: 0.28 + trand() * 0.34, h: trand() });
  }
  const bushes = new THREE.InstancedMesh(bushGeo, bushMat, bushList.length);
  bushList.forEach((b, i) => {
    dummy.position.set(b.x, b.y + b.sy * 0.10, b.z);
    dummy.scale.set(b.sx, b.sy, b.sx * 0.88);
    dummy.rotation.set(0, b.h * 6.2, (b.h - 0.5) * 0.18);
    dummy.updateMatrix();
    bushes.setMatrixAt(i, dummy.matrix);
    cTmp.setHSL(0.28 + b.h * 0.06, 0.20, 0.16 + b.h * 0.06, THREE.SRGBColorSpace);
    bushes.setColorAt(i, cTmp);
  });
  bushes.computeBoundingSphere();
  bushes.receiveShadow = true;
  shore.add(bushes);

  // Organic Weathered Rip-Rap Shoreline Boulders armoring the banks (never clipping the pad curb!)
  const rockGeo = new THREE.IcosahedronGeometry(0.46, 1);
  const rkPos = rockGeo.attributes.position;
  for (let i = 0; i < rkPos.count; i++) {
    const vx = rkPos.getX(i), vy = rkPos.getY(i), vz = rkPos.getZ(i);
    const n = 0.80 + 0.22 * Math.sin(vx * 7.1 + vy * 5.3) + 0.14 * Math.cos(vz * 8.4 - vx * 4.2);
    rkPos.setXYZ(i, vx * n, vy * n * 0.72, vz * n);
  }
  rockGeo.computeVertexNormals();
  const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, metalness: 0.04, envMapIntensity: 0.14 });
  interface RockEntry { x: number; y: number; z: number; s: number; r: number; h: number }
  const rockList: RockEntry[] = [];
  for (let x = PAD_X - 24; x <= PAD_X + 24; x += 1.45) {
    const distPad = Math.abs(x - PAD_X);
    if (distPad < 6.85) {
      // Smaller low armor stones tucked cleanly in front of the seawall curb
      if (trand() < 0.38) continue;
      const z = PAD_Z + 5.58 + trand() * 0.48;
      rockList.push({ x: x + (trand() - 0.5) * 0.5, y: -0.10 + trand() * 0.12, z, s: 0.48 + trand() * 0.36, r: trand() * 6.2, h: trand() });
    } else {
      const z = PAD_Z + 2.6 + (trand() - 0.5) * 1.4;
      rockList.push({ x: x + (trand() - 0.5) * 0.6, y: -0.08 + trand() * 0.18, z, s: 0.62 + trand() * 0.68, r: trand() * 6.2, h: trand() });
    }
  }
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockList.length);
  rockList.forEach((rk, i) => {
    dummy.position.set(rk.x, rk.y, rk.z);
    dummy.scale.set(rk.s * 1.28, rk.s * 0.78, rk.s * 1.05);
    dummy.rotation.set(rk.r * 0.25, rk.r, rk.r * 0.18);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
    cTmp.setHSL(0.56 - rk.h * 0.18, 0.05, 0.28 + rk.h * 0.16, THREE.SRGBColorSpace);
    rocks.setColorAt(i, cTmp);
  });
  rocks.computeBoundingSphere();
  rocks.receiveShadow = true;
  rocks.castShadow = !isSoftwareGl;
  shore.add(rocks);
}
scene.add(shore);

// ============================================================================
// LC-39A INSPIRED LAUNCH COMPLEX (Pad Apron, Flame Deflector, X-Braced Gantry,
// Water-Deluge Tower, Cryo LOX/RP-1 Tanks & Striped Lightning Masts w/ Cables)
// ============================================================================
const { colorTex: padColorTex, roughTex: padRoughTex, bumpTex: padBumpTex } = makePadTextures(maxAniso);
const hazardMastTex = makeHazardMastTex(maxAniso);

const padGroup = new THREE.Group();
padGroup.position.set(PAD_X, 0, PAD_Z);
const steelMat = new THREE.MeshStandardMaterial({ color: 0x5c6975, roughness: 0.32, metalness: 0.76 });
const darkSteel = new THREE.MeshStandardMaterial({ color: 0x262e36, roughness: 0.38, metalness: 0.80 });
const whiteTankMat = new THREE.MeshStandardMaterial({ color: 0xdcd9d0, roughness: 0.40, metalness: 0.18, envMapIntensity: 0.42 });
const redArmMat = new THREE.MeshStandardMaterial({ color: 0x9c4230, roughness: 0.42, metalness: 0.16 });
const pipeMat = new THREE.MeshStandardMaterial({ color: 0xbac5cd, roughness: 0.26, metalness: 0.84 });
const concreteMat = new THREE.MeshStandardMaterial({ color: 0x9d988d, roughness: 0.92, metalness: 0.0 });
const holdArms: THREE.Group[] = [];

// Soft procedural radial contact-shadow AO texture grounding all launch-complex structures
const aoTex = ((): THREE.CanvasTexture => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  gr.addColorStop(0.0, 'rgba(10, 14, 18, 0.56)');
  gr.addColorStop(0.55, 'rgba(12, 16, 20, 0.26)');
  gr.addColorStop(1.0, 'rgba(12, 16, 20, 0.0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
function addContactAO(x: number, y: number, z: number, rx: number, rz: number, opacity = 0.65): void {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(rx, rz),
    new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, opacity, depthWrite: false })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  padGroup.add(m);
}

function addStrut(a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material, parent: THREE.Object3D): void {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  m.castShadow = !isSoftwareGl;
  parent.add(m);
}

{
  // Massive Concrete Seawall Foundation extending deep below water so corners NEVER hover!
  const subFoundation = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.85, 10.4), concreteMat);
  subFoundation.position.y = -0.22;
  subFoundation.receiveShadow = true;
  padGroup.add(subFoundation);

  // Raised Concrete Launch Apron (y = 0.04..0.52 — completely above terrainHeightAt = 0.04!)
  const apron = new THREE.Mesh(
    new THREE.BoxGeometry(12.6, 0.48, 9.8),
    new THREE.MeshStandardMaterial({
      color: 0xffffff, map: padColorTex, roughnessMap: padRoughTex,
      bumpMap: padBumpTex, bumpScale: 0.06, roughness: 1.0, metalness: 0.0,
    })
  );
  apron.position.y = 0.28;
  apron.receiveShadow = true;
  apron.castShadow = !isSoftwareGl;
  padGroup.add(apron);

  // Concrete apron retaining curb edge facing lagoon
  const curb = new THREE.Mesh(new THREE.BoxGeometry(13.0, 0.36, 0.56), concreteMat);
  curb.position.set(0, 0.06, 4.95);
  curb.receiveShadow = true;
  padGroup.add(curb);

  // Contact AO grounding decals across the deck & sand slabs
  addContactAO(0, 0.532, 0, 5.8, 4.8, 0.72);
  addContactAO(-2.45, 0.534, -1.35, 2.3, 2.3, 0.78);
  addContactAO(4.2, 0.534, -3.4, 2.9, 2.9, 0.74);
  addContactAO(-7.6, 0.295, -2.6, 3.6, 3.6, 0.65);
  addContactAO(-10.8, 0.295, -3.1, 3.0, 3.0, 0.65);

  // Recessed Flame Trench + Angled Deflector Ramp
  const trench = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.22, 3.8), darkSteel);
  trench.position.y = 0.50;
  trench.castShadow = !isSoftwareGl; trench.receiveShadow = true;
  padGroup.add(trench);

  const deflector = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 1.8), darkSteel);
  deflector.position.set(0, 0.56, -0.55);
  deflector.rotation.x = 0.36;
  padGroup.add(deflector);

  // Machined Launch Mount Pedestal & Clamps seated cleanly beneath rocket base (y = 0.72)
  const mount = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.32, 0.28, 28), steelMat);
  mount.position.y = 0.56;
  mount.castShadow = !isSoftwareGl; mount.receiveShadow = true;
  padGroup.add(mount);

  const mountFlange = new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.16, 0.07, 28), darkSteel);
  mountFlange.position.y = 0.69;
  padGroup.add(mountFlange);

  for (const s of [-1, 1]) {
    const piv = new THREE.Group();
    piv.position.set(s * 0.95, 0.76, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.20, 0.18), redArmMat);
    arm.position.set(-s * 0.28, 0, 0);
    arm.castShadow = !isSoftwareGl;
    piv.add(arm);
    piv.userData.side = s;
    padGroup.add(piv);
    holdArms.push(piv);
  }

  // Detailed Fixed Service Structure / Gantry with Real Diagonal X-Bracing & Grated Decks
  const tx = -2.45, tz = -1.35, hw = 0.48, topY = 7.25;
  const corners: Array<[number, number]> = [[-hw, -hw], [hw, -hw], [hw, hw], [-hw, hw]];
  for (const [dx, dz] of corners) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.072, topY, 8), steelMat);
    leg.position.set(tx + dx, 0.5 + topY * 0.5, tz + dz);
    leg.castShadow = !isSoftwareGl; leg.receiveShadow = true;
    padGroup.add(leg);
  }
  const deckYs = [1.4, 2.55, 3.7, 4.85, 6.0, 7.15];
  for (let bi = 0; bi < deckYs.length; bi++) {
    const y = deckYs[bi];
    const deck = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 0.16, 0.08, hw * 2 + 0.16), darkSteel);
    deck.position.set(tx, y, tz);
    deck.castShadow = !isSoftwareGl;
    padGroup.add(deck);
    if (bi > 0) {
      const y0 = deckYs[bi - 1];
      for (let f = 0; f < 4; f++) {
        const [ax, az] = corners[f];
        const [bx, bz] = corners[(f + 1) % 4];
        addStrut(new THREE.Vector3(tx + ax, y0, tz + az), new THREE.Vector3(tx + bx, y, tz + bz), 0.024, steelMat, padGroup);
        addStrut(new THREE.Vector3(tx + bx, y0, tz + bz), new THREE.Vector3(tx + ax, y, tz + az), 0.024, steelMat, padGroup);
      }
    }
  }
  // Upper swinging umbilical fuel arm pointing toward rocket
  const umbArm = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.11, 0.16), redArmMat);
  umbArm.position.set(tx + 1.12, 4.88, tz + 0.55);
  umbArm.rotation.y = -0.35;
  umbArm.castShadow = !isSoftwareGl;
  padGroup.add(umbArm);

  // Central elevator spine & HDR aviation beacon
  const core = new THREE.Mesh(new THREE.BoxGeometry(0.32, topY - 0.8, 0.32), darkSteel);
  core.position.set(tx, 0.5 + (topY - 0.8) * 0.5, tz);
  padGroup.add(core);
  const bMast = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.42, 8), darkSteel);
  bMast.position.set(tx, 7.62, tz);
  const beaconMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.42, 0.30), toneMapped: false });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), beaconMat);
  beacon.position.set(tx, 7.88, tz);
  beacon.name = 'beacon';
  padGroup.add(bMast, beacon);

  // Water-Deluge Standpipe Tower (iconic aerospace launch silhouette!)
  const wx = 4.2, wz = -3.4;
  const wTank = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 2.25, 22), whiteTankMat);
  wTank.position.set(wx, 5.2, wz);
  wTank.castShadow = !isSoftwareGl; wTank.receiveShadow = true;
  const wCap = new THREE.Mesh(new THREE.SphereGeometry(0.88, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), whiteTankMat);
  wCap.position.set(wx, 6.32, wz);
  const wBase = new THREE.Mesh(new THREE.ConeGeometry(0.88, 0.8, 20), steelMat);
  wBase.rotation.x = Math.PI; wBase.position.set(wx, 3.68, wz);
  const wCollar = new THREE.Mesh(new THREE.TorusGeometry(0.885, 0.036, 8, 28), steelMat);
  wCollar.rotation.x = Math.PI / 2; wCollar.position.set(wx, 6.26, wz);
  const wVent = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.20, 0.28, 12), darkSteel);
  wVent.position.set(wx, 7.22, wz);
  padGroup.add(wTank, wCap, wBase, wCollar, wVent);
  for (const [lx, lz] of [[-0.62, -0.62], [0.62, -0.62], [0.62, 0.62], [-0.62, 0.62]]) {
    addStrut(new THREE.Vector3(wx + lx * 1.25, 0.45, wz + lz * 1.25), new THREE.Vector3(wx + lx, 4.1, wz + lz), 0.06, steelMat, padGroup);
  }
  addStrut(new THREE.Vector3(wx, 0.45, wz), new THREE.Vector3(wx, 3.4, wz), 0.16, pipeMat, padGroup);

  // Twin Spherical Cryogenic LOX / RP-1 Tanks & Insulated Feed Pipeline
  for (const [cx, cz, r] of [[-7.6, -2.6, 1.38], [-10.8, -3.1, 1.12]]) {
    const slab = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.15, r * 1.24, 0.42, 22), concreteMat);
    slab.position.set(cx, 0.08, cz);
    slab.receiveShadow = true;
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), whiteTankMat);
    sphere.position.set(cx, r + 0.55, cz);
    sphere.castShadow = !isSoftwareGl; sphere.receiveShadow = true;
    const band = new THREE.Mesh(new THREE.TorusGeometry(r * 1.005, 0.042, 8, 28), steelMat);
    band.rotation.x = Math.PI / 2; band.position.set(cx, r + 0.55, cz);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.18, 12), darkSteel);
    cap.position.set(cx, r * 2 + 0.54, cz);
    padGroup.add(slab, sphere, band, cap);
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2 + Math.PI / 4;
      addStrut(
        new THREE.Vector3(cx + Math.cos(a) * r * 0.88, 0.24, cz + Math.sin(a) * r * 0.88),
        new THREE.Vector3(cx + Math.cos(a) * r * 0.72, r + 0.55, cz + Math.sin(a) * r * 0.72),
        0.055, steelMat, padGroup
      );
    }
  }
  addStrut(new THREE.Vector3(-7.6, 0.65, -1.8), new THREE.Vector3(-2.4, 0.65, -1.3), 0.11, pipeMat, padGroup);

  // 4 Aviation-Striped Lightning Protection Masts + Overhead Catenary Diverter Cables
  const mastMat = new THREE.MeshStandardMaterial({ map: hazardMastTex, color: 0xffffff, roughness: 0.42, metalness: 0.35 });
  const mastCoords: Array<[number, number]> = [[-5.6, -4.1], [5.6, -4.1], [5.6, 4.1], [-5.6, 4.1]];
  const mastTips: THREE.Vector3[] = [];
  for (const [lx, lz] of mastCoords) {
    const footing = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.62), concreteMat);
    footing.position.set(lx, 0.52, lz);
    footing.receiveShadow = true;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.135, 8.9, 12), mastMat);
    m.position.set(lx, 4.95, lz);
    m.castShadow = !isSoftwareGl; m.receiveShadow = true;
    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.65, 8), pipeMat);
    finial.position.set(lx, 9.72, lz);
    const tipLight = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), beaconMat);
    tipLight.position.set(lx, 9.42, lz);
    padGroup.add(footing, m, finial, tipLight);
    mastTips.push(new THREE.Vector3(lx, 9.35, lz));
  }
  // Catenary lightning diverter wires strung between mast tips
  const wireMat = new THREE.MeshStandardMaterial({ color: 0x3b444d, roughness: 0.6, metalness: 0.7 });
  for (let i = 0; i < 4; i++) {
    const p0 = mastTips[i];
    const p1 = mastTips[(i + 1) % 4];
    const mid = p0.clone().lerp(p1, 0.5);
    mid.y -= 0.42;
    const curve = new THREE.QuadraticBezierCurve3(p0, mid, p1);
    const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.016, 5, false), wireMat);
    padGroup.add(cable);
  }

  // Subtle Perimeter Halogen Floodlight Stanchions
  const floodGlowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.45, 1.32, 1.05), toneMapped: false });
  for (const [fx, fz] of [[-5.0, 4.55], [5.0, 4.55]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.4, 6), darkSteel);
    post.position.set(fx, 1.15, fz);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.12), floodGlowMat);
    head.position.set(fx, 1.85, fz - 0.05);
    head.lookAt(0, 1.2, 0);
    padGroup.add(post, head);
  }
}
scene.add(padGroup);

// ============================================================================
// VOLUMETRIC MULTI-ALTITUDE CLOUD DECK
// ============================================================================
const cloudTex = makeCloudTex();
const cloudSprites: THREE.Sprite[] = [];
{
  let seed = 77; const rand = (): number => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < 130; i++) {
    const x = -145 + rand() * 290;
    const z = PAD_Z - 64 + rand() * 90;
    const isCirrus = i >= 102;
    const y = isCirrus ? (CLOUD_BASE_Y + 13.5 + rand() * 6.5) : (CLOUD_BASE_Y + 0.4 + rand() * 14.5);
    const baseOp = isCirrus ? (0.34 + rand() * 0.22) : (0.74 + rand() * 0.20);
    const heightFrac = clamp((y - CLOUD_BASE_Y) / 18.0, 0, 1);
    const baseCol = new THREE.Color().lerpColors(new THREE.Color(0xb0c0d2), new THREE.Color(0xf6f2ea), heightFrac * 0.88);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: cloudTex, transparent: true, depthWrite: false, color: baseCol, opacity: baseOp,
    }));
    sp.position.set(x, y, z);
    const sx = isCirrus ? (42 + rand() * 34) : (26 + rand() * 28);
    const sy = isCirrus ? (4.8 + rand() * 3.8) : (9.2 + rand() * 7.8);
    sp.scale.set(sx, sy, 1);
    sp.userData = { baseOp, x, y, z, driftSpeed: 0.16 + rand() * 0.20, driftPhase: rand() * Math.PI * 2 };
    scene.add(sp);
    cloudSprites.push(sp);
  }
}

// ============================================================================
// AEROSPACE CAD-GRADE MULTI-PART HERO ROCKET
// ============================================================================
const { colorTex: rColorTex, bumpTex: rBumpTex, roughTex: rRoughTex } = makeRocketTextures(maxAniso);
const rocketBodyMat = new THREE.MeshStandardMaterial({
  color: 0xffffff, map: rColorTex, bumpMap: rBumpTex, bumpScale: 0.015,
  roughnessMap: rRoughTex, roughness: 1.0, metalness: 0.24,
  transparent: false, depthWrite: true, opacity: 1,
});
const rocketTrimMat = new THREE.MeshStandardMaterial({
  color: 0x26313c, roughness: 0.28, metalness: 0.84,
  transparent: false, depthWrite: true, opacity: 1,
});
const rocketRedMat = new THREE.MeshStandardMaterial({
  color: 0xa24432, roughness: 0.36, metalness: 0.18,
  transparent: false, depthWrite: true, opacity: 1,
});
const plumeMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.NormalBlending, side: THREE.DoubleSide,
  uniforms: {
    uTime: { value: 0 },
    uOpacity: { value: 1 },
    uDiamond: { value: 1.0 },
    uGlow: { value: 1.2 },
  },
  vertexShader: `varying vec2 vUv; varying vec3 vNormalView; void main(){ vUv=uv; vNormalView=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `
    uniform float uTime, uOpacity, uDiamond, uGlow;
    varying vec2 vUv; varying vec3 vNormalView;
    void main(){
      float y = 1.0 - vUv.y;
      float edgeSoft = pow(abs(vNormalView.z), 1.85);
      float turb = 0.86 + 0.14 * sin(vUv.x * 24.0 + uTime * 36.0 - y * 12.0);
      float diamonds = mix(0.84, 0.42 + 0.58 * pow(0.5 + 0.5 * sin(y * 28.0 - uTime * 48.0), 1.8), uDiamond);
      float core = pow(clamp(y, 0.0, 1.0), 0.72) * diamonds * turb;
      float a = smoothstep(0.0, 0.48, y) * smoothstep(1.0, 0.88, y) * edgeSoft * uOpacity;
      vec3 outerCol = vec3(0.95, 0.36, 0.09);
      vec3 midCol   = vec3(1.00, 0.66, 0.22);
      vec3 hotCol   = vec3(1.00, 0.95, 0.78);
      vec3 col = mix(outerCol, midCol, smoothstep(0.05, 0.52, core));
      col = mix(col, hotCol, smoothstep(0.52, 0.96, core)) * uGlow;
      gl_FragColor = vec4(col, clamp(a * 0.94, 0.0, 1.0));
    }
  `,
});

const rocket = new THREE.Group();
const plumePivot = new THREE.Group();
const plumeGroup = new THREE.Group();
plumePivot.position.y = -0.02;
plumePivot.add(plumeGroup);
{
  // Smooth ogive fuselage profile
  const pts = [
    new THREE.Vector2(0.002, 1.66), new THREE.Vector2(0.042, 1.54),
    new THREE.Vector2(0.095, 1.38), new THREE.Vector2(0.145, 1.20),
    new THREE.Vector2(0.164, 1.04), new THREE.Vector2(0.162, 0.18),
    new THREE.Vector2(0.186, 0.05), new THREE.Vector2(0.175, 0.02),
  ];
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), rocketBodyMat);
  body.castShadow = !isSoftwareGl; body.receiveShadow = true;
  rocket.add(body);

  // Nosecone titanium pitot probe tip
  const probe = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.014, 0.16, 10), rocketTrimMat);
  probe.position.y = 1.72;
  rocket.add(probe);

  // Brushed interstage flange collar + aft octaweb skirt
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.172, 0.172, 0.055, 28), rocketTrimMat);
  collar.position.y = 0.86;
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.182, 0.194, 0.14, 24), rocketTrimMat);
  skirt.position.y = 0.09;
  rocket.add(collar, skirt);

  // Twin vertical LOX / avionics cable raceways clear of fuselage surface (zero Z-fighting!)
  for (const s of [-1, 1]) {
    const race = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.86, 0.028), rocketTrimMat);
    race.position.set(0, 0.56, s * 0.174);
    rocket.add(race);
    // Upper grid-fin / RCS actuator pods
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.048, 0.036), rocketTrimMat);
    pod.position.set(s * 0.178, 0.98, 0);
    rocket.add(pod);
  }

  // Clustered regenerative bell nozzles inside gimbaled plumePivot
  const mainNozPts = [new THREE.Vector2(0.055, 0.06), new THREE.Vector2(0.072, -0.04), new THREE.Vector2(0.12, -0.17)];
  const mainNoz = new THREE.Mesh(new THREE.LatheGeometry(mainNozPts, 20), rocketTrimMat);
  plumePivot.add(mainNoz);
  for (const s of [-1, 1]) {
    const vPts = [new THREE.Vector2(0.026, 0.04), new THREE.Vector2(0.045, -0.11)];
    const vNoz = new THREE.Mesh(new THREE.LatheGeometry(vPts, 12), rocketTrimMat);
    vNoz.position.set(s * 0.09, 0.0, 0);
    plumePivot.add(vNoz);
  }

  // 4 Swept beveled aerodynamic fins with metallic trim
  const finS = new THREE.Shape([
    new THREE.Vector2(0, 0), new THREE.Vector2(0.30, -0.09),
    new THREE.Vector2(0.24, 0.19), new THREE.Vector2(0, 0.48),
  ]);
  const finG = new THREE.ExtrudeGeometry(finS, { depth: 0.022, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1 });
  finG.translate(0.135, 0.02, -0.011);
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(finG, rocketTrimMat);
    f.rotation.y = (i * Math.PI) / 2 + Math.PI / 4;
    f.castShadow = !isSoftwareGl;
    rocket.add(f);
  }

  // Compact dual-cone exhaust flame attached to scaled plumeGroup (nozzles stay crisp & unscaled!)
  const outerG = new THREE.ConeGeometry(0.155, 1.08, 22, 1, true);
  outerG.rotateX(Math.PI); outerG.translate(0, -0.54, 0);
  const outerPlume = new THREE.Mesh(outerG, plumeMat);
  outerPlume.position.y = -0.14;

  const innerG = new THREE.ConeGeometry(0.075, 0.64, 18, 1, true);
  innerG.rotateX(Math.PI); innerG.translate(0, -0.32, 0);
  const innerPlume = new THREE.Mesh(innerG, plumeMat);
  innerPlume.position.y = -0.13;

  plumeGroup.add(outerPlume, innerPlume);
  rocket.add(plumePivot);
  rocket.scale.setScalar(2.05);
}
scene.add(rocket);

// Subtle RCS cold-gas attitude puffs
const rcsPuffs: THREE.Sprite[] = [];
for (let i = 0; i < 6; i++) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: cloudTex, color: 0xeef5fc, transparent: true, depthWrite: false, opacity: 0,
  }));
  sp.visible = false;
  sp.userData = { side: i % 2 === 0 ? -1 : 1, phase: i * 0.19 };
  scene.add(sp);
  rcsPuffs.push(sp);
}

// Translucent Ghost "Forecast" Rocket riding the active Pₙ(t) tip
const ghostBodyMat = new THREE.MeshPhysicalMaterial({
  color: COLORS.p0, roughness: 0.32, metalness: 0.18, clearcoat: 0.65,
  transparent: true, opacity: 0.62, depthWrite: false,
});
const ghostTrimMat = new THREE.MeshStandardMaterial({
  color: 0x26313c, roughness: 0.42, metalness: 0.35,
  transparent: true, opacity: 0.52, depthWrite: false,
});
const ghostRocket = new THREE.Group();
{
  const pts = [new THREE.Vector2(0.001, 1.62), new THREE.Vector2(0.05, 1.48), new THREE.Vector2(0.12, 1.28), new THREE.Vector2(0.16, 1.05), new THREE.Vector2(0.16, 0.16), new THREE.Vector2(0.19, 0.04)];
  ghostRocket.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 20), ghostBodyMat));
  const finS = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.28, -0.08), new THREE.Vector2(0.24, 0.18), new THREE.Vector2(0, 0.44)]);
  const finG = new THREE.ExtrudeGeometry(finS, { depth: 0.024, bevelEnabled: false }); finG.translate(0.13, 0.02, -0.012);
  for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(finG, ghostTrimMat); f.rotation.y = (i * Math.PI) / 2 + Math.PI / 4; ghostRocket.add(f); }
  ghostRocket.scale.setScalar(0.88);
}
ghostRocket.visible = false;
scene.add(ghostRocket);

// Pad Deluge Steam & Advected Curved Smoke Trail
const padSteam: THREE.Sprite[] = [];
for (let i = 0; i < 22; i++) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, color: 0xf4eee6, transparent: true, depthWrite: false, opacity: 0 }));
  sp.userData = { phase: i / 22, ang: (i / 22) * Math.PI * 2 };
  scene.add(sp);
  padSteam.push(sp);
}
const smokeTrail: THREE.Sprite[] = [];
for (let i = 0; i < 52; i++) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, color: 0xe6edf4, transparent: true, depthWrite: false, opacity: 0 }));
  sp.userData = { frac: i / 51 };
  scene.add(sp);
  smokeTrail.push(sp);
}

export {
  isSoftwareGl, renderFrame, afterDraw, handleResize,
  renderer, scene, camera, controls,
  hemiLight, keyLight, rimLight, plumeLight,
  skyMat, starMat, limbMat, waterMat, ridgeMats,
  padGroup, holdArms, cloudSprites, cloudTex,
  rocket, rocketBodyMat, rocketTrimMat, rocketRedMat, plumePivot, plumeGroup, plumeMat, rcsPuffs,
  ghostRocket, ghostBodyMat, ghostTrimMat,
  padSteam, smokeTrail,
};
