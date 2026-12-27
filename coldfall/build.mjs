// Packs index.html + the scripts + Three.js + fonts into one offline file, coldfall.html.
// Usage: npm i --no-save three@0.170.0 esbuild @fontsource/saira-semi-condensed @fontsource/saira-extra-condensed && node build.mjs
// Pass another folder holding node_modules as the first argument if you keep them elsewhere.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), mods = resolve(process.argv[2] || here, 'node_modules');
const { buildSync } = createRequire(join(mods, 'x.js'))('esbuild');
const js = buildSync({ entryPoints: [join(here, 'main.js')], bundle: true, minify: true, format: 'iife', target: 'es2022', write: false, nodePaths: [mods], alias: { 'three/addons': join(mods, 'three/examples/jsm') } }).outputFiles[0].text.replaceAll('</script', '<\\/script');
const font = (pkg, w) => `@font-face{font-family:"${pkg === 'saira-semi-condensed' ? 'Saira Semi Condensed' : 'Saira Extra Condensed'}";font-weight:${w};src:url(data:font/woff2;base64,${readFileSync(join(mods, `@fontsource/${pkg}/files/${pkg}-latin-${w}-normal.woff2`)).toString('base64')}) format("woff2")}`;
const css = [font('saira-semi-condensed', 500), font('saira-semi-condensed', 700), font('saira-extra-condensed', 800)].join('\n');
let html = readFileSync(join(here, 'index.html'), 'utf8');
const swap = (re, to) => { if (!re.test(html)) throw new Error('missing ' + re); html = html.replace(re, () => to); };
swap(/<link rel="stylesheet"[^>]*>\n/, ''); swap(/<script type="importmap">.*?<\/script>\n/s, '');
swap(/<style>/, `<style>\n${css}`); swap(/<script type="module" src="main.js"><\/script>/, `<script>${js}</script>`);
writeFileSync(join(here, 'coldfall.html'), html); console.log('coldfall.html', (html.length / 1024).toFixed(0) + ' KB');
