// Godspeed. Plain Three.js, no build step.
// World positions are kept near zero: when the player strays far, everything is
// shifted back and (offX, offZ) records how many cells the origin has moved.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// Haze glows toward the sun, matching the sky behind it
THREE.ShaderChunk.fog_fragment = THREE.ShaderChunk.fog_fragment.replace('gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );', `
 #if ( defined( LAMBERT ) || defined( PHONG ) || defined( STANDARD ) ) && NUM_DIR_LIGHTS > 0
  vec3 fogLit = fogColor + directionalLights[ 0 ].color * .075 * pow( max( dot( -normalize( vViewPosition ), directionalLights[ 0 ].direction ), 0. ), 7. );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogLit, fogFactor );
 #else
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
 #endif`);

const $ = id => document.getElementById(id);
const V3 = THREE.Vector3, V = (x = 0, y = 0, z = 0) => new V3(x, y, z);
const { min, max, abs, sin, cos, floor, hypot, exp, PI, random } = Math;
const clamp = (x, a, b) => max(a, min(b, x)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const rnd = (a, b) => a + random() * (b - a), mod = (a, n) => ((a % n) + n) % n;
const touch = matchMedia('(pointer:coarse)').matches;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
if (touch) document.body.classList.add('touch');

/* ---------- progression ---------- */
const RANKS = ['Mortal', 'Runner', 'Blur', 'Stormborn', 'Titan', 'Demigod', 'Skybreaker', 'Sunbearer', 'Worldshaper', 'God', 'Celestial', 'Starborn', 'Cosmic', 'Eternal', 'Infinite', 'Omega'];
const GOD = 9, LAST = RANKS.length - 1;
const TOP = [90, 140, 210, 310, 450, 680, 1000, 1500, 2200, 3200, 4300, 5700, 7500, 9800, 12800, 16500]; // sprint speed, m/s
const COLORS = ['#ffe2b0', '#ffd23f', '#ff9d3c', '#8fe9ff', '#ff5a3c', '#ffb0e0', '#7dffd8', '#ffef8a', '#ff8af0', '#ffeeb8', '#8fb8ff', '#ffb347', '#c08bff', '#5dffb0', '#ff5d8f', '#ffffff'].map(c => new THREE.Color(c));
const FEATS = {
  mach: 'Break the sound barrier', water: 'Run on water', climb: 'Run up a tower', space: 'Leave the atmosphere',
  chain: 'Fly through 10 gates in a row', smash: 'Level 100 buildings', titan: 'Fell a colossus', moon: 'Shatter the moon', mach10: 'Reach Mach 10', punch: 'Throw a full power punch', sea: 'Split the sea', cloud: 'Punch a hole in the clouds', god: 'Become a god', beyond: 'Pass God', omega: 'Reach Omega', escape: 'Reach escape velocity', combo: 'Build a 100 combo', marks: 'Find every landmark', titan3: 'Fell three colossi', time: 'Break the time barrier', ages: 'Visit every age', swing: 'Ten swings without touching down', glide: 'Glide for 30 seconds', rival: 'Beat a rival', counter: 'Land ten counters', rivals: 'Beat the rival of every age'
};
const S = Object.assign({ rank: 0, xp: 0, asc: 0, smashed: 0, feats: {}, found: {}, ages: {}, rivals: {}, best: 0, titans: 0, sens: 1, quality: touch ? 'low' : 'high', sound: true }, load());
if (S.v !== 3) { if (S.rank === GOD) { const up = min(S.asc, LAST - GOD); S.rank += up; S.asc -= up; } S.v = 3; } // old ascensions become the new ranks
function load() { try { return JSON.parse(localStorage.getItem('godspeed')) || {}; } catch { return {}; } }
function save() { try { localStorage.setItem('godspeed', JSON.stringify(S)); } catch {} }
const topSpeed = () => min(24000, TOP[S.rank] * 1.12 ** S.asc * (1 + .08 * Object.keys(S.rivals).length)); // each rival beaten is worth 8% for good
const need = () => topSpeed() * 1.5 * (32 + 8 * S.rank + 22 * max(0, S.rank - GOD + 1));

/* ---------- renderer ---------- */
const low = S.quality === 'low', ultra = S.quality === 'ultra';
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: low, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = !low;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(65, 1, .5, 220000);
scene.fog = new THREE.FogExp2('#f0a070', .00028);
const sun = new THREE.DirectionalLight('#fff', 3), hemi = new THREE.HemisphereLight('#fff', '#666', 1);
scene.add(sun, sun.target, hemi);
if (!low) {
  sun.castShadow = true; sun.shadow.mapSize.set(3072, 3072); sun.shadow.bias = -.0006; sun.shadow.normalBias = 1;
  Object.assign(sun.shadow.camera, { left: -480, right: 480, top: 480, bottom: -480, near: 10, far: 2600 });
}
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .32, .5, 1);
composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom);
// Speed blur, light shafts and vignette in one pass
const lens = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, spd: { value: 0 }, sunP: { value: new THREE.Vector2() }, sunV: { value: 0 }, warp: { value: 0 }, t: { value: 0 }, wc: { value: new THREE.Color() }, sh: { value: new THREE.Vector4(.5, .5, 0, 0) }, asp: { value: 1 } },
  vertexShader: 'varying vec2 u0;void main(){u0=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec2 u0;uniform sampler2D tDiffuse;uniform float spd,sunV,warp,t,asp;uniform vec2 sunP;uniform vec3 wc;uniform vec4 sh;
  float h1(float x){return fract(sin(x*127.1)*43758.5);}
  void main(){vec2 u=u0;
   if(sh.w>.001){vec2 k=(u-sh.xy)*vec2(asp,1.);float r=length(k);float g=exp(-pow((r-sh.z)*11.,2.));u-=k/max(r,.001)*g*sh.w*.07/vec2(asp,1.);}
   vec2 d=u-.5;float l=length(d);vec3 c=texture2D(tDiffuse,u).rgb;
   if(spd>.01){float k=spd*.075*smoothstep(.13,.7,l),jt=fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.2)))*43758.5);c=vec3(0.);for(int i=0;i<8;i++){float f=(float(i)+jt)/8.;c+=vec3(texture2D(tDiffuse,.5+d*(1.-k*(f+.12))).r,texture2D(tDiffuse,.5+d*(1.-k*f)).g,texture2D(tDiffuse,.5+d*(1.-k*(f-.12))).b);}c/=8.;}
   if(sunV>.01){vec3 a=vec3(0.);float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.2)))*43758.5);for(int i=0;i<14;i++){float f=(float(i)+j)/14.;a+=clamp(texture2D(tDiffuse,mix(u,sunP,f*.85)).rgb-1.1,0.,3.)*(1.-f*.5);}c+=a/14.*sunV*.45;}
   if(warp>.01){vec2 e=d*vec2(asp,1.);float a=atan(e.y,e.x+1e-5)/6.2832+.5,rr=length(e);vec3 w=vec3(0.);
     for(int i=0;i<3;i++){float n=90.+70.*float(i),id=floor(a*n),f=fract(a*n)-.5,z=fract(h1(id+float(i)*31.)+t*(1.4+h1(id*1.7)*2.2));float s=smoothstep(.5,.0,abs(f)*(1.6+2.*(1.-z)))*smoothstep(.28,.02,abs(rr-.12-z*1.05));w+=s*step(1.-.45*warp,h1(id*3.1+float(i)))*mix(wc,vec3(1.),h1(id*5.3)*.7);}
     c+=w*warp*smoothstep(.12,.5,rr)*.85;c=mix(c,c*(.75+wc*.6),warp*.35*smoothstep(.1,.8,rr));}
   float lu=dot(c,vec3(.21,.72,.07));c=max(mix(vec3(lu),c,1.16),0.);c*=1.-.75*l*l*l;gl_FragColor=vec4(c,1.);}`
}); composer.addPass(lens); composer.addPass(new OutputPass());
let pixel = min(devicePixelRatio || 1, low ? 1.25 : ultra ? 2 : 1.5);
function resize() {
  const w = innerWidth, h = innerHeight; camera.aspect = w / h; camera.updateProjectionMatrix();
  renderer.setPixelRatio(pixel); renderer.setSize(w, h, false); composer.setPixelRatio(pixel); composer.setSize(w, h);
}
addEventListener('resize', resize); resize();

/* ---------- world generation ---------- */
const CELL = 120, HALF = low ? 18 : ultra ? 38 : 30, N = HALF * 2 + 1, SEA = -3;
let offX = 0, offZ = 0;
function hash(x, z, k = 0) {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(k + 7, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h = Math.imul(h ^ (h >>> 15), 2246822519);
  return ((h ^ (h >>> 14)) >>> 0) / 4294967296;
}
// One noise table read by both JS and the far-ground shader, so distant coastlines match.
const table = new Uint8Array(65536).map((_, i) => hash(i & 255, i >> 8, 99) * 256);
const noiseTex = new THREE.DataTexture(table, 256, 256, THREE.RedFormat); noiseTex.needsUpdate = true;
function noise(x, z) {
  const i = floor(x), j = floor(z), t = (a, b) => table[(a & 255) + (b & 255) * 256] / 255;
  let u = x - i, v = z - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  return lerp(lerp(t(i, j), t(i + 1, j), u), lerp(t(i, j + 1), t(i + 1, j + 1), u), v);
}
// Regions. 0 city, 1 neon city, 2 desert, 3 snow, 4 jungle, 5 volcanic
const REGION = ['Port City', 'Neon Reach', 'Red Mesa', 'Frostlands', 'Greenwild', 'Emberfall'];
const MARKS = [
  { n: 'Sky Needle', x: 7, z: 3, b: 0, r: 0, f: 1 }, { n: 'Great Ziggurat', x: -58, z: 22, b: 2, r: 4, f: 14 },
  { n: 'Mount Ember', x: 52, z: -58, b: 5, r: 8, f: 15 }, { n: 'Frost Crown', x: -34, z: -78, b: 3, r: 4, f: 16 },
  { n: 'Neon Spires', x: 78, z: 34, b: 1, r: 2, f: 16 }, { n: 'Temple of Echoes', x: 14, z: 84, b: 4, r: 3, f: 15 },
  { n: 'The Monolith', x: -120, z: -40, b: 2, r: 0, f: 8 }, { n: 'Last City', x: 135, z: -110, b: 1, r: 3, f: 14 },
  { n: 'Skyfall Cliffs', x: 34, z: 24, b: 2, r: 5, f: 10 }
];
// Ages you can run to. Each one remaps the regions; the far-ground shader mirrors EMAP in BI().
const ERAS = [{ n: 'Present Day', sky: 0, y: new Date().getFullYear(), c: '#ffb066' }, { n: 'Age of Dinosaurs', sky: 4, y: -66e6, c: '#7dff9a' }, { n: 'Ancient Empire', sky: 2, y: -1300, c: '#ffd23f' }, { n: 'Far Future', sky: 1, y: 3000, c: '#4fd8ff' }, { n: 'End of Time', sky: 5, y: 1e10, c: '#ff4b2b' }];
const EMAP = [[0, 1, 2, 3, 4, 5], [4, 4, 2, 4, 4, 5], [2, 4, 2, 3, 4, 5], [1, 1, 1, 3, 4, 5], [5, 5, 5, 5, 5, 5]];
let era = 0;
const markHere = m => !era || m.n === 'Mount Ember' || m.n === 'Skyfall Cliffs' || (era === 2 ? m.b > 1 : era === 3 && m.b < 2);
const biome = (x, z) => EMAP[era][biome0(x, z)];
function biome0(x, z) {
  for (const m of MARKS) if (m.b && hypot(x - m.x, z - m.z) < m.f) return m.b;
  if (x * x + z * z < 484) return 0;
  const a = noise(x / 34 + 200, z / 34 + 200), b = noise(x / 34 + 60, z / 34 + 130);
  return a > .6 ? 2 : a < .37 ? 3 : b > .6 ? 4 : b < .38 ? 1 : 0;
}
function wildH(b, x, z) { // height of a rock column; x and z in cells
  const n = noise(x / 3.4 + 7, z / 3.4 + 7), m = noise(x / 9 + 31, z / 9 + 31);
  if (b === 2) return n > .56 ? 24 + floor((n - .56) * 16) * 34 + m * 60 : 0;
  if (b === 3) { const h = max(0, m * .62 + n * .38 - .44); return h * h * 5200 + h * 260; }
  if (b === 4) return n > .66 ? (n - .6) * 420 : 0;
  return max(0, n - .55) * 260;
}
const land = (x, z) => MARKS.some(m => max(abs(x - m.x), abs(z - m.z)) <= m.f * .6) || .7 * noise(x / 13, z / 13) + .3 * noise(x / 4 + 40, z / 4 + 40)
  + .5 * exp(-(x * x + z * z) / 220) - .75 * exp(-(x * x / 150 + (z + 15) ** 2 / 50)) > .47;
const PAL = ['#efe0c4', '#d98e66', '#c9b8a0', '#7f9a9c', '#e8c9a0', '#4d6f78', '#c07f63', '#dcd6ca', '#93a7a0'].map(c => new THREE.Color(c));
const BOX = ['#c8402c', '#2d7f86', '#e3a92f', '#dcd6ca', '#355a78'].map(c => new THREE.Color(c));
const dead = new Set();
function genCell(cx, cz) {
  const c = { cx, cz, type: 'water', b: [], bio: biome(cx, cz) };
  if (!land(cx, cz)) return c;
  const r = k => hash(cx, cz, k), coast = !land(cx + 1, cz) || !land(cx - 1, cz) || !land(cx, cz + 1) || !land(cx, cz - 1);
  const core = noise(cx / 7 + 90, cz / 7 + 90) + .5 * exp(-(cx * cx + cz * cz) / 60);
  c.type = coast && r(1) < .75 ? 'dock' : r(1) < .08 ? 'park' : core > .62 ? 'tower' : 'mid';
  const add = (x, z, w, d, h, col, t, k = 0) => c.b.push({ k, i: c.b.length, x, z, w, d, h, col, t, f: 1, heat: 0, dead: dead.has(cx + ',' + cz + ',' + c.b.length) });
  const col = k => PAL[floor(r(k) * PAL.length)];
  const mk = MARKS.find(m => markHere(m) && max(abs(cx - m.x), abs(cz - m.z)) <= m.r), sub = f => { for (let k = 0; k < 4; k++) { const x = k & 1 ? .25 : -.25, z = k >> 1 ? .25 : -.25, q = f(cx + x, cz + z, k); if (q && q[0] > 7) add(x * CELL, z * CELL, q[2] || 60, q[2] || 60, q[0], PAL[0], q[3] ?? .3, q[1]); } };
  if (c.bio > 1) c.type = 'wild';
  if (mk) {
    const D = (x, z) => max(abs(x - mk.x), abs(z - mk.z)), E = (x, z) => hypot(x - mk.x, z - mk.z);
    if (mk.n === 'Sky Needle') { c.type = 'tower'; add(0, 0, 84, 84, 960, PAL[7], .45, 4); }
    else if (mk.n === 'The Monolith') add(0, 0, 70, 30, 820, PAL[5], 0, 7);
    else if (mk.b === 1) { c.type = 'tower'; const h = 860 - E(cx, cz) * 170 + 90 * r(5); add(0, 0, 74, 74, h, col(7), .35, 4); }
    else if (mk.n === 'Great Ziggurat') sub((x, z) => [(9 - floor(D(x, z) * 2)) * 62, 5, 60, 0]);
    else if (mk.n === 'Skyfall Cliffs') sub((x, z) => abs(x - mk.x + 1.3 * sin(z - mk.z)) < .5 ? [0] : [500 + 24 * floor(noise(x / 2, z / 2) * 4), { 4: 9, 5: 8 }[c.bio] || 2, 60, 0]);
    else if (mk.n === 'Temple of Echoes') sub((x, z, k) => { const d = floor(D(x, z) * 2); return d > 5 ? [(k & 1) * 70, 5, 26, .2] : [(6 - d) * 48, 5, 60, 0]; });
    else if (mk.n === 'Mount Ember') sub((x, z) => { const d = E(x, z); return d < 1.1 ? [560, 6, 60, 0] : d < 8 ? [820 * (1 - (d - 1.1) / 7.4) ** 1.35 + 34 * noise(x * 2, z * 2), 8, 60, .2] : [0]; });
    else sub((x, z, k) => { const d = E(x, z); return [d > 2.6 && d < 4 ? 380 + 420 * hash(cx, cz, k) : d < 1.2 ? 640 : wildH(3, x, z) * .4, 3, d < 4 ? 34 + 20 * hash(cx, cz, k + 4) : 60, .55]; });
    c.b.forEach(b => { if (b.dead) b.f = 0; }); return c;
  }
  if (c.type === 'wild') {
    const K = { 2: 2, 3: 3, 4: 9, 5: 8 }[c.bio];
    if (era === 2 && c.bio !== 3 && c.bio !== 5 && r(2) < .5) { // towns of sandstone, with a few pyramids
      if (r(2) < .06) for (const [w, h] of [[112, 34], [84, 62], [56, 90], [28, 118]]) add(0, 0, w, w, h, PAL[0], 0, 5);
      else for (let k = 0; k < 4; k++) if (r(k + 30) > .2) add(-26 + 52 * (k & 1), -26 + 52 * (k >> 1), 24 + 20 * r(k + 3), 24 + 20 * r(k + 7), 8 + 20 * r(k + 11), PAL[0], r(k + 19) < .3 ? .4 : 0, 5);
    } else if (era === 4 && r(2) < .16) add(-20 + 40 * r(3), -20 + 40 * r(4), 26 + 26 * r(5), 26 + 26 * r(6), 80 + 520 * r(7) ** 2, PAL[5], r(8) < .5 ? .3 : 0, r(9) < .3 ? 7 : 8);
    else if (c.bio === 4 && r(2) < .05 && era !== 1) { add(0, 0, 100, 100, 46, PAL[0], .55, 5); }
    else sub((x, z, k) => [wildH(c.bio, x, z) * (.9 + .2 * hash(cx, cz, k + 40)), K, 60, c.bio === 3 ? .4 : c.bio === 2 ? .22 : .3]);
    c.b.forEach(b => { if (b.dead) b.f = 0; }); return c;
  }
  if (c.bio === 1 && c.type !== 'dock' && c.type !== 'park') {
    c.type = 'tower';
    if (r(2) < .45) add(0, 0, 60 + 24 * r(3), 60 + 24 * r(4), (180 + 430 * r(5) ** 2) * (era === 3 ? 1.5 : 1), PAL[5], .3 + .3 * r(8), 4);
    else for (let k = 0; k < 4; k++) add(-24 + 48 * (k & 1), -24 + 48 * (k >> 1), 30 + 12 * r(k + 3), 30 + 12 * r(k + 7), 50 + r(k + 11) * 230, PAL[r(k) < .5 ? 5 : 3], r(k + 19) < .5 ? .25 : 0, 4);
  } else if (c.type === 'dock') {
    for (let k = 0; k < 4; k++) add(-24 + 48 * (k & 1), -26 + 38 * (k >> 1), 26 + 12 * r(k + 5), 12, 2.6 * (1 + floor(r(k + 9) * 4)), BOX[floor(r(k + 13) * 5)], 0);
  } else if (c.type === 'tower') {
    const boost = clamp((core - .6) * 2.2, 0, 1);
    if (r(2) < .42) add(0, 0, 54 + 24 * r(3), 54 + 24 * r(4), 110 + r(5) * 150 + boost * 260 * r(6), col(7), .3 + .3 * r(8));
    else if (r(2) < .7) for (let k = 0; k < 2; k++) add(0, -24 + 48 * k, 60 + 22 * r(k + 3), 36, 70 + r(k + 5) * 130 + boost * 120, col(k + 7), r(k + 9) < .6 ? .25 : 0);
    else for (let k = 0; k < 4; k++) add(-24 + 48 * (k & 1), -24 + 48 * (k >> 1), 28 + 12 * r(k + 3), 28 + 12 * r(k + 7), 45 + r(k + 11) * 140, col(k + 15), r(k + 19) < .4 ? .2 : 0);
  } else if (c.type === 'mid') {
    for (let k = 0; k < 4; k++) if (r(k + 30) > .1) add(-24 + 48 * (k & 1), -24 + 48 * (k >> 1), 26 + 16 * r(k + 3), 26 + 16 * r(k + 7), 14 + r(k + 11) ** 2 * 52, col(k + 15), 0);
  }
  c.b.forEach(b => { if (b.dead) b.f = 0; });
  return c;
}

/* A window of cells that wraps around the player; only cells entering it are rewritten. */
class Grid {
  constructor(n, per, geo, mat, write, shadow, kinds) {
    if (kinds) { geo = geo.clone(); this.kind = new THREE.InstancedBufferAttribute(new Float32Array(n * n * per), 1); geo.setAttribute('kind', this.kind); }
    this.n = n; this.per = per; this.write = write; this.own = new Array(n * n).fill('');
    const m = this.mesh = new THREE.InstancedMesh(geo, mat, n * n * per);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * n * per * 3).fill(1), 3);
    m.instanceMatrix.array.fill(0); m.frustumCulled = false; m.castShadow = !!shadow; m.receiveShadow = true;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.onAfterRender = () => { this.full = false; }; scene.add(m);
  }
  slot(cx, cz) { return mod(cx, this.n) * this.n + mod(cz, this.n); }
  put(i, x, y, z, sx, sy, sz, col, rot = 0) {
    const a = this.mesh.instanceMatrix.array, o = i * 16, c = cos(rot), s = sin(rot);
    a[o] = sx * c; a[o + 1] = 0; a[o + 2] = -sx * s; a[o + 5] = sy; a[o + 8] = sz * s; a[o + 9] = 0; a[o + 10] = sz * c;
    a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
    if (col) col.toArray(this.mesh.instanceColor.array, i * 3);
  }
  fill(cell) {
    const s = this.slot(cell.cx, cell.cz) * this.per, m = this.mesh;
    m.instanceMatrix.array.fill(0, s * 16, (s + this.per) * 16);
    if (this.kind) { this.kind.addUpdateRange(s, this.per); this.kind.needsUpdate = true; }
    this.write(this, cell, s, (cell.cx - offX) * CELL, (cell.cz - offZ) * CELL);
    m.instanceMatrix.addUpdateRange(s * 16, this.per * 16); m.instanceColor.addUpdateRange(s * 3, this.per * 3);
    m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; if (this.full) this.whole();
  }
  whole() { this.mesh.instanceMatrix.clearUpdateRanges(); this.mesh.instanceColor.clearUpdateRanges(); this.kind?.clearUpdateRanges(); }
  update(px, pz, force) {
    const h = this.n >> 1; let count = 0;
    for (let x = px - h; x <= px + h; x++) for (let z = pz - h; z <= pz + h; z++) {
      const s = this.slot(x, z), k = x + ',' + z;
      if (force || this.own[s] !== k) { this.own[s] = k; this.fill(getCell(x, z)); count++; }
    }
    if (count > 220) this.full = true; // stays set until drawn, so later partial updates cannot mask a full refill while hidden
    if (this.full) this.whole();
  }
}
const cells = new Array(N * N);
function getCell(cx, cz) {
  const s = mod(cx, N) * N + mod(cz, N), c = cells[s];
  return c && c.cx === cx && c.cz === cz ? c : cells[s] = genCell(cx, cz);
}
const cellAt = (x, z) => getCell(Math.round(x / CELL) + offX, Math.round(z / CELL) + offZ);

const U = { night: { value: 0 }, time: { value: 0 }, wet: { value: 0 }, grow: { value: 1e7 }, edgeC: { value: new THREE.Vector2() } };
// Cells entering the window rise out of the haze instead of popping in.
const RISE = 'float rk=1.-smoothstep(.8,.97,max(abs(instanceMatrix[3].x-edgeC.x),abs(instanceMatrix[3].z-edgeC.y))/edgeR);float gw=1.-smoothstep(growR*.55,growR+1.,distance(instanceMatrix[3].xz,edgeC));rk*=gw*(1.+.5*sin(gw*3.1416)*step(growR,1e6));float sy=max(length(instanceMatrix[1]),1e-4),ty=instanceMatrix[3].y;if(ty>-1.)transformed.y=(ty+transformed.y*sy)*rk/sy-ty/sy;';
function propMat(n, opt) {
  const m = new THREE.MeshLambertMaterial(opt);
  m.customProgramCacheKey = () => 'prop';
  m.onBeforeCompile = s => { Object.assign(s.uniforms, { edgeC: U.edgeC, growR: U.grow, edgeR: { value: (n >> 1) * CELL } }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 edgeC;uniform float edgeR,growR;').replace('#include <begin_vertex>', '#include <begin_vertex>\n' + RISE + 'transformed.xz*=step(.01,rk);'); };
  return m;
}
function boxMat(frag, opt = {}) {
  const m = new THREE.MeshLambertMaterial(opt);
  m.customProgramCacheKey = () => frag; // three keys programs on this function's source, which is the same for every caller
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { night: U.night, wet: U.wet, top: SU.top, hor: SU.hor, sunC: SU.sunC, sunD: SU.sunD, edgeC: U.edgeC, growR: U.grow, edgeR: { value: HALF * CELL } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float kind;varying float vK;varying vec3 vL,vS,vNo,vW;uniform vec2 edgeC;uniform float edgeR,growR;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvS=vec3(length(instanceMatrix[0]),length(instanceMatrix[1]),length(instanceMatrix[2]));vL=position*vS;vNo=normal;vK=kind;' + RISE + 'vL.y=(transformed.y)*vS.y;vW=(instanceMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying float vK;varying vec3 vL,vS,vNo,vW;uniform float night,wet;uniform vec3 top,hor,sunC,sunD;
      vec3 skyRef(vec3 R,float gl){vec3 c=mix(hor,top,smoothstep(0.,.6,R.y));c=mix(hor*.3,c,smoothstep(-.12,.03,R.y));return c+sunC*pow(max(dot(R,sunD),0.),gl)*3.*(1.-.6*night);}
      float h2(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
      float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}
      float fbm(vec2 p){return vn(p)*.5+vn(p*2.3+4.)*.3+vn(p*5.1+8.)*.2;}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + frag);
  };
  return m;
}
const cube = new THREE.BoxGeometry(1, 1, 1);
const cityMat = boxMat(`
  bool rock=(vK>1.5&&vK<3.5)||vK>4.5;
  if(rock){
    float side=step(abs(vNo.y),.5);vec2 q=side>.5?vec2(vL.x+vL.z,vW.y):vL.xz;float n=fbm(q*.09),m=fbm(q*vec2(.35,.9)),y=vW.y;vec3 c;
    if(vK<2.5){float b=fbm(vec2(y*.075+n*.6,3.));c=mix(vec3(.42,.13,.055),vec3(.78,.4,.19),smoothstep(.25,.7,b));c=mix(c,vec3(.86,.58,.36),smoothstep(.62,.7,vn(vec2(y*.16+n,9.)))*.6);if(side<.5)c=vec3(.75,.42,.22)*(.8+.4*n);}
    else if(vK<3.5){c=mix(vec3(.13,.18,.24),vec3(.34,.46,.56),m);float sn=side<.5?1.:smoothstep(.62,.4,n+(vL.y/vS.y)*-.45+.05);c=mix(c,vec3(.86,.93,1.),sn);totalEmissiveRadiance+=vec3(.05,.12,.18)*(1.-sn)*(.4+night);}
    else if(vK<5.5){float bl=step(.05,fract(q.x/7.+.5*floor(q.y/5.)))*step(.07,fract(q.y/5.));c=mix(vec3(.55,.4,.2),vec3(.8,.64,.36),n)*(.65+.35*bl);float gl=side*step(.9,fract(y/62.))*step(.35,fract(q.x/14.));totalEmissiveRadiance+=gl*vec3(1.,.62,.15)*(.35+1.2*night);}
    else if(vK<6.5){float l=smoothstep(.35,.65,fbm(vL.xz*.12));c=vec3(.05,.03,.03);totalEmissiveRadiance+=mix(vec3(1.6,.22,.02),vec3(3.2,1.5,.3),l);}
    else if(vK<7.5){c=vec3(.012);vec3 Vw=normalize(vW-cameraPosition);totalEmissiveRadiance+=skyRef(reflect(Vw,vNo),140.)*(.12+.8*pow(1.-abs(dot(Vw,vNo)),3.));}
    else if(vK<8.5){c=mix(vec3(.045,.035,.04),vec3(.17,.12,.11),m);float cr=smoothstep(.035,.0,abs(fbm(q*vec2(.05,.03)+vS.y)-.5));totalEmissiveRadiance+=cr*side*vec3(1.9,.4,.05)*(.5+.7*night)*smoothstep(80.,500.,y);}
    else {c=mix(vec3(.2,.19,.15),vec3(.38,.36,.28),m);c=mix(c,vec3(.14,.3,.08)*(.7+.6*n),side<.5?1.:smoothstep(.45,.62,n+vL.y/vS.y*.3));}
    diffuseColor.rgb=c*(side>.5?.72+.5*m:1.);
  } else
  if(abs(vNo.y)<.5){
    float u=abs(vNo.x)>.5?vL.z:vL.x,y=vL.y+vS.y*.5;
    if(vS.y<13.){diffuseColor.rgb*=.8+.2*step(.5,fract(u*1.2));diffuseColor.rgb*=.6+.4*step(.06,fract(y/2.6));}
    else{
      float seed=fract(vS.x*12.98+vS.z*7.23);
      vec2 g=vec2(u/(2.6+2.*seed),y/3.9),id=floor(g),f=fract(g);
      float fw=max(fwidth(g.x),fwidth(g.y));
      float x0=seed>.55?.04:.2;
      float w=step(x0,f.x)*step(f.x,1.-x0)*step(.22,f.y)*step(f.y,.86);
      float r=h2(id+floor(seed*900.)+vNo.xz*31.);
      float lit=step(1.-(.1+.42*night),r);
      float far=smoothstep(.35,1.1,fw); w=mix(w,.42,far); lit=mix(lit,.1+.42*night,far);
      vec3 glass=mix(vec3(.09,.17,.2),vec3(.3,.42,.45),r*.5+clamp(y/300.,0.,.5));
      diffuseColor.rgb=mix(diffuseColor.rgb,glass,w);
      vec3 Vw=normalize(vW-cameraPosition);vec3 tilt=(vec3(h2(id+1.7),h2(id+5.1),h2(id+9.3))-.5)*.05*(1.-far);
      vec3 Rf=reflect(Vw,normalize(vNo+tilt));float fr=.1+.9*pow(1.-abs(dot(Vw,vNo)),3.);
      diffuseColor.rgb*=1.-.6*w*fr; totalEmissiveRadiance+=w*fr*skyRef(Rf,90.)*.75*smoothstep(-10.,60.,y);
      diffuseColor.rgb*=1.-.22*(1.-far)*(1.-w)*step(.86,f.y);
      totalEmissiveRadiance+=w*lit*mix(vec3(1.,.55,.22),vec3(1.,.85,.6),h2(id.yx+3.))*(.25+.75*night)*(1.-.6*far);
      if(y<4.6){float sid=floor(u/8.),sx=abs(fract(u/8.)-.5);float sh=step(sx,.44)*step(.5,y)*step(y,3.5);vec3 sc=mix(vec3(1.,.72,.4),mix(vec3(.4,.95,.85),vec3(1.,.4,.3),step(.5,h2(vec2(sid,seed*77.)))),step(.55,h2(vec2(sid+3.,seed*91.))));
        diffuseColor.rgb*=.45;totalEmissiveRadiance+=sh*sc*(.12+.6*night)*(.6+.4*mix(step(.1,fract(u/2.)),.9,far))+step(3.6,y)*step(y,4.3)*step(sx,.4)*sc*(.2+1.1*night)*step(.35,h2(vec2(sid,seed*13.)));}
    }
    diffuseColor.rgb*=.66+.34*smoothstep(0.,45.,y);
    if(vK>3.5){float sd=fract(vS.x*7.7+vS.z*3.1);vec3 nc=sd<.33?vec3(1.,.12,.45):sd<.66?vec3(.05,.85,1.):vec3(1.,.55,.08);float hw=(abs(vNo.x)>.5?vS.z:vS.x)*.5;
      float e1=smoothstep(1.1,.5,hw-abs(u)),bd=smoothstep(.02,.0,abs(fract(y/62.+sd)-.5)-.008),sg=step(abs(abs(u)-hw*.55),1.5)*step(.3,h2(vec2(floor(y/11.),sd*50.)))*step(.15,fract(y/11.))*step(y,vS.y*.7);
      totalEmissiveRadiance+=nc*(e1+bd+sg*.8)*(.5+1.5*night);}
  } else {
    vec2 e=vS.xz*.5-abs(vL.xz); float edge=min(e.x,e.y);
    diffuseColor.rgb*=edge<1.2?1.05:.62;
    if(vS.y>13.){vec2 q=abs(vL.xz-vS.xz*.16);if(max(q.x,q.y)<3.)diffuseColor.rgb*=.6;}
  }`);
const city = new Grid(N, 8, cube, cityMat, (g, c, s, X, Z) => {
  for (const b of c.b) {
    g.kind.array[s + b.i * 2] = g.kind.array[s + b.i * 2 + 1] = b.k;
    const h = b.f <= 0 ? 0 : b.h * b.f; if (!h) { g.put(s + b.i * 2, X + b.x, .8, Z + b.z, b.w * .8, 1.6, b.d * .8, RUB); continue; }
    const j = b.f < 1 ? rnd(-1.5, 1.5) : 0, base = h * (1 - b.t);
    g.put(s + b.i * 2, X + b.x + j, base / 2, Z + b.z + j, b.w, base, b.d, b.col);
    if (b.t) g.put(s + b.i * 2 + 1, X + b.x + j, base + h * b.t / 2, Z + b.z + j, b.w * .62, h * b.t, b.d * .62, b.col);
  }
}, true, true);
const RUB = new THREE.Color('#77695c');
const ground = new Grid(N, 1, cube, boxMat(`
  if(vNo.y>.5){
    if(vK>.5){float n=fbm(vW.xz*.03),m=fbm(vW.xz*.4);
      if(vK<2.5){float rp=sin(vW.x*.5+vW.z*.22+n*9.)*.5+.5;diffuseColor.rgb=mix(vec3(.62,.34,.17),vec3(.86,.58,.33),n*.7+rp*.18+m*.12);}
      else if(vK<3.5){diffuseColor.rgb=mix(vec3(.62,.74,.86),vec3(.95,.97,1.),n*.7+m*.4);totalEmissiveRadiance+=step(.985,h2(floor(vW.xz*4.)))*.35*(1.-smoothstep(.1,.5,fwidth(vL.x)));}
      else if(vK<4.5)diffuseColor.rgb=mix(vec3(.07,.17,.045),vec3(.24,.36,.09),n*.6+m*.5);
      else {diffuseColor.rgb=vec3(.07,.055,.055)*(.6+m);float cr=smoothstep(.03,0.,abs(fbm(vW.xz*.035)-.5));totalEmissiveRadiance+=cr*vec3(1.8,.4,.05)*(.6+.6*night);}
    } else {
    vec2 a=abs(vL.xz); float e=60.-max(a.x,a.y),o=min(a.x,a.y);
    float far=smoothstep(.2,1.5,fwidth(vL.x)); vec3 base=diffuseColor.rgb;
    float t=a.x>a.y?vL.z:vL.x; vec3 Vw=normalize(vW-cameraPosition);
    float grain=h2(floor(vL.xz*3.))*.5+h2(floor(vL.xz*.7+9.))*.5;
    if(e<11.){
      vec3 c=vec3(.052,.056,.064)*(.8+.4*mix(grain,.5,far));
      float open=o<48.5?1.:0.;
      float dash=smoothstep(.22,.14,e)*open;                         // centre line
      float lane=smoothstep(.12,.06,abs(e-5.4))*step(.55,fract(t/9.))*open;
      float side=smoothstep(.1,.05,abs(e-10.2))*open;
      float zeb=step(44.5,o)*step(o,48.)*step(.5,fract(e/1.7))*step(.6,e)*step(e,10.4);
      c+=(dash*vec3(.75,.48,.08)+(lane+side*.7+zeb)*.62)*(1.-far)*(.8+.2*grain);
      diffuseColor.rgb=c;
      float fr=pow(1.-abs(Vw.y),4.);
      totalEmissiveRadiance+=skyRef(reflect(Vw,normalize(vec3((grain-.5)*.05,1.,(grain-.5)*.05))),60.)*(.03+.5*wet)*fr*(1.-far*.5);
      float lamp=length(vec2(e-9.,(fract(t/32.)-.5)*32.)); totalEmissiveRadiance+=night*vec3(.42,.23,.09)*exp(-lamp*lamp*.02);
    } else {
      float s=step(.035,fract(vL.x/3.))*step(.035,fract(vL.z/3.));
      float walk=e<16.?1.:0.;
      diffuseColor.rgb=base*mix(mix(.72,1.,s)*(.85+.3*grain),.95,far)*(walk>.5?1.12:.86);
      if(e<11.45)diffuseColor.rgb=vec3(.5);
      if(base.g>base.r)diffuseColor.rgb=walk>.5?vec3(.42,.4,.36):base*(.7+.6*grain);
      float lamp=length(vec2(e-12.,(fract(t/32.)-.5)*32.)); totalEmissiveRadiance+=night*vec3(.42,.23,.09)*exp(-lamp*lamp*.03)*.8;
    }
  }} else diffuseColor.rgb*=.5;`), (g, c, s, X, Z) => {
  if (c.type !== 'water') { g.kind.array[s] = c.type === 'wild' ? c.bio : 0; g.put(s, X, -6, Z, CELL, 12, CELL, GC[c.type]); }
}, false, true);
const GC = { dock: new THREE.Color('#8d8478'), park: new THREE.Color('#5f8a45'), tower: new THREE.Color('#a99c8a'), mid: new THREE.Color('#9a8c78'), wild: new THREE.Color('#9a8c78') };

function parts(list) { // [w,h,d,x,y,z,color]
  return mergeGeometries(list.map(([w, h, d, x, y, z, c]) => {
    const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z), k = new THREE.Color(c);
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: 24 }, () => [k.r, k.g, k.b]).flat(), 3)); return g;
  }));
}
const vmat = new THREE.MeshLambertMaterial({ vertexColors: true });
const treeGeo = mergeGeometries([new THREE.IcosahedronGeometry(2.9, 1).translate(0, 7, 0), new THREE.IcosahedronGeometry(2.1, 1).translate(1.9, 5.8, .8), new THREE.IcosahedronGeometry(2, 1).translate(-1.6, 5.6, -1.2), new THREE.CylinderGeometry(.35, .5, 5, 5).toNonIndexed().translate(0, 2.5, 0)]);
const trees = new Grid(low ? 9 : 21, 12, treeGeo, propMat(low ? 9 : 21), (g, c, s, X, Z) => {
  if (c.type === 'water' || c.type === 'dock') return;
  if (c.type === 'wild') { const n = [0, 0, 1, 8, 12, 0][c.bio]; for (let k = 0; k < n; k++) { const r = hash(c.cx, c.cz, k + 60), q = hash(c.cx, c.cz, k + 80), sx = k & 1 ? 1 : -1, sz = k & 2 ? 1 : -1, x = sx * (12 + r * 34), y = sz * (12 + q * 34), b = c.b.find(b => abs(x - b.x) < b.w / 2 && abs(y - b.z) < b.d / 2); let top = 0; if (b) { if (b.f < 1 || b.k === 5) continue; top = b.t && abs(x - b.x) < b.w * .31 && abs(y - b.z) < b.d * .31 ? b.h : b.h * (1 - b.t); if (top > 420) continue; } const z = (c.bio === 4 ? 1.5 : 1) * (.7 + r); g.put(s + k, X + x, top, Z + y, z * (c.bio === 3 ? .7 : 1), z * (c.bio === 3 ? 1.7 : 1), z * (c.bio === 3 ? .7 : 1), c.bio === 3 ? PINE : c.bio === 2 ? CACT : TREE[k % 3], r * 6); } return; }
  for (let k = 0; k < 12; k++) {
    const r = hash(c.cx, c.cz, k + 60), q = hash(c.cx, c.cz, k + 80), z = .7 + r * .8;
    const [x, y] = c.type === 'park' ? [(r - .5) * 88, (q - .5) * 88] : k & 1 ? [(k % 4 < 2 ? 1 : -1) * 47, (floor(k / 4) - 1) * 32] : [(floor(k / 4) - 1) * 32, (k % 4 < 2 ? 1 : -1) * 47];
    g.put(s + k, X + x, 0, Z + y, z, z, z, TREE[k % 3], r * 6);
  }
}, true);
const PINE = new THREE.Color('#9fc2c0'), CACT = new THREE.Color('#7d8a45'), TREE = ['#6b8f3c', '#87993b', '#4f7d4a'].map(c => new THREE.Color(c));
const R = '#c9412b', W = '#e9dfcc';
const cranes = new Grid(low ? 17 : 35, 1, parts([[3, 58, 3, -12, 29, -9, R], [3, 58, 3, 12, 29, -9, R], [3, 58, 3, -12, 29, 9, R], [3, 58, 3, 12, 29, 9, R], [27, 3, 3, 0, 34, 9, R], [27, 3, 3, 0, 34, -9, R], [7, 5, 104, 0, 60, -20, R], [3, 26, 3, 0, 75, 4, R], [2, 2, 58, 0, 74, -24, W], [9, 6, 10, 0, 65, 22, W], [1, 26, 1, 0, 46, -52, W], [11, 3, 5, 0, 32, -52, '#2d7f86']]), propMat(low ? 17 : 35, { vertexColors: true }),
  (g, c, s, X, Z) => {
    if (c.type !== 'dock' || hash(c.cx, c.cz, 50) > .6) return;
    const w = [[0, -1, 0], [-1, 0, PI / 2], [0, 1, PI], [1, 0, -PI / 2]].find(([x, z]) => !land(c.cx + x, c.cz + z));
    if (w) g.put(s, X + w[0] * 42, 0, Z + w[1] * 42, 1, 1, 1, null, w[2]);
  }, true);
const cont = []; for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) cont.push([7, 3 + 3 * ((i + j) % 3), 11, (j - 1) * 7.5, 13 + 1.5 * ((i + j) % 3), -40 + i * 12, ['#c8402c', '#2d7f86', '#e3a92f', '#dcd6ca'][(i * 3 + j) % 4]]);
const ships = new Grid(low ? 17 : 41, 1, parts([[26, 14, 120, 0, 3, 0, '#27383d'], [18, 13, 14, 0, 3.5, -66, '#27383d'], [26.4, 3, 120.4, 0, -2, 0, R], [22, 20, 12, 0, 20, 50, W], [24, 3, 6, 0, 28, 48, '#27383d'], [5, 10, 5, 0, 33, 53, R], ...cont]), propMat(low ? 17 : 41, { vertexColors: true }),
  (g, c, s, X, Z) => { if (c.type === 'water' && hash(c.cx, c.cz, 3) < .06) g.put(s, X, SEA, Z, 1, 1, 1, null, hash(c.cx, c.cz, 4) * 6.28); }, true);
// Grass in jungle and parks: each instance is a five metre patch of bent blades
const bladeG = new THREE.BufferGeometry(); { const a = [], c = []; for (let i = 0; i < (low ? 16 : 34); i++) { const x = (hash(i, 1) - .5) * 5.6, z = (hash(i, 2) - .5) * 5.6, q = hash(i, 3) * 6.28, h = .45 + hash(i, 4) * .75, w = .05 + .05 * hash(i, 5), bx = cos(q + 1.57) * h * .35, bz = sin(q + 1.57) * h * .35, X = cos(q) * w, Z = sin(q) * w; for (const [px, py, pz] of [[x - X, 0, z - Z], [x + X, 0, z + Z], [x + bx * .4 + X * .7, h * .6, z + bz * .4 + Z * .7], [x - X, 0, z - Z], [x + bx * .4 + X * .7, h * .6, z + bz * .4 + Z * .7], [x + bx * .4 - X * .7, h * .6, z + bz * .4 - Z * .7], [x + bx * .4 - X * .7, h * .6, z + bz * .4 - Z * .7], [x + bx * .4 + X * .7, h * .6, z + bz * .4 + Z * .7], [x + bx, h, z + bz]]) { a.push(px, py, pz); const k = .35 + .9 * py; c.push(k, k, k * .9); } } bladeG.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); bladeG.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); bladeG.setAttribute('normal', new THREE.Float32BufferAttribute(a.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); }
const GN = low ? 3 : ultra ? 7 : 5, GP = low ? 160 : 460, grassM = propMat(GN, { vertexColors: true, side: THREE.DoubleSide }), GRASS = ['#7fae3a', '#5f9a34', '#9bb84a', '#6fa544', '#ffd84a', '#ff7f6a'].map(c => new THREE.Color(c));
{ const base = grassM.onBeforeCompile; grassM.customProgramCacheKey = () => 'grass'; grassM.onBeforeCompile = q => { base(q); q.uniforms.gt = U.time; q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nuniform float gt;').replace('#include <project_vertex>', 'float gy=position.y*position.y*.28;transformed.x+=gy*sin(gt*2.1+instanceMatrix[3].x*.07+position.z);transformed.z+=gy*cos(gt*1.7+instanceMatrix[3].z*.06+position.x);\n#include <project_vertex>'); }; }
const grass = new Grid(GN, GP, bladeG, grassM, (g, c, s, X, Z) => {
  const wild = c.type === 'wild' && c.bio === 4; if (!wild && c.type !== 'park') return;
  for (let k = 0; k < GP; k++) { const r = hash(c.cx, c.cz, k + 300), q = hash(c.cx, c.cz, k + 900); let x = (r - .5) * (wild ? 118 : 88), z = (q - .5) * (wild ? 118 : 88), y = 0;
    if (wild) { const b = c.b.find(b => abs(x - b.x) < b.w / 2 && abs(z - b.z) < b.d / 2); if (b) { if (b.f < 1 || b.k === 5) continue; const t = b.t && abs(x - b.x) < b.w * .31 && abs(z - b.z) < b.d * .31, f = t ? .31 : .5, m = 2.6; x = clamp(x, b.x - b.w * f + m, b.x + b.w * f - m); z = clamp(z, b.z - b.d * f + m, b.z + b.d * f - m); y = t || !b.t ? b.h : b.h * (1 - b.t); if (y > 420) continue; } }
    const e = .75 + .8 * hash(c.cx, c.cz, k + 1500); g.put(s + k, X + x, y, Z + z, e, e * (wild ? 1.25 : .6), e, GRASS[q * 97 % 1 > .96 ? 4 + (k & 1) : k & 3], r * 60); }
});
// Rooftop plant and masts break up the flat skyline
const roofs = new Grid(low ? 13 : 35, 4, parts([[9, 3, 6, -5, 1.5, -4, '#8f9694'], [5, 2.4, 5, 6, 1.2, 5, '#6d7675'], [7, 1, 3, 5, .5, -6, '#a8a294'], [4, 5, 4, -6, 2.5, 7, '#7a6a58'], [.5, 20, .5, 1, 10, 1, '#d5d2c8'], [2.6, .3, .3, 1, 14, 1, '#d5d2c8'], [.9, .9, .9, 1, 20.4, 1, '#ff3a20']]), propMat(low ? 13 : 35, { vertexColors: true }),
  (g, c, s, X, Z) => { if (c.type !== 'dock') for (const b of c.b) if ((b.k === 0 || b.k === 4) && b.h > 24 && b.f > .98) { const k = min(b.w, b.d) * (b.t ? .62 : 1) / 34, q = hash(c.cx, c.cz, b.i + 70); g.put(s + b.i, X + b.x, b.h, Z + b.z, k, b.h > 120 ? 1.2 + q * 1.6 : .7, k, null, floor(q * 4) * PI / 2); } }, true);
const lampG = [[.25, 8, .25, 0, 4, 0, '#39474a'], [2.6, .2, .3, 1.2, 8, 0, '#39474a'], [1, .16, .5, 2.3, 7.85, 0, '#ffe2a8']];
const lamps = new Grid(low ? 5 : 13, 8, parts(lampG), propMat(low ? 5 : 13, { vertexColors: true }), (g, c, s, X, Z) => { if (c.type === 'water' || c.type === 'wild') return; for (let k = 0; k < 8; k++) { const a = floor(k / 4) ? 1 : -1, t = (k & 1 ? 1 : -1) * 16, x = k & 2; g.put(s + k, X + (x ? t : a * 48.3), 0, Z + (x ? a * 48.3 : t), 1, 1, 1, null, x ? -a * PI / 2 : a > 0 ? 0 : PI); } });
// Collectable sparks of divinity: one on some rooftops, one on some streets
const taken = new Set();
function orbPos(c, k, v) { const h = hash(c.cx, c.cz, 90 + k); if (c.type === 'water' ? k || h > .1 : h > .34) return null; const key = c.cx + ',' + c.cz + ',' + k; if (taken.has(key)) return null; const X = (c.cx - offX) * CELL, Z = (c.cz - offZ) * CELL, b = k ? c.b[floor(h * 97) % (c.b.length || 1)] : null; v.key = key; return b ? v.set(X + b.x, (b.f > .5 ? b.h : 0) + 7, Z + b.z) : v.set(X + 57 * (h > .17 ? 1 : 0), c.type === 'water' ? 6 : 4 + c.b.length * 0, Z + 57 * (h > .1 ? 1 : -1)); }
const orbV = V(), orbs = new Grid(low ? 13 : 25, 2, new THREE.OctahedronGeometry(1.7, 0), propMat(low ? 13 : 25, { color: '#ffd23f', emissive: '#ffb020', emissiveIntensity: 2.2 }), (g, c, s) => { for (let k = 0; k < 2; k++) { const p = orbPos(c, k, orbV); if (p) g.put(s + k, p.x, p.y, p.z, 1, 1.5, 1, null, c.cx); } });
const grids = [city, ground, grass, trees, cranes, ships, roofs, lamps, orbs], onCity = [roofs, trees, orbs, grass];
const refill = (g, c) => { if (g.own[g.slot(c.cx, c.cz)] === c.cx + ',' + c.cz) g.fill(c); };
// Distant stand-ins so landmarks show long before their cells stream in
const farMarks = MARKS.map(m => { const h = m.n === 'Mount Ember' ? new THREE.CylinderGeometry(110, 900, 780, 9) : m.n === 'Great Ziggurat' ? new THREE.CylinderGeometry(60, 700, 520, 4, 5).rotateY(PI / 4) : m.n === 'Frost Crown' ? mergeGeometries(Array.from({ length: 22 }, (_, i) => { const a = i / 22 * 6.283, h = 380 + 400 * hash(i, 5); return new THREE.BoxGeometry(48, h, 48).translate(cos(a) * (330 + 90 * hash(i, 9)), h / 2, sin(a) * (330 + 90 * hash(i, 9))); })) : m.n === 'Skyfall Cliffs' ? new THREE.BoxGeometry(1200, 520, 1200) : m.n === 'Temple of Echoes' ? new THREE.CylinderGeometry(60, 420, 270, 4).rotateY(PI / 4) : new THREE.BoxGeometry(m.r ? 210 : 74, 800, m.r ? 210 : 70), o = new THREE.Mesh(h.parameters?.height ? h.translate(0, h.parameters.height / 2, 0) : h, new THREE.MeshBasicMaterial({ fog: false })); o.userData.c = new THREE.Color( ['#8c9a98', '#3a5a78', '#b0713f', '#a9c8dc', '#8d8a5a', '#3a2622'][m.b]); o.frustumCulled = false; o.visible = false; scene.add(o); return o; }); // placed once play starts

/* ---------- sky, sea and far ground ---------- */
const SKIES = [
  { n: 'Dusk', top: '#1f6f86', hor: '#ff9a62', sun: '#ffb066', el: .27, i: 3.8, amb: 3.1, night: .45, sea: '#1b5f6b', cloud: '#ffc2a0', cv: .5 },
  { n: 'Night', top: '#07141d', hor: '#22525c', sun: '#a9d4e8', el: .6, i: 1.3, amb: 1.7, night: 1, sea: '#07262e', cloud: '#1d3b45', cv: .45 },
  { n: 'Noon', top: '#2486c9', hor: '#cfeaf0', sun: '#fff4dc', el: 1, i: 3.8, amb: 2.8, night: 0, sea: '#14828c', cloud: '#ffffff', cv: .5 },
  { n: 'Storm', top: '#243a40', hor: '#7d938f', sun: '#cfe0dc', el: .7, i: 1.4, amb: 2.8, night: .6, sea: '#23454a', cloud: '#3d5256', cv: .95 },
  { n: 'Primeval', top: '#3f8f86', hor: '#e9dc9a', sun: '#fff0b8', el: .62, i: 3.6, amb: 2.7, night: 0, sea: '#1c7a5e', cloud: '#fff2c8', cv: .6 },
  { n: 'Last light', top: '#1a0b16', hor: '#b03a1c', sun: '#ff6a3a', el: .2, i: 3, amb: 2.3, night: .8, sea: '#3a1418', cloud: '#4a1c1c', cv: .75 }
].map(s => ({ ...s, ...Object.fromEntries(['top', 'hor', 'sun', 'sea', 'cloud'].map(k => [k, new THREE.Color(s[k])])) }));
let skyI = 0; const sky = { ...SKIES[0] }; for (const k of ['top', 'hor', 'sun', 'sea', 'cloud']) sky[k] = SKIES[0][k].clone();
const sunDir = V(-.55, .2, -.8).normalize();
const SU = { top: { value: sky.top }, hor: { value: sky.hor }, sunC: { value: sky.sun }, sunD: { value: sunDir }, cloud: { value: sky.cloud }, cv: { value: .5 }, space: { value: 0 }, night: U.night, time: U.time, divine: { value: 0 }, cutD: { value: V(0, 1, 0) }, cutR: { value: 0 }, god: { value: new THREE.Color() }, tex: { value: noiseTex } };
const dome = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 24), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: SU,
  vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 d;uniform vec3 top,hor,sunC,sunD,cloud,god;uniform float cv,space,night,time,divine,cutR;uniform vec3 cutD;
  float h(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
  float h2(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}
  float fb(vec2 p){return n(p)*.5+n(p*2.1+5.)*.27+n(p*4.3+9.)*.15+n(p*9.)*.08;}
  void main(){vec3 v=normalize(d);float y=max(v.y,0.),s=max(dot(v,sunD),0.);
   vec3 c=mix(hor,top,pow(smoothstep(0.,.62,y),.65));
   c+=sunC*(pow(s,8.)*.3+pow(s,90.)*.55)*(1.-.6*night);
   vec2 p=v.xz/(y+.12);float k=fb(p*1.3+time*.006);
   float m=smoothstep(1.-cv-.08,1.-cv+.26,k)*smoothstep(.02,.22,y);
   float ca=distance(v,normalize(cutD))+.05*(k-.5);if(cutR>0.)m=m*smoothstep(cutR*.75,cutR,ca)+.5*cutR*smoothstep(.06,0.,abs(ca-cutR));
   c=mix(c,cloud*(.72+.4*fb(p*2.6+3.))+sunC*pow(s,6.)*.3,m*.8);
   vec3 g=floor(v*190.);float st=step(.9965,h(g))*smoothstep(.55,.1,length(fract(v*190.)-.5));
   c=mix(c,vec3(.004,.008,.016)+hor*exp(-y*26.),space);
   c+=st*max(space,night*night*.8*(1.-m))*1.3;
   float a=sin(atan(v.x,v.z)*7.+fb(p*.7+time*.03)*7.);
   c+=god*divine*pow(max(a,0.),3.)*smoothstep(.12,.45,y)*smoothstep(1.,.5,y)*.4*(1.-space);
   c+=sunC*smoothstep(.9991,.9995,s)*6.;
   gl_FragColor=vec4(c,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`
}));
dome.renderOrder = -10; dome.frustumCulled = false; scene.add(dome);
const FU = { off: { value: new THREE.Vector2() }, cen: { value: new THREE.Vector2() }, hw: { value: HALF + .5 }, sea: { value: sky.sea }, hor: SU.hor, top: SU.top, sunC: SU.sunC, sunD: SU.sunD, fd: { value: 0 }, night: U.night, time: U.time, tex: SU.tex, lit: { value: 1 }, cut: { value: new THREE.Vector4(0, 0, 0, 1) }, cutW: { value: new THREE.Vector2() }, ice: { value: new THREE.Vector4(0, 0, 0, 0) }, emap: { value: EMAP[0].slice() }, marks: { value: MARKS.map(m => new THREE.Vector4(m.x, m.z, m.b, m.f)) } };
// Rings that widen with distance: one giant quad loses depth precision near the camera.
const envScene = new THREE.Scene(), pmrem = new THREE.PMREMGenerator(renderer); let envRT = null, envT = 0, envKey = 9; { const m = dome.material.clone(); m.uniforms = SU; const o = new THREE.Mesh(dome.geometry, m), f = new THREE.Mesh(new THREE.CircleGeometry(900, 24).rotateX(-PI / 2).translate(0, -60, 0), new THREE.MeshBasicMaterial({ color: '#554b40' })); o.frustumCulled = false; f.renderOrder = 1; envScene.add(o, f); envScene.userData.f = f; }
function updEnv(dt) { if ((envT -= dt) > 0 || lapse.w > .01 || tun) return; const k = sky.el + sky.night * 2 + sky.hor.r * 3 + sky.hor.b * 5; if (abs(k - envKey) < .05) return; envKey = k; envT = .8; envScene.userData.f.material.color.copy(sky.hor).multiplyScalar(.35); const n = pmrem.fromScene(envScene, .02, 1, 3000); scene.environment = n.texture; envRT?.dispose(); envRT = n; }
const farGeo = new THREE.RingGeometry(0, 1, 64, 9).rotateX(-PI / 2); {
  const p = farGeo.attributes.position, R = [0, 40, 160, 600, 2000, 6000, 18000, 50000, 110000, 200000];
  for (let i = 0; i < p.count; i++) { const l = hypot(p.getX(i), p.getZ(i)), k = R[Math.round(l * 9)] / (l || 1); p.setXYZ(i, p.getX(i) * k, 0, p.getZ(i) * k); }
}
const farGround = new THREE.Mesh(farGeo, new THREE.ShaderMaterial({
  uniforms: FU,
  vertexShader: 'varying vec3 w;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}',
  fragmentShader: `precision highp float;varying vec3 w;uniform vec2 off,cen;uniform vec3 sea,hor,top,sunC,sunD;uniform float hw,fd,night,time,lit;uniform float emap[6];uniform vec4 cut,ice,marks[${MARKS.length}];uniform vec2 cutW;uniform sampler2D tex;
  float t(ivec2 p){return texelFetch(tex,p&255,0).r;}
  float n(vec2 p){ivec2 i=ivec2(floor(p));vec2 f=fract(p);f=f*f*(3.-2.*f);return mix(mix(t(i),t(i+ivec2(1,0)),f.x),mix(t(i+ivec2(0,1)),t(i+1),f.x),f.y);}
  float LD(vec2 c){for(int i=0;i<${MARKS.length};i++){vec2 d=abs(c-marks[i].xy);if(max(d.x,d.y)<=marks[i].w*.6)return 1.;}
   return .7*n(c/13.)+.3*n(c/4.+40.)+.5*exp(-dot(c,c)/220.)-.75*exp(-(c.x*c.x/150.+(c.y+15.)*(c.y+15.)/50.));}
  float B0(vec2 c){for(int i=0;i<${MARKS.length};i++)if(marks[i].z>.5&&distance(c,marks[i].xy)<marks[i].w)return marks[i].z;
   if(dot(c,c)<484.)return 0.;float a=n(c/34.+200.),b=n(c/34.+vec2(60.,130.));return a>.6?2.:a<.37?3.:b>.6?4.:b<.38?1.:0.;}
  float BI(vec2 c){return emap[int(B0(c)+.5)];}
  void main(){vec2 q=w.xz/120.+off,c=floor(q+.5);
   float L=LD(c);
   vec3 v=normalize(w-cameraPosition);float dist=length(w-cameraPosition);vec3 col;
   if(L>.47){vec2 z=abs(c-cen);if(max(z.x,z.y)<hw)discard;
     vec2 e=.5-abs(fract(q+.5)-.5);float r=1.-smoothstep(.06,.12,min(e.x,e.y));float f=smoothstep(.2,1.,fwidth(q.x));
     float b=t(ivec2(floor(q*3.)));
     col=mix(mix(vec3(.3,.25,.2),vec3(.48,.4,.33),b),vec3(.12),mix(r,.3,f))*lit*(.45+sunC*.55)+night*vec3(1.,.5,.2)*mix(r,.2,f)*.35;float B=BI(c);if(B>1.5){vec3 g=B<2.5?vec3(.7,.4,.22):B<3.5?vec3(.78,.86,.95):B<4.5?vec3(.12,.25,.07):vec3(.1,.06,.055);col=g*(.75+.5*n(q*3.))*lit*(.45+sunC*.55);}else if(B>.5)col=col*.5+vec3(.5,.08,.35)*(b*.25+night*.5*mix(r,.3,f));
   }else{
     vec2 p=w.xz;float fa=exp(-dist*.0012);
     vec2 g=vec2(n(p*.05+time*.5)-n(p*.05+vec2(1.3,0.)+time*.5),n(p*.05+9.-time*.4)-n(p*.05+vec2(9.,10.3)-time*.4))*.35+vec2(n(p*.31+time)-n(p*.31+vec2(1.,0.)+time),n(p*.27-time)-n(p*.27+vec2(0.,1.)-time))*.18;
     vec3 N=normalize(vec3(g.x*fa+.0001,1.,g.y*fa));vec3 R=reflect(v,N);float fr=.04+.96*pow(1.-max(dot(-v,N),0.),4.);
     col=mix(sea*(.35+.65*lit),mix(hor,top,smoothstep(0.,.6,abs(R.y))),fr*.75);
     col+=sunC*pow(max(dot(R,sunD),0.),180.)*2.2*(1.-.6*night);
     if(dist<2600.){vec2 k=q-c;float fo=0.;if(LD(c+vec2(1,0))>.47)fo=max(fo,1.-(.5-k.x)*7.);if(LD(c-vec2(1,0))>.47)fo=max(fo,1.-(.5+k.x)*7.);if(LD(c+vec2(0,1))>.47)fo=max(fo,1.-(.5-k.y)*7.);if(LD(c-vec2(0,1))>.47)fo=max(fo,1.-(.5+k.y)*7.);
       float wv=n(w.xz*.13+time*.4)*.5+n(w.xz*.4-time*.5)*.5;float s1=sin(fo*16.+time*1.6)*.5+.5;fo=max(fo,0.);col=mix(col,vec3(.1,.45,.44)*(.35+.65*lit),fo*.45);col=mix(col,vec3(.92,.97,.95)*(.4+.6*lit),smoothstep(.62,.8,wv+fo*fo*.45+s1*fo*.14)*fo*smoothstep(2600.,900.,dist));}
     if(ice.w>0.){float id=length(w.xz-ice.xy)+14.*(n(w.xz*.06)-.5);float im=smoothstep(ice.z,ice.z-8.,id)*ice.w;float cr=smoothstep(.05,0.,abs(n(w.xz*.09)-.5));col=mix(col,mix(vec3(.5,.74,.86),vec3(.93,.98,1.),n(w.xz*.3)*.6+cr*.5)*(.4+.6*lit),im);}
     if(cutW.x>0.){vec2 a=w.xz-cut.xy;float al=dot(a,cut.zw),ac=abs(dot(a,vec2(-cut.w,cut.z)))+4.*(n(p*.12+time)-.5),W=cutW.x*smoothstep(0.,60.,al)*smoothstep(cutW.y,cutW.y-90.,al);
       float bed=smoothstep(W,W*.8,ac)*step(.5,W),foam=smoothstep(W*.55+5.,0.,abs(ac-W))*step(.5,W);
       col=mix(col,vec3(.36,.29,.2)*(.4+.6*lit)*(.5+.5*smoothstep(W,0.,ac)),bed);col=mix(col,vec3(.9,.97,.95)*(.4+.6*lit),foam*.85);}
   }
   float d=dist*fd;col=mix(hor+sunC*pow(max(dot(v,sunD),0.),7.)*.29*(1.-.6*night),col,exp(-d*d));gl_FragColor=vec4(col,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`
}));
farGround.position.y = SEA; farGround.frustumCulled = false; scene.add(farGround);

/* ---------- cloud layer you can fly through ---------- */
const softTex = new THREE.DataTexture(table, 256, 256, THREE.RedFormat); softTex.wrapS = softTex.wrapT = THREE.RepeatWrapping; softTex.magFilter = softTex.minFilter = THREE.LinearFilter; softTex.needsUpdate = true;
const CLOUD_L = 10000, CU = { pl: { value: V() }, org: { value: new THREE.Vector2() }, tex: { value: softTex }, col: { value: sky.cloud }, hor: SU.hor, top: SU.top, sunC: SU.sunC, sunD: SU.sunD, cv: SU.cv, night: U.night, time: U.time, hp: { value: V() }, hd: { value: V(0, 1, 0) }, hr: { value: 0 } };
{
  const g = new THREE.InstancedBufferGeometry(), nC = low ? 26 : 60, per = low ? 6 : 10, a = [], b = []; g.index = new THREE.PlaneGeometry(2, 2).index; g.setAttribute('position', new THREE.PlaneGeometry(2, 2).attributes.position);
  for (let i = 0; i < nC; i++) { const x = random() * CLOUD_L, z = random() * CLOUD_L, y = rnd(1000, 1700), w = rnd(260, 620); for (let k = 0; k < per; k++) { const q = rnd(0, 6.28), d = Math.sqrt(random()), up = (1 - d) * rnd(0, .4); a.push(x, z, cos(q) * d * w, sin(q) * d * w * .7); b.push(y + up * w, w * rnd(.32, .6) * (1.15 - d * .5), random(), up); } }
  g.setAttribute('a', new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); g.setAttribute('b', new THREE.InstancedBufferAttribute(new Float32Array(b), 4)); g.instanceCount = nC * per;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: CU,
    vertexShader: `attribute vec4 a,b;uniform vec3 pl,hp,hd;uniform vec2 org;uniform float hr,time;varying vec2 q;varying float A,S,D,B;
    void main(){vec2 r=mod(a.xy+vec2(time*6.,0.)-org+5000.,10000.)-5000.;vec3 c=vec3(pl.x+r.x+a.z,b.x,pl.z+r.y+a.w);q=position.xy;S=b.z;B=b.w;
     vec3 R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),Up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
     D=length(c-cameraPosition);A=smoothstep(4900.,3300.,length(r))*smoothstep(b.y*.25,b.y*1.5,D);
     if(hr>0.){vec3 h=c-hp;float t=max(dot(h,hd),0.);A*=smoothstep(hr*.7,hr*1.3,length(h-hd*t));}
     vec3 w=c+(R*q.x+Up*q.y*.72)*b.y;gl_Position=A<.004?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader: `varying vec2 q;varying float A,S,D,B;uniform sampler2D tex;uniform vec3 col,hor,top,sunC;uniform float cv,night,time;
    void main(){float r=length(q);if(r>1.)discard;vec2 p=q*.02+S*7.;float n=texture2D(tex,p+time*.0002).r*.5+texture2D(tex,p*2.3).r*.3+texture2D(tex,p*5.1).r*.2;
     float a=smoothstep(1.,.15,r+(n-.5)*.9);float l=clamp(.45+q.y*.45+B+(n-.5)*.5,0.,1.);
     vec3 c=mix(mix(top,hor,.45)*.75,col*.7+sunC*.42,l)*(1.-.45*night);c=mix(c,hor,smoothstep(1500.,6000.,D)*.75);
     gl_FragColor=vec4(c,a*A*(.5+.5*cv));
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }`
  })); m.frustumCulled = false; m.renderOrder = 1; scene.add(m);
}

/* ---------- moon ---------- */
const moonGeo = new THREE.IcosahedronGeometry(3600, 12); {
  const p = moonGeo.attributes.position, v = V(), cr = Array.from({ length: 70 }, () => ({ d: V().randomDirection(), r: rnd(.05, .3) }));
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); let h = 1; for (const c of cr) { const a = v.angleTo(c.d) / c.r; if (a < 1.2) h += c.r * .12 * (a < 1 ? a * a - .8 : .2 * (1.2 - a) * 5); } v.multiplyScalar(3600 * h); p.setXYZ(i, v.x, v.y, v.z); }
  moonGeo.computeVertexNormals();
}
const moon = new THREE.Mesh(moonGeo, new THREE.MeshLambertMaterial({ color: '#d9cdb8', emissive: '#4d4238', fog: false }));
moon.position.y = 33000; moon.frustumCulled = false; scene.add(moon);
const shards = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: '#d9cdb8', emissive: '#a3401c', fog: false }), 160);
shards.frustumCulled = false; shards.visible = false; scene.add(shards); let shardList = null;

/* ---------- particles and effects ---------- */
class Parts {
  constructor(n, add) {
    this.n = n; this.i = 0; this.d = Array.from({ length: n }, () => ({ l: 0, m: 1, v: V(), p: V(), g: 0, s: 1, k: 0 }));
    const g = this.g = new THREE.BufferGeometry();
    this.p = new Float32Array(n * 3); this.c = new Float32Array(n * 4); this.s = new Float32Array(n);
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('col', new THREE.BufferAttribute(this.c, 4)); g.setAttribute('size', new THREE.BufferAttribute(this.s, 1));
    this.u = { h: { value: 800 } };
    const m = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: this.u,
      vertexShader: 'attribute vec4 col;attribute float size;varying vec4 c;uniform float h;void main(){vec4 p=modelViewMatrix*vec4(position,1.);c=col;c.a*=smoothstep(2.,22.,-p.z);gl_Position=projectionMatrix*p;gl_PointSize=min(size*h/max(-p.z,.1),420.);}',
      fragmentShader: `varying vec4 c;void main(){float r=length(gl_PointCoord-.5)*2.;float a=${add ? 'pow(max(1.-r,0.),2.)*2.' : 'smoothstep(1.,.2,r)'};gl_FragColor=vec4(c.rgb,c.a*a);
      #include <colorspace_fragment>
      }`
    })); m.frustumCulled = false; scene.add(m);
  }
  add(p, v, life, size, col, grow = 0, g = 0, a = 1) {
    const i = this.i = (this.i + 1) % this.n, d = this.d[i]; d.p.copy(p); d.v.copy(v); d.l = d.m = life; d.s = size; d.k = grow; d.g = g; d.a = a; col.toArray(this.c, i * 4);
  }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      const d = this.d[i]; if (d.l <= 0) { this.s[i] = 0; continue; }
      d.l -= dt; d.v.y -= d.g * dt; d.v.multiplyScalar(exp(-dt * .9)); d.p.addScaledVector(d.v, dt); d.s += d.k * dt;
      d.p.toArray(this.p, i * 3); this.s[i] = d.s; this.c[i * 4 + 3] = max(0, d.l / d.m) * d.a;
    }
    for (const k in this.g.attributes) this.g.attributes[k].needsUpdate = true;
  }
}
const sparks = new Parts(low ? 900 : 2400, true), dust = new Parts(low ? 300 : 900, false);
const C = c => new THREE.Color(c), DUST = C('#c9b299'), FIRE = C('#ff7a2a'), SPRAY = C('#d8f2ee');
const tmp2 = V(), tmp = V(), t2 = V(), t3 = V(), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion();
function burst(sys, p, n, sp, life, size, col, grow, g, a) { if (low) n *= .5; for (let i = 0; i < n; i++) sys.add(tmp.copy(p).add(t2.randomDirection().multiplyScalar(size * .5)), t2.randomDirection().multiplyScalar(sp * rnd(.3, 1)), life * rnd(.6, 1.2), size * rnd(.6, 1.3), col, grow, g, a); }
const glow = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
const ringGeo = new THREE.RingGeometry(.86, 1, 64), sph = new THREE.SphereGeometry(1, 32, 20), fx = [];
function addFx(mesh, life, upd) { scene.add(mesh); fx.push({ mesh, life, t: 0, upd }); }
function killFx(f) { scene.remove(f.mesh); f.mesh.material.dispose(); if (f.own) f.mesh.geometry.dispose(); }
function wave(p, r, life, col, dir) {
  const m = new THREE.Mesh(ringGeo, glow(col)); m.position.copy(p); m.quaternion.setFromUnitVectors(V(0, 0, 1), dir || V(0, 1, 0));
  addFx(m, life, (f, k) => { m.scale.setScalar(max(.01, r * (1 - (1 - k) ** 3))); m.material.opacity = (1 - k) * .9; });
}
function ball(p, r, life, col) { const m = new THREE.Mesh(sph, glow(col)); m.position.copy(p); addFx(m, life, (f, k) => { m.scale.setScalar(max(.01, r * k ** .4)); m.material.opacity = (1 - k) ** 2 * .3; }); }
function bolt(a, b, col, w = 1.2) {
  const pts = [], n = 14, L = a.distanceTo(b); for (let i = 0; i <= n; i++) pts.push(a.clone().lerp(b, i / n).add(V().randomDirection().multiplyScalar(i % n ? L * .035 : 0)));
  const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0), 40, w, 4), glow(col));
  addFx(m, .32, (f, k) => { m.material.opacity = (1 - k) * (random() > .3 ? 1 : .3); }); fx.at(-1).own = true;
}
// Rubble cubes
const DN = low ? 160 : 420, debris = new THREE.InstancedMesh(cube, new THREE.MeshLambertMaterial(), DN), deb = Array.from({ length: DN }, () => ({ l: 0, p: V(), v: V(), r: new THREE.Euler(), s: 1 }));
debris.frustumCulled = false; debris.castShadow = true; debris.setColorAt(0, DUST); scene.add(debris); let debI = 0;
function rubble(p, n, s, v, col) { for (let i = 0; i < n; i++) { const k = debI = (debI + 1) % DN, d = deb[k]; d.l = rnd(2, 4.5); d.s = s * rnd(.4, 1.3); d.p.copy(p).add(t2.randomDirection().multiplyScalar(s * 3)); d.v.randomDirection().multiplyScalar(rnd(10, 45)).add(v); d.v.y = abs(d.v.y) + 8; debris.setColorAt(k, col); } debris.instanceColor.needsUpdate = true; }

/* ---------- sound ---------- */
let ac, master, wind, windF, drone;
function initAudio() {
  if (ac) { ac.resume(); return; }
  try {
    ac = new AudioContext(); master = ac.createGain(); master.gain.value = S.sound ? .5 : 0; master.connect(ac.destination);
    const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = random() * 2 - 1; ac.noise = buf;
    const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; windF = ac.createBiquadFilter(); windF.type = 'bandpass'; windF.Q.value = .6; wind = ac.createGain(); wind.gain.value = 0; s.connect(windF).connect(wind).connect(master); s.start();
    drone = ac.createGain(); drone.gain.value = 0; drone.connect(master);
    [55, 82.4, 110, 164.8].forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = i & 1 ? 'triangle' : 'sine'; o.frequency.value = f; o.detune.value = i * 4; g.gain.value = .25; o.connect(g).connect(drone); o.start(); });
  } catch { ac = null; }
}
function boom(f = 90, dur = .8, vol = .8, hiss = 700) {
  if (!ac) return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(22, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g).connect(master); o.start(t); o.stop(t + dur);
  const n = ac.createBufferSource(), l = ac.createBiquadFilter(), h = ac.createGain(); n.buffer = ac.noise; l.type = 'lowpass'; l.frequency.setValueAtTime(hiss * 4, t); l.frequency.exponentialRampToValueAtTime(80, t + dur); h.gain.setValueAtTime(vol * .6, t); h.gain.exponentialRampToValueAtTime(.001, t + dur); n.connect(l).connect(h).connect(master); n.start(t, random()); n.stop(t + dur);
}
function tone(f, dur = .3, vol = .2, type = 'triangle', to = f) { if (!ac) return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g).connect(master); o.start(t); o.stop(t + dur); }
const SCALE = [220, 261.6, 293.7, 329.6, 392, 440, 523.3, 587.3]; let beat = 0, beatN = 0;

/* ---------- hero ---------- */
const hero = new THREE.Group(), body = new THREE.Group(); hero.add(body); scene.add(hero);
const suit = new THREE.MeshStandardMaterial({ color: '#1b3f4a', metalness: .35, roughness: .36 }), trim = new THREE.MeshStandardMaterial({ color: '#ffd23f', emissive: '#ffd23f', emissiveIntensity: .4, metalness: .85, roughness: .24 }), skin = new THREE.MeshStandardMaterial({ color: '#a8693f', roughness: .55 });
const cap = (r, l, m, x, y, z, par = body) => { const o = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 6, 16), m); o.position.set(x, y, z); o.castShadow = true; par.add(o); return o; };
// Muscle: every entry swells with rank. k is how much, dx how far it moves outward, from is the build at which it appears
const bulk = [], grows = (o, k, ky = k * .2, dx = 0, from = -1) => { bulk.push({ o, k, ky, dx, from, s: o.scale.clone(), x: o.position.x }); return o; };
const lump = (m, x, y, z, a, b, c, par = body) => { const o = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), m); o.position.set(x, y, z); o.scale.set(a, b, c); o.castShadow = true; par.add(o); return o; };
const torsoG = pts => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(22), 28).scale(1.22, 1, .8), torso = new THREE.Mesh(torsoG([[.01, .8], [.17, .86], [.168, 1.0], [.205, 1.2], [.25, 1.4], [.215, 1.56], [.09, 1.66], [.01, 1.7]]), suit);
torso.geometry.morphAttributes.position = [torsoG([[.01, .8], [.215, .86], [.2, 1.0], [.335, 1.2], [.42, 1.42], [.37, 1.59], [.15, 1.71], [.01, 1.75]]).attributes.position]; torso.updateMorphTargets(); torso.castShadow = true; body.add(torso);
cap(.15, .09, skin, 0, 1.83, 0); grows(cap(.075, .08, skin, 0, 1.69, .01), .8); const hair = cap(.16, .05, suit, 0, 1.89, .03);
const belt = grows(cap(.2, .02, trim, 0, .92, 0), .22, 0); belt.scale.set(1.2, .5, .9); bulk.at(-1).s.copy(belt.scale); const chest = new THREE.Mesh(new THREE.OctahedronGeometry(.085), trim); chest.position.set(0, 1.45, -.235); body.add(chest);
for (const x of [-1, 1]) {
  grows(lump(suit, x * .115, 1.43, -.15, .125, .1, .075), .72, .5, x * .055); grows(lump(suit, x * .12, 1.62, .03, .12, .07, .09), .9, .8, x * .03); grows(lump(suit, x * .19, 1.3, .1, .09, .2, .09), 1, .15, x * .1, .1);
  for (let i = 0; i < 3; i++) grows(lump(suit, x * .052, 1.25 - i * .1, -.158 + i * .006, .048, .044, .03), .45, .1, x * .012, .12);
}
function limb(x, y, r, l, foot) {
  const a = new THREE.Group(), b = new THREE.Group(), q = Math.sign(x); a.position.set(x, y, 0); body.add(a); grows(a, 0, 0, q * (foot ? .045 : .15)); b.position.y = -l; a.add(b);
  grows(cap(r, l - r, suit, 0, -l / 2, 0, a), foot ? .42 : .75, 0); grows(cap(r * .8, l - r, foot ? trim : suit, 0, -l / 2, 0, b), .55, 0);
  if (foot) { grows(lump(suit, q * .02, -l * .45, -.022, .1, .21, .095, a), .42, .05); grows(lump(suit, 0, -l * .32, .05, .085, .13, .08, b), .7, .1); const f = lump(trim, 0, -l - .03, -.07, .085, .06, .16, b); grows(f, .4); }
  else { grows(lump(suit, 0, -.01, 0, .115, .115, .115, a), .95, .95); grows(lump(suit, 0, -l * .52, -.03, .08, .125, .08, a), 1.05, .15); grows(lump(suit, 0, -l * .55, .035, .07, .12, .065, a), .95, .15); grows(lump(suit, 0, -l * .3, 0, .08, .13, .08, b), .8, .1); grows(cap(r * .95, .05, skin, 0, -l - .03, 0, b), .5, .5);
    const g = new THREE.Mesh(new THREE.CylinderGeometry(.105, .085, .2, 12), trim); g.position.y = -l * .62; g.castShadow = true; b.add(g); g.userData.r = 3; grows(g, .6, 0); }
  if (foot) { const g = new THREE.Mesh(new THREE.OctahedronGeometry(.1), trim); g.scale.set(1, 1.3, .7); g.position.set(0, .01, -.09); b.add(g); g.userData.r = 5; grows(g, .6); }
  return { a, b };
}
const armL = limb(-.33, 1.53, .072, .32), armR = limb(.33, 1.53, .072, .32), legL = limb(-.125, .9, .1, .43, 1), legR = limb(.125, .9, .1, .43, 1);
for (const x of [-1, 1]) lump(trim, x * .058, 1.86, -.142, .03, .013, .015).rotation.z = x * .25;
const crown = new THREE.Group(); for (let i = 0; i < 7; i++) { const a = (i - 3) * .42, c = new THREE.Mesh(new THREE.ConeGeometry(.028, .16 + .1 * cos(a * 1.3), 4), trim); c.position.set(sin(a) * .17, 2.02, -cos(a) * .15); c.rotation.set(-.25 * cos(a), 0, -sin(a) * .35); crown.add(c); } crown.visible = false; body.add(crown);
let build = 0;
function muscle(b) { torso.morphTargetInfluences[0] = b; for (const q of bulk) { const m = q.from < 0 ? 1 : smooth(q.from, q.from + .3, b); q.o.scale.set(q.s.x * (1 + q.k * b), q.s.y * (1 + q.ky * b), q.s.z * (1 + q.k * b)).multiplyScalar(max(.001, m)); q.o.position.x = q.x + q.dx * b; if (q.o.userData.r) q.o.visible = S.rank >= q.o.userData.r; } cape.scale.set(1 + b * .75, 1 + b * .06, 1); cape.position.z = .19 + b * .1; chest.scale.setScalar(1 + b * .7); chest.position.z = -.21 - b * .1; crown.visible = S.rank >= GOD; }
const capeGeo = new THREE.PlaneGeometry(.75, 1.35, 6, 10), cape0 = capeGeo.attributes.position.array.slice();
const cape = new THREE.Mesh(capeGeo, new THREE.MeshLambertMaterial({ color: '#ff4b2b', side: THREE.DoubleSide, emissive: '#6a1004' })); cape.position.set(0, 1.58, .22); cape.castShadow = true; cape.frustumCulled = false; body.add(cape);
for (const x of [-.4, .4]) { const p = cap(.115, .04, trim, x * .86, 1.6, 0); p.scale.set(1.1, .7, 1); grows(p, .95, .7, Math.sign(x) * .14); } const collar = new THREE.Mesh(new THREE.TorusGeometry(.17, .035, 8, 24), trim); grows(collar, .8); collar.rotation.x = PI / 2; collar.position.set(0, 1.6, .03); body.add(collar);
for (let i = 0; i < 5; i++) { const h = new THREE.Mesh(new THREE.ConeGeometry(.075, .3, 5), suit); h.position.set((i - 2) * .065, 2.02 - abs(i - 2) * .03, .06); h.rotation.set(.5, 0, -(i - 2) * .28); body.add(h); }
const eyeM = new THREE.MeshBasicMaterial({ color: '#fff' }); for (const x of [-.06, .06]) { const e = new THREE.Mesh(new THREE.BoxGeometry(.05, .022, .02), eyeM); e.position.set(x, 1.86, -.165); body.add(e); }
const halo = new THREE.Mesh(new THREE.TorusGeometry(.42, .018, 6, 48), glow('#ffd23f')); halo.position.set(0, 1.85, .22); body.add(halo);
const wings = new THREE.Group(); body.add(wings);
for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const g = new THREE.ConeGeometry(.09, 2.6 - i * .22, 4).translate(0, 1.3 - i * .11, 0), m = new THREE.Mesh(g, glow('#ffe9a0', .55)); m.position.set(s * .16, 1.42, .25); m.rotation.set(.35, 0, -s * (.55 + i * .22)); m.scale.z = .3; m.userData = { s, i }; wings.add(m); }
// Flame aura: nested shells whose tips stream away from your motion
const auraG = new THREE.Group(); scene.add(auraG);
const auras = [[.72, .9, 1.7, 1], [1, 1, 1, 0], [1.35, 1.25, .5, 0]].map(([w, h, k, hot], i) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 36), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color() }, a: { value: 0 }, len: { value: 1 }, hot: { value: hot }, sd: { value: i * 3.7 }, t: U.time, tex: { value: softTex } },
    vertexShader: `varying vec3 n,v,p;varying float h;uniform float t,len,sd;uniform sampler2D tex;
    void main(){p=position;h=clamp(p.y*.5+.5,0.,1.);float an=atan(p.x,p.z+1e-4); // the pole has no angle: avoid NaN
     float k=texture2D(tex,vec2(an*.0124*2.+sd*.1,h*.02-t*.03)).r*.6+texture2D(tex,vec2(an*.0248*2.+sd*.2,h*.04-t*.06)).r*.4;
     vec3 q=p;q.xz*=mix(1.,.16,pow(h,1.6))*(1.+(k-.5)*.7*h);q.y=p.y<0.?p.y*.95:p.y*len*(.55+k*.95);
     vec4 e=modelViewMatrix*vec4(q,1.);n=normalize(normalMatrix*p);v=normalize(-e.xyz);gl_Position=projectionMatrix*e;}`,
    fragmentShader: `varying vec3 n,v,p;varying float h;uniform vec3 c;uniform float a,t,hot,sd;uniform sampler2D tex;
    void main(){float an=atan(p.x,p.z+1e-4)/6.2832+.5;float s=texture2D(tex,vec2(an*.0625*2.,h*.022-t*.045+sd)).r*.6+texture2D(tex,vec2(an*.125*2.,h*.05-t*.09+sd)).r*.4;
     float rim=pow(clamp(1.-abs(dot(n,v)),1e-4,1.),1.7);float f=rim*smoothstep(.25,.8,s)*1.9+pow(rim,5.)*.6;f*=smoothstep(1.,.45,h)*smoothstep(0.,.12,h);
     gl_FragColor=vec4(mix(c,vec3(1.),hot*.55*s)*1.35,f*a);}`
  })); m.userData = { w, h, k }; m.frustumCulled = false; m.renderOrder = 2; auraG.add(m); return m;
});
const auraL = new THREE.PointLight('#fff', 0, 60, 1.5); scene.add(auraL);
// Ribbon trail
const TN = 46, trailP = Array.from({ length: TN }, () => V()), trailG = new THREE.BufferGeometry(), trailA = new Float32Array(TN * 6), trailC = new Float32Array(TN * 6), idx = [];
for (let i = 0; i < TN - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
trailG.setIndex(idx); trailG.setAttribute('position', new THREE.BufferAttribute(trailA, 3)); trailG.setAttribute('color', new THREE.BufferAttribute(trailC, 3));
const trail = new THREE.Mesh(trailG, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); trail.frustumCulled = false; scene.add(trail);
// Speed streaks
const SN = 150, streakP = Array.from({ length: SN }, () => V(rnd(-60, 60), rnd(-40, 40), rnd(-60, 60))), streakA = new Float32Array(SN * 6), streakG = new THREE.BufferGeometry(); streakG.setAttribute('position', new THREE.BufferAttribute(streakA, 3));
const streaks = new THREE.LineSegments(streakG, new THREE.LineBasicMaterial({ color: '#fff3dc', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); streaks.frustumCulled = false; scene.add(streaks);
const beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 10, 1, true).translate(0, .5, 0), glow('#fff')); beam.visible = false; beam.frustumCulled = false; scene.add(beam);

const P = { pos: V(0, 0, 0), vel: V(), sp: 0, fly: false, ground: false, wall: 0, wallN: V(), size: 1, big: false, hp: 100, hurtT: 9, over: 0, slam: false, slow: 0, yaw: .3, pitch: -.2, phase: 0, face: 0, tilt: 0, lastSp: 0, dead: 0 };
let running = false, shake = 0, demo = 0, simT = 0, camDist = 9;
{ // Spawn on the tallest tower near the centre
  let best = null; for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) for (const b of getCell(x, z).b) if (!best || b.h > best.h) best = { h: b.h, x: x * CELL + b.x, z: z * CELL + b.z - b.d * (b.t ? .31 : .5) + 1.2 };
  P.pos.set(best.x, best.h, best.z); P.home = P.pos.clone();
}

/* ---------- input ---------- */
const keys = {}, stick = { x: 0, y: 0 }, gp = { x: 0, y: 0, prev: [], sel: 0, live: false, boost: false }; let edge = 0, autoRun = false; let locked = false, drag = null, touchBoost = false, firing = false, punching = false;
const ABIL = [
  { id: 'blink', k: 'E', n: 'Blink', r: 0, cd: .7, f: blink }, { id: 'slam', k: 'Q', n: 'Slam', r: 0, cd: 1.2, f: slam },
  { id: 'beam', k: 'RMB', code: 'KeyZ', n: 'Sunbeam', r: 0, hold: 1 }, { id: 'slow', k: 'R', n: 'Slow time', r: 0, cd: 11, f: () => { P.slow = 6; tone(600, .9, .25, 'sine', 90); } },
  { id: 'bolt', k: '1', n: 'Thunder', r: 0, cd: 1, f: thunder }, { id: 'giant', k: 'G', n: 'Giant', r: 1, cd: .6, f: () => { P.big = !P.big; boom(P.big ? 50 : 160, .9, .7); wave(P.pos, 60, .7, col()); } },
  { id: 'hole', k: '2', n: 'Singularity', r: 2, cd: 9, f: singularity }, { id: 'meteor', k: '3', n: 'Meteors', r: 3, cd: 5, f: meteors },
  { id: 'gen', k: '4', n: 'Rebuild', r: 6, cd: 4, f: genesis }, { id: 'nova', k: '5', n: 'Nova', r: 7, cd: 12, f: nova },
  { id: 'shield', k: '6', n: 'Shield', r: 0, cd: 12, f: shieldUp }, { id: 'hurl', k: '7', n: 'Hurl tower', r: 0, cd: 2.2, f: hurl }, { id: 'freeze', k: '8', n: 'Freeze', r: 0, cd: 6, f: freeze },
  { id: 'quake', k: '9', n: 'Quake', r: 0, cd: 6, f: quake }, { id: 'ghost', k: 'N', n: 'Phase', r: 0, cd: 9, f: () => { P.ghost = 6; tone(900, .6, .2, 'sine', 300); toast('', 'You pass through everything'); } },
  { id: 'twist', k: '0', n: 'Tornado', r: 2, cd: 8, f: tornado }, { id: 'clone', k: 'H', n: 'Clones', r: 4, cd: 14, f: clones }, { id: 'blitz', k: 'B', n: 'Blitz', r: 5, cd: 6, f: blitz },
  { id: 'warp', k: 'J', n: 'Lightspeed', r: 9, cd: 4, f: warp }, { id: 'bang', k: 'K', n: 'Big Bang', r: 11, cd: 25, f: bigBang },
  { id: 'zip', k: 'Y', n: 'Web zip', r: 0, cd: .6, f: zipTo }, { id: 'rew', k: 'U', n: 'Rewind', r: 0, cd: 7, f: rewind }
];
const SHORT = { blink: 'Blink', slam: 'Slam', beam: 'Beam', slow: 'Slow', bolt: 'Bolt', giant: 'Giant', hole: 'Hole', meteor: 'Rocks', gen: 'Heal', nova: 'Nova', shield: 'Shield', hurl: 'Hurl', freeze: 'Freeze', quake: 'Quake', ghost: 'Phase', twist: 'Twister', clone: 'Clones', blitz: 'Blitz', warp: 'Warp', bang: 'Bang', zip: 'Zip', rew: 'Rewind' };
for (const a of ABIL) {
  a.t = 0; a.code ||= a.k.length > 1 ? '' : /\d/.test(a.k) ? 'Digit' + a.k : 'Key' + a.k;
  const b = a.el = document.createElement('button'); b.innerHTML = `<b class="k">${touch ? SHORT[a.id] : a.k}</b><span>${SHORT[a.id]}</span><i></i>`; b.tabIndex = -1; b.setAttribute('aria-label', a.n); $('abil').append(b);
  b.addEventListener('pointerdown', e => { e.stopPropagation(); if (a.hold) { e.preventDefault(); firing = true; } else if (e.pointerType === 'mouse') { e.preventDefault(); use(a); } });
  b.addEventListener('click', e => { if (e.pointerType !== 'mouse' && !a.hold) use(a); }); // touch uses taps, so the strip can still be swiped
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => { if (a.hold) firing = false; });
}
function use(a) {
  if (!running || P.dead || a.t > 0 || !a.f) return;
  if (S.rank < a.r) return toast('', `${a.n} unlocks at ${RANKS[a.r]}. Go faster.`);
  a.t = a.cd * (S.rank >= GOD ? .35 : 1) / (1 + surge()); a.max = a.t; a.f();
}
const has = id => S.rank >= ABIL.find(a => a.id === id).r;
let flown = false;
const toggleFly = () => { if (tun || P.dead) return; P.fly = !P.fly; P.slam = false; P.land = !P.fly; if (P.land) tone(500, .5, .14, 'sine', 160); if (P.fly) { if (!flown) { flown = true; toast('Flying', touch ? 'Tap Land to come down' : 'Press F to land'); } P.vel.y = max(P.vel.y, 14); wave(P.pos, 14, .5, col()); boom(120, .4, .3); } };
addEventListener('keydown', e => {
  if (!running || e.metaKey || e.ctrlKey) return;
  if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
  if (e.repeat) return; keys[e.code] = true;
  if (e.code === 'KeyF') toggleFly();
  if (e.code === 'Space') jump();
  if (e.code === 'KeyL') { autoRun = !autoRun; toast('', autoRun ? 'Auto-run on. Press L to stop.' : 'Auto-run off'); } else if (e.code === 'KeyS' || e.code === 'ArrowDown') autoRun = false;
  if (e.code === 'BracketLeft' || e.code === 'BracketRight') { setSens(S.sens + (e.code === 'BracketRight' ? .25 : -.25)); toast('', `Turn speed ${Math.round(S.sens * 100)}%`); }
  if (e.code === 'KeyT') timeKey(); if (e.code === 'KeyI' && !e.repeat) callRival(); if (e.code === 'Comma') pickEra(-1); if (e.code === 'Period') pickEra(1);
  if (e.code === 'KeyV') view();
  if (e.code === 'KeyZ') firing = true;
  if (e.code === 'KeyM') sound();
  if (e.code === 'KeyP' || (e.code === 'Escape' && !locked)) pause();
  const a = ABIL.find(a => a.code === e.code); if (a) use(a);
});
addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'KeyZ') firing = false; if (e.code === 'Space') jumpUp(); });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; firing = punching = false; P.charge = 0; });
const cv = $('c');
function lock() { if (touch) return; try { const p = cv.requestPointerLock(); p?.catch?.(() => {}); } catch {} }
document.addEventListener('pointerlockchange', () => { const was = locked; locked = document.pointerLockElement === cv; if (was && !locked && running) pause(); });
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  if (!running) return;
  if (e.pointerType === 'mouse') { if (!locked) lock(); if (e.button === 2) { firing = true; return; } if (e.button) return; punching = true; if (locked) return; }
  if (!drag) { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { cv.setPointerCapture(e.pointerId); } catch {} }
});
// Trackpads run out of room, so quick swipes turn further than slow ones
const swipe = (dx, dy, k) => look(dx, dy, k * S.sens * (1 + min(1.2, hypot(dx, dy) / 35)));
const look = (dx, dy, k) => { P.yaw -= dx * k; P.pitch = clamp(P.pitch - dy * k, -1.5, 1.5); };
addEventListener('pointermove', e => {
  if (locked) swipe(e.movementX, e.movementY, .0042);
  else if (e.pointerType === 'mouse' && running && !drag) { if (abs(e.movementX) + abs(e.movementY) < 250) swipe(e.movementX, e.movementY, .0045); edge = e.clientX < innerWidth * .03 ? -1 : e.clientX > innerWidth * .97 ? 1 : 0; } // steer even where the browser refuses to capture the pointer
  else if (drag && e.pointerId === drag.id) { look(e.clientX - drag.x, e.clientY - drag.y, .005 * S.sens); drag.x = e.clientX; drag.y = e.clientY; }
});
document.addEventListener('mouseleave', () => { edge = 0; });
// Two fingers on a trackpad steer too. Notched mouse wheels are left alone.
addEventListener('wheel', e => { if (!running) return; e.preventDefault(); if (e.deltaMode || (!e.deltaX && abs(e.deltaY) >= 80 && !(e.wheelDeltaY % 120))) return; swipe(-e.deltaX, -e.deltaY, .0045); }, { passive: false });
for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, e => { if (drag?.id === e.pointerId) drag = null; if (e.pointerType === 'mouse') { if (e.button === 2) firing = false; else if (e.button === 0) punching = false; } });
{ const s = $('stick'), k = s.firstElementChild; let id = null;
  const mv = e => { if (e.pointerId !== id) return; const r = s.getBoundingClientRect(); let x = (e.clientX - r.left - 65) / 50, y = (e.clientY - r.top - 65) / 50; const l = max(1, hypot(x, y)); stick.x = x / l; stick.y = y / l; k.style.transform = `translate(${stick.x * 40}px,${stick.y * 40}px)`; };
  s.addEventListener('pointerdown', e => { id = e.pointerId; s.setPointerCapture(id); mv(e); }); s.addEventListener('pointermove', mv);
  for (const ev of ['pointerup', 'pointercancel']) s.addEventListener(ev, () => { id = null; stick.x = stick.y = 0; k.style.transform = ''; });
  for (const b of document.querySelectorAll('#touch [data-t]')) {
    b.addEventListener('pointerdown', e => { e.preventDefault(); const t = b.dataset.t; if (!drag && t !== 'map' && t !== 'menu') drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; // a thumb on a button can still slide to steer
      if (t === 'fly') toggleFly(); else if (t === 'boost') b.classList.toggle('on', touchBoost = !touchBoost); else if (t === 'punch') punching = true; else if (t === 'view') view(); else if (t === 'sky') timeKey(); else if (t === 'rival') callRival(); else if (t === 'map') openMap(); else if (t === 'menu') pause(); else { keys[t] = true; if (t === 'Space') jump(); } });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => { const t = b.dataset.t; keys[t] = false; if (t === 'punch') punching = false; if (t === 'Space') jumpUp(); });
  } }

// Game controllers
function updPad(dt) {
  let g = null; try { const l = [...navigator.getGamepads()].filter(g => g?.connected); g = l.find(g => g.mapping === 'standard') || l[0]; } catch {}
  if (!g) { if (gp.live) { gp.live = gp.boost = false; gp.x = gp.y = 0; gp.prev = []; for (const k of ['Space', 'KeyC', 'Swing', 'KeyX']) keys[k] = false; punching = firing = false; } return; }
  gp.live = true; const now = g.buttons.map(b => b.pressed || b.value > .4), was = gp.prev, dn = i => now[i] && !was[i], up = i => !now[i] && was[i], ax = i => { const v = g.axes[i] || 0; return abs(v) < .14 ? 0 : (v - Math.sign(v) * .14) / .86; }; gp.prev = now;
  if (dn(9)) return running ? pause() : (document.body.classList.contains('map') ? closeMap() : play()); if (dn(8) && (running || document.body.classList.contains('map'))) return running ? openMap() : closeMap();
  if (!running) { if (dn(0) && !document.body.classList.contains('map')) play(); return; }
  gp.x = ax(0); gp.y = ax(1); look(ax(2) * abs(ax(2)), ax(3) * abs(ax(3)) * .7, 3.4 * dt); gp.boost = !!now[7];
  const hold = (i, k) => { if (dn(i)) keys[k] = true; if (up(i)) keys[k] = false; }; hold(0, 'Space'); if (dn(0)) jump(); if (up(0)) jumpUp(); hold(6, 'Swing'); hold(13, 'KeyC'); hold(14, 'KeyX');
  if (dn(2)) punching = true; if (up(2)) punching = false; if (dn(1)) use(ABIL[1]); if (dn(12) || dn(10)) toggleFly(); if (dn(11)) view(); if (dn(15)) timeKey();
  const open = ABIL.filter(a => S.rank >= a.r); if (dn(5)) gp.sel++; if (dn(4)) gp.sel--; const a = open[mod(gp.sel, open.length)]; for (const q of ABIL) q.el.classList.toggle('sel', q === a); if (dn(3)) { if (a.hold) firing = true; else use(a); } if (up(3)) firing = false;
}

/* ---------- menu ---------- */
$('keys').innerHTML = [['W A S D', 'Move'], ['Mouse or trackpad', 'Look and steer. Two fingers also steer'], ['[ and ]', 'Turn slower or faster'], ['Left / right arrow', 'Turn without the trackpad'], ['L', 'Auto-run, so your hand is free to steer'], ['Shift', 'Full speed. Smash buildings from Stormborn'], ['Hold Space', 'Charge a jump. Press in the air to fly'], ['F', 'Start flying. Press again to land'], ['Space / C', 'Rise or sink in flight. Sink to the ground to land'], ['Hold C', 'On foot: swing. Keep holding to chain swings'], ['Shift in a fall', 'Glide. Look down to dive, up to climb'], ['Flat out', 'Run or fly near top speed to fill the time bar'], ['Y', 'Web zip to where you aim'], ['U', 'Rewind the last few seconds'], ['E', 'Blink'], ['Q', 'Slam'], ['Hold click', 'Charge a punch. Speed charges it faster'], ['I', 'Call the rival of this age, or walk away. Punch when they flash red. Amber is a feint'], ['Right click', 'Sunbeam (or Z)'], ['Hold X', 'Power up your aura: double damage'], ['V', 'First or third person'], ['R', 'Slow time'], ['1', 'Thunder'], ['G', 'Giant'], ['2', 'Singularity'], ['3', 'Meteors'], ['4', 'Rebuild the city'], ['5', 'Nova'], ['6', 'Shield'], ['7', 'Tear up a tower and throw it'], ['8', 'Freeze'], ['9', 'Quake'], ['0', 'Tornado'], ['N', 'Phase through walls'], ['H', 'Clones'], ['B', 'Blitz every target'], ['J', 'Lightspeed (God)'], ['K', 'Big Bang (Starborn)'], ['Tab', 'World map and travel'], ['T', 'Break time once the time bar is full. Otherwise changes the sky'], ['&lt; and &gt;', 'Pick which age to run to'], ['M / P', 'Mute / pause'], ['Controller', 'Sticks move and look, A jump, X punch, B slam, right trigger speed, left trigger swing, bumpers pick a power, Y uses it']].map(([a, b]) => `<div><b>${a}</b> ${b}</div>`).join('');
function setSens(v) { S.sens = clamp(v, .25, 4); $('sens').value = S.sens; $('sensv').textContent = Math.round(S.sens * 100) + '%'; save(); }
$('sens').oninput = e => setSens(+e.target.value);
function menu() {
  setSens(+S.sens || 1);
  $('fc').textContent = `${Object.keys(S.feats).length} of ${Object.keys(FEATS).length}`;
  $('feats').innerHTML = Object.entries(FEATS).map(([k, v]) => `<div style="opacity:${S.feats[k] ? 1 : .6}">${S.feats[k] ? 'Done: ' : 'To do: '}${v}</div>`).join('');
  $('qual').textContent = 'Graphics: ' + S.quality; $('snd').textContent = 'Sound: ' + (S.sound ? 'on' : 'off');
  $('start').textContent = simT > 0 ? 'Resume' : S.rank || S.asc ? `Continue as ${RANKS[S.rank]}` : 'Start as a mortal'; $('start').disabled = false;
}
function play() { initAudio(); running = true; document.body.classList.add('play'); lock(); document.activeElement?.blur(); if (simT === 0) toast('Ready?', touch ? 'Push the pad to steer. Tap Fly to take off and Land to come down. Hold Swing to swing. Boost off a ledge to glide. Go flat out to bend time.' : 'Press F to fly and F again to land. Hold C to swing. Hold Shift off a ledge to glide. Go flat out, then press T to break time.'); simT += .001; }
const view = () => { P.fp = !P.fp; };
function pause() { running = false; firing = punching = false; P.charge = 0; P.jc = 0; edge = 0; autoRun = false; for (const k in keys) keys[k] = false; document.body.classList.remove('play'); if (locked) document.exitPointerLock(); if (wind) wind.gain.value = drone.gain.value = 0; save(); menu(); }
function sound() { S.sound = !S.sound; if (master) master.gain.value = S.sound ? .5 : 0; save(); menu(); }
function drawMap() {
  const c = $('mapc'), g = c.getContext('2d'), n = c.width, span = 300, img = g.createImageData(n, n), px = Math.round(P.pos.x / CELL) + offX, pz = Math.round(P.pos.z / CELL) + offZ, D = [[196, 176, 146], [150, 74, 140], [206, 122, 70], [226, 238, 248], [74, 128, 58], [84, 48, 44]];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = Math.round((i / n - .5) * span), z = Math.round((j / n - .5) * span), o = (j * n + i) * 4, L = land(x, z), q = L ? D[biome(x, z)] : [24, 92, 104], k = L ? .86 + .28 * hash(x, z, 1) : 1; img.data[o] = q[0] * k; img.data[o + 1] = q[1] * k; img.data[o + 2] = q[2] * k; img.data[o + 3] = 255; }
  g.putImageData(img, 0, 0); const at = (x, z) => [(x / span + .5) * n, (z / span + .5) * n];
  g.textAlign = 'center'; g.font = '600 15px Saira, sans-serif'; g.lineWidth = 4; g.strokeStyle = '#142a30';
  for (const m of MARKS) { if (!markHere(m)) continue; const [x, y] = at(m.x, m.z); g.fillStyle = S.found[m.n] ? '#ffd23f' : '#fff3dc'; g.beginPath(); g.arc(x, y, 6, 0, 7); g.stroke(); g.fill(); const t = m.n, tx = clamp(x, 55, n - 55); g.strokeText(t, tx, y - 12); g.fillText(t, tx, y - 12); }
  const [x, y] = at(clamp(px, -147, 147), clamp(pz, -147, 147)); g.fillStyle = '#ff4b2b'; g.save(); g.translate(x, y); g.rotate(-P.yaw); g.beginPath(); g.moveTo(0, -13); g.lineTo(8, 9); g.lineTo(0, 4); g.lineTo(-8, 9); g.closePath(); g.stroke(); g.fill(); g.restore();
  $('eras').replaceChildren(...ERAS.map((E, i) => { const b = document.createElement('button'); b.textContent = (i === era ? `You are in: ${E.n}` : E.n) + `. Rival: ${RIVALS[i].n}${S.rivals[i] ? ', beaten' : ''}`; b.className = i === nextEra ? 'on' : ''; b.disabled = i === era; b.onclick = () => { nextEra = i; drawMap(); }; return b; }));
  $('marks').replaceChildren(...MARKS.map(m => { const b = document.createElement('button'), d = hypot(m.x - px, m.z - pz) * .12; b.textContent = S.found[m.n] ? `Travel to ${m.n}` : `${m.n}: find it, ${d.toFixed(1)} km away`; b.disabled = !S.found[m.n] || !markHere(m); b.onclick = () => travel(m); return b; }));
}
function openMap() { if (running) pause(); document.body.classList.add('map'); drawMap(); }
function closeMap() { document.body.classList.remove('map'); play(); }
function travel(m) { P.pos.set((m.x - offX) * CELL, 1150, (m.z + m.r + 5 - offZ) * CELL); P.vel.set(0, 0, 0); P.fly = true; P.yaw = 0; P.pitch = -.35; gate.on = false; trailP.forEach(p => p.copy(P.pos)); closeMap(); $('flash').animate?.([{ opacity: 1 }, { opacity: 0 }], 700); }
$('mapx').onclick = closeMap; $('mapb').onclick = openMap;
addEventListener('keydown', e => { if (e.code === 'Tab' && (running || document.body.classList.contains('map'))) { e.preventDefault(); running ? openMap() : closeMap(); } else if (e.code === 'Escape' && document.body.classList.contains('map')) closeMap(); });
$('twg').onclick = () => breakTime(); $('twp').onclick = () => pickEra(-1); $('twn').onclick = () => pickEra(1);
$('start').onclick = play; $('snd').onclick = sound;
$('god').onclick = () => { if (S.rank < GOD) { S.rank = GOD; S.xp = 0; } play(); };
$('qual').onclick = () => { S.quality = { low: 'high', high: 'ultra', ultra: 'low' }[S.quality] || 'high'; save(); location.reload(); };
let arm = 0; $('reset').onclick = e => { if (!arm) { arm = 1; e.target.textContent = 'Press again to erase'; setTimeout(() => { arm = 0; e.target.textContent = 'Reset progress'; }, 3000); } else { Object.assign(S, { rank: 0, xp: 0, asc: 0, smashed: 0, feats: {}, found: {}, ages: {}, rivals: {}, best: 0, tier: 0, titans: 0 }); P.big = false; save(); menu(); } };
function toast(h, p = '') { for (const [e, t] of [[$('th'), h], [$('tp'), p]]) { e.textContent = t; e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); } }
function feat(k) { if (S.feats[k]) return; S.feats[k] = 1; toast(FEATS[k], 'Feat complete'); gain(.15); [0, 1, 2].forEach(i => setTimeout(() => tone(SCALE[i * 2 + 2] * 2, .5, .15), i * 90)); save(); }

/* ---------- power ---------- */
const omegaC = new THREE.Color(), col = () => S.rank === LAST ? omegaC.setHSL(U.time.value * .12 % 1, 1, .72) : COLORS[S.rank], surge = () => clamp(P.vel.length() / (topSpeed() * 1.5), 0, 1);
// Damage compounds with every rank and ascension; blast sizes grow more gently so the frame rate survives.
const might = () => 1.45 ** S.rank * 1.25 ** min(S.asc, 60) * (1 + surge() * 1.5) * (P.big ? 1.6 : 1) * (1 + (P.ki || 0));
const reach = () => min(14, (1 + S.rank * .45 + S.asc * .15) * (1 + surge() * 1.5) * (P.big ? 1.6 : 1) * (1 + (P.ki || 0) * .5));
const level = () => 100 * might() ** 2;
const combo = { n: 0, t: 0 }, mult = () => 1 + min(4, combo.n * .04), stat = {};
function count(k, c = 1) { stat[k] = (stat[k] || 0) + 1; combo.n += c; combo.t = 4; if (combo.n >= 100) feat('combo'); }
// Small rewards scale with the combo but draw on a pot that refills, so mass demolition or a
// very fast sweep cannot skip ranks. Big one-off rewards (0.15 of a rank and up) pay in full.
let pot = .5;
function gain(frac) { if (frac < .15) { const g = min(pot, frac * mult()); pot -= g; addXp(need() * g); } else addXp(need() * frac); }
function addXp(x) {
  S.xp += x;
  while (S.xp >= need()) {
    S.xp -= need(); if (S.rank < LAST) S.rank++; else S.asc++;
    const got = S.asc ? null : ABIL.filter(a => a.r === S.rank).map(a => `${a.n} (${touch ? 'tap' : a.k})`);
    toast(S.asc ? `Ascension ${S.asc}` : RANKS[S.rank], S.asc ? 'There is no limit. Top speed up 12%.' : got.length ? `New power: ${[].concat(got).join(', ').replace(/,(?=\S)/g, ', ')}` + (S.rank === 3 ? '. Hold full speed to smash through buildings.' : '') : S.rank === GOD ? 'You cannot be hurt. Powers recharge almost at once. Keep going.' : 'Faster, stronger, further past God.');
    wave(P.pos, 160, 1.2, col()); wave(P.pos, 90, .8, col(), camera.getWorldDirection(V())); ball(P.pos, 40, .8, col()); boom(70, 1.4, .9); [0, 1, 2, 3].forEach(i => setTimeout(() => tone(SCALE[i * 2], .8, .16), i * 80));
    $('flash').animate?.([{ opacity: calm ? .1 : .4 }, { opacity: 0 }], 500); P.hp = 100; P.over = 2.5; shake = 1;
    P.pump = 1; if (S.rank === GOD) feat('god'); if (S.rank === GOD + 1) feat('beyond'); if (S.rank === LAST) feat('omega'); taken.clear(); if (S.rank >= 4 && !boss) bossT = 12; save();
  }
}

/* ---------- destruction ---------- */
const anims = new Map();
function setB(c, b, isDead) { const k = c.cx + ',' + c.cz + ',' + b.i; b.dead = isDead; b.heat = 0; isDead ? dead.add(k) : dead.delete(k); if (dead.size > 20000) dead.delete(dead.values().next().value); anims.set(k, { c, b }); }
let fxBudget = 0;
function smashB(c, b, v = V(), at) { rlog.push({ c, b, t: simT }); if (rlog.length > 400) rlog.splice(0, 100);
  if (b.dead) return; setB(c, b, true); S.smashed++; if (S.smashed >= 100) feat('smash'); count('b', .5); gain(.03 / (10 + S.rank * 4));
  if (fxBudget <= 0) return; fxBudget--;
  const p = at ? at.clone() : V((c.cx - offX) * CELL + b.x, min(b.h * .4, 90), (c.cz - offZ) * CELL + b.z), s = clamp(b.w / 9, 1.5, 7);
  rubble(p, 9, s, v, b.col); const g = V(p.x, 6, p.z); burst(dust, g, 9, 26, 2.6, b.w * .7, DUST, 16, -2, .55); burst(sparks, p, 8, 60, .7, 5, FIRE, 0, 20);
  boom(rnd(50, 80), rnd(.7, 1.2), .35, 400); shake = min(1.5, shake + .2);
}
function cellsIn(x, z, r, f) { const a = Math.round((x - r) / CELL), b = Math.round((x + r) / CELL), c = Math.round((z - r) / CELL), d = Math.round((z + r) / CELL); for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) f(getCell(i + offX, j + offZ), i * CELL, j * CELL); }
function hit(p, r, dmg, force) { // damages enemies, throws cars, and levels buildings when strong enough
  const strong = force || S.rank >= 3;
  if (p.y < 1010) cellsIn(p.x, p.z, r, (c, X, Z) => { for (const b of c.b) if (!b.dead) { const dx = max(0, abs(p.x - X - b.x) - b.w / 2), dz = max(0, abs(p.z - Z - b.z) - b.d / 2); if (hypot(dx, dz) < r * .85 && p.y - r < b.h && (strong || b.h < 14)) smashB(c, b, V(X + b.x - p.x, 10, Z + b.z - p.z).setLength(30)); } });
  for (const e of foes) if (e.pos.distanceTo(p) < r + 5) hurtFoe(e, dmg);
  if (era === 1) for (const d of dinos) if (!d.l && d.p.distanceTo(p) < r + 6) throwDino(d, t2.copy(d.p).sub(p).setLength(40));
  if (rival && rival.pos.distanceTo(p) < r + 3 * P.size) rivalHit(dmg);
  if (boss && hypot(boss.pos.x - p.x, boss.pos.z - p.z) < r + 45) hurtBoss(dmg);
  for (const c of cars) if (hypot(c.p.x - p.x, c.p.z - p.z) < r) fling(c, V(c.p.x - p.x, 0, c.p.z - p.z).setLength(rnd(20, 60)));
}
function explode(p, r, c = FIRE) { ripple(p, min(1, .25 + r / 160)); hit(p, r, r * .6 * might() / 3); ball(p, r, .7, c); wave(V(p.x, max(1, p.y), p.z), r * 1.7, .9, c); burst(sparks, p, 40, r * 1.4, 1, r * .12, c, 0, 30); burst(dust, p, 14, r * .7, 2.4, r * .35, DUST, r * .2, 0, .5); boom(65, 1.3, .8); shake = min(2, shake + 1); }

/* ---------- abilities ---------- */
const aimDir = V(), aimP = V();
function solid(p) { if (p.y < SEA) return { ground: 1 }; const c = cellAt(p.x, p.z); if (p.y < 0 && c.type !== 'water') return { ground: 1 }; const X = (c.cx - offX) * CELL, Z = (c.cz - offZ) * CELL; for (const b of c.b) if (!b.dead && p.y < b.h) { const k = b.t && p.y > b.h * (1 - b.t) ? .31 : .5; if (abs(p.x - X - b.x) < b.w * k && abs(p.z - Z - b.z) < b.d * k) return { c, b }; } return null; }
function aim(range = 1600) { // first thing under the crosshair
  aimDir.set(0, 0, -1).applyQuaternion(camera.quaternion); const s = camera.position.distanceTo(P.pos); let h = null, d = s;
  for (; d < s + range; d += 5) { aimP.copy(camera.position).addScaledVector(aimDir, d); if (aimP.y < 1010 && (h = solid(aimP))) break;
    const e = foes.find(e => e.pos.distanceTo(aimP) < 9 + d * .012); if (e) { h = { e }; break; }
    if (rival && rival.pos.distanceTo(aimP) < 5 * P.size + d * .012) { h = { rv: 1 }; break; }
    if (boss && aimP.y < 300 && hypot(boss.pos.x - aimP.x, boss.pos.z - aimP.z) < 42) { h = { boss }; break; } }
  return h;
}
function blink() {
  rivalDodged();
  const d = 60 + 45 * S.rank, a = P.pos.clone(); aimDir.set(0, 0, -1).applyQuaternion(camera.quaternion);
  if (!P.fly) { aimDir.y = max(aimDir.y, 0); aimDir.normalize(); }
  P.pos.addScaledVector(aimDir, d); P.pos.y = max(P.pos.y, groundY(P.pos)); const s = solid(tmp.copy(P.pos).setY(P.pos.y + .5)); if (s?.b) P.pos.y = s.b.h + .1;
  P.vel.addScaledVector(aimDir, topSpeed() * .25); for (let i = 0; i < 34; i++) sparks.add(t3.copy(a).lerp(P.pos, i / 34).add(V(0, 1, 0)), t2.randomDirection().multiplyScalar(3), .5, 1.6 * P.size, col()); wave(a, 10, .4, col(), aimDir); tone(300, .22, .25, 'sawtooth', 1700);
}
let fist = null;
const chargeRate = () => (.2 + S.rank * .05) * (1 + surge() * 4);
function punch(c) {
  aim(300); const o = P.pos.clone().setY(P.pos.y + 1.4 * P.size), d = aimP.clone().sub(o).normalize(), full = c >= 1;
  fist = { p: o, d, c, r: (4 + 34 * c * c) * (P.big ? 2 : 1) + S.rank * 2 * c, left: (50 + 1100 * c * c) * (.7 + S.rank * .12), n: 0 }; P.punchT = .3;
  wave(o.clone().addScaledVector(d, 3), 6 + 50 * c, .5, col(), d); if (c > .4) wave(o.clone().addScaledVector(d, 14), 90 * c, .8, C('#fff3dc'), d);
  boom(130 - 80 * c, .3 + 1.8 * c, .35 + .6 * c, 500 + 900 * c); shake = min(2, shake + .2 + 1.6 * c * c);
  if (full) { feat('punch'); $('flash').animate?.([{ opacity: calm ? .1 : .45 }, { opacity: 0 }], 350); }
  if (c > .5 && d.y > .2 && P.pos.y < 4000) { SU.cutD.value.copy(d); skyCut = { t: 0, r: .25 + .55 * c }; CU.hp.value.copy(o); CU.hd.value.copy(d); skyCut.h = 300 + 700 * c; feat('cloud'); }
  if (c > .5 && d.y < .15 && P.pos.y < 160 && hypot(d.x, d.z) > .3) { const l = hypot(d.x, d.z); FU.cut.value.set(o.x, o.z, d.x / l, d.z / l); seaCut = { t: 0, w: 14 + 44 * c, L: fist.left * 1.5 }; for (let i = 60; i < seaCut.L; i += 60) if (cellAt(o.x + d.x / l * i, o.z + d.z / l * i).type === 'water') { feat('sea'); break; } }
}
let skyCut = null, seaCut = null;
function updPunch(dt, wdt) {
  if (punching && !wasPunch) P.used = strike(); wasPunch = punching; if (!punching && P.used) { P.used = false; P.charge = 0; }
  if (punching && !P.dead && !P.used) { P.charge = min(1, (P.charge || 0) + dt * chargeRate()); if (P.charge > .08) { t3.set(.45, 1.3, .2).applyAxisAngle(t2.set(0, 1, 0), P.face).multiplyScalar(P.size).add(P.pos); for (let i = 0; i < 2; i++) { t2.randomDirection().multiplyScalar(P.size * (1 + P.charge * 3)); sparks.add(tmp.copy(t3).add(t2), t2.multiplyScalar(-3).add(P.vel), .3, (.2 + P.charge * .8) * P.size, col()); } if (P.charge >= 1) shake = max(shake, .45); if (ac && random() < .12) tone(120 + 500 * P.charge, .15, .05, 'sine', 160 + 700 * P.charge); } }
  else if (P.charge > 0) { punch(P.charge); P.charge = 0; }
  const was = P.ki || 0, on = (keys.KeyX) && !P.dead;
  P.ki = clamp(was + (on ? dt * .55 : -dt / 14), 0, 1);
  if (on) { addXp(topSpeed() * dt * .8); shake = max(shake, .25 + P.ki * .45); if (P.ground) for (let i = 0; i < 2; i++) dust.add(tmp.copy(P.pos).add(t3.set(rnd(-1, 1), 0, rnd(-1, 1)).setLength(rnd(2, 7) * P.size)), t2.set(0, rnd(4, 12), 0), 1, .5 * P.size, DUST, .5, -4, .7); if (ac && random() < .2) tone(70 + P.ki * 160, .25, .09, 'sawtooth', 90 + P.ki * 260);
    if (was < 1 && P.ki >= 1) { wave(P.pos, 60 + S.rank * 12, .9, col()); ball(P.pos, 14 + S.rank * 3, .5, col()); boom(60, 1.4, .9, 1400); shake = 1.4; for (const c of cars) if (c.p.distanceTo(P.pos) < 40 + S.rank * 6) fling(c, V(c.p.x - P.pos.x, 0, c.p.z - P.pos.z).setLength(40)); toast('', `Power level ${Math.round(level()).toLocaleString('en-US')}`); } }
  if (P.jc > 0) P.jc = min(1, P.jc + dt * .8);
  P.punchT = max(0, (P.punchT || 0) - dt);
  if (fist) { const f = fist; let go = 1700 * wdt; while (go > 0 && f.left > 0) { const s = min(go, f.r); go -= s; f.left -= s; f.p.addScaledVector(f.d, s); if (f.p.y < SEA) f.p.y = 1; hit(f.p, f.r, (12 + 320 * f.c * f.c) * might() / 3, f.c > .3); if (f.c < .3 && solid(f.p)) f.left = 0; if (f.c > .3) { sparks.add(f.p, t2.randomDirection().multiplyScalar(f.r), .5, f.r * .8, col()); if (groundY(f.p) === SEA && f.p.y < 170) for (const k of [-1, 1]) dust.add(tmp.set(f.p.x - f.d.z * k * f.r, 0, f.p.z + f.d.x * k * f.r), t2.set(-f.d.z * k * 18, 55, f.d.x * k * 18), 2, 26, SPRAY, 16, 34, .7); } if (++f.n % 3 === 0 && f.c > .3) wave(f.p, f.r * 1.8, .5, col(), f.d); } if (f.left <= 0) fist = null; }
  if (skyCut) { const k = skyCut; k.t += dt; SU.cutR.value = k.r * smooth(0, .9, k.t) * (1 - smooth(14, 24, k.t)); CU.hr.value = k.h * smooth(0, .9, k.t) * (1 - smooth(14, 24, k.t)); if (k.t > 24) { skyCut = null; CU.hr.value = 0; } }
  if (seaCut) { const k = seaCut; k.t += wdt; FU.cutW.value.set(k.w * smooth(0, .3, k.t) * (1 - smooth(5, 9, k.t)), min(k.L, k.t * 1700)); if (k.t > 9) { seaCut = null; FU.cutW.value.set(0, 0); } }
}
function slam() { if (P.ground) land_(max(60, P.vel.length())); else { P.slam = true; P.fly = false; P.vel.set(P.vel.x * .2, -max(160, topSpeed() * .9), P.vel.z * .2); tone(900, .5, .2, 'sawtooth', 100); } }
function land_(v) { P.slam = false; explode(P.pos.clone(), clamp((16 + v * .09) * (1 + S.rank * .16) * (P.big ? 1.8 : 1), 20, 520), col()); }
function thunder() { aim(); const p = aimP.clone(), n = 1 + floor(S.rank / 2); for (let i = 0; i < n; i++) setTimeout(() => { const q = p.clone().add(V(rnd(-1, 1), 0, rnd(-1, 1)).multiplyScalar(i * 22)); bolt(q.clone().add(V(rnd(-80, 80), 700, rnd(-80, 80))), q, '#bff4ff', 2); explode(q, 26 + 5 * reach(), C('#8fe9ff')); }, i * 90); }
let hole = null, novaW = null; const mets = [];
function singularity() {
  if (hole) return; aim(700); const g = new THREE.Group(), k = new THREE.Mesh(sph, new THREE.MeshBasicMaterial({ color: '#000' })), r1 = new THREE.Mesh(new THREE.RingGeometry(1.25, 2.6, 64), glow('#ffa050', .8)), r2 = new THREE.Mesh(new THREE.RingGeometry(1.03, 1.16, 64), glow('#fff2d0'));
  r1.rotation.x = 1.25; g.add(k, r1, r2); g.position.copy(aimP); g.position.y += 70; scene.add(g); hole = { g, r1, r2, t: 0, next: 0, R: min(420, 70 + 32 * reach()) }; tone(70, 5, .5, 'sawtooth', 30);
}
function meteors() { aim(2500); const p = aimP.clone(); for (let i = 0; i < 3 + S.rank; i++) { const q = p.clone().add(V(rnd(-1, 1), 0, rnd(-1, 1)).multiplyScalar(i * 32)); const m = new THREE.Mesh(new THREE.IcosahedronGeometry(9, 1), new THREE.MeshLambertMaterial({ color: '#3a2820', emissive: '#ff5a1a', emissiveIntensity: 1.6 })); const a = q.clone().add(V(500, 1100, 300)); m.position.copy(a); scene.add(m); mets.push({ m, a, q, t: -i * .16 }); } }
function genesis() { let n = 0; cellsIn(P.pos.x, P.pos.z, min(HALF * CELL, 1600), c => { for (const b of c.b) if (b.dead) { setB(c, b, false); n++; } }); wave(P.pos, 1600, 1.8, C('#a8ffd0')); if (shardList) { shardList = null; shards.visible = false; moon.visible = true; } toast('', n ? `${n} buildings raised from the rubble` : 'Nothing to rebuild yet'); [0, 1, 2, 3, 4].forEach(i => setTimeout(() => tone(SCALE[i + 2], .8, .14), i * 70)); }
function nova() { novaW = { p: P.pos.clone(), r: 0, R: min(HALF * CELL * .9, 700 + 130 * reach()), m: new THREE.Mesh(sph, glow(col(), .4)) }; scene.add(novaW.m); novaW.m.position.copy(novaW.p); boom(45, 3, 1, 1200); shake = 2; }
function nextSky() { skyI = (skyI + 1) % SKIES.length; toast('', SKIES[skyI].n); }

/* ---------- later powers ---------- */
const rock = new THREE.MeshLambertMaterial({ color: '#8a6f5c' }), iceM = new THREE.MeshPhongMaterial({ color: '#bfe8ff', emissive: '#2a6f96', specular: '#fff', shininess: 60 });
const SPN = 70, spikes = [rock, iceM].map(m => { const o = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 5).translate(0, .5, 0), m, SPN); o.frustumCulled = false; o.castShadow = true; o.instanceMatrix.array.fill(0); o.list = []; scene.add(o); return o; });
function spike(k, p, h) { const o = spikes[k]; o.list.push({ p: p.clone(), h, t: 0, e: new THREE.Euler(rnd(-.35, .35), rnd(0, 6), rnd(-.35, .35)) }); if (o.list.length > SPN) o.list.shift(); }
const shieldM = new THREE.Mesh(sph, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color() }, a: { value: 0 }, t: U.time }, vertexShader: 'varying vec3 n,v,p;void main(){p=position;vec4 q=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-q.xyz);gl_Position=projectionMatrix*q;}', fragmentShader: 'varying vec3 n,v,p;uniform vec3 c;uniform float a,t;void main(){float f=pow(clamp(1.-abs(dot(n,v)),0.,1.),2.2);vec2 q=vec2(atan(p.x,p.z+1e-4)*5.,p.y*9.);q.x+=.5*floor(q.y);vec2 h=abs(fract(q)-.5);float l=smoothstep(.4,.5,max(h.x,h.y));float s=.5+.5*sin(p.y*7.-t*5.);gl_FragColor=vec4(c,(f+l*(.12+.3*s)*.8)*a);}' })); shieldM.visible = false; scene.add(shieldM);
function shieldUp() { P.shield = 8; ripple(P.pos, .5); tone(260, .7, .25, 'sine', 900); wave(P.pos, 20 * P.size, .6, col()); }
// Thrown towers reuse the real building material, so what leaves the ground looks like what stood there
const throwPool = Array.from({ length: 4 }, () => { const g = cube.clone(); g.setAttribute('kind', new THREE.InstancedBufferAttribute(new Float32Array(1), 1)); const m = new THREE.InstancedMesh(g, cityMat, 1); m.setColorAt(0, DUST); m.instanceMatrix.array.fill(0); m.frustumCulled = false; m.castShadow = true; scene.add(m); return { m, on: false, p: V(), a: V(), q: V(), s: V(), e: new THREE.Euler() }; });
function hurl() {
  aim(2500); const T = throwPool.find(t => !t.on); if (!T) return; let best = null, bd = 1e9;
  cellsIn(P.pos.x, P.pos.z, 420, (c, X, Z) => { for (const b of c.b) if (!b.dead && b.h > 18 && b.w < 90) { const d = hypot(X + b.x - P.pos.x, Z + b.z - P.pos.z), toAim = hypot(X + b.x - aimP.x, Z + b.z - aimP.z); if (toAim > 60 && d < bd) { bd = d; best = { c, b, X, Z }; } } });
  if (!best) return toast('', 'Nothing nearby to throw'); const { c, b, X, Z } = best, h = min(b.h, 190); setB(c, b, true); b.f = 0; count('b', 1); S.smashed++;
  T.on = true; T.t = 0; T.a.set(X + b.x, h / 2, Z + b.z); T.q.copy(aimP); T.s.set(b.w, h, b.d); T.p.copy(T.a); T.r = clamp(b.w + h * .3, 40, 120); T.up = max(P.pos.y + 50, h + 70); T.m.geometry.attributes.kind.array[0] = b.k; T.m.geometry.attributes.kind.needsUpdate = true; T.m.setColorAt(0, b.col); T.m.instanceColor.needsUpdate = true; burst(dust, V(T.a.x, 4, T.a.z), 14, 30, 2.4, 26, DUST, 14, 0, .6); boom(45, 1.2, .8); shake = 1;
}
let frost = null, quakeW = null, bang = null; const twisters = [], team = [], blitzQ = []; let blitzT = 0;
function freeze() {
  aim(500); const d = aimP.clone().sub(P.pos).setY(0).normalize(), o = P.pos.clone(); if (d.lengthSq() < .5) d.set(-sin(P.yaw), 0, -cos(P.yaw)); const R = 160 + 22 * reach();
  for (let i = 0; i < 44; i++) { const k = random() ** .6, q = o.clone().addScaledVector(d, 10 + k * R).add(V(rnd(-1, 1), 0, rnd(-1, 1)).multiplyScalar(8 + k * R * .4)); q.y = groundY(q); if (!solid(tmp.copy(q).setY(1))) spike(1, q, rnd(4, 9 + k * 26)); burst(sparks, q.setY(q.y + 3), 1, 14, .9, 4, C('#bfe8ff'), 0, 4); }
  for (const e of foes) if (e.pos.distanceTo(o) < R * 1.8) { e.ice = 6; hurtFoe(e, 10 * might()); } if (boss && hypot(boss.pos.x - o.x, boss.pos.z - o.z) < R * 2.5) { boss.ice = 6; toast('', 'Frozen: double damage'); }
  if (rival && !rival.out && rival.st !== 'enter' && rival.pos.distanceTo(o) < R && !rival.sh && rival.st !== 'open' && trick()) { rival.vel.set(0, 0, 0); rival.left = 0; rivalState('open'); rival.done = 0; rival.next = 1.6; toast('', 'Frozen. Hit now!'); }
  FU.ice.value.set(o.x + d.x * R * .5, o.z + d.z * R * .5, 0, 1); frost = { t: 0, R: R * .95 }; ripple(P.pos, .5); wave(o, R, .8, C('#bfe8ff')); tone(1500, .9, .2, 'sine', 300); boom(120, .8, .4, 2400);
}
function quake() { quakeW = { p: P.pos.clone().setY(groundY(P.pos)), r: 10, R: min(900, 160 + 60 * reach()), n: 0 }; boom(38, 3, 1); shake = 2; ripple(P.pos, .8); }
const twM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: U.time, tex: { value: softTex }, hor: SU.hor }, vertexShader: 'varying vec2 q;varying float h;uniform float t;void main(){q=uv;h=uv.y;vec3 p=position;p.x+=sin(t*2.+h*5.)*14.*h;p.z+=cos(t*1.7+h*4.)*14.*h;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}', fragmentShader: `varying vec2 q;varying float h;uniform float t;uniform sampler2D tex;uniform vec3 hor;void main(){float n=texture2D(tex,vec2(q.x*.0313*2.-t*.05,h*.06+q.x*.0313-t*.02)).r*.6+texture2D(tex,vec2(q.x*.0625*2.-t*.1,h*.14)).r*.4;gl_FragColor=vec4(mix(vec3(.16,.13,.12),hor*.8,n),smoothstep(.25,.75,n)*smoothstep(1.,.7,h)*.85);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }` }), twG = new THREE.CylinderGeometry(70, 9, 300, 28, 24, true).translate(0, 150, 0);
function tornado() { aim(900); for (let i = 0; i < (S.rank >= 10 ? 3 : 1); i++) { const m = new THREE.Mesh(twG, twM); m.frustumCulled = false; m.position.copy(P.pos).setY(0); const d = aimP.clone().sub(P.pos).setY(0); if (d.lengthSq() < 1) d.set(-sin(P.yaw), 0, -cos(P.yaw)); d.normalize().applyAxisAngle(V(0, 1, 0), (i - (S.rank >= 10 ? 1 : 0)) * .5); m.position.addScaledVector(d, 70); m.scale.setScalar(.01); scene.add(m); twisters.push({ m, d, t: 0, n: 0 }); } boom(50, 3, .7, 900); }
const cloneG = mergeGeometries([new THREE.CapsuleGeometry(.27, .5, 4, 8).translate(0, 1.25, 0), new THREE.SphereGeometry(.18, 10, 8).translate(0, 1.85, 0), new THREE.CapsuleGeometry(.09, .75, 3, 6).translate(-.16, .45, 0), new THREE.CapsuleGeometry(.09, .75, 3, 6).translate(.16, .45, 0), new THREE.CapsuleGeometry(.07, .6, 3, 6).rotateX(PI / 2).translate(.4, 1.5, -.35), new THREE.CapsuleGeometry(.07, .6, 3, 6).translate(-.42, 1.2, 0)]);
function clones() { for (const c of team) killFx({ mesh: c.m }); team.length = 0; const n = min(10, S.rank); for (let i = 0; i < n; i++) { const m = new THREE.Mesh(cloneG, glow(col(), .75)); m.position.copy(P.pos); scene.add(m); team.push({ m, i, n, t: 12, hit: rnd(0, .6) }); } wave(P.pos, 16, .5, col()); tone(400, .5, .2, 'triangle', 1200); }
function blitz() { blitzQ.length = 0; for (const e of [...foes].sort((a, b) => a.pos.distanceTo(P.pos) - b.pos.distanceTo(P.pos))) if (e.pos.distanceTo(P.pos) < 2500) blitzQ.push(e); if (boss && !boss.fall && boss.pos.distanceTo(P.pos) < 3000) for (let i = 0; i < 6; i++) blitzQ.push('boss'); if (blitzQ.length < 5) { const f = V(-sin(P.yaw), 0, -cos(P.yaw)), l = []; cellsIn(P.pos.x, P.pos.z, 700, (c, X, Z) => { for (const b of c.b) if (!b.dead && b.h > 30) { const q = V(X + b.x, min(b.h * .6, 120), Z + b.z), d = q.clone().sub(P.pos); if (d.normalize().dot(f) > .6) l.push({ c, b, q, d: q.distanceTo(P.pos) }); } }); blitzQ.push(...l.sort((a, b) => a.d - b.d).slice(0, 10)); } blitzT = 0; if (blitzQ.length) P.fly = true; }
function streak(a, b, w, life, c) { const m = new THREE.Mesh(beam.geometry, glow(c)); m.frustumCulled = false; m.position.copy(a); m.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); const L = a.distanceTo(b); addFx(m, life, (f, k) => { m.scale.set(w * (1 - k), L, w * (1 - k)); m.material.opacity = 1 - k; }); }
function warp() {
  aimDir.set(0, 0, -1).applyQuaternion(camera.quaternion); if (P.pos.y < 40) aimDir.y = max(aimDir.y, .01); aimDir.normalize(); const a = P.pos.clone().setY(P.pos.y + P.size), d = aimDir.clone(), L = 3200; P.fly = true;
  for (let i = 60; i < L; i += 45) { t3.copy(a).addScaledVector(d, i); if (t3.y < 0 || t3.y > 1010) continue; hit(t3.clone(), 24, 60 * might(), true); }
  P.pos.addScaledVector(d, L); P.pos.y = max(P.pos.y, 12); const q = solid(P.pos); if (q?.b) P.pos.y = q.b.h + 2; streak(a, P.pos, 9, 1.1, col()); streak(a, P.pos, 3, 1.6, C('#fff')); P.vel.copy(d).multiplyScalar(topSpeed() * 1.4); P.over = 3; camera.fov = 118; ripple(P.pos, 1); boom(50, 2.2, 1, 2200); shake = 2; $('flash').animate?.([{ opacity: calm ? .1 : .6 }, { opacity: 0 }], 450);
}
function bigBang() { bang = { t: 0, m: new THREE.Mesh(sph, glow('#fff')) }; scene.add(bang.m); tone(40, 1.6, .5, 'sawtooth', 900); }
function updPowers(dt, wdt) {
  for (const k of ['shield', 'ghost']) if (P[k] > 0 && (P[k] -= dt) <= 0) { P[k] = 0; if (k === 'ghost') { const q = solid(tmp.copy(P.pos).setY(P.pos.y + .5)); if (q?.b) P.pos.y = q.b.h + .1; } }
  shieldM.visible = P.shield > 0; if (shieldM.visible) { shieldM.position.copy(P.pos).setY(P.pos.y + P.size); shieldM.scale.setScalar(3.4 * P.size * smooth(0, .3, 8 - P.shield)); shieldM.material.uniforms.c.value.copy(col()); shieldM.material.uniforms.a.value = min(1, P.shield) * .9; for (const e of foes) if (e.pos.distanceTo(P.pos) < 8 + 4 * P.size) hurtFoe(e, 1e9); }
  spikes.forEach(o => { let i = 0; o.list = o.list.filter(s => (s.t += wdt) < 6); for (; i < SPN; i++) { const s = o.list[i]; if (s) { const k = smooth(0, .18, s.t) * (1 - smooth(5, 6, s.t)); M4.compose(s.p, Q.setFromEuler(s.e), t2.set(s.h * .24, max(.01, s.h * k), s.h * .24)); } else M4.makeScale(0, 0, 0); o.setMatrixAt(i, M4); } o.instanceMatrix.needsUpdate = true; });
  for (const T of throwPool) { if (!T.on) continue; T.t += wdt; const u = smooth(0, .75, T.t), f = clamp((T.t - .85) / .7, 0, 1); T.p.copy(T.a); T.p.y = lerp(T.a.y, T.up + T.s.y / 2, u); if (f) T.p.lerp(T.q, f * f); T.e.set(f * 2.2, 0, f * 1.4 + sin(T.t * 9) * .02); M4.compose(T.p, Q.setFromEuler(T.e), T.s); if (f >= 1) { T.on = false; M4.makeScale(0, 0, 0); explode(T.q.clone(), T.r + 6 * reach()); hit(T.q, T.r, 40 * might(), true); rubble(T.q, 40, 7, V(0, 30, 0), DUST); } T.m.setMatrixAt(0, M4); T.m.instanceMatrix.needsUpdate = true; }
  if (frost) { frost.t += wdt; FU.ice.value.z = frost.R * smooth(0, .7, frost.t); FU.ice.value.w = 1 - smooth(12, 16, frost.t); if (frost.t > 16) { frost = null; FU.ice.value.w = 0; } }
  if (quakeW) { const q = quakeW; q.r += wdt * 330; shake = max(shake, 1); if ((q.n -= wdt) < 0) { q.n = .07; for (let i = 0; i < 9; i++) { const a = random() * 6.28, p = tmp.set(q.p.x + cos(a) * q.r, 0, q.p.z + sin(a) * q.r).clone(); if (groundY(p) === SEA) burst(dust, p, 2, 40, 1.4, 12, SPRAY, 8, 20, .7); else { spike(0, p, rnd(8, 26)); burst(dust, p, 1, 14, 1.6, 12, DUST, 9, 0, .5); } hit(p, 26, 8 * might(), true); } } if (q.r > q.R) quakeW = null; }
  for (let i = twisters.length; i--;) { const w = twisters[i]; w.t += wdt; w.m.position.addScaledVector(w.d, 75 * wdt); w.m.scale.setScalar(max(.01, smooth(0, 1.2, w.t) * (1 - smooth(9, 10.5, w.t)) * (.8 + S.rank * .05))); if ((w.n -= wdt) < 0) { w.n = .16; const p = w.m.position; hit(tmp.copy(p).setY(2).clone(), 34 + S.rank * 2, 9 * might(), true); const g = groundY(p) === SEA; for (let k = 0; k < 4; k++) dust.add(t3.copy(p).add(V(rnd(-24, 24), rnd(0, 20), rnd(-24, 24))), t2.set(rnd(-30, 30), rnd(20, 60), rnd(-30, 30)), 1.8, 16, g ? SPRAY : DUST, 12, 0, .5); } if (w.t > 10.5) { scene.remove(w.m); twisters.splice(i, 1); } }
  for (let i = team.length; i--;) { const c = team[i]; c.t -= dt; const a = c.i / c.n * 6.28 + U.time.value * .9, R = (4 + c.n * .5) * P.size, tgt = (rival && !rival.out ? rival : null) || foes.find((e, j) => j % c.n === c.i % max(1, foes.length)) || (boss && !boss.fall ? boss : null); t3.copy(P.pos).add(t2.set(cos(a) * R, 1.5 * P.size + sin(a * 2) * 2, sin(a) * R)); c.m.position.lerp(t3, 1 - exp(-dt * 14)).addScaledVector(P.vel, dt * .7); if (c.m.position.distanceTo(P.pos) > 60 * P.size) c.m.position.copy(t3); c.m.scale.setScalar(P.size); c.m.material.color.copy(col()); c.m.material.opacity = min(1, c.t) * .75; c.m.rotation.set(0, P.face, 0); if ((c.hit -= wdt) < 0) { c.hit = .55; let q = null; if (tgt) q = tmp.copy(tgt.pos).setY(tgt === boss ? 170 : tgt.pos.y).clone(); if (q && q.distanceTo(P.pos) < 1200) { bolt(c.m.position.clone().setY(c.m.position.y + P.size), q, col(), .35); if (tgt === boss) { boss.hitT = 0; hurtBoss(9 * might()); } else if (tgt === rival) rivalHit(10 * might()); else hurtFoe(tgt, 22 * might()); } } if (c.t <= 0) { killFx({ mesh: c.m }); team.splice(i, 1); } }
  if (blitzQ.length && (blitzT -= dt) < 0) { blitzT = .085; const e = blitzQ.shift(), a = P.pos.clone(), q = e === 'boss' ? boss && !boss.fall ? boss.pos.clone().add(V(rnd(-50, 50), rnd(90, 240), rnd(-50, 50))) : null : e.pos ? (e.gone ? null : e.pos.clone()) : e.b.dead ? null : e.q; if (q) { P.pos.copy(q); P.vel.multiplyScalar(.3); streak(a, q, .9 * P.size, .4, col()); wave(q, 22, .35, col()); ball(q, 14, .3, col()); ripple(q, .3); boom(rnd(110, 170), .3, .5); if (e === 'boss') { boss.hitT = 0; hurtBoss(45 * might()); } else if (e.pos) hurtFoe(e, 1e9); else smashB(e.c, e.b); } if (!blitzQ.length) P.vel.set(0, 12, 0); }
  if (bang) { const b = bang; b.t += dt; b.m.position.copy(P.pos).setY(P.pos.y + P.size); if (b.t < 1.4) { b.m.scale.setScalar(max(.1, 60 * (1 - b.t / 1.4))); b.m.material.opacity = b.t / 1.4 * .6; shake = max(shake, b.t); for (let i = 0; i < 6; i++) { t3.randomDirection().multiplyScalar(70); sparks.add(tmp.copy(b.m.position).add(t3), t3.clone().multiplyScalar(-1.7), .6, 6, col()); } } else if (!b.go) { b.go = 1; b.m.visible = false; $('flash').animate?.([{ opacity: calm ? .2 : 1 }, { opacity: calm ? .1 : .8, offset: .4 }, { opacity: 0 }], 1600); for (const e of foes) hurtFoe(e, 1e12); if (boss) { boss.hitT = 0; hurtBoss(400 * might()); } if (novaW) scene.remove(novaW.m); nova(); novaW.R = HALF * CELL * .85; ripple(P.pos, 1); for (let i = 0; i < 4; i++) wave(P.pos, 400 + i * 500, 1.4 + i * .3, col()); toast('Big Bang', 'A new world is on its way'); } else if (b.t > 8) { killFx({ mesh: b.m }); bang = null; genesis(); } }
}

/* ---------- sparks, challenges, records and landmarks ---------- */
let orbHum = 0;
function updOrbs() { const mid = tmp.copy(prev).add(P.pos).multiplyScalar(.5).clone(), seg = P.pos.clone().sub(prev), L = seg.length(), R = 9 + S.rank * 3 + 4 * P.size; if (L > 3000) return; cellsIn(mid.x, mid.z, min(R + L / 2, 700), c => { for (let k = 0; k < 2; k++) { const p = orbPos(c, k, orbV); if (!p) continue; const u = L ? clamp(t3.copy(p).sub(prev).dot(seg) / (L * L), 0, 1) : 0; if (t3.copy(prev).addScaledVector(seg, u).distanceTo(p) > R) continue; taken.add(p.key); refill(orbs, c); count('orb', 2); gain(.012); burst(sparks, p, 10, 18, .7, 2, C('#ffd23f')); tone(SCALE[orbHum++ % 8] * 2, .3, .14); } }); if (taken.size > 4000) taken.clear(); }
const CH = [
  { k: 'b', n: () => 10 + S.rank * 5, s: 40, t: n => `Level ${n} buildings` }, { k: 'gate', n: () => 4, s: 45, t: n => `Fly through ${n} gates` }, { k: 'orb', n: () => 6 + S.rank, s: 50, t: n => `Collect ${n} gold sparks` },
  { k: 'foe', n: () => 3 + floor(S.rank / 3), s: 60, r: 1, t: n => `Destroy ${n} drones` }, { k: 'fast', n: () => 8, s: 40, t: n => `Hold near top speed for ${n} seconds` }, { k: 'sea', n: () => 12, s: 60, t: n => `Skim the sea at speed for ${n} seconds` },
  { k: 'high', n: () => 6, s: 60, r: 2, t: n => `Stay above 4,000 m for ${n} seconds` }, { k: 'skim', n: () => 10, s: 50, t: n => `Skim past ${n} buildings` },
  { k: 'swing', n: () => 8, s: 60, t: n => `Swing ${n} times` }, { k: 'glide', n: () => 12, s: 70, t: n => `Glide for ${n} seconds` }
];
let ch = null, chT = 6, skimT = 0, speedTier = 0, wakeT = 0;
const TIERS = [[343, 'Supersonic'], [1715, 'Hypersonic'], [3430, 'Meteoric'], [7900, 'Orbital'], [11200, 'Escape velocity'], [16700, 'Interstellar'], [25000, 'Beyond physics']];
function updGoals(dt) {
  const v = P.vel.length(); if ((combo.t -= dt) < 0) combo.n = 0; updOrbs();
  // Skimming past walls at speed
  skimT -= dt; if (skimT < 0 && v > 60 && P.pos.y < 1010 && !P.ghost) for (const s of [-1, 1]) { t3.set(cos(P.yaw) * s, 0, -sin(P.yaw) * s).multiplyScalar(9 * P.size + 5).add(P.pos); if (solid(t3)?.b) { skimT = .35; count('skim', 1); gain(.003); for (let i = 0; i < 5; i++) sparks.add(t3, t2.set(rnd(-9, 9), rnd(0, 14), rnd(-9, 9)).addScaledVector(P.vel, .5), .4, 1.2, C('#ffd9a0')); break; } }
  recCd -= dt; pot = min(.5, pot + dt * .014); if (v > max(60, S.best)) { if (recCd < 0 && v > S.best * 1.08) { recCd = 25; recT = 2.5; gain(.1); } S.best = v; } recT = max(0, recT - dt); // one paid record per run, not one per frame of acceleration
  let ti = 0; for (const [m] of TIERS) if (v >= m) ti++; if (ti > speedTier) { ripple(P.pos, .4 + ti * .1); toast(TIERS[ti - 1][1], `${Math.round(v * 3.6).toLocaleString('en-US')} km/h`); if (ti > (S.tier || 0)) { S.tier = ti; gain(.2); } if (ti >= 5) feat('escape'); for (let i = 0; i < 2 + ti; i++) wave(P.pos.clone().addScaledVector(P.vel, -.012 * i), 40 + 24 * i, .7 + .1 * i, col(), P.vel.clone().normalize()); } if (ti > speedTier || (ti < speedTier && v < TIERS[speedTier - 1][0] * .7)) speedTier = ti;
  // Low, fast passes tear up whatever is below
  if ((wakeT -= dt) < 0 && v > 500 && P.pos.y < 70) { wakeT = .07; for (const c of cars) if (hypot(c.p.x - P.pos.x, c.p.z - P.pos.z) < 50) fling(c, V(c.p.x - P.pos.x, 0, c.p.z - P.pos.z).setLength(rnd(20, 50)).addScaledVector(P.vel, .04)); const sea = groundY(P.pos) === SEA; for (const k of [-1, 1]) dust.add(t3.set(P.pos.x + cos(P.yaw) * k * 6, sea ? SEA : .5, P.pos.z - sin(P.yaw) * k * 6), t2.set(cos(P.yaw) * k * 26, rnd(12, 34), -sin(P.yaw) * k * 26), 1.6, 9, sea ? SPRAY : DUST, 12, 14, .55); }
  // Rotating challenges
  if (!ch) { if ((chT -= dt) < 0) { const l = CH.filter(c => (c.r || 0) <= S.rank && c.k !== S.lastCh), c = l[floor(random() * l.length)]; ch = { c, n: c.n(), p: 0, t: c.s, from: stat[c.k] || 0 }; S.lastCh = c.k; tone(660, .2, .12); } }
  else { const c = ch, k = c.c.k; c.t -= dt; if (k === 'fast') { if (v > topSpeed() * .85) c.p += dt; } else if (k === 'sea') { if (v > 40 && groundY(P.pos) === SEA && P.pos.y < 14) c.p += dt; } else if (k === 'glide') { if (P.gl > 0) c.p += dt; } else if (k === 'high') { if (P.pos.y > 4000) c.p += dt; } else c.p = (stat[k] || 0) - c.from; if (c.p >= c.n) { ch = null; chT = 3; combo.n += 10; combo.t = 5; gain(.3); toast('Challenge won', 'A third of a rank and a bigger combo'); [0, 2, 4, 7].forEach((q, i) => setTimeout(() => tone(SCALE[q] * 2, .4, .16), i * 70)); } else if (c.t <= 0) { ch = null; chT = 4; } }
  // Landmarks
  const w = HALF * CELL * .74; let near = null, nd = 1e9; MARKS.forEach((m, i) => { const o = farMarks[i], x = (m.x - offX) * CELL, z = (m.z - offZ) * CELL, d = hypot(x - P.pos.x, z - P.pos.z); o.position.set(x, -4, z); o.material.color.copy(o.userData.c).multiplyScalar(.45).lerp(sky.hor, 1 - .6 * exp(-((d / 9000) ** 2))); o.visible = !tun && markHere(m) && max(abs(x - P.pos.x), abs(z - P.pos.z)) > w; if (!era && !S.found[m.n]) { if (d < 420 + m.r * 90 && P.pos.y < 2500) { S.found[m.n] = 1; toast(m.n, 'Landmark found. You can now travel here from the map.'); gain(.5); wave(P.pos, 200, 1.4, C('#ffd23f')); [0, 2, 4, 6].forEach((q, i) => setTimeout(() => tone(SCALE[q], .7, .16), i * 110)); if (MARKS.every(q => S.found[q.n])) feat('marks'); save(); } else if (d < nd) { nd = d; near = { m, x, z, d }; } } }); nearMark = near;
  const e = MARKS[2], ex = (e.x - offX) * CELL, ez = (e.z - offZ) * CELL; if (random() < dt * 7 && !tun && hypot(ex - P.pos.x, ez - P.pos.z) < 5000) { t3.set(ex + rnd(-70, 70), 620, ez + rnd(-70, 70)); dust.add(t3, t2.set(rnd(10, 40), rnd(50, 90), rnd(-14, 14)), 9, 90, C('#3a2c2a'), 26, 0, .55); burst(sparks, t3, 2, 60, 2.5, 16, FIRE, 0, 22); }
}
let recT = 0, recCd = 10, nearMark = null;
// Burning footprints left by a fast runner
const FN = 160, fireG = new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), fireA = new THREE.InstancedBufferAttribute(new Float32Array(FN), 1); fireG.setAttribute('life', fireA);
const fire = new THREE.InstancedMesh(fireG, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: U.time, c: { value: new THREE.Color() }, tex: { value: softTex } }, vertexShader: 'attribute float life;varying float L;varying vec2 q,w;void main(){L=life;q=uv;vec4 p=instanceMatrix*vec4(position,1.);w=p.xz;gl_Position=projectionMatrix*modelViewMatrix*p;}', fragmentShader: 'varying float L;varying vec2 q,w;uniform float t;uniform vec3 c;uniform sampler2D tex;void main(){float n=texture2D(tex,w*.004+vec2(0.,t*.02)).r*.6+texture2D(tex,w*.012-t*.03).r*.4;float e=1.-abs(q.x-.5)*2.;float f=smoothstep(1.-L*.95,1.15,n+e*.55);gl_FragColor=vec4(mix(c,vec3(1.,.85,.5),f*.6)*1.6,f*.6*min(1.,L*2.));}' }), FN); fire.frustumCulled = false; fire.instanceMatrix.array.fill(0); scene.add(fire); let fireI = 0; const fireP = V();
function updFire(dt) { for (let i = 0; i < FN; i++) fireA.array[i] = max(0, fireA.array[i] - dt * .4); fireA.needsUpdate = true; fire.material.uniforms.c.value.copy(col()); const v = P.vel.length(), d = hypot(P.pos.x - fireP.x, P.pos.z - fireP.z); if (P.ground && v > 90 && !P.wall && d > 3) { if (d < 700 && abs(P.pos.y - fireP.y) < 2) { t3.copy(P.pos).sub(fireP).setY(0); M4.compose(tmp.copy(P.pos).add(fireP).multiplyScalar(.5).setY(P.pos.y + .12 + (fireI % 5) * .01), Q.setFromAxisAngle(t2.set(0, 1, 0), Math.atan2(t3.x, t3.z)), t2.set((1.1 + min(3, v * .002)) * P.size, 1, d * 1.05)); fire.setMatrixAt(fireI, M4); fireA.array[fireI] = 1; fire.instanceMatrix.needsUpdate = true; fireI = (fireI + 1) % FN; } fireP.copy(P.pos); } else if (!P.ground) fireP.set(1e7, 0, 0); }
// Shock cone and, past God, orbiting rings
const cone = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 40, 1, true).translate(0, -.5, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color() }, a: { value: 0 }, t: U.time, tex: { value: softTex } }, vertexShader: 'varying vec3 n,v;varying vec2 q;void main(){q=uv;vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec3 n,v;varying vec2 q;uniform vec3 c;uniform float a,t;uniform sampler2D tex;void main(){float f=pow(clamp(1.-abs(dot(n,v)),0.,1.),3.);float s=texture2D(tex,vec2(q.x*.125*4.,q.y*.03+t*.12)).r;gl_FragColor=vec4(c,(f*.7+s*s*.35)*a*smoothstep(0.,.35,q.y));}' })); cone.frustumCulled = false; scene.add(cone);
const rings = [0, 1, 2].map(i => { const m = new THREE.Mesh(new THREE.TorusGeometry(1.7 + i * .5, .022, 6, 80), glow('#fff', .8)); scene.add(m); return m; });
function updSpeedFx() { const v = P.vel.length(), k = max(0, 1 - abs(v - 400) / 170) + smooth(1500, 9000, v) * .55; cone.visible = v > 230 && body.visible; if (cone.visible) { cone.position.copy(P.pos).setY(P.pos.y + P.size).addScaledVector(P.vel, 2.4 * P.size / v); cone.quaternion.setFromUnitVectors(t2.set(0, 1, 0), t3.copy(P.vel).normalize()); const w = (3 + 3 * smooth(600, 300, v)) * P.size; cone.scale.set(w, (4 + min(22, v * .004)) * P.size, w); cone.material.uniforms.a.value = min(1, k) * .55 * rnd(.8, 1); cone.material.uniforms.c.value.copy(col()); }
  rings.forEach((m, i) => { m.visible = S.rank > GOD + i * 2 && body.visible; if (m.visible) { m.position.copy(P.pos).setY(P.pos.y + 1.1 * P.size); m.scale.setScalar(P.size); m.rotation.set(U.time.value * (1.1 + i * .4) + i, U.time.value * (.8 - i * .5), i); m.material.color.copy(col()); } }); }

/* ---------- traffic ---------- */
const CN = low ? 40 : 110, carMesh = new THREE.InstancedMesh(parts([[2, .8, 4.6, 0, .8, 0, '#fff'], [1.7, .7, 2.3, 0, 1.5, .2, '#2a3a40'], [1.6, .2, .1, 0, .9, -2.33, '#fff6d8'], [1.8, .2, .1, 0, .95, 2.33, '#ff2a1a']]), vmat, CN); carMesh.frustumCulled = false; carMesh.castShadow = true; scene.add(carMesh);
const cars = Array.from({ length: CN }, (_, i) => { carMesh.setColorAt(i, [...BOX, ...PAL][i % 14]); return { p: V(1e6), v: V(), e: new THREE.Euler(), loose: 0, ax: 0, d: 1, s: 12 }; });
function spawnCar(c) { const i = Math.round(P.pos.x / CELL) + floor(rnd(-4, 5)), j = Math.round(P.pos.z / CELL) + floor(rnd(-4, 5)); c.loose = 0; c.ax = random() < .5 ? 0 : 1; c.d = random() < .5 ? 1 : -1; c.s = rnd(9, 22); const e = 60 - c.d * 4 * (c.ax ? 1 : -1); c.p.set(i * CELL + (c.ax ? e : rnd(-45, 45)), 0, j * CELL + (c.ax ? rnd(-45, 45) : e)); c.e.set(0, c.ax ? (c.d > 0 ? PI : 0) : (c.d > 0 ? -PI / 2 : PI / 2), 0); if (era === 3) { c.p.y = 14 + 22 * floor(rnd(0, 6)); c.s *= 4; } if (!paved(c.p)) c.p.x = 1e6; }
const paved = p => { const t = cellAt(p.x, p.z).type; return t !== 'water' && t !== 'wild'; };
function fling(c, v) { if (c.loose) return; c.loose = 6; c.v.copy(v); c.v.y = rnd(15, 45); }
function updCars(dt) {
  cars.forEach((c, i) => {
    if (hypot(c.p.x - P.pos.x, c.p.z - P.pos.z) > 600) { if (P.pos.y < 900) spawnCar(c); }
    else if (c.loose) { c.loose -= dt; c.v.y -= 32 * dt; c.p.addScaledVector(c.v, dt); c.e.x += dt * 4; c.e.z += dt * 3; if (c.p.y < 0) { c.p.y = 0; c.v.multiplyScalar(.5); c.v.y = abs(c.v.y) * .6; } if (c.loose <= 0) c.p.x = 1e6; }
    else { c.ax ? c.p.z += c.d * c.s * dt : c.p.x += c.d * c.s * dt; if (!paved(c.p)) c.p.x = 1e6; else if (c.p.distanceTo(P.pos) < 5 * P.size + 3 && P.vel.length() > 50) { fling(c, P.vel.clone().clampLength(20, 90)); boom(140, .3, .3); } }
    M4.compose(c.p, Q.setFromEuler(c.e), t2.set(1, 1, 1)); carMesh.setMatrixAt(i, M4);
  }); carMesh.instanceMatrix.needsUpdate = true;
}

/* ---------- opponents ---------- */
const foes = [], shots = []; let foeT = 15, boss = null, bossT = 60;
const foeGeo = parts([[3, 3, 3, 0, 0, 0, '#22343a'], [9, .6, 2.4, 0, .6, .5, '#e9dfcc'], [1, 3, 4, -4.8, 0, .4, '#22343a'], [1, 3, 4, 4.8, 0, .4, '#22343a']]), shotMat = new THREE.MeshBasicMaterial({ color: '#ff5030' });
function spawnFoe() { const m = new THREE.Mesh(foeGeo, vmat), eye = new THREE.Mesh(new THREE.SphereGeometry(.9, 10, 8), shotMat); eye.position.z = -1.5; m.add(eye); const d = P.vel.length() > 30 ? P.vel.clone().normalize() : V(sin(random() * 6.3), .1, cos(random() * 6.3)); m.position.copy(P.pos).addScaledVector(d, 350 + P.vel.length() * 1.2).add(V(rnd(-120, 120), rnd(20, 90), rnd(-120, 120))); m.position.y = max(m.position.y, 40); scene.add(m); foes.push({ pos: m.position, m, hp: 20 * 1.32 ** S.rank, t: rnd(1, 3), o: V().randomDirection() }); }
function hurtFoe(e, d) { e.hp -= d; if (e.hp > 0 || e.gone) return; e.gone = 1; scene.remove(e.m); ball(e.pos, 16, .5, FIRE); burst(sparks, e.pos, 24, 60, .8, 3, FIRE, 0, 20); boom(150, .5, .5); count('foe', 4); gain(.04); }
function shoot(p, sp, r, dmg) { const m = new THREE.Mesh(sph, shotMat); m.scale.setScalar(r); m.position.copy(p); scene.add(m); shots.push({ m, r, dmg, v: P.pos.clone().add(V(0, P.size, 0)).addScaledVector(P.vel, .25).sub(p).setLength(sp), t: 6 }); }
const stone = parts([[70, 90, 44, 0, 175, 0, '#3b4a4c'], [54, 26, 40, 0, 120, 0, '#2b3739'], [30, 34, 30, 0, 238, -4, '#4c5d5f'], [40, 34, 44, -52, 208, 0, '#4c5d5f'], [40, 34, 44, 52, 208, 0, '#4c5d5f'], [24, 100, 26, -56, 145, 0, '#2b3739'], [24, 100, 26, 56, 145, 0, '#2b3739'], [32, 34, 34, -56, 90, -4, '#4c5d5f'], [32, 34, 34, 56, 90, -4, '#4c5d5f']]), legG = parts([[28, 110, 30, 0, -55, 0, '#2b3739'], [36, 18, 50, 0, -104, -6, '#4c5d5f']]);
function spawnBoss() { const g = new THREE.Group(), core = new THREE.Mesh(sph, new THREE.MeshBasicMaterial({ color: '#ff5030' })), L = new THREE.Mesh(legG, vmat), Rr = new THREE.Mesh(legG, vmat), eyes = new THREE.Mesh(new THREE.BoxGeometry(18, 4, 2), core.material), t = new THREE.Mesh(stone, vmat); core.position.set(0, 185, -20); core.scale.setScalar(13); eyes.position.set(0, 241, -19.5); L.position.set(-20, 113, 0); Rr.position.set(20, 113, 0); t.castShadow = L.castShadow = Rr.castShadow = true; g.add(t, core, L, Rr, eyes); const a = P.yaw; g.position.set(P.pos.x - sin(a) * 800, 0, P.pos.z - cos(a) * 800); scene.add(g); const hp = 500 * 1.4 ** S.rank * 1.2 ** S.asc; boss = { g, pos: g.position, core, L, R: Rr, hp, full: hp, t: 3, hitT: 0, fall: 0 }; toast('Colossus', 'It came because it felt you. Ram it at full speed.'); boom(35, 2.5, 1); }
function hurtBoss(d) { if (!boss || boss.fall || boss.hitT > 0) return; if (boss.ice > 0) d *= 2; boss.hp -= d; boss.hitT = .08; if (boss.hp <= 0) { boss.fall = .01; boom(40, 3, 1); feat('titan'); if (++S.titans >= 3) feat('titan3'); count('boss', 20); gain(.5); } }
function updFoes(dt, wdt) {
  foeT -= wdt; if (foeT <= 0 && P.pos.y < 9000) { foeT = max(2, 9 - S.rank * .7); if (S.rank && !rival && foes.length < 3 + S.rank) spawnFoe(); }
  for (let i = foes.length; i--;) { const e = foes[i], d = e.pos.distanceTo(P.pos); if (e.ice > 0) { e.ice -= wdt; e.pos.y = max(2, e.pos.y - 30 * wdt); if (d < 8 + 4 * P.size && P.vel.length() > 45) hurtFoe(e, 1e9); if (!e.gone) continue; } if (e.gone || d > 2600) { scene.remove(e.m); foes.splice(i, 1); continue; }
    t2.copy(P.pos).addScaledVector(e.o, 70 + 5 * P.size); t2.y = max(t2.y + 15, 25); e.pos.addScaledVector(t2.sub(e.pos).clampLength(0, 70 + S.rank * 14), wdt * .9); e.m.lookAt(P.pos); e.m.rotateY(PI);
    if (d < 8 + 4 * P.size && P.vel.length() > 45) hurtFoe(e, 999);
    e.t -= wdt; if (e.t < 0 && d < 420) { e.t = rnd(1.6, 3.6); shoot(e.pos, 110 + S.rank * 22, 1.3, 7); tone(500, .18, .07, 'square', 180); } }
  const field = S.rank >= 5 || P.ki > .5 ? (2 + S.rank * .9) * P.size : 0; // a strong aura burns shots, and later drones, before they touch you
  if (S.rank >= 8) for (const e of foes) if (e.pos.distanceTo(P.pos) < 60 * P.size) hurtFoe(e, 1e9);
  for (let i = shots.length; i--;) { const s = shots[i]; s.t -= wdt; s.m.position.addScaledVector(s.v, wdt); t2.copy(P.pos).setY(P.pos.y + P.size); const h = s.m.position.distanceTo(t2) < s.r + 1.4 * P.size; if (h) hurt(s.dmg); if (field && s.m.position.distanceTo(t2) < field + s.r) { s.t = -1; wave(s.m.position, 5 + s.r, .3, col(), s.v.clone().normalize()); } if (h || s.t < 0 || solid(s.m.position)) { burst(sparks, s.m.position, 6, 20, .4, s.r * 2, FIRE); scene.remove(s.m); shots.splice(i, 1); } }
  if (!boss) { if (S.rank >= 4 && !rival && P.pos.y < 3000) { bossT -= wdt; if (bossT < 0) spawnBoss(); } return; }
  const b = boss; b.hitT -= dt; const dx = P.pos.x - b.pos.x, dz = P.pos.z - b.pos.z, d = hypot(dx, dz);
  if (b.fall) { b.fall += wdt; b.g.rotation.x = -min(PI / 2, b.fall * b.fall * .35); if (b.fall > 2.2 && !b.th) { b.th = 1; explode(b.pos.clone().addScaledVector(V(-sin(b.g.rotation.y), 0, -cos(b.g.rotation.y)), 150), 150); } if (b.fall > 5) { ball(b.pos, 120, 1, FIRE); scene.remove(b.g); boss = null; bossT = 75; } return; }
  if (b.ice > 0) { b.ice -= wdt; b.core.material.color.set(b.hitT > 0 ? '#fff' : '#8fdcff'); if (d < 45 + P.size * 2 && P.pos.y < 260 && P.vel.length() > 90) { b.hitT = 0; hurtBoss(P.vel.length() * dt * 20 + 30 * might() * dt * 6); } return; }
  if (d > 5000) { b.pos.set(P.pos.x + 900, 0, P.pos.z); return; }
  b.g.rotation.order = 'YXZ'; b.g.rotation.y = Math.atan2(-dx, -dz); const sp = 26 + S.rank * 3; if (d > 90) { b.pos.x += dx / d * sp * wdt; b.pos.z += dz / d * sp * wdt; }
  const ph = simT * 1.3; b.L.rotation.x = sin(ph) * .5; b.R.rotation.x = -sin(ph) * .5; b.core.material.color.set(b.hitT > 0 ? '#fff' : '#ff5030');
  cellsIn(b.pos.x, b.pos.z, 30, (c, X, Z) => { for (const q of c.b) if (!q.dead && abs(X + q.x - b.pos.x) < 30 + q.w / 2 && abs(Z + q.z - b.pos.z) < 30 + q.d / 2) smashB(c, q); });
  if (d < 45 + P.size * 2 && P.pos.y < 260) { const v = P.vel.length(); if (v > 90 && !b.ram) { b.ram = 1; b.hitT = 0; hurtBoss((v * .35 + 60) * .02 * might() * 20); explode(P.pos.clone().setY(P.pos.y + 1), 40, col()); } } else b.ram = 0;
  b.t -= wdt; if (b.t < 0 && d < 1500) { b.t = 3; for (let i = 0; i < 5; i++) setTimeout(() => { if (boss === b && !b.fall && running) shoot(b.pos.clone().add(V(rnd(-30, 30), 200, rnd(-30, 30))), 260, 6, 14); }, i * 130); tone(90, .8, .3, 'sawtooth', 300); }
}
/* ---------- rivals ---------- */
// One speedster per age who can keep up with you. They circle in front of the camera, flash red, then charge.
// Punching into the charge is a counter: it launches them and leaves them open for a chain of strikes.
const RIVALS = [
  { n: 'Vanta', c: '#b06bff', suit: '#1a0f2e', wind: 1.05, win: .5, ch: 2, dodge: .3, size: 1.1, decoy: 1, hi: 'You are fast. I was fast first.', lo: 'Go back before cities. Find Primal.' },
  { n: 'Primal', c: '#5dff7a', suit: '#173818', wind: 1.05, win: .45, ch: 2, dodge: .15, size: 1.9, hi: 'Everything here runs from me. Run.', lo: 'The sun king will burn you.' },
  { n: 'Sol Rex', c: '#ffc52e', suit: '#5a3408', wind: .95, win: .42, ch: 3, dodge: .25, size: 1.25, guard: 1, hi: 'Kneel. Only a counter breaks my shield.', lo: 'My throne is yours. The future is not.' },
  { n: 'Null', c: '#3fe0ff', suit: '#0c2a36', wind: .85, win: .38, ch: 3, dodge: .4, size: 1.1, blink: 1, hi: 'I have already seen how this ends.', lo: 'That was not in the forecast.' },
  { n: 'Entropy', c: '#ff5a2a', suit: '#200808', wind: .8, win: .34, ch: 4, dodge: .35, size: 1.4, guard: 1, blink: 1, decoy: 1, hi: 'I am where every road stops.', lo: 'Then... keep running.' }
];
let rival = null, rivalT = 35, hitStop = 0, wasPunch = false;
const rfw = V(), rq = V();
function part(root, src, node) { const a = [], b = []; src.traverse(o => a.push(o)); root.traverse(o => b.push(o)); return b[a.indexOf(node)]; }
function callRival() {
  if (rival) { if (!rival.out) { toast('', `You walked away from ${rival.d.n}`); endRival(60); } return; } if (tun || P.dead) return;
  const d = RIVALS[era], wins = S.rivals[era] || 0, c = new THREE.Color(d.c), g = new THREE.Group(), b = body.clone(true), sm = suit.clone(), tm = trim.clone();
  sm.color.set(d.suit); sm.emissive.copy(c); sm.emissiveIntensity = .05; tm.color.copy(c); tm.emissive.copy(c); tm.emissiveIntensity = .9;
  const L = [armL.a, armR.a, legL.a, legR.a, armL.b, armR.b, legL.b, legR.b].map(o => part(b, body, o)), off = [halo, wings, suitWing].map(o => part(b, body, o));
  b.traverse(o => { if (o.material === suit) o.material = sm; else if (o.material === trim) o.material = tm; }); for (const o of off) if (o) o.visible = false; b.visible = true; b.rotation.set(0, 0, 0); b.position.set(0, 0, 0); g.add(b);
  const shell = new THREE.Mesh(sph, glow(c, .16)); shell.position.y = 1; shell.scale.setScalar(1.7); g.add(shell); const guard = new THREE.Mesh(new THREE.IcosahedronGeometry(1.75, 1), new THREE.MeshBasicMaterial({ color: c, wireframe: true, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false })); guard.position.y = 1; g.add(guard);
  const twins = d.decoy ? [-1, 1].map(k => { const m = new THREE.Mesh(cloneG, glow(c, .3)); m.frustumCulled = false; m.userData.k = k; scene.add(m); return m; }) : [];
  g.position.copy(P.pos).add(V(-sin(P.yaw) * 260, 160, -cos(P.yaw) * 260)); scene.add(g); const hp = 190 * (1 + .14 * era) * (1 + .25 * min(wins, 6));
  rival = { d, c, g, pos: g.position, b, L, sm, tm, shell, guard, twins, hp, full: hp, wins, st: 'enter', t: 0, vel: V(), ph: rnd(0, 6), chain: 0, ht: 0, sh: d.guard ? 1 : 0, shT: 0, left: 0, next: 1.6, bl: 0, tilt: 0 };
  bolt(g.position.clone().setY(g.position.y + 700), g.position, c, 3); boom(38, 2.4, 1, 1400); tone(110, 1.4, .3, 'sawtooth', 55); shake = 1; toast(d.n, wins ? 'Again. I have been training.' : d.hi); $('rvn').textContent = d.n; $('rvn').style.color = d.c;
}
function endRival(wait) { const v = rival; if (!v) return; rival = null; rivalT = wait; scene.remove(v.g); for (const m of v.twins) { scene.remove(m); m.material.dispose(); } for (const m of [v.sm, v.tm, v.shell.material, v.guard.material]) m.dispose(); v.guard.geometry.dispose(); }
function rivalState(st) { rival.st = st; rival.t = 0; }
// Wind-up length varies every time, so the red flash has to be watched for, not counted. A feint glows amber and never turns red.
function windUp(next) { const v = rival; rivalState('wind'); v.cue = 0; v.fe = !next && random() < .2 + .04 * era + .04 * min(v.wins, 4) + (v.mad ? .12 : 0); v.w = v.d.win + max(.12, (next ? .22 : v.d.wind - v.d.win) * rnd(.6, 1.45) * (v.mad ? .75 : 1) - .03 * v.wins); tone(v.fe ? 200 : 260, v.w, .22, 'sawtooth', v.fe ? 420 : 1100); }
function rivalHp(d) { const v = rival; if (v.out) return; const was = v.hp / v.full; v.hp -= d; if (was > .5 && v.hp / v.full <= .5 && v.hp > 0) { v.mad = 1; v.rage = 1; toast(`${v.d.n} is enraged`, 'Faster charges, more feints'); wave(v.pos, 40 * P.size, .7, C('#ff3020')); boom(45, 1.4, .8, 1600); shake = 1; } if (v.hp <= 0) beatRival(); }
function rivalHit(dmg) { // powers wear a rival down, but strikes and counters win the duel
  const v = rival; if (!v || v.out || v.ht > 0 || v.st === 'enter') return; v.ht = .4; if (v.sh) { wave(v.pos, 9 * v.g.scale.x, .3, v.c); return; } rivalHp(clamp(dmg / might() * .08, .15, 4)); burst(sparks, v.pos, 8, 30, .5, 2, v.c);
}
function launch(dir, sp, stun) { const v = rival; v.done = 0; v.vel.copy(dir).multiplyScalar(sp); rivalState('open'); v.next = stun; }
function impact(k) { const v = rival, p = v.pos.clone().setY(v.pos.y + v.g.scale.x); wave(p, (4 + 13 * k) * P.size, .5, v.c, rfw.clone()); wave(p, (3 + 9 * k) * P.size, .4, C('#fff3dc')); ball(p, (1.2 + 2 * k) * P.size, .25, v.c); burst(sparks, p, 16 + 30 * k, 50 + 60 * k, .7, 2 + 2 * k, v.c, 0, 24); ripple(p, .3 + .6 * k); boom(130 - 70 * k, .35 + k, .6 + .4 * k, 700 + 900 * k); shake = min(2, shake + .4 + k); hitStop = calm ? 0 : .05 + .13 * k; }
// Bend a launch toward something breakable if there is anything near the way you are looking
function toWall(d, v) { const a = Math.atan2(d.x, d.z); for (const o of [0, .2, -.2, .4, -.4, .6, -.6]) for (const y of [.02, -.35, -.8]) { t3.set(sin(a + o), y, cos(a + o)).normalize(); for (let i = 12; i < 170; i += 8) { tmp.copy(v.pos).addScaledVector(t3, i); if (tmp.y < 1) break; const q = solid(tmp); if (q?.b) return d.copy(t3); } } return d; }
// A click near a rival closes the gap by itself, so a trackpad is enough to fight with
function strike() {
  const v = rival; if (!v || v.out || v.st === 'enter' || P.dead || tun || P.stk > 0) return false; const z = v.g.scale.x, D = v.pos.distanceTo(P.pos), open = v.st === 'open'; if (D > (open ? 900 : 160 + 30 * P.size)) return false;
  if (P.ghost > 0) P.ghost = .001; // no punching while untouchable
  if (open && v.done) return true; // one chain per opening: after the slam they are getting up and cannot be juggled
  P.stk = .2; const counter = v.st === 'charge' || (v.st === 'wind' && !v.fe && v.t > v.w - v.d.win);
  // Mashing does not work: a mistimed punch leaves you off balance, and swinging again only keeps you there
  if (!open && P.off > 0) { P.off = .75; P.punchT = .2; tone(180, .1, .1, 'square', 120); return true; }
  if (!counter && !open) { P.off = .75; if (v.st === 'wind') { P.punchT = .3; tone(180, .15, .14, 'square', 110); toast('', v.fe ? 'Feint. Amber is a trick, wait for red' : 'Too early'); return true; } }
  if (!counter && !open && (v.sh || random() < v.d.dodge)) { P.punchT = .3; if (v.sh) { wave(v.pos.clone().setY(v.pos.y + z), 7 * z, .35, v.c); tone(1500, .25, .16, 'square', 900); } else { v.ph += 2.4; v.bl = .16; streak(v.pos.clone().setY(v.pos.y + z), v.pos.clone().add(t2.set(rnd(-14, 14), rnd(2, 9), rnd(-14, 14))), .4, .3, v.c); tone(900, .12, .12, 'sine', 1500); } if (!S.rvTip) { S.rvTip = 1; toast('', 'Wait for the red flash, then punch'); } return true; }
  rfw.set(0, 0, -1).applyQuaternion(camera.quaternion); rfw.y = clamp(rfw.y, -.1, .35) + .1; rfw.normalize(); const a = P.pos.clone().setY(P.pos.y + P.size), away = P.ground && v.pos.y < 6;
  P.pos.copy(v.pos).addScaledVector(rfw, -(1 + 1.1 * z + .5 * P.size)); P.pos.y = max(P.pos.y, groundY(P.pos)); const q = solid(tmp.copy(P.pos).setY(P.pos.y + .5)); if (q?.b) smashB(q.c, q.b); if (!away) { P.fly = true; P.land = false; } P.slam = false; P.sw = null; zip = null; P.vel.copy(rfw).multiplyScalar(25); P.face = Math.atan2(-rfw.x, -rfw.z); P.punchT = .3; if (D > 12) streak(a, P.pos.clone().setY(P.pos.y + P.size), .5 * P.size, .35, col());
  v.chain = open ? v.chain + 1 : 0; count('strike', 1); const F = 150 + 25 * P.size;
  if (counter) { P.cnt = (P.cnt || 0) + 1; S.counters = (S.counters || 0) + 1; if (S.counters >= 10) feat('counter'); v.sh = 0; v.shT = 14; v.left = 0; count('strike', 4); impact(1); $('flash').animate?.([{ opacity: calm ? .08 : .25 }, { opacity: 0 }], 160); P.slow = max(P.slow, .5); launch(toWall(rfw, v), F * 1.5, v.mad ? 1.6 : 2); toast('', 'Counter!'); rivalHp(11); }
  else if (open && v.chain >= 5) { impact(1); v.chain = 0; v.down = 1; launch(t3.copy(rfw).setY(-1.3).normalize(), F * 1.6, .9); v.done = 1; rivalHp(11); }
  else { impact(open ? .3 + v.chain * .1 : .15); if (open) { const left = max(.45, v.next - v.t); launch(v.chain > 2 ? toWall(rfw, v) : rfw, F * (.6 + v.chain * .12), left); } rivalHp(open ? 5 : 3); }
  return true;
}
const trick = () => { const v = rival; if (simT < (v.tk || 0)) return false; v.tk = simT + 12; return true; }; // powers that open a rival for free work once every 12 seconds
function rivalDodged() { const v = rival; if (!v || !(v.st === 'charge' || v.st === 'wind')) return; v.chain = 0; v.left = 0; v.vel.set(0, 0, 0); if (!trick()) { rivalState('circle'); v.next = .4; return toast('', 'Dodged, but they read it'); } rivalState('open'); v.done = 0; v.next = 1.5; toast('', 'Dodged. Hit back!'); }
function beatRival() {
  const v = rival, first = !S.rivals[era]; v.hp = 0; v.out = .01; v.sh = 0; S.rivals[era] = v.wins + 1; hitStop = calm ? 0 : .45; P.slow = max(P.slow, 1); v.vel.copy(rfw).setY(.9).normalize().multiplyScalar(420); impact(1); boom(36, 3, 1, 2000); for (let i = 0; i < 4; i++) wave(v.pos, 60 + i * 70, .8 + i * .25, i % 2 ? v.c : C('#fff3dc'));
  const nx = ERAS.findIndex((_, i) => !S.rivals[i]); toast(`${v.d.n} beaten`, first ? `“${v.d.lo}” Top speed up 8% for good.` + (nx >= 0 ? ` Next: ${RIVALS[nx].n}, ${ERAS[nx].n}.` : ' No one in any age can catch you.') : 'Still the fastest.'); [0, 2, 4, 7, 9].forEach((n, i) => setTimeout(() => tone(SCALE[n % 8] * (n > 7 ? 2 : 1), .8, .17), i * 100));
  P.hp = 100; count('strike', 15); gain(first ? .8 : .4); feat('rival'); if (nx < 0) feat('rivals'); save();
}
function updRival(dt, wdt) {
  if (P.slow > 0 && rival?.st !== 'open') wdt = dt * .6; // they are nearly as fast as you, so slowed time only takes the edge off
  P.stk = max(0, (P.stk || 0) - dt); P.off = max(0, (P.off || 0) - dt); if (!rival) { if (S.rank >= 1 && !boss && !tun && !P.dead && P.pos.y < 6000 && (rivalT -= dt) < 0) callRival(); return; } if (tun) return endRival(20);
  const v = rival, z = P.size * v.d.size, sz = v.g.scale.x; v.t += wdt; v.ht -= dt; v.g.scale.setScalar(z);
  if (v.out) { v.out += dt; v.pos.addScaledVector(v.vel, wdt); v.b.rotation.x += dt * 14; sparks.add(v.pos, t2.randomDirection().multiplyScalar(12), 1, 3 * z, v.c); if (v.out > 1.9) { explode(v.pos.clone(), 40, v.c); endRival(150); } return; }
  if (P.dead) { toast(`${v.d.n} wins this one`, touch ? 'You keep your power. Tap Rival for a rematch.' : 'You keep your power. Press I for a rematch.'); return endRival(120); }
  if (v.pos.distanceTo(P.pos) > 6000) { v.pos.copy(P.pos).add(t2.set(-sin(P.yaw) * 60, 20, -cos(P.yaw) * 60)); rivalState('circle'); }
  if (v.d.guard && !v.sh && v.st === 'circle' && (v.shT -= wdt) < 0) { v.sh = 1; tone(300, .6, .2, 'sine', 900); }
  let hot = 0, tilt = 0; const back = 7 + 6 * P.size + 3.5 * z;
  if (v.st === 'open') {
    const L = v.vel.length() * wdt, n = clamp(Math.ceil(L / 7), 1, 12); for (let i = 0; i < n; i++) { v.pos.addScaledVector(v.vel, wdt / n); const q = v.pos.y < 1010 && solid(tmp.copy(v.pos).setY(v.pos.y + z)); if (q?.b && L > .5) { smashB(q.c, q.b, v.vel.clone().clampLength(0, 90), v.pos); v.vel.multiplyScalar(.93); } const gy = groundY(v.pos); if (v.pos.y < gy) { v.pos.y = gy; if (v.down) { v.down = 0; const h = v.ht; v.ht = 1; explode(v.pos.clone().setY(gy + 1), 34 + 6 * P.size, v.c); v.ht = h; for (let k = 0; k < 8; k++) spike(0, t3.copy(v.pos).add(t2.set(cos(k * .785) * 14, 0, sin(k * .785) * 14)), rnd(6, 14)); } v.vel.y = abs(v.vel.y) * .35; } }
    v.vel.multiplyScalar(exp(-wdt * 1.9)); v.b.rotation.x += wdt * min(9, v.vel.length() * .08); if (random() < .7) dust.add(v.pos, t2.randomDirection().multiplyScalar(6), 1, 2.4 * z, DUST, 6, 0, .4); if (v.t > v.next) { v.chain = 0; v.down = 0; v.b.rotation.x = 0; rivalState('circle'); v.next = rnd(.8, 1.5); }
  } else {
    // Stay in front of the camera and match the player's speed, so the duel works at any pace
    v.ph += wdt * (1.1 + era * .12); if (v.d.blink && v.st === 'circle' && (v.bl2 = (v.bl2 || 0) - wdt) < 0) { v.bl2 = rnd(.7, 1.2); v.ph += rnd(1.5, 3); v.bl = .12; wave(v.pos.clone().setY(v.pos.y + z), 5 * z, .3, v.c); }
    const a = P.yaw + sin(v.ph) * .55, pt = clamp(P.pitch, -.5, .5); let R = v.st === 'enter' ? back * lerp(4, 1, smooth(0, 1.4, v.t)) : v.st === 'wind' ? back * (1 + .35 * v.t) : back; for (let i = 0; i < 5; i++, R *= .72) { rq.set(P.pos.x - sin(a) * R, P.pos.y + (sin(v.ph * 1.7) * .16 + .1 + sin(pt)) * R, P.pos.z - cos(a) * R); rq.y = max(rq.y, groundY(rq) + .05); if (P.pos.y > 1010 || !solid(tmp.copy(rq).setY(rq.y + z))) break; }
    if (v.st === 'charge') { const k = clamp(v.t / .31, 0, 1); v.pos.copy(v.from).add(P.pos).lerp(P.pos, k * k); hot = 1; tilt = -1.3; sparks.add(v.pos, t2.randomDirection().multiplyScalar(5), .5, 2 * z, C('#ff4030'));
      if (k >= 1) { const safe = P.shield > 0 || P.ghost > 0; rfw.copy(v.from).negate().normalize(); impact(.5); if (safe) { v.left = 0; const sh = P.shield > 0; if (sh) { P.shield = .01; const a = ABIL.find(a => a.id === 'shield'); a.t = a.max = 9; } if (sh && trick()) { toast('', 'Blocked. Hit back!'); launch(rfw.clone().negate(), 90, 1.6); } else { rivalState('circle'); v.next = .5; toast('', 'Blocked'); } } else { hurt(30 + 4 * era + 2 * min(v.wins, 5), true); P.vel.addScaledVector(rfw, 70 + 20 * P.size); P.vel.y += 14; if (--v.left > 0) windUp(true); else { rivalState('circle'); v.next = v.mad ? rnd(.5, 1.1) : rnd(.9, 1.7); } v.pos.copy(P.pos).addScaledVector(rfw, -back * .5); } } }
    else {
      v.pos.addScaledVector(P.vel, dt); v.pos.lerp(rq, 1 - exp(-dt * (v.bl > 0 ? 40 : 5))); v.bl -= dt; if (v.pos.y < groundY(v.pos)) v.pos.y = groundY(v.pos);
      if (v.st === 'enter') { if (v.t > 1.8) { rivalState('circle'); v.next = 1.2; } }
      else if (v.st === 'circle') { if (v.t > v.next) { windUp(false); v.left = v.mad ? v.d.ch : 1 + floor(random() * v.d.ch); } }
      else if (v.st === 'wind') { const inW = !v.fe && v.t > v.w - v.d.win; v.amb = v.fe && v.t > v.w * .35; hot = inW ? 1 : .35; if (inW && !v.cue) { v.cue = 1; tone(1760, .16, .26, 'square'); wave(v.pos.clone().setY(v.pos.y + z), 10 * z, .4, C('#ff3020'), t2.copy(camera.position).sub(v.pos).normalize().clone()); } if (v.fe && v.t > v.w) { v.amb = false; v.ph += 1.6; rivalState('circle'); v.next = rnd(.15, .5); } else if (v.t > v.w) { v.cue = 0; v.from = v.pos.clone().sub(P.pos); rivalState('charge'); boom(90, .5, .5, 1500); } }
      if (v.st !== 'wind') v.cue = 0;
    }
    v.b.rotation.x = lerp(v.b.rotation.x, tilt, 1 - exp(-dt * 12)); if (abs(v.b.rotation.x) > 3) v.b.rotation.x = 0;
  }
  if (!rival) return; const op = v.st === 'open'; v.g.rotation.y = Math.atan2(v.pos.x - P.pos.x, v.pos.z - P.pos.z);
  const aim2 = v.st === 'wind' ? [-.9, -1, .3, -.5, .3, 2.1, -.9, -1.1] : v.st === 'charge' ? [-.3, 2.9, -.1, .1, .2, 0, -.2, -.3] : op ? [1.4 + sin(simT * 13), 1.2 + cos(simT * 11), .7, -.3, .6, .6, -.9, -.6] : [.7, .5, .3, -.15, 1.3, 1.5, -.35, -.6]; v.L.forEach((o, i) => { o.rotation.x += (aim2[i] - o.rotation.x) * (1 - exp(-dt * 14)); });
  const pulse = .5 + .5 * sin(simT * 40); v.shell.material.color.copy(v.c).lerp(C('#ff2010'), hot); if (v.st !== 'wind') v.amb = false; if (v.amb) v.shell.material.color.set('#ffc21a'); v.shell.material.opacity = (v.amb ? .3 : op ? .06 : v.mad ? .2 : .13) + hot * (.2 + .25 * pulse); v.shell.scale.setScalar(1.6 + hot * .5); v.tm.emissiveIntensity = .7 + hot * 3; v.tm.emissive.copy(v.c).lerp(C('#ff2010'), hot); v.guard.visible = !!v.sh; v.guard.rotation.y += dt; if (random() < .8) sparks.add(tmp.copy(v.pos).add(t3.set(rnd(-1, 1), rnd(0, 2), rnd(-1, 1)).multiplyScalar(z)), t2.set(rnd(-1, 1), rnd(2, 7), rnd(-1, 1)).multiplyScalar(z).addScaledVector(P.vel, op ? 0 : .95), .6, .3 * z, v.c);
  for (const m of v.twins) { m.visible = !op && v.st !== 'charge'; const s2 = sin(simT * 1.7 + m.userData.k) * 2; m.position.copy(v.pos).add(t2.set(cos(v.g.rotation.y), 0, -sin(v.g.rotation.y)).multiplyScalar(m.userData.k * (4.5 + s2) * z)); m.position.y += s2 * .4 * z; m.scale.setScalar(z); m.rotation.y = v.g.rotation.y; m.material.opacity = .22 + .08 * pulse; }
}
function hudRival() {
  const v = rival; $('rv').classList.toggle('on', !!v); mark($('mr'), v && !v.out && v.st !== 'enter' ? tmp.copy(v.pos).setY(v.pos.y + 2.5 * v.g.scale.x).clone() : null, ''); if (!v) return; const now = v.st === 'charge' || (v.st === 'wind' && !v.fe && v.t > v.w - v.d.win), h = v.out ? 'Beaten' : P.off > 0 && v.st !== 'open' ? 'Off balance' : now ? 'PUNCH!' : v.st === 'open' && v.done ? 'Slammed! Get ready' : v.st === 'open' ? `Open! Keep punching${v.chain ? ' x' + v.chain : ''}` : v.sh ? 'Shielded. Punch into the charge' : v.st === 'wind' ? 'Get ready' : 'Punch when it flashes red';
  if (v.h !== h) { v.h = h; $('rvh').textContent = h; $('rv').classList.toggle('now', now); $('mr').classList.toggle('now', now); } $('rvb').style.transform = `scaleX(${max(0, v.hp / v.full)})`;
}
function hurt(d, any) { if ((S.rank >= GOD && !any) || P.shield > 0 || P.ghost > 0 || P.dead) return; P.hp -= any ? d : d / (1 + S.rank * .5); P.hurtT = 0; shake = min(1.5, shake + .4); $('hurt').animate?.([{ opacity: .8 }, { opacity: 0 }], 450); boom(200, .25, .4); if (P.hp <= 0) { P.dead = 2.4; P.fly = false; P.big = false; toast('Knocked down', 'You keep your power. Get up.'); boom(60, 1.5, .8); } }

/* ---------- gates ---------- */
const gate = { m: new THREE.Mesh(new THREE.TorusGeometry(1, .045, 8, 64), glow('#ffd23f')), n: 0, on: false, side: 0, nrm: V() }; scene.add(gate.m); gate.m.visible = false;
function placeGate(d) { const v = P.vel.length(), r = 13 + v * .03 + 4 * P.size; d = d || V(-sin(P.yaw), 0, -cos(P.yaw)); d.y = clamp(d.y, -.3, .3); d.applyAxisAngle(V(0, 1, 0), rnd(-.45, .45)).normalize(); gate.m.position.copy(P.pos).addScaledVector(d, 170 + v * 1.5); gate.m.position.y = clamp(P.pos.y + rnd(-30, 40) + d.y * 100, r + 6, 30000);
  for (let i = 0; i < 40; i++) { const s = solid(gate.m.position); if (!s?.b) break; gate.m.position.y = s.b.h + r + 5; }
  gate.m.scale.setScalar(r); gate.nrm.copy(d); gate.m.lookAt(P.pos); gate.on = gate.m.visible = true; }
function updGate(prev) { if (!gate.on) return placeGate(); const g = gate.m.position, dir = t2.copy(P.pos).sub(prev), L = dir.length(), k = L ? clamp(t3.copy(g).sub(prev).dot(dir) / (L * L), 0, 1) : 0, near = t3.copy(prev).addScaledVector(dir, k).distanceTo(g);
  if (near < gate.m.scale.x * 1.05) { gate.n++; P.over = 2.2; count('gate', 4); gain(.05 + min(.05, gate.n * .005)); wave(g, gate.m.scale.x * 3, .6, C('#ffd23f'), gate.nrm); tone(SCALE[gate.n % 8] * 2, .5, .22); tone(SCALE[(gate.n + 2) % 8] * 2, .6, .14); if (gate.n >= 10) feat('chain'); toast('', `Gate chain ${gate.n}`); placeGate(P.vel.length() > 5 ? P.vel.clone().normalize() : null); }
  else if (g.distanceTo(P.pos) > 500 + P.vel.length() * 3.5) { gate.n = 0; placeGate(P.vel.length() > 5 ? P.vel.clone().normalize() : null); } }

/* ---------- player ---------- */
function groundY(p) { return cellAt(p.x, p.z).type === 'water' ? SEA : 0; }
function jump() { if (P.dead) return; if (P.ground) P.jc = .001; else if (P.wall > 0) leap(.2); else if (!P.fly) toggleFly(); }
function jumpUp() { if (P.jc > 0) { const c = P.jc; P.jc = 0; if (P.ground && !P.dead) leap(c); } }
function leap(c) { P.vel.y = (17 + S.rank * 7) * (1 + c * c * 5); if (P.wall > 0 && !P.ground) P.vel.addScaledVector(P.wallN, 20); P.ground = false; P.wall = 0; P.jumped = .15; wave(P.pos, 6 + S.rank * 3 + c * 40, .5, col()); boom(130 - c * 60, .25 + c * .8, .25 + c * .5); if (c > .5) { shake = max(shake, c); burst(dust, P.pos, 14, 30, 1.6, 6, DUST, 10, 0, .5); } }
const want = V(), fw = V(), rt = V(), prev = V();
function updPlayer(dt) {
  prev.copy(P.pos); if (P.dead) { P.dead -= dt; if (P.dead <= 0) { P.dead = 0; P.hp = 100; } }
  let mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + stick.x + gp.x, mz = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - stick.y - gp.y + (autoRun ? 1 : 0), up = (keys.Space ? 1 : 0) - (keys.KeyC ? 1 : 0);
  if (P.dead) mx = mz = up = 0;
  P.yaw -= (stick.x * abs(stick.x) * 1.9 + gp.x * abs(gp.x) * 1.1 + (locked ? 0 : edge * 2.2 * S.sens) + (keys.ArrowRight ? 1.8 : 0) * S.sens - (keys.ArrowLeft ? 1.8 : 0) * S.sens) * dt; // the pad turns you, not just slides you
  const boost = keys.ShiftLeft || keys.ShiftRight || touchBoost || gp.boost, cp = P.fly ? cos(P.pitch) : 1;
  fw.set(-sin(P.yaw) * cp, P.fly ? sin(P.pitch) : 0, -cos(P.yaw) * cp); rt.set(cos(P.yaw), 0, -sin(P.yaw));
  want.set(0, 0, 0).addScaledVector(fw, mz).addScaledVector(rt, mx); if (P.fly) want.y += up; const moving = want.length() > .1; const mag = min(1, want.length()); if (moving) want.normalize();
  P.over = max(0, P.over - dt); let target = topSpeed() * (P.fly ? 1.5 : 1) * (boost ? 1 : .34) * (P.over ? 1.45 : 1) * mag;
  if (P.pos.y > 6000) target *= 1 + (P.pos.y - 6000) / 9000; // thin air
  const mode = moveMode(dt, boost, moving, mx, target);
  const vy = P.vel.y; if (!P.fly && !mode) P.vel.y = 0; let sp = P.vel.length();
  const water = groundY(P.pos) === SEA && P.pos.y < SEA + .5 && !P.fly; if (water && sp < 25 && !boost) target = min(target, 14);
  if (!P.slam && !mode) {
    if (moving) { const dir = tmp.copy(sp > .5 ? P.vel : want).normalize().lerp(want, 1 - exp(-dt * 7)); if (dir.lengthSq() < .001) dir.copy(want); dir.normalize(); sp += (target - sp) * (1 - exp(-dt * (target > sp ? .95 : 1.6))); if (target > sp) sp = min(target, sp + 30 * dt); P.vel.copy(dir).multiplyScalar(sp); }
    else P.vel.multiplyScalar(exp(-dt * (P.fly ? 2 : P.ground ? 5 : .4)));
  }
  if (!P.fly && !mode) { P.vel.y = vy; if (P.wall > 0 && moving) { P.vel.y = min(sp0(target), P.bal ? swingMax() * .4 : 700); } else P.vel.y -= (P.slam ? 0 : keys.Space && vy > 0 ? 24 : 42) * dt; if (P.vel.y < -400 && !P.slam) P.vel.y = -400; }
  P.jumped = max(0, (P.jumped || 0) - dt); P.wall = max(0, P.wall - dt);
  // Swept movement
  const total = P.vel.length() * dt, r = .5 * P.size, h = 1.9 * P.size, n = clamp(Math.ceil(total / max(3, r)), 1, 90), smashOK = !P.sw && !zip && (S.rank >= 3 && (boost || P.slam) && P.vel.length() > 80) || (P.big && P.vel.length() > 20);
  const wasWall = P.wall > 0; P.ground = false; let touched = false;
  for (let s = 0; s < n; s++) {
    const py = P.pos.y; P.pos.addScaledVector(P.vel, dt / n);
    if (P.pos.y < 1010 && !(P.ghost > 0) && !tun) for (let ox = -1; ox <= 1; ox += 2) for (let oz = -1; oz <= 1; oz += 2) {
      const c = cellAt(P.pos.x + ox * (r + .1), P.pos.z + oz * (r + .1)), X = (c.cx - offX) * CELL, Z = (c.cz - offZ) * CELL;
      for (const b of c.b) { if (b.dead) continue; const base = b.h * (1 - b.t);
        for (let k = 0; k < (b.t ? 2 : 1); k++) { const y0 = k ? base : 0, y1 = k ? b.h : base, f = k ? .31 : .5, dx = P.pos.x - X - b.x, dz = P.pos.z - Z - b.z, ex = b.w * f + r, ez = b.d * f + r;
          if (abs(dx) >= ex || abs(dz) >= ez || P.pos.y >= y1 || P.pos.y + h <= y0) continue;
          if (py >= y1 - .6 && P.vel.y <= 0 && !(smashOK && P.slam)) { P.pos.y = y1; if (P.slam) { land_(-P.vel.y); } P.vel.y = 0; P.ground = true; continue; }
          if (smashOK) { smashB(c, b, P.vel.clone().clampLength(0, 120), P.pos); P.vel.multiplyScalar(b.h > 200 ? .985 : .995); wave(P.pos, 30, .4, col(), t3.copy(P.vel).normalize()); break; }
          const qx = ex - abs(dx), qz = ez - abs(dz); if (qx < qz) { P.pos.x += Math.sign(dx) * qx; P.wallN.set(Math.sign(dx), 0, 0); } else { P.pos.z += Math.sign(dz) * qz; P.wallN.set(0, 0, Math.sign(dz)); }
          const into = P.vel.dot(P.wallN); if (into < 0) { P.vel.addScaledVector(P.wallN, -into - (P.fly ? 0 : 4)); if (P.fly && moving && P.pitch > -.7) P.vel.y = max(P.vel.y, -into * .8); }
          if (!P.fly && !P.slam && moving && want.dot(P.wallN) < (P.sw || P.bal ? -.7 : -.2) && !P.jumped) { touched = true; P.wall = .12; if (P.pos.y > 70) feat('climb'); }
        } }
    }
    const g = groundY(P.pos); if (P.pos.y <= g) { P.pos.y = g; if (P.slam) land_(-P.vel.y); if (P.vel.y < 0) P.vel.y = 0; P.ground = !P.fly; }
  }
  if (wasWall && !touched && P.wall < .03 && moving && P.vel.y > 0) { P.wall = 0; P.vel.y = min(P.vel.y * .3, 30 + S.rank * 6); P.vel.addScaledVector(want, target * .4); }
  const v = P.vel.length(), wet = groundY(P.pos) === SEA && P.pos.y < SEA + 14;
  if (wet && v > 30) { if (P.ground) feat('water'); for (let i = 0; i < 3; i++) dust.add(tmp.set(P.pos.x + rnd(-2, 2), SEA + .5, P.pos.z + rnd(-2, 2)), t2.set(rnd(-9, 9), rnd(8, 14 + v * .06), rnd(-9, 9)), .8, 2 + v * .008, SPRAY, 5, 26, .6); }
  else if (P.ground && v > 40 && random() < .7) dust.add(tmp.copy(P.pos), t2.set(rnd(-4, 4), rnd(2, 6), rnd(-4, 4)), .8, 2 * P.size, DUST, 5, 0, .35);
  if (P.big && P.ground && v > 5 && (P.stomp = (P.stomp || 0) + dt) > .4) { P.stomp = 0; shake = min(1.2, shake + .3); boom(55, .4, .5); hit(P.pos, 8 + P.size, 20); }
  // Sonic boom
  for (const M of [343, 1715, 3430, 6860]) if (P.lastSp < M && v >= M) { const d = P.vel.clone().normalize(); for (let i = 0; i < 3; i++) wave(P.pos.clone().addScaledVector(d, -i * 9), 70 - i * 16, .8, C('#fff3dc'), d); boom(80, 1.6, 1, 1600); shake = min(2, shake + 1); feat('mach'); if (M >= 3430) feat('mach10'); if (P.pos.y < 120) hit(P.pos, 45, 30); }
  P.lastSp = v; if (P.pos.y > 12000) feat('space');
  P.hurtT += dt; if (P.hurtT > 3) P.hp = min(100, P.hp + (rival && !rival.out ? 1 : 18) * dt); addXp(v * dt);
  P.size += ((P.big ? 8 + S.rank * 2 : heroSize()) - P.size) * (1 - exp(-dt * 4));
  // Moon
  if (moon.visible) { const d = P.pos.distanceTo(moon.position); if (d < 3650) { if (v > 1500) { shatter(); } else { P.pos.sub(moon.position).setLength(3650).add(moon.position); P.vel.multiplyScalar(.2); toast('', 'The moon holds. Hit it at 5,400 km/h.'); } } }
}
const t2c = new THREE.Color(), heroSize = () => 1 + S.rank * .1 + min(S.asc, 20) * .03;
const sp0 = t => max(14, t * .9);
function shatter() { moon.visible = false; shards.visible = true; shardList = Array.from({ length: 160 }, () => { const d = V().randomDirection(); return { p: moon.position.clone().addScaledVector(d, rnd(300, 3200)), v: d.multiplyScalar(rnd(100, 900)).addScaledVector(P.vel, .1), s: rnd(150, 900), e: new THREE.Euler(rnd(0, 6), rnd(0, 6), 0) }; }); wave(moon.position, 16000, 3, C('#ffd9a0'), P.vel.clone().normalize()); ball(moon.position, 9000, 2, C('#ffb070')); boom(30, 4, 1, 1500); shake = 2; gain(1); feat('moon'); }

/* ---------- swinging, gliding, zipping ---------- */
const floorY = p => { let y = groundY(p); const c = cellAt(p.x, p.z), X = (c.cx - offX) * CELL, Z = (c.cz - offZ) * CELL; for (const b of c.b) if (!b.dead) { const dx = abs(p.x - X - b.x), dz = abs(p.z - Z - b.z); for (const [f, h] of b.t ? [[.5, b.h * (1 - b.t)], [.31, b.h]] : [[.5, b.h]]) if (dx < b.w * f && dz < b.d * f && h <= p.y + 1) y = max(y, h); } return y; };
const web = new THREE.Mesh(beam.geometry, new THREE.MeshBasicMaterial({ color: '#fff', fog: false })); web.frustumCulled = false; web.visible = false; scene.add(web);
const swA = V(), swD = V(), swI = V(); let zip = null, hand = 1;
const swingMax = () => min(62 + S.rank * 20, 420);
function attach() {
  const v = clamp(P.vel.length(), 30, swingMax()), L = 44 + v * .6; hand = -hand; swD.copy(want); if (swD.lengthSq() < .1) swD.copy(fw); swD.y = 0; swD.normalize();
  swI.copy(P.pos).addScaledVector(swD, L * .7).addScaledVector(rt, hand * L * .13); swI.y += L * .8; let best = null, bd = L * .75; // the ideal spot: ahead, high, and to one side
  cellsIn(swI.x, swI.z, L * .8, (c, X, Z) => { for (const b of c.b) if (!b.dead && b.h > P.pos.y + 20) { const y = min(b.h - 1, swI.y), k = b.t && y > b.h * (1 - b.t) ? .31 : .5; tmp.set(clamp(swI.x, X + b.x - b.w * k, X + b.x + b.w * k), y, clamp(swI.z, Z + b.z - b.d * k, Z + b.z + b.d * k)); const d = tmp.distanceTo(swI); if (d < bd) { bd = d; best = tmp.clone(); } } });
  const a = best || swI.clone(), dist = a.distanceTo(P.pos), low1 = max(floorY(P.pos), floorY(tmp.copy(P.pos).addScaledVector(swD, L * .5))), room = max(14, a.y - low1 - 5);
  P.sw = { a, len: dist, goal: min(dist, room), t: 0, sky: !best }; P.gl = 0; tone(1100, .16, .14, 'triangle', 380); burst(sparks, a, 8, 12, .4, 2, C('#fff'));
}
function letGo(boostUp) {
  const w = P.sw; P.sw = null; P.bal = true; if (!w || w.t < .15) return; streak(w.a, P.pos.clone().setY(P.pos.y + P.size), .09, .35, C('#fff'));
  if (boostUp) { P.vel.multiplyScalar(1.05); P.vel.y += 5 + swingMax() * .05; } P.swn = (P.swn || 0) + 1; count('swing', 1); gain(.006); if (P.swn >= 10) feat('swing'); tone(SCALE[P.swn % 8], .2, .1);
}
function zipTo() { const h = aim(1500); if (!h || !(h.b || h.ground || h.boss || h.e)) return toast('', 'Aim at something solid'); zip = { q: aimP.clone(), b: h.b, t: 0 }; if (P.sw) letGo(); P.fly = P.slam = false; P.gl = 0; tone(1400, .2, .16, 'triangle', 300); burst(sparks, aimP, 10, 16, .4, 2, C('#fff')); }
function moveMode(dt, boost, moving, mx, target) {
  if (P.fly && keys.Swing) P.fly = false;
  if (!keys.KeyC) P.cLock = false; else if (P.fly && !boost && P.pos.y - floorY(P.pos) < 1.5) { P.fly = false; P.land = true; P.cLock = true; } // sinking onto a surface lands; C has to be let go before it swings
  if (P.land && (P.fly || P.slam || P.dead || tun || rew || zip || keys.Swing || (keys.KeyC && !P.cLock))) P.land = false;
  if (P.land) { // come straight down, fast from high up and gently at the end, whatever else is held
    P.sw = null; P.gl = 0; P.bal = false; const alt = P.pos.y - floorY(P.pos);
    if (P.ground || alt < .05) { P.land = false; wave(P.pos, 12 * P.size, .5, col()); boom(70, .35, .4); return null; }
    const k = 1 - exp(-dt * 3), h = moving ? min(target, 60 + alt) : 0; P.vel.x += (want.x * h - P.vel.x) * k; P.vel.z += (want.z * h - P.vel.z) * k; P.vel.y += (-max(16, alt * 1.6) - P.vel.y) * (1 - exp(-dt * 8)); return 'land';
  }
  if (tun) { P.sw = null; P.gl = 0; zip = null; const v = P.vel.length(); if (v < 1) P.vel.copy(fw).setY(0); P.vel.setLength(lerp(max(v, 1), 260, 1 - exp(-dt * 5))); if (!P.fly) P.vel.y = 0; return 'time'; }
  if (P.fly || P.slam || P.dead || rew) { P.sw = null; P.gl = 0; P.bal = false; if (P.fly || P.dead) zip = null; return null; }
  if (P.ground) { P.gl = 0; if (P.bal && !P.sw) { P.bal = false; P.swn = 0; } }
  if (zip) {
    zip.t += dt; const v = max(90, topSpeed() * .55), d = swD.copy(zip.q).sub(P.pos), L = d.length();
    if (L < max(4, v * dt * 1.3) || zip.t > 4 || (zip.t > .25 && P.wall > 0)) { const rem = zip.b ? zip.b.h - P.pos.y : -1; d.setY(0); if (d.lengthSq() > .01) d.normalize(); P.vel.copy(d).multiplyScalar(16); P.vel.y = rem > 0 && rem < 60 ? Math.sqrt(84 * (rem + 5)) : 14; zip = null; P.bal = true; P.wall = 0; P.jumped = .5; count('zip', 1); return 'air'; }
    P.vel.copy(d).multiplyScalar(v / L); P.ground = false; return 'zip';
  }
  const hold = keys.Swing || (keys.KeyC && !P.cLock), V1 = swingMax(), G = 42 + V1 * .3;
  if (hold && P.wall <= 0) {
    if (P.ground) { P.vel.y = 18 + V1 * .16; P.ground = false; P.jumped = .15; P.vel.addScaledVector(moving ? want : fw, 14 + V1 * .15); wave(P.pos, 8, .4, col()); tone(420, .2, .15, 'triangle', 700); P.bal = true; return 'air'; }
    if (!P.sw && !P.jumped && P.vel.y < (P.pos.y - groundY(P.pos) > 90 + V1 * .5 ? -G * .9 : 3)) attach();
    if (P.sw) {
      const w = P.sw; w.t += dt; w.len += (w.goal - w.len) * (1 - exp(-dt * 3.5)); P.vel.y -= G * dt; if (moving) P.vel.addScaledVector(want, (18 + V1 * .35) * dt);
      const sp = P.vel.length(); if (sp > 1 && sp < V1) P.vel.multiplyScalar(1 + (V1 - sp) / V1 * 1.7 * dt);
      const d = swD.copy(P.pos).sub(w.a), hv = hypot(P.vel.x, P.vel.z); if (hv > 1) d.addScaledVector(t2.set(-P.vel.z / hv, 0, P.vel.x / hv), -d.dot(t2)); const L = d.length(); // swing in the plane of travel, so a rope on one side never drags you into the wall
       d.divideScalar(L || 1); if (L > w.len) { const vn = P.vel.dot(d), keep = P.vel.length(); if (vn > 0) { P.vel.addScaledVector(d, -vn); if (P.vel.length() > 5) P.vel.setLength(lerp(P.vel.length(), keep, .8)); } P.vel.addScaledVector(d, -min(L - w.len, 12) * 14 * dt); }
      P.vel.clampLength(0, V1 * 1.2); if ((P.vel.y > 0 && P.pos.y > w.a.y - w.len * .8) || w.t > 3.5) letGo(true); return 'swing';
    }
  } else if (P.sw) { letGo(P.vel.y > 0); }
  const alt = P.pos.y - floorY(P.pos);
  if (boost && !hold && !P.ground && P.wall <= 0 && !P.jumped && (P.gl > 0 ? alt > 1.2 : P.vel.y < -3 && alt > 10)) {
    if (!P.gl) { P.pitch = max(P.pitch, -.35); tone(300, .5, .12, 'sine', 700); wave(P.pos, 9 * P.size, .5, col()); } P.gl = (P.gl || 0) + dt; P.bal = true; if (P.gl > 30) feat('glide');
    if (!stick.x) P.yaw -= clamp(mx, -1, 1) * .9 * dt; let sp = P.vel.length(); const pt = clamp(P.pitch, -1.35, 1), K = 1 + topSpeed() / 260;
    swD.set(-sin(P.yaw) * cos(pt), sin(pt) - .09 - max(0, 20 - sp) * .05, -cos(P.yaw) * cos(pt)).normalize(); tmp.copy(P.vel).divideScalar(sp || 1).lerp(swD, 1 - exp(-dt * 3.2)).normalize();
    sp = clamp(sp + (-tmp.y * 36 * K - max(0, sp - 34 * K) * .05) * dt, 9, topSpeed() * 1.5 + 60); P.vel.copy(tmp).multiplyScalar(sp); return 'glide';
  } P.gl = 0;
  if (P.bal && !P.ground && P.wall <= 0) { P.vel.y = max(P.vel.y - (hold ? G * 1.15 : 42) * dt, -400); if (moving) { const h = hypot(P.vel.x, P.vel.z), k = 1 - exp(-dt * 2); P.vel.x += (want.x * max(h, target * .5) - P.vel.x) * k; P.vel.z += (want.z * max(h, target * .5) - P.vel.z) * k; } return 'air'; }
  return null;
}
function updWeb() { const a = P.sw?.a || zip?.q; web.visible = !!a; if (a) { t2.copy(P.pos).setY(P.pos.y + 1.9 * P.size); t3.copy(a).sub(t2); const L = t3.length(), w = .035 * P.size + L * .00035; web.position.copy(t2); web.scale.set(w, L, w); web.quaternion.setFromUnitVectors(V(0, 1, 0), t3.normalize()); web.material.color.copy(col()).lerp(COLORS[LAST], .6); } }

/* ---------- time ---------- */
let tun = null, eraDirty = false, nextEra = 1, rew = null, histT = 0, tickT = 0, timeCd = 0; const hist = [], rlog = [], deadIn = ERAS.map(() => []);
const tube = new THREE.Mesh(new THREE.CylinderGeometry(22, 22, 1400, 40, 1, true).rotateX(PI / 2), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { t: U.time, c: { value: new THREE.Color() }, k: { value: 0 }, tex: { value: softTex } }, vertexShader: 'varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 q;uniform float t,k;uniform vec3 c;uniform sampler2D tex;
  void main(){float z=(q.y-.5)*1400.,d=abs(z);vec2 a=vec2(q.x+z*.0006+t*.05,z*.0009+t*.55);float n=texture2D(tex,a*vec2(.25,.5)).r*.6+texture2D(tex,a*vec2(.5,1.1)+.3).r*.4;
   float ring=smoothstep(.42,.5,abs(fract(z*.012+t*4.)-.5)),tick=step(.86,fract(q.x*60.))*ring,l=smoothstep(.52,.75,n);
   vec3 o=mix(vec3(.02,.03,.08),c*.55,smoothstep(.3,.7,n))+c*l*1.4+vec3(1.)*tick*1.2+c*ring*.18;o+=vec3(1.)*smoothstep(140.,640.,d)*1.6;gl_FragColor=vec4(o,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }` })); tube.visible = false; tube.frustumCulled = false; scene.add(tube);
const WORLD = () => [...grids.map(g => g.mesh), farGround, carMesh, dome, gate.m, ...farMarks];
function setEra(e) {
  deadIn[era] = [...dead]; dead.clear(); for (const k of deadIn[e]) dead.add(k); era = e; EMAP[e].forEach((v, i) => { FU.emap.value[i] = v; }); cells.fill(undefined); anims.clear(); taken.clear(); rlog.length = 0; blitzQ.length = 0; for (const c of cars) { c.p.x = 1e6; c.loose = 0; } for (const d of dinos) d.p.x = 1e6; gate.on = false; skyI = ERAS[e].sky; eraDirty = true; nextEra = (e + 1) % ERAS.length;
}
const lapse = { w: 0, ph: 1 }, eraC = ERAS.map(e => new THREE.Color(e.c));
// Clock faces that stream past inside the tunnel
const clocks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { t: U.time, c: { value: new THREE.Color() } }, vertexShader: `varying vec2 q;varying float id,fd;uniform float t;float h(float x){return fract(sin(x*91.7)*4375.5);}
  void main(){q=uv*2.-1.;id=float(gl_InstanceID);float z=mod(h(id)*900.+t*(150.+90.*h(id+3.)),900.)-860.,a=h(id+7.)*6.283+t*.15,r=9.+7.5*h(id+11.),s=3.5+6.*h(id+5.);fd=smoothstep(-860.,-500.,z)*smoothstep(30.,-25.,z);vec3 p=vec3(position.xy*s,0.);float w=(h(id+2.)-.5)*1.4;p=vec3(p.x*cos(w),p.y,p.x*sin(w));gl_Position=projectionMatrix*modelViewMatrix*vec4(p+vec3(cos(a)*r,sin(a)*r,z),1.);}`,
  fragmentShader: `varying vec2 q;varying float id,fd;uniform float t;uniform vec3 c;float hand(vec2 p,float a,float l,float w){vec2 d=vec2(sin(a),cos(a));float u=dot(p,d);return smoothstep(w,w*.4,abs(dot(p,vec2(d.y,-d.x))))*step(-.08,u)*step(u,l);}
  void main(){float r=length(q),a=atan(q.x,q.y),e=0.;e+=smoothstep(.05,.02,abs(r-.92))+.6*smoothstep(.02,.008,abs(r-.82));float k=abs(fract(a/6.2832*12.+.5)-.5);e+=smoothstep(.07,.03,k)*step(.66,r)*step(r,.8);float k2=abs(fract(a/6.2832*60.+.5)-.5);e+=.5*smoothstep(.2,.1,k2)*step(.75,r)*step(r,.8);
   float d=mod(id,2.)<.5?1.:-1.;e+=hand(q,d*t*(5.+mod(id,3.)*2.),.62,.03)+hand(q,d*t*(.6+mod(id,5.)*.2),.42,.05);e+=.1*step(r,.92);gl_FragColor=vec4(mix(c,vec3(1.),.45)*e*2.4,fd*min(1.,e));}` }), 64); clocks.frustumCulled = false; clocks.visible = false; clocks.instanceMatrix.array.fill(0); scene.add(clocks);
// Echoes of yourself from a moment ago
const echoes = Array.from({ length: 7 }, () => { const m = new THREE.Mesh(cloneG, glow('#fff', 0)); m.visible = false; m.frustumCulled = false; scene.add(m); return m; });
const FULL = 1e7; let growT = 0;
const timeReady = () => !!P.tr && !tun;
function timeKey() { if (tun) return; if (timeReady()) breakTime(); else nextSky(); }
function pickEra(d) { do nextEra = mod(nextEra + d, ERAS.length); while (nextEra === era); tone(d > 0 ? 900 : 700, .08, .12, 'square'); }
function breakTime(to = nextEra) {
  if (tun || P.dead) return; if (to === era) to = (era + 1) % ERAS.length; tun = { t: 0, to, from: era, hid: null }; P.tc = 0; P.tr = false; P.slam = false; growT = 0; rew = null; document.body.classList.add('tt');
  boom(36, 3, 1, 2600); tone(60, 1.6, .4, 'sawtooth', 900); ripple(P.pos, 1); shake = 1.5; for (let i = 0; i < 3; i++) wave(P.pos.clone().setY(P.pos.y + P.size), 30 + i * 30, .8 + i * .2, eraC[to], t2.copy(P.vel).normalize().lengthSq() > .5 ? t2.clone() : V(0, 0, 1));
}
const yearAt = k => { const n = ERAS[0].y, L = y => Math.sign(y - n) * Math.log10(1 + abs(y - n)), v = lerp(L(ERAS[tun.from].y), L(ERAS[tun.to].y), k); return n + Math.sign(v) * (10 ** abs(v) - 1); };
const yearText = y => y >= 0 ? (y < 1e4 ? String(Math.round(y)) : Math.round(y).toLocaleString('en-US')) : Math.round(-y).toLocaleString('en-US') + ' BC';
const T1 = 1.6, T2 = 4.2; // the old age falls away until T1, the tunnel runs until T2
function updTime(dt) {
  const v = P.vel.length(), full = topSpeed() * (P.fly ? 1.5 : 1) * .78; timeCd = max(0, timeCd - dt); P.tc ||= 0; let spin = 0, w = 0, echo = 0;
  if (growT) { growT += dt; const k = growT / 2.4; U.grow.value = 30 + k * k * 4800; if (k >= 1) { growT = 0; U.grow.value = FULL; } }
  if (tun) {
    const q = tun, t0 = q.t, t = q.t += dt; echo = 1; shake = max(shake, t < T2 ? .35 : 0); $('yr').textContent = yearText(yearAt(smooth(.5, T2 - .3, t))); $('yl').textContent = ERAS[t < T1 ? q.from : q.to].n;
    if ((tickT -= dt) < 0) { tickT = .28 - .2 * smooth(0, 2.6, t) + .3 * smooth(3.4, 4.2, t); tone(P.tcF ? 1900 : 1450, .05, .18, 'square'); P.tcF = !P.tcF; }
    if (t < T1) { w = 1; spin = 5 + 7 * t; U.grow.value = t < .3 ? FULL : 3600 * (1 - (t - .3) / (T1 - .3)) ** 3; if (random() < .5) { t3.copy(P.pos).setY(P.pos.y + P.size); bolt(t3.clone(), t3.clone().add(V().randomDirection().multiplyScalar(9 * P.size)), eraC[q.to], .05 * P.size); } }
    else if (t < T2) {
      if (!q.hid) { q.hid = WORLD().filter(o => o.visible); $('flash').animate?.([{ opacity: calm ? .1 : .8 }, { opacity: 0 }], 450); boom(44, 2.6, .9, 2200); ripple(P.pos, 1); } for (const o of q.hid) o.visible = false; for (const o of farMarks) o.visible = false;
      for (const m of [tube, clocks]) { m.visible = true; m.position.copy(P.pos).setY(P.pos.y + 1.2 * P.size); m.scale.setScalar(P.size); m.rotation.y = P.yaw; m.material.uniforms.c.value.copy(eraC[q.from]).lerp(eraC[q.to], smooth(2, 3.6, t)); }
      if (t > 2.6 && !q.done) { q.done = true; setEra(q.to); const T = SKIES[skyI]; for (const c of ['top', 'hor', 'sun', 'sea', 'cloud']) sky[c].copy(T[c]); for (const c of ['el', 'i', 'amb', 'night', 'cv']) sky[c] = T[c]; }
    } else {
      if (t0 < T2) { for (const o of q.hid) o.visible = true; tube.visible = clocks.visible = false; growT = .001; U.grow.value = 30; if (P.pos.y > 700) P.pos.y = 420; const E = ERAS[era]; toast(E.n, 'Year ' + yearText(E.y)); $('flash').animate?.([{ opacity: calm ? .15 : 1 }, { opacity: 0 }], 900); for (let i = 0; i < 5; i++) wave(tmp.copy(P.pos).setY(max(1, groundY(P.pos))).clone(), 200 + i * 520, 1.2 + i * .3, eraC[era]); boom(38, 3.2, 1, 1800); ripple(P.pos, 1); shake = 2; [0, 2, 4, 7].forEach((n, i) => setTimeout(() => tone(SCALE[n], .9, .16), i * 90)); feat('time'); if (!S.ages[era]) { S.ages[era] = 1; gain(.5); if (ERAS.every((_, i) => S.ages[i])) feat('ages'); } save(); }
      if (t > T2 + .9) { // hand control back somewhere clear: a street if there is one, else the top of whatever grew here
        const at = solid(tmp.copy(P.pos).setY(P.pos.y + .5)); if (at?.b) { const X = P.pos.x; P.pos.x = (floor(X / CELL) + .5) * CELL; const again = solid(tmp.copy(P.pos).setY(P.pos.y + .5)); if (again?.b) P.pos.y = again.b.h + .1; } tun = null; timeCd = 4; trailP.forEach(p => p.copy(P.pos)); document.body.classList.remove('tt');
      }
    }
  } else {
    const fast = !P.dead && !rew && v > full && !timeCd; if (P.tr) { P.tc = fast ? 1 : P.tc - dt * .09; if (P.tc < .25) { P.tr = false; P.tc = 0; } }
    else { P.tc = fast ? P.tc + dt / 3 : max(0, P.tc - dt * .4); if (P.tc >= 1) { P.tc = 1; P.tr = true; ripple(P.pos, .8); boom(60, 1.2, .5); tone(700, .5, .2, 'triangle', 1500); wave(P.pos, 60, .7, eraC[nextEra], t2.copy(P.vel).normalize().clone()); } }
    if (fast && !P.tr) { // the sun starts to race, and your past selves fall behind
      w = smooth(.2, .75, P.tc); spin = 1 + 9 * P.tc * P.tc; echo = smooth(.15, .6, P.tc); if ((tickT -= dt) < 0) { tickT = .4 - P.tc * .3; tone(P.tcF ? 1900 : 1500, .05, .12, 'square'); P.tcF = !P.tcF; }
      if (random() < P.tc * .5) { t3.copy(P.pos).setY(P.pos.y + P.size); bolt(t3.clone(), t3.clone().addScaledVector(P.vel, .03).add(V(rnd(-14, 14), rnd(0, 12), rnd(-14, 14)).multiplyScalar(P.size)), col(), .05 * P.size); }
    } else if (P.tr) echo = .45;
  }
  lapse.w += ((calm ? min(w, .4) : w) - lapse.w) * (1 - exp(-dt * (w ? 5 : 2))); if (lapse.w < .003) { lapse.w = 0; lapse.ph = 1; } lapse.ph += (calm ? min(spin, 1.5) : spin) * dt;
  P.echo = (P.echo || 0) + (echo - (P.echo || 0)) * (1 - exp(-dt * 5)); echoes.forEach((m, i) => { m.visible = P.echo > .03 && body.visible; if (!m.visible) return; const n = i + 1, q = v > 1 ? 1 / v : 0; m.position.copy(P.pos).addScaledVector(P.vel, -q * n * 1.15 * P.size).add(t2.set(sin(simT * 5 + n) * .12 * n, cos(simT * 4 + n * 1.3) * .08 * n, 0).multiplyScalar(P.size)); m.quaternion.copy(hero.quaternion).multiply(body.quaternion); m.scale.setScalar(P.size * (1 + build * .12)); m.material.color.copy(tun ? eraC[tun.to] : col()); m.material.opacity = P.echo * .34 * (1 - i / 7); });
  // Rewind keeps the last six seconds
  if (rew) { rew.t += dt; const n = Math.ceil(hist.length * dt / max(.05, 1.3 - rew.t)); let h = null; for (let i = 0; i < n && hist.length; i++) h = hist.pop(); if (h) { P.pos.copy(h.p); P.yaw = h.y; P.fly = h.f; rew.h = h; } P.vel.set(0, 0, 0); if (random() < .5) ripple(P.pos, .25); if (!hist.length || rew.t > 1.6) { if (rew.h) P.vel.copy(rew.h.v); rew = null; P.bal = !P.fly; } }
  else if (!tun && (histT -= dt) < 0) { histT = .05; hist.push({ p: P.pos.clone(), v: P.vel.clone(), y: P.yaw, f: P.fly }); if (hist.length > 120) hist.shift(); }
}
function rewind() { if (hist.length < 5 || tun) return; rew = { t: 0 }; P.sw = null; zip = null; P.hp = 100; tone(200, 1.3, .3, 'sawtooth', 1400); for (const q of rlog) if (simT - q.t < 6.5 && q.b.dead && getCell(q.c.cx, q.c.cz) === q.c) setB(q.c, q.b, false); rlog.length = 0; toast('', 'Rewinding six seconds'); }

/* ---------- dinosaurs ---------- */
const dinoGeo = f => { const l = [], put = (g, c, lg = 0) => { const k = new THREE.Color(c), n = g.attributes.position.count; g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [k.r, k.g, k.b]).flat(), 3)); g.setAttribute('lg', new THREE.Float32BufferAttribute(new Float32Array(n).fill(lg), 1)); l.push(g); };
  const ball = (x, y, z, a, b, d, c) => put(new THREE.SphereGeometry(1, 14, 10).scale(a, b, d).translate(x, y, z), c), seg = (a, b, r1, r2, c, lg) => { const A = V(...a), B = V(...b); put(new THREE.CylinderGeometry(r2, r1, A.distanceTo(B), 9).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), B.clone().sub(A).normalize())).translate(...A.add(B).multiplyScalar(.5).toArray()), c, lg); }; f(ball, seg); return mergeGeometries(l); };
const uT = U.time, dinoMat = fly => { const m = new THREE.MeshLambertMaterial({ vertexColors: true }); m.onBeforeCompile = s => { s.uniforms.dt = uT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float lg;uniform float dt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat ph=float(gl_InstanceID)*1.7;' + (fly ? 'transformed.y+=abs(position.x)*.42*sin(dt*4.+ph);' : 'transformed.z+=lg*sin(dt*5.+ph)*max(0.,7.-position.y)*.28;transformed.x+=sin(dt*2.5+ph)*max(0.,position.z-4.)*.09;')); }; m.customProgramCacheKey = () => 'dino' + fly; return m; };
const DK = [
  { n: low ? 6 : 12, sp: 4, r: 9, mat: dinoMat(0), geo: dinoGeo((ball, seg) => { const c = '#6f8a5a', d = '#56704a'; ball(0, 9, 0, 3.1, 3, 6, c); ball(0, 7.8, 0, 2.7, 2.4, 5.2, '#a9b48a'); seg([0, 10, -4.5], [0, 16, -9], 1.9, 1.1, c); seg([0, 16, -9], [0, 22, -11], 1.1, .75, c); ball(0, 22.4, -12, .95, .85, 1.7, d); for (const x of [-.6, .6]) ball(x, 22.9, -12.6, .18, .22, .18, '#111'); seg([0, 9.6, 5], [0, 7, 12], 1.9, .9, c); seg([0, 7, 12], [0, 5.5, 20], .9, .15, d); for (const [x, z, g] of [[-1.9, -3.4, 1], [1.9, -3.4, -1], [-1.9, 3.4, -1], [1.9, 3.4, 1]]) seg([x, 8, z], [x, 0, z], 1.2, .95, d, g); }) },
  { n: low ? 4 : 8, sp: 8, r: 6, rex: 1, mat: dinoMat(0), geo: dinoGeo((ball, seg) => { const c = '#8a5a3a', d = '#633c28'; ball(0, 6.4, 0, 1.6, 1.9, 3.5, c); ball(0, 5.8, -.4, 1.3, 1.5, 2.8, '#c9a679'); seg([0, 7, -2.4], [0, 9.3, -4], 1.3, 1, c); ball(0, 9.8, -5.2, 1, .95, 1.9, c); ball(0, 9, -5.4, .75, .4, 1.6, d); for (let i = 0; i < 5; i++) for (const x of [-.6, .6]) ball(x, 9.25, -6.6 + i * .45, .08, .22, .08, '#fff8e0'); for (const x of [-.8, .8]) ball(x, 10.4, -5.4, .2, .22, .24, '#ffd23f'); seg([0, 6.6, 2.6], [0, 6.3, 6.5], 1.3, .6, c); seg([0, 6.3, 6.5], [0, 6.8, 10.5], .6, .1, d); for (const x of [-1, 1]) { seg([x * 1.1, 6, .6], [x * 1.3, 3, -.4], 1, .55, c, x); seg([x * 1.3, 3, -.4], [x * 1.3, .4, .7], .5, .32, d, x); seg([x * 1.3, .35, .9], [x * 1.3, .25, -1], .4, .3, d, x); seg([x * 1, 6.9, -2.6], [x * 1, 5.9, -3.4], .2, .14, d); } }) },
  { n: low ? 8 : 16, sp: 22, r: 5, air: 1, mat: dinoMat(1), geo: dinoGeo((ball, seg) => { const c = '#b98a5a', d = '#7a4a34'; ball(0, 0, 0, .7, .6, 2, c); seg([0, .1, -1.6], [0, .5, -3], .4, .3, c); ball(0, .6, -3.4, .4, .4, .7, d); seg([0, .6, -3.8], [0, .4, -5.8], .28, .04, '#e3c08a'); seg([0, .8, -3.2], [0, 1.5, -1.6], .25, .05, '#ff5a3c'); for (const x of [-1, 1]) { ball(x * 2.6, .1, -.3, 2.6, .1, 1.3, d); ball(x * 6, .1, .3, 2.6, .07, .8, c); } }) }
].map(k => { const m = new THREE.InstancedMesh(k.geo, k.mat, k.n); m.frustumCulled = false; m.castShadow = !low; m.visible = false; scene.add(m); return { ...k, m }; });
const dinos = DK.flatMap(k => Array.from({ length: k.n }, (_, i) => ({ k, i, p: V(1e6), v: V(), yaw: 0, l: 0, e: new THREE.Euler(), s: 1, turn: 0 })));
let roarT = 0;
function throwDino(d, v) { d.l = 5; d.v.copy(v).clampLength(25, 110); d.v.y = max(d.v.y, 0) + 26; boom(90, .4, .5); tone(170, .5, .25, 'sawtooth', 70); count('dino', 2); gain(.01); burst(dust, d.p, 8, 20, 1.2, 6, DUST, 6, 0, .5); }
function updDinos(dt) {
  const on = era === 1 && !tun; for (const k of DK) k.m.visible = on; if (!on) return; roarT -= dt;
  for (const d of dinos) {
    const k = d.k, far = hypot(d.p.x - P.pos.x, d.p.z - P.pos.z);
    if (far > 900) { const a = random() * 6.28, q = rnd(d.p.x > 9e5 ? 40 : 450, 800); d.p.set(P.pos.x + cos(a) * q, 0, P.pos.z + sin(a) * q); d.l = 0; d.s = rnd(.75, 1.35); d.yaw = random() * 6.28; d.e.set(0, d.yaw, 0); if (k.air) d.p.y = rnd(60, 220); else if (cellAt(d.p.x, d.p.z).type !== 'wild' || solid(tmp.copy(d.p).setY(1))) d.p.x = 1e6; }
    else if (d.l) { d.l -= dt; d.v.y -= 36 * dt; d.p.addScaledVector(d.v, dt); d.e.x += dt * 5; d.e.z += dt * 3; const g = groundY(d.p); if (d.p.y < g) { d.p.y = g; d.v.multiplyScalar(.5); d.v.y = abs(d.v.y) * .6; } if (d.l <= 0) { d.l = 0; d.p.x = 1e6; } }
    else {
      const near = d.p.distanceTo(P.pos), hunt = k.rex && near < 170 && P.pos.y < 25, sp = k.sp * (hunt ? 2.4 : 1);
      if (hunt) { const w = Math.atan2(d.p.x - P.pos.x, d.p.z - P.pos.z); d.yaw += (mod(w - d.yaw + PI, 2 * PI) - PI) * dt * 2; if (roarT < 0 && near < 120) { roarT = 6; tone(95, 1.1, .4, 'sawtooth', 48); } } else if (random() < dt * .3) d.turn = rnd(-.5, .5);
      if (!hunt) d.yaw += d.turn * dt; const X = -sin(d.yaw), Z = -cos(d.yaw); tmp.set(d.p.x + X * 14, 1, d.p.z + Z * 14);
      if (!k.air && (cellAt(tmp.x, tmp.z).type !== 'wild' || solid(tmp))) d.yaw += dt * 2.4; else if (!(hunt && near < 7)) { d.p.x += X * sp * dt; d.p.z += Z * sp * dt; } d.e.set(0, d.yaw, k.air ? d.turn * .8 : 0);
      if (hunt && near < 9 && P.vel.length() < 40 && (d.bite = (d.bite || 0) - dt) < 0) { d.bite = 1.2; hurt(16); }
      if (near < k.r * d.s + 2 * P.size && P.vel.length() > 60) throwDino(d, P.vel);
    }
    M4.compose(d.p, Q.setFromEuler(d.e), t2.setScalar(d.s)); k.m.setMatrixAt(d.i, M4);
  }
  for (const k of DK) k.m.instanceMatrix.needsUpdate = true;
}

/* ---------- pose and camera ---------- */
const suitWing = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ color: '#ff4b2b', emissive: '#7a1405', side: THREE.DoubleSide }));
{ const a = []; for (const s of [-1, 1]) for (const q of [[-.3, 1.5], [-1.06, 1.4], [-.42, .1], [-.3, 1.5], [-.42, .1], [-.1, .8], [-.1, .8], [-.42, .1], [0, .3]]) a.push(q[0] * -s, q[1], .06); suitWing.geometry.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); suitWing.geometry.computeVertexNormals(); suitWing.visible = false; body.add(suitWing); }
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), camP = V();
function pose(dt) {
  const v = P.vel.length(), hs = hypot(P.vel.x, P.vel.z), s = surge(), t = simT; if (hs > 1.5) { let d = Math.atan2(-P.vel.x, -P.vel.z) - P.face; d = mod(d + PI, 2 * PI) - PI; P.face += d * (1 - exp(-dt * 12)); }
  body.visible = (!P.fp || simT === 0 || !!tun) && !(P.ghost > 0 && sin(simT * 40) > -.4); trail.visible = body.visible; hero.position.copy(P.pos); P.pump = max(0, (P.pump || 0) - dt * .8); hero.scale.setScalar(P.size * (1 + .45 * sin(PI * P.pump) * P.pump)); { const w = min(1.2, S.rank / 12 + min(S.asc, 10) * .01) + sin(PI * P.pump) * .25 + (P.ki || 0) * .12; build += (w - build) * (1 - exp(-dt * 3)); muscle(build); } hero.rotation.y = P.face; 
  const gl = P.gl > 0, climb = P.wall > 0, tilt = P.dead ? -1.5 : P.sw ? -Math.asin(clamp(t2.copy(P.sw.a).sub(P.pos).normalize().dot(t3.set(-sin(P.face), 0, -cos(P.face))), -.95, .95)) : P.fly || gl || zip ? -clamp(v / 45, 0, 1) * (PI / 2 - clamp(Math.atan2(P.vel.y, hs), -1.4, 1.4)) * .95 : climb ? .25 : P.slam ? -.4 : -clamp(hs / 70, 0, 1) * .5; P.tilt += (tilt - P.tilt) * (1 - exp(-dt * 9)); body.rotation.x = P.tilt; body.position.y = P.fly ? sin(t * 2) * .08 : 0;
  P.phase += dt * clamp((climb ? 60 : hs) * .75, 0, 32) / (P.big ? 3 : 1); const a = sin(P.phase), run = P.fly || (!P.ground && !climb) ? 0 : clamp((climb ? 40 : hs) / 14, 0, 1), k = 1 - exp(-dt * 14), set = (o, x) => { o.rotation.x += (x - o.rotation.x) * k; };
  const fast = P.fly && v > 25; suitWing.visible = gl; { const z = gl ? 1.35 : 0, q = 1 - exp(-dt * 12); for (const [o, w] of [[armL.a, -z], [armR.a, z], [legL.a, -z * .22], [legR.a, z * .22]]) o.rotation.z += (w - o.rotation.z) * q; body.rotation.z += ((gl ? clamp((mod(P.yaw - P.face + PI, 2 * PI) - PI) * 2.5, -.9, .9) : 0) - body.rotation.z) * q * .5; }
  set(legL.a, P.sw ? .9 : run ? a * 1.05 * run : fast ? -.05 : .25); set(legR.a, P.sw ? .35 : run ? -a * 1.05 * run : fast ? .1 : -.15); set(legL.b, run ? -max(0, -cos(P.phase)) * 1.5 * run : -.2); set(legR.b, run ? -max(0, cos(P.phase)) * 1.5 * run : -.45);
  set(armL.a, P.sw && hand < 0 ? 3 : gl ? 0 : firing ? 1.5 : run ? -a * run : fast ? -.15 : P.slam ? 2.6 : -.2); set(armR.a, P.punchT <= 0 && (zip || P.sw && hand > 0) ? 3 : gl ? 0 : P.punchT > 0 ? 1.7 : punching ? -1 : firing ? 1.5 : run ? a * run : fast ? 3 : P.slam ? 2.6 : -.2); set(armL.b, run ? 1.5 * run : .15); set(armR.b, P.punchT > 0 ? 0 : punching ? 1.9 : run ? 1.5 * run : .1);
  const cg = capeGeo.attributes.position, f = clamp(v / 40, .08, 1); for (let i = 0; i < cg.count; i++) { const x = cape0[i * 3], y = cape0[i * 3 + 1], d = (.675 - y) / 1.35, w = sin(t * (6 + f * 14) - d * 7 + x * 3) * .13 * d * (0.4 + f); cg.setXYZ(i, x * (1 + d * .5), -d * 1.35 * (P.fly ? 1 : 1 - f * .45), d * (P.fly ? .25 : .15 + f * .85) + w); } cg.needsUpdate = true; capeGeo.computeVertexNormals();
  const c = col(); eyeM.color.copy(c).multiplyScalar(1 + S.rank * .35 + s * 2); trim.color.copy(c); trim.emissive.copy(c); trim.emissiveIntensity = .15 + s * 1.2 + S.rank * .05; suit.emissive.copy(c); suit.emissiveIntensity = build * .025 * (1 + .5 * sin(t * 3)) + P.pump * .5; suit.color.set('#1b3f4a').lerp(t2c.copy(c).multiplyScalar(.2), smooth(4, 9, S.rank)); suit.metalness = .35 + .4 * smooth(4, 10, S.rank);
  halo.visible = S.rank >= 5; halo.material.color.copy(c); halo.rotation.z = t; halo.scale.setScalar(1 + min(5, S.rank - 5) * .1); wings.visible = S.rank >= 7; for (const m of wings.children) { m.material.color.copy(c); m.rotation.z = -m.userData.s * (.5 + m.userData.i * .23 + sin(t * 3) * .08 - (fast ? .15 : 0)); }
  // aura grows with rank, ascension, current speed and powering up
  const ki = P.ki || 0, glowK = min(1, .2 + S.rank * .055 + min(S.asc, 10) * .02 + s * .35 + ki * .5), big = 1 + S.rank * .06 + min(S.asc, 20) * .02 + s * .35 + ki * .8, fly = clamp(v / 40, 0, 1);
  auraG.visible = body.visible && !P.dead; auraG.position.copy(P.pos).setY(P.pos.y + (P.fly && v > 25 ? .5 : .95) * P.size); auraG.scale.setScalar(P.size);
  t2.copy(P.vel).multiplyScalar(-1 / max(v, .01)).lerp(t3.set(0, 1, 0), 1 - fly).normalize(); if (t2.lengthSq() < .5) t2.set(0, 1, 0); auraG.quaternion.slerp(qa.setFromUnitVectors(t3.set(0, 1, 0), t2), 1 - exp(-dt * 10));
  for (const m of auras) { const d = m.userData, u = m.material.uniforms; u.c.value.copy(c); u.a.value = glowK * d.k * .62 * (1 - .62 * smooth(4, 13, S.rank) * (1 - ki)); u.len.value = 1.5 + big * .75 + s * 2.2; m.scale.set(.62 * d.w * big, 1.15 * d.h * (1 + (big - 1) * .4), .62 * d.w * big); }
  auraL.color.copy(c); auraL.position.copy(P.pos).setY(P.pos.y + 5 * P.size); auraL.distance = 45 * P.size + S.rank * 8; auraL.intensity = glowK * (14 + 24 * (1 - exp(-S.rank / 5))) * P.size ** 1.5 * (.85 + .15 * sin(t * 23));
  if (!P.dead && random() < glowK * .8) sparks.add(tmp.copy(P.pos).add(t3.set(rnd(-1, 1), rnd(0, 1.4), rnd(-1, 1)).multiplyScalar(P.size * big)), t2.set(rnd(-1, 1), rnd(3, 8), rnd(-1, 1)).multiplyScalar(P.size).addScaledVector(P.vel, .9), .8, .22 * P.size * big, c);
  if (P.ground && (S.rank >= 4 || ki > .1) && v < 8 && (P.pulse = (P.pulse || 0) - dt) < 0) { P.pulse = 1.1 - ki * .7; wave(t3.copy(P.pos).setY(P.pos.y + .15), (5 + S.rank * 1.6 + ki * 14) * P.size, .9, c); }
  if ((S.rank >= 3 || ki > .5) && random() < .02 + S.rank * .008 + ki * .15) { const q = V().randomDirection().multiplyScalar(1.1 * P.size * big).add(P.pos); q.y += P.size; bolt(q, q.clone().add(V().randomDirection().multiplyScalar(1.6 * P.size * big)).addScaledVector(P.vel, .006), c, .022 * P.size); }
  if (S.rank >= 3 && s > .4 && random() < .1) { t3.copy(P.pos).setY(P.pos.y + P.size); bolt(t3.clone(), t3.clone().addScaledVector(P.vel, .02).add(V().randomDirection().multiplyScalar(5 * P.size)), c, .04 * P.size); }
  // trail
  for (let i = TN - 1; i > 0; i--) trailP[i].copy(trailP[i - 1]); trailP[0].copy(P.pos).setY(P.pos.y + (P.fly ? .9 : 1.1) * P.size); if (trailP[1].distanceTo(trailP[0]) > 2500) trailP.forEach(p => p.copy(trailP[0]));
  for (let i = 0; i < TN; i++) { const p = trailP[i], q = trailP[min(TN - 1, i + 1)], b = (1 - i / TN) * clamp(p.distanceTo(camera.position) / (camDist * 1.1), 0, 1) ** 3; t2.copy(i ? trailP[i - 1] : p).sub(q); t3.copy(p).sub(camera.position); t2.cross(t3); if (t2.lengthSq() > 1e-6) t2.setLength((.05 + s * .1) * P.size * b); tmp.copy(p).add(t2).toArray(trailA, i * 6); tmp.copy(p).sub(t2).toArray(trailA, i * 6 + 3); for (const o of [0, 3]) { trailC[i * 6 + o] = c.r * b * s * .5; trailC[i * 6 + o + 1] = c.g * b * s * .5; trailC[i * 6 + o + 2] = c.b * b * s * .5; } }
  trailG.attributes.position.needsUpdate = trailG.attributes.color.needsUpdate = true;
}
let menuK = 1;
function cam(dt) {
  const v = P.vel.length(), s = surge();
  if (!running && simT === 0) { demo += dt * .05; P.yaw = .3 + sin(demo) * .25; P.pitch = -.2; }
  const wantD = (5.2 + s * 5 + S.rank * .12) * (1 + (min(P.size, 3) - 1) * .42 + max(0, P.size - 3) * .72) * (tun ? .8 : 1); camDist += (wantD - camDist) * (1 - exp(-dt * 4));
  const head = t3.copy(P.pos).setY(P.pos.y + 1.75 * P.size); { const t = tun ? tun.t : 0, o = !tun || calm ? 0 : 2.5 * smooth(0, 1.5, t) + 1.2 * smooth(1.3, 3.3, t) + (2 * PI - 3.7) * smooth(3, T2 + .5, t), k = tun ? smooth(0, .8, t) * (1 - smooth(T2, T2 + .8, t)) : 0; camera.rotation.set(lerp(P.pitch, -.16 - .1 * sin(t * .9), k), P.yaw + o, 0, 'YXZ'); } menuK = simT === 0 ? 1 : menuK * exp(-dt * 2.2); tmp.set(lerp(.9 * P.size, innerWidth > 800 ? -3.4 : -.6, menuK), .35 * P.size, camDist); if (P.fp && simT && !tun) tmp.set(0, 0, -.1); if (tun) { const k = smooth(0, .8, tun.t) * (1 - smooth(T2, T2 + .8, tun.t)); tmp.x *= 1 - k; tmp.y = lerp(tmp.y, (P.fly ? -1.75 : -1.05) * P.size, k); } tmp.applyQuaternion(camera.quaternion);
  let f = 1; if (P.pos.y < 1010 && !tun) for (let i = 1; i <= 12; i++) { camP.copy(head).addScaledVector(tmp, i / 12); if (solid(camP)) { f = max(.18, (i - 1) / 12); break; } } P.cf = f < (P.cf || 1) ? f : lerp(P.cf || 1, f, 1 - exp(-dt * 5));
  camera.position.copy(head).addScaledVector(tmp, P.cf); camera.position.y = max(camera.position.y, groundY(camera.position) + .4);
  shake = max(0, shake - dt * 2.2); if (!calm) { const q = (shake * shake * .02 + (s > .6 ? (s - .6) * .006 : 0)); camera.rotation.x += rnd(-q, q); camera.rotation.y += rnd(-q, q); }
  const fov = 64 + (calm ? 6 : 34) * s ** 1.3 + (P.over ? 5 : 0); const wf = calm ? 0 : 12 * smooth(3000, 18000, v); camera.fov += (fov + wf - camera.fov) * (1 - exp(-dt * 4)); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  const len = clamp(v * .02, 0, 34); streaks.material.opacity = calm ? 0 : clamp((s - .25) * .5, 0, .4); t2.copy(P.vel).normalize();
  streakP.forEach((p, i) => { p.addScaledVector(P.vel, -dt * .5); p.x = mod(p.x + 60, 120) - 60; p.y = mod(p.y + 40, 80) - 40; p.z = mod(p.z + 60, 120) - 60; const o = hypot(p.x, p.y, p.z) < 14 ? 1e5 : 0; for (let k = 0; k < 3; k++) { const e = 'xyz'[k]; streakA[i * 6 + k] = camera.position[e] + p[e] + o; streakA[i * 6 + 3 + k] = camera.position[e] + p[e] + o + t2[e] * len; } }); streakG.attributes.position.needsUpdate = true;
}

/* ---------- effects update ---------- */
function updBeam(dt) {
  const on = running && firing && has('beam') && !P.dead; ABIL[2].el.classList.toggle('on', on); beam.visible = on; if (!on) return;
  const h = aim(), w = (.18 + .05 * S.rank) * P.size * rnd(.8, 1.2) * (1 + surge()); t2.copy(P.pos).setY(P.pos.y + 1.4 * P.size); t3.copy(aimP).sub(t2); beam.position.copy(t2); beam.scale.set(w, t3.length(), w); beam.quaternion.setFromUnitVectors(V(0, 1, 0), t3.normalize()); beam.material.color.copy(col());
  if (h) { const d = 60 * might() * dt; burst(sparks, aimP, 3, 40, .5, 2 + S.rank * .5, FIRE, 0, 30); if (h.rv && rival.ht <= 0) rivalHit(8 * might()); if (h.e) hurtFoe(h.e, d * 2); if (h.boss) { boss.hitT = 0; hurtBoss(d * 1.6); } if (h.b) { h.b.heat += d; if (h.b.heat > 20 + h.b.h * .35) smashB(h.c, h.b); } }
  if (ac && random() < .25) tone(rnd(700, 900), .12, .05, 'sawtooth', 300);
}
function updFx(dt, wdt) {
  for (let i = fx.length; i--;) { const f = fx[i]; f.t += wdt > dt * .5 ? dt : dt * .3; const k = f.t / f.life; if (k >= 1) { killFx(f); fx.splice(i, 1); } else f.upd(f, k); }
  for (const [k, a] of anims) { const b = a.b; b.f = clamp(b.f + (b.dead ? -wdt * 1.1 : wdt * .9), 0, 1); if (getCell(a.c.cx, a.c.cz) === a.c) { city.fill(a.c); for (const g of onCity) refill(g, a.c); } if (b.f === (b.dead ? 0 : 1)) anims.delete(k); }
  deb.forEach((d, i) => { if (d.l > 0) { d.l -= wdt; if (hole) d.v.addScaledVector(t2.copy(hole.g.position).sub(d.p).normalize(), 260 * wdt); d.v.y -= 30 * wdt; d.p.addScaledVector(d.v, wdt); if (d.p.y < d.s / 2) { d.p.y = d.s / 2; d.v.y = abs(d.v.y) * .35; d.v.x *= .8; d.v.z *= .8; } d.r.x += wdt * 3; d.r.y += wdt * 2; M4.compose(d.p, Q.setFromEuler(d.r), t2.setScalar(d.s * min(1, d.l * 2))); } else M4.makeScale(0, 0, 0); debris.setMatrixAt(i, M4); }); debris.instanceMatrix.needsUpdate = true;
  if (hole) { const h = hole; h.t += wdt; const k = smooth(0, .8, h.t) * (h.t > 6 ? max(.01, 1 - (h.t - 6) * 3) : 1), r = h.R * .15 * k; h.g.scale.setScalar(max(.01, r)); h.r1.rotation.z += dt * 5; h.r2.lookAt(camera.position); if ((h.next -= wdt) < 0 && h.t < 6) { h.next = .25; const R = h.R * smooth(0, 5, h.t), y = h.g.position; hit(V(y.x, 5, y.z), R, 14 * might()); shake = max(shake, .5); for (let i = 0; i < 12; i++) { t3.set(rnd(-1, 1), rnd(-.4, .4), rnd(-1, 1)).setLength(R); sparks.add(tmp.copy(y).add(t3), t2.copy(t3).multiplyScalar(-1.4), .9, 5, FIRE); } } if (h.t > 6.3) { scene.remove(h.g); hole = null; explode(h.g.position, h.R); } }
  for (let i = mets.length; i--;) { const m = mets[i]; m.t += wdt; const k = clamp(m.t / 1.3, 0, 1); m.m.position.lerpVectors(m.a, m.q, k); m.m.rotation.x += dt * 4; if (m.t > 0) { sparks.add(m.m.position, t2.set(rnd(-9, 9), 30, rnd(-9, 9)), .7, 20, FIRE); } if (k >= 1) { scene.remove(m.m); mets.splice(i, 1); explode(m.q, 50 + 8 * reach()); } }
  if (novaW) { const n = novaW; n.r += dt * 900; n.m.scale.setScalar(n.r); n.m.material.opacity = .13 * (1 - n.r / n.R); hit(n.p.clone().setY(min(n.p.y, 5)), n.r, 60 * might() * dt); fxBudget = min(fxBudget, 3); if (n.r > n.R) { scene.remove(n.m); novaW = null; } }
  if (shardList) { shardList.forEach((s, i) => { s.p.addScaledVector(s.v, wdt * .4); s.e.x += wdt * .2; M4.compose(s.p, Q.setFromEuler(s.e), t2.setScalar(s.s)); shards.setMatrixAt(i, M4); }); shards.instanceMatrix.needsUpdate = true; }
  sparks.u.h.value = dust.u.h.value = renderer.domElement.height / (2 * Math.tan(camera.fov * PI / 360)); sparks.update(wdt); dust.update(wdt); gate.m.material.opacity = .75 + .25 * sin(simT * 6);
}
let ripT = 9, ripA = 0;
function ripple(p, a) { if (low || ripT < .12 && a < ripA) return; tmp2.copy(p).project(camera); if (tmp2.z > 1) tmp2.set(0, 0, 0); lens.uniforms.sh.value.x = tmp2.x * .5 + .5; lens.uniforms.sh.value.y = tmp2.y * .5 + .5; ripT = 0; ripA = a; }
let flashT = 0, stormT = 2;
const NTOP = new THREE.Color('#040a16'), NHOR = new THREE.Color('#1a3048'), DUSKC = new THREE.Color('#ff8a4a');
function updSky(dt) {
  const T = SKIES[skyI], k = 1 - exp(-dt * 1.5); for (const c of ['top', 'hor', 'sun', 'sea', 'cloud']) sky[c].lerp(T[c], k); for (const c of ['el', 'i', 'amb', 'night', 'cv']) sky[c] = lerp(sky[c], T[c], k);
  let el = sky.el, nt = sky.night, si = sky.i; if (lapse.w) { const L = lapse.w, u = sin(lapse.ph), n = smooth(.12, -.3, u), d = smooth(.45, .05, abs(u)) * (1 - n); el = lerp(el, max(.07, abs(u) * .95), L); nt = lerp(nt, n, L); si = lerp(si, .5 + 3.3 * max(0, u), L); sky.top.copy(T.top).lerp(NTOP, n * L); sky.hor.copy(T.hor).lerp(NHOR, n * L).lerp(DUSKC, d * L * .6); }
  const y = max(0, camera.position.y), space = smooth(3500, 16000, y), az = lapse.w ? lapse.w * sin(lapse.ph * .5) * 1.1 : 0; sunDir.set((-.6 * cos(az) + .8 * sin(az)) * cos(el), sin(el), (-.8 * cos(az) - .6 * sin(az)) * cos(el)).normalize(); updEnv(dt); SU.space.value = space; SU.cv.value = sky.cv; U.night.value = nt; SU.divine.value = min(1.3, max(0, S.rank - 4) / 5); SU.god.value.copy(col());
  if (skyI === 3 && running && (stormT -= dt) < 0) { stormT = rnd(1.5, 5); const a = P.pos.clone().add(V(rnd(-900, 900), 0, rnd(-900, 900))); bolt(a.clone().setY(900), a.setY(0), '#d8f6ff', 2.5); flashT = .25; boom(45, 2.2, .3, 300); } flashT = max(0, flashT - dt);
  sun.color.copy(sky.sun); sun.intensity = si; hemi.color.copy(sky.top).lerp(sky.hor, .55).lerp(COLORS[9], .25); hemi.groundColor.copy(sky.hor).multiplyScalar(.5); hemi.intensity = sky.amb * (1 + (flashT > 0 && !calm ? 2 : 0)); scene.fog.color.copy(sky.hor); scene.fog.density = FU.fd.value = (.00021 + (skyI === 3 ? .0001 : 0)) * lerp(1, .07, smooth(300, 9000, y)); FU.lit.value = clamp(si / 3, .3, 1);
  // Snap the shadow camera to whole texels in light space so shadow edges do not crawl
  const g = 960 / 3072, lr = t2.set(0, 1, 0).cross(sunDir).normalize(), lu = t3.copy(sunDir).cross(lr), pa = P.pos.dot(lr), pb = P.pos.dot(lu); tmp.copy(P.pos).addScaledVector(lr, Math.round(pa / g) * g - pa).addScaledVector(lu, Math.round(pb / g) * g - pb);
  U.edgeC.value.set(P.pos.x, P.pos.z); U.wet.value += ((skyI === 3 ? 1 : 0) - U.wet.value) * k; CU.pl.value.copy(P.pos); CU.org.value.set(mod(P.pos.x + offX * CELL, CLOUD_L), mod(P.pos.z + offZ * CELL, CLOUD_L));
  if (!low) { const u = lens.uniforms; u.t.value = U.time.value; u.asp.value = camera.aspect; u.wc.value.copy(col()); u.warp.value = running && !calm ? max(smooth(1200, 14000, P.vel.length()), tun ? .25 : P.tr ? 0 : (P.tc || 0) * .8) : 0; ripT += dt; u.sh.value.z = ripT * 1.5; u.sh.value.w = calm ? 0 : ripA * max(0, 1 - ripT * 1.3);
    lens.uniforms.spd.value = calm ? 0 : (tun ? .3 : clamp((surge() - .25) * 1.3, 0, 1)) * (running ? 1 : 0); tmp2.copy(camera.position).addScaledVector(sunDir, 900).project(camera); lens.uniforms.sunP.value.set(tmp2.x * .5 + .5, tmp2.y * .5 + .5); lens.uniforms.sunV.value = tmp2.z < 1 ? smooth(1.5, .8, max(abs(tmp2.x), abs(tmp2.y))) * (1 - space) * (1 - .7 * sky.night) : 0; }
  sun.target.position.copy(tmp); sun.position.copy(tmp).addScaledVector(sunDir, 1200);
  dome.position.copy(camera.position); farGround.position.set(P.pos.x, SEA, P.pos.z); FU.off.value.set(offX, offZ); FU.cen.value.set(Math.round(P.pos.x / CELL) + offX, Math.round(P.pos.z / CELL) + offZ); if (P.pos.y < 6000) moon.position.set(P.pos.x - 21000, 33000, P.pos.z + 20000);
}
function rebase() {
  if (abs(P.pos.x) < 14000 && abs(P.pos.z) < 14000) return false; const ix = Math.round(P.pos.x / CELL), iz = Math.round(P.pos.z / CELL), d = V(ix * CELL, 0, iz * CELL); offX += ix; offZ += iz;
  for (const p of [P.pos, prev, camera.position, gate.m.position, moon.position, ...trailP, ...sparks.d.map(q => q.p), ...dust.d.map(q => q.p), ...deb.map(q => q.p), ...cars.map(c => c.p), ...foes.map(f => f.pos), ...shots.map(s => s.m.position), ...mets.flatMap(m => [m.a, m.q])]) p.sub(d);
  for (const f of fx) if (f.own) f.t = f.life; else f.mesh.position.sub(d); if (boss) boss.pos.sub(d); if (rival) rival.pos.sub(d); CU.hp.value.sub(d); if (fist) fist.p.sub(d); if (P.sw) P.sw.a.sub(d); if (zip) zip.q.sub(d); for (const h of hist) h.p.sub(d); for (const o of dinos) o.p.sub(d); FU.ice.value.x -= d.x; FU.ice.value.y -= d.z; fireP.set(1e7, 0, 0); fire.instanceMatrix.array.fill(0); fire.instanceMatrix.needsUpdate = true; for (const o of spikes) for (const q of o.list) q.p.sub(d); for (const T of throwPool) { T.a.sub(d); T.q.sub(d); } for (const w of twisters) w.m.position.sub(d); for (const c of team) c.m.position.sub(d); if (quakeW) quakeW.p.sub(d); for (const q of blitzQ) if (q.q) q.q.sub(d); FU.cut.value.x -= d.x; FU.cut.value.y -= d.z; if (hole) hole.g.position.sub(d); if (novaW) { novaW.p.sub(d); novaW.m.position.sub(d); } if (shardList) for (const s of shardList) s.p.sub(d); return true;
}

/* ---------- hud ---------- */
function mark(el, p, text) { if (!p) { el.style.display = 'none'; return; } tmp.copy(p).project(camera); const b = tmp.z > 1; let x = b ? -tmp.x : tmp.x, y = b ? -tmp.y : tmp.y; const ex = 1 - 175 / innerWidth; if (b || abs(x) > ex || abs(y) > .8) { const k = max(abs(x) / ex, abs(y) / .8, .001); x /= k; y /= k; } el.style.display = ''; el.style.transform = `translate(${(x + 1) / 2 * innerWidth}px,${(1 - y) / 2 * innerHeight}px) translate(-50%,-8px)`; el.textContent = text; }
let hudT = 0;
let modeS = ''; const flyB = document.querySelector('#tb [data-t=fly]');
function hud(dt) {
  mark($('mg'), gate.on && !rival ? gate.m.position : null, `Gate ${Math.round(gate.m.position.distanceTo(P.pos))} m`); mark($('mb'), boss && !boss.fall ? tmp.copy(boss.pos).setY(190).clone() : null, boss ? `Colossus ${Math.ceil(boss.hp / boss.full * 100)}%` : '');
  mark($('ml'), !rival && nearMark && P.pos.y < 6000 ? tmp.set(nearMark.x, 300, nearMark.z).clone() : null, nearMark ? `${nearMark.m.n} ${(nearMark.d / 1000).toFixed(1)} km` : '');
  mark($('mm'), moon.visible && P.pos.y > 3000 ? moon.position : null, 'Moon');
  hudRival();
  const chg = max(P.charge || 0, P.jc || 0); $('chg').style.opacity = chg > .06 ? 1 : 0; $('chg').firstElementChild.style.transform = `scaleX(${chg})`; $('chg').classList.toggle('full', chg >= 1);
  { const on = P.tc > .03 && !tun && !rival, rd = timeReady(); $('tw').style.opacity = on ? 1 : 0; $('tw').classList.toggle('rd', on && rd); if (on) { $('twg').textContent = rd ? `${touch ? 'Tap' : 'Press T'}: ${ERAS[nextEra].n}` : `Bending time ${Math.floor(P.tc * 100)}%`; $('tw').querySelector('i').style.transform = `scaleX(${min(1, P.tc)})`; } }
  if ((hudT -= dt) > 0) return; hudT = .06; const v = P.vel.length();
  { const st = P.land ? 'Landing' : P.fly ? 'Flying' : P.gl ? 'Gliding' : P.sw ? 'Swinging' : P.ground ? 'On foot' : 'In the air', h = st + '|' + P.fly; if (h !== modeS) { modeS = h; $('mode').innerHTML = `${st} <kbd>F</kbd> ${P.fly ? 'to land' : 'to fly'}`; $('mode').classList.toggle('fl', P.fly); flyB.textContent = P.fly ? 'Land' : 'Fly'; flyB.classList.toggle('on', P.fly); } }
  $('kmh').textContent = Math.round(v * 3.6).toLocaleString('en-US'); $('mach').textContent = v > 343 ? `km/h, Mach ${(v / 343).toFixed(1)}` : 'km/h'; $('kmh').style.color = P.over ? 'var(--gold)' : ''; const hot = smooth(200, 14000, v); $('spd').style.transform = `scale(${1 + hot * .28}) translate(${calm ? 0 : rnd(-3, 3) * hot}px,${calm ? 0 : rnd(-3, 3) * hot}px)`; $('kmh').style.textShadow = hot > .02 ? `0 0 ${10 + 40 * hot}px #${col().getHexString()}` : ''; $('tier').textContent = recT > 0 ? 'New speed record' : speedTier ? TIERS[speedTier - 1][1] : '';
  $('combo').textContent = combo.n >= 3 ? `Combo ${Math.floor(combo.n)}, rank gains x${mult().toFixed(1)}` : ''; $('ch').style.display = ch && !rival ? '' : 'none'; if (ch) { $('cht').textContent = `${ch.c.t(ch.n)}. ${Math.ceil(ch.t)} s left`; $('chb').style.transform = `scaleX(${clamp(ch.p / ch.n, 0, 1)})`; }
  $('rank').textContent = RANKS[S.rank] + (S.asc ? ' +' + S.asc : ''); $('xp').style.transform = `scaleX(${S.xp / need()})`; $('hp').style.transform = `scaleX(${max(0, P.hp) / 100})`; $('next').textContent = `${Math.floor(S.xp / need() * 100)}% to ${S.rank < LAST ? RANKS[S.rank + 1] : 'Ascension ' + (S.asc + 1)}`;
  $('info').textContent = `${era ? ERAS[era].n : REGION[cellAt(P.pos.x, P.pos.z).bio]}\nPower level ${level() < 1e9 ? Math.round(level()).toLocaleString('en-US') : level().toExponential(1)}\nHeight ${(1.9 * P.size).toFixed(1)} m\nAltitude ${Math.round(P.pos.y).toLocaleString('en-US')} m\nLevelled ${S.smashed.toLocaleString('en-US')}` + (gate.n > 1 ? `\nGate chain ${gate.n}` : '');
  for (const a of ABIL) { a.el.classList.toggle('lock', S.rank < a.r); if (a.id === 'giant') a.el.classList.toggle('on', P.big); if (P[a.id] > 0) a.el.classList.add('on'); else if (a.id === 'shield' || a.id === 'ghost') a.el.classList.remove('on'); if (a.id === 'slow') a.el.classList.toggle('on', P.slow > 0); a.el.lastElementChild.style.transform = `scaleY(${a.t > 0 ? a.t / a.max : 0})`; }
}

/* ---------- loop ---------- */
let last = performance.now(), cx0 = null, cz0 = null, slowFrames = 0, frames = 0, saveT = 0;
function step(dt) {
  if (hitStop > 0) { hitStop -= dt; dt *= .1; } // a beat of stillness when a heavy blow lands
  fxBudget = 5; U.time.value += dt; updPad(dt);
  if (running) {
    simT += dt; P.slow = max(0, P.slow - dt); const wdt = dt * (P.slow > 0 ? .12 : 1); for (const a of ABIL) a.t = max(0, a.t - dt);
    updPlayer(dt); updTime(dt); updDinos(wdt); updWeb(); if (!tun) updGate(prev); updFoes(dt, wdt); updRival(dt, wdt); updCars(wdt); updBeam(dt); updPunch(dt, wdt); updPowers(dt, wdt); updGoals(dt); updFire(dt); updSpeedFx(); updFx(dt, wdt); if ((saveT += dt) > 5) { saveT = 0; save(); }
    if (ac) { const s = surge(), v = P.vel.length(); wind.gain.value = clamp(v / 300, 0, 1) * .28 + s * .1; windF.frequency.value = 250 + min(v, 3000) * .9; drone.gain.value = .03 + S.rank * .006 + s * .05; if ((beat -= dt) < 0) { beat = .42 - s * .27; beatN++; if (s > .08) tone(SCALE[(beatN * 3 + (beatN >> 3)) % 8] / (beatN % 4 ? 1 : 2), .25, .05 + s * .05); } }
  } else if (simT === 0) updCars(dt);
  const moved = rebase() || eraDirty, cx = Math.round(P.pos.x / CELL) + offX, cz = Math.round(P.pos.z / CELL) + offZ;
  if (moved || cx !== cx0 || cz !== cz0) { cx0 = cx; cz0 = cz; eraDirty = false; for (const g of grids) g.update(cx, cz, moved); }
  if (running || simT === 0) { pose(dt); cam(dt); } updSky(dt); if (running) hud(dt);
}
function draw() { if (low) renderer.render(scene, camera); else composer.render(); }
function loop(now) {
  requestAnimationFrame(loop); const raw = (now - last) / 1000; last = now; step(clamp(raw, .001, .05)); draw();
  if (running && raw < .5) { frames++; if (raw > .024) slowFrames++; if (frames >= 90) { if (slowFrames > 45) { if (pixel > .8) { pixel = max(.8, pixel - .2); resize(); } else if (lens.enabled) lens.enabled = false; else if (bloom.enabled) bloom.enabled = false; else if (pixel > .55) { pixel = .55; resize(); } } frames = slowFrames = 0; } } // trade resolution for smoothness
}
addEventListener('pagehide', save);
trailP.forEach(p => p.copy(P.pos));
window.godspeed = { P, S, keys, step, draw, addXp, need, use, ABIL, foes, get boss() { return boss; }, spawnBoss, breakTime, dinos, ERAS, stick, gp, get era() { return era; }, get autoRun() { return autoRun; }, get tun() { return tun; }, get zip() { return zip; }, get rew() { return rew; }, solid, floorY, lapse, callRival, strike, RIVALS, get rival() { return rival; }, set rivalT(v) { rivalT = v; }, grass, U, get build() { return build; }, set build(v) { build = v; }, MARKS, travel, openMap, closeMap, combo, stat, taken, biome, land, get ch() { return ch; }, set ch(v) { ch = v; }, CH, cellAt, play, pause, moon, gate, dead, camera, renderer, shatterAt: () => moon.position, set sky(i) { skyI = i; }, set fire(v) { firing = v; }, set punch(v) { punching = v; }, get off() { return [offX, offZ]; } };
{ // Draw one frame with every effect present so no shader has to compile mid-game
  const w = [glow('#fff'), twM, shotMat, vmat, new THREE.MeshLambertMaterial({ emissive: '#fff' })].map(m => { const o = new THREE.Mesh(cube, m); o.frustumCulled = false; o.position.y = -500; scene.add(o); return o; }), hid = [tube, clocks, ...echoes, web, suitWing, ...DK.map(k => k.m), cone, shieldM, ...rings, shards, beam, halo, wings, gate.m];
  step(.001); const was = hid.map(o => o.visible); hid.forEach(o => { o.visible = true; }); draw(); hid.forEach((o, i) => { o.visible = was[i]; }); w.forEach(o => scene.remove(o));
}
menu(); last = performance.now(); requestAnimationFrame(loop);
