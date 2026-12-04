#!/usr/bin/env node
// Checks a built user stories page in headless Chrome or Edge, the way a reader uses it, and screenshots it:
//   1. it boots with no script error and shows every story; a story with several screens plays them one after the
//      other on its card, and holds on the first with reduced motion;
//   2. a story opens with its journey first, each screen inside the step where the person sees it; on its first screen the editor draws a stroke, an arrow, a box and a pin with a note, writes a
//      comment, and records a voice note (the browser's fake microphone) while drawing, so the strokes are timed;
//   3. the note is saved, shown on the screen, and its replay draws the strokes in time with the audio;
//   4. the note exports as a PNG, and the story as a standalone HTML file, which boots on its own with the note inside;
//   5. that file's feedback imports back (an updated note wins, a note for an unknown story is skipped);
//   6. extract-feedback.mjs reads it into feedback.md, an audio file and a drawing;
//   7. the canvas: every story and screen on it, the note drawn there; the wheel zooms at the pointer, a drag pans,
//      F fits, a click opens a screen in its story, the camera is kept, a double-click opens the editor, Enter works;
//   8. a note on another view of a screen (phone, when the page has one) keeps its view, and shows only there;
//   9. both ZIP downloads are valid archives (CRC, names) with the expected files, the same feedback files
//      extract-feedback.mjs writes, and a page that boots with every note; the menu really downloads one; the stories
//      as an RDF graph (with and without the notes) are the graphs stories-rdf.mjs writes from the page's file;
//  10. at phone width nothing is wider than the screen (overview, story, canvas).
// No dependencies (Node 22's WebSocket). Usage: node check-stories.mjs <index.html> [outDir] [--browser path] [--size 1440x900]
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args.splice(i, 2)[1] : null; };
const browserArg = opt('--browser'), [W, H] = (opt('--size') || '1440x900').split('x').map(Number);
const [page, outArg] = args;
if (!page || !existsSync(page)) { console.error('Usage: node check-stories.mjs <index.html> [outDir] [--browser path] [--size 1440x900]'); process.exit(2); }
const out = resolve(outArg || join(dirname(resolve(page)), 'check'));
mkdirSync(out, { recursive: true });

function findBrowser() {
  const env = process.env, c = [browserArg, env.CHROME_PATH];
  for (const base of [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA]) if (base) c.push(join(base, 'Google/Chrome/Application/chrome.exe'), join(base, 'Microsoft/Edge/Application/msedge.exe'));
  c.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge');
  return c.find((p) => p && existsSync(p)) || null;
}
const br = findBrowser();
if (!br) { console.error('No Chrome or Edge found: pass --browser or set CHROME_PATH'); process.exit(2); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const prof = mkdtempSync(join(tmpdir(), 'c4-stories-'));
const port = 9500 + Math.floor(Math.random() * 400);
const proc = spawn(br, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--remote-debugging-port=' + port, '--user-data-dir=' + prof,
  '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
let targets;
for (let i = 0; i < 80; i++) { try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (targets.some((t) => t.type === 'page')) break; } catch { /* starting */ } await sleep(150); }
const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('cannot connect to the browser')); });
let seq = 0; const wait = new Map(), problems = [];
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); }
  if (d.method === 'Runtime.exceptionThrown') problems.push('script error: ' + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).split('\n')[0]);
  if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') problems.push('console error: ' + d.params.args.map((a) => a.value || a.description).join(' '));
};
const send = (method, params = {}) => new Promise((r) => { const id = ++seq; wait.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
async function ev(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error((r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text).split('\n')[0] + '\n  in: ' + expr.slice(0, 120));
  return r.result?.result?.value;
}
// polls expr until it is true; an error while the page is still loading (no root element yet) is a "not yet", kept only
// to report if the wait runs out
async function until(expr, ms = 8000) { const t = Date.now(); let last = null; while (Date.now() - t < ms) { try { if (await ev(expr)) return true; } catch (e) { last = e; } await sleep(100); } throw last || new Error('timed out waiting for ' + expr); }
async function shot(name) { const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(out, name), Buffer.from(r.result.data, 'base64')); console.log('  screenshot ' + name); }
const mouse = (type, x, y) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'mouse' });
async function drag(pts, gap = 16) { await mouse('mousePressed', pts[0][0], pts[0][1]); for (const p of pts.slice(1)) { await mouse('mouseMoved', p[0], p[1]); await sleep(gap); } await mouse('mouseReleased', pts.at(-1)[0], pts.at(-1)[1]); }
async function open(file) { await send('Page.navigate', { url: 'about:blank' }); await sleep(100); await send('Page.navigate', { url: pathToFileURL(resolve(file)).href }); await until(`!!document.documentElement && document.documentElement.getAttribute('data-stories') === 'ready' && !!window.storyApp`); await sleep(400); }
let failed = 0;
function check(ok, what) { console.log((ok ? '  ok    ' : '  FAIL  ') + what); if (!ok) failed++; }
const key = async (k, extra = {}) => { await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, text: k.length === 1 ? k : k === 'Enter' ? '\r' : undefined, ...extra }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, ...extra }); };
const center = (sel) => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
const near = (a, b, d = 1.5) => Math.abs(a - b) <= d;

// a ZIP read the strict way: the end record, every central entry, its local header, stored data and its CRC-32
const CRC = new Uint32Array(256).map((_, i) => { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b) => { let r = 0xffffffff; for (const x of b) r = CRC[(r ^ x) & 0xff] ^ (r >>> 8); return (r ^ 0xffffffff) >>> 0; };
function readZip(buf) {
  const e = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (e < 0 || e + 22 > buf.length) throw new Error('no end of central directory record');
  const n = buf.readUInt16LE(e + 10), size = buf.readUInt32LE(e + 12), off = buf.readUInt32LE(e + 16);
  if (off + size !== e) throw new Error('the central directory is not where the end record says');
  const files = []; let p = off;
  for (let i = 0; i < n; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('bad central directory entry ' + i);
    const flags = buf.readUInt16LE(p + 8), method = buf.readUInt16LE(p + 10), crc = buf.readUInt32LE(p + 16), cs = buf.readUInt32LE(p + 20), us = buf.readUInt32LE(p + 24);
    const nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), lo = buf.readUInt32LE(p + 42), name = buf.toString('utf8', p + 46, p + 46 + nl);
    if (buf.readUInt32LE(lo) !== 0x04034b50) throw new Error(name + ': bad local header');
    const lnl = buf.readUInt16LE(lo + 26), lxl = buf.readUInt16LE(lo + 28);
    if (buf.toString('utf8', lo + 30, lo + 30 + lnl) !== name || buf.readUInt32LE(lo + 14) !== crc) throw new Error(name + ': the local header does not match the directory');
    if (method !== 0 || cs !== us) throw new Error(name + ': not stored');
    if (!(flags & 0x800)) throw new Error(name + ': the name is not marked UTF-8');
    const data = buf.subarray(lo + 30 + lnl + lxl, lo + 30 + lnl + lxl + cs);
    if (data.length !== cs || crc32(data) !== crc) throw new Error(name + ': CRC-32 does not match');
    files.push({ name, data }); p += 46 + nl + xl + cl;
  }
  if (p !== e) throw new Error('bytes left between the central directory and its end record');
  return files;
}
const stamp = (md) => md.replace(/extracted \d{4}-\d\d-\d\d \d\d:\d\d UTC/, 'extracted (time) UTC');

try {
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });

  console.log('1. the page');
  await open(page);
  const info = await ev(`({ stories: storyApp.data.stories.length, cards: document.querySelectorAll('.card').length, first: (storyApp.data.stories.find(s => s.screens.length) || {}).id, notes: storyApp.notes().length })`);
  check(info.stories > 0 && info.cards === info.stories, `${info.stories} stories, ${info.cards} cards on the overview`);
  await shot('1-overview.png');
  const reels = await ev(`(() => { const many = storyApp.data.stories.filter(s => s.screens.length > 1); return { many: many.length, ok: many.every(s => { const c = document.querySelector('.card[href="#story=' + encodeURIComponent(s.id) + '"]'); return c && c.querySelectorAll('.reel .fr').length === s.screens.length; }) }; })()`);
  if (reels.many) {
    check(reels.ok, `${reels.many} cards with several screens, each a reel of all of them`);
    const k = async (wait) => { if (wait) await sleep(wait); return ev(`document.querySelector('.reel').dataset.k`); };
    await ev(`document.querySelector('.reel').scrollIntoView({ block: 'center' }); 1`); await sleep(200);
    const k0 = await k(), k1 = await k(1800);
    check(k1 !== k0, `a reel moves on by itself (screen ${+k0 + 1}, then ${+k1 + 1})`);
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
    await open(page); await ev(`document.querySelector('.reel').scrollIntoView({ block: 'center' }); 1`);
    const k2 = await k(200), k3 = await k(1800);
    check(k2 === '0' && k3 === '0', 'with reduced motion it holds on the first screen');
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }, { name: 'prefers-reduced-motion', value: 'no-preference' }] });
  } else console.log('   (no story has several screens: no reel to check)');
  await ev(`indexedDB.deleteDatabase('c4-user-stories'); 1`);   // a clean browser for the rest
  await open(page);
  const before = await ev('storyApp.notes().length');

  console.log('2. a story and the editor');
  const sid = info.first;
  await ev(`location.hash = '#story=${sid}'; 1`); await until(`!!document.querySelector('.statement')`);
  await sleep(300);
  await shot('2-story.png');
  const jr = await ev(`(() => {
    const st = storyApp.data.stories.find(s => s.id === '${sid}'), J = st.journey || [], shots = [...document.querySelectorAll('.shot')], j = document.querySelector('.journey');
    const bad = shots.filter(f => { const sc = st.screens.find(x => x.id === f.dataset.screen), li = f.closest('li[data-step]'), on = sc.step != null && J.some(x => x.n === sc.step); return on ? !li || +li.dataset.step !== sc.step : !!li; }).map(f => f.dataset.screen);
    return { steps: J.length, shots: shots.length, screens: st.screens.length, bad, first: !j || !shots.length || !!(j.compareDocumentPosition(shots[0]) & Node.DOCUMENT_POSITION_FOLLOWING) };
  })()`);
  check(jr.shots === jr.screens && !jr.bad.length && jr.first, `the journey (${jr.steps} steps) comes first, ${jr.screens === 1 ? 'the screen inside its step' : 'each of the ' + jr.screens + ' screens inside its step'}${jr.bad.length ? '; misplaced: ' + jr.bad.join(', ') : ''}`);
  await ev(`document.querySelector('[data-act="annotate"]').click(); 1`);
  await until(`!document.getElementById('ed').hidden`); await sleep(300);
  const r = await ev(`(() => { const b = document.getElementById('ed-svg').getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; })()`);
  const P = (fx, fy) => [r.x + r.w * fx, r.y + r.h * fy];
  await ev(`(() => { const a = document.getElementById('ed-author'); a.value = 'Check Script'; a.dispatchEvent(new Event('input')); const t = document.getElementById('ed-text'); t.value = 'The submit button should say how many boxes there are.'; t.dispatchEvent(new Event('input')); return 1; })()`);
  // a box and a pin without recording
  await ev(`document.querySelector('[data-tool="rect"]').click(); 1`);
  await drag([P(0.12, 0.30), P(0.30, 0.45), P(0.42, 0.62)]);
  await ev(`document.querySelector('[data-tool="pin"]').click(); 1`);
  await mouse('mousePressed', ...P(0.70, 0.25)); await mouse('mouseReleased', ...P(0.70, 0.25));
  await sleep(100);
  await ev(`(() => { const i = document.querySelector('.ed-pin input'); i.value = 'Rejected tasks should be on top.'; i.dispatchEvent(new Event('input', { bubbles: true })); return 1; })()`);
  // record, and draw while recording
  await ev(`document.getElementById('ed-rec-start').click(); 1`);
  await until(`!document.getElementById('ed-rec').hidden`);
  await sleep(500);
  await ev(`document.querySelector('[data-tool="pen"]').click(); 1`);
  const wave = []; for (let i = 0; i <= 30; i++) wave.push(P(0.15 + i * 0.012, 0.78 + Math.sin(i / 3) * 0.03));
  await drag(wave, 30);
  await sleep(400);
  await ev(`document.querySelector('[data-tool="arrow"]').click(); 1`);
  await drag([P(0.62, 0.70), P(0.55, 0.62), P(0.45, 0.52)]);
  await sleep(600);
  await ev(`document.getElementById('ed-rec-stop').click(); 1`);
  await until(`!!document.querySelector('#ed-player .player')`, 10000);
  const ed = await ev(`({ marks: document.querySelectorAll('#ed-svg [data-i]').length })`);
  check(ed.marks === 4, `the editor holds ${ed.marks} marks (box, pin, stroke, arrow)`);
  await shot('3-editor.png');
  await ev(`document.querySelector('[data-ed="save"]').click(); 1`);
  await until(`document.getElementById('ed').hidden && storyApp.notes().length === ${before + 1}`, 10000);
  await sleep(500);

  console.log('3. the saved note');
  const note = await ev(`(() => { const n = storyApp.notes().slice(-1)[0]; return { id: n.id, author: n.author, text: n.text, marks: n.marks.map(m => ({ kind: m.kind, t: m.pts[0][2], n: m.n, text: m.text })), audio: n.audio && { mime: n.audio.mime, duration: n.audio.duration, bytes: n.audio.src.length }, screen: n.screen }; })()`);
  check(note.author === 'Check Script' && /how many boxes/.test(note.text), 'author and comment saved');
  check(note.marks.find((m) => m.kind === 'pin' && m.n === 1 && /on top/.test(m.text)), 'pin 1 with its note');
  check(note.audio && note.audio.duration > 1.5 && note.audio.bytes > 2000, `voice note: ${note.audio && note.audio.mime}, ${note.audio && note.audio.duration} s`);
  const timed = note.marks.filter((m) => m.t != null), untimed = note.marks.filter((m) => m.t == null);
  check(timed.length === 2 && untimed.length === 2 && timed.every((m) => m.t > 0 && m.t < note.audio.duration), `strokes drawn while recording are timed (${timed.map((m) => m.kind + ' at ' + m.t + ' s').join(', ')}); the others are not`);
  const ov = await ev(`document.querySelectorAll('svg.ov g.ovn [d]').length`);
  check(ov >= 3, `the note is drawn on its screen (${ov} paths)`);
  await ev(`document.getElementById('screen-${note.screen}').scrollIntoView({ block: 'start' }); 1`); await sleep(300);
  await shot('4-story-with-feedback.png');

  console.log('4. replay in sync with the voice');
  await ev(`document.querySelector('.note .pb').click(); 1`);
  await sleep(250);
  const early = await ev(`document.querySelectorAll('svg.ov g.ovn.on > *').length`);
  await until(`document.querySelector('.note .p-time').textContent.startsWith('0:0' + Math.ceil(${note.marks.find((m) => m.kind === 'arrow').t}))`, 15000).catch(() => {});
  await sleep(600);
  const late = await ev(`document.querySelectorAll('svg.ov g.ovn.on > *').length`);
  check(early < late, `replay: ${early} shapes at the start, ${late} once the timed strokes are reached`);
  await shot('5-replay.png');
  await ev(`(() => { const b = document.querySelector('.note .pb'); if (b.getAttribute('aria-label')) b.click(); return 1; })()`);

  console.log('5. PNG and the standalone story');
  const pngURL = await ev(`storyApp.png('${note.id}')`);
  const buf = Buffer.from(pngURL.split(',')[1], 'base64');
  writeFileSync(join(out, 'note.png'), buf);
  check(buf.readUInt32BE(12) === 0x49484452 && buf.readUInt32BE(16) >= 1600, `PNG of the screen with the drawing, ${buf.readUInt32BE(16)}×${buf.readUInt32BE(20)}`);
  const html = await ev(`storyApp.exportStory('${sid}')`);
  const storyFile = join(out, 'story-' + sid + '.html');
  writeFileSync(storyFile, html);
  check(html.length > 2000, `exported ${sid} as one HTML file (${(html.length / 1024).toFixed(0)} KB)`);
  await ev(`indexedDB.deleteDatabase('c4-user-stories'); 1`);   // the file alone must carry the note
  await open(storyFile);
  const sh = await ev(`({ single: document.body.classList.contains('single'), stories: storyApp.data.stories.length, notes: storyApp.notes().length, audio: !!(storyApp.notes()[0] || {}).audio, banner: !!document.querySelector('.banner-accent'), drawn: document.querySelectorAll('svg.ov g.ovn [d]').length })`);
  check(sh.single && sh.stories === 1 && sh.banner, 'the file opens as one shared story');
  check(sh.notes === 1 && sh.audio && sh.drawn >= 3, 'with the note, its voice and its drawing inside');
  await shot('6-shared-story.png');

  console.log('6. import');
  const later = new Date(Date.now() + 60000).toISOString();
  const res = await ev(`storyApp.importText(JSON.stringify({ notes: [Object.assign(storyApp.notes()[0], { text: 'Updated by a colleague.', updated: '${later}' }), { id: 'n-other', story: 'no-such-story', screen: 's1', updated: '${later}', marks: [] }] }), 'colleague.json')`);
  check(res.updated === 1 && res.skipped === 1, `import: ${res.updated} updated, ${res.skipped} skipped (unknown story)`);
  check((await ev(`storyApp.notes()[0].text`)) === 'Updated by a colleague.', 'the later version won');

  console.log('7. extract-feedback');
  const x = spawnSync(process.execPath, [join(HERE, 'extract-feedback.mjs'), storyFile, '--out', join(out, 'feedback')], { encoding: 'utf8' });
  const md = existsSync(join(out, 'feedback', 'feedback.md')) ? readFileSync(join(out, 'feedback', 'feedback.md'), 'utf8') : '';
  check(x.status === 0 && /how many boxes/.test(md) && /Pin 1 at/.test(md) && /of the voice note/.test(md), 'feedback.md has the comment, the pin and the timed strokes');
  check(existsSync(join(out, 'feedback', 'audio', note.id + '.webm')) || /audio\//.test(md), 'the voice note is a file');
  check(existsSync(join(out, 'feedback', 'drawings', note.id + '.svg')), 'the drawing is a file');

  console.log('8. the canvas');
  await open(page);   // the whole page again; the browser still holds the note
  await ev(`sessionStorage.clear(); location.hash = '#canvas'; 1`);
  await until(`!!document.getElementById('cv-world') && !!storyApp.camera()`); await sleep(500);
  const d = await ev(`({ stories: storyApp.data.stories.length, screens: storyApp.data.stories.reduce((a, s) => a + s.screens.length, 0), people: new Set(storyApp.data.stories.map(s => s.actor)).size,
    lanes: document.querySelectorAll('.cv-lane').length, frames: document.querySelectorAll('.cv-cl').length, shots: document.querySelectorAll('.cv-sc').length,
    badge: (document.querySelector('.cv-cl[data-story="${sid}"] .cv-badge') || {}).textContent, drawn: document.querySelectorAll('.cv-cl[data-story="${sid}"] svg.ov [d]').length })`);
  check(d.lanes === d.people && d.frames === d.stories && d.shots === d.screens, `${d.lanes} lanes (one per person), ${d.frames} story frames, ${d.shots} screens`);
  check(d.badge === '1' && d.drawn >= 3, `the note is drawn on its screen there, with a count (${d.badge})`);
  await shot('8-canvas.png');
  // the camera is in the canvas's own pixels: the point under the pointer, in canvas units, must not move
  const c0 = await ev('storyApp.camera()'), at = await center(`.cv-cl[data-story="${sid}"] .cv-img`), o = await ev(`(() => { const r = document.getElementById('cv').getBoundingClientRect(); return [r.left, r.top]; })()`);
  const under = [(at[0] - o[0] - c0.x) / c0.k, (at[1] - o[1] - c0.y) / c0.k];
  for (let i = 0; i < 3; i++) { await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: at[0], y: at[1], deltaX: 0, deltaY: -240 }); await sleep(60); }
  await sleep(300);
  const c1 = await ev('storyApp.camera()');
  check(c1.k > c0.k * 1.5 && near((at[0] - o[0] - c1.x) / c1.k, under[0]) && near((at[1] - o[1] - c1.y) / c1.k, under[1]), `the wheel zooms at the pointer (${Math.round(c0.k * 100)}% → ${Math.round(c1.k * 100)}%, the point under it stays)`);
  await drag([[700, 500], [760, 540], [860, 600], [900, 620]], 20); await sleep(200);
  const c2 = await ev('storyApp.camera()');
  check(near(c2.x - c1.x, 200) && near(c2.y - c1.y, 120) && c2.k === c1.k, `a drag pans (by ${Math.round(c2.x - c1.x)}, ${Math.round(c2.y - c1.y)})`);
  check(!(await ev(`location.hash`)).includes('story='), 'a drag that starts on a screen does not open it');
  await key('f'); await sleep(450);
  check(near((await ev('storyApp.camera()')).k, c0.k, 0.002), 'F fits everything again');
  const keep = await ev('storyApp.camera()'), sc0 = await center(`.cv-cl[data-story="${sid}"] .cv-img`);
  await mouse('mousePressed', ...sc0); await mouse('mouseReleased', ...sc0);
  await until(`location.hash.startsWith('#story=${sid}&screen=')`, 3000);
  check(true, `a click on a screen opens it in its story (${await ev('location.hash')})`);
  await ev(`history.back(); 1`); await until(`!!document.getElementById('cv-world') && !!storyApp.camera()`); await sleep(300);
  const back = await ev('storyApp.camera()');
  check(near(back.x, keep.x) && near(back.y, keep.y) && near(back.k, keep.k, 0.001), 'back on the canvas, the camera is where it was');
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: sc0[0], y: sc0[1], button: 'left', buttons: 1, clickCount: 1 }); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: sc0[0], y: sc0[1], button: 'left', buttons: 0, clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: sc0[0], y: sc0[1], button: 'left', buttons: 1, clickCount: 2 }); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: sc0[0], y: sc0[1], button: 'left', buttons: 0, clickCount: 2 });
  await until(`!document.getElementById('ed').hidden`, 3000); await sleep(400);
  check((await ev(`location.hash`)) === '#canvas', 'a double-click opens the editor on the canvas (and does not leave it)');
  await ev(`document.querySelector('[data-ed="cancel"]').click(); 1`); await sleep(200);
  await ev(`document.querySelector('.cv-cl[data-story="${sid}"] .cv-img').focus(); 1`); await key('Enter');
  await until(`location.hash.startsWith('#story=${sid}&screen=')`, 3000);
  check(true, 'Enter on a screen reached with the keyboard opens it');

  console.log('9. a note on another view');
  const mv = await ev(`(() => { for (const s of storyApp.data.stories) for (const sc of s.screens) if ((sc.views || []).length) return { story: s.id, screen: sc.id, def: sc.view || 'desktop', view: sc.views[0].view, w: sc.views[0].w, h: sc.views[0].h }; return null; })()`);
  if (!mv) console.log('  skip  no screen of this page has several views');
  else {
    const fig = `#screen-${mv.screen.replace(/[^\w-]/g, '_')}`;
    await ev(`location.hash = '#story=${mv.story}'; 1`); await until(`!!document.querySelector('${fig}')`); await sleep(300);
    await ev(`document.querySelector('${fig} .vsw [data-view="${mv.view}"]').click(); 1`);
    await until(`document.querySelector('${fig}').getAttribute('data-view') === '${mv.view}' && document.querySelector('${fig} .shot-img img').complete`);
    const im = await ev(`(() => { const i = document.querySelector('${fig} .shot-img img'); return i.complete ? [i.naturalWidth, i.naturalHeight] : null; })()`);
    check(im && near(im[0] / im[1], mv.w / mv.h, 0.02), `the ${mv.view} view shows its own picture (${mv.w}×${mv.h})`);
    await ev(`document.querySelector('${fig} [data-act="annotate"]').click(); 1`); await until(`!document.getElementById('ed').hidden`); await sleep(300);
    check((await ev(`document.getElementById('ed-svg').getAttribute('viewBox')`)) === `0 0 ${mv.w} ${mv.h}`, `the editor draws on the ${mv.view} picture`);
    const r2 = await ev(`(() => { const b = document.getElementById('ed-svg').getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; })()`);
    const Q = (fx, fy) => [r2.x + r2.w * fx, r2.y + r2.h * fy];
    await ev(`(() => { const t = document.getElementById('ed-text'); t.value = 'On a phone the boxes are too small to hit.'; t.dispatchEvent(new Event('input')); return 1; })()`);
    await ev(`document.querySelector('[data-tool="rect"]').click(); 1`); await drag([Q(0.15, 0.3), Q(0.5, 0.42), Q(0.85, 0.46)]);
    const n0 = await ev('storyApp.notes().length');
    await ev(`document.querySelector('[data-ed="save"]').click(); 1`); await until(`storyApp.notes().length === ${n0 + 1}`); await sleep(400);
    const vn = await ev(`storyApp.notes().find(n => /too small to hit/.test(n.text))`);
    check(vn && vn.view === mv.view && vn.screen === mv.screen, `the note keeps its view (${vn && vn.view})`);
    const on = await ev(`({ drawn: document.querySelectorAll('${fig} svg.ov g.ovn').length, count: (document.querySelector('${fig} .vsw [data-view="${mv.view}"] .vn') || {}).textContent })`);
    check(on.drawn === 1 && on.count === '1', `it is drawn on the ${mv.view} view, which counts 1 note`);
    await shot('9-other-view.png');
    await ev(`document.querySelector('${fig} .vsw [data-view="${mv.def}"]').click(); 1`); await sleep(200);
    const off = await ev(`({ drawn: document.querySelectorAll('${fig} svg.ov g.ovn').length, link: !!document.querySelector('${fig} [data-vgo="${mv.view}"]') })`);
    check(off.drawn === 0 && off.link, `not on the ${mv.def} view, which links to it instead`);
    // a note from before views (no view) belongs to the default one
    const later2 = new Date(Date.now() + 1000).toISOString();
    await ev(`storyApp.importText(JSON.stringify([{ id: 'n-before-views', story: '${mv.story}', screen: '${mv.screen}', author: 'Earlier reader', created: '${later2}', updated: '${later2}', text: 'A note from before views.', marks: [{ kind: 'pin', color: '#0090ff', w: 0.005, n: 1, pts: [[0.5, 0.5, null]] }] }]), 'old.json')`);
    await sleep(300);
    const old = await ev(`({ view: storyApp.notes().find(n => n.id === 'n-before-views').view || null, shown: document.querySelectorAll('${fig} svg.ov g.ovn').length, fig: document.querySelector('${fig}').getAttribute('data-view') })`);
    check(old.view === null && old.fig === mv.def && old.shown === 1, `a note without a view shows on the ${mv.def} view`);
  }

  console.log('10. ZIP downloads');
  const want = await ev(`storyApp.notes().map(n => ({ id: n.id, audio: n.audio && n.audio.src.slice(5, n.audio.src.indexOf(';')), marks: n.marks.length }))`);
  const EXT = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/aac': 'aac' };
  const safe = (s) => s.replace(/[^\w.-]/g, '_');
  const expected = ['feedback.md', 'feedback.json', ...want.filter((n) => n.audio).map((n) => `audio/${safe(n.id)}.${EXT[n.audio] || 'bin'}`), ...want.filter((n) => n.marks).map((n) => `drawings/${safe(n.id)}.svg`)].sort();
  let zf = [];
  try { const b = Buffer.from(await ev(`storyApp.zip('feedback')`), 'base64'); writeFileSync(join(out, 'feedback.zip'), b); zf = readZip(b); check(true, `Feedback as ZIP is a valid archive (${zf.length} files, every CRC-32 right)`); } catch (e) { check(false, 'Feedback as ZIP: ' + e.message); }
  check(JSON.stringify(zf.map((f) => f.name).sort()) === JSON.stringify(expected), `it holds ${expected.join(', ')}`);
  const zmd = (zf.find((f) => f.name === 'feedback.md') || { data: Buffer.alloc(0) }).data.toString('utf8');
  check(/too small to hit/.test(zmd) && (!mv || new RegExp(`, ${mv.view} view`).test(zmd)) && JSON.parse(zf.find((f) => f.name === 'feedback.json').data).notes.length === want.length, 'feedback.md and feedback.json hold every note, each under its view');
  let zp = [];
  try { const b = Buffer.from(await ev(`storyApp.zip('page')`), 'base64'); writeFileSync(join(out, 'page-and-feedback.zip'), b); zp = readZip(b); check(true, `Page and feedback as ZIP is a valid archive (${zp.length} files)`); } catch (e) { check(false, 'Page and feedback as ZIP: ' + e.message); }
  check(JSON.stringify(zp.map((f) => f.name).sort()) === JSON.stringify(['index.html', ...expected.map((x) => 'feedback/' + x)].sort()), 'it holds index.html and the same files in feedback/');
  const zdir = join(out, 'zip-page'); mkdirSync(join(zdir, 'feedback'), { recursive: true });
  for (const f of zp) { mkdirSync(dirname(join(zdir, f.name)), { recursive: true }); writeFileSync(join(zdir, f.name), f.data); }
  const x2 = spawnSync(process.execPath, [join(HERE, 'extract-feedback.mjs'), join(zdir, 'index.html'), '--out', join(zdir, 'extracted')], { encoding: 'utf8' });
  const same = x2.status === 0 && zp.filter((f) => f.name.startsWith('feedback/')).every((f) => {
    const mine = join(zdir, 'extracted', f.name.slice(9)); if (!existsSync(mine)) return false;
    const a = readFileSync(mine), b = f.data;
    if (f.name.endsWith('.md')) return stamp(a.toString('utf8')) === stamp(b.toString('utf8'));
    if (f.name.endsWith('.json')) { const ja = JSON.parse(a), jb = JSON.parse(b); delete ja.extracted; delete jb.extracted; return JSON.stringify(ja) === JSON.stringify(jb); }
    return a.equals(b);
  });
  check(same, 'its feedback files are the ones extract-feedback.mjs writes from its index.html (feedback.md and .json up to the time)');
  await ev(`indexedDB.deleteDatabase('c4-user-stories'); 1`);
  await open(join(zdir, 'index.html'));
  check((await ev('storyApp.notes().length')) === want.length, `its index.html opens on its own with all ${want.length} notes`);
  // the menu: a real download
  const dl = join(out, 'downloads'); mkdirSync(dl, { recursive: true });
  await send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: dl });
  await ev(`document.getElementById('btn-dl').click(); 1`); await sleep(150);
  await shot('10-download-menu.png');
  await ev(`document.querySelector('#dl-pop [data-dl="zip"]').click(); 1`);
  let got = null; for (let i = 0; i < 50 && !got; i++) { await sleep(100); got = readdirSync(dl).find((f) => f.endsWith('-feedback.zip')); }
  let menuZip = []; try { menuZip = got ? readZip(readFileSync(join(dl, got))) : []; } catch { menuZip = []; }
  check(got && menuZip.length === expected.length, `Download ▾ → Feedback as ZIP saves ${got || 'nothing'} (${menuZip.length} files)`);
  // the RDF graph: the stories alone, or with the notes; the same JSON-LD as stories-rdf.mjs writes from the page's file
  const typed = (j, t) => ((j && j['@graph']) || []).filter((r) => [].concat(r['@type']).includes(t)).length;
  const nStories = await ev('storyApp.data.stories.length');
  const rdf0 = await ev('storyApp.rdf(false)'), rdf1 = await ev('storyApp.rdf(true)');
  check(typed(rdf0, 'c4us:UserStory') === nStories && typed(rdf0, 'c4us:Note') === 0, `Stories as an RDF graph: ${typed(rdf0, 'c4us:UserStory')} stories, no note`);
  check(typed(rdf1, 'c4us:Note') === want.length, `Stories and feedback as an RDF graph: ${typed(rdf1, 'c4us:Note')} of ${want.length} notes`);
  check(await ev(`!!document.querySelector('#dl-pop [data-dl="rdf"]') && !!document.querySelector('#dl-pop [data-dl="rdf-fb"]')`), 'Download ▾ offers both RDF graphs');
  const x3 = spawnSync(process.execPath, [join(HERE, 'stories-rdf.mjs'), join(zdir, 'index.html'), '--with-feedback', '--out', join(zdir, 'rdf'), '--no-rete'], { encoding: 'utf8' });
  const fromFile = x3.status === 0 && existsSync(join(zdir, 'rdf', 'stories-and-feedback.jsonld')) ? readFileSync(join(zdir, 'rdf', 'stories-and-feedback.jsonld'), 'utf8') : null;
  check(fromFile && JSON.stringify(JSON.parse(fromFile)) === JSON.stringify(rdf1), 'stories-rdf.mjs writes the same graph from its index.html' + (x3.status ? ': ' + (x3.stderr || x3.stdout).trim().split('\n')[0] : ''));

  console.log('11. phone width');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  for (const [hash, name] of [['', 'overview'], ['#story=' + (mv ? mv.story : sid), 'story'], ['#canvas', 'canvas']]) {
    await ev(`location.hash = '${hash}'; 1`); await sleep(500);
    const wide = await ev(`document.documentElement.scrollWidth`);
    check(wide <= 390, `${name}: nothing wider than the screen (${wide} px)`);
    await shot(`11-phone-${name}.png`);
  }
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
} catch (e) {
  failed++; console.log('  FAIL  ' + e.message);
} finally {
  for (const p of problems) { console.log('  FAIL  ' + p); failed++; }
  ws.close(); proc.kill();
  await sleep(300);
  try { rmSync(prof, { recursive: true, force: true }); } catch { /* the browser may still hold it */ }
}
console.log(failed ? `${failed} check(s) failed; screenshots in ${out}` : `all checks passed; screenshots in ${out}`);
process.exit(failed ? 1 : 0);
