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
const RANKS = ['Mortal', 'Runner', 'Blur', 'Stormborn', 'Titan', 'Demigod', 'Skybreaker', 'Sunbearer', 'Worldshaper', 'God'];
const TOP = [45, 80, 140, 240, 400, 650, 1000, 1500, 2200, 3200]; // sprint speed, m/s
const COLORS = ['#ffe2b0', '#ffd23f', '#ff9d3c', '#8fe9ff', '#ff5a3c', '#ffb0e0', '#7dffd8', '#ffef8a', '#ff8af0', '#ffeeb8'].map(c => new THREE.Color(c));
const FEATS = {
  mach: 'Break the sound barrier', water: 'Run on water', climb: 'Run up a tower', space: 'Leave the atmosphere',
  chain: 'Fly through 10 gates in a row', smash: 'Level 100 buildings', titan: 'Fell a colossus', moon: 'Shatter the moon', mach10: 'Reach Mach 10', punch: 'Throw a full power punch', sea: 'Split the sea', cloud: 'Punch a hole in the clouds', god: 'Become a god'
};
const S = Object.assign({ rank: 0, xp: 0, asc: 0, smashed: 0, feats: {}, quality: touch ? 'low' : 'high', sound: true }, load());
function load() { try { return JSON.parse(localStorage.getItem('godspeed')) || {}; } catch { return {}; } }
function save() { try { localStorage.setItem('godspeed', JSON.stringify(S)); } catch {} }
const topSpeed = () => min(20000, TOP[S.rank] * 1.12 ** S.asc);
const need = () => topSpeed() * 1.5 * (22 + 5 * S.rank);

/* ---------- renderer ---------- */
const low = S.quality === 'low';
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
  uniforms: { tDiffuse: { value: null }, spd: { value: 0 }, sunP: { value: new THREE.Vector2() }, sunV: { value: 0 } },
  vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec2 u;uniform sampler2D tDiffuse;uniform float spd,sunV;uniform vec2 sunP;
  void main(){vec2 d=u-.5;float l=length(d);vec3 c=texture2D(tDiffuse,u).rgb;
   if(spd>.01){float k=spd*.075*smoothstep(.13,.7,l),jt=fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.2)))*43758.5);c=vec3(0.);for(int i=0;i<8;i++){float f=(float(i)+jt)/8.;c+=vec3(texture2D(tDiffuse,.5+d*(1.-k*(f+.12))).r,texture2D(tDiffuse,.5+d*(1.-k*f)).g,texture2D(tDiffuse,.5+d*(1.-k*(f-.12))).b);}c/=8.;}
   if(sunV>.01){vec3 a=vec3(0.);float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.2)))*43758.5);for(int i=0;i<14;i++){float f=(float(i)+j)/14.;a+=clamp(texture2D(tDiffuse,mix(u,sunP,f*.85)).rgb-1.1,0.,3.)*(1.-f*.5);}c+=a/14.*sunV*.45;}
   c*=1.-.75*l*l*l;gl_FragColor=vec4(c,1.);}`
}); composer.addPass(lens); composer.addPass(new OutputPass());
let pixel = min(devicePixelRatio || 1, low ? 1.25 : 1.5);
function resize() {
  const w = innerWidth, h = innerHeight; camera.aspect = w / h; camera.updateProjectionMatrix();
  renderer.setPixelRatio(pixel); renderer.setSize(w, h, false); composer.setPixelRatio(pixel); composer.setSize(w, h);
}
addEventListener('resize', resize); resize();

/* ---------- world generation ---------- */
const CELL = 120, HALF = low ? 17 : 27, N = HALF * 2 + 1, SEA = -3;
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
const land = (x, z) => .7 * noise(x / 13, z / 13) + .3 * noise(x / 4 + 40, z / 4 + 40)
  + .5 * exp(-(x * x + z * z) / 220) - .75 * exp(-(x * x / 150 + (z + 15) ** 2 / 50)) > .47;
const PAL = ['#efe0c4', '#d98e66', '#c9b8a0', '#7f9a9c', '#e8c9a0', '#4d6f78', '#c07f63', '#dcd6ca', '#93a7a0'].map(c => new THREE.Color(c));
const BOX = ['#c8402c', '#2d7f86', '#e3a92f', '#dcd6ca', '#355a78'].map(c => new THREE.Color(c));
const dead = new Set();
function genCell(cx, cz) {
  const c = { cx, cz, type: 'water', b: [] };
  if (!land(cx, cz)) return c;
  const r = k => hash(cx, cz, k), coast = !land(cx + 1, cz) || !land(cx - 1, cz) || !land(cx, cz + 1) || !land(cx, cz - 1);
  const core = noise(cx / 7 + 90, cz / 7 + 90) + .5 * exp(-(cx * cx + cz * cz) / 60);
  c.type = coast && r(1) < .75 ? 'dock' : r(1) < .08 ? 'park' : core > .62 ? 'tower' : 'mid';
  const add = (x, z, w, d, h, col, t) => c.b.push({ i: c.b.length, x, z, w, d, h, col, t, f: 1, heat: 0, dead: dead.has(cx + ',' + cz + ',' + c.b.length) });
  const col = k => PAL[floor(r(k) * PAL.length)];
  if (c.type === 'dock') {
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
  constructor(n, per, geo, mat, write, shadow) {
    this.n = n; this.per = per; this.write = write; this.own = new Array(n * n).fill('');
    const m = this.mesh = new THREE.InstancedMesh(geo, mat, n * n * per);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * n * per * 3).fill(1), 3);
    m.instanceMatrix.array.fill(0); m.frustumCulled = false; m.castShadow = !!shadow; m.receiveShadow = true;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m);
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
    this.write(this, cell, s, (cell.cx - offX) * CELL, (cell.cz - offZ) * CELL);
    m.instanceMatrix.addUpdateRange(s * 16, this.per * 16); m.instanceColor.addUpdateRange(s * 3, this.per * 3);
    m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
  }
  update(px, pz, force) {
    const h = this.n >> 1; let count = 0;
    for (let x = px - h; x <= px + h; x++) for (let z = pz - h; z <= pz + h; z++) {
      const s = this.slot(x, z), k = x + ',' + z;
      if (force || this.own[s] !== k) { this.own[s] = k; this.fill(getCell(x, z)); count++; }
    }
    if (count > 220) { this.mesh.instanceMatrix.clearUpdateRanges(); this.mesh.instanceColor.clearUpdateRanges(); }
  }
}
const cells = new Array(N * N);
function getCell(cx, cz) {
  const s = mod(cx, N) * N + mod(cz, N), c = cells[s];
  return c && c.cx === cx && c.cz === cz ? c : cells[s] = genCell(cx, cz);
}
const cellAt = (x, z) => getCell(Math.round(x / CELL) + offX, Math.round(z / CELL) + offZ);

const U = { night: { value: 0 }, time: { value: 0 }, wet: { value: 0 }, edgeC: { value: new THREE.Vector2() } };
// Cells entering the window rise out of the haze instead of popping in.
const RISE = 'float rk=1.-smoothstep(.8,.97,max(abs(instanceMatrix[3].x-edgeC.x),abs(instanceMatrix[3].z-edgeC.y))/edgeR);float sy=max(length(instanceMatrix[1]),1e-4),ty=instanceMatrix[3].y;if(ty>-1.)transformed.y=(ty+transformed.y*sy)*rk/sy-ty/sy;';
function propMat(n, opt) {
  const m = new THREE.MeshLambertMaterial(opt);
  m.customProgramCacheKey = () => 'prop';
  m.onBeforeCompile = s => { Object.assign(s.uniforms, { edgeC: U.edgeC, edgeR: { value: (n >> 1) * CELL } }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 edgeC;uniform float edgeR;').replace('#include <begin_vertex>', '#include <begin_vertex>\n' + RISE + 'transformed.xz*=step(.01,rk);'); };
  return m;
}
function boxMat(frag, opt = {}) {
  const m = new THREE.MeshLambertMaterial(opt);
  m.customProgramCacheKey = () => frag; // three keys programs on this function's source, which is the same for every caller
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { night: U.night, wet: U.wet, top: SU.top, hor: SU.hor, sunC: SU.sunC, sunD: SU.sunD, edgeC: U.edgeC, edgeR: { value: HALF * CELL } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL,vS,vNo,vW;uniform vec2 edgeC;uniform float edgeR;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvS=vec3(length(instanceMatrix[0]),length(instanceMatrix[1]),length(instanceMatrix[2]));vL=position*vS;vNo=normal;' + RISE + 'vL.y=(transformed.y)*vS.y;vW=(instanceMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vL,vS,vNo,vW;uniform float night,wet;uniform vec3 top,hor,sunC,sunD;
      vec3 skyRef(vec3 R,float gl){vec3 c=mix(hor,top,smoothstep(0.,.6,R.y));c=mix(hor*.3,c,smoothstep(-.12,.03,R.y));return c+sunC*pow(max(dot(R,sunD),0.),gl)*3.*(1.-.6*night);}
      float h2(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + frag);
  };
  return m;
}
const cube = new THREE.BoxGeometry(1, 1, 1);
const cityMat = boxMat(`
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
  } else {
    vec2 e=vS.xz*.5-abs(vL.xz); float edge=min(e.x,e.y);
    diffuseColor.rgb*=edge<1.2?1.05:.62;
    if(vS.y>13.){vec2 q=abs(vL.xz-vS.xz*.16);if(max(q.x,q.y)<3.)diffuseColor.rgb*=.6;}
  }`);
const city = new Grid(N, 8, cube, cityMat, (g, c, s, X, Z) => {
  for (const b of c.b) {
    const h = b.f <= 0 ? 0 : b.h * b.f; if (!h) { g.put(s + b.i * 2, X + b.x, .8, Z + b.z, b.w * .8, 1.6, b.d * .8, RUB); continue; }
    const j = b.f < 1 ? rnd(-1.5, 1.5) : 0, base = h * (1 - b.t);
    g.put(s + b.i * 2, X + b.x + j, base / 2, Z + b.z + j, b.w, base, b.d, b.col);
    if (b.t) g.put(s + b.i * 2 + 1, X + b.x + j, base + h * b.t / 2, Z + b.z + j, b.w * .62, h * b.t, b.d * .62, b.col);
  }
}, true);
const RUB = new THREE.Color('#77695c');
const ground = new Grid(N, 1, cube, boxMat(`
  if(vNo.y>.5){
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
  } else diffuseColor.rgb*=.5;`), (g, c, s, X, Z) => {
  if (c.type !== 'water') g.put(s, X, -6, Z, CELL, 12, CELL, GC[c.type]);
});
const GC = { dock: new THREE.Color('#8d8478'), park: new THREE.Color('#5f8a45'), tower: new THREE.Color('#a99c8a'), mid: new THREE.Color('#9a8c78') };

function parts(list) { // [w,h,d,x,y,z,color]
  return mergeGeometries(list.map(([w, h, d, x, y, z, c]) => {
    const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z), k = new THREE.Color(c);
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: 24 }, () => [k.r, k.g, k.b]).flat(), 3)); return g;
  }));
}
const vmat = new THREE.MeshLambertMaterial({ vertexColors: true });
const treeGeo = mergeGeometries([new THREE.IcosahedronGeometry(3.2, 1).translate(0, 6.5, 0), new THREE.CylinderGeometry(.35, .5, 5, 5).toNonIndexed().translate(0, 2.5, 0)]);
const trees = new Grid(low ? 9 : 21, 12, treeGeo, propMat(low ? 9 : 21), (g, c, s, X, Z) => {
  if (c.type === 'water' || c.type === 'dock') return;
  for (let k = 0; k < 12; k++) {
    const r = hash(c.cx, c.cz, k + 60), q = hash(c.cx, c.cz, k + 80), z = .7 + r * .8;
    const [x, y] = c.type === 'park' ? [(r - .5) * 88, (q - .5) * 88] : k & 1 ? [(k % 4 < 2 ? 1 : -1) * 47, (floor(k / 4) - 1) * 32] : [(floor(k / 4) - 1) * 32, (k % 4 < 2 ? 1 : -1) * 47];
    g.put(s + k, X + x, 0, Z + y, z, z, z, TREE[k % 3], r * 6);
  }
}, true);
const TREE = ['#6b8f3c', '#87993b', '#4f7d4a'].map(c => new THREE.Color(c));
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
// Rooftop plant and masts break up the flat skyline
const roofs = new Grid(low ? 13 : 35, 4, parts([[9, 3, 6, -5, 1.5, -4, '#8f9694'], [5, 2.4, 5, 6, 1.2, 5, '#6d7675'], [7, 1, 3, 5, .5, -6, '#a8a294'], [4, 5, 4, -6, 2.5, 7, '#7a6a58'], [.5, 20, .5, 1, 10, 1, '#d5d2c8'], [2.6, .3, .3, 1, 14, 1, '#d5d2c8'], [.9, .9, .9, 1, 20.4, 1, '#ff3a20']]), propMat(low ? 13 : 35, { vertexColors: true }),
  (g, c, s, X, Z) => { if (c.type !== 'dock') for (const b of c.b) if (b.h > 24 && b.f > .98) { const k = min(b.w, b.d) * (b.t ? .62 : 1) / 34, q = hash(c.cx, c.cz, b.i + 70); g.put(s + b.i, X + b.x, b.h, Z + b.z, k, b.h > 120 ? 1.2 + q * 1.6 : .7, k, null, floor(q * 4) * PI / 2); } }, true);
const lampG = [[.25, 8, .25, 0, 4, 0, '#39474a'], [2.6, .2, .3, 1.2, 8, 0, '#39474a'], [1, .16, .5, 2.3, 7.85, 0, '#ffe2a8']];
const lamps = new Grid(low ? 5 : 13, 8, parts(lampG), propMat(low ? 5 : 13, { vertexColors: true }), (g, c, s, X, Z) => { if (c.type === 'water') return; for (let k = 0; k < 8; k++) { const a = floor(k / 4) ? 1 : -1, t = (k & 1 ? 1 : -1) * 16, x = k & 2; g.put(s + k, X + (x ? t : a * 48.3), 0, Z + (x ? a * 48.3 : t), 1, 1, 1, null, x ? -a * PI / 2 : a > 0 ? 0 : PI); } });
const grids = [city, ground, trees, cranes, ships, roofs, lamps];

/* ---------- sky, sea and far ground ---------- */
const SKIES = [
  { n: 'Dusk', top: '#1f6f86', hor: '#ff9a62', sun: '#ffb066', el: .27, i: 3.8, amb: 3.1, night: .45, sea: '#1b5f6b', cloud: '#ffc2a0', cv: .5 },
  { n: 'Night', top: '#07141d', hor: '#22525c', sun: '#a9d4e8', el: .6, i: 1.3, amb: 1.7, night: 1, sea: '#07262e', cloud: '#1d3b45', cv: .45 },
  { n: 'Noon', top: '#2486c9', hor: '#cfeaf0', sun: '#fff4dc', el: 1, i: 3.8, amb: 2.8, night: 0, sea: '#14828c', cloud: '#ffffff', cv: .5 },
  { n: 'Storm', top: '#243a40', hor: '#7d938f', sun: '#cfe0dc', el: .7, i: 1.4, amb: 2.8, night: .6, sea: '#23454a', cloud: '#3d5256', cv: .95 }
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
const FU = { off: { value: new THREE.Vector2() }, cen: { value: new THREE.Vector2() }, hw: { value: HALF + .5 }, sea: { value: sky.sea }, hor: SU.hor, top: SU.top, sunC: SU.sunC, sunD: SU.sunD, fd: { value: 0 }, night: U.night, time: U.time, tex: SU.tex, lit: { value: 1 }, cut: { value: new THREE.Vector4(0, 0, 0, 1) }, cutW: { value: new THREE.Vector2() } };
// Rings that widen with distance: one giant quad loses depth precision near the camera.
const farGeo = new THREE.RingGeometry(0, 1, 64, 9).rotateX(-PI / 2); {
  const p = farGeo.attributes.position, R = [0, 40, 160, 600, 2000, 6000, 18000, 50000, 110000, 200000];
  for (let i = 0; i < p.count; i++) { const l = hypot(p.getX(i), p.getZ(i)), k = R[Math.round(l * 9)] / (l || 1); p.setXYZ(i, p.getX(i) * k, 0, p.getZ(i) * k); }
}
const farGround = new THREE.Mesh(farGeo, new THREE.ShaderMaterial({
  uniforms: FU,
  vertexShader: 'varying vec3 w;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}',
  fragmentShader: `precision highp float;varying vec3 w;uniform vec2 off,cen;uniform vec3 sea,hor,top,sunC,sunD;uniform float hw,fd,night,time,lit;uniform vec4 cut;uniform vec2 cutW;uniform sampler2D tex;
  float t(ivec2 p){return texelFetch(tex,p&255,0).r;}
  float n(vec2 p){ivec2 i=ivec2(floor(p));vec2 f=fract(p);f=f*f*(3.-2.*f);return mix(mix(t(i),t(i+ivec2(1,0)),f.x),mix(t(i+ivec2(0,1)),t(i+1),f.x),f.y);}
  void main(){vec2 q=w.xz/120.+off,c=floor(q+.5);
   float L=.7*n(c/13.)+.3*n(c/4.+40.)+.5*exp(-dot(c,c)/220.)-.75*exp(-(c.x*c.x/150.+(c.y+15.)*(c.y+15.)/50.));
   vec3 v=normalize(w-cameraPosition);float dist=length(w-cameraPosition);vec3 col;
   if(L>.47){vec2 z=abs(c-cen);if(max(z.x,z.y)<hw)discard;
     vec2 e=.5-abs(fract(q+.5)-.5);float r=1.-smoothstep(.06,.12,min(e.x,e.y));float f=smoothstep(.2,1.,fwidth(q.x));
     float b=t(ivec2(floor(q*3.)));
     col=mix(mix(vec3(.3,.25,.2),vec3(.48,.4,.33),b),vec3(.12),mix(r,.3,f))*lit*(.45+sunC*.55)+night*vec3(1.,.5,.2)*mix(r,.2,f)*.35;
   }else{
     vec2 p=w.xz;float fa=exp(-dist*.0012);
     vec2 g=vec2(n(p*.05+time*.5)-n(p*.05+vec2(1.3,0.)+time*.5),n(p*.05+9.-time*.4)-n(p*.05+vec2(9.,10.3)-time*.4))*.35+vec2(n(p*.31+time)-n(p*.31+vec2(1.,0.)+time),n(p*.27-time)-n(p*.27+vec2(0.,1.)-time))*.18;
     vec3 N=normalize(vec3(g.x*fa+.0001,1.,g.y*fa));vec3 R=reflect(v,N);float fr=.04+.96*pow(1.-max(dot(-v,N),0.),4.);
     col=mix(sea*(.35+.65*lit),mix(hor,top,smoothstep(0.,.6,abs(R.y))),fr*.75);
     col+=sunC*pow(max(dot(R,sunD),0.),180.)*2.2*(1.-.6*night);
     if(cutW.x>0.){vec2 a=w.xz-cut.xy;float al=dot(a,cut.zw),ac=abs(dot(a,vec2(-cut.w,cut.z)))+4.*(n(p*.12+time)-.5),W=cutW.x*smoothstep(0.,60.,al)*smoothstep(cutW.y,cutW.y-90.,al);
       float bed=smoothstep(W,W*.8,ac)*step(.5,W),foam=smoothstep(W*.55+5.,0.,abs(ac-W))*step(.5,W);
       col=mix(col,vec3(.36,.29,.2)*(.4+.6*lit)*(.5+.5*smoothstep(W,0.,ac)),bed);col=mix(col,vec3(.9,.97,.95)*(.4+.6*lit),foam*.85);}
   }
   float d=dist*fd;col=mix(hor,col,exp(-d*d));gl_FragColor=vec4(col,1.);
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
const suit = new THREE.MeshPhongMaterial({ color: '#1b3f4a', specular: '#7fb4bd', shininess: 28 }), trim = new THREE.MeshPhongMaterial({ color: '#ffd23f', emissive: '#ffd23f', emissiveIntensity: .4 }), skin = new THREE.MeshLambertMaterial({ color: '#a8693f' });
const cap = (r, l, m, x, y, z, par = body) => { const o = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 4, 10), m); o.position.set(x, y, z); o.castShadow = true; par.add(o); return o; };
const torso = cap(.25, .42, suit, 0, 1.22, 0); torso.scale.set(1.25, 1, .8); cap(.17, .1, skin, 0, 1.8, 0); const hair = cap(.18, .06, suit, 0, 1.86, .03);
const belt = cap(.24, .02, trim, 0, .93, 0); belt.scale.set(1.2, .5, .85); const chest = new THREE.Mesh(new THREE.OctahedronGeometry(.12), trim); chest.position.set(0, 1.4, -.2); body.add(chest);
function limb(x, y, r, l, foot) { const a = new THREE.Group(), b = new THREE.Group(); a.position.set(x, y, 0); body.add(a); cap(r, l - r, suit, 0, -l / 2, 0, a); b.position.y = -l; a.add(b); cap(r * .85, l - r, foot ? trim : suit, 0, -l / 2, 0, b); if (!foot) cap(r, .04, skin, 0, -l - .02, 0, b); return { a, b }; }
const armL = limb(-.4, 1.52, .085, .32), armR = limb(.4, 1.52, .085, .32), legL = limb(-.15, .9, .115, .43, 1), legR = limb(.15, .9, .115, .43, 1);
const capeGeo = new THREE.PlaneGeometry(.75, 1.35, 6, 10), cape0 = capeGeo.attributes.position.array.slice();
const cape = new THREE.Mesh(capeGeo, new THREE.MeshLambertMaterial({ color: '#ff4b2b', side: THREE.DoubleSide, emissive: '#7a1405' })); cape.position.set(0, 1.58, .22); cape.castShadow = true; cape.frustumCulled = false; body.add(cape);
for (const x of [-.4, .4]) { const p = cap(.14, .05, trim, x, 1.56, 0); p.scale.set(1.1, .8, 1); } const collar = new THREE.Mesh(new THREE.TorusGeometry(.24, .05, 6, 20), trim); collar.rotation.x = PI / 2; collar.position.set(0, 1.6, .03); body.add(collar);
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
const keys = {}, stick = { x: 0, y: 0 }; let locked = false, drag = null, touchBoost = false, firing = false, punching = false;
const ABIL = [
  { id: 'blink', k: 'E', n: 'Blink', r: 0, cd: .7, f: blink }, { id: 'slam', k: 'Q', n: 'Slam', r: 0, cd: 1.2, f: slam },
  { id: 'beam', k: 'RMB', code: 'KeyZ', n: 'Sunbeam', r: 1, hold: 1 }, { id: 'slow', k: 'R', n: 'Slow time', r: 2, cd: 11, f: () => { P.slow = 6; tone(600, .9, .25, 'sine', 90); } },
  { id: 'bolt', k: '1', n: 'Thunder', r: 3, cd: 1, f: thunder }, { id: 'giant', k: 'G', n: 'Giant', r: 4, cd: .6, f: () => { P.big = !P.big; boom(P.big ? 50 : 160, .9, .7); wave(P.pos, 60, .7, col()); } },
  { id: 'hole', k: '2', n: 'Singularity', r: 5, cd: 9, f: singularity }, { id: 'meteor', k: '3', n: 'Meteors', r: 6, cd: 5, f: meteors },
  { id: 'gen', k: '4', n: 'Rebuild', r: 7, cd: 4, f: genesis }, { id: 'nova', k: '5', n: 'Nova', r: 8, cd: 12, f: nova }
];
const SHORT = { blink: 'Blink', slam: 'Slam', beam: 'Beam', slow: 'Slow', bolt: 'Bolt', giant: 'Giant', hole: 'Hole', meteor: 'Rocks', gen: 'Heal', nova: 'Nova' };
for (const a of ABIL) {
  a.t = 0; a.code ||= a.k.length > 1 ? '' : /\d/.test(a.k) ? 'Digit' + a.k : 'Key' + a.k;
  const b = a.el = document.createElement('button'); b.innerHTML = `<b class="k">${touch ? SHORT[a.id] : a.k}</b><span>${a.n}</span><i></i>`; b.tabIndex = -1; b.setAttribute('aria-label', a.n); $('abil').append(b);
  b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (a.hold) firing = true; else use(a); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => { if (a.hold) firing = false; });
}
function use(a) {
  if (!running || P.dead || a.t > 0 || !a.f) return;
  if (S.rank < a.r) return toast('', `${a.n} unlocks at ${RANKS[a.r]}. Go faster.`);
  a.t = a.cd * (S.rank === 9 ? .35 : 1) / (1 + surge()); a.max = a.t; a.f();
}
const has = id => S.rank >= ABIL.find(a => a.id === id).r;
const toggleFly = () => { P.fly = !P.fly; P.slam = false; if (P.fly) { P.vel.y = max(P.vel.y, 14); wave(P.pos, 14, .5, col()); boom(120, .4, .3); } };
addEventListener('keydown', e => {
  if (!running || e.metaKey || e.ctrlKey) return;
  if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
  if (e.repeat) return; keys[e.code] = true;
  if (e.code === 'KeyF') toggleFly();
  if (e.code === 'Space') jump();
  if (e.code === 'KeyT') nextSky();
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
const look = (dx, dy, k) => { P.yaw -= dx * k; P.pitch = clamp(P.pitch - dy * k, -1.5, 1.5); };
addEventListener('pointermove', e => {
  if (locked) look(e.movementX, e.movementY, .0022);
  else if (drag && e.pointerId === drag.id) { look(e.clientX - drag.x, e.clientY - drag.y, .005); drag.x = e.clientX; drag.y = e.clientY; }
});
for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, e => { if (drag?.id === e.pointerId) drag = null; if (e.pointerType === 'mouse') { if (e.button === 2) firing = false; else if (e.button === 0) punching = false; } });
{ const s = $('stick'), k = s.firstElementChild; let id = null;
  const mv = e => { if (e.pointerId !== id) return; const r = s.getBoundingClientRect(); let x = (e.clientX - r.left - 65) / 50, y = (e.clientY - r.top - 65) / 50; const l = max(1, hypot(x, y)); stick.x = x / l; stick.y = y / l; k.style.transform = `translate(${stick.x * 40}px,${stick.y * 40}px)`; };
  s.addEventListener('pointerdown', e => { id = e.pointerId; s.setPointerCapture(id); mv(e); }); s.addEventListener('pointermove', mv);
  for (const ev of ['pointerup', 'pointercancel']) s.addEventListener(ev, () => { id = null; stick.x = stick.y = 0; k.style.transform = ''; });
  for (const b of $('tb').children) {
    b.addEventListener('pointerdown', e => { e.preventDefault(); const t = b.dataset.t; if (t === 'fly') toggleFly(); else if (t === 'boost') b.classList.toggle('on', touchBoost = !touchBoost); else if (t === 'punch') punching = true; else if (t === 'view') view(); else if (t === 'sky') nextSky(); else { keys[t] = true; if (t === 'Space') jump(); } });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => { const t = b.dataset.t; keys[t] = false; if (t === 'punch') punching = false; if (t === 'Space') jumpUp(); });
  } }

/* ---------- menu ---------- */
$('keys').innerHTML = [['W A S D', 'Move'], ['Mouse', 'Look and steer'], ['Shift', 'Full speed. Smash buildings from Stormborn'], ['Hold Space', 'Charge a jump. Press in the air to fly'], ['F', 'Fly or drop'], ['Space / C', 'Rise or sink in flight'], ['E', 'Blink'], ['Q', 'Slam'], ['Hold click', 'Charge a punch. Speed charges it faster'], ['Right click', 'Sunbeam (or Z)'], ['Hold X', 'Power up your aura: double damage'], ['V', 'First or third person'], ['R', 'Slow time'], ['1', 'Thunder'], ['G', 'Giant'], ['2', 'Singularity'], ['3', 'Meteors'], ['4', 'Rebuild the city'], ['5', 'Nova'], ['T', 'Change the sky'], ['M / P', 'Mute / pause']].map(([a, b]) => `<div><b>${a}</b> ${b}</div>`).join('');
function menu() {
  $('fc').textContent = `${Object.keys(S.feats).length} of ${Object.keys(FEATS).length}`;
  $('feats').innerHTML = Object.entries(FEATS).map(([k, v]) => `<div style="opacity:${S.feats[k] ? 1 : .6}">${S.feats[k] ? 'Done: ' : 'To do: '}${v}</div>`).join('');
  $('qual').textContent = 'Graphics: ' + S.quality; $('snd').textContent = 'Sound: ' + (S.sound ? 'on' : 'off');
  $('start').textContent = simT > 0 ? 'Resume' : S.rank || S.asc ? `Continue as ${RANKS[S.rank]}` : 'Start as a mortal'; $('start').disabled = false;
}
function play() { initAudio(); running = true; document.body.classList.add('play'); lock(); document.activeElement?.blur(); if (simT === 0) toast('Ready?', touch ? 'Tap Fly to take off. Boost gives you full speed. Hold Punch to charge.' : 'Press Space, then Space again in the air to fly. Hold Shift for full speed. Hold click to charge a punch.'); simT += .001; }
const view = () => { P.fp = !P.fp; };
function pause() { running = false; firing = punching = false; P.charge = 0; P.jc = 0; document.body.classList.remove('play'); if (locked) document.exitPointerLock(); if (wind) wind.gain.value = drone.gain.value = 0; save(); menu(); }
function sound() { S.sound = !S.sound; if (master) master.gain.value = S.sound ? .5 : 0; save(); menu(); }
$('start').onclick = play; $('snd').onclick = sound;
$('god').onclick = () => { S.rank = 9; S.xp = 0; play(); };
$('qual').onclick = () => { S.quality = S.quality === 'low' ? 'high' : 'low'; save(); location.reload(); };
let arm = 0; $('reset').onclick = e => { if (!arm) { arm = 1; e.target.textContent = 'Press again to erase'; setTimeout(() => { arm = 0; e.target.textContent = 'Reset progress'; }, 3000); } else { Object.assign(S, { rank: 0, xp: 0, asc: 0, smashed: 0, feats: {} }); P.big = false; save(); menu(); } };
function toast(h, p = '') { for (const [e, t] of [[$('th'), h], [$('tp'), p]]) { e.textContent = t; e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); } }
function feat(k) { if (S.feats[k]) return; S.feats[k] = 1; toast(FEATS[k], 'Feat complete'); gain(.15); [0, 1, 2].forEach(i => setTimeout(() => tone(SCALE[i * 2 + 2] * 2, .5, .15), i * 90)); save(); }

/* ---------- power ---------- */
const col = () => COLORS[S.rank], surge = () => clamp(P.vel.length() / (topSpeed() * 1.5), 0, 1);
// Damage compounds with every rank and ascension; blast sizes grow more gently so the frame rate survives.
const might = () => 1.45 ** S.rank * 1.25 ** min(S.asc, 60) * (1 + surge() * 1.5) * (P.big ? 1.6 : 1) * (1 + (P.ki || 0));
const reach = () => min(14, (1 + S.rank * .45 + S.asc * .15) * (1 + surge() * 1.5) * (P.big ? 1.6 : 1) * (1 + (P.ki || 0) * .5));
const level = () => 100 * might() ** 2;
function gain(frac) { addXp(need() * frac); }
function addXp(x) {
  S.xp += x;
  while (S.xp >= need()) {
    S.xp -= need(); if (S.rank < 9) S.rank++; else S.asc++;
    const got = S.asc ? null : ABIL.filter(a => a.r === S.rank).map(a => `${a.n} (${touch ? 'tap' : a.k})`);
    toast(S.asc ? `Ascension ${S.asc}` : RANKS[S.rank], S.asc ? 'There is no limit. Top speed up 12%.' : got.length ? `New power: ${got}` + (S.rank === 3 ? '. Hold full speed to smash through buildings.' : '') : 'You cannot be hurt. Powers recharge almost at once.');
    wave(P.pos, 160, 1.2, col()); wave(P.pos, 90, .8, col(), camera.getWorldDirection(V())); ball(P.pos, 40, .8, col()); boom(70, 1.4, .9); [0, 1, 2, 3].forEach(i => setTimeout(() => tone(SCALE[i * 2], .8, .16), i * 80));
    $('flash').animate?.([{ opacity: calm ? .1 : .4 }, { opacity: 0 }], 500); P.hp = 100; P.over = 2.5; shake = 1;
    if (S.rank === 9) feat('god'); if (S.rank >= 4 && !boss) bossT = 12; save();
  }
}

/* ---------- destruction ---------- */
const anims = new Map();
function setB(c, b, isDead) { const k = c.cx + ',' + c.cz + ',' + b.i; b.dead = isDead; b.heat = 0; isDead ? dead.add(k) : dead.delete(k); if (dead.size > 20000) dead.delete(dead.values().next().value); anims.set(k, { c, b }); }
let fxBudget = 0;
function smashB(c, b, v = V(), at) {
  if (b.dead) return; setB(c, b, true); S.smashed++; if (S.smashed >= 100) feat('smash'); gain(.04 / (10 + S.rank * 5));
  if (fxBudget <= 0) return; fxBudget--;
  const p = at ? at.clone() : V((c.cx - offX) * CELL + b.x, min(b.h * .4, 90), (c.cz - offZ) * CELL + b.z), s = clamp(b.w / 9, 1.5, 7);
  rubble(p, 9, s, v, b.col); const g = V(p.x, 6, p.z); burst(dust, g, 9, 26, 2.6, b.w * .7, DUST, 16, -2, .55); burst(sparks, p, 8, 60, .7, 5, FIRE, 0, 20);
  boom(rnd(50, 80), rnd(.7, 1.2), .35, 400); shake = min(1.5, shake + .2);
}
function cellsIn(x, z, r, f) { const a = Math.round((x - r) / CELL), b = Math.round((x + r) / CELL), c = Math.round((z - r) / CELL), d = Math.round((z + r) / CELL); for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) f(getCell(i + offX, j + offZ), i * CELL, j * CELL); }
function hit(p, r, dmg, force) { // damages enemies, throws cars, and levels buildings when strong enough
  const strong = force || S.rank >= 3;
  if (p.y < 700) cellsIn(p.x, p.z, r, (c, X, Z) => { for (const b of c.b) if (!b.dead) { const dx = max(0, abs(p.x - X - b.x) - b.w / 2), dz = max(0, abs(p.z - Z - b.z) - b.d / 2); if (hypot(dx, dz) < r * .85 && p.y - r < b.h && (strong || b.h < 14)) smashB(c, b, V(X + b.x - p.x, 10, Z + b.z - p.z).setLength(30)); } });
  for (const e of foes) if (e.pos.distanceTo(p) < r + 5) hurtFoe(e, dmg);
  if (boss && hypot(boss.pos.x - p.x, boss.pos.z - p.z) < r + 45) hurtBoss(dmg);
  for (const c of cars) if (hypot(c.p.x - p.x, c.p.z - p.z) < r) fling(c, V(c.p.x - p.x, 0, c.p.z - p.z).setLength(rnd(20, 60)));
}
function explode(p, r, c = FIRE) { hit(p, r, r * .6 * might() / 3); ball(p, r, .7, c); wave(V(p.x, max(1, p.y), p.z), r * 1.7, .9, c); burst(sparks, p, 40, r * 1.4, 1, r * .12, c, 0, 30); burst(dust, p, 14, r * .7, 2.4, r * .35, DUST, r * .2, 0, .5); boom(65, 1.3, .8); shake = min(2, shake + 1); }

/* ---------- abilities ---------- */
const aimDir = V(), aimP = V();
function solid(p) { if (p.y < SEA) return { ground: 1 }; const c = cellAt(p.x, p.z); if (p.y < 0 && c.type !== 'water') return { ground: 1 }; const X = (c.cx - offX) * CELL, Z = (c.cz - offZ) * CELL; for (const b of c.b) if (!b.dead && p.y < b.h) { const k = b.t && p.y > b.h * (1 - b.t) ? .31 : .5; if (abs(p.x - X - b.x) < b.w * k && abs(p.z - Z - b.z) < b.d * k) return { c, b }; } return null; }
function aim(range = 1600) { // first thing under the crosshair
  aimDir.set(0, 0, -1).applyQuaternion(camera.quaternion); const s = camera.position.distanceTo(P.pos); let h = null, d = s;
  for (; d < s + range; d += 5) { aimP.copy(camera.position).addScaledVector(aimDir, d); if (aimP.y < 750 && (h = solid(aimP))) break;
    const e = foes.find(e => e.pos.distanceTo(aimP) < 9 + d * .012); if (e) { h = { e }; break; }
    if (boss && aimP.y < 300 && hypot(boss.pos.x - aimP.x, boss.pos.z - aimP.z) < 42) { h = { boss }; break; } }
  return h;
}
function blink() {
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
  if (punching && !P.dead) { P.charge = min(1, (P.charge || 0) + dt * chargeRate()); if (P.charge > .08) { t3.set(.45, 1.3, .2).applyAxisAngle(t2.set(0, 1, 0), P.face).multiplyScalar(P.size).add(P.pos); for (let i = 0; i < 2; i++) { t2.randomDirection().multiplyScalar(P.size * (1 + P.charge * 3)); sparks.add(tmp.copy(t3).add(t2), t2.multiplyScalar(-3).add(P.vel), .3, (.2 + P.charge * .8) * P.size, col()); } if (P.charge >= 1) shake = max(shake, .45); if (ac && random() < .12) tone(120 + 500 * P.charge, .15, .05, 'sine', 160 + 700 * P.charge); } }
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

/* ---------- traffic ---------- */
const CN = low ? 40 : 110, carMesh = new THREE.InstancedMesh(parts([[2, .8, 4.6, 0, .8, 0, '#fff'], [1.7, .7, 2.3, 0, 1.5, .2, '#2a3a40'], [1.6, .2, .1, 0, .9, -2.33, '#fff6d8'], [1.8, .2, .1, 0, .95, 2.33, '#ff2a1a']]), vmat, CN); carMesh.frustumCulled = false; carMesh.castShadow = true; scene.add(carMesh);
const cars = Array.from({ length: CN }, (_, i) => { carMesh.setColorAt(i, [...BOX, ...PAL][i % 14]); return { p: V(1e6), v: V(), e: new THREE.Euler(), loose: 0, ax: 0, d: 1, s: 12 }; });
function spawnCar(c) { const i = Math.round(P.pos.x / CELL) + floor(rnd(-4, 5)), j = Math.round(P.pos.z / CELL) + floor(rnd(-4, 5)); c.loose = 0; c.ax = random() < .5 ? 0 : 1; c.d = random() < .5 ? 1 : -1; c.s = rnd(9, 22); const e = 60 - c.d * 4 * (c.ax ? 1 : -1); c.p.set(i * CELL + (c.ax ? e : rnd(-45, 45)), 0, j * CELL + (c.ax ? rnd(-45, 45) : e)); c.e.set(0, c.ax ? (c.d > 0 ? PI : 0) : (c.d > 0 ? -PI / 2 : PI / 2), 0); if (cellAt(c.p.x, c.p.z).type === 'water') c.p.x = 1e6; }
function fling(c, v) { if (c.loose) return; c.loose = 6; c.v.copy(v); c.v.y = rnd(15, 45); }
function updCars(dt) {
  cars.forEach((c, i) => {
    if (hypot(c.p.x - P.pos.x, c.p.z - P.pos.z) > 600) { if (P.pos.y < 900) spawnCar(c); }
    else if (c.loose) { c.loose -= dt; c.v.y -= 32 * dt; c.p.addScaledVector(c.v, dt); c.e.x += dt * 4; c.e.z += dt * 3; if (c.p.y < 0) { c.p.y = 0; c.v.multiplyScalar(.5); c.v.y = abs(c.v.y) * .6; } if (c.loose <= 0) c.p.x = 1e6; }
    else { c.ax ? c.p.z += c.d * c.s * dt : c.p.x += c.d * c.s * dt; if (cellAt(c.p.x, c.p.z).type === 'water') c.p.x = 1e6; else if (c.p.distanceTo(P.pos) < 5 * P.size + 3 && P.vel.length() > 50) { fling(c, P.vel.clone().clampLength(20, 90)); boom(140, .3, .3); } }
    M4.compose(c.p, Q.setFromEuler(c.e), t2.set(1, 1, 1)); carMesh.setMatrixAt(i, M4);
  }); carMesh.instanceMatrix.needsUpdate = true;
}

/* ---------- opponents ---------- */
const foes = [], shots = []; let foeT = 15, boss = null, bossT = 60;
const foeGeo = parts([[3, 3, 3, 0, 0, 0, '#22343a'], [9, .6, 2.4, 0, .6, .5, '#e9dfcc'], [1, 3, 4, -4.8, 0, .4, '#22343a'], [1, 3, 4, 4.8, 0, .4, '#22343a']]), shotMat = new THREE.MeshBasicMaterial({ color: '#ff5030' });
function spawnFoe() { const m = new THREE.Mesh(foeGeo, vmat), eye = new THREE.Mesh(new THREE.SphereGeometry(.9, 10, 8), shotMat); eye.position.z = -1.5; m.add(eye); const d = P.vel.length() > 30 ? P.vel.clone().normalize() : V(sin(random() * 6.3), .1, cos(random() * 6.3)); m.position.copy(P.pos).addScaledVector(d, 350 + P.vel.length() * 1.2).add(V(rnd(-120, 120), rnd(20, 90), rnd(-120, 120))); m.position.y = max(m.position.y, 40); scene.add(m); foes.push({ pos: m.position, m, hp: 20 + 14 * S.rank, t: rnd(1, 3), o: V().randomDirection() }); }
function hurtFoe(e, d) { e.hp -= d; if (e.hp > 0 || e.gone) return; e.gone = 1; scene.remove(e.m); ball(e.pos, 16, .5, FIRE); burst(sparks, e.pos, 24, 60, .8, 3, FIRE, 0, 20); boom(150, .5, .5); gain(.05); }
function shoot(p, sp, r, dmg) { const m = new THREE.Mesh(sph, shotMat); m.scale.setScalar(r); m.position.copy(p); scene.add(m); shots.push({ m, r, dmg, v: P.pos.clone().add(V(0, P.size, 0)).addScaledVector(P.vel, .25).sub(p).setLength(sp), t: 6 }); }
const stone = parts([[70, 90, 44, 0, 175, 0, '#3b4a4c'], [54, 26, 40, 0, 120, 0, '#2b3739'], [30, 34, 30, 0, 238, -4, '#4c5d5f'], [40, 34, 44, -52, 208, 0, '#4c5d5f'], [40, 34, 44, 52, 208, 0, '#4c5d5f'], [24, 100, 26, -56, 145, 0, '#2b3739'], [24, 100, 26, 56, 145, 0, '#2b3739'], [32, 34, 34, -56, 90, -4, '#4c5d5f'], [32, 34, 34, 56, 90, -4, '#4c5d5f']]), legG = parts([[28, 110, 30, 0, -55, 0, '#2b3739'], [36, 18, 50, 0, -104, -6, '#4c5d5f']]);
function spawnBoss() { const g = new THREE.Group(), core = new THREE.Mesh(sph, new THREE.MeshBasicMaterial({ color: '#ff5030' })), L = new THREE.Mesh(legG, vmat), Rr = new THREE.Mesh(legG, vmat), eyes = new THREE.Mesh(new THREE.BoxGeometry(18, 4, 2), core.material), t = new THREE.Mesh(stone, vmat); core.position.set(0, 185, -20); core.scale.setScalar(13); eyes.position.set(0, 241, -19.5); L.position.set(-20, 113, 0); Rr.position.set(20, 113, 0); t.castShadow = L.castShadow = Rr.castShadow = true; g.add(t, core, L, Rr, eyes); const a = P.yaw; g.position.set(P.pos.x - sin(a) * 800, 0, P.pos.z - cos(a) * 800); scene.add(g); const hp = 500 + S.rank * 380 + S.asc * 300; boss = { g, pos: g.position, core, L, R: Rr, hp, full: hp, t: 3, hitT: 0, fall: 0 }; toast('Colossus', 'It came because it felt you. Ram it at full speed.'); boom(35, 2.5, 1); }
function hurtBoss(d) { if (!boss || boss.fall || boss.hitT > 0) return; boss.hp -= d; boss.hitT = .08; if (boss.hp <= 0) { boss.fall = .01; boom(40, 3, 1); feat('titan'); gain(.5); } }
function updFoes(dt, wdt) {
  foeT -= wdt; if (foeT <= 0 && P.pos.y < 9000) { foeT = max(2, 9 - S.rank * .7); if (S.rank && foes.length < 3 + S.rank) spawnFoe(); }
  for (let i = foes.length; i--;) { const e = foes[i], d = e.pos.distanceTo(P.pos); if (e.gone || d > 2600) { scene.remove(e.m); foes.splice(i, 1); continue; }
    t2.copy(P.pos).addScaledVector(e.o, 70 + 5 * P.size); t2.y = max(t2.y + 15, 25); e.pos.addScaledVector(t2.sub(e.pos).clampLength(0, 70 + S.rank * 14), wdt * .9); e.m.lookAt(P.pos); e.m.rotateY(PI);
    if (d < 8 + 4 * P.size && P.vel.length() > 45) hurtFoe(e, 999);
    e.t -= wdt; if (e.t < 0 && d < 420) { e.t = rnd(1.6, 3.6); shoot(e.pos, 110 + S.rank * 22, 1.3, 7); tone(500, .18, .07, 'square', 180); } }
  const field = S.rank >= 5 || P.ki > .5 ? (2 + S.rank * .9) * P.size : 0; // a strong aura burns shots, and later drones, before they touch you
  if (S.rank >= 8) for (const e of foes) if (e.pos.distanceTo(P.pos) < 60 * P.size) hurtFoe(e, 1e9);
  for (let i = shots.length; i--;) { const s = shots[i]; s.t -= wdt; s.m.position.addScaledVector(s.v, wdt); t2.copy(P.pos).setY(P.pos.y + P.size); const h = s.m.position.distanceTo(t2) < s.r + 1.4 * P.size; if (h) hurt(s.dmg); if (field && s.m.position.distanceTo(t2) < field + s.r) { s.t = -1; wave(s.m.position, 5 + s.r, .3, col(), s.v.clone().normalize()); } if (h || s.t < 0 || solid(s.m.position)) { burst(sparks, s.m.position, 6, 20, .4, s.r * 2, FIRE); scene.remove(s.m); shots.splice(i, 1); } }
  if (!boss) { if (S.rank >= 4 && P.pos.y < 3000) { bossT -= wdt; if (bossT < 0) spawnBoss(); } return; }
  const b = boss; b.hitT -= dt; const dx = P.pos.x - b.pos.x, dz = P.pos.z - b.pos.z, d = hypot(dx, dz);
  if (b.fall) { b.fall += wdt; b.g.rotation.x = -min(PI / 2, b.fall * b.fall * .35); if (b.fall > 2.2 && !b.th) { b.th = 1; explode(b.pos.clone().addScaledVector(V(-sin(b.g.rotation.y), 0, -cos(b.g.rotation.y)), 150), 150); } if (b.fall > 5) { ball(b.pos, 120, 1, FIRE); scene.remove(b.g); boss = null; bossT = 75; } return; }
  if (d > 5000) { b.pos.set(P.pos.x + 900, 0, P.pos.z); return; }
  b.g.rotation.order = 'YXZ'; b.g.rotation.y = Math.atan2(-dx, -dz); const sp = 26 + S.rank * 3; if (d > 90) { b.pos.x += dx / d * sp * wdt; b.pos.z += dz / d * sp * wdt; }
  const ph = simT * 1.3; b.L.rotation.x = sin(ph) * .5; b.R.rotation.x = -sin(ph) * .5; b.core.material.color.set(b.hitT > 0 ? '#fff' : '#ff5030');
  cellsIn(b.pos.x, b.pos.z, 30, (c, X, Z) => { for (const q of c.b) if (!q.dead && abs(X + q.x - b.pos.x) < 30 + q.w / 2 && abs(Z + q.z - b.pos.z) < 30 + q.d / 2) smashB(c, q); });
  if (d < 45 + P.size * 2 && P.pos.y < 260) { const v = P.vel.length(); if (v > 90 && !b.ram) { b.ram = 1; b.hitT = 0; hurtBoss(v * .7 * (P.big ? 2 : 1) + 30 * might()); explode(P.pos.clone().setY(P.pos.y + 1), 40, col()); } } else b.ram = 0;
  b.t -= wdt; if (b.t < 0 && d < 1500) { b.t = 3; for (let i = 0; i < 5; i++) setTimeout(() => { if (boss === b && !b.fall && running) shoot(b.pos.clone().add(V(rnd(-30, 30), 200, rnd(-30, 30))), 260, 6, 14); }, i * 130); tone(90, .8, .3, 'sawtooth', 300); }
}
function hurt(d) { if (S.rank === 9 || P.dead) return; P.hp -= d / (1 + S.rank * .5); P.hurtT = 0; shake = min(1.5, shake + .4); $('hurt').animate?.([{ opacity: .8 }, { opacity: 0 }], 450); boom(200, .25, .4); if (P.hp <= 0) { P.dead = 2.4; P.fly = false; P.big = false; toast('Knocked down', 'You keep your power. Get up.'); boom(60, 1.5, .8); } }

/* ---------- gates ---------- */
const gate = { m: new THREE.Mesh(new THREE.TorusGeometry(1, .045, 8, 64), glow('#ffd23f')), n: 0, on: false, side: 0, nrm: V() }; scene.add(gate.m); gate.m.visible = false;
function placeGate(d) { const v = P.vel.length(), r = 13 + v * .03 + 4 * P.size; d = d || V(-sin(P.yaw), 0, -cos(P.yaw)); d.y = clamp(d.y, -.3, .3); d.applyAxisAngle(V(0, 1, 0), rnd(-.45, .45)).normalize(); gate.m.position.copy(P.pos).addScaledVector(d, 170 + v * 1.5); gate.m.position.y = clamp(P.pos.y + rnd(-30, 40) + d.y * 100, r + 6, 30000);
  for (let i = 0; i < 40; i++) { const s = solid(gate.m.position); if (!s?.b) break; gate.m.position.y = s.b.h + r + 5; }
  gate.m.scale.setScalar(r); gate.nrm.copy(d); gate.m.lookAt(P.pos); gate.on = gate.m.visible = true; }
function updGate(prev) { if (!gate.on) return placeGate(); const g = gate.m.position, dir = t2.copy(P.pos).sub(prev), L = dir.length(), k = L ? clamp(t3.copy(g).sub(prev).dot(dir) / (L * L), 0, 1) : 0, near = t3.copy(prev).addScaledVector(dir, k).distanceTo(g);
  if (near < gate.m.scale.x * 1.05) { gate.n++; P.over = 2.2; gain(.05 + min(.05, gate.n * .005)); wave(g, gate.m.scale.x * 3, .6, C('#ffd23f'), gate.nrm); tone(SCALE[gate.n % 8] * 2, .5, .22); tone(SCALE[(gate.n + 2) % 8] * 2, .6, .14); if (gate.n >= 10) feat('chain'); toast('', `Gate chain ${gate.n}`); placeGate(P.vel.length() > 5 ? P.vel.clone().normalize() : null); }
  else if (g.distanceTo(P.pos) > 500 + P.vel.length() * 3.5) { gate.n = 0; placeGate(P.vel.length() > 5 ? P.vel.clone().normalize() : null); } }

/* ---------- player ---------- */
function groundY(p) { return cellAt(p.x, p.z).type === 'water' ? SEA : 0; }
function jump() { if (P.dead) return; if (P.ground) P.jc = .001; else if (P.wall > 0) leap(.2); else if (!P.fly) toggleFly(); }
function jumpUp() { if (P.jc > 0) { const c = P.jc; P.jc = 0; if (P.ground && !P.dead) leap(c); } }
function leap(c) { P.vel.y = (17 + S.rank * 7) * (1 + c * c * 5); if (P.wall > 0 && !P.ground) P.vel.addScaledVector(P.wallN, 20); P.ground = false; P.wall = 0; P.jumped = .15; wave(P.pos, 6 + S.rank * 3 + c * 40, .5, col()); boom(130 - c * 60, .25 + c * .8, .25 + c * .5); if (c > .5) { shake = max(shake, c); burst(dust, P.pos, 14, 30, 1.6, 6, DUST, 10, 0, .5); } }
const want = V(), fw = V(), rt = V(), prev = V();
function updPlayer(dt) {
  prev.copy(P.pos); if (P.dead) { P.dead -= dt; if (P.dead <= 0) { P.dead = 0; P.hp = 100; } }
  let mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + stick.x, mz = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - stick.y, up = (keys.Space ? 1 : 0) - (keys.KeyC ? 1 : 0);
  if (P.dead) mx = mz = up = 0;
  const boost = keys.ShiftLeft || keys.ShiftRight || touchBoost, cp = P.fly ? cos(P.pitch) : 1;
  fw.set(-sin(P.yaw) * cp, P.fly ? sin(P.pitch) : 0, -cos(P.yaw) * cp); rt.set(cos(P.yaw), 0, -sin(P.yaw));
  want.set(0, 0, 0).addScaledVector(fw, mz).addScaledVector(rt, mx); if (P.fly) want.y += up; const moving = want.length() > .1; const mag = min(1, want.length()); if (moving) want.normalize();
  P.over = max(0, P.over - dt); let target = topSpeed() * (P.fly ? 1.5 : 1) * (boost ? 1 : .34) * (P.over ? 1.45 : 1) * mag;
  if (P.pos.y > 6000) target *= 1 + (P.pos.y - 6000) / 9000; // thin air
  const vy = P.vel.y; if (!P.fly) P.vel.y = 0; let sp = P.vel.length();
  const water = groundY(P.pos) === SEA && P.pos.y < SEA + .5 && !P.fly; if (water && sp < 25 && !boost) target = min(target, 14);
  if (!P.slam) {
    if (moving) { const dir = tmp.copy(sp > .5 ? P.vel : want).normalize().lerp(want, 1 - exp(-dt * 7)); if (dir.lengthSq() < .001) dir.copy(want); dir.normalize(); sp += (target - sp) * (1 - exp(-dt * (target > sp ? .95 : 1.6))); if (target > sp) sp = min(target, sp + 30 * dt); P.vel.copy(dir).multiplyScalar(sp); }
    else P.vel.multiplyScalar(exp(-dt * (P.fly ? 2 : P.ground ? 5 : .4)));
  }
  if (!P.fly) { P.vel.y = vy; if (P.wall > 0 && moving) { P.vel.y = min(sp0(target), 700); } else P.vel.y -= (P.slam ? 0 : keys.Space && vy > 0 ? 24 : 42) * dt; if (P.vel.y < -400 && !P.slam) P.vel.y = -400; }
  P.jumped = max(0, (P.jumped || 0) - dt); P.wall = max(0, P.wall - dt);
  // Swept movement
  const total = P.vel.length() * dt, r = .5 * P.size, h = 1.9 * P.size, n = clamp(Math.ceil(total / max(3, r)), 1, 90), smashOK = (S.rank >= 3 && (boost || P.slam) && P.vel.length() > 80) || (P.big && P.vel.length() > 20);
  const wasWall = P.wall > 0; P.ground = false; let touched = false;
  for (let s = 0; s < n; s++) {
    const py = P.pos.y; P.pos.addScaledVector(P.vel, dt / n);
    if (P.pos.y < 760) for (let ox = -1; ox <= 1; ox += 2) for (let oz = -1; oz <= 1; oz += 2) {
      const c = cellAt(P.pos.x + ox * (r + .1), P.pos.z + oz * (r + .1)), X = (c.cx - offX) * CELL, Z = (c.cz - offZ) * CELL;
      for (const b of c.b) { if (b.dead) continue; const base = b.h * (1 - b.t);
        for (let k = 0; k < (b.t ? 2 : 1); k++) { const y0 = k ? base : 0, y1 = k ? b.h : base, f = k ? .31 : .5, dx = P.pos.x - X - b.x, dz = P.pos.z - Z - b.z, ex = b.w * f + r, ez = b.d * f + r;
          if (abs(dx) >= ex || abs(dz) >= ez || P.pos.y >= y1 || P.pos.y + h <= y0) continue;
          if (py >= y1 - .6 && P.vel.y <= 0 && !(smashOK && P.slam)) { P.pos.y = y1; if (P.slam) { land_(-P.vel.y); } P.vel.y = 0; P.ground = true; continue; }
          if (smashOK) { smashB(c, b, P.vel.clone().clampLength(0, 120), P.pos); P.vel.multiplyScalar(b.h > 200 ? .985 : .995); wave(P.pos, 30, .4, col(), t3.copy(P.vel).normalize()); break; }
          const qx = ex - abs(dx), qz = ez - abs(dz); if (qx < qz) { P.pos.x += Math.sign(dx) * qx; P.wallN.set(Math.sign(dx), 0, 0); } else { P.pos.z += Math.sign(dz) * qz; P.wallN.set(0, 0, Math.sign(dz)); }
          const into = P.vel.dot(P.wallN); if (into < 0) { P.vel.addScaledVector(P.wallN, -into - (P.fly ? 0 : 4)); if (P.fly && moving && P.pitch > -.7) P.vel.y = max(P.vel.y, -into * .8); }
          if (!P.fly && !P.slam && moving && want.dot(P.wallN) < -.2 && !P.jumped) { touched = true; P.wall = .12; if (P.pos.y > 70) feat('climb'); }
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
  P.hurtT += dt; if (P.hurtT > 3) P.hp = min(100, P.hp + 18 * dt); addXp(v * dt);
  P.size += ((P.big ? 8 + S.rank * 2 : 1) - P.size) * (1 - exp(-dt * 4));
  // Moon
  if (moon.visible) { const d = P.pos.distanceTo(moon.position); if (d < 3650) { if (v > 1500) { shatter(); } else { P.pos.sub(moon.position).setLength(3650).add(moon.position); P.vel.multiplyScalar(.2); toast('', 'The moon holds. Hit it at 5,400 km/h.'); } } }
}
const sp0 = t => max(14, t * .9);
function shatter() { moon.visible = false; shards.visible = true; shardList = Array.from({ length: 160 }, () => { const d = V().randomDirection(); return { p: moon.position.clone().addScaledVector(d, rnd(300, 3200)), v: d.multiplyScalar(rnd(100, 900)).addScaledVector(P.vel, .1), s: rnd(150, 900), e: new THREE.Euler(rnd(0, 6), rnd(0, 6), 0) }; }); wave(moon.position, 16000, 3, C('#ffd9a0'), P.vel.clone().normalize()); ball(moon.position, 9000, 2, C('#ffb070')); boom(30, 4, 1, 1500); shake = 2; gain(1); feat('moon'); }

/* ---------- pose and camera ---------- */
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), camP = V();
function pose(dt) {
  const v = P.vel.length(), hs = hypot(P.vel.x, P.vel.z), s = surge(), t = simT; if (hs > 1.5) { let d = Math.atan2(-P.vel.x, -P.vel.z) - P.face; d = mod(d + PI, 2 * PI) - PI; P.face += d * (1 - exp(-dt * 12)); }
  body.visible = !P.fp || simT === 0; trail.visible = body.visible; hero.position.copy(P.pos); hero.scale.setScalar(P.size); hero.rotation.y = P.face; 
  const climb = P.wall > 0, tilt = P.dead ? -1.5 : P.fly ? -clamp(v / 45, 0, 1) * (PI / 2 - clamp(Math.atan2(P.vel.y, hs), -1.4, 1.4)) * .95 : climb ? .25 : P.slam ? -.4 : -clamp(hs / 70, 0, 1) * .5; P.tilt += (tilt - P.tilt) * (1 - exp(-dt * 9)); body.rotation.x = P.tilt; body.position.y = P.fly ? sin(t * 2) * .08 : 0;
  P.phase += dt * clamp((climb ? 60 : hs) * .75, 0, 32) / (P.big ? 3 : 1); const a = sin(P.phase), run = P.fly || (!P.ground && !climb) ? 0 : clamp((climb ? 40 : hs) / 14, 0, 1), k = 1 - exp(-dt * 14), set = (o, x) => { o.rotation.x += (x - o.rotation.x) * k; };
  const fast = P.fly && v > 25;
  set(legL.a, run ? a * 1.05 * run : fast ? -.05 : .25); set(legR.a, run ? -a * 1.05 * run : fast ? .1 : -.15); set(legL.b, run ? -max(0, -cos(P.phase)) * 1.5 * run : -.2); set(legR.b, run ? -max(0, cos(P.phase)) * 1.5 * run : -.45);
  set(armL.a, firing ? 1.5 : run ? -a * run : fast ? -.15 : P.slam ? 2.6 : -.2); set(armR.a, P.punchT > 0 ? 1.7 : punching ? -1 : firing ? 1.5 : run ? a * run : fast ? 3 : P.slam ? 2.6 : -.2); set(armL.b, run ? 1.5 * run : .15); set(armR.b, P.punchT > 0 ? 0 : punching ? 1.9 : run ? 1.5 * run : .1);
  const cg = capeGeo.attributes.position, f = clamp(v / 40, .08, 1); for (let i = 0; i < cg.count; i++) { const x = cape0[i * 3], y = cape0[i * 3 + 1], d = (.675 - y) / 1.35, w = sin(t * (6 + f * 14) - d * 7 + x * 3) * .13 * d * (0.4 + f); cg.setXYZ(i, x * (1 + d * .5), -d * 1.35 * (P.fly ? 1 : 1 - f * .45), d * (P.fly ? .25 : .15 + f * .85) + w); } cg.needsUpdate = true; capeGeo.computeVertexNormals();
  const c = col(); eyeM.color.copy(c).multiplyScalar(1 + S.rank * .35 + s * 2); trim.color.copy(c); trim.emissive.copy(c); trim.emissiveIntensity = .3 + s * 1.5 + S.rank * .06; suit.color.set('#1b3f4a').lerp(c, S.rank >= 7 ? (S.rank - 6) * .28 : 0);
  halo.visible = S.rank >= 5; halo.material.color.copy(c); halo.rotation.z = t; halo.scale.setScalar(1 + (S.rank - 5) * .1); wings.visible = S.rank >= 7; for (const m of wings.children) { m.material.color.copy(c); m.rotation.z = -m.userData.s * (.5 + m.userData.i * .23 + sin(t * 3) * .08 - (fast ? .15 : 0)); }
  // aura grows with rank, ascension, current speed and powering up
  const ki = P.ki || 0, glowK = min(1, .2 + S.rank * .055 + min(S.asc, 10) * .02 + s * .35 + ki * .5), big = 1 + S.rank * .06 + min(S.asc, 20) * .02 + s * .35 + ki * .8, fly = clamp(v / 40, 0, 1);
  auraG.visible = body.visible && !P.dead; auraG.position.copy(P.pos).setY(P.pos.y + (P.fly && v > 25 ? .5 : .95) * P.size); auraG.scale.setScalar(P.size);
  t2.copy(P.vel).multiplyScalar(-1 / max(v, .01)).lerp(t3.set(0, 1, 0), 1 - fly).normalize(); if (t2.lengthSq() < .5) t2.set(0, 1, 0); auraG.quaternion.slerp(qa.setFromUnitVectors(t3.set(0, 1, 0), t2), 1 - exp(-dt * 10));
  for (const m of auras) { const d = m.userData, u = m.material.uniforms; u.c.value.copy(c); u.a.value = glowK * d.k * .62; u.len.value = 1.5 + big * .75 + s * 2.2; m.scale.set(.62 * d.w * big, 1.15 * d.h * (1 + (big - 1) * .4), .62 * d.w * big); }
  auraL.color.copy(c); auraL.position.copy(P.pos).setY(P.pos.y + 5 * P.size); auraL.distance = 45 * P.size + S.rank * 8; auraL.intensity = glowK * (14 + S.rank * 7) * P.size ** 1.5 * (.85 + .15 * sin(t * 23));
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
  const wantD = (5.2 + s * 5 + S.rank * .12) * (1 + (P.size - 1) * .72); camDist += (wantD - camDist) * (1 - exp(-dt * 4));
  const head = t3.copy(P.pos).setY(P.pos.y + 1.75 * P.size); camera.rotation.set(P.pitch, P.yaw, 0, 'YXZ'); menuK = simT === 0 ? 1 : menuK * exp(-dt * 2.2); tmp.set(lerp(.9 * P.size, innerWidth > 800 ? -3.4 : -.6, menuK), .35 * P.size, camDist); if (P.fp && simT) tmp.set(0, 0, -.1); tmp.applyQuaternion(camera.quaternion);
  let f = 1; if (P.pos.y < 760) for (let i = 1; i <= 12; i++) { camP.copy(head).addScaledVector(tmp, i / 12); if (solid(camP)) { f = max(.18, (i - 1) / 12); break; } } P.cf = f < (P.cf || 1) ? f : lerp(P.cf || 1, f, 1 - exp(-dt * 5));
  camera.position.copy(head).addScaledVector(tmp, P.cf); camera.position.y = max(camera.position.y, groundY(camera.position) + .4);
  shake = max(0, shake - dt * 2.2); if (!calm) { const q = (shake * shake * .02 + (s > .6 ? (s - .6) * .006 : 0)); camera.rotation.x += rnd(-q, q); camera.rotation.y += rnd(-q, q); }
  const fov = 64 + (calm ? 6 : 34) * s ** 1.3 + (P.over ? 5 : 0); camera.fov += (fov - camera.fov) * (1 - exp(-dt * 4)); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  const len = clamp(v * .02, 0, 34); streaks.material.opacity = calm ? 0 : clamp((s - .25) * .5, 0, .4); t2.copy(P.vel).normalize();
  streakP.forEach((p, i) => { p.addScaledVector(P.vel, -dt * .5); p.x = mod(p.x + 60, 120) - 60; p.y = mod(p.y + 40, 80) - 40; p.z = mod(p.z + 60, 120) - 60; const o = hypot(p.x, p.y, p.z) < 14 ? 1e5 : 0; for (let k = 0; k < 3; k++) { const e = 'xyz'[k]; streakA[i * 6 + k] = camera.position[e] + p[e] + o; streakA[i * 6 + 3 + k] = camera.position[e] + p[e] + o + t2[e] * len; } }); streakG.attributes.position.needsUpdate = true;
}

/* ---------- effects update ---------- */
function updBeam(dt) {
  const on = running && firing && has('beam') && !P.dead; ABIL[2].el.classList.toggle('on', on); beam.visible = on; if (!on) return;
  const h = aim(), w = (.18 + .05 * S.rank) * P.size * rnd(.8, 1.2) * (1 + surge()); t2.copy(P.pos).setY(P.pos.y + 1.4 * P.size); t3.copy(aimP).sub(t2); beam.position.copy(t2); beam.scale.set(w, t3.length(), w); beam.quaternion.setFromUnitVectors(V(0, 1, 0), t3.normalize()); beam.material.color.copy(col());
  if (h) { const d = 60 * might() * dt; burst(sparks, aimP, 3, 40, .5, 2 + S.rank * .5, FIRE, 0, 30); if (h.e) hurtFoe(h.e, d * 2); if (h.boss) { boss.hitT = 0; hurtBoss(d * 1.6); } if (h.b) { h.b.heat += d; if (h.b.heat > 20 + h.b.h * .35) smashB(h.c, h.b); } }
  if (ac && random() < .25) tone(rnd(700, 900), .12, .05, 'sawtooth', 300);
}
function updFx(dt, wdt) {
  for (let i = fx.length; i--;) { const f = fx[i]; f.t += wdt > dt * .5 ? dt : dt * .3; const k = f.t / f.life; if (k >= 1) { killFx(f); fx.splice(i, 1); } else f.upd(f, k); }
  for (const [k, a] of anims) { const b = a.b; b.f = clamp(b.f + (b.dead ? -wdt * 1.1 : wdt * .9), 0, 1); if (getCell(a.c.cx, a.c.cz) === a.c) { city.fill(a.c); if (roofs.own[roofs.slot(a.c.cx, a.c.cz)] === a.c.cx + ',' + a.c.cz) roofs.fill(a.c); } if (b.f === (b.dead ? 0 : 1)) anims.delete(k); }
  deb.forEach((d, i) => { if (d.l > 0) { d.l -= wdt; if (hole) d.v.addScaledVector(t2.copy(hole.g.position).sub(d.p).normalize(), 260 * wdt); d.v.y -= 30 * wdt; d.p.addScaledVector(d.v, wdt); if (d.p.y < d.s / 2) { d.p.y = d.s / 2; d.v.y = abs(d.v.y) * .35; d.v.x *= .8; d.v.z *= .8; } d.r.x += wdt * 3; d.r.y += wdt * 2; M4.compose(d.p, Q.setFromEuler(d.r), t2.setScalar(d.s * min(1, d.l * 2))); } else M4.makeScale(0, 0, 0); debris.setMatrixAt(i, M4); }); debris.instanceMatrix.needsUpdate = true;
  if (hole) { const h = hole; h.t += wdt; const k = smooth(0, .8, h.t) * (h.t > 6 ? max(.01, 1 - (h.t - 6) * 3) : 1), r = h.R * .15 * k; h.g.scale.setScalar(max(.01, r)); h.r1.rotation.z += dt * 5; h.r2.lookAt(camera.position); if ((h.next -= wdt) < 0 && h.t < 6) { h.next = .25; const R = h.R * smooth(0, 5, h.t), y = h.g.position; hit(V(y.x, 5, y.z), R, 14 * might()); shake = max(shake, .5); for (let i = 0; i < 12; i++) { t3.set(rnd(-1, 1), rnd(-.4, .4), rnd(-1, 1)).setLength(R); sparks.add(tmp.copy(y).add(t3), t2.copy(t3).multiplyScalar(-1.4), .9, 5, FIRE); } } if (h.t > 6.3) { scene.remove(h.g); hole = null; explode(h.g.position, h.R); } }
  for (let i = mets.length; i--;) { const m = mets[i]; m.t += wdt; const k = clamp(m.t / 1.3, 0, 1); m.m.position.lerpVectors(m.a, m.q, k); m.m.rotation.x += dt * 4; if (m.t > 0) { sparks.add(m.m.position, t2.set(rnd(-9, 9), 30, rnd(-9, 9)), .7, 20, FIRE); } if (k >= 1) { scene.remove(m.m); mets.splice(i, 1); explode(m.q, 50 + 8 * reach()); } }
  if (novaW) { const n = novaW; n.r += dt * 900; n.m.scale.setScalar(n.r); n.m.material.opacity = .13 * (1 - n.r / n.R); hit(n.p.clone().setY(min(n.p.y, 5)), n.r, 60 * might() * dt); fxBudget = min(fxBudget, 3); if (n.r > n.R) { scene.remove(n.m); novaW = null; } }
  if (shardList) { shardList.forEach((s, i) => { s.p.addScaledVector(s.v, wdt * .4); s.e.x += wdt * .2; M4.compose(s.p, Q.setFromEuler(s.e), t2.setScalar(s.s)); shards.setMatrixAt(i, M4); }); shards.instanceMatrix.needsUpdate = true; }
  sparks.u.h.value = dust.u.h.value = renderer.domElement.height / (2 * Math.tan(camera.fov * PI / 360)); sparks.update(wdt); dust.update(wdt); gate.m.material.opacity = .75 + .25 * sin(simT * 6);
}
let flashT = 0, stormT = 2;
function updSky(dt) {
  const T = SKIES[skyI], k = 1 - exp(-dt * 1.5); for (const c of ['top', 'hor', 'sun', 'sea', 'cloud']) sky[c].lerp(T[c], k); for (const c of ['el', 'i', 'amb', 'night', 'cv']) sky[c] = lerp(sky[c], T[c], k);
  const y = max(0, camera.position.y), space = smooth(3500, 16000, y); sunDir.set(-.6 * cos(sky.el), sin(sky.el), -.8 * cos(sky.el)).normalize(); SU.space.value = space; SU.cv.value = sky.cv; U.night.value = sky.night; SU.divine.value = max(0, S.rank - 4) / 5; SU.god.value.copy(col());
  if (skyI === 3 && running && (stormT -= dt) < 0) { stormT = rnd(1.5, 5); const a = P.pos.clone().add(V(rnd(-900, 900), 0, rnd(-900, 900))); bolt(a.clone().setY(900), a.setY(0), '#d8f6ff', 2.5); flashT = .25; boom(45, 2.2, .3, 300); } flashT = max(0, flashT - dt);
  sun.color.copy(sky.sun); sun.intensity = sky.i; hemi.color.copy(sky.top).lerp(sky.hor, .55).lerp(COLORS[9], .25); hemi.groundColor.copy(sky.hor).multiplyScalar(.5); hemi.intensity = sky.amb * (1 + (flashT > 0 && !calm ? 2 : 0)); scene.fog.color.copy(sky.hor); scene.fog.density = FU.fd.value = (.00027 + (skyI === 3 ? .0001 : 0)) * lerp(1, .07, smooth(300, 9000, y)); FU.lit.value = clamp(sky.i / 3, .3, 1);
  // Snap the shadow camera to whole texels in light space so shadow edges do not crawl
  const g = 960 / 3072, lr = t2.set(0, 1, 0).cross(sunDir).normalize(), lu = t3.copy(sunDir).cross(lr), pa = P.pos.dot(lr), pb = P.pos.dot(lu); tmp.copy(P.pos).addScaledVector(lr, Math.round(pa / g) * g - pa).addScaledVector(lu, Math.round(pb / g) * g - pb);
  U.edgeC.value.set(P.pos.x, P.pos.z); U.wet.value += ((skyI === 3 ? 1 : 0) - U.wet.value) * k; CU.pl.value.copy(P.pos); CU.org.value.set(mod(P.pos.x + offX * CELL, CLOUD_L), mod(P.pos.z + offZ * CELL, CLOUD_L));
  if (!low) { lens.uniforms.spd.value = calm ? 0 : clamp((surge() - .25) * 1.3, 0, 1) * (running ? 1 : 0); tmp2.copy(camera.position).addScaledVector(sunDir, 900).project(camera); lens.uniforms.sunP.value.set(tmp2.x * .5 + .5, tmp2.y * .5 + .5); lens.uniforms.sunV.value = tmp2.z < 1 ? smooth(1.5, .8, max(abs(tmp2.x), abs(tmp2.y))) * (1 - space) * (1 - .7 * sky.night) : 0; }
  sun.target.position.copy(tmp); sun.position.copy(tmp).addScaledVector(sunDir, 1200);
  dome.position.copy(camera.position); farGround.position.set(P.pos.x, SEA, P.pos.z); FU.off.value.set(offX, offZ); FU.cen.value.set(Math.round(P.pos.x / CELL) + offX, Math.round(P.pos.z / CELL) + offZ); if (P.pos.y < 6000) moon.position.set(P.pos.x - 21000, 33000, P.pos.z + 20000);
}
function rebase() {
  if (abs(P.pos.x) < 14000 && abs(P.pos.z) < 14000) return false; const ix = Math.round(P.pos.x / CELL), iz = Math.round(P.pos.z / CELL), d = V(ix * CELL, 0, iz * CELL); offX += ix; offZ += iz;
  for (const p of [P.pos, prev, camera.position, gate.m.position, moon.position, ...trailP, ...sparks.d.map(q => q.p), ...dust.d.map(q => q.p), ...deb.map(q => q.p), ...cars.map(c => c.p), ...foes.map(f => f.pos), ...shots.map(s => s.m.position), ...mets.flatMap(m => [m.a, m.q])]) p.sub(d);
  for (const f of fx) if (f.own) f.t = f.life; else f.mesh.position.sub(d); if (boss) boss.pos.sub(d); CU.hp.value.sub(d); if (fist) fist.p.sub(d); FU.cut.value.x -= d.x; FU.cut.value.y -= d.z; if (hole) hole.g.position.sub(d); if (novaW) { novaW.p.sub(d); novaW.m.position.sub(d); } if (shardList) for (const s of shardList) s.p.sub(d); return true;
}

/* ---------- hud ---------- */
function mark(el, p, text) { if (!p) { el.style.display = 'none'; return; } tmp.copy(p).project(camera); const b = tmp.z > 1; let x = b ? -tmp.x : tmp.x, y = b ? -tmp.y : tmp.y; const ex = 1 - 110 / innerWidth; if (b || abs(x) > ex || abs(y) > .8) { const k = max(abs(x) / ex, abs(y) / .8, .001); x /= k; y /= k; } el.style.display = ''; el.style.transform = `translate(${(x + 1) / 2 * innerWidth}px,${(1 - y) / 2 * innerHeight}px) translate(-50%,-8px)`; el.textContent = text; }
let hudT = 0;
function hud(dt) {
  mark($('mg'), gate.on ? gate.m.position : null, `Gate ${Math.round(gate.m.position.distanceTo(P.pos))} m`); mark($('mb'), boss && !boss.fall ? tmp.copy(boss.pos).setY(190).clone() : null, boss ? `Colossus ${Math.ceil(boss.hp / boss.full * 100)}%` : '');
  mark($('mm'), moon.visible && P.pos.y > 3000 ? moon.position : null, 'Moon');
  const ch = max(P.charge || 0, P.jc || 0); $('chg').style.opacity = ch > .06 ? 1 : 0; $('chg').firstElementChild.style.transform = `scaleX(${ch})`; $('chg').classList.toggle('full', ch >= 1);
  if ((hudT -= dt) > 0) return; hudT = .06; const v = P.vel.length();
  $('kmh').textContent = Math.round(v * 3.6).toLocaleString('en-US'); $('mach').textContent = v > 343 ? `km/h, Mach ${(v / 343).toFixed(1)}` : 'km/h'; $('kmh').style.color = P.over ? 'var(--gold)' : '';
  $('rank').textContent = RANKS[S.rank] + (S.asc ? ' +' + S.asc : ''); $('xp').style.transform = `scaleX(${S.xp / need()})`; $('hp').style.transform = `scaleX(${max(0, P.hp) / 100})`; $('next').textContent = `${Math.floor(S.xp / need() * 100)}% to ${S.rank < 9 ? RANKS[S.rank + 1] : 'Ascension ' + (S.asc + 1)}`;
  $('info').textContent = `Power level ${level() < 1e9 ? Math.round(level()).toLocaleString('en-US') : level().toExponential(1)}\nAltitude ${Math.round(P.pos.y).toLocaleString('en-US')} m\nLevelled ${S.smashed.toLocaleString('en-US')}` + (gate.n > 1 ? `\nGate chain ${gate.n}` : '');
  for (const a of ABIL) { a.el.classList.toggle('lock', S.rank < a.r); if (a.id === 'giant') a.el.classList.toggle('on', P.big); if (a.id === 'slow') a.el.classList.toggle('on', P.slow > 0); a.el.lastElementChild.style.transform = `scaleY(${a.t > 0 ? a.t / a.max : 0})`; }
}

/* ---------- loop ---------- */
let last = performance.now(), cx0 = null, cz0 = null, slowFrames = 0, frames = 0, saveT = 0;
function step(dt) {
  fxBudget = 5; U.time.value += dt;
  if (running) {
    simT += dt; P.slow = max(0, P.slow - dt); const wdt = dt * (P.slow > 0 ? .12 : 1); for (const a of ABIL) a.t = max(0, a.t - dt);
    updPlayer(dt); updGate(prev); updFoes(dt, wdt); updCars(wdt); updBeam(dt); updPunch(dt, wdt); updFx(dt, wdt); if ((saveT += dt) > 5) { saveT = 0; save(); }
    if (ac) { const s = surge(), v = P.vel.length(); wind.gain.value = clamp(v / 300, 0, 1) * .28 + s * .1; windF.frequency.value = 250 + min(v, 3000) * .9; drone.gain.value = .03 + S.rank * .006 + s * .05; if ((beat -= dt) < 0) { beat = .42 - s * .27; beatN++; if (s > .08) tone(SCALE[(beatN * 3 + (beatN >> 3)) % 8] / (beatN % 4 ? 1 : 2), .25, .05 + s * .05); } }
  } else if (simT === 0) updCars(dt);
  const moved = rebase(), cx = Math.round(P.pos.x / CELL) + offX, cz = Math.round(P.pos.z / CELL) + offZ;
  if (moved || cx !== cx0 || cz !== cz0) { cx0 = cx; cz0 = cz; for (const g of grids) g.update(cx, cz, moved); }
  if (running || simT === 0) { pose(dt); cam(dt); } updSky(dt); if (running) hud(dt);
}
function draw() { if (low) renderer.render(scene, camera); else composer.render(); }
function loop(now) {
  requestAnimationFrame(loop); const raw = (now - last) / 1000; last = now; step(clamp(raw, .001, .05)); draw();
  if (running && raw < .5) { frames++; if (raw > .024) slowFrames++; if (frames >= 90) { if (slowFrames > 45) { if (pixel > .8) { pixel = max(.8, pixel - .2); resize(); } else if (lens.enabled) lens.enabled = false; else if (bloom.enabled) bloom.enabled = false; else if (pixel > .55) { pixel = .55; resize(); } } frames = slowFrames = 0; } } // trade resolution for smoothness
}
addEventListener('pagehide', save);
trailP.forEach(p => p.copy(P.pos));
window.godspeed = { P, S, keys, step, draw, addXp, need, use, ABIL, foes, get boss() { return boss; }, spawnBoss, play, pause, moon, gate, dead, camera, renderer, shatterAt: () => moon.position, set sky(i) { skyI = i; }, set fire(v) { firing = v; }, set punch(v) { punching = v; }, get off() { return [offX, offZ]; } };
{ // Draw one frame with every effect present so no shader has to compile mid-game
  const w = [glow('#fff'), shotMat, vmat, new THREE.MeshLambertMaterial({ emissive: '#fff' })].map(m => { const o = new THREE.Mesh(cube, m); o.frustumCulled = false; o.position.y = -500; scene.add(o); return o; }), hid = [shards, beam, halo, wings, gate.m];
  step(.001); const was = hid.map(o => o.visible); hid.forEach(o => { o.visible = true; }); draw(); hid.forEach((o, i) => { o.visible = was[i]; }); w.forEach(o => scene.remove(o));
}
menu(); last = performance.now(); requestAnimationFrame(loop);
