#!/usr/bin/env node
// Suggests an `icon` for each box (and each schema) of a model, for the author to accept: never silent, never on the input.
//   1. a Simple Icons logo (si:<slug>) for the box's technology: its tag after the first "·" (CONTAINER · FASTAPI), its name
//      (PostgreSQL), then its tech entries in order; versions are ignored (Python 3.12 → si:python), whole names only (a
//      word inside a name never matches a brand), with the titles and aliases of the Simple Icons index (pinned version,
//      fetched once and cached; icon-library.mjs);
//   2. otherwise a built-in icon from its words (queue → stack-push, bucket / object store → bucket, cache → stack, auth →
//      fingerprint, …), then from its type (person → user, store → database, container → server, …; schemas by kind).
//   Logos are trademarks of their owners, shown to identify the technology (Simple Icons, CC0-1.0); built-in icons are
//   Tabler Icons (MIT). Prints a table and a snippet; --apply-to writes a copy of the model with the icons added.
// Usage: node suggest-icons.mjs <model.js | page.html> [--apply-to out.js] [--json] [--all] [--no-fetch] [--icon-cache dir] [--template explorer.html]
//   --apply-to <out.js>  a copy of the model with `icon: '…'` written into each box and schema that has none (after its name,
//                 in the file's own style; boxes that have an icon keep it). Applies logos, word matches and the type
//                 defaults of people, stores and schemas; the other type defaults (system → box, component → puzzle, code →
//                 code, …) only with --all. The input file is never written.
//   --json        the suggestions as JSON instead of the table
//   --no-fetch    no network: the Simple Icons index from a local npm package or the cache only (without it: built-ins only)
// Exit code: 0 = done, 2 = unreadable input or nothing could be written.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { loadIcons, simpleIconsIndex } from './icon-library.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : null; };
const applyTo = opt('--apply-to'), iconCache = opt('--icon-cache'), template = resolve(opt('--template') || resolve(here, '../templates/explorer.html'));
const asJson = args.includes('--json'), all = args.includes('--all'), noFetch = args.includes('--no-fetch');
const input = args.find((a) => !a.startsWith('--'));
if (!input) { console.error('Usage: node suggest-icons.mjs <model.js | page.html> [--apply-to out.js] [--json] [--all] [--no-fetch] [--icon-cache dir] [--template explorer.html]'); process.exit(2); }
if (applyTo && resolve(applyTo) === resolve(input)) { console.error('--apply-to must name a new file: the input is never rewritten.'); process.exit(2); }

let text, M;
try {
  const raw = readFileSync(input, 'utf8');
  text = /<script id="model">/.test(raw) ? (raw.match(/<script id="model">([\s\S]*?)<\/script>/) || [])[1].replace(/^\s*\/\* BEGIN MODEL \*\/\s*|\s*\/\* END MODEL \*\/\s*$/g, '') + '\n' : raw;
  const sb = { window: {} }; vm.createContext(sb); vm.runInContext(text, sb, { filename: input, timeout: 5000 });
  if (!sb.window.MODEL) throw new Error('it does not set window.MODEL');
  M = JSON.parse(JSON.stringify(sb.window.MODEL));
} catch (e) { console.error('Cannot read ' + input + ': ' + e.message); process.exit(2); }
let A = null;
try { A = loadIcons(readFileSync(template, 'utf8')); } catch (e) { A = null; }
const builtin = (name) => (A && A.has(name) ? name : 'tabler:' + name);   // a name the template does not carry: the Tabler icon

// ---- Simple Icons: title, aliases → slug
const idx = await simpleIconsIndex({ noFetch, cache: iconCache, dirs: [process.cwd(), dirname(resolve(input)), here] });
const slugOf = A && A.siSlug ? A.siSlug : (t) => String(t).toLowerCase().replace(/\+/g, 'plus').replace(/\./g, 'dot').replace(/&/g, 'and').normalize('NFD').replace(/[^a-z0-9]/g, '');
const BRAND = new Map(), TITLE = new Map();
if (idx.icons) {
  for (const pass of ['title', 'alias']) for (const e of idx.icons) {
    if (!e || !e.title) continue;
    const slug = e.slug || slugOf(e.title);
    TITLE.set(slug, e.title);
    const names = pass === 'title' ? [e.title, slug] : [].concat(e.aliases && e.aliases.aka || [], e.aliases && e.aliases.old || [], (e.aliases && e.aliases.dup || []).map((d) => d && d.title));
    for (const n of names) { const k = n && slugOf(n); if (k && !BRAND.has(k)) BRAND.set(k, slug); }
  }
}
// short forms people write for a technology whose logo has a longer name
const SYNONYM = { postgres: 'postgresql', pg: 'postgresql', k8s: 'kubernetes', node: 'nodedotjs', nodejs: 'nodedotjs', js: 'javascript', ts: 'typescript', mongo: 'mongodb',
  golang: 'go', py: 'python', reactjs: 'react', vue: 'vuedotjs', vuejs: 'vuedotjs', nextjs: 'nextdotjs', nuxtjs: 'nuxt', expressjs: 'express', tf: 'terraform', es: 'elasticsearch',
  elastic: 'elasticsearch', rabbit: 'rabbitmq', mssql: 'microsoftsqlserver', sqlserver: 'microsoftsqlserver', gh: 'github', dotnet: 'dotnet', csharp: 'csharp' };
function logo(t) {
  const k = slugOf(String(t).replace(/\bv?\d+(?:[.-]\d+)*(?:\.x)?\b/gi, ' '));   // "Python 3.12" → python, "nginx 1.27" → nginx
  if (!k) return null;
  const slug = BRAND.get(k) || (SYNONYM[k] && TITLE.has(SYNONYM[k]) ? SYNONYM[k] : null);
  return slug ? { ref: 'si:' + slug, title: TITLE.get(slug) || slug } : null;
}
// a phrase and its parts split at +, /, ",", & ("REACT + NGINX", "minio/mc"), whole first
const parts = (t) => { const s = String(t).trim(); const p = s.split(/\s*[+\/,&]\s*|\s+and\s+/i).map((x) => x.trim()).filter(Boolean); return p.length > 1 ? [s].concat(p) : [s]; };

// ---- built-in icons: by words (whole words only), then by type or schema kind
const WORDS = [
  [/\b(queues?|message broker|broker|kafka|rabbitmq|sqs|pub\/?sub|celery|enqueue[sd]?)\b/i, 'stack-push', 'a queue'],
  [/\b(caches?|caching|memcached?)\b/i, 'stack', 'a cache'],
  [/\b(buckets?|object stor(e|age)|s3|blob stor(e|age))\b/i, 'bucket', 'object storage'],
  [/\b(search|full-text|elasticsearch|opensearch|solr)\b/i, 'search', 'search'],
  [/\b(auth|authentication|authori[sz]ation|login|jwt|oauth2?|oidc|sso|identity)\b/i, 'fingerprint', 'authentication'],
  [/\b(e-?mail|mail|smtp)\b/i, 'mail', 'mail'],
  [/\b(webhooks?)\b/i, 'webhook', 'a webhook'],
  [/\b(cron|schedul(e|er|ed|ing)|timers?)\b/i, 'clock', 'a schedule'],
  [/\b(cli|terminal|command[- ]line)\b/i, 'terminal', 'a command line'],   // not "shell": an app shell is a web page
  [/\b(gateway|reverse proxy|proxy|proxies|ingress|load[- ]balanc(er|ing))\b/i, 'load-balancer', 'a gateway or proxy'],
  [/\b(llm|machine learning|inference|ml model)\b/i, 'brain', 'machine learning'],
  [/\b(payments?|billing|invoic(e|es|ing))\b/i, 'credit-card', 'payments'],
  [/\b(metrics|monitoring|dashboards?|observability)\b/i, 'chart-line', 'monitoring'],
  [/\b(logs|logging|telemetry|tracing)\b/i, 'activity', 'logs'],
  [/\b(events?|event bus|streams?|streaming)\b/i, 'broadcast', 'events'],
  [/\b(spa|single-page app|web ?app|frontend|front-end)\b/i, 'browser', 'a web front end'],
  [/\b(mobile app|ios|android)\b/i, 'device-mobile', 'a mobile app'],
  [/\b(workers?|background jobs?)\b/i, 'cpu', 'a worker'],
  [/\b(rest api|api|graphql|grpc|endpoints?)\b/i, 'api', 'an API'],
  [/\b(sql|database|rdbms)\b/i, 'database', 'a database'],
  [/\b(uploads?|file storage|files)\b/i, 'files', 'files']
];
const BY_TYPE = { person: 'user', system: 'box', ext: 'world', sibling: 'box', container: 'server', store: 'database', component: 'puzzle', code: 'code', state: 'refresh' };
const STRONG_TYPES = new Set(['person', 'store']);   // type defaults --apply-to writes without --all
const NO_WORDS = new Set(['person', 'state']);
// a model as JSON with its keys sorted: the same model whatever order the file writes its fields in
const stable = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((y) => [y, x[y]])) : x));
const BY_KIND = { relational: 'database', document: 'file-code', 'json-schema': 'json', ontology: 'topology-star', 'object-store': 'bucket', queue: 'stack-push', api: 'api', other: 'file' };

function suggest(o, what) {
  const logos = [], seen = new Set();
  const push = (x, why) => { if (x && !seen.has(x.ref)) { seen.add(x.ref); logos.push({ ref: x.ref, basis: 'logo', why: why + ' → ' + x.title }); } };
  if (idx.icons) {
    const tag = typeof o.tag === 'string' && o.tag.includes('·') ? o.tag.split('·').slice(1).join('·') : '';
    for (const seg of tag.split('·')) for (const p of seg.trim() ? parts(seg) : []) push(logo(p), 'tag "' + seg.trim() + '"');
    if (typeof o.name === 'string') push(logo(o.name), 'name "' + o.name + '"');
    for (const t of [].concat(o.tech || [])) for (const p of parts(t)) push(logo(p), 'tech "' + t + '"');
  }
  // words: the name, the tag and the tech (not the summary line, which describes what it does: "uploads batches" is no file
  // store); a person is a user and a state a state whatever their words say
  const words = what === 'schema' || !NO_WORDS.has(o.type) ? [o.name, o.tag].concat(o.tech || []).filter((x) => typeof x === 'string').join(' · ') : '', byWord = [];
  for (const [re, name, what_] of WORDS) if (words && re.test(words) && !byWord.some((w) => w.ref === builtin(name))) byWord.push({ ref: builtin(name), basis: 'word', why: 'its words say ' + what_ + ' ("' + (words.match(re) || [''])[0] + '")' });
  const t = what === 'schema' ? BY_KIND[o.kind] : BY_TYPE[o.type];
  const byType = t ? [{ ref: builtin(t), basis: 'type', why: what === 'schema' ? 'its kind (' + o.kind + ')' : 'its type (' + o.type + ')' }] : [];
  const list = logos.concat(byWord, byType).filter((x, i, a) => a.findIndex((y) => y.ref === x.ref) === i);
  const best = list[0] || null;
  const applies = !!best && (best.basis !== 'type' || all || what === 'schema' || STRONG_TYPES.has(o.type));
  return { best, also: list.slice(1, 4), applies };
}

const rows = [];
for (const n of Array.isArray(M.nodes) ? M.nodes : []) if (n && n.id != null) rows.push({ what: 'node', id: String(n.id), type: n.type, current: n.icon, ...suggest(n, 'node') });
for (const s of Array.isArray(M.schemas) ? M.schemas : []) if (s && s.id != null) rows.push({ what: 'schema', id: String(s.id), type: 'schema:' + s.kind, current: s.icon, ...suggest(s, 'schema') });
const apply = rows.filter((r) => r.best && r.current === undefined && r.applies);

if (asJson) {
  console.log(JSON.stringify({ model: input, simpleIcons: idx.icons ? { version: idx.version, from: idx.from, logos: idx.icons.length } : { unavailable: idx.why },
    builtins: A ? A.names().length : 0, suggestions: rows.map((r) => ({ owner: r.what, id: r.id, type: r.type, current: r.current, icon: r.best && r.best.ref, basis: r.best && r.best.basis, why: r.best && r.best.why,
      applied: apply.includes(r), alternatives: r.also.map((x) => x.ref) })) }, null, 2));
} else {
  const lib = idx.icons ? 'Simple Icons ' + idx.version + ' (' + idx.icons.length + ' logos, ' + (idx.from === 'download' ? 'downloaded and cached' : 'from the ' + (idx.from === 'package' ? 'local npm package' : 'cache')) + ')' : 'no Simple Icons index (' + idx.why + '): built-in icons only';
  console.log('ICONS    ' + rows.length + ' boxes and schemas of ' + input + ': ' + rows.filter((r) => r.best).length + ' suggestions (' + ['logo', 'word', 'type'].map((b) => rows.filter((r) => r.best && r.best.basis === b).length + ' ' + b).join(', ') + '); ' +
    apply.length + ' would be applied; ' + rows.filter((r) => r.current !== undefined).length + ' already have an icon');
  console.log('         from ' + lib + '; built-in names: ' + (A ? A.names().length + ' (the template\'s icons block)' : 'none (the template has no icons block): tabler: references'));
  const W = { id: 20, type: 13, icon: 20 }, cut = (s, w) => { s = String(s == null ? '' : s); return s.length > w ? s.slice(0, w - 1) + '…' : s.padEnd(w); };
  console.log('\n  ' + cut('id', W.id) + ' ' + cut('type', W.type) + ' ' + cut('suggested', W.icon) + ' basis  why · also');
  for (const r of rows) {
    if (!r.best) { console.log('  ' + cut(r.id, W.id) + ' ' + cut(r.type, W.type) + ' ' + cut('-', W.icon) + ' -      nothing to suggest'); continue; }
    const mark = r.current !== undefined ? '  (keeps "' + r.current + '")' : apply.includes(r) ? '' : '  (weak: --all applies it)';
    console.log('  ' + cut(r.id, W.id) + ' ' + cut(r.type, W.type) + ' ' + cut(r.best.ref, W.icon) + ' ' + r.best.basis.padEnd(6) + ' ' + r.best.why + (r.also.length ? ' · also ' + r.also.map((x) => x.ref).join(', ') : '') + mark);
  }
  // the snippet: what to write into model.js
  const q = (s) => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
  const group = (w) => apply.filter((r) => r.what === w).map((r) => '    ' + (/^[A-Za-z_$][\w$]*$/.test(r.id) ? r.id : q(r.id)) + ': ' + q(r.best.ref));
  console.log('\n// The icons to apply (' + apply.length + '). Add `icon: \'…\'` to each element in model.js, or let suggest-icons.mjs do it:');
  console.log('//   node suggest-icons.mjs ' + input + ' --apply-to model-with-icons.js' + (all ? ' --all' : '') + '   (then compare, and keep the file you want)');
  console.log('// To try them first, paste this after window.MODEL = { … }; (a model.js should end up with the icon fields themselves):');
  console.log('(function (I) {\n  (window.MODEL.nodes || []).forEach(function (n) { if (I.nodes[n.id] && !n.icon) n.icon = I.nodes[n.id]; });\n  (window.MODEL.schemas || []).forEach(function (s) { if (I.schemas[s.id] && !s.icon) s.icon = I.schemas[s.id]; });\n})({\n  nodes: {\n' +
    group('node').join(',\n') + '\n  },\n  schemas: {\n' + group('schema').join(',\n') + '\n  }\n});');
  console.log('// Logos (si:) are trademarks of their owners, shown to identify the technology (Simple Icons, CC0-1.0). Built-in and tabler: icons: Tabler Icons, MIT.');
}

// ---- --apply-to: the same file with `icon: '…'` after each element's name (or id), checked by evaluating the result
if (applyTo) {
  const q = (s) => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const STR = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/.source;
  let out = text, pos = 0, missed = [];
  const edits = [];
  // elements appear in the file in list order (nodes, then the schemas after them): find each literal from where the last was
  for (const what of ['node', 'schema']) {
    for (const r of rows.filter((x) => x.what === what)) {
      const head = new RegExp('\\{\\s*([\'"]?)id\\1\\s*:\\s*([\'"])' + esc(r.id) + '\\2', 'g');
      head.lastIndex = pos;
      const m = head.exec(text);
      if (!m) { if (apply.includes(r)) missed.push(r.id); continue; }
      pos = m.index + m[0].length;
      if (!apply.includes(r)) continue;
      const next = text.slice(pos).search(/\{\s*(['"]?)id\1\s*:/), end = next < 0 ? text.length : pos + next;
      const nm = new RegExp('([\'"]?)name\\1\\s*:\\s*(?:' + STR + ')').exec(text.slice(pos, end));
      const at = nm ? pos + nm.index + nm[0].length : pos, json = /^\s*\{\s*"/.test(text.slice(m.index));
      edits.push([at, json ? ', "icon": ' + JSON.stringify(r.best.ref) : ', icon: ' + q(r.best.ref)]);
    }
  }
  edits.sort((a, b) => b[0] - a[0]).forEach(([at, s]) => { out = out.slice(0, at) + s + out.slice(at); });
  // the result must be the same model with exactly these icons added
  let ok = !missed.length, why = missed.length ? 'no literal found for ' + missed.join(', ') : '';
  if (ok) {
    try {
      const sb = { window: {} }; vm.createContext(sb); vm.runInContext(out, sb, { timeout: 5000 });
      const M2 = JSON.parse(JSON.stringify(sb.window.MODEL)), want = JSON.parse(JSON.stringify(M));
      for (const r of apply) (r.what === 'node' ? want.nodes : want.schemas).find((x) => String(x.id) === r.id).icon = r.best.ref;
      if (stable(M2) !== stable(want)) { ok = false; why = 'the edited file does not give the same model plus the icons'; }
    } catch (e) { ok = false; why = 'the edited file does not evaluate: ' + e.message; }
  }
  if (!ok) {   // fall back to the model as JSON with the icons in it (formatting and comments are lost; said so)
    const { modelJs } = await import('./model-from-rdf.mjs');
    const want = JSON.parse(JSON.stringify(M));
    for (const r of apply) (r.what === 'node' ? want.nodes : want.schemas).find((x) => String(x.id) === r.id).icon = r.best.ref;
    out = modelJs(want);
  }
  try { writeFileSync(applyTo, out); } catch (e) { console.error('Cannot write ' + applyTo + ': ' + e.message); process.exit(2); }
  const msg = 'WROTE    ' + applyTo + ': ' + apply.length + ' icon' + (apply.length === 1 ? '' : 's') + ' added to a copy of ' + input + (ok ? ' (the file\'s own text, one field per element)' : ' as JSON (' + why + '; its comments and layout are lost)');
  if (asJson) console.error(msg); else console.log('\n' + msg);
}
