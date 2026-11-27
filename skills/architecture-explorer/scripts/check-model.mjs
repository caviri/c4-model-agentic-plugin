#!/usr/bin/env node
// Checks an explorer HTML file without a browser:
//   1. every inline <script> parses and the MODEL block evaluates,
//   2. the MODEL passes the validator embedded in the same file (the one the page runs at boot),
//   3. LAYOUT report: runs the page's own layout and arrow routing and lists, per group of boxes,
//      arrows that had to bend around a box, arrows that still run behind a box, and crossings, and counts
//      label collisions: arrow labels the page cannot place in full and draws as a marker (listed with --verbose),
//   4. with --root <repo>: every node `path` exists in the repository and every `line` is inside the file,
//   5. every relative image path (images[].src such as img/screen.png) is a file next to the page,
//   6. DATA report (models with entities): the Data view's schemas, entities, fields and lines, crossings, and lines that
//      still cross a card (BEHIND, a warning); with --root, schema and entity paths (and field lines) are checked too.
//   7. ICONS: a bare name that is not built in (warning: the page reads it as a Tabler icon), a library icon (tabler:, si:) that
//      is not in the page's icon-data block (warning: the page draws a placeholder; build-explorer.mjs resolves them), an icon
//      file that is not next to the page (error), an SVG in MODEL.icons with a script, an event handler or a link (error);
//      malformed references, iconColor and MODEL.icons' shape and size are the validator's.
// Usage: node check-model.mjs path/to/index.html [--root path/to/repo] [--strict] [--no-layout] [--verbose]
//   --strict     treat warnings (including arrows left behind boxes) as failures
// Exit code 0 = ok, 1 = errors (or warnings with --strict), 2 = usage / unreadable file.
import { readFileSync, existsSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import vm from 'node:vm';
import { iconOwners, customIcons, parseIconRef, checkSvg, LIBRARIES } from './icon-library.mjs';

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : null; };
const root = opt('--root');
const edgesOpt = opt('--edges');   // orthogonal | straight: report on that arrow style instead of the model's view.edges
const strict = args.includes('--strict'), noLayout = args.includes('--no-layout'), verbose = args.includes('--verbose');
const file = args.find((a) => !a.startsWith('--'));
if (!file) { console.error('Usage: node check-model.mjs path/to/index.html [--root path/to/repo] [--strict] [--no-layout]'); process.exit(2); }

let html;
try { html = readFileSync(file, 'utf8'); } catch (e) { console.error('Cannot read ' + file + ': ' + e.message); process.exit(2); }

const errors = [], warnings = [], info = [];
const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].map((m) => ({ attrs: m[1], code: m[2] }));
const idOf = (s) => (s.attrs.match(/\bid="([^"]+)"/) || [])[1] || '(anonymous)';
if (!scripts.length) errors.push('No <script> blocks found.');
for (const s of scripts) {
  if (/\bsrc=/.test(s.attrs)) continue;
  try { new vm.Script(s.code, { filename: idOf(s) + '.js' }); }
  catch (e) { errors.push('Script "' + idOf(s) + '" has a syntax error: ' + e.message); }
}
for (const marker of ['BEGIN MODEL', 'END MODEL', 'BEGIN VALIDATOR', 'END VALIDATOR', 'BEGIN CORE', 'END CORE', 'BEGIN RDF', 'END RDF']) {
  if (!html.includes('/* ' + marker + ' */')) errors.push('Marker /* ' + marker + ' */ is missing: the template structure was damaged.');
}
const part = Object.fromEntries(['model', 'validator', 'core', 'rdf', 'engine'].map((id) => [id, scripts.find((s) => idOf(s) === id)]));
for (const id of Object.keys(part)) if (!part[id]) errors.push('No <script id="' + id + '"> block.');
// optional: the built-in icons (parse, sanitize; the validator and the layout use them when present) and the library icons the build resolved
const iconsPart = scripts.find((s) => idOf(s) === 'icons'), iconDataPart = scripts.find((s) => idOf(s) === 'icon-data');

let M = null, C = null, DATA = null, ICONS = null, ICON_DATA = null;
if (!errors.length) {
  const sb = { window: {}, Map, Set, Math }; vm.createContext(sb);
  try {
    if (iconsPart) { try { vm.runInContext(iconsPart.code, sb, { filename: 'icons.js', timeout: 5000 }); ICONS = sb.window.ARCH_ICONS || null; } catch (e) { errors.push('The icons block threw while evaluating: ' + e.message); } }
    if (iconDataPart) { try { vm.runInContext(iconDataPart.code, sb, { filename: 'icon-data.js', timeout: 5000 }); ICON_DATA = sb.window.ARCH_ICON_DATA || {}; } catch (e) { errors.push('The icon-data block threw while evaluating: ' + e.message); } }
    vm.runInContext(part.model.code, sb, { filename: 'model.js', timeout: 5000 });
    vm.runInContext(part.validator.code, sb, { filename: 'validator.js', timeout: 5000 });
    M = sb.window.MODEL;
    if (!M) errors.push('The MODEL block ran but did not set window.MODEL.');
    else {
      const res = sb.window.validateArchModel(M);
      errors.push(...res.errors); warnings.push(...res.warnings);
      if (!res.errors.length) { vm.runInContext(part.core.code, sb, { filename: 'core.js', timeout: 20000 }); C = sb.window.archCore(M); if (typeof sb.window.archData === 'function') DATA = sb.window.archData(M); }
    }
  } catch (e) { errors.push('The MODEL block threw while evaluating: ' + e.message); M = M || null; }
}

// ---- images: a relative src (img/screen.png) must be next to the page (build-explorer.mjs copies it there)
if (M && Array.isArray(M.nodes)) {
  const pageDir = dirname(resolve(file)), owners = [];
  M.nodes.forEach((n) => n && owners.push(['Node "' + n.id + '"', n]));
  (Array.isArray(M.edges) ? M.edges : []).forEach((e, i) => e && owners.push(['edges[' + i + ']', e]));
  (Array.isArray(M.scenarios) ? M.scenarios : []).forEach((s) => { if (!s) return; owners.push(['Scenario "' + s.id + '"', s]); (Array.isArray(s.steps) ? s.steps : []).forEach((st, j) => st && owners.push(['Scenario "' + s.id + '" step ' + (j + 1), st])); });
  (Array.isArray(M.schemas) ? M.schemas : []).forEach((s) => s && owners.push(['Schema "' + s.id + '"', s]));
  (Array.isArray(M.entities) ? M.entities : []).forEach((e) => e && owners.push(['Entity "' + e.id + '"', e]));
  let n = 0;
  for (const [where, o] of owners) for (const im of Array.isArray(o.images) ? o.images : []) {
    if (!im || typeof im.src !== 'string' || !im.src || /^[a-z][a-z0-9+.-]*:/i.test(im.src) || /^[\\/]/.test(im.src)) continue;
    n++;
    const abs = resolve(pageDir, im.src.replace(/[?#].*$/, ''));
    if (!existsSync(abs)) errors.push(where + ': image "' + im.src + '" is not next to the page (' + abs + '). build-explorer.mjs copies images there from the folder of model.js.');
  }
  if (n) info.push('IMAGES   ' + n + ' relative image' + (n > 1 ? 's' : '') + ' checked next to the page');
}

// ---- icons: what the page will draw for each `icon`, read as the page reads it (the icons block's parse); one warning per reference
if (M && Array.isArray(M.nodes)) {
  const custom = customIcons(M), owners = iconOwners(M), pageDir = dirname(resolve(file)), data = ICON_DATA || {};
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const by = new Map(), count = { builtin: 0, library: 0, custom: 0, file: 0, url: 0, data: 0, other: 0 }, on = {};
  for (const x of owners) {
    if (typeof x.ref !== 'string') continue;
    const P = parseIconRef(x.ref, custom, ICONS);
    count[P.kind in count ? P.kind : 'other']++;
    const kind = x.where.replace(/ .*$|\[.*$/, ''); on[kind] = (on[kind] || 0) + 1;
    if (!by.has(x.ref)) by.set(x.ref, { P, where: [] });
    by.get(x.ref).where.push(x.where);
  }
  const whereList = (w) => w.length === 1 ? w[0] : w.slice(0, 3).join(', ') + (w.length > 3 ? ' and ' + (w.length - 3) + ' more' : '');
  for (const [ref, { P, where }] of by) {
    const resolved = has(data, ref);
    if (P.kind === 'library' && P.bare) warnings.push(whereList(where) + ': icon "' + ref + '" is not a built-in name' + (ICONS ? '' : ' (this page has no built-in icons)') + '; the page reads it as the Tabler icon tabler:' + P.name +
      (resolved ? ', which the build resolved' : ', which is not in the page, so it draws a placeholder') + '. Write "tabler:' + P.name + '" if that is meant, or use a built-in name (the editor\'s icon picker and the search_icons tool list them).');
    else if (P.kind === 'library' && !resolved) { warnings.push(whereList(where) + ': icon "' + ref + '" is not in the page: no ' + LIBRARIES[P.lib].title + ' icon was resolved for it, so the page draws a placeholder. build-explorer.mjs resolves library icons (from a local npm package, its cache or jsDelivr; see its ICONS lines), or pick the icon in the editor.'); }
    else if (P.kind === 'file' && !existsSync(resolve(pageDir, ref.replace(/[?#].*$/, '')))) errors.push(whereList(where) + ': icon "' + ref + '" is not next to the page (' + resolve(pageDir, ref) + '). build-explorer.mjs copies icon files there from the folder of model.js.');
    else if (P.kind === 'url' && P.insecure) warnings.push(whereList(where) + ': icon "' + ref + '" is an http:// URL, which a page served over https does not load; use https:// or a file next to model.js.');
  }
  // an SVG of MODEL.icons that carries a script, an event handler or a link: the page leaves it out when it draws the icon, but the
  // model and its RDF graph would carry it to every other tool (its size and what the page drops are the validator's warnings)
  const keys = Object.keys(custom);
  for (const k of keys) {
    const ic = custom[k]; if (!ic || typeof ic.svg !== 'string') continue;
    const unsafe = checkSvg(ic.svg).errors.filter((m) => !/ KB:|must be one <svg/.test(m));
    if (unsafe.length) errors.push('icons["' + k + '"]: ' + unsafe.join('; ') + '. The page never draws it, but the model and its RDF graph carry the SVG as written: remove it.');
  }
  if (owners.length || keys.length) {
    const used = new Set(owners.map((x) => x.ref)), unused = keys.filter((k) => !used.has(k)).length, libRefs = [...by.keys()].filter((r) => by.get(r).P.kind === 'library');
    const libs = libRefs.length, inPage = libRefs.filter((r) => has(data, r)).length;
    const NAMES = { Node: ['box', 'boxes'], edges: ['arrow', 'arrows'], Scenario: ['scenario', 'scenarios'], Schema: ['schema', 'schemas'], Entity: ['entity', 'entities'] };
    info.push('ICONS    ' + owners.length + ' icon' + (owners.length === 1 ? '' : 's') + (owners.length ? ' (' + Object.keys(on).map((k) => on[k] + ' ' + NAMES[k][on[k] === 1 ? 0 : 1]).join(', ') + '): ' : '') +
      [count.builtin ? count.builtin + ' built-in' : '', count.library ? count.library + ' from libraries (' + libs + ' distinct, ' + inPage + ' in the page' + (libs > inPage ? ', ' + (libs - inPage) + ' drawn as a placeholder' : '') + ')' : '',
        count.custom ? count.custom + ' of MODEL.icons' : '', count.file ? count.file + ' file' + (count.file > 1 ? 's' : '') : '', count.url ? count.url + ' URL' + (count.url > 1 ? 's' : '') : '',
        count.data ? count.data + ' data: URI' + (count.data > 1 ? 's' : '') : '', count.other ? count.other + ' not understood' : ''].filter(Boolean).join(', ') +
      (keys.length ? '; MODEL.icons: ' + keys.length + ' entr' + (keys.length === 1 ? 'y' : 'ies') + (unused ? ', ' + unused + ' not used' : '') : '') +
      (ICONS ? '' : '; this page has no built-in icons block'));
  }
}

// ---- paths against the repository: nodes, and the data layer (schemas, entities, and a field's line in its entity's file)
if (root && M && Array.isArray(M.nodes)) {
  let checked = 0;
  const owners = M.nodes.filter(Boolean).map((n) => ['Node "' + n.id + '"', n, [n.line]]);
  (Array.isArray(M.schemas) ? M.schemas : []).forEach((s) => s && owners.push(['Schema "' + s.id + '"', s, [s.line]]));
  (Array.isArray(M.entities) ? M.entities : []).forEach((e) => e && owners.push(['Entity "' + e.id + '"', e, [e.line].concat((Array.isArray(e.fields) ? e.fields : []).map((f) => f && f.line))]));
  for (const [who, n, lines] of owners) {
    if (typeof n.path !== 'string' || n.path === '') continue;
    checked++;
    const abs = resolve(root, n.path), wantDir = /\/$/.test(n.path);
    if (!existsSync(abs)) { errors.push(who + ': path "' + n.path + '" does not exist under ' + root + '.'); continue; }
    const isDir = statSync(abs).isDirectory();
    if (wantDir !== isDir) { warnings.push(who + ': path "' + n.path + '" is a ' + (isDir ? 'directory (add a trailing /)' : 'file (remove the trailing /)') + '.'); continue; }
    const want = lines.filter((l) => typeof l === 'number');
    if (!isDir && want.length) {
      const count = readFileSync(abs, 'utf8').split('\n').length;
      for (const l of want) if (l > count) errors.push(who + ': line ' + l + ' is past the end of ' + n.path + ' (' + count + ' lines).');
    }
  }
  info.push('PATHS    ' + checked + ' paths checked against ' + root);
}

// ---- the data layer (the Data view): what it draws, and lines its routing could not keep clear of a card
if (DATA && !noLayout) {
  const D = DATA;
  {
    D.layout(false);
    const A = D.analyse(), kinds = {};
    D.LINKS.forEach((L) => { kinds[L.kind] = (kinds[L.kind] || 0) + 1; });
    info.push('DATA     ' + A.schemas + ' schemas, ' + A.entities + ' entities, ' + A.fields + ' fields, ' + A.links + ' lines (' + Object.entries(kinds).map(([k, v]) => v + ' ' + k).join(', ') + '); ' +
      A.crossings + ' crossings (' + A.crossingsDrawn + ' among the lines drawn always; maps lines are drawn on demand), ' + A.behind.length + ' across a card; laid out in ' + A.ms + ' ms');
    for (const b of A.behind) info.push('  BEHIND  ' + b.L.a.e.name + (b.L.a.f ? '.' + b.L.a.f.name : '') + ' → ' + b.L.b.e.name + (b.L.b.f ? '.' + b.L.b.f.name : '') + (b.cards.length ? '  crosses ' + b.cards.map((e) => '"' + e.name + '"').join(', ') : '  could not be routed'));
    if (A.behind.length) warnings.push(A.behind.length + ' line(s) of the Data view cross a card (see the BEHIND lines under DATA): give the entities of that schema "at" positions.');
  }
}

// ---- layout report: one state per group (that box open, everything else closed), each problem reported once
let behindTotal = 0;
if (C && !noLayout) {
  const nm = (n) => n.name, arrow = (x) => nm(x.a) + ' → ' + nm(x.b);
  const seen = new Set(); let bends = 0, crosses = 0, overlaps = 0, folded = 0;
  const hitName = (h) => h.what === 'label' ? 'label "' + h.x.text + '"' : h.what === 'title' ? 'the header of "' + nm(h.n) + '"' : 'box "' + nm(h.n) + '"';
  if (edgesOpt) C.setEdgeStyle(edgesOpt);
  const style = C.edgeStyle();
  const groups = [{ label: '(top level)', node: null, open: [], size: C.ROOTS.length }].concat(
    C.NODES.filter((n) => n.kids.length).sort((a, b) => C.depthOf(a) - C.depthOf(b))
      .map((n) => ({ label: 'inside "' + n.name + '"', node: n, open: C.ancestors(n).concat([n]).map((a) => a.id), size: n.kids.length })));
  for (const g of groups) {
    C.expanded.clear(); g.open.forEach((id) => C.expanded.add(id));
    const geo = C.layout(), agg = C.route(geo, C.aggregate()), A = C.analyse(geo, agg), lines = [];
    const once = (key) => (seen.has(key) ? false : (seen.add(key), true));
    // only what belongs to this group: a box of the group is in the way, or both arrows end on boxes of the group
    const kid = (n) => (g.node ? n.p === g.node.id : !n.p), touches = (x) => kid(x.a) || kid(x.b);
    A.detours = A.detours.filter((d) => d.around.some(kid)); A.behind = A.behind.filter((b) => b.boxes.some(kid));
    A.crossings = A.crossings.filter(([p, q]) => touches(p) && touches(q));
    for (const d of A.detours) if (once('d' + d.x.key)) { bends++; lines.push('  bend    ' + arrow(d.x) + '  goes around ' + d.around.map((n) => '"' + nm(n) + '"').join(', ')); }
    for (const b of A.behind) if (once('b' + b.x.key)) { behindTotal++; lines.push('  BEHIND  ' + arrow(b.x) + '  still passes behind ' + b.boxes.map((n) => '"' + nm(n) + '"').join(', ')); }
    for (const [p, q] of A.crossings) if (once('c' + p.key + '|' + q.key)) { crosses++; lines.push('  cross   ' + arrow(p) + '  ×  ' + arrow(q)); }
    for (const [p, q] of (A.overlaps || []).filter(([p, q]) => touches(p) && touches(q))) if (once('o' + p.key + '|' + q.key)) { overlaps++; lines.push('  OVERLAP ' + arrow(p) + '  lies on  ' + arrow(q)); }
    // labels that would overlap a label, a box or an open box's header: the page draws a marker on the arrow instead
    const labelLines = [];
    for (const l of (A.labels || []).filter((l) => touches(l.x))) if (once('l' + l.x.key)) { folded++; labelLines.push('  label   "' + l.x.text + '" on ' + arrow(l.x) + '  would overlap ' + l.hits.map(hitName).join(', ')); }
    const count = (tag) => lines.filter((l) => l.startsWith('  ' + tag)).length;
    info.push('LAYOUT   ' + g.label + ': ' + g.size + ' boxes' + (lines.length || labelLines.length ? ', ' + (style === 'straight' ? count('bend') + ' bent, ' : count('OVERLAP') + ' overlapping, ') + count('cross') + ' crossings, ' + count('BEHIND') + ' behind, ' + labelLines.length + ' label collisions' : ', clean'));
    info.push(...(verbose || lines.length <= 10 ? lines : lines.slice(0, 10).concat(['  … ' + (lines.length - 10) + ' more (run with --verbose)'])));
    if (verbose) info.push(...labelLines);
  }
  info.push('LAYOUT   total (' + style + ' arrows): ' + (style === 'straight' ? bends + ' bent around a box, ' : overlaps + ' lying on another arrow, ') + crosses + ' crossings, ' + behindTotal + ' left behind a box, ' + folded + ' label collisions (drawn as markers)' +
    (bends + crosses ?'  (to straighten: put the two ends in neighbouring cells with at: [col, row] on every box of that group)' : ''));
  if (behindTotal) warnings.push(behindTotal + ' arrow(s) could not be routed around a box (see BEHIND lines): move one end next to the other with "at".');
  // the same groups with the labels in the boxes (the labels button, #labels=box): each arrow runs from its OUT row to its
  // IN row; rows whose text is cut with "…" (the page shows it whole on hover). Information only.
  if (C.setLabelMode) {
    C.setLabelMode('box');
    const seenB = new Set(), cutList = [];
    let crossB = 0, overB = 0, behindB = 0, rows = 0;
    for (const g of groups) {
      C.expanded.clear(); g.open.forEach((id) => C.expanded.add(id));
      const geo = C.layout(), agg = C.route(geo, C.aggregate()), A = C.analyse(geo, agg);
      const kid = (n) => (g.node ? n.p === g.node.id : !n.p), touches = (x) => kid(x.a) || kid(x.b);
      for (const [p, q] of A.crossings) if (touches(p) && touches(q) && !seenB.has('c' + p.key + '|' + q.key)) { seenB.add('c' + p.key + '|' + q.key); crossB++; }
      for (const [p, q] of A.overlaps || []) if (touches(p) && touches(q) && !seenB.has('o' + p.key + '|' + q.key)) { seenB.add('o' + p.key + '|' + q.key); overB++; }
      for (const b of A.behind) if (b.boxes.some(kid) && !seenB.has('b' + b.x.key)) { seenB.add('b' + b.x.key); behindB++; }
      if (A.rows) A.rows.cut.forEach((c) => { const k = 'r' + c.n.id + '|' + c.side + '|' + c.x.key; if (kid(c.n) && !seenB.has(k)) { seenB.add(k); cutList.push(c); } });
      if (A.rows) geo.forEach((r, id) => { const n = C.byId[id]; if (kid(n) && n._io && !seenB.has('n' + id)) { seenB.add('n' + id); rows += n._io.filter((row) => row.x).length; } });
    }
    C.setLabelMode('arrow');
    info.push('LAYOUT   labels in the boxes (' + style + ' arrows, OUT unfolded, IN folded): ' + overB + ' lying on another arrow, ' + crossB + ' crossings, ' + behindB + ' left behind a box, ' +
      cutList.length + ' of ' + rows + ' rows cut with "…" (shown whole on hover)');
    if (verbose) for (const c of cutList) info.push('  cut     ' + c.side.toUpperCase() + ' row of "' + nm(c.n) + '": ' + C.ioLabel(c.x).text + (c.side === 'out' ? ' → ' + nm(c.x.b) : ' ← ' + nm(c.x.a)));
  }
}

for (const e of errors) console.log('ERROR    ' + e);
for (const w of warnings) console.log('WARNING  ' + w);
for (const l of info) console.log(l);
if (M && M.project && Array.isArray(M.nodes)) {
  const by = {}; for (const n of M.nodes) by[n.type] = (by[n.type] || 0) + 1;
  console.log('MODEL    ' + M.project.name + ': ' + M.nodes.length + ' nodes (' + Object.entries(by).map(([k, v]) => v + ' ' + k).join(', ') + '), ' +
    (M.edges || []).length + ' edges, ' + (M.scenarios || []).length + ' scenarios, ' + ((M.variants && M.variants.items) || []).length + ' variants' +
    (Array.isArray(M.entities) && M.entities.length ? ', ' + (M.schemas || []).length + ' schemas, ' + M.entities.length + ' entities, ' + (M.relations || []).length + ' relations' : ''));
}
const failed = errors.length > 0 || (strict && warnings.length > 0);
console.log((failed ? 'FAILED   ' : 'OK       ') + errors.length + ' error(s), ' + warnings.length + ' warning(s)');
process.exit(failed ? 1 : 0);
