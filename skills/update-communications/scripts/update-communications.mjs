#!/usr/bin/env node
// update-communications.mjs: brings the pages this plugin made up to its current version.
//
// Usage: node update-communications.mjs <communications dir | project dir | page.html | export.zip> [options]
//   --dry-run            inventory and plan only: nothing is written (the report is printed)
//   --backup <dir>       where the old files go first (default: <communications>/.backup-<date>/, or next to a single file)
//   --no-backup          do not back up (not recommended)
//   --only <kinds>       explorer, stories, deck, history (comma-separated)
//   --root <dir>         the project root, for check-model's and build-stories' source checks (default: the folder that
//                        holds communications/, when the model's paths are found there)
//   --model <model.js>   the explorer's model, for a single user stories page (its journeys come from the model)
//   --prefer-page        when an explorer page's model differs from model.js (edited in the page and saved), take the page's
//   --prefer-source      … or take model.js. Without either, model.js wins and the page's model is kept as model.from-page.js
//   --force              rebuild pages already stamped with this version and template
//   --report <file>      where to write the report (default: update-report.md in the communications folder)
//   --json               print the result as JSON (for agents)
//
// What it does, per page:
//   inventory  which plugin version and template built each page (<meta name="generator">, <meta name="c4-page">; a page
//              without them was built before the stamps, so before 0.1.0 was released), and which sources exist
//   recover    sources that only the page holds: the explorer's MODEL block (edits made in the page included) → model.js,
//              its embedded history → history.json; a user stories page's data → stories.js and img/, and the readers'
//              notes in it → notes-from-page.json, so their feedback is kept. A deck's source is not in its page.
//   migrate    model.js and stories.js through migrations.mjs, logged
//   rebuild    every page with the current templates (build-explorer.mjs with --history and --root, build-stories.mjs with
//              --notes, the deck's build.py), then the checks the builders run, and check-coherence.mjs if this plugin has it
//   report     update-report.md: before and after, what was kept, recovered, migrated, and what could not be updated
// A single page is updated in place, after a backup. An Everything ZIP (export ▾ → Everything) is updated into
// <name>-updated.zip next to it; the original stays as it is.
//
// Exit code: 0 = done (or nothing to do), 1 = a page could not be rebuilt or a check failed, 2 = usage.
import { readFileSync, writeFileSync, existsSync, statSync, mkdirSync, readdirSync, copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { dirname, resolve, join, relative, basename, extname, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { inflateRawSync, deflateRawSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import vm from 'node:vm';
import { MODEL_MIGRATIONS, STORIES_MIGRATIONS, migrate } from './migrations.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const PLUGIN = resolve(HERE, '..', '..', '..');
const P = (...p) => join(PLUGIN, ...p);
export const TOOLS = {
  explorerBuild: P('skills', 'architecture-explorer', 'scripts', 'build-explorer.mjs'),
  explorerTemplate: P('skills', 'architecture-explorer', 'templates', 'explorer.html'),
  coherence: P('skills', 'architecture-explorer', 'scripts', 'check-coherence.mjs'),
  storiesBuild: P('skills', 'user-stories', 'scripts', 'build-stories.mjs'),
  storiesTemplate: P('skills', 'user-stories', 'templates', 'stories.html'),
  deckBuild: P('skills', 'project-deck', 'scripts', 'build.py'),
  deckDiagrams: P('skills', 'project-deck', 'scripts', 'diagrams.py'),
  deckCss: P('skills', 'project-deck', 'vendor', 'reveal-5.1.0.min.css'),
};
export const VERSION = (() => { try { return JSON.parse(readFileSync(P('.claude-plugin', 'plugin.json'), 'utf8')).version || 'unknown'; } catch (e) { return 'unknown'; } })();
const sha12 = (text) => createHash('sha256').update(String(text).replace(/\r\n/g, '\n')).digest('hex').slice(0, 12);
const fileSha = (f) => { try { return sha12(readFileSync(f, 'utf8')); } catch (e) { return null; } };
export const CURRENT = { explorer: fileSha(TOOLS.explorerTemplate), stories: fileSha(TOOLS.storiesTemplate), deck: fileSha(TOOLS.deckBuild) };

// ---------------------------------------------------------------- reading pages
// the stamp of a page: { version, kind, format, template } (null fields when the page has none)
export function readStamp(html) {
  const head = html.slice(0, Math.max(0, html.search(/<\/head>/i)) || 4000);
  const gen = (head.match(/<meta name="generator" content="c4-model-agentic-plugin ([^"]+)">/) || [])[1] || null;
  const pg = (head.match(/<meta name="c4-page" content="([^"]*)">/) || [])[1] || '';
  const kind = (pg.match(/^\s*([a-z-]+)/) || [])[1] || null, format = Number((pg.match(/format (\d+)/) || [])[1]) || null;
  const template = (pg.match(/template sha256:([0-9a-f]+)/) || [])[1] || null;
  return { version: gen && /^\d/.test(gen) ? gen : null, kind: kind || kindOf(html), format, template };
}
// what a page is, from its blocks when it has no stamp
export function kindOf(html) {
  if (html.includes('/* BEGIN MODEL */') && /window\.MODEL\s*=/.test(html)) return 'explorer';
  if (html.includes('/* BEGIN STORIES */')) return 'stories';
  if (/class="reveal"/.test(html)) return 'deck';
  return null;
}
function block(text, name) {
  const B = '/* BEGIN ' + name + ' */', Z = '/* END ' + name + ' */', b = text.indexOf(B), e = text.indexOf(Z, b);
  return b < 0 || e < 0 ? null : text.slice(b + B.length, e).trim();
}
function evalWindow(code, key, filename) {
  const sb = { window: {} }; vm.createContext(sb);
  vm.runInContext(code, sb, { filename, timeout: 5000 });
  return sb.window[key] === undefined ? null : JSON.parse(JSON.stringify(sb.window[key]));
}
// the explorer page's model: { text (the block as written), model }
export function pageModel(html) {
  const t = block(html, 'MODEL'); if (!t) return null;
  try { return { text: t, model: evalWindow(t, 'MODEL', 'MODEL block') }; } catch (e) { return { text: t, model: null, error: e.message }; }
}
// the explorer page's embedded history (window.ARCH_HISTORY), or null
export function pageHistory(html) {
  const t = block(html, 'HISTORY'); if (!t) return null;
  const m = t.match(/window\.ARCH_HISTORY\s*=\s*/); if (!m) return null;
  const start = m.index + m[0].length, nl = t.indexOf('\n', start), line = (nl < 0 ? t.slice(start) : t.slice(start, nl)).trim().replace(/;\s*$/, '');
  try { const h = JSON.parse(line); return h && h.format === 'c4-architecture-history' ? h : null; } catch (e) { return null; }
}
function storiesData(html) { const t = block(html, 'STORIES'); if (!t) return null; try { return evalWindow(t, 'STORIES', 'STORIES block'); } catch (e) { return null; } }
function storiesNotes(html) { const t = block(html, 'NOTES'); if (!t) return []; try { return evalWindow(t, 'STORY_NOTES', 'NOTES block') || []; } catch (e) { return []; } }
const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, key) => { o[key] = x[key]; return o; }, {}) : x));
function modelFile(file) { try { return evalWindow(readFileSync(file, 'utf8'), 'MODEL', file); } catch (e) { return null; } }
const modelJs = (m) => 'window.MODEL = ' + JSON.stringify(m, null, 2).replace(/<\//g, '<\\/') + ';\n';

// ---------------------------------------------------------------- recovering stories.js from a stories page
const EXT = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/gif': '.gif', 'image/webp': '.webp', 'image/svg+xml': '.svg', 'image/avif': '.avif' };
function dataUri(src) { const m = /^data:([^;,]+)(;base64)?,(.*)$/s.exec(src || ''); if (!m) return null; return { type: m[1], bytes: m[2] ? Buffer.from(m[3], 'base64') : Buffer.from(decodeURIComponent(m[3]), 'utf8') }; }
// the page's data back to the stories.js format (references/stories-format.md): derived fields dropped, pictures written
// to img/ under their original file names when the page kept them
export function storiesFromPage(data, imgDir, write) {
  const files = [], used = new Map();   // name → the picture's hash: the same picture twice is one file
  const pic = (src, file, fallback) => {
    const d = dataUri(src); if (!d) return src;   // a link (https:, a path) stays as it is
    const h = createHash('sha256').update(d.bytes).digest('hex');
    let name = file && !/[\\:]/.test(file) ? file.replace(/^\.?\//, '') : 'img/' + fallback + (EXT[d.type] || '.bin');
    if (!name.startsWith('img/')) name = 'img/' + basename(name);
    while (used.has(name) && used.get(name) !== h) name = name.replace(/(\.\w+)$/, '-2$1');
    if (used.get(name) === h) return name;
    used.set(name, h); files.push(name);
    if (write) { mkdirSync(dirname(join(imgDir, '..', name)), { recursive: true }); writeFileSync(join(imgDir, '..', name), d.bytes); }
    return name;
  };
  const S = { project: data.project };
  if (data.summary) S.summary = data.summary;
  if (data.key) S.key = data.key;
  if (data.explorer) S.explorer = data.explorer;
  // every persona as the page shows it: stories.js may give a model's person its own name, description and goals
  const own = (data.personas || []).map((p) => { const o = { id: p.id, name: p.name }; if (p.desc) o.desc = p.desc; if ((p.goals || []).length) o.goals = p.goals; return o; });
  if (own.length) S.personas = own;
  S.stories = (data.stories || []).map((st) => {
    const o = { id: st.id, title: st.title, actor: st.actor, want: st.want };
    if (st.soThat) o.soThat = st.soThat;
    if (st.scenario) { o.scenario = st.scenario; if (Array.isArray(st.range)) o.steps = st.range; }
    for (const f of st.ownFacts || []) if (st[f] != null) o[f] = st[f];
    if (!st.scenario) for (const f of ['goal', 'trigger', 'preconditions', 'outcome']) if (st[f] != null) o[f] = st[f];
    if ((st.acceptance || []).length) o.acceptance = st.acceptance;
    o.screens = (st.screens || []).map((sc) => {
      const x = { id: sc.id, src: pic(sc.src, sc.file, st.id + '-' + sc.id) };
      for (const k of ['title', 'caption', 'alt']) if (sc[k]) x[k] = sc[k];
      if (sc.step != null) x.step = sc.step;
      if (sc.kind) x.kind = sc.kind;
      if (sc.illustrative) x.illustrative = true;
      if (sc.view) x.view = sc.view;
      if (sc.w && sc.h && !/^data:image\/(png|jpeg|gif|webp)/.test(sc.src || '')) { x.w = sc.w; x.h = sc.h; }
      if ((sc.views || []).length) x.views = sc.views.map((v) => { const y = { view: v.view, src: pic(v.src, v.file, st.id + '-' + sc.id + '-' + v.view) }; if (v.w && v.h) { y.w = v.w; y.h = v.h; } if (v.alt) y.alt = v.alt; if (v.caption) y.caption = v.caption; return y; });
      return x;
    });
    if ((st.source || []).length) o.source = st.source.map((s) => { const y = { path: s.path }; if (s.line) y.line = s.line; if (s.label) y.label = s.label; return y; });
    if (st.notes) o.notes = st.notes;
    if (st.status) o.status = st.status;
    if ((st.tags || []).length) o.tags = st.tags;
    return o;
  });
  return { stories: S, files };
}
const storiesJs = (S) => '// Recovered from the user stories page by update-communications.mjs. Edit it and rebuild with build-stories.mjs.\nwindow.STORIES = ' + JSON.stringify(S, null, 2).replace(/<\//g, '<\\/') + ';\n';

// ---------------------------------------------------------------- zip (read: stored and deflated entries; write: deflated)
export function unzip(buf) {
  let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('not a ZIP file (no end of central directory)');
  const n = buf.readUInt16LE(e + 10); let p = buf.readUInt32LE(e + 16); const out = [];
  for (let i = 0; i < n; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('a broken ZIP central directory');
    const meth = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nlen).toString('utf8');
    const lp = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28), raw = buf.slice(lp, lp + csize);
    if (!name.endsWith('/')) out.push({ name, data: meth === 8 ? inflateRawSync(raw) : meth === 0 ? raw : (() => { throw new Error(name + ': compression method ' + meth + ' is not supported'); })() });
    p += 46 + nlen + xlen + clen;
  }
  return out;
}
const CRC = new Uint32Array(256).map((_, i) => { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b) => { let r = 0xffffffff; for (const x of b) r = CRC[(r ^ x) & 0xff] ^ (r >>> 8); return (r ^ 0xffffffff) >>> 0; };
export function zip(entries) {
  const d = new Date(), time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  const parts = [], central = []; let off = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name, 'utf8'), raw = e.data, def = deflateRawSync(raw), store = def.length >= raw.length, body = store ? raw : def, crc = crc32(raw);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(store ? 0 : 8, 8); h.writeUInt16LE(time, 10); h.writeUInt16LE(date, 12);
    h.writeUInt32LE(crc, 14); h.writeUInt32LE(body.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(name.length, 26);
    parts.push(h, name, body);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(store ? 0 : 8, 10); c.writeUInt16LE(time, 12); c.writeUInt16LE(date, 14);
    c.writeUInt32LE(crc, 16); c.writeUInt32LE(body.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(name.length, 28); c.writeUInt32LE(off, 42);
    central.push(c, name); off += 30 + name.length + body.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, end]);
}

// ---------------------------------------------------------------- helpers
const exists = (f) => { try { return existsSync(f); } catch (e) { return false; } };
const isDir = (f) => exists(f) && statSync(f).isDirectory();
function walk(dir, skip = () => false) {
  const out = [];
  for (const n of readdirSync(dir)) { const f = join(dir, n); if (skip(f, n)) continue; if (statSync(f).isDirectory()) out.push(...walk(f, skip)); else out.push(f); }
  return out;
}
function python() { for (const p of ['python', 'python3', 'py']) { const r = spawnSync(p, ['--version'], { encoding: 'utf8' }); if (r.status === 0) return p; } return null; }
function run(cmd, args, cwd) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 64 << 20 });
  const text = (r.stdout || '') + (r.stderr || '');
  return { code: r.status == null ? 2 : r.status, text, lines: text.split(/\r?\n/).filter(Boolean) };
}
const summary = (r) => r.lines.filter((l) => /^(OK|ERROR|WARNING|WROTE|HISTORY|RETE|wrote|warning|error|HINTS|ISSUE|WARN)\b/.test(l) || /\d+ errors?, \d+ warnings?/.test(l)).slice(0, 40);
// does the model's `path` resolve under root? (the share of a sample of paths that exist)
function pathsUnder(model, root) {
  const ps = []; (function walkM(o) { if (!o || typeof o !== 'object') return; if (Array.isArray(o)) return o.forEach(walkM); if (typeof o.path === 'string' && !/^(https?|data):/.test(o.path)) ps.push(o.path); Object.values(o).forEach(walkM); })(model);
  const sample = ps.slice(0, 40); if (!sample.length) return 0;
  return sample.filter((p) => exists(resolve(root, p))).length / sample.length;
}
function vlabel(st, kind) {
  if (!st || !st.version) return 'before 0.1.0 (no version stamp)';
  return st.version + (st.template ? ' · template ' + st.template + (CURRENT[kind] && st.template === CURRENT[kind] ? ' (current)' : '') : '');
}
const upToDate = (st, kind) => !!(st && st.version === VERSION && st.template && st.template === CURRENT[kind]);
const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, '').replace('T', '-');

// ---------------------------------------------------------------- the CHANGELOG between two versions
const vcmp = (a, b) => { const x = String(a).split(/[.-]/).map((n) => parseInt(n, 10) || 0), y = String(b).split(/[.-]/).map((n) => parseInt(n, 10) || 0); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
export function newSince(before) {
  let text = ''; try { text = readFileSync(P('CHANGELOG.md'), 'utf8').replace(/\r\n/g, '\n'); } catch (e) { return []; }
  const out = [], re = /^## \[([^\]]+)\][^\n]*\n([\s\S]*?)(?=^## \[|^\[[^\]]+\]:|(?![\s\S]))/gm; let m;
  while ((m = re.exec(text))) {
    const v = m[1]; if (!/^\d/.test(v)) continue;
    if (before && vcmp(v, before) <= 0) continue;
    if (vcmp(v, VERSION) > 0) continue;
    const items = (m[2].match(/^- \*\*([^*]+)\*\*/gm) || []).map((s) => s.replace(/^- \*\*|\*\*$/g, ''));
    const heads = (m[2].match(/^### (.+)$/gm) || []).map((s) => s.slice(4));
    out.push({ version: v, sections: heads, items });
  }
  return out;
}

// ---------------------------------------------------------------- inventory
// a communications folder, a page, or a ZIP → the list of items to update
export function inventory(input, opt = {}) {
  const abs = resolve(input);
  if (!exists(abs)) throw new Error('not found: ' + input);
  if (isDir(abs)) {
    const comms = isDir(join(abs, 'communications')) ? join(abs, 'communications') : abs;
    const root = opt.root ? resolve(opt.root) : dirname(comms);
    const items = [];
    const ex = join(comms, 'architecture-explorer'), hi = join(comms, 'architecture-history'), us = join(comms, 'user-stories'), dk = join(comms, 'project-deck');
    if (isDir(ex)) items.push(explorerItem({ dir: ex, page: join(ex, 'index.html'), model: join(ex, 'model.js'), history: join(hi, 'history.json'), root, inFolder: true }));
    if (isDir(hi)) items.push(historyItem(join(hi, 'history.json')));
    if (isDir(us)) items.push(storiesItem({ dir: us, page: join(us, 'index.html'), stories: join(us, 'stories.js'), model: opt.model ? resolve(opt.model) : join(ex, 'model.js'), root, inFolder: true }));
    if (isDir(dk)) items.push(deckItem({ dir: dk, page: join(dk, 'index.html'), src: join(dk, 'src') }));
    if (exists(join(comms, 'project-brief.md'))) items.push({ kind: 'brief', name: 'project-brief.md', file: join(comms, 'project-brief.md'), plan: ['kept as it is (text, no build)'], actions: [] });
    return { type: 'folder', comms, root, items };
  }
  if (/\.zip$/i.test(abs)) return { type: 'zip', zip: abs, items: [{ kind: 'zip', name: basename(abs), file: abs, plan: ['unpack, update the explorer inside, write ' + basename(abs).replace(/\.zip$/i, '') + '-updated.zip next to it (the original stays)'], actions: [] }] };
  const html = readFileSync(abs, 'utf8'), k = kindOf(html) || readStamp(html).kind;
  const dir = dirname(abs);
  if (k === 'explorer') return { type: 'page', items: [explorerItem({ dir, page: abs, single: true, root: opt.root ? resolve(opt.root) : null })] };
  if (k === 'stories') return { type: 'page', items: [storiesItem({ dir, page: abs, single: true, model: opt.model ? resolve(opt.model) : join(dir, '..', 'architecture-explorer', 'model.js'), root: opt.root ? resolve(opt.root) : null })] };
  if (k === 'deck') return { type: 'page', items: [deckItem({ dir, page: abs, single: true })] };
  throw new Error(basename(abs) + ' is not a page this plugin made (no explorer, user stories or deck blocks)');
}

function explorerItem(o) {
  const it = { kind: 'explorer', name: o.single ? basename(o.page) : 'architecture-explorer/', ...o, plan: [], notes: [], actions: [] };
  const html = exists(o.page) ? readFileSync(o.page, 'utf8') : null;
  it.before = html ? readStamp(html) : null;
  const pm = html ? pageModel(html) : null, fm = !o.single && exists(o.model) ? modelFile(o.model) : null;
  it.hasPage = !!html; it.hasSource = !!fm;
  if (!html && !fm) { it.skip = 'no index.html and no model.js'; return it; }
  if (fm && pm && pm.model && canon(fm) !== canon(pm.model)) it.conflict = true;
  it.source = o.single ? 'page' : fm ? 'model.js' : pm && pm.model ? 'page' : null;
  if (!it.source) { it.skip = 'the page has no readable MODEL block, and there is no model.js'; return it; }
  const model = it.source === 'page' ? pm.model : fm;
  it.migrations = migrate(JSON.parse(JSON.stringify(model)), MODEL_MIGRATIONS);
  it.embeddedHistory = html ? pageHistory(html) : null;
  it.historyFile = o.history && exists(o.history) ? o.history : null;
  it.useRoot = o.root && pathsUnder(model, o.root) >= 0.8 ? o.root : null;
  it.upToDate = upToDate(it.before, 'explorer') && !it.conflict && !it.migrations.length;
  it.plan.push('built by: ' + vlabel(it.before, 'explorer'));
  if (it.source === 'page' && !o.single) it.plan.push('recover model.js from the page (there is none)');
  if (o.single) it.plan.push('the model: the page\'s own MODEL block (edits made in the page included)');
  if (it.conflict) it.plan.push('CONFLICT: the page\'s model differs from model.js (edited in the page and saved?). ' + (o.prefer === 'page' ? 'Taking the page\'s (--prefer-page); model.js is backed up.' : o.prefer === 'source' ? 'Taking model.js (--prefer-source).' : 'model.js wins; the page\'s model is kept as model.from-page.js. Choose with --prefer-page or --prefer-source.'));
  it.migrations.forEach((m) => it.plan.push('migrate: ' + m.what));
  if (it.historyFile) it.plan.push('history: ' + relative(o.dir, it.historyFile).split(sep).join('/') + ' (' + safeVersions(it.historyFile) + ' versions)');
  else if (it.embeddedHistory) it.plan.push('history: the ' + it.embeddedHistory.versions.length + ' versions embedded in the page' + (o.single ? '' : ' (also written to architecture-history/history.json)'));
  if (it.useRoot) it.plan.push('check source paths against the project root (' + it.useRoot + ')');
  else if (!o.single) it.plan.push('source paths not checked (the model\'s paths were not found under ' + o.root + '; pass --root)');
  it.plan.push(it.upToDate ? 'up to date: nothing to rebuild (--force rebuilds it)' : 'rebuild index.html with the current template' + (o.single ? '' : ', and architecture.jsonld / .ttl (.rete when the rete builder is installed)'));
  return it;
}
function safeVersions(f) { try { return JSON.parse(readFileSync(f, 'utf8')).versions.length; } catch (e) { return '?'; } }
function historyItem(file) {
  const it = { kind: 'history', name: 'architecture-history/', file, plan: [], actions: [] };
  if (!exists(file)) { it.skip = 'no history.json'; return it; }
  try {
    const h = JSON.parse(readFileSync(file, 'utf8'));
    it.before = { version: (String(h.generator || '').match(/(\d+\.\d+\.\d+)/) || [])[1] || null, format: h.formatVersion || null };
    it.plan.push('history.json: format ' + (h.formatVersion || '?') + ', ' + (h.versions || []).length + ' versions' + (h.demo ? ', demonstration data' : '') + ', made by ' + (h.generator || '?'));
    it.plan.push(h.formatVersion === 1 ? 'kept: format 1 is current; it is embedded again in the rebuilt explorer' : 'UNKNOWN FORMAT ' + h.formatVersion + ': kept as it is; regenerate it with arch-history.mjs timeline');
  } catch (e) { it.skip = 'history.json is not readable: ' + e.message; }
  return it;
}
function storiesItem(o) {
  const it = { kind: 'stories', name: o.single ? basename(o.page) : 'user-stories/', ...o, plan: [], notes: [], actions: [] };
  const html = exists(o.page) ? readFileSync(o.page, 'utf8') : null;
  it.before = html ? readStamp(html) : null;
  const data = html ? storiesData(html) : null;
  it.pageNotes = html ? storiesNotes(html) : [];
  it.hasSource = !o.single && exists(o.stories);
  if (!html && !it.hasSource) { it.skip = 'no index.html and no stories.js'; return it; }
  it.source = it.hasSource ? 'stories.js' : data ? 'page' : null;
  if (!it.source) { it.skip = 'the page has no readable STORIES block, and there is no stories.js'; return it; }
  let S = null;
  if (it.source === 'stories.js') { try { S = evalWindow(readFileSync(o.stories, 'utf8'), 'STORIES', o.stories); } catch (e) { it.skip = 'stories.js does not run: ' + e.message; return it; } }
  else S = storiesFromPage(data, null, false).stories;
  it.migrations = migrate(JSON.parse(JSON.stringify(S)), STORIES_MIGRATIONS);
  it.hasModel = !!(o.model && exists(o.model));
  it.useRoot = o.root ? o.root : null;
  it.upToDate = upToDate(it.before, 'stories') && !it.migrations.length;
  it.plan.push('built by: ' + vlabel(it.before, 'stories'));
  if (it.source === 'page') it.plan.push('recover stories.js and its pictures (img/) from the page' + (o.single ? ' (into a working folder)' : ''));
  it.migrations.forEach((m) => it.plan.push('migrate: ' + m.what));
  if (it.pageNotes.length) it.plan.push('keep the ' + it.pageNotes.length + ' reader note' + (it.pageNotes.length === 1 ? '' : 's') + ' in the page (saved as notes-from-page.json and built back in)');
  if (!it.hasModel) it.plan.push('NO MODEL: the explorer\'s model.js was not found' + (o.model ? ' at ' + o.model : '') + '; the journeys need it (pass --model)');
  it.plan.push(it.upToDate ? 'up to date: nothing to rebuild (--force rebuilds it)' : it.hasModel || !(S.stories || []).some((s) => s.scenario) ? 'rebuild the page with the current template' : 'cannot rebuild without the model');
  return it;
}
function deckItem(o) {
  const it = { kind: 'deck', name: o.single ? basename(o.page) : 'project-deck/', ...o, plan: [], notes: [], actions: [] };
  const html = exists(o.page) ? readFileSync(o.page, 'utf8') : null;
  it.before = html ? readStamp(html) : null;
  it.hasSource = !!(o.src && exists(join(o.src, 'deck.src.html')));
  it.plan.push('built by: ' + vlabel(it.before, 'deck'));
  if (!it.hasSource) { it.skip = 'no source (src/deck.src.html): a deck page does not carry its source, so it stays as it is'; it.plan.push(it.skip); return it; }
  it.copies = ['build.py', 'diagrams.py', 'reveal-5.1.0.min.css'].filter((f) => exists(join(o.src, f)));
  it.figures = exists(join(o.src, 'figures.py'));
  it.upToDate = upToDate(it.before, 'deck');
  if (it.copies.length) it.plan.push('refresh the copies in src/ from the plugin: ' + it.copies.join(', '));
  if (it.figures) it.plan.push('run src/figures.py again (the project\'s figures script, with the refreshed diagrams.py)');
  it.plan.push(it.upToDate ? 'up to date: nothing to rebuild (--force rebuilds it)' : 'rebuild index.html (and artifact.html) with build.py');
  return it;
}

// ---------------------------------------------------------------- applying
function backupTo(files, backupDir, base) {
  for (const f of files) { if (!exists(f) || isDir(f)) continue; const to = join(backupDir, relative(base, f)); mkdirSync(dirname(to), { recursive: true }); copyFileSync(f, to); }
}
function applyExplorer(it, opt) {
  if (it.skip || (it.upToDate && !opt.force)) return;
  const work = it.single ? mkdtempSync(join(tmpdir(), 'c4-update-')) : it.dir;
  const html = it.hasPage ? readFileSync(it.page, 'utf8') : null, pm = html ? pageModel(html) : null;
  let model, text;
  const takePage = it.source === 'page' || (it.conflict && opt.prefer === 'page');
  if (takePage) { model = pm.model; text = pm.text; } else { model = modelFile(it.model); text = readFileSync(it.model, 'utf8'); }
  if (it.conflict && !takePage && pm && pm.text) { writeFileSync(join(it.dir, 'model.from-page.js'), pm.text.trim() + '\n'); it.actions.push('kept the page\'s own model as model.from-page.js (it differed from model.js)'); }
  const log = migrate(model, MODEL_MIGRATIONS);
  const modelPath = it.single ? join(work, 'model.js') : it.model;
  if (log.length) { writeFileSync(modelPath, modelJs(model)); it.actions.push('migrated the model (' + log.map((l) => l.id).join(', ') + '); model.js rewritten as JSON, so comments in it are gone (the backup has the original)'); }
  else if (takePage || it.single) { writeFileSync(modelPath, text.trim() + '\n'); if (!it.single) it.actions.push(it.source === 'page' ? 'recovered model.js from the page' : 'model.js replaced by the page\'s model (--prefer-page)'); }
  let hist = it.historyFile;
  if (!hist && it.embeddedHistory) {
    // a single page or a ZIP keeps its history inside the page only; a folder gets architecture-history/history.json back
    const loose = it.single || it.inZip;
    hist = loose ? join(mkdtempSync(join(tmpdir(), 'c4-update-h-')), 'history.json') : join(dirname(it.dir), 'architecture-history', 'history.json');
    mkdirSync(dirname(hist), { recursive: true }); writeFileSync(hist, JSON.stringify(it.embeddedHistory, null, 2) + '\n');
    if (!loose) it.actions.push('recovered architecture-history/history.json from the page');
  }
  const out = it.single ? join(work, 'index.html') : it.page;
  const args = [TOOLS.explorerBuild, modelPath, out].concat(hist ? ['--history', hist] : [], it.useRoot ? ['--root', it.useRoot] : [], it.single ? ['--no-rdf', '--images-from', it.dir] : []);
  const r = run(process.execPath, args, it.dir);
  it.check = summary(r); it.code = r.code;
  if (r.code === 2 || !exists(out)) { it.failed = 'build-explorer.mjs wrote nothing:\n' + r.lines.slice(-6).join('\n'); return; }
  if (it.single) { copyFileSync(out, it.page); rmSync(work, { recursive: true, force: true }); }
  it.after = readStamp(readFileSync(it.page, 'utf8'));
  it.actions.push('rebuilt ' + (it.single ? basename(it.page) : 'index.html') + (r.code === 1 ? ' (the model has errors: see the checks)' : ''));
  if (exists(TOOLS.coherence)) { const c = run(process.execPath, [TOOLS.coherence, it.page], it.dir); it.coherence = summary(c); }
}
function applyStories(it, opt) {
  if (it.skip || (it.upToDate && !opt.force)) return;
  if (!it.hasModel && it.source === 'page') {
    const S0 = storiesFromPage(storiesData(readFileSync(it.page, 'utf8')), null, false).stories;
    if ((S0.stories || []).some((s) => s.scenario)) { it.failed = 'no explorer model.js to rebuild the journeys from (pass --model <model.js>)'; return; }
  }
  const work = it.single ? mkdtempSync(join(tmpdir(), 'c4-update-')) : it.dir;
  const html = exists(it.page) ? readFileSync(it.page, 'utf8') : null;
  let sFile = it.single ? join(work, 'stories.js') : it.stories;
  if (it.source === 'page') {
    const rec = storiesFromPage(storiesData(html), join(work, 'img'), true);
    const log = migrate(rec.stories, STORIES_MIGRATIONS);
    writeFileSync(sFile, storiesJs(rec.stories));
    it.actions.push('recovered stories.js' + (rec.files.length ? ' and ' + rec.files.length + ' picture' + (rec.files.length === 1 ? '' : 's') + ' in img/' : '') + (it.single ? ' (working copy)' : '') + (log.length ? '; migrated (' + log.map((l) => l.id).join(', ') + ')' : ''));
  } else {
    const S = evalWindow(readFileSync(sFile, 'utf8'), 'STORIES', sFile), log = migrate(S, STORIES_MIGRATIONS);
    if (log.length) { writeFileSync(sFile, storiesJs(S)); it.actions.push('migrated stories.js (' + log.map((l) => l.id).join(', ') + ')'); }
  }
  const notesFile = it.pageNotes.length ? join(work, 'notes-from-page.json') : null;
  if (notesFile) { writeFileSync(notesFile, JSON.stringify(it.pageNotes, null, 1) + '\n'); if (!it.single) it.actions.push('saved the page\'s ' + it.pageNotes.length + ' reader notes as notes-from-page.json'); }
  const out = it.single ? join(work, 'index.html') : it.page;
  const hadGraph = !it.single && (exists(join(it.dir, 'stories.jsonld')) || exists(join(it.dir, 'stories.ttl')));
  const args = [TOOLS.storiesBuild, sFile, out].concat(it.hasModel ? ['--model', it.model] : [], it.useRoot ? ['--root', it.useRoot] : [], notesFile ? ['--notes', notesFile] : [], hadGraph ? ['--rdf'] : []);
  const r = run(process.execPath, args, work);
  it.check = summary(r); it.code = r.code;
  if (r.code !== 0 || !exists(out)) { it.failed = 'build-stories.mjs failed:\n' + r.lines.slice(-8).join('\n'); return; }
  const kept = storiesNotes(readFileSync(out, 'utf8')).length;
  if (it.single) { copyFileSync(out, it.page); rmSync(work, { recursive: true, force: true }); }
  it.after = readStamp(readFileSync(it.page, 'utf8'));
  it.notesBefore = it.pageNotes.length; it.notesAfter = kept;
  it.actions.push('rebuilt ' + (it.single ? basename(it.page) : 'index.html') + (it.pageNotes.length ? ' with ' + kept + ' of ' + it.pageNotes.length + ' reader notes' : '') + (hadGraph ? ', and the stories graph' : ''));
}
function applyDeck(it, opt) {
  if (it.skip || (it.upToDate && !opt.force)) return;
  const py = python(); if (!py) { it.failed = 'no Python (python, python3 or py) to run build.py'; return; }
  for (const f of it.copies) { const from = f === 'build.py' ? TOOLS.deckBuild : f === 'diagrams.py' ? TOOLS.deckDiagrams : TOOLS.deckCss; copyFileSync(from, join(it.src, f)); }
  if (it.copies.length) it.actions.push('refreshed src/' + it.copies.join(', src/'));
  if (it.figures) {
    const f = run(py, ['-B', 'figures.py', 'figs.json'], it.src);
    if (f.code !== 0) { it.failed = 'figures.py failed:\n' + f.lines.slice(-6).join('\n'); return; }
    it.actions.push('ran figures.py');
  }
  const buildPy = exists(join(it.src, 'build.py')) ? 'build.py' : TOOLS.deckBuild;
  const r = run(py, ['-B', buildPy, 'deck.src.html'].concat(exists(join(it.src, 'figs.json')) ? ['--figs', 'figs.json'] : []), it.src);
  it.check = summary(r); it.code = r.code;
  if (r.code !== 0) { it.failed = 'build.py failed:\n' + r.lines.slice(-6).join('\n'); return; }
  it.after = readStamp(readFileSync(it.page, 'utf8'));
  it.actions.push('rebuilt index.html and artifact.html');
}
function applyZip(it, opt) {
  const entries = unzip(readFileSync(it.file));
  const work = mkdtempSync(join(tmpdir(), 'c4-update-zip-'));
  for (const e of entries) { if (e.name.split('/').includes('..')) continue; const f = join(work, ...e.name.split('/')); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, e.data); }
  const pageFile = entries.map((e) => e.name).find((n) => /(^|\/)index\.html$/.test(n));
  if (!pageFile) { it.failed = 'no index.html in the ZIP'; return; }
  const dir = join(work, ...dirname(pageFile).split('/').filter((x) => x && x !== '.'));
  const html = readFileSync(join(dir, 'index.html'), 'utf8');
  if (kindOf(html) !== 'explorer') { it.failed = 'the ZIP\'s index.html is not an explorer page'; return; }
  it.before = readStamp(html);
  const ex = explorerItem({ dir, page: join(dir, 'index.html'), model: join(dir, 'model.js'), history: join(dir, 'history.json'), root: null, inFolder: true, inZip: true });
  applyExplorer(ex, { ...opt, force: true });
  it.actions.push(...ex.actions); it.check = ex.check; it.after = ex.after; it.migrations = ex.migrations;
  if (ex.failed) { it.failed = ex.failed; return; }
  // the graph files under the names the ZIP had (<project>-architecture.jsonld): the build wrote architecture.*
  for (const ext of ['jsonld', 'ttl']) {
    const built = join(dir, 'architecture.' + ext), had = readdirSync(dir).find((n) => n !== 'architecture.' + ext && n.endsWith('-architecture.' + ext));
    if (had && exists(built)) { copyFileSync(built, join(dir, had)); rmSync(built); }
  }
  const readme = join(dir, 'README.md');
  if (exists(readme)) writeFileSync(readme, readFileSync(readme, 'utf8').trimEnd() + '\n\nUpdated to c4-model-agentic-plugin ' + VERSION + ' by update-communications.mjs on ' + new Date().toISOString().slice(0, 10) + '. index.html and the graph are rebuilt; map.mmd and the SVG are from the old page: download them again from the updated page to refresh them.\n');
  const files = walk(work).map((f) => ({ name: relative(work, f).split(sep).join('/'), data: readFileSync(f) })).sort((a, b) => a.name.localeCompare(b.name));
  const out = it.file.replace(/\.zip$/i, '') + '-updated.zip';
  writeFileSync(out, zip(files));
  rmSync(work, { recursive: true, force: true });
  it.actions.push('wrote ' + basename(out) + ' (' + files.length + ' files); ' + basename(it.file) + ' is unchanged');
  it.out = out;
}

// ---------------------------------------------------------------- the report
export function report(inv, opt) {
  const L = [], now = new Date().toISOString().slice(0, 16).replace('T', ' ');
  // paths inside the communications folder (or the project) read relative to it
  const base = inv.comms ? dirname(inv.comms) : null;
  const rel = (s) => (base ? String(s).split(base + sep).join('').split(base).join('.') : String(s));
  const befores = inv.items.map((i) => i.before && i.before.version).filter(Boolean).sort(vcmp);
  const oldest = befores.length === inv.items.filter((i) => i.before).length ? befores[0] : null;
  L.push('# Update report', '');
  L.push((opt.dryRun ? 'Plan (dry run: nothing written)' : 'Updated') + ' to **c4-model-agentic-plugin ' + VERSION + '** on ' + now + ' UTC.');
  L.push('', 'Input: `' + (inv.comms || inv.zip || (inv.items[0] && inv.items[0].page) || '') + '`' + (inv.backup ? '. Backup of the old files: `' + rel(inv.backup) + '`.' : opt.dryRun ? '.' : '. No backup (--no-backup).'), '');
  L.push('| Page | Before | After | Result |', '|---|---|---|---|');
  for (const i of inv.items) {
    const res = i.failed ? 'FAILED' : i.skip ? 'skipped' : i.upToDate && !opt.force ? 'up to date' : opt.dryRun ? 'to update' : i.kind === 'brief' || i.kind === 'history' ? 'kept' : 'updated';
    L.push('| ' + i.name + ' | ' + (i.before ? vlabel(i.before, i.kind) : '–') + ' | ' + (i.after ? vlabel(i.after, i.kind) : opt.dryRun ? '' : '–') + ' | ' + res + ' |');
  }
  for (const i of inv.items) {
    L.push('', '## ' + i.name, '');
    (opt.dryRun ? i.plan : i.plan.filter((p) => !/^(rebuild|recover|migrate|keep the)/.test(p))).forEach((p) => L.push('- ' + rel(p)));
    if (i.skip) L.push('- **Skipped:** ' + i.skip);
    i.actions.forEach((a) => L.push('- Done: ' + a));
    if (i.notesBefore != null) L.push('- Reader notes: ' + i.notesBefore + ' in the old page, ' + i.notesAfter + ' in the new one.');
    if (i.failed) L.push('- **Could not be updated:** ' + i.failed.replace(/\n/g, '\n  '));
    if (i.check && i.check.length) L.push('', '```', ...i.check.map(rel), '```');
    if (i.coherence && i.coherence.length) L.push('', 'Coherence:', '', '```', ...i.coherence, '```');
  }
  const ns = newSince(oldest);
  if (ns.length) {
    L.push('', '## New since ' + (oldest || 'these pages were built'), '');
    for (const s of ns) { L.push('**' + s.version + '** (CHANGELOG.md): ' + (s.sections.join(', ') || '')); s.items.slice(0, 12).forEach((t) => L.push('- ' + t)); }
  }
  L.push('', 'Edits kept only in a reader\'s browser (the explorer\'s edit mode, story notes not downloaded) are not in any file, so they are not here: ask readers to download the page or the model first.');
  return L.join('\n') + '\n';
}

// ---------------------------------------------------------------- main
export function main(argv) {
  const args = argv.slice();
  const take = (n) => { const i = args.indexOf(n); return i >= 0 ? args.splice(i, 2)[1] : null; };
  const has = (n) => { const i = args.indexOf(n); if (i >= 0) { args.splice(i, 1); return true; } return false; };
  const opt = { backup: take('--backup'), only: take('--only'), root: take('--root'), model: take('--model'), report: take('--report'), dryRun: has('--dry-run'), noBackup: has('--no-backup'), force: has('--force'), json: has('--json') };
  opt.prefer = has('--prefer-page') ? 'page' : has('--prefer-source') ? 'source' : null;
  if (has('--help') || has('-h') || !args[0] || args[0].startsWith('--')) {
    console.log('Usage: node update-communications.mjs <communications dir | project dir | page.html | export.zip> [--dry-run] [--backup <dir>] [--no-backup] [--only explorer,stories,deck,history] [--root <dir>] [--model <model.js>] [--prefer-page | --prefer-source] [--force] [--report <file>] [--json]');
    return args[0] && !args[0].startsWith('--') ? 0 : 2;
  }
  let inv;
  try { inv = inventory(args[0], opt); } catch (e) { console.error('ERROR    ' + e.message); return 2; }
  const only = opt.only ? opt.only.split(',').map((s) => s.trim()) : null;
  if (only) inv.items = inv.items.filter((i) => only.includes(i.kind) || i.kind === 'zip');
  inv.items.forEach((i) => { i.prefer = opt.prefer; });
  if (!opt.dryRun) {
    // the backup first: every file an update can overwrite
    const touch = inv.items.filter((i) => !i.skip && !(i.upToDate && !opt.force) && i.kind !== 'zip' && i.kind !== 'brief');
    if (!opt.noBackup && touch.length) {
      const base = inv.type === 'folder' ? inv.comms : dirname(inv.items[0].page);
      const bdir = opt.backup ? resolve(opt.backup) : join(base, '.backup-' + stamp());
      const files = [];
      for (const i of touch) {
        if (i.kind === 'explorer') files.push(...(i.single ? [i.page] : walk(i.dir)), ...(i.historyFile ? [i.historyFile] : []));
        if (i.kind === 'stories') files.push(...(i.single ? [i.page] : walk(i.dir)));
        if (i.kind === 'deck') files.push(...walk(i.dir, (f, n) => n === '__pycache__'));
        if (i.kind === 'history') files.push(i.file);
      }
      backupTo([...new Set(files)], bdir, base);
      inv.backup = bdir;
    }
    for (const i of inv.items) {
      try {
        if (i.kind === 'explorer') applyExplorer(i, opt);
        else if (i.kind === 'stories') applyStories(i, opt);
        else if (i.kind === 'deck') applyDeck(i, opt);
        else if (i.kind === 'zip') applyZip(i, opt);
      } catch (e) { i.failed = e.message; }
    }
  }
  const text = report(inv, opt);
  if (!opt.dryRun) {
    const rf = opt.report ? resolve(opt.report) : inv.type === 'folder' ? join(inv.comms, 'update-report.md') : inv.type === 'zip' ? inv.zip.replace(/\.zip$/i, '') + '-update-report.md' : inv.items[0].page.replace(/\.html?$/i, '') + '.update-report.md';
    writeFileSync(rf, text); inv.reportFile = rf;
  }
  if (opt.json) {
    const strip = (i) => { const o = { kind: i.kind, name: i.name, before: i.before || null, after: i.after || null, plan: i.plan, actions: i.actions, skipped: i.skip || null, failed: i.failed || null, upToDate: !!i.upToDate, migrations: i.migrations || [], check: i.check || [] }; if (i.notesBefore != null) { o.notesBefore = i.notesBefore; o.notesAfter = i.notesAfter; } if (i.conflict) o.conflict = true; return o; };
    console.log(JSON.stringify({ version: VERSION, dryRun: opt.dryRun, backup: inv.backup || null, report: inv.reportFile || null, items: inv.items.map(strip) }, null, 2));
  } else {
    console.log(text);
    if (inv.reportFile) console.log('WROTE    ' + inv.reportFile);
  }
  return inv.items.some((i) => i.failed || i.code === 1) ? 1 : 0;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) process.exit(main(process.argv.slice(2)));
