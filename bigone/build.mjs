// Packs the game, three.js and the fonts into one file: node bigone/build.mjs <folder that has node_modules>
import { readFileSync, writeFileSync } from 'node:fs'; import { createRequire } from 'node:module'; import { dirname, join, resolve } from 'node:path'; import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), mods = join(resolve(process.argv[2] || '.'), 'node_modules'), { buildSync } = createRequire(join(mods, 'x.js'))('esbuild');
const safe = s => s.replaceAll('</script', '<\\/script').replaceAll('<!--', '<\\!--');

const js = buildSync({ entryPoints: [join(here, 'main.js')], bundle: true, minify: true, format: 'iife', target: 'es2022', write: false, nodePaths: [mods], alias: { 'three/addons': join(mods, 'three/examples/jsm') } }).outputFiles[0].text;
const font = (n, pkg, w) => `@font-face{font-family:${n};font-weight:${w};src:url(data:font/woff2;base64,${readFileSync(join(mods, `@fontsource/${pkg}/files/${pkg}-latin-${w}-normal.woff2`)).toString('base64')}) format("woff2")}`;
let html = readFileSync(join(here, 'index.html'), 'utf8'); const swap = (re, to) => { if (!re.test(html)) throw new Error('missing ' + re); html = html.replace(re, () => to); };
swap(/<link rel="stylesheet"[^>]*>\n/, ''); swap(/<script type="importmap">.*?<\/script>\n/s, ''); swap(/<style>/, `<style>\n${[font('Shrikhand', 'shrikhand', 400), font('Figtree', 'figtree', 500), font('Figtree', 'figtree', 700)].join('\n')}`); swap(/<script type="module" src="main.js"><\/script>/, `<script>${safe(js)}</script>`);
writeFileSync(join(here, 'bigone.html'), html); console.log('bigone.html', (html.length / 1024).toFixed(0) + ' KB');
