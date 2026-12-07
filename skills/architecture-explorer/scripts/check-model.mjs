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
//   8. with --arrange [tidy|flow-x|flow-y|layers]: per group (laid out as in the LAYOUT report), the cells the page's arrange
//      menu would give its boxes when they lower crossings, bends or lines behind boxes, as `at: [column, row]` per box, ready
//      to copy into model.js, with the numbers before and after. Information only; the model is not changed.
//   9. with --coherence: the coherence rules (check-coherence.mjs; references/coherence-rules.md) on the model, when rete-graph is
//      installed: a COHERENCE section, one line per finding (information here: check-coherence.mjs has its own exit codes)
//   7. ICONS: a bare name that is not built in (warning: the page reads it as a Tabler icon), a library icon (tabler:, si:) that
//      is not in the page's icon-data block (warning: the page draws a placeholder; build-explorer.mjs resolves them), an icon
//      file that is not next to the page (error), an SVG in MODEL.icons with a script, an event handler or a link (error);
//      malformed references, iconColor and MODEL.icons' shape and size are the validator's.
// Usage: node check-model.mjs path/to/index.html [--root path/to/repo] [--strict] [--no-layout] [--verbose] [--arrange [way]] [--coherence]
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
// --arrange [tidy | flow-x | flow-y | layers]: suggest `at` cells per group (tidy when no way is named)
const ARRANGE_WAYS = ['tidy', 'flow-x', 'flow-y', 'layers'];
let arrangeWay = null;
{ const i = args.indexOf('--arrange'); if (i >= 0) { const v = args[i + 1]; if (ARRANGE_WAYS.includes(v)) { arrangeWay = v; args.splice(i, 2); } else { arrangeWay = 'tidy'; args.splice(i, 1); } } }
const strict = args.includes('--strict'), noLayout = args.includes('--no-layout'), verbose = args.includes('--verbose'), coherence = args.includes('--coherence');
const file = args.find((a) => !a.startsWith('--'));
if (!file) { console.error('Usage: node check-model.mjs path/to/index.html [--root path/to/repo] [--strict] [--no-layout] [--arrange [tidy|flow-x|flow-y|layers]] [--coherence]'); process.exit(2); }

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

let M = null, C = null, DATA = null, DEPLOY = null, ICONS = null, ICON_DATA = null;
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
      if (!res.errors.length) { vm.runInContext(part.core.code, sb, { filename: 'core.js', timeout: 20000 }); C = sb.window.archCore(M); if (typeof sb.window.archData === 'function') DATA = sb.window.archData(M); if (typeof sb.window.archDeployment === 'function') { DEPLOY = sb.window.archDeployment(M); if (DEPLOY) DEPLOY.archCore = sb.window.archCore; } }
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
  // the deployment: nodes, instances and infrastructure nodes with a source (a compose file, a manifest, a Terraform file)
  if (DEPLOY) DEPLOY.ENVS.forEach((env) => env.items.forEach((it) => { if (typeof it.path === 'string') owners.push(['Deployment "' + env.id + '" ' + it.kind + ' "' + it.id + '"', it, [it.line]]); }));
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

// ---- modelling hints (references/modelling.md): the model looks like one of the usual C4 mistakes. Information only:
// never an error or a warning, and never fails a build (not even with --strict); each names the section of modelling.md
// that explains it. What the validator already warns about (a component directly in a system, more than 12 children, …)
// is not repeated. --no-hints leaves them out; past 15, --verbose lists them all.
if (M && Array.isArray(M.nodes) && M.nodes.length && !errors.length && !args.includes('--no-hints')) {
  const LV = { person: 1, system: 1, ext: 1, sibling: 1, container: 2, store: 2, component: 3, code: 4 };
  const nodes = M.nodes.filter((n) => n && typeof n.id === 'string'), byId = new Map(nodes.map((n) => [n.id, n]));
  const edges = (Array.isArray(M.edges) ? M.edges : []).filter((e) => e && byId.has(e.from) && byId.has(e.to) && e.from !== e.to);
  const kids = new Map(); nodes.forEach((n) => { if (n.parent != null && byId.has(n.parent)) (kids.get(n.parent) || kids.set(n.parent, []).get(n.parent)).push(n); });
  const parentOf = (n) => (n.parent != null ? byId.get(n.parent) : null);
  const within = (a, b) => { for (let p = a; p; p = parentOf(p)) if (p === b) return true; return false; };   // a is b or inside it
  const nm = (n) => '"' + (n.name || n.id) + '"', lbl = (e) => (typeof e.label === 'string' ? '"' + e.label + '"' : '(no label)');
  const isState = (n) => n.type === 'state', lifecycle = (n) => (kids.get(n.id) || []).every(isState);
  const hints = [], H = (section, text) => hints.push(text + '  [modelling.md, "' + section + '"]');
  const word = (s, re) => typeof s === 'string' && re.test(s);
  const GENERIC = /^(database|db|data ?base|backend|back-end|frontend|front-end|server|service|services|api|app|application|storage|store|cache|queue|microservice|system)$/i;
  const LIBRARY = /\b(library|lib|libs|sdk|shared package|npm package|python package)\b/i;
  const INFRA = /\b(kubernetes|k8s|cluster|namespace|node pool|virtual machine|vm|ec2|droplet|vpc|subnet|docker host|ingress controller)\b/i;
  const VAGUE = /^(uses?|calls?|depends on|talks to|connects to|communicates with|interacts with|accesses|invokes|requests?|sends|gets|data)$/i;
  const REPLY = /^(returns?|responds?|response|responses|reply|replies|result|results|answers?|ack|ok|[1-5]\d\d)\b/i;
  // boxes: an external or neighbouring system drawn with its insides; code without a component; generic names;
  // libraries and infrastructure drawn as containers; groups of one, or past the "hard to read" sizes the validator lets by
  for (const n of nodes) {
    const ks = kids.get(n.id) || [], p = parentOf(n);
    if ((n.type === 'ext' || n.type === 'sibling') && ks.length) H('Software systems: yours, neighbouring, external', nm(n) + ' (' + n.type + ') has ' + ks.length + ' box' + (ks.length > 1 ? 'es' : '') + ' inside: a system you do not document here is one box; say in desc what this system uses it for.');
    if (n.type === 'code' && p && ['container', 'store', 'system'].includes(p.type)) H('Code elements (`code`)', nm(n) + ' (code) sits directly in ' + nm(p) + ' (' + p.type + '): code belongs to a component. Add the component that groups it, or make it a component.');
    if (['container', 'store', 'system'].includes(n.type) && word(n.name, GENERIC)) H('Names, `tag`, `sub` and `desc`', nm(n) + ' (' + n.type + ') has a generic name: name it by its role or by what it holds (' + (n.type === 'store' ? '"Orders DB", or its product' : '"Order service", "Admin web app"') + ').');
    if (n.type === 'container' && (word(n.name, LIBRARY) || word(n.tag, LIBRARY))) H('Containers (`container`)', nm(n) + ' is a container but reads like a library: a library runs inside the containers that import it. Make it a component of them (or a tech chip), unless it runs on its own.');
    if ((n.type === 'container' || n.type === 'store') && (word(n.name, INFRA) || word(n.tag, INFRA))) H('What is not in the model', nm(n) + ' (' + n.type + ') reads like infrastructure: where containers run is deployment, not a container. Leave it out, or record it in notes, variants or the rdf hook.');
    if ((n.type === 'container' || n.type === 'store') && !n.runtime) H('Containers (`container`)', nm(n) + ' (' + n.type + ') does not say what it runs as or what it is: set runtime (' + (n.type === 'store' ? 'schema, bucket, directory, queue, topic, keyspace or index' : 'process, browser, function, mobile, desktop or script') + '). One value: technologies that cannot share a process are two containers (c4-semantics.md, S7).');
    if (ks.length === 1 && !isState(ks[0]) && n.type !== 'ext' && n.type !== 'sibling') H('How deep to go', nm(n) + ' has one box inside, ' + nm(ks[0]) + ': one box in another says nothing the outer one does not. Merge them, or model the other parts.');
    const lim = n.type === 'system' ? 10 : n.type === 'component' ? 9 : null, sized = ks.filter((k) => !isState(k)).length;
    if (lim && sized > lim && sized <= 12) H('Size of a group', nm(n) + ' has ' + sized + ' boxes inside: past ' + lim + ' a ' + n.type + ' is hard to read. Group them by responsibility into one more level.');
  }
  const top = nodes.filter((n) => n.parent == null || !byId.has(n.parent));
  if (top.length > 10 && top.length <= 12) H('Size of a group', 'The top level has ' + top.length + ' boxes: past 10 it is hard to read. Merge externals of the same role into one box.');
  // edges: vague labels; replies drawn as arrows back; a person on a data store; a store that calls; the same relationship
  // declared again between the boxes around two ends that already have one
  const pairs = new Map(); edges.forEach((e) => pairs.set(e.from + '\u0000' + e.to, e));
  for (const e of edges) {
    const a = byId.get(e.from), b = byId.get(e.to);
    if (isState(a) && isState(b)) continue;   // transitions: a lifecycle may go back and forth
    const label = typeof e.label === 'string' ? e.label.trim() : '';
    // R5: across a process boundary (different containers, or a software system on either side), the protocol belongs on the relationship
    const box = (x) => { for (let y = x; y; y = parentOf(y)) if (y.type === 'container' || y.type === 'store') return y; return null; };
    if (a.type !== 'person' && b.type !== 'person' && !isState(a) && box(a) !== box(b) && !e.tech && !/ · /.test(label)) H('Relationships (`edges`)', nm(a) + ' → ' + nm(b) + ' crosses a process boundary but names no technology: set tech to its protocol (JSON/HTTPS, gRPC, JDBC, AMQP) (c4-semantics.md, R5).');
    if (VAGUE.test(label)) H('Relationships (`edges`)', nm(a) + ' → ' + nm(b) + ' is labelled ' + lbl(e) + ': say what is carried, as a verb phrase ("reads tasks", "POST /orders", "enqueue jobs").');
    const back = pairs.get(e.to + '\u0000' + e.from);
    if (back && REPLY.test(label)) H('Relationships (`edges`)', nm(a) + ' → ' + nm(b) + ' (' + lbl(e) + ') looks like the answer to ' + nm(b) + ' → ' + nm(a) + ' (' + lbl(back) + '): one arrow from the caller stands for the call and its answer. Keep it only if ' + nm(a) + ' starts it on its own (a callback, a webhook, a push).');
    if (a.type === 'person' && b.type === 'store') H('People (`person`)', nm(a) + ' → ' + nm(b) + ': a person rarely talks to a data store directly. Draw the application in between, unless they really do (then say so in desc).');
    let s = a; while (s && s.type !== 'store') s = parentOf(s);
    if (s && !within(b, s) && !isState(b)) H('Data stores (`store`)', nm(a) + ' → ' + nm(b) + ' (' + lbl(e) + ') starts at a data store: a store answers, it does not call. Draw the reader or consumer as the source (' + nm(b) + ' → ' + nm(s) + '), unless the store really pushes (a trigger, a stream).');
    const lower = edges.filter((f) => !(f.from === e.from && f.to === e.to) && within(byId.get(f.from), a) && within(byId.get(f.to), b));
    if (lower.length) H('Relationships (`edges`)', nm(a) + ' → ' + nm(b) + ' is declared, and so ' + (lower.length > 1 ? 'are ' + lower.length + ' edges' : 'is ' + nm(byId.get(lower[0].from)) + ' → ' + nm(byId.get(lower[0].to))) + ' between boxes inside them: if they are the same relationship, keep only the lower one (the map lifts it; give it a summary).');
  }
  // scenarios: steps that name a box that has parts (the sequence inside it then shows nothing)
  for (const s of Array.isArray(M.scenarios) ? M.scenarios : []) {
    if (!s || !Array.isArray(s.steps)) continue;
    const coarse = new Map();
    s.steps.forEach((st) => { if (!st) return; [st.from, st.to].forEach((id) => { const n = byId.get(id); if (n && (kids.get(id) || []).length && !lifecycle(n) && n.type !== 'person') coarse.set(id, (coarse.get(id) || 0) + 1); }); });
    if (coarse.size) H('Scenarios', 'Scenario "' + (s.id || s.name) + '": ' + [...coarse].map(([id, c]) => c + (c > 1 ? ' steps name ' : ' step names ') + nm(byId.get(id))).join(', ') + ', which ' + (coarse.size > 1 ? 'have' : 'has') + ' boxes inside: write those steps between the parts that send and receive, so the sequence inside the box shows them.');
  }
  // orphans: no edge, no step, at the box or anywhere inside it
  const used = new Set(); edges.forEach((e) => { used.add(e.from); used.add(e.to); });
  (Array.isArray(M.scenarios) ? M.scenarios : []).forEach((s) => s && Array.isArray(s.steps) && s.steps.forEach((st) => { if (st) { used.add(st.from); used.add(st.to); } }));
  const live = new Set(); for (const id of used) for (let p = byId.get(id); p; p = parentOf(p)) live.add(p.id);
  if (edges.length) for (const n of nodes) if (!live.has(n.id) && !isState(n) && (!parentOf(n) || live.has(parentOf(n).id))) H('Anti-patterns', nm(n) + ' (' + n.type + ') has no relationship and no scenario step, nor anything inside it: connect it, or leave it out.');
  info.push('HINTS    ' + (hints.length ? hints.length + ' modelling hint' + (hints.length > 1 ? 's' : '') + ' (information, not warnings; references/modelling.md explains each)' : 'none: the model follows the modelling guide\'s rules that can be checked (references/modelling.md)'));
  info.push(...(verbose || hints.length <= 15 ? hints : hints.slice(0, 15).concat(['… ' + (hints.length - 15) + ' more (run with --verbose)'])).map((h) => '  hint    ' + h));
}

// ---- the deployment (the Deployment view): per environment what it holds, and arrows the layout left behind a box
if (DEPLOY) {
  for (const env of DEPLOY.ENVS) {
    const n = { node: 0, container: 0, system: 0, infra: 0 }; env.items.forEach((it) => { n[it.kind]++; });
    let lay = '';
    if (!noLayout) {
      const K = DEPLOY.archCore(env.model); env.items.forEach((it) => { if (it.kind === 'node' && it.kids.length) K.expanded.add(it.id); });
      K.setLabelMode('arrow'); const geo = K.layout(), A = K.analyse(geo, K.route(geo, K.aggregate()));
      lay = '; ' + A.arrows + ' arrows, ' + A.crossings.length + ' crossings, ' + A.behind.length + ' behind a box';
      if (A.behind.length) warnings.push('Deployment "' + env.id + '": ' + A.behind.length + ' arrow(s) run behind a box in the Deployment view.');
    }
    info.push('DEPLOY   ' + env.id + ' (' + env.name + '): ' + n.node + ' deployment node' + (n.node === 1 ? '' : 's') + ', ' + n.container + ' container instance' + (n.container === 1 ? '' : 's') +
      (n.system ? ', ' + n.system + ' software system instance' + (n.system === 1 ? '' : 's') : '') + (n.infra ? ', ' + n.infra + ' infrastructure node' + (n.infra === 1 ? '' : 's') : '') +
      ', ' + env.rels.length + ' relationships (' + env.rels.filter((r) => !r.derived).length + ' of its own)' + lay);
  }
  const deployed = new Set(); DEPLOY.ENVS.forEach((env) => env.items.forEach((it) => { if (it.of) deployed.add(it.of); }));
  const missing = (M.nodes || []).filter((x) => x && (x.type === 'container' || x.type === 'store') && !deployed.has(x.id));
  if (missing.length) info.push('DEPLOY   not deployed in any environment: ' + missing.map((x) => x.id).join(', ') + ' (fine for a library or a part that runs elsewhere; else add an instance)');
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
  const style = C.edgeStyle(), labelsDefault = C.labelMode ? C.labelMode() : 'arrow';
  if (C.setLabelMode) C.setLabelMode('arrow');   // first with the labels on the arrows (their collisions too), then in the boxes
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
    C.setLabelMode(labelsDefault);
    const iod = C.ioDefault ? C.ioDefault() : { in: false, out: true }, fold = (s) => (iod[s] ? 'unfolded' : 'folded');
    info.push('LAYOUT   labels in the boxes (' + style + ' arrows, OUT ' + fold('out') + ', IN ' + fold('in') + '): ' + overB + ' lying on another arrow, ' + crossB + ' crossings, ' + behindB + ' left behind a box, ' +
      cutList.length + ' of ' + rows + ' rows cut with "…" (shown whole on hover)');
    if (verbose) for (const c of cutList) info.push('  cut     ' + c.side.toUpperCase() + ' row of "' + nm(c.n) + '": ' + C.ioLabel(c.x).text + (c.side === 'out' ? ' → ' + nm(c.x.b) : ' ← ' + nm(c.x.a)));
  }
  // ---- --arrange: the cells the page's arrange menu would give each group (laid out as above: that box open, the rest
  // closed; the labels as the page starts), when they do better; each group on its own, so apply one and check again
  if (arrangeWay && !C.arrange) info.push('ARRANGE  this page\'s core cannot arrange its boxes (an older template): rebuild it with build-explorer.mjs.');
  else if (arrangeWay) {
    const mode0 = C.labelMode(); if (C.setLabelMode) C.setLabelMode(labelsDefault);
    const lmode = C.labelMode() === 'box' ? 'labels in the boxes' : C.labelMode() === 'off' ? 'no labels' : 'labels on the arrows';
    const pad = (s, n) => (s + ' '.repeat(n)).slice(0, Math.max(n, s.length));
    let tried = 0, better = 0;
    const modelAt = Object.fromEntries((M.nodes || []).filter(Boolean).map((n) => [n.id, n]));
    for (const g of groups) {
      if (g.size < 2) continue;
      C.expanded.clear(); g.open.forEach((id) => C.expanded.add(id));
      const r = C.arrange(g.node ? g.node.id : '', { strategy: arrangeWay });
      if (!r) continue;
      tried++;
      if (!r.changed) continue;
      better++;
      const b = r.before, a = r.after, num = (k, w) => (b[k] === a[k] ? w + ' ' + b[k] : w + ' ' + b[k] + ' → ' + a[k]);
      const parts = [num('crossings', 'crossings'), num('bends', 'bends'), num('behind', 'behind'), num('overlaps', 'overlapping')];
      if (b.labels !== a.labels) parts.push(num('labels', 'labels as markers'));
      // the same counts: what it gains is shorter arrows or a better shape, said so
      if (['crossings', 'bends', 'behind', 'overlaps', 'labels'].every((k) => b[k] === a[k])) {
        if (b.length !== a.length) parts.push(num('length', 'arrow length'));
        if (a.w !== undefined && (b.w !== a.w || b.h !== a.h)) parts.push('frame ' + b.w + '×' + b.h + ' → ' + a.w + '×' + a.h);
      }
      info.push('ARRANGE  ' + g.label + ': ' + parts.join(', ') + '; set on every box of the group:');
      const list = g.node ? g.node.kids : C.ROOTS, w = Math.max(...list.map((k) => k.id.length)) + 4;
      for (const k of list) { const c = r.at[k.id], was = C.baseCell(k.id); info.push('           ' + pad("'" + k.id + "'", w) + 'at: [' + c[0] + ', ' + c[1] + ']' + (was && (was[0] !== c[0] || was[1] !== c[1]) ? '   (now ' + (Array.isArray((modelAt[k.id] || {}).at) ? '[' + was.join(', ') + ']' : 'automatic') + ')' : '')); }
    }
    info.push('ARRANGE  ' + arrangeWay + ' (' + style + ' arrows, ' + lmode + '): ' + (better ? better + ' of ' + tried + ' groups would ' + (arrangeWay === 'tidy' ? 'do better' : 'follow this way better (its rule first, then the fewest crossings: some cross more)') + ' with the cells above. Each group is measured on its own: set one, rebuild, check again.' : 'every group (' + tried + ') is already as good as this way gets.'));
    C.setLabelMode(mode0);
  }
}

// ---- coherence: the rules of the template's coherence block on the model (rete-graph), as information
if (coherence && M && !errors.length) {
  try {
    const CH = await import(new URL('./check-coherence.mjs', import.meta.url).href);
    const rete = await CH.findRete([dirname(resolve(file))]);
    if (!rete) info.push('COHERENCE skipped: ' + CH.RETE_MISSING);
    else {
      const r = await CH.coherenceReport(M, { rete });
      r.findings.filter((f) => verbose || !f.dismissed).forEach((f) => info.push(CH.findingLine(f).replace(/^\S+\s+/, (m) => 'COHERENCE ' + m.trim().toLowerCase().padEnd(9) + ' ')));
      info.push(CH.summaryLine(r));
    }
  } catch (e) { info.push('COHERENCE skipped: ' + e.message); }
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
