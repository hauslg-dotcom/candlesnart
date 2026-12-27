// The first dream is Coldfall itself, whole and unchanged, running in a frame. build.mjs packs it in as text with a small script that reports the finish.
import { G, S, $ } from './engine.js';
const RUN = ['drop', 'line', 'white', 'gorge', 'show', 'eyes', 'wire', 'dark', 'sky', 'train', 'wolf'];
export default { id: 'cold', name: 'The Mountain', guest: 1, eye: { a: [.52, .80, .96], b: [.08, .26, .52], skin: [.40, .25, .20], slit: 0 }, song: null, bye: 'You made it down', help: '', touch: ['', '', '', ''],
  make(depth, win) {
    const f = document.createElement('iframe'); f.id = 'guest'; f.title = 'Coldfall'; f.allow = 'fullscreen; gamepad; autoplay'; let ok = false, t0 = performance.now(), dead = false; const say = m => f.contentWindow?.postMessage(m, '*'), hear = e => { if (e.source !== f.contentWindow) return; const m = e.data || {}; if (m.blink === 'ready') ok = true; if (m.blink === 'done') win({ t: m.t, line: m.line, hold: 3.2 }); if (m.blink === 'skip') G.skip(); if (m.blink === 'menu') G.menu(); };
    addEventListener('message', hear); if (window.COLDFALL) f.srcdoc = window.COLDFALL; else f.src = 'guest.html'; document.body.prepend(f);
    return { busy: () => !ok && performance.now() - t0 < 25000, go: () => say({ blink: 'go', id: RUN[depth % RUN.length], sens: S.sens, sound: S.sound }), focus: () => f.contentWindow?.focus(), start: () => { if (!ok) { G.skip(); return; } f.focus(); f.contentWindow?.focus(); say({ blink: 'play' }); }, frame: f, dispose() { if (dead) return; dead = true; removeEventListener('message', hear); say({ blink: 'end' }); f.remove(); window.focus(); } };
  } };
