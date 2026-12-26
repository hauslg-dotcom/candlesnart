// The city: a deterministic plan of blocks, baked sunlight, and one painted shader for every facade.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash, clamp, lerp, smooth, SUN, U, mat } from './look.js';
const { min, max, abs, floor, sin, cos, PI, hypot, exp } = Math;
export const PX = 100, PZ = 74, AV = 24, ST = 16, NX = 15, NZ = 30, X0 = -NX * PX / 2, Z0 = -NZ * PZ / 2, PARK = [4, 7, 13, 20], WATER = -4;
export const inPark = (i, j) => i >= PARK[0] && i <= PARK[1] && j >= PARK[2] && j <= PARK[3];
export const boxes = [], roofs = []; // boxes: solid things to land on and swing from
const CH = 300; export let earth = { land: () => -1000 }; export const setEarth = e => { earth = e; }; const chunks = new Map(), lamps = [], trees = [], tanks = [], signs = [];
const G = 40, HX = 80, HZ = 220, grid = Array.from({ length: HX * HZ }, () => []), gi = v => floor(v / G);
function solid(x, y, z, sx, sy, sz, b) { const o = { x0: x - sx / 2, x1: x + sx / 2, y0: y, y1: y + sy, z0: z - sz / 2, z1: z + sz / 2, roof: !!b, q: 0 }; boxes.push(o); for (let i = gi(o.x0) + HX / 2; i <= gi(o.x1) + HX / 2; i++) for (let j = gi(o.z0) + HZ / 2; j <= gi(o.z1) + HZ / 2; j++) grid[j * HX + i]?.push(o); if (b) roofs.push(o); return o; }
let far = false;
function box(x, y, z, sx, sy, sz, st, c, seed = 0, k = 0) { const key = far ? 'far' + floor(Math.atan2(z, x) * 2) : floor(x / CH) + ',' + floor(z / CH); let a = chunks.get(key); if (!a) chunks.set(key, a = []); a.push(x, y, z, st, sx, sy, sz, seed, c[0], c[1], c[2], k); }
const PAL = [[.46, .17, .12], [.33, .15, .24], [.55, .33, .25], [.21, .19, .36], [.13, .23, .31], [.60, .44, .38], [.44, .19, .27], [.37, .27, .33], [.27, .13, .15], [.5, .26, .16]], TRIM = [.62, .47, .43], DARK = [.13, .11, .2];
const jig = (c, r) => { const k = .82 + r * .36; return [c[0] * k, c[1] * k, c[2] * k]; };

function roofKit(x, y, z, w, d, s, big) { // water tanks, huts, vents, skylights and masts
  const r = k => hash(s, k, 5), n = 2 + floor(w * d / 170);
  for (let i = 0; i < min(n, 9); i++) { const px = x + (r(i * 7) - .5) * (w - 5), pz = z + (r(i * 7 + 1) - .5) * (d - 5), t = r(i * 7 + 2), a = 1.4 + r(i * 7 + 3) * 2.6, h = .9 + r(i * 7 + 4) * 1.8; box(px, y, pz, a, h, a * (.7 + r(i * 7 + 5) * .7), t > .7 ? 7 : 0, t > .4 ? [.42, .38, .48] : [.3, .2, .28], s + i); if (t < .25) { box(px, y + h, pz, .25, 1.6, .25, 0, DARK); } }
  if (w > 12 && d > 12) { const hx = x + (r(90) - .5) * (w - 9), hz = z + (r(91) - .5) * (d - 9); box(hx, y, hz, 5, 3.4, 4, 0, [.34, .2, .26], s); solid(hx, y, hz, 5, 3.4, 4); }
  if (!big && r(93) < .55) { const tx = x + (r(94) - .5) * (w - 7), tz = z + (r(95) - .5) * (d - 7); tanks.push([tx, y, tz, .85 + r(96) * .5, s]); solid(tx, y, tz, 3.6, 8.5, 3.6); }
  if (r(97) < .3) { const mx = x + (r(98) - .5) * w * .6, mz = z + (r(99) - .5) * d * .6, mh = 6 + r(92) * 12; box(mx, y, mz, .28, mh, .28, 0, DARK); box(mx, y + mh * .7, mz, 2.4, .12, .12, 0, DARK); lamps.push([mx, y + mh, mz, 1, .16, .12, .5]); }
}
function rim(x, y, z, w, d, c) { const t = .5, h = .95; box(x, y, z - d / 2 + t / 2, w, h, t, 0, c); box(x, y, z + d / 2 - t / 2, w, h, t, 0, c); box(x - w / 2 + t / 2, y, z, t, h, d - t * 2, 0, c); box(x + w / 2 - t / 2, y, z, t, h, d - t * 2, 0, c); }
function tower(x, z, w, d, h, s) {
  const r = k => hash(s, k, 9), base = PAL[floor(r(1) * PAL.length)], c = jig(base, r(2)), tr = [lerp(c[0], TRIM[0], .5), lerp(c[1], TRIM[1], .5), lerp(c[2], TRIM[2], .5)];
  if (h < 34) { // brownstones and lofts
    const st = r(3) < .55 ? 1 : 4; box(x, 0, z, w, h, d, st, c, s); solid(x, 0, z, w, h, d, 1); box(x, h - 1.3, z, w + 1.1, .8, d + 1.1, 0, tr); box(x, 4.7, z, w + .5, .45, d + .5, 0, tr); rim(x, h, z, w, d, tr); roofKit(x, h, z, w, d, s);
    if (r(4) < .6) { const side = r(5) < .5 ? 1 : -1, fx = x + side * (w / 2 + .7), fz = z + (r(6) - .5) * (d - 7); for (let y = 7.2; y < h - 3; y += 3.6) { box(fx, y, fz, 1.4, .12, 5, 0, DARK); box(fx + side * .66, y + .5, fz, .07, .07, 5, 0, DARK); box(fx + side * .66, y + 1, fz, .07, .07, 5, 0, DARK); box(fx + side * .3, y + .1, fz + ((y / 3.6 | 0) % 2 ? 1 : -1) * 1.2, .5, 3.4, .12, 0, DARK); } }
  } else if (r(3) < .3) { // glass slab with a crown
    const gc = jig([[.12, .16, .3], [.2, .12, .32], [.1, .22, .3], [.26, .13, .24]][floor(r(7) * 4)], r(8)), ph = 9 + r(9) * 8; box(x, 0, z, w, ph, d, 2, c, s); solid(x, 0, z, w, ph, d); const a = w * .86, b = d * .86; box(x, ph, z, a, h - ph, b, 3, gc, s); solid(x, ph, z, a, h - ph, b, 1);
    for (const k of [-1, 1]) if (r(10) < .6) box(x + k * a / 2, ph, z, .5, h - ph + 2, b * .3, 0, [.5, .4, .5]); rim(x, h, z, a, b, [.42, .36, .5]); box(x, h, z, a * .5, 5, b * .5, 0, [.3, .22, .36]); solid(x, h, z, a * .5, 5, b * .5); roofKit(x, h, z, a, b, s, 1);
  } else { // stepped stone towers
    let y = 0, a = w, b = d; const n = h > 110 ? 4 : h > 60 ? 3 : 2, st = r(11) < .65 ? 2 : 1;
    for (let i = 0; i < n; i++) { const top = i === n - 1 ? h : h * [.42, .68, .86][i] * (.9 + r(20 + i) * .2); box(x, y, z, a, top - y, b, st, c, s + i); solid(x, y, z, a, top - y, b, 1); box(x, top - 1.1, z, a + .9, .8, b + .9, 0, tr); rim(x, top, z, a, b, tr); if (i < n - 1) { const na = a * (.68 + r(30 + i) * .14), nb = b * (.68 + r(40 + i) * .14); for (const [k, l] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) if (r(50 + i) < .7) box(x + k * (a / 2 - 1), top, z + l * (b / 2 - 1), 1.3, 2.6, 1.3, 0, tr); y = top; a = na; b = nb; } else { y = top; } }
    if (h > 80) { const e = min(a, b); box(x, y, z, e * .62, 7, e * .62, 2, c, s + 7); solid(x, y, z, e * .62, 7, e * .62); box(x, y + 7, z, e * .4, 6, e * .4, 0, tr); solid(x, y + 7, z, e * .4, 6, e * .4); box(x, y + 13, z, e * .18, 7, e * .18, 0, tr); box(x, y + 20, z, .5, 16 + r(60) * 14, .5, 0, DARK); lamps.push([x, y + 36 + r(60) * 14, z, 1, .2, .15, .8]); for (const k of [-1, 1]) lamps.push([x + k * e * .33, y + 1, z, 1, .55, .25, 1.6]); } else roofKit(x, y, z, a, b, s, 1);
  }
  for (let g = 0, n = dens(x, z) > 95 ? 3 : 1; g < n; g++) if (r(70 + g * 11) < (n > 1 ? .62 : .34) && h > 18) { const r = k => hash(s, k + g * 11, 9), k = floor(r(71) * 4), sx = k < 2 ? .5 : 5 + r(72) * 5, sz = k < 2 ? 5 + r(72) * 5 : .5, sy = (5 + r(73) * 9) * (n > 1 ? 1.35 : 1), py = 7 + r(74) * min(24, h * .4 - 4), e = h < 34 ? 1 : .98; signs.push(1); box(x + (k === 0 ? 1 : k === 1 ? -1 : 0) * (w / 2 * e + .7), py, z + (k === 2 ? 1 : k === 3 ? -1 : 0) * (d / 2 * e + .7), sx, sy, sz, 6, [r(75), r(76), r(77)], s); }
}
const dens = (x, z) => 24 + 175 * exp(-(((x + 60) / 330) ** 2) - ((z - 690) / 300) ** 2) + 165 * exp(-(((x - 60) / 300) ** 2) - ((z + 480) / 300) ** 2) + 40 * exp(-((x / 500) ** 2) - ((z - 200) / 500) ** 2);
function lots(x0, z0, x1, z1, s, lvl) {
  const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, D = dens(cx, cz), goal = D > 120 ? 36 : D > 60 ? 28 : 21;
  if (lvl < 5 && max(w, d) > goal * 1.35) { const k = .4 + hash(s, 1) * .2; if (w > d) { lots(x0, z0, x0 + w * k, z1, s * 2 + 1, lvl + 1); lots(x0 + w * k, z0, x1, z1, s * 2 + 2, lvl + 1); } else { lots(x0, z0, x1, z0 + d * k, s * 2 + 1, lvl + 1); lots(x0, z0 + d * k, x1, z1, s * 2 + 2, lvl + 1); } return; }
  const r = hash(s, 2, 3), h = max(10, D * (.32 + r * r * 1.15) * (min(w, d) < 14 ? .6 : 1)), g = hash(s, 4) < .5 ? .15 : .9; tower(cx, cz, w - g, d - g, h > 34 && h < 40 ? 41 : h, s);
}
export function buildCity(scene, q, more) {
  for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
    const x0 = X0 + i * PX + AV / 2, x1 = x0 + PX - AV, z0 = Z0 + j * PZ + ST / 2, z1 = z0 + PZ - ST, s = i * 997 + j * 31 + 11;
    if (inPark(i, j)) continue;
    const plaza = hash(i, j, 77) < .06; if (plaza) { for (let k = 0; k < 9; k++) trees.push([lerp(x0 + 8, x1 - 8, hash(s, k, 1)), 0, lerp(z0 + 8, z1 - 8, hash(s, k, 2)), .9 + hash(s, k, 3) * .5, hash(s, k, 4)]); box((x0 + x1) / 2, 0, (z0 + z1) / 2, 12, 1, 12, 0, TRIM); solid((x0 + x1) / 2, 0, (z0 + z1) / 2, 12, 1, 12); box((x0 + x1) / 2, 1, (z0 + z1) / 2, 2, 11, 2, 0, TRIM); solid((x0 + x1) / 2, 1, (z0 + z1) / 2, 2, 11, 2); }
    else if (i === 7 && j === 8) lantern((x0 + x1) / 2, (z0 + z1) / 2); else lots(x0 + 4, z0 + 4, x1 - 4, z1 - 4, s, 0);
    for (let k = 0; k < 4; k++) { const z = lerp(z0 + 6, z1 - 6, k / 3); for (const e of [x0 + 1.2, x1 - 1.2]) if (k % 2 === 0) lamps.push([e, 6.2, z, 1, .62, .3, 1]); else if (hash(s, k, e | 0) < .8) trees.push([e + .6 * Math.sign(x0 - e + 30), 0, z, .62 + hash(s, k, 8) * .35, hash(s, k, 9)]); }
  }
  const px0 = X0 + PARK[0] * PX + 14, px1 = X0 + (PARK[1] + 1) * PX - 14, pz0 = Z0 + PARK[2] * PZ + 10, pz1 = Z0 + (PARK[3] + 1) * PZ - 10;
  for (let k = 0; k < 620; k++) { const x = lerp(px0, px1, hash(k, 1, 6)), z = lerp(pz0, pz1, hash(k, 2, 6)); if (hypot((x - 0) / 74, (z - (pz0 + pz1) / 2) / 110) < 1.12 || abs(x) < 4) continue; trees.push([x, 0, z, .9 + hash(k, 3, 6) * .9, hash(k, 4, 6)]); }
  bridge(-1); bridge(1);
  // Far shores: cheap silhouettes that give the horizon depth
  far = true; for (let k = 0; k < (q ? 1500 : 800); k++) { const sd = k % 2 ? 1 : -1, x = sd * (1500 + hash(k, 1, 8) ** 1.5 * 1500), z = (hash(k, 2, 8) - .5) * 4600, n = hash(floor(z / 230), sd, 4), h = 14 + hash(k, 3, 8) ** 2 * (60 + 260 * n * n), w = 18 + hash(k, 4, 8) * 34; box(x, -3, z, w, h, w * (.6 + hash(k, 5, 8) * .8), h > 60 ? 2 : 1, jig(PAL[k % PAL.length], hash(k, 6, 8)), k); }
  for (let k = 0; k < (q ? 420 : 220); k++) { const sd = -1, z = sd * (1750 + hash(k, 1, 18) * 1300), x = (hash(k, 2, 18) - .5) * 5200, h = 16 + hash(k, 3, 18) ** 2 * (60 + 230 * hash(floor(x / 260), sd, 14) ** 2), w = 20 + hash(k, 4, 18) * 36; box(x, -3, z, w, h, w, h > 60 ? 2 : 1, jig(PAL[k % PAL.length], hash(k, 6, 18)), k); } far = false;
  more?.({ box, solid, lamps }); bake(); facades(scene); ground(scene); props(scene, q); return { lamps, trees };
}
function lantern(x, z) { // the landmark in the middle: a stepped tower with a burning glass crown
  const c = [.38, .2, .3], g = [.72, .5, .34]; let y = 0; for (const [w, h] of [[58, 40], [46, 60], [36, 70], [26, 60]]) { box(x, y, z, w, h, w * .8, 2, c, 5); solid(x, y, z, w, h, w * .8, 1); box(x, y + h - 1.4, z, w + 1.2, 1.4, w * .8 + 1.2, 0, g); rim(x, y + h, z, w, w * .8, g); for (const a of [-1, 1]) for (const b of [-1, 1]) box(x + a * (w / 2 - 1.5), y + h, z + b * (w * .4 - 1.5), 2.2, 5, 2.2, 0, g); y += h; }
  box(x, y, z, 17, 3, 17, 0, g); solid(x, y, z, 17, 3, 17); for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) if (a || b) box(x + a * 7, y + 3, z + b * 7, 1, 13, 1, 0, g); box(x, y + 3.4, z, 9.5, 12, 9.5, 8, [1, .6, .25], 5); solid(x, y + 3, z, 15, 13, 15); box(x, y + 16, z, 18, 2, 18, 0, g); solid(x, y + 16, z, 18, 2, 18, 1); box(x, y + 18, z, 7, 7, 7, 0, g); solid(x, y + 18, z, 7, 7, 7); box(x, y + 25, z, 1.2, 34, 1.2, 0, DARK); lamps.push([x, y + 59, z, 1, .3, .2, 2]); for (const a of [-1, 1]) for (const b of [-1, 1]) lamps.push([x + a * 7, y + 9, z + b * 7, 1, .6, .25, 4]);
}
function bridge(sd) {
  const z = Z0 + (sd < 0 ? 9 : 22) * PZ, x0 = sd * (NX * PX / 2 - 40), x1 = sd * 1540, L = abs(x1 - x0), cx = (x0 + x1) / 2, c = [.36, .2, .3], y = 16; box(cx, y - 2, z, L, 2, 20, 0, c); solid(cx, y - 2, z, L, 2, 20, 1); for (const e of [-1, 1]) { box(cx, y, z + e * 9.7, L, 1.1, .4, 0, TRIM); }
  const T = [.27, .73].map(k => lerp(x0, x1, k)); for (const t of T) { for (const e of [-1, 1]) { box(t, WATER, z + e * 9.5, 9, 92, 5, 2, c, 3); solid(t, WATER, z + e * 9.5, 9, 92, 5, 1); } for (const h of [52, 80]) { box(t, h, z, 7, 6, 16, 0, TRIM); solid(t, h, z, 7, 6, 16, 1); } lamps.push([t, 90, z, 1, .3, .2, 1.6]); }
  const at = x => { const [a, b] = T, k = (x - a) / (b - a); return k < 0 ? lerp(86, y + 2, min(1, -k / .58)) : k > 1 ? lerp(86, y + 2, min(1, (k - 1) / .58)) : y + 6 + 64 * (2 * k - 1) ** 2; };
  for (let i = 0; i < 96; i++) { const a = lerp(x0, x1, i / 96), b = lerp(x0, x1, (i + 1) / 96), ya = at(a), yb = at(b); for (const e of [-1, 1]) { box((a + b) / 2, min(ya, yb) - .3, z + e * 9.6, abs(b - a), abs(yb - ya) + .6, .5, 9, TRIM, 0, (yb - ya) * Math.sign(b - a)); box(a, y, z + e * 9.6, .16, max(.1, ya - y), .16, 0, TRIM); } if (i % 8 === 4) for (const e of [-1, 1]) lamps.push([a, y + 5, z + e * 9.4, 1, .62, .3, 1]); }
}
// Height, sunlight reach and surrounding height for every two metres of ground
export let HM; const MW = 1024, MH = 1152, CE = 2;
function bake() {
  const H = new Float32Array(MW * MH), S = new Float32Array(MW * MH), t = SUN.y / hypot(SUN.x, SUN.z), l = hypot(SUN.x, SUN.z), dx = SUN.x / l, dz = SUN.z / l, step = CE / abs(dz) * t, ox = dx / abs(dz);
  for (const b of boxes) { const i0 = max(0, floor((b.x0 + 1024) / CE)), i1 = min(MW, Math.ceil((b.x1 + 1024) / CE)), j0 = max(0, floor((b.z0 + 1152) / CE)), j1 = min(MH, Math.ceil((b.z1 + 1152) / CE)); for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const k = j * MW + i; if (b.y1 > H[k]) H[k] = b.y1; } }
  for (let j = 1; j < MH; j++) for (let i = 0; i < MW; i++) { const x = clamp(i + ox, 0, MW - 1.001), a = floor(x), f = x - a, k = (j - 1) * MW + a, u = max(H[k], S[k]), v = max(H[k + 1], S[k + 1]); S[j * MW + i] = max(0, lerp(u, v, f) - step); }
  let A = H.slice(), B = new Float32Array(MW * MH); const R = 14; for (let p = 0; p < 2; p++) { for (let j = 0; j < MH; j++) { let s = 0; const o = j * MW; for (let i = -R; i < MW; i++) { s += i + R < MW ? A[o + i + R] : 0; if (i - R - 1 >= 0) s -= A[o + i - R - 1]; if (i >= 0) B[o + i] = s / (2 * R + 1); } } for (let i = 0; i < MW; i++) { let s = 0; for (let j = -R; j < MH; j++) { s += j + R < MH ? B[(j + R) * MW + i] : 0; if (j - R - 1 >= 0) s -= B[(j - R - 1) * MW + i]; if (j >= 0) A[j * MW + i] = s / (2 * R + 1); } } }
  const d = new Uint16Array(MW * MH * 4), h = THREE.DataUtils.toHalfFloat; for (let i = 0; i < MW * MH; i++) { d[i * 4] = h(H[i]); d[i * 4 + 1] = h(S[i]); d[i * 4 + 2] = h(A[i]); d[i * 4 + 3] = 15360; }
  const x = new THREE.DataTexture(d, MW, MH, THREE.RGBAFormat, THREE.HalfFloatType); x.magFilter = x.minFilter = THREE.LinearFilter; x.needsUpdate = true; U.smap.value = x; HM = H;
}
function facades(scene) {
  const g0 = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), idx = [...g0.index.array].filter((_, i) => floor(i / 6) !== 3); // no undersides
  const m = mat({ vertexShader: `attribute vec4 a0,a1,a2;varying vec3 P,L,Nn;flat varying vec4 A,B,C;void main(){vec3 s=a1.xyz;L=vec3(position.x*s.x,position.y*s.y,position.z*s.z);P=L+a0.xyz;if(a0.w>8.5)P.y=a0.y+(position.y*.5)+(position.x*sign(a2.w)+.5)*max(0.,s.y-.6);Nn=normal;A=a0;B=a1;C=a2;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`,
    fragmentShader: `varying vec3 P,L,Nn;flat varying vec4 A,B,C;
    float bx(vec2 f,vec2 a,vec2 b,vec2 w){vec2 q=smoothstep(a-w,a+w,f)*(1.-smoothstep(b-w,b+w,f));return q.x*q.y;}
    void main(){vec3 N=normalize(Nn);float st=floor(A.w+.5),sd=B.w;bool side=abs(N.y)<.5;float dist=length(P-cameraPosition);vec3 V=(P-cameraPosition)/dist;
     float W=abs(N.x)>.5?B.z:B.x,u=abs(N.x)>.5?L.z:L.x;vec2 q=side?vec2(u+sd*3.7,P.y):P.xz;vec4 br=texture2D(brush,q.yx/vec2(26.,17.)),bf=texture2D(brush,q/vec2(6.,7.5)+.3);float b=br.r*.65+bf.r*.35;
     vec3 alb=C.rgb*(.62+.55*b+.22*bf.b)*mix(vec3(.93,.9,1.12),vec3(1.1,1.,.86),br.g),em=vec3(0.);float win=0.,top=B.y-L.y;float ref=0.;vec3 NN=N;
     if(st>5.5&&st<6.5){ // signs: flat painted shapes, never real words
       vec3 h=C.rgb;vec3 c1=h.r<.34?vec3(1.,.16,.36):h.r<.67?vec3(.1,.85,.9):vec3(1.,.6,.14),c2=h.g<.5?vec3(1.,.86,.6):vec3(.7,.25,1.);
       if(side&&W>2.){vec2 f=vec2(u/W+.5,L.y/B.y),o=abs(f-.5);float fr=1.-step(max(o.x*W,o.y*B.y)+.0,0.)-0.;float ed=min((.5-o.x)*W,(.5-o.y)*B.y);vec2 p=(f-vec2(.5,.62))*vec2(W,B.y)/min(W,B.y);p+=vec2(sin(time*.7+sd)*.06,cos(time*.9+sd)*.04);float sh=h.b<.33?abs(length(p)-.24)-.05:h.b<.66?max(abs(p.x)*.9+p.y*.5,-p.y)-.2:min(length(p-vec2(.09,0.)),length(p+vec2(.09,0.)))-.17;float bars=step(f.y,.3)*step(.1,f.y)*step(.12,f.x)*step(f.x,.88)*step(.45,fract(f.y*11.));
        alb=vec3(.05,.04,.1);em=c1*smoothstep(.5,.3,ed)*step(.12,ed)*1.7+mix(c1,c2,.5+.5*sin(time*1.2+sd))*smoothstep(.02,-.01,sh)*1.5+c1*.5*smoothstep(.04,.0,abs(fract(f.y-time*.13+sd)-.5))*step(.12,ed)+c2*bars*(.35+.65*h2(vec2(floor(f.x*W*2.),floor(f.y*11.)+sd)))*1.;}else alb=vec3(.07,.05,.12);
     }else if(st>7.5&&st<8.5){float v=.5+.5*texture2D(brush,vec2(u*.03+time*.02,P.y*.04-time*.05)).g;em=mix(vec3(2.6,.7,.2),vec3(5.,2.8,1.1),v)*(side?.75+.25*step(.12,fract(u/2.4)):1.);
     }else if(st>6.5&&st<7.5){if(!side){em=vec3(1.,.55,.25)*step(.12,fract(L.x*.9))*step(.12,fract(L.z*.9))*.8;}}
     else if(side&&st>.5&&st<4.5){
       vec2 cs=st<1.5?vec2(3.1,3.6):st<2.5?vec2(3.3,3.8):st<3.5?vec2(2.1,3.9):vec2(4.5,4.4);float n=max(1.,floor(W/cs.x)),cw=W/n;vec2 g=vec2((u+W*.5)/cw,P.y/cs.y),id=floor(g),f=fract(g),w=fwidth(g)*.75;float fz=max(w.x,w.y),lod=smoothstep(.3,.85,fz);
       vec2 lo=st<1.5?vec2(.27,.2):st<2.5?vec2(.23,.16):st<3.5?vec2(.05,.09):vec2(.1,.14),hi=st<1.5?vec2(.73,.8):st<2.5?vec2(.77,.86):st<3.5?vec2(.95,.93):vec2(.9,.88);
       win=bx(f,lo,hi,w)*step(1.6,top)*step(4.7,P.y);float r=h2(id+sd*1.7+N.xz*31.),r2=h2(id.yx+sd*.9+7.),lp=st<2.5&&st>1.5?.09:st<3.5&&st>2.5?.05+.4*step(.88,h2(vec2(id.y,sd))):.13;
       lp+=.1*smoothstep(90.,10.,P.y)+M[15].x;float on=step(r,lp);vec2 k=(f-lo)/(hi-lo);
       // stonework: reveals, sills and piers catch the light
       float sill=bx(f,vec2(lo.x-.05,lo.y-.07),vec2(hi.x+.05,lo.y),w)*step(4.7,P.y),head=bx(f,vec2(lo.x-.03,hi.y),vec2(hi.x+.03,hi.y+.05),w);alb*=1.+(.75*sill-.35*head)*(1.-lod);
       if(st>1.5&&st<2.5){float pr=smoothstep(.17-w.x,.17+w.x,abs(f.x-.5)*2.-.62);alb*=mix(.74,1.12,mix(pr,.5,lod));float ln=smoothstep(.05,.0,abs(abs(f.x-.5)-.41));alb*=1.-.4*ln*(1.-lod);alb*=1.+.25*(1.-pr)*step(.5,fract(f.y*8.))*step(f.y,.16)*(1.-lod);}
       if(st<1.5||st>3.5){vec2 bk=vec2(q.x/.62+.5*floor(P.y/.24),P.y/.24);float br2=smoothstep(.0,.12,fract(bk.y))*smoothstep(0.,.08,fract(bk.x));float near=smoothstep(70.,15.,dist);alb*=mix(1.,.72+.28*br2+.24*(h2(floor(bk))-.5),near);}
       // glass: the painted sky, or a lit room with some depth behind it
       vec3 T=abs(N.x)>.5?vec3(0.,0.,1.):vec3(1.,0.,0.);vec3 R=reflect(V,N);R.xz+=(vec2(r,r2)-.5)*.06;float fr=.16+.84*pow(1.-abs(dot(V,N)),3.);vec3 gl=vec3(.018,.018,.06)*(.5+b)+skyBase(normalize(vec3(R.x,abs(R.y)+.02,R.z)))*fr*(.12+.9*smoothstep(.35,.75,bf.r))*.75;
       vec3 pal=M[15].y*(r2<.52?vec3(1.5,.72,.26):r2<.72?vec3(1.45,.4,.5):r2<.87?vec3(.25,.95,1.):vec3(1.2,1.,.72));vec3 room=pal;
       if(dist<170.){float dz=max(abs(dot(V,N)),.12);vec2 sl=vec2(dot(V,T),V.y)/dz;vec2 m=(k-.5)*vec2((hi.x-lo.x)*cw,(hi.y-lo.y)*cs.y),bk2=m+sl*2.2;vec2 hs=vec2(cw*.5,cs.y*.5);vec2 q2=abs(bk2)/hs;float wall=max(q2.x,q2.y);
         float lampd=length(bk2-vec2((r-.1)*2.,.55));room=pal*(.34+.3*smoothstep(1.3,-.8,bk2.y/hs.y))+pal*exp(-lampd*2.2)*1.6;room*=wall>1.?.55:1.;room*=.8+.4*br.r;
         float h3=h2(id+sd+3.);if(h3<.3){vec2 pp=m+sl*.9-vec2((r2-.5)*.7,-.35);float man=min(length(pp-vec2(0.,.52))-.17,max(abs(pp.x)-.3+.22*smoothstep(-.1,.42,pp.y),pp.y-.36));room*=mix(.13,1.,smoothstep(-.01,.03,man));}
         else if(h3<.62){float cu=smoothstep(.62,.5,k.x)*0.+step(.68,abs(k.x-.5)*2.);room=mix(room,pal*vec3(.7,.35,.45)*(.6+.4*sin(k.x*60.)),cu*.8);}else if(h3<.8)room=mix(room,pal*.62*(.85+.15*step(.5,fract(k.y*14.))),step(.55,k.y));}
       float mu=st>3.5?max(1.-smoothstep(.03,.05,abs(fract(k.x*3.)-.5)*-1.+.5),1.-smoothstep(.03,.05,.5-abs(fract(k.y*3.)-.5))):st<2.5?1.-smoothstep(.02,.035,min(abs(k.x-.5),abs(k.y-.56))):0.;mu*=1.-smoothstep(.1,.25,fz);
       gl*=1.-.55*smoothstep(.75,1.,k.y);vec3 wc=mix(gl,room,on);wc=mix(wc,alb*.55,mu*.9);vec3 av=mix(gl,pal*.75,lp*.8);wc=mix(wc,av,lod);float wa=mix(win,(hi.x-lo.x)*(hi.y-lo.y)*step(1.6,top)*step(4.7,P.y),lod);em=wc*wa;win=wa;
       if(dist>220.){float tw=step(.982,h2(id*1.3+sd))*step(4.7,P.y);em+=pal*tw*.8;}
       if(P.y<4.7&&A.y<1.){ // shopfronts
        float sw=6.4,s0=floor((u+W*.5)/sw),sf=fract((u+W*.5)/sw);float sr=h2(vec2(s0,sd*1.3)),pn=step(.05,sf)*step(sf,.95)*step(.55,P.y)*step(P.y,3.3)*step(.06,fract(sf*4.)),aw=step(3.3,P.y)*step(P.y,4.25)*step(.03,sf)*step(sf,.97);
        vec3 sc=sr<.35?vec3(1.5,.68,.26):sr<.55?vec3(.2,.85,.85):sr<.72?vec3(1.3,.32,.5):vec3(.09,.07,.18);alb*=.5;em=M[15].y*sc*pn*(.45+.5*bf.r+.4*smoothstep(3.,.8,P.y));win=pn;vec3 ac=sr<.3?vec3(.55,.1,.13):sr<.6?vec3(.1,.33,.35):vec3(.6,.36,.12);alb=mix(alb,ac*(.7+.6*step(.5,fract(sf*8.)))*1.3,aw);em+=sc*aw*step(.72,h2(vec2(floor(sf*22.),sd+s0)))*step(3.5,P.y)*step(P.y,3.95)*.9;}
     }else if(!side&&st>.5&&st<4.5){alb=mix(vec3(.25,.15,.23),C.rgb,.28)*(.65+.6*b);alb*=.9+.14*step(.5,fract(P.z/1.7));float pt=smoothstep(.62,.7,texture2D(brush,P.xz/60.).g);alb=mix(alb,vec3(.34,.27,.4),pt*.6);}
     float LL;vec3 c=lit(alb,NN,P,b,LL)*(1.-win)+em;
     if(st>1.5&&st<3.5&&win>0.)c+=M[6]*.92*pow(max(dot(reflect(V,N),sun),0.),60.)*win*.8;
     // painted highlight along every outer edge
     float e=side?min(top,W*.5-abs(u)):min(B.x*.5-abs(L.x),B.z*.5-abs(L.z));float px=fwidth(e)+1e-4,ew=min(.13+.0009*dist,.2*min(W,B.y));float ed=(1.-smoothstep(ew,ew+px*1.5,e))*smoothstep(1100.,500.,dist);
     vec3 ec=mix(M[8]*1.5,M[6]*.93,clamp(LL*1.6+(side?0.:.12),0.,1.))*(.55+.7*bf.b);if(st<5.5||st>8.5)c=mix(c,ec*(.45+.9*dot(C.rgb,vec3(.33))),ed*(side?.62:.8));
     gl_FragColor=vec4(haze(c,P),1.);}` });
  for (const a of chunks.values()) { const n = a.length / 12, g = new THREE.InstancedBufferGeometry(); g.setIndex(idx); for (const k of ['position', 'normal']) g.setAttribute(k, g0.attributes[k]); const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(a), 12); g.setAttribute('a0', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('a1', new THREE.InterleavedBufferAttribute(ib, 4, 4)); g.setAttribute('a2', new THREE.InterleavedBufferAttribute(ib, 4, 8)); g.instanceCount = n; const bb = new THREE.Box3(); for (let i = 0; i < a.length; i += 12) { bb.expandByPoint(new THREE.Vector3(a[i] - a[i + 4] / 2, a[i + 1], a[i + 2] - a[i + 6] / 2)); bb.expandByPoint(new THREE.Vector3(a[i] + a[i + 4] / 2, a[i + 1] + a[i + 5], a[i + 2] + a[i + 6] / 2)); } g.boundingSphere = bb.getBoundingSphere(new THREE.Sphere()); g.boundingBox = bb; const o = new THREE.Mesh(g, m); scene.add(o); }
}
function ground(scene) {
  const hx = NX * PX / 2 + 14, hz = NZ * PZ / 2 + 14, g = new THREE.BoxGeometry(hx * 2, 6, hz * 2).translate(0, -3, 0);
  const v = 'varying vec3 P,Nn;void main(){vec4 p=modelMatrix*vec4(position,1.);P=p.xyz;Nn=normal;gl_Position=projectionMatrix*viewMatrix*p;}';
  scene.add(new THREE.Mesh(g, mat({ vertexShader: v, fragmentShader: `varying vec3 P,Nn;
   float bar(float x,float w){float a=fwidth(x);return 1.-smoothstep(w-a,w+a,abs(x));}
   void main(){vec3 N=normalize(Nn);vec4 br=texture2D(brush,P.xz/19.),bf=texture2D(brush,P.zx/5.3);float b=br.r*.6+bf.r*.4,dist=length(P-cameraPosition);
    vec2 o=P.xz-vec2(${X0.toFixed(1)},${Z0.toFixed(1)}),pt=vec2(${PX}.,${PZ}.),a=abs(mod(o+pt*.5,pt)-pt*.5);float ra=${AV / 2}.-a.x,rs=${ST / 2}.-a.y;vec2 I=floor(o/pt);
    bool park=I.x>=${PARK[0]}.&&I.x<=${PARK[1]}.&&I.y>=${PARK[2]}.&&I.y<=${PARK[3]}.;vec2 pe=min(o-vec2(${PARK[0] * PX + AV / 2}.,${PARK[2] * PZ + ST / 2}.),vec2(${(PARK[1] + 1) * PX - AV / 2}.,${(PARK[3] + 1) * PZ - ST / 2}.)-o);park=min(pe.x,pe.y)>0.;
    vec3 c,em=vec3(0.);float road=max(ra,rs);bool out_=abs(P.x)>${(NX * PX / 2).toFixed(1)}+12.||abs(P.z)>${(NZ * PZ / 2).toFixed(1)}+8.;
    if(park){float n=br.g+(bf.b-.5)*.3;c=mix(vec3(.10,.18,.12),vec3(.34,.24,.09),smoothstep(.3,.75,n));c=mix(c,vec3(.75,.28,.08),step(.8,texture2D(brush,P.xz/3.1).b)*.6);vec2 pc=P.xz-vec2(0.,${(Z0 + (PARK[2] + PARK[3] + 1) / 2 * PZ).toFixed(1)});float pond=length(pc/vec2(70.,104.))+(br.g-.5)*.1;float path=min(abs(pond-1.13)*80.,min(abs(P.x+sin(P.z*.03)*2.),min(pe.x,pe.y)-1.));c=mix(vec3(.5,.36,.33),c,smoothstep(2.2,2.8,path));
      if(pond<1.){vec3 V=normalize(P-cameraPosition);vec2 rp=(texture2D(brush,P.xz/vec2(30.,11.)+time*.008).rg-.5)*.22;vec3 R=reflect(V,normalize(vec3(rp.x,1.,rp.y)));em=skyBase(R)*(.75)+M[6]*.9*pow(max(dot(R,sun),0.),90.);c=vec3(.01);}}
    else if(road<0.){float cu=smoothstep(.45,.3,-road);vec2 t=abs(fract(P.xz/2.4)-.5);c=vec3(.40,.31,.42)*(.72+.5*b)*(1.-.28*smoothstep(.47,.49,max(t.x,t.y))*smoothstep(120.,30.,dist));c=mix(c,vec3(.75,.6,.6),cu*.7);}
    else{c=vec3(.115,.10,.175)*(.65+.75*b);c*=1.-.35*smoothstep(.62,.7,texture2D(brush,P.xz/37.).g);bool x=ra>0.&&rs>0.;float ln=0.;
      if(!x){if(ra>0.){float al=mod(o.y,pt.y);float z=min(al,pt.y-al)-${ST / 2}.;float cw=step(1.2,z)*step(z,4.6);ln=cw*step(.5,fract(o.x/1.25))*.9;ln=max(ln,(1.-cw)*bar(a.x,.1)*0.+(1.-cw)*step(5.4,z)*(bar(a.x-.28,.09)+max(bar(a.x-4.,.08),bar(a.x-8.,.08))*step(.5,fract(o.y/6.))));}
       else{float al=mod(o.x,pt.x);float z=min(al,pt.x-al)-${AV / 2}.;float cw=step(1.2,z)*step(z,4.6);ln=cw*step(.5,fract(o.y/1.25))*.9;ln=max(ln,(1.-cw)*step(5.4,z)*bar(a.y,.08)*step(.5,fract(o.x/6.)));}}
      c=mix(c,vec3(.78,.62,.58)*(.6+.6*bf.b),min(ln,1.)*.8);}
    // pools of lamplight, two rows on every avenue
    float lz=mod(o.y,pt.y);float z0=${ST / 2}.+6.,zs=${PZ - ST - 12}.;float d1=min(abs(lz-z0),abs(lz-(z0+zs*.6667)));float dl=length(vec2(a.x-13.2,d1));if(!park)em+=(c*2.+.02)*vec3(1.5,.72,.3)*exp(-dl*dl/34.)*.8*M[15].y;
    if(N.y<.5)c=vec3(.22,.15,.24)*(.6+.7*b);
    float L;c=lit(c,N,P,b,L)+em;gl_FragColor=vec4(haze(c,P),1.);}` })));
  const w = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000).rotateX(-PI / 2).translate(0, WATER, 0), mat({ vertexShader: v, fragmentShader: `varying vec3 P,Nn;void main(){vec3 V=P-cameraPosition;float d=length(V);V/=d;float k=1./(1.+d*.004);vec4 a=texture2D(brush,P.xz/vec2(64.,23.)+time*vec2(.006,.011)),b=texture2D(brush,P.zx/vec2(17.,41.)-time*vec2(.009,.005));vec2 w=((a.rg-.5)*.34+(b.br-.5)*.26)*(.35+.65*k);vec3 N=normalize(vec3(w.x*.7,1.,w.y));vec3 R=reflect(V,N);R.y=abs(R.y);float f=.1+.9*pow(1.-max(dot(-V,N),0.),4.);vec3 c=mix(vec3(.03,.035,.13),skyBase(R)*.75,f);c*=1.+(.45*a.r-.22)*k;
    float g=max(dot(normalize(R.xz),normalize(sun.xz)),0.);float gl=pow(g,26.)*smoothstep(.52,.62,b.r+(a.b-.5)*.4)*smoothstep(.7,.0,R.y);c+=M[6]*gl*.9;bool land=abs(P.x)>1440.+40.*sin(P.z*.004)||P.z<-1720.;if(land)c=vec3(.07,.045,.13);gl_FragColor=vec4(haze(c,P),1.);}` })); scene.add(w);
}
export const chunked = (list, f) => { const m = new Map(); for (const o of list) { const k = floor(o[0] / CH) + ',' + floor(o[2] / CH); (m.get(k) || m.set(k, []).get(k)).push(o); } for (const l of m.values()) f(l); };
function props(scene, q) {
  // Trees: a cloud of leaf dabs round a crooked trunk
  const leaf = []; const Nl = q ? 54 : 26; for (let i = 0; i < Nl; i++) { const p = new THREE.PlaneGeometry(1, 1), a = hash(i, 1, 3) * 6.28, e = Math.acos(1 - 1.7 * hash(i, 2, 3)), r = .55 + .45 * hash(i, 3, 3), s = 1.5 + hash(i, 4, 3) * 1.3; const n = new THREE.Vector3(sin(e) * cos(a), cos(e), sin(e) * sin(a)); p.scale(s, s, s); p.rotateZ(hash(i, 5, 3) * 6.28); p.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n.clone().add(new THREE.Vector3(hash(i, 6, 3) - .5, hash(i, 7, 3) - .3, hash(i, 8, 3) - .5)).normalize())); p.translate(n.x * 2.3 * r, 5.6 + n.y * 1.9 * r, n.z * 2.3 * r); const N = p.attributes.normal; for (let k = 0; k < 4; k++) N.setXYZ(k, n.x, n.y * .8 + .3, n.z); p.setAttribute('kk', new THREE.Float32BufferAttribute(new Array(4).fill(1 + hash(i, 9, 3)), 1)); leaf.push(p); }
  const tr = new THREE.CylinderGeometry(.13, .24, 4.6, 6).translate(0, 2.3, 0); tr.setAttribute('kk', new THREE.Float32BufferAttribute(new Array(tr.attributes.position.count).fill(0), 1)); const tg = mergeGeometries([tr, ...leaf]);
  const tm = mat({ side: THREE.DoubleSide, vertexShader: 'attribute vec4 t0;attribute float kk,t1;varying vec3 P,Nn;varying vec2 q;varying float K,S;uniform float time;void main(){q=uv;K=kk;S=t1;vec3 p=position*t0.w;p.xz+=step(.5,kk)*vec2(sin(time*1.3+t0.x+position.y),cos(time*1.1+t0.z+position.x))*.09;P=p+t0.xyz;Nn=normal;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}', fragmentShader: `varying vec3 P,Nn;varying vec2 q;varying float K,S;void main(){vec3 N=normalize(Nn);vec4 b=texture2D(brush,q*.32+K*3.1);vec3 c;if(K<.5)c=vec3(.16,.09,.12)*(.6+.8*b.b);else{vec2 a=q-.5;float r=length(a);vec4 l=texture2D(brush,q*.55+K*1.7);if(r>.5||l.b*.62+l.r*.5<.38+r*.72)discard;float h=S;c=h<.34?vec3(.80,.30,.05):h<.6?vec3(.86,.48,.08):h<.8?vec3(.62,.11,.09):vec3(.42,.36,.10);c*=.5+.95*l.r;c*=.66+.5*smoothstep(3.,8.,P.y);}
    float L;vec3 o=lit(c,N,P,b.r,L);if(K>.5)o+=c*M[6]*.46*pow(max(dot(normalize(P-cameraPosition),sun),0.),4.)*.5;gl_FragColor=vec4(haze(o,P),1.);}` });
  const inst = (g0, list, attrs, m, pad) => chunked(list, l => { const g = new THREE.InstancedBufferGeometry(); g.index = g0.index; for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]); for (const [n, sz, f] of attrs) g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(l.flatMap(f)), sz)); g.instanceCount = l.length; const bb = new THREE.Box3(); for (const o of l) bb.expandByPoint(new THREE.Vector3(o[0], o[1], o[2])); bb.expandByScalar(pad); g.boundingSphere = bb.getBoundingSphere(new THREE.Sphere()); scene.add(new THREE.Mesh(g, m)); });
  inst(tg, trees, [['t0', 4, o => [o[0], o[1], o[2], o[3]]], ['t1', 1, o => [o[4]]]], tm, 12);
  // Water tanks
  const K = (g, v) => { g = g.index ? g.toNonIndexed() : g; g.setAttribute('kk', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count).fill(v), 1)); return g; }, tank = mergeGeometries([K(new THREE.CylinderGeometry(1.75, 1.9, 4, 14).translate(0, 5, 0), 1), K(new THREE.ConeGeometry(2.1, 1.5, 14).translate(0, 7.7, 0), 2), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => K(new THREE.BoxGeometry(.22, 3.2, .22).translate(a * 1.2, 1.5, b * 1.2), 0)), K(new THREE.BoxGeometry(3.2, .25, 3.2).translate(0, 2.95, 0), 0)]);
  inst(tank, tanks, [['t0', 4, o => [o[0], o[1], o[2], o[3]]]], mat({ vertexShader: 'attribute vec4 t0;attribute float kk;varying vec3 P,Nn,Lp;varying float K;void main(){K=kk;Lp=position;P=position*t0.w+t0.xyz;Nn=normal;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}', fragmentShader: `varying vec3 P,Nn,Lp;varying float K;void main(){float a=atan(Lp.x,Lp.z);vec4 b=texture2D(brush,vec2(a*1.2,Lp.y*.14));vec3 c=K<.5?vec3(.16,.11,.18):K<1.5?vec3(.47,.23,.13)*(.6+.8*b.r)*(1.-.45*step(.88,fract(a*4.8)))*(1.-.5*step(.86,fract(Lp.y*.9))):vec3(.25,.33,.42)*(.7+.6*b.r);float L;vec3 N=normalize(Nn);vec3 o=lit(c,N,P,b.r,L);o+=vec3(1.6,.6,.35)*pow(1.-abs(dot(N,normalize(P-cameraPosition))),4.)*.3;gl_FragColor=vec4(haze(o,P),1.);}` }), 10);
  // Lamp posts, and one glow for every light in the city
  const post = mergeGeometries([new THREE.CylinderGeometry(.07, .12, 6, 6).translate(0, -3.2, 0), new THREE.BoxGeometry(.7, .3, .7).translate(0, -.1, 0)]), pl = lamps.filter(l => l[1] === 6.2);
  inst(post, pl, [['t0', 3, o => [o[0], o[1], o[2]]]], mat({ vertexShader: 'attribute vec3 t0;varying vec3 P,Nn;void main(){P=position+t0;Nn=normal;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}', fragmentShader: 'varying vec3 P,Nn;void main(){float L;vec3 c=P.y>5.9?vec3(3.6,2.,.9):lit(vec3(.09,.08,.14),normalize(Nn),P,.5,L);gl_FragColor=vec4(haze(c,P),1.);}' }), 8);
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(lamps.flatMap(l => [l[0], l[1], l[2]]), 3)); pg.setAttribute('cc', new THREE.Float32BufferAttribute(lamps.flatMap(l => [l[3], l[4], l[5], l[6]]), 4)); const pts = new THREE.Points(pg, mat({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { vh: vh }, vertexShader: 'attribute vec4 cc;varying vec4 C;varying float D;uniform float vh;void main(){C=cc;vec4 p=modelViewMatrix*vec4(position,1.);D=-p.z;gl_Position=projectionMatrix*p;gl_PointSize=clamp(vh*(1.6+cc.w*1.8)/D,2.,vh*.4);}', fragmentShader: 'varying vec4 C;varying float D;void main(){float r=length(gl_PointCoord-.5)*2.;float a=pow(max(1.-r,0.),2.6);gl_FragColor=vec4(C.rgb*a*C.w*.85*M[15].y*exp(-D/1400.)*smoothstep(1.,6.,D),1.);}' })); pts.frustumCulled = false; scene.add(pts);
  // Traffic runs in the vertex shader, so a thousand cars cost the game nothing
  const cab = new THREE.BoxGeometry(1.7, .58, 2.7).translate(0, 1.27, .2); { const p = cab.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 1.3) p.setXYZ(i, p.getX(i) * .82, p.getY(i), .2 + (p.getZ(i) - .2) * .62); cab.computeVertexNormals(); }
  const hood = new THREE.BoxGeometry(1.9, .3, 4.5).translate(0, .87, 0); { const p = hood.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > .9) p.setXYZ(i, p.getX(i) * .92, p.getY(i) - (abs(p.getZ(i)) > 1 ? .06 : 0), p.getZ(i) * .95); hood.computeVertexNormals(); }
  const cg = mergeGeometries([K(cab, 1), K(hood, 0), ...[[1.92, .4, 4.52, .55, 0, 0], [.42, .17, .08, .78, -2.27, 2, -.66], [.42, .17, .08, .78, -2.27, 2, .66], [.5, .14, .08, .82, 2.27, 3, -.62], [.5, .14, .08, .82, 2.27, 3, .62], [1.8, .2, 4.3, .3, 0, 4], [.55, .16, .3, 1.63, .2, 5]].map(([w, h, d, y, z, k, x = 0]) => K(new THREE.BoxGeometry(w, h, d).translate(x, y, z), k)), ...[[-.86, -1.42], [.86, -1.42], [-.86, 1.42], [.86, 1.42]].map(([x, z]) => K(new THREE.CylinderGeometry(.35, .35, .24, 12).rotateZ(PI / 2).translate(x, .35, z), 4))]), n = q ? 1100 : 500, c0 = [], c1 = [];
  for (let i = 0; i < n; i++) { const r = k => hash(i, k, 21), av = r(1) < .72, dir = r(2) < .5 ? 1 : -1; let line = av ? X0 + floor(r(3) * (NX + 1)) * PX : Z0 + floor(r(3) * (NZ + 1)) * PZ; const lane = av ? (r(4) < .5 ? 2.2 : 6) : 3.4; c0.push(line + (av ? 1 : -1) * dir * lane, av ? 0 : 1, dir, r(5)); c1.push(9 + r(6) * 8, r(7)); }
  const g = new THREE.InstancedBufferGeometry(); for (const k in cg.attributes) g.setAttribute(k, cg.attributes[k]); g.setAttribute('t0', new THREE.InstancedBufferAttribute(new Float32Array(c0), 4)); g.setAttribute('t1', new THREE.InstancedBufferAttribute(new Float32Array(c1), 2)); g.instanceCount = n;
  const cars = new THREE.Mesh(g, mat({ vertexShader: `attribute vec4 t0;attribute vec2 t1;attribute float kk;varying vec3 P,Nn;varying float K,S;uniform float time;void main(){K=kk;S=t1.y;float len=t0.y<.5?${(NZ * PZ).toFixed(1)}:${(NX * PX).toFixed(1)};float s=(mod(t0.w*len+time*t1.x,len)-len*.5)*t0.z;vec3 p=position,m=normal;p.z*=-t0.z;p.x*=-t0.z;m.z*=-t0.z;m.x*=-t0.z;if(t0.y<.5)P=vec3(t0.x+p.x,p.y,s+p.z);else{P=vec3(s+p.z,p.y,t0.x+p.x);m=m.zyx;}Nn=m;
     bool pk=P.x>${(X0 + PARK[0] * PX + 13).toFixed(1)}&&P.x<${(X0 + (PARK[1] + 1) * PX - 13).toFixed(1)}&&P.z>${(Z0 + PARK[2] * PZ + 9).toFixed(1)}&&P.z<${(Z0 + (PARK[3] + 1) * PZ - 9).toFixed(1)};gl_Position=pk?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(P,1.);}`,
    fragmentShader: 'varying vec3 P,Nn;varying float K,S;void main(){vec3 c=S<.38?vec3(.95,.5,.07):S<.55?vec3(.5,.1,.13):S<.7?vec3(.12,.3,.36):S<.85?vec3(.55,.5,.58):vec3(.13,.1,.2);vec3 N=normalize(Nn);vec4 b=texture2D(brush,P.yz*.2);float L;vec3 o;if(K<.5)o=lit(c*(.7+.5*b.r),N,P,b.r,L);else if(K<1.5)o=N.y>.7?lit(c,N,P,b.r,L):vec3(.02,.02,.06)+skyBase(reflect(normalize(P-cameraPosition),N))*.32*smoothstep(.3,.6,b.r+.1);else if(K<2.5)o=vec3(4.6,3.5,2.);else if(K<3.5)o=vec3(3.6,.25,.2);else if(K<4.5)o=vec3(.015,.012,.03);else o=S<.38?vec3(3.,2.,.8):lit(c,N,P,b.r,L);gl_FragColor=vec4(haze(o,P),1.);}' })); cars.frustumCulled = false; scene.add(cars);
}
export const vh = { value: 800 };

// ---------- queries ----------
export function near(x, z, f) { const i = gi(x) + HX / 2, j = gi(z) + HZ / 2; if (i < 0 || j < 0 || i >= HX || j >= HZ) return; const l = grid[j * HX + i]; for (let k = 0; k < l.length; k++) f(l[k]); }
let stamp = 0;
export const movers = []; // boxes that move, such as the airship
export function around(x, z, r, f) { stamp++; for (const b of movers) if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1) f(b); for (let i = max(0, gi(x - r) + HX / 2), i1 = min(HX - 1, gi(x + r) + HX / 2); i <= i1; i++) for (let j = max(0, gi(z - r) + HZ / 2), j1 = min(HZ - 1, gi(z + r) + HZ / 2); j <= j1; j++) for (const b of grid[j * HX + i]) if (b.q !== stamp) { b.q = stamp; f(b); } }
export function ray(o, d, L, pad = 0) { // nearest box along a line; returns {t,b,n}
  let best = L, B = null, ax = 0; around(o.x + d.x * L / 2, o.z + d.z * L / 2, max(abs(d.x), abs(d.z)) * L / 2 + 1, b => { let t0 = 0, t1 = best, a = -1; for (let k = 0; k < 3; k++) { const e = 'xyz'[k], p = o[e], v = d[e], lo = b[e + '0'] - pad, hi = b[e + '1'] + pad; if (abs(v) < 1e-9) { if (p < lo || p > hi) return; continue; } let u = (lo - p) / v, w = (hi - p) / v; if (u > w) { const s = u; u = w; w = s; } if (u > t0) { t0 = u; a = k; } if (w < t1) t1 = w; if (t0 > t1) return; } if (a >= 0 && t0 < best) { best = t0; B = b; ax = a; } }); return B ? { t: best, b: B, k: 'xyz'[ax] } : null;
}
export const landHere = (x, z) => abs(x) < NX * PX / 2 + 14 && abs(z) < NZ * PZ / 2 + 14;
export function floorAt(x, y, z, r = .3) { let h = landHere(x, z) ? 0 : earth.land(x, z); around(x, z, r, b => { if (b.y1 <= y + .6 && b.y1 > h && x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) h = b.y1; }); return h; }
