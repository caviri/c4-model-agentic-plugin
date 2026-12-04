#!/usr/bin/env node
// Builds the user stories page: stories.js (+ the explorer's model.js) into one standalone HTML file, with every
// screen (and every view of a screen: desktop, tablet, phone, …) inlined, and optionally the feedback colleagues sent
// back embedded in it. No dependencies.
//
// Usage: node build-stories.mjs <stories.js> [out.html] [--model model.js] [--root project-root] [--notes file ...] [--check]
//                               [--rdf [--with-feedback]]
//   out.html   default: index.html next to stories.js
//   --model    default: STORIES.model (relative to stories.js), else ../architecture-explorer/model.js when it exists
//   --root     the project root: every `source` path must exist under it (and its line must be in the file)
//   --notes    story pages (.html) or feedback JSON: their notes are embedded in the page (the later `updated` wins)
//   --check    validate and report, write nothing
//   --rdf      also write the stories as an RDF graph next to the page (stories.jsonld, stories.ttl, and stories.rete
//              when a builder is available), linked into the explorer's graph: scripts/stories-rdf.mjs on the page
//   --with-feedback   with --rdf: the graph with the readers' notes embedded by --notes (stories-and-feedback.*)
// Exit code 1 on errors (printed), 0 otherwise; warnings are printed and do not fail the build.
import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { resolve, dirname, join, extname, relative, isAbsolute, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import vm from 'node:vm';

const HERE = dirname(fileURLToPath(import.meta.url));
const TEMPLATE = join(HERE, '..', 'templates', 'stories.html');
// the page's format (the STORIES and NOTES blocks): raise it when their shape changes, and add the migration to
// skills/update-communications/scripts/migrations.mjs
const PAGE_FORMAT = 1;
const USAGE = 'Usage: node build-stories.mjs <stories.js> [out.html] [--model model.js] [--root project-root] [--notes file ...] [--check] [--rdf [--with-feedback]]';

// ---------- arguments ----------
const argv = process.argv.slice(2), pos = [], notesFiles = [];
let modelArg = null, root = null, checkOnly = false, rdfOut = false, withFeedback = false;
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--help' || a === '-h') { console.log(USAGE); process.exit(0); }
  else if (a === '--model') modelArg = argv[++i];
  else if (a === '--root') root = argv[++i];
  else if (a === '--check') checkOnly = true;
  else if (a === '--rdf') rdfOut = true;
  else if (a === '--with-feedback') withFeedback = true;
  else if (a === '--notes') { while (argv[i + 1] && !argv[i + 1].startsWith('--')) notesFiles.push(argv[++i]); }
  else if (a.startsWith('--')) { console.error('Unknown option ' + a + '\n' + USAGE); process.exit(2); }
  else pos.push(a);
}
if (!pos[0]) { console.error(USAGE); process.exit(2); }
if (withFeedback && !rdfOut) { console.error('--with-feedback goes with --rdf (the graph with the readers\' notes)\n' + USAGE); process.exit(2); }
const storiesFile = resolve(pos[0]);
if (!existsSync(storiesFile)) { console.error('No such file: ' + pos[0]); process.exit(2); }
const outFile = resolve(pos[1] || join(dirname(storiesFile), 'index.html'));
const errors = [], warnings = [];
const err = (m) => errors.push(m), warn = (m) => warnings.push(m);

// ---------- load ----------
function loadData(file, name) {
  const sb = { window: {} }; vm.createContext(sb);
  try { vm.runInContext(readFileSync(file, 'utf8'), sb, { filename: file, timeout: 5000 }); }
  catch (e) { console.error(`${file}: ${e.message}`); process.exit(1); }
  if (!sb.window[name]) { console.error(`${file} does not set window.${name}`); process.exit(1); }
  return JSON.parse(JSON.stringify(sb.window[name]));
}
const S = loadData(storiesFile, 'STORIES');
const sDir = dirname(storiesFile);
let modelFile = modelArg ? resolve(modelArg) : S.model ? resolve(sDir, S.model) : resolve(sDir, '..', 'architecture-explorer', 'model.js');
let M = null;
if (existsSync(modelFile)) M = loadData(modelFile, 'MODEL');
else if (modelArg || S.model) err(`the model ${relative(process.cwd(), modelFile)} does not exist`);
else { warn('no explorer model found (../architecture-explorer/model.js): stories get no journey, and actors must be personas'); modelFile = null; }
const mDir = modelFile ? dirname(modelFile) : sDir;
if (root) { root = resolve(root); if (!existsSync(root)) { console.error('No such project root: ' + root); process.exit(2); } }

// ---------- images ----------
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.avif': 'image/avif' };
function sizeOf(buf, ext) {
  try {
    if (ext === '.png' && buf.readUInt32BE(12) === 0x49484452) return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
    if (ext === '.gif') return [buf.readUInt16LE(6), buf.readUInt16LE(8)];
    if (ext === '.jpg' || ext === '.jpeg') {
      let i = 2;
      while (i < buf.length) {
        if (buf[i] !== 0xff) { i++; continue; }
        const m = buf[i + 1], len = buf.readUInt16BE(i + 2);
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)];
        i += 2 + len;
      }
    }
    if (ext === '.webp') {
      const t = buf.toString('ascii', 12, 16);
      if (t === 'VP8X') return [1 + buf.readUIntLE(24, 3), 1 + buf.readUIntLE(27, 3)];
      if (t === 'VP8 ') return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
      if (t === 'VP8L') { const b = buf.readUInt32LE(21); return [1 + (b & 0x3fff), 1 + ((b >> 14) & 0x3fff)]; }
    }
    if (ext === '.svg') {
      const head = buf.toString('utf8', 0, 4000), tag = (head.match(/<svg\b[^>]*>/i) || [''])[0];
      const num = (n) => { const m = tag.match(new RegExp('\\s' + n + '\\s*=\\s*["\']\\s*([\\d.]+)(px)?\\s*["\']', 'i')); return m ? Number(m[1]) : null; };
      const vb = tag.match(/viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
      const w = num('width'), h = num('height');
      if (w && h) return [w, h];
      if (vb) return [Number(vb[1]), Number(vb[2])];
    }
  } catch { /* fall through */ }
  return null;
}
const inlined = new Map();
// where a picture is, for the RDF graph: an http(s) URL as given, a file as a path relative to stories.js; none for data:
function fileOf(src, baseDir) {
  if (typeof src !== 'string' || !src || /^data:/.test(src)) return undefined;
  if (/^https?:\/\//.test(src)) return src;
  return relative(sDir, isAbsolute(src) ? src : resolve(baseDir, src)).split(sep).join('/');
}
function inline(src, baseDir, where) {
  if (typeof src !== 'string' || !src) { err(`${where}: no src`); return null; }
  if (/^data:image\//.test(src)) return { src, w: null, h: null };
  if (/^https?:\/\//.test(src)) { warn(`${where}: ${src} stays a link, so the page needs the network to show it (download it next to stories.js to inline it)`); return { src, w: null, h: null }; }
  const abs = isAbsolute(src) ? src : resolve(baseDir, src);
  if (!existsSync(abs) || !statSync(abs).isFile()) { err(`${where}: image not found: ${src} (looked at ${relative(process.cwd(), abs)})`); return null; }
  if (inlined.has(abs)) return inlined.get(abs);
  const ext = extname(abs).toLowerCase(), buf = readFileSync(abs);
  if (!MIME[ext]) { err(`${where}: ${src} is not an image this page can show (png, jpg, gif, webp, svg, avif)`); return null; }
  if (buf.length > 4e6) warn(`${where}: ${src} is ${(buf.length / 1e6).toFixed(1)} MB; the page and every downloaded story carry it (a PNG of 1440 px or a JPEG keeps it small)`);
  const wh = sizeOf(buf, ext);
  if (!wh) warn(`${where}: could not read the size of ${src}; the drawing layer assumes 16:10`);
  const r = { src: 'data:' + MIME[ext] + ';base64,' + buf.toString('base64'), w: wh ? Math.round(wh[0]) : null, h: wh ? Math.round(wh[1]) : null };
  inlined.set(abs, r);
  return r;
}

// ---------- source links (the explorer model's `source`: repoUrl, branch, host, templates) ----------
const SRC = S.source || (M && M.source) || null;
function hrefOf(path, line) {
  if (!SRC || !SRC.repoUrl || !/^https?:\/\//.test(SRC.repoUrl)) return null;
  const repo = SRC.repoUrl.replace(/\/+$/, ''), branch = SRC.branch || 'main';
  const host = SRC.host || (/gitlab/.test(repo) ? 'gitlab' : /bitbucket/.test(repo) ? 'bitbucket' : 'github');
  const fileT = SRC.fileTemplate || { github: '{repo}/blob/{branch}/{path}', gitlab: '{repo}/-/blob/{branch}/{path}', bitbucket: '{repo}/src/{branch}/{path}' }[host];
  const lineT = SRC.lineTemplate || { github: '#L{line}', gitlab: '#L{line}', bitbucket: '#lines-{line}' }[host];
  const enc = path.split('/').map(encodeURIComponent).join('/');
  return fileT.replace('{repo}', repo).replace('{branch}', branch).replace('{path}', enc) + (line ? lineT.replace('{line}', line) : '');
}

// ---------- resolve ----------
const nodes = new Map(((M && M.nodes) || []).map((n) => [n.id, n]));
const scenarios = new Map(((M && M.scenarios) || []).map((s) => [s.id, s]));
const project = S.project || (M && M.project && M.project.name) || 'Project';
const slug = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 60) || 'stories';
const KINDS = ['screenshot', 'wireframe', 'mockup', 'diagram', 'illustration', 'photo'];
const VIEW_RE = /^[a-z0-9][\w-]{0,23}$/i;   // desktop, tablet, phone, or a name of your own (watch, kiosk, …)
const ids = new Set();
const personaIn = new Map((S.personas || []).map((p) => [p.id, p]));
const usedActors = [];

const stories = (S.stories || []).map((st, k) => {
  const where = `story ${st.id || '#' + (k + 1)}`;
  if (!st.id || !/^[a-z0-9][a-z0-9-]*$/.test(st.id)) err(`${where}: id must be lowercase-kebab (got ${JSON.stringify(st.id)})`);
  else if (ids.has(st.id)) err(`${where}: duplicate id`); else ids.add(st.id);
  for (const f of ['title', 'actor', 'want']) if (!st[f] || typeof st[f] !== 'string') err(`${where}: ${f} is required`);
  if (!st.soThat) warn(`${where}: no soThat (“so that …”): the story says what, not why`);
  const actorNode = nodes.get(st.actor);
  if (st.actor && !personaIn.has(st.actor) && !actorNode) err(`${where}: actor ${st.actor} is neither a person in the model nor a persona of stories.js`);
  if (st.actor && actorNode && actorNode.type !== 'person') err(`${where}: actor ${st.actor} is a ${actorNode.type} in the model, not a person`);
  if (st.actor && !usedActors.includes(st.actor)) usedActors.push(st.actor);
  if (!(st.acceptance || []).length) warn(`${where}: no acceptance criteria`);
  if (!(st.source || []).length && st.status !== 'planned') warn(`${where}: no source: where does the code do this?`);
  if (st.status && !['implemented', 'partial', 'planned'].includes(st.status)) err(`${where}: status must be implemented, partial or planned`);

  // the journey: the scenario's steps in range
  const out = { id: st.id, title: st.title, actor: st.actor, want: st.want, soThat: st.soThat || '', acceptance: st.acceptance || [], status: st.status || null,
    notes: st.notes || '', tags: st.tags || [] };
  let lo = 1, hi = 0, sc = null;
  if (st.scenario) {
    sc = scenarios.get(st.scenario);
    if (!M) err(`${where}: scenario ${st.scenario} needs the explorer model`);
    else if (!sc) err(`${where}: no scenario ${st.scenario} in the model (it has ${[...scenarios.keys()].join(', ') || 'none'})`);
  }
  if (sc) {
    const n = (sc.steps || []).length; hi = n;
    if (st.steps != null) {
      if (!Array.isArray(st.steps) || st.steps.length !== 2 || !st.steps.every(Number.isInteger) || st.steps[0] < 1 || st.steps[1] < st.steps[0] || st.steps[1] > n)
        err(`${where}: steps must be [first, last], 1-based, within the scenario's ${n} steps (got ${JSON.stringify(st.steps)})`);
      else [lo, hi] = st.steps;
    }
    const whole = lo === 1 && hi === n;
    out.scenario = sc.id; out.scenarioName = sc.name || sc.id; out.range = [lo, hi];
    out.journey = (sc.steps || []).slice(lo - 1, hi).map((s, i) => {
      const f = nodes.get(s.from), t = nodes.get(s.to);
      if (!f) warn(`${where}: step ${lo + i} comes from ${s.from}, which is not in the model`);
      if (!t) warn(`${where}: step ${lo + i} goes to ${s.to}, which is not in the model`);
      return { n: lo + i, from: s.from, fromName: f ? f.name : s.from, fromType: f ? f.type : null, to: s.to, toName: t ? t.name : s.to, toType: t ? t.type : null,
        label: s.label || '', reply: !!s.reply, person: (f && f.type === 'person') || (t && t.type === 'person') || false };
    });
    // the use case's facts, when the story is the whole scenario; a story can always set its own
    for (const f of ['goal', 'trigger', 'preconditions', 'outcome']) { const v = st[f] != null ? st[f] : whole ? sc[f] : null; if (v != null && v !== '') out[f] = v; }
    out.ownFacts = ['goal', 'trigger', 'preconditions', 'outcome'].filter((f) => st[f] != null && st[f] !== '');
    if (!out.journey.some((j) => j.person)) warn(`${where}: no step of its range involves a person: the journey shows only system steps`);
  } else for (const f of ['goal', 'trigger', 'preconditions', 'outcome']) if (st[f]) out[f] = st[f];

  // screens: the story's own, else the pictures on the scenario's steps in range
  let raw = st.screens, base = sDir;
  if (!raw && sc) {
    raw = [];
    (sc.steps || []).slice(lo - 1, hi).forEach((s, i) => (s.images || []).forEach((im) => raw.push({ src: im.src, caption: im.caption, alt: im.alt, step: lo + i,
      kind: im.kind === 'screenshot' ? 'screenshot' : im.kind === 'photo' ? 'photo' : im.kind === 'diagram' ? 'diagram' : im.illustrative ? 'wireframe' : (im.kind || 'screenshot'), illustrative: !!im.illustrative })));
    base = mDir;
  }
  const sIds = new Set();
  out.screens = (raw || []).map((x, j) => {
    const w2 = `${where}, screen ${j + 1}`;
    const im = inline(x.src, base, w2); if (!im) return null;
    const id = x.id || 's' + (j + 1);
    if (!/^[\w-]{1,40}$/.test(id)) err(`${w2}: id must be letters, digits, - or _`);
    if (sIds.has(id)) err(`${w2}: duplicate screen id ${id}`); sIds.add(id);
    const kind = x.kind || 'screenshot';
    if (!KINDS.includes(kind)) err(`${w2}: kind must be one of ${KINDS.join(', ')}`);
    if (kind !== 'screenshot' && kind !== 'photo' && x.illustrative !== true) warn(`${w2}: a ${kind} is not a screenshot; set illustrative: true so readers know`);
    // the page shows a screen inside the step of the journey where the person sees it; one without a step, or with a
    // step outside the range, goes to "Also seen" after the journey
    if (x.step != null && sc && (x.step < lo || x.step > hi)) warn(`${w2}: step ${x.step} is outside the story's steps ${lo}–${hi}, so the page shows it under "Also seen", not in the journey`);
    if (x.step == null && sc) warn(`${w2}: no step, so the page shows it under "Also seen" after the journey; give it the step where the person sees it`);
    if (x.step != null && !sc) warn(`${w2}: a step, but the story has no scenario: the page shows the screen without a journey`);
    if (x.step != null && !(Number.isInteger(x.step) && x.step > 0)) err(`${w2}: step must be a step number of the scenario, counted from 1`);
    if (!x.alt && !x.caption) warn(`${w2}: no alt or caption`);
    // views: src is the screen's own view (named by `view`, desktop by default); `views` adds the others, each its own picture
    const size = (v, where) => {
      for (const k of ['w', 'h']) if (v[k] != null && !(Number(v[k]) > 0)) err(`${where}: ${k} must be a positive number of pixels`);
      return Number(v.w) > 0 && Number(v.h) > 0 ? [Math.round(v.w), Math.round(v.h)] : null;
    };
    const given = size(x, w2), vname = x.view == null ? 'desktop' : x.view;
    if (typeof vname !== 'string' || !VIEW_RE.test(vname)) err(`${w2}: view must be a short name such as desktop, tablet or phone (got ${JSON.stringify(x.view)})`);
    const views = [];
    if (x.views != null && !Array.isArray(x.views)) err(`${w2}: views must be a list of { view, src }`);
    else for (const [q, v] of (x.views || []).entries()) {
      const w3 = `${w2}, view ${q + 1}`;
      if (!v || typeof v !== 'object') { err(`${w3}: must be { view, src }`); continue; }
      if (typeof v.view !== 'string' || !VIEW_RE.test(v.view)) { err(`${w3}: view must be a short name such as desktop, tablet or phone (got ${JSON.stringify(v.view)})`); continue; }
      if (v.view === vname || views.some((o) => o.view === v.view)) { err(`${w3}: the screen already has a ${v.view} view` + (v.view === vname ? ' (its own src; name that one with the screen\'s view)' : '')); continue; }
      const im2 = inline(v.src, base, `${w2}, ${v.view} view`); if (!im2) continue;
      const g2 = size(v, w3), vw = im2.w || (g2 && g2[0]), vh = im2.h || (g2 && g2[1]);
      if (!vw && /^(data|https?):/.test(v.src)) warn(`${w3}: give w and h (its size in pixels); the drawing layer assumes 16:10 without them`);
      views.push({ view: v.view, src: im2.src, w: vw || null, h: vh || null, alt: v.alt || '', caption: v.caption || '', file: fileOf(v.src, base) });
    }
    const out2 = { id, src: im.src, w: im.w || (given && given[0]) || null, h: im.h || (given && given[1]) || null, title: x.title || null, caption: x.caption || '', alt: x.alt || '', step: x.step != null ? x.step : null, kind, illustrative: !!x.illustrative, file: fileOf(x.src, base) };
    if (views.length || x.view != null) out2.view = vname;
    if (views.length) out2.views = views;
    return out2;
  }).filter(Boolean);
  if (!out.screens.length) warn(`${where}: no screen`);

  out.source = (st.source || []).map((s) => {
    if (!s || !s.path) { err(`${where}: a source entry has no path`); return null; }
    if (root) {
      const abs = resolve(root, s.path);
      if (!existsSync(abs)) err(`${where}: source ${s.path} does not exist under ${root}`);
      else if (s.line && statSync(abs).isFile()) {
        const lines = readFileSync(abs, 'utf8').split('\n').length;
        if (s.line > lines) err(`${where}: source ${s.path}:${s.line} is past the end of the file (${lines} lines)`);
      }
    }
    return { path: s.path, line: s.line || null, label: s.label || '', href: hrefOf(s.path, s.line) };
  }).filter(Boolean);
  return out;
});
if (!stories.length) err('stories.js has no story');
if (!root) warn('no --root: the source paths were not checked');

// personas: those of stories.js, then the model's people who are actors
const personas = [];
for (const id of [...personaIn.keys(), ...usedActors]) {
  if (personas.some((p) => p.id === id)) continue;
  const p = personaIn.get(id) || {}, n = nodes.get(id) || {};
  personas.push({ id, name: p.name || n.name || id, desc: p.desc || n.desc || '', goals: p.goals || [], model: n.type === 'person' });
}

// ---------- notes sent back by colleagues ----------
function blockJSON(text, name, varName) {
  const B = `/* BEGIN ${name} */`, Z = `/* END ${name} */`, b = text.indexOf(B);
  if (b < 0) return undefined;
  const e = text.indexOf(Z, b); if (e < 0) throw new Error(`its ${name} block is cut off`);
  return JSON.parse(text.slice(b + B.length, e).trim().replace(new RegExp('^window\\.' + varName + '\\s*=\\s*'), '').replace(/;\s*$/, ''));
}
const notes = new Map();
for (const f of notesFiles) {
  if (!existsSync(f)) { err(`--notes: no such file ${f}`); continue; }
  let list;
  try {
    const t = readFileSync(f, 'utf8'), fromPage = blockJSON(t, 'NOTES', 'STORY_NOTES');
    list = fromPage !== undefined ? fromPage : (() => { const j = JSON.parse(t); return Array.isArray(j) ? j : j.notes; })();
  } catch (e) { err(`--notes ${f}: ${e.message}`); continue; }
  if (!Array.isArray(list)) { err(`--notes ${f}: no notes in it`); continue; }
  let skipped = 0;
  for (const n of list) {
    if (!n || typeof n.id !== 'string') { skipped++; continue; }
    const o = notes.get(n.id);
    if (o && !(Date.parse(n.updated) > Date.parse(o.updated))) continue;
    notes.set(n.id, n);
  }
  if (skipped) warn(`--notes ${f}: ${skipped} entries are not notes`);
}
const key = S.key || slug(project) + '-stories';
const kept = [...notes.values()].filter((n) => !n.deleted).filter((n) => {
  const st = stories.find((s) => s.id === n.story);
  if (!st) { warn(`note ${n.id}: its story ${n.story} is not on this page; left out`); return false; }
  const sc = st.screens.find((s) => s.id === n.screen);
  if (!sc) warn(`note ${n.id}: story ${n.story} has no screen ${n.screen} any more; the note stays, without its drawing`);
  else if (n.view && n.view !== (sc.view || 'desktop') && !(sc.views || []).some((v) => v.view === n.view)) warn(`note ${n.id}: screen ${n.screen} of ${n.story} has no ${n.view} view any more; the note shows on its ${sc.view || 'desktop'} view`);
  return true;
}).map((n) => ({ ...n, page: key }));

// ---------- report, write ----------
for (const w of warnings) console.log('warning: ' + w);
for (const e of errors) console.error('error: ' + e);
const nScreens = stories.reduce((a, s) => a + s.screens.length, 0);
const nViews = stories.reduce((a, s) => a + s.screens.filter((x) => (x.views || []).length).length, 0);
console.log(`${stories.length} stories, ${personas.length} people, ${nScreens} screens (${stories.reduce((a, s) => a + s.screens.filter((x) => x.illustrative).length, 0)} illustrative${nViews ? `, ${nViews} in several views` : ''})` +
  (notesFiles.length ? `, ${kept.length} ${kept.length === 1 ? 'note' : 'notes'} embedded` : '') + `; ${errors.length} errors, ${warnings.length} warnings`);
if (errors.length) process.exit(1);
if (checkOnly) process.exit(0);

const data = { formatVersion: PAGE_FORMAT, project, summary: S.summary || '', key, generated: new Date().toISOString(), personas, stories };
if (S.explorer) data.explorer = S.explorer;
// the IRIs of the architecture's graph (its base and the model's IRI), as the explorer exports it: the stories' graph
// (stories-rdf.mjs, the page's Download ▾ → RDF graph) uses the same base, so its links land on the explorer's resources
if (M) {
  const tpl = join(HERE, '..', '..', 'architecture-explorer', 'templates', 'explorer.html');
  try {
    const code = (readFileSync(tpl, 'utf8').match(/<script id="rdf">([\s\S]*?)<\/script>/) || [])[1];
    if (!code) throw new Error('no <script id="rdf"> block in ' + tpl);
    const sb = { window: {}, encodeURIComponent }; vm.createContext(sb);
    vm.runInContext(code, sb, { filename: 'rdf.js' });
    const g = sb.window.archRdf(M);
    data.rdf = { base: g.base, model: g.modelIri };
  } catch (e) { console.log('warning: the base of the RDF IRIs could not be worked out (' + e.message + '); the stories\' graph will use a URN of its own'); }
}
const js = (v) => JSON.stringify(v, null, 1).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
function put(html, name, body) {
  const B = `/* BEGIN ${name} */`, Z = `/* END ${name} */`, b = html.indexOf(B), e = html.indexOf(Z, b);
  if (b < 0 || e < 0) { console.error(`the template has no ${name} block`); process.exit(1); }
  return html.slice(0, b + B.length) + '\n' + body + '\n' + html.slice(e);
}
let html = readFileSync(TEMPLATE, 'utf8');
// the version stamp (update-communications.mjs reads it): the plugin's version, and the template's fingerprint with its
// line endings normalised
{
  let version = 'unknown';
  try { version = JSON.parse(readFileSync(join(HERE, '..', '..', '..', '.claude-plugin', 'plugin.json'), 'utf8')).version || version; } catch (e) { /* not inside the plugin */ }
  const eol = html.includes('\r\n') ? '\r\n' : '\n', sha = createHash('sha256').update(html.replace(/\r\n/g, '\n')).digest('hex').slice(0, 12);
  const meta = '<meta name="generator" content="c4-model-agentic-plugin ' + version + '">' + eol + '<meta name="c4-page" content="stories; format ' + PAGE_FORMAT + '; template sha256:' + sha + '">' + eol;
  const end = html.search(/<\/head>/i);   // only in the <head>: the scripts may hold such text in strings
  let head = html.slice(0, end).replace(/<meta name="(generator|c4-page)" content="[^"]*">\r?\n?/g, '');
  head = /<meta charset="utf-8">\r?\n/i.test(head) ? head.replace(/<meta charset="utf-8">\r?\n/i, (m) => m + meta) : head.replace(/<head>\r?\n?/i, (m) => m + meta);
  html = head + html.slice(end);
}
html = put(html, 'STORIES', 'window.STORIES = ' + js(data) + ';');
html = put(html, 'NOTES', 'window.STORY_NOTES = ' + js(kept) + ';');
html = html.replace('<title>User stories</title>', '<title>' + project.replace(/[<&>]/g, (c) => ({ '<': '&lt;', '&': '&amp;', '>': '&gt;' }[c])) + ' · User stories</title>');
writeFileSync(outFile, html);
console.log(`wrote ${relative(process.cwd(), outFile)} (${(Buffer.byteLength(html) / 1024).toFixed(0)} KB)`);
if (rdfOut) {
  const r = spawnSync(process.execPath, [join(HERE, 'stories-rdf.mjs'), outFile].concat(modelFile ? ['--model', modelFile] : [], withFeedback ? ['--with-feedback'] : []), { stdio: 'inherit' });
  if (r.status !== 0) process.exit(1);
}
