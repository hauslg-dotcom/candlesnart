// Shared helpers and the tiling brushwork every surface is painted with.
import * as THREE from 'three';
export const hash = (a, b = 0, c = 0) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647) ^ 0x5bf03635; h = Math.imul(h ^ h >>> 13, 1274126177); h = Math.imul(h ^ h >>> 16, 2246822519); return ((h ^ h >>> 15) >>> 0) / 4294967296; };
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };

// Tiling brushwork. R: broad strokes, G: soft clouds of tone, B: fine dry bristles
export function brushTexture() {
  const N = 512, layer = (n, len, wid, al, ang, seed) => {
    const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#808080'; g.fillRect(0, 0, N, N); g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const r = k => hash(i, k, seed), x = r(1) * N, y = r(2) * N, L = len * (.4 + r(3)), a = ang + (r(4) - .5) * 1.1, v = r(5) * 255 | 0, w = wid * (.35 + r(6)), dx = Math.cos(a) * L, dy = Math.sin(a) * L, bend = (r(7) - .5) * L * .4;
      g.strokeStyle = `rgba(${v},${v},${v},${al * (.5 + r(8))})`;
      for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { if (x + ox < -L * 1.5 || x + ox > N + L * 1.5 || y + oy < -L * 1.5 || y + oy > N + L * 1.5) continue; for (let k = 0; k < 4; k++) { g.lineWidth = w * (.34 - k * .05); const o = (k - 1.5) * w * .24; g.beginPath(); g.moveTo(x + ox - dy / L * o, y + oy + dx / L * o); g.quadraticCurveTo(x + ox + dx / 2 - bend * dy / L, y + oy + dy / 2 + bend * dx / L + o, x + ox + dx * (1 - k * .05), y + oy + dy + o); g.stroke(); } }
    } return g.getImageData(0, 0, N, N).data;
  };
  const a = layer(2600, 78, 20, .3, .15, 1), c = layer(5200, 34, 5, .3, 1.35, 3), out = new Uint8Array(N * N * 4);
  const vn = (x, y, p, s) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, h = y - j, u = f * f * (3 - 2 * f), v = h * h * (3 - 2 * h), q = (a, b) => hash(((a % p) + p) % p, ((b % p) + p) % p, s); return lerp(lerp(q(i, j), q(i + 1, j), u), lerp(q(i, j + 1), q(i + 1, j + 1), u), v); };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; let v = 0, am = .5, p = 5; for (let o = 0; o < 5; o++) { v += am * vn(x / N * p, y / N * p, p, 40 + o); am *= .5; p *= 2; } out[i] = clamp((a[i] - 128) * 1.35 + 128, 0, 255); out[i + 1] = clamp((v / .97 - .5) * 1.5 + .5) * 255; out[i + 2] = c[i]; out[i + 3] = 255; }
  const t = new THREE.DataTexture(out, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
