#!/usr/bin/env node
// Turns the feedback in user story pages (or feedback JSON) into files a developer or an agent can work from:
//   feedback.md      by story, then screen: who, when, status, the comment, the pins with their positions, what was
//                    drawn (and when, in the voice note), the transcript, and the audio and drawing files
//   feedback.json    the same notes, the audio replaced by its file name
//   audio/<note>.<ext>        each voice note
//   drawings/<note>.svg       the screen with that note's drawing on it (and .png with --png, via headless Chrome)
// The pages are read as data (their two JSON blocks); nothing in them is run. No dependencies.
//
//   stories-and-feedback.jsonld / .ttl (/ .rete)   with --rdf: the stories and these notes as an RDF graph
//                    (scripts/stories-rdf.mjs on the first input that is a stories page); people's words, no audio
// Usage: node extract-feedback.mjs <page.html | notes.json> ... [--out dir] [--png] [--browser path] [--rdf]
//   --out   default: a folder "feedback" next to the first input
import { readFileSync, writeFileSync, mkdirSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { resolve, dirname, join, relative, basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import vm from 'node:vm';

const HERE = dirname(fileURLToPath(import.meta.url));
const USAGE = 'Usage: node extract-feedback.mjs <page.html | notes.json> ... [--out dir] [--png] [--browser path] [--rdf]';
const argv = process.argv.slice(2), inputs = [];
let out = null, png = false, browserArg = null, rdfOut = false;
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--help' || a === '-h') { console.log(USAGE); process.exit(0); }
  else if (a === '--out') out = argv[++i];
  else if (a === '--png') png = true;
  else if (a === '--rdf') rdfOut = true;
  else if (a === '--browser') browserArg = argv[++i];
  else if (a.startsWith('--')) { console.error('Unknown option ' + a + '\n' + USAGE); process.exit(2); }
  else inputs.push(a);
}
if (!inputs.length) { console.error(USAGE); process.exit(2); }
for (const f of inputs) if (!existsSync(f)) { console.error('No such file: ' + f); process.exit(2); }
out = resolve(out || join(dirname(resolve(inputs[0])), 'feedback'));

// the drawing geometry and the report, from the plugin's own template (never from the pages read): the page's ZIP
// downloads run the same code, so they hold the same feedback.md
const tpl = readFileSync(join(HERE, '..', 'templates', 'stories.html'), 'utf8');
const sb = { window: {} }; vm.createContext(sb);
for (const id of ['stories-geom', 'stories-feedback']) vm.runInContext(tpl.match(new RegExp(`<script id="${id}">([\\s\\S]*?)</script>`))[1], sb);
const F = sb.window.StoryFeedback;

function blockJSON(text, name, varName) {
  const B = `/* BEGIN ${name} */`, Z = `/* END ${name} */`, b = text.indexOf(B);
  if (b < 0) return undefined;
  const e = text.indexOf(Z, b); if (e < 0) throw new Error(`its ${name} block is cut off`);
  return JSON.parse(text.slice(b + B.length, e).trim().replace(new RegExp('^window\\.' + varName + '\\s*=\\s*'), '').replace(/;\s*$/, ''));
}

// ---------- read ----------
const stories = new Map(), notes = new Map(), personas = new Map();
let project = null;
for (const f of inputs) {
  const t = readFileSync(f, 'utf8');
  let list, data;
  try {
    data = blockJSON(t, 'STORIES', 'STORIES');
    list = blockJSON(t, 'NOTES', 'STORY_NOTES');
    if (list === undefined) { const j = JSON.parse(t); list = Array.isArray(j) ? j : j.notes; if (!project && j.project) project = j.project; }
  } catch (e) { console.error(`${f}: ${e.message}`); process.exit(1); }
  if (data) { project = project || data.project; for (const s of data.stories || []) if (!stories.has(s.id)) stories.set(s.id, s); for (const p of data.personas || []) if (!personas.has(p.id)) personas.set(p.id, p); }
  for (const n of Array.isArray(list) ? list : []) {
    if (!n || typeof n.id !== 'string' || !/^[\w.:-]{1,80}$/.test(n.id)) continue;
    const o = notes.get(n.id);
    if (!o || Date.parse(n.updated) > Date.parse(o.updated)) notes.set(n.id, { ...n, from: basename(f) });
  }
}
const live = [...notes.values()].filter((n) => !n.deleted).sort((a, b) => Date.parse(a.created) - Date.parse(b.created));
mkdirSync(out, { recursive: true });

// ---------- files: audio/<note>.<ext>, drawings/<note>.svg (the screen in the note's view, with its marks) ----------
const nOf = F.nOf;
const svgs = [];
for (const f of F.files(live, [...stories.values()])) {
  const abs = join(out, f.path);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, f.base64 != null ? Buffer.from(f.base64, 'base64') : f.text);
  if (f.text != null) svgs.push({ n: f.note, abs, W: f.W, H: f.H });
}

// ---------- PNG, with headless Chrome or Edge ----------
function findBrowser() {
  const env = process.env, c = [browserArg, env.CHROME_PATH];
  for (const base of [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA]) if (base) c.push(join(base, 'Google/Chrome/Application/chrome.exe'), join(base, 'Microsoft/Edge/Application/msedge.exe'));
  c.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge');
  return c.find((p) => p && existsSync(p)) || null;
}
if (png && svgs.length) {
  const br = findBrowser();
  if (!br) console.log('warning: no Chrome or Edge found (--browser or CHROME_PATH): drawings stay SVG');
  else {
    const prof = mkdtempSync(join(tmpdir(), 'c4-fb-'));
    for (const s of svgs) {
      // small screens (wireframes) at twice their size, large ones at most 2400 px wide
      const k = Math.min(1, 2400 / s.W), w = Math.round(s.W * k), h = Math.round(s.H * k), dpr = w <= 1200 ? 2 : 1;
      // a page sized to the drawing, so the screenshot is exactly the image
      const page = join(prof, 'p.html');
      writeFileSync(page, `<!doctype html><style>html,body{margin:0;background:#fff}img{display:block;width:${w}px;height:${h}px}</style><img src="${pathToFileURL(s.abs).href}">`);
      const pngFile = s.abs.replace(/\.svg$/, '.png');
      spawnSync(br, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files', '--user-data-dir=' + prof, '--screenshot=' + pngFile, `--window-size=${w},${h}`, '--force-device-scale-factor=' + dpr, pathToFileURL(page).href], { stdio: 'ignore', timeout: 60000 });
      if (existsSync(pngFile)) s.n.drawingPng = s.n.drawingFile.replace(/\.svg$/, '.png');
    }
    try { rmSync(prof, { recursive: true, force: true }); } catch { /* Windows may hold it a moment */ }
  }
}

// ---------- feedback.md, feedback.json ----------
const report = { project, sources: inputs.map((f) => basename(f)), stories: [...stories.values()], personas: [...personas.values()], notes: live, extracted: new Date().toISOString() };
writeFileSync(join(out, 'feedback.md'), F.markdown(report));
writeFileSync(join(out, 'feedback.json'), JSON.stringify(F.json(report), null, 1));
// ---------- the RDF graph: the stories of the first stories page among the inputs, with every note read ----------
if (rdfOut) {
  const pageIn = inputs.find((f) => { try { return blockJSON(readFileSync(f, 'utf8'), 'STORIES', 'STORIES') !== undefined; } catch { return false; } });
  if (!pageIn) console.log('warning: --rdf needs a stories page among the inputs (notes JSON alone does not say what the stories are): no graph written');
  else {
    const others = inputs.filter((f) => f !== pageIn);
    const r = spawnSync(process.execPath, [join(HERE, 'stories-rdf.mjs'), pageIn, '--with-feedback', '--out', out].concat(others.length ? ['--notes', ...others] : []), { stdio: 'inherit' });
    if (r.status !== 0) console.log('warning: the RDF graph was not written (see above)');
  }
}
const people = new Set(live.map((n) => n.author || 'Anonymous'));
console.log(`${nOf(live.length, 'note')} by ${nOf(people.size, 'person', 'people')} → ${relative(process.cwd(), out) || '.'}/feedback.md` +
  ` (${nOf(live.filter((n) => n.audioFile).length, 'voice note')}, ${nOf(svgs.length, 'drawing')}${png ? ', ' + live.filter((n) => n.drawingPng).length + ' PNG' : ''})`);
