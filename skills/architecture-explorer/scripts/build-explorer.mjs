#!/usr/bin/env node
// Builds an explorer page: template + a MODEL file → one self-contained HTML file, then validates it.
// Also writes the model as an RDF graph next to it (terms: the plugin's ontology, ontology/c4.ttl and c4-view.ttl):
//   architecture.jsonld   always (same mapping code as the page's export menu: the "rdf" script inside the template)
//   architecture.ttl      always, the same graph as Turtle
//   architecture.rete     when the `rete` CLI is on PATH, or the `rete-graph` npm package can be resolved; skipped otherwise
// Usage: node build-explorer.mjs <model.js | graph.nt|ttl|jsonld|rete> <out.html> [--template path/to/explorer.html] [--root path/to/repo] [--strict] [--no-rdf] [--from-rdf] [--no-coherence]
//   <model.js> contains exactly what goes between the MODEL markers:  window.MODEL = { ... };
//   a graph instead (recognised by its extension, or forced with --from-rdf) recreates the MODEL from the RDF first,
//              with model-from-rdf.mjs: the graph holds everything the page draws
//   --root     passed on to check-model.mjs: verifies every `path` / `line` against the repository
//   --history  <history.json> from the architecture-history skill (arch-history.mjs timeline): embeds the versions, so the
//              page gets its timeline bar and compare mode (with that skill's history-core.js, the comparison code)
//   images     relative image paths in the model (img/screen.png, next to model.js; on nodes, edges, scenarios, steps, schemas and
//              entities) must exist: a missing one is an error.
//              By default they are copied next to the page, at the same relative path, so the page and its folder go
//              together (and index.html, architecture.ttl and .jsonld stay small).
//   --embed-images  put them into the page instead, as data: URIs, so index.html is one file that travels alone (an
//              attachment, a chat upload, a host that serves no folder). The page's MODEL block is then the model as JSON,
//              and its RDF graph carries the data: URIs too. Images over 2 MB are copied, not embedded (warning).
//   --images-from <dir>  where relative image paths start (default: the folder of the model file, or of the graph)
//   icons      `icon` on nodes, edges, scenarios, schemas and entities (references/data-model.md, "Icons"). A built-in name or a
//              key of MODEL.icons needs nothing. A library icon (tabler:<name>, si:<slug>) is resolved here and written into
//              the page's <script id="icon-data"> block (never into the model): from a local npm package (simple-icons,
//              @tabler/icons) if one is found, else from the pinned version on jsDelivr (icon-library.mjs), cached on disk per
//              version. One that cannot be resolved is a warning, and the page draws a placeholder. An icon file next to
//              model.js (img/icons/gpu.svg) is copied or embedded like an image.
//   --no-fetch     no network: library icons only from a local package or the cache
//   --icon-cache <dir>  the cache folder (default: the OS cache folder, or $C4_ICON_CACHE; icon-library.mjs, cacheRoot())
//   Icon suggestions from each box's tech and type: suggest-icons.mjs <model.js>.
// Mermaid diagrams of the same map, for a README or a pull request: model-to-mermaid.mjs <model.js> [--level N | --all].
//   coherence  with rete-graph available (resolved like check-coherence.mjs: here, the output folder, the plugin's mcp/), the
//              coherence rules run on the model's graph and their findings go into the page (<script id="coherence-data">),
//              so its Issues area works offline; without it the page can still check in the browser (Issues → Re-check, with
//              the network). --no-coherence (or --no-rdf) leaves the block empty. The findings carry no timings: the same model and the
//              same rete-graph give the same page.
// Exit code: 0 = written and valid, 1 = written but the model has errors, 2 = nothing written.
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync, copyFileSync } from 'node:fs';
import { dirname, resolve, join, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { iconOwners, customIcons, parseIconRef, loadIcons, libraryRefs, resolveLibraryIcons, iconDataScript, ICON_DATA_BLOCK, LIBRARIES } from './icon-library.mjs';

const here = dirname(fileURLToPath(import.meta.url));
// the page's format: what a page of this kind carries (the MODEL block, the history block). Raise it when a page's
// blocks change shape, and add the migration to skills/update-communications/scripts/migrations.mjs
const PAGE_FORMAT = 1;
function pluginVersion() { try { return JSON.parse(readFileSync(resolve(here, '../../../.claude-plugin/plugin.json'), 'utf8')).version || 'unknown'; } catch (e) { return 'unknown'; } }
function stampPage(page, kind, format, tpl) {
  const eol = page.includes('\r\n') ? '\r\n' : '\n';
  const sha = createHash('sha256').update(String(tpl).replace(/\r\n/g, '\n')).digest('hex').slice(0, 12);
  const meta = '<meta name="generator" content="c4-model-agentic-plugin ' + pluginVersion() + '">' + eol +
    '<meta name="c4-page" content="' + kind + '; format ' + format + '; template sha256:' + sha + '">' + eol;
  // only in the <head>: the scripts may hold such text in strings
  const end = page.search(/<\/head>/i); if (end < 0) return page;
  let head = page.slice(0, end).replace(/<meta name="(generator|c4-page)" content="[^"]*">\r?\n?/g, '');
  head = /<meta charset="utf-8">\r?\n/i.test(head) ? head.replace(/<meta charset="utf-8">\r?\n/i, (m) => m + meta) : head.replace(/<head>\r?\n?/i, (m) => m + meta);
  return head + page.slice(end);
}
const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : null; };
const template = flag('--template') || resolve(here, '../templates/explorer.html');
const root = flag('--root');
const historyFile = flag('--history'), imagesFrom = flag('--images-from'), iconCache = flag('--icon-cache');
const strict = args.includes('--strict'), noRdf = args.includes('--no-rdf'), noCoherence = args.includes('--no-coherence'), embedImages = args.includes('--embed-images'), noFetch = args.includes('--no-fetch');
const [modelFile, outFile] = args.filter((a) => !a.startsWith('--'));
if (!modelFile || !outFile) { console.error('Usage: node build-explorer.mjs <model.js | graph.nt|ttl|jsonld|rete> <out.html> [--template explorer.html] [--root repo] [--strict] [--no-rdf] [--from-rdf] [--history history.json] [--embed-images] [--images-from dir] [--no-fetch] [--icon-cache dir]'); process.exit(2); }
const fromRdf = args.includes('--from-rdf') || /\.(nt|nq|ttl|jsonld|rete)$/i.test(modelFile);

let html, model;
try {
  html = readFileSync(template, 'utf8');
  if (fromRdf) {
    const { modelFromRdf, modelJs } = await import('./model-from-rdf.mjs');
    const r = await modelFromRdf(modelFile, { template });
    model = modelJs(r.model).trim();
    console.log('MODEL    recreated from ' + modelFile + '  (' + r.triples + ' triples, ' + r.via + ')');
  } else model = readFileSync(modelFile, 'utf8').trim();
}
catch (e) { console.error('Cannot read input: ' + e.message); process.exit(2); }

const block = /\/\* BEGIN MODEL \*\/[\s\S]*?\/\* END MODEL \*\//;
if (!block.test(html)) { console.error('Template has no /* BEGIN MODEL */ … /* END MODEL */ block: ' + template); process.exit(2); }
if (/<\/script/i.test(model)) { console.error('The model contains "</script", which would end the script block early. Write it as "<\\/script".'); process.exit(2); }
if (!/window\.MODEL\s*=/.test(model)) { console.error('The model file must assign window.MODEL = { ... };'); process.exit(2); }
model = model.replace(/^\/\* BEGIN MODEL \*\/\s*/, '').replace(/\s*\/\* END MODEL \*\/$/, '');

// ---- images: relative paths must exist; copied next to the page, or embedded as data: URIs (--embed-images)
const outDir = dirname(resolve(outFile)), imgBase = resolve(imagesFrom || dirname(resolve(modelFile)));
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', avif: 'image/avif' };
const EMBED_MAX = 2 * 1024 * 1024;
let imageErrors = 0, M = null, iconFiles = null;
const ICONS = loadIcons(html);   // the template's icons block: which names are built in, and how the page reads a reference
{
  try { const sb = { window: {} }; vm.createContext(sb); vm.runInContext(model, sb, { filename: 'model.js', timeout: 5000 }); M = sb.window.MODEL ? JSON.parse(JSON.stringify(sb.window.MODEL)) : null; }
  catch (e) { M = null; }   // check-model.mjs reports it
  const owners = [];
  if (M) {
    (M.nodes || []).forEach((n) => n && owners.push(['node "' + n.id + '"', n]));
    (M.edges || []).forEach((e, i) => e && owners.push(['edges[' + i + ']', e]));
    (M.scenarios || []).forEach((s) => { if (!s) return; owners.push(['scenario "' + s.id + '"', s]); (s.steps || []).forEach((st, j) => st && owners.push(['scenario "' + s.id + '" step ' + (j + 1), st])); });
    (M.schemas || []).forEach((s) => s && owners.push(['schema "' + s.id + '"', s]));     // the data layer: schemas and entities carry images too
    (M.entities || []).forEach((e) => e && owners.push(['entity "' + e.id + '"', e]));
  }
  const rel = [];
  for (const [where, o] of owners) for (const im of Array.isArray(o.images) ? o.images : []) {
    if (im && typeof im.src === 'string' && im.src && !/^[a-z][a-z0-9+.-]*:/i.test(im.src) && !/^[\\/]/.test(im.src)) rel.push({ where, im });
  }
  // icons that are files next to model.js (img/icons/gpu.svg, not a key of MODEL.icons) go the same way as images
  for (const x of M ? iconOwners(M) : []) if (parseIconRef(x.ref, customIcons(M), ICONS).kind === 'file') {
    rel.push({ where: x.where.charAt(0).toLowerCase() + x.where.slice(1), icon: true, im: { get src() { return x.owner.icon; }, set src(v) { x.owner.icon = v; } } });
  }
  const cnt = { image: { n: 0, copied: 0, embedded: 0, missing: 0 }, icon: { n: 0, copied: 0, embedded: 0, missing: 0 } };
  let bytes = 0;
  const done = new Set();
  for (const r of rel) {
    const what = r.icon ? 'icon' : 'image', c = cnt[what]; c.n++;
    const src = r.im.src.replace(/[?#].*$/, ''), abs = resolve(imgBase, src);
    if (!(abs + sep).startsWith(imgBase + sep) || !existsSync(abs) || !statSync(abs).isFile()) { console.log('ERROR    ' + r.where + ': ' + what + ' "' + r.im.src + '" not found at ' + abs); imageErrors++; c.missing++; continue; }
    const size = statSync(abs).size;
    if (!r.icon && size > 1024 * 1024) console.log('WARNING  ' + r.where + ': image "' + r.im.src + '" is ' + (size / 1048576).toFixed(1) + ' MB; scale screenshots down (about 1600 px wide is plenty)');
    if (r.icon && size > 100 * 1024) console.log('WARNING  ' + r.where + ': icon "' + r.im.src + '" is ' + Math.round(size / 1024) + ' KB; an icon is drawn at 16 to 24 px, so a small SVG is plenty');
    if (embedImages && size <= EMBED_MAX) {
      const ext = ((/\.([a-z0-9]+)$/i.exec(src) || [])[1] || '').toLowerCase();
      r.im.src = 'data:' + (MIME[ext] || 'application/octet-stream') + ';base64,' + readFileSync(abs).toString('base64');
      c.embedded++; bytes += r.im.src.length; continue;
    }
    if (embedImages) console.log('WARNING  ' + r.where + ': ' + what + ' "' + r.im.src + '" is over ' + EMBED_MAX / 1048576 + ' MB, so it is copied next to the page instead of embedded');
    const dest = resolve(outDir, src);
    if (!done.has(dest)) { done.add(dest); if (dest !== abs) { mkdirSync(dirname(dest), { recursive: true }); copyFileSync(abs, dest); c.copied++; } }
  }
  if (cnt.image.embedded + cnt.icon.embedded) {
    const { modelJs } = await import('./model-from-rdf.mjs');
    model = modelJs(M).trim();
    if (bytes > 6 * 1024 * 1024) console.log('WARNING  the embedded images add ' + (bytes / 1048576).toFixed(1) + ' MB to the page and to its RDF graph');
  }
  const C = cnt.image, kb = Math.round(bytes / 1024);
  if (C.n) console.log('IMAGES   ' + C.n + ' relative image' + (C.n > 1 ? 's' : '') + ' from ' + imgBase + ': ' +
    [C.embedded ? C.embedded + ' embedded as data: URIs' + (cnt.icon.embedded ? '' : ' (' + kb + ' KB)') : '', C.copied ? C.copied + ' copied next to the page' : '', C.missing ? C.missing + ' missing' : '',
      !C.embedded && !C.copied && !C.missing ? 'already next to the page' : ''].filter(Boolean).join(', '));
  if (cnt.icon.n) iconFiles = cnt.icon;
}

// ---- icons: library references (tabler:<name>, si:<slug>) that are neither in MODEL.icons nor built in, resolved into the
// page's <script id="icon-data"> block (the model is not changed: the reference is enough to resolve them again)
let iconData = {};
if (M) {
  const refs = libraryRefs(M, ICONS), parts = [];
  if (iconFiles) parts.push(iconFiles.n + ' icon file' + (iconFiles.n > 1 ? 's' : '') + ' next to model.js: ' +
    [iconFiles.embedded ? iconFiles.embedded + ' embedded as data: URIs' : '', iconFiles.copied ? iconFiles.copied + ' copied next to the page' : '', iconFiles.missing ? iconFiles.missing + ' missing' : '',
      !iconFiles.embedded && !iconFiles.copied && !iconFiles.missing ? 'already next to the page' : ''].filter(Boolean).join(', '));
  if (refs.length) {
    const r = await resolveLibraryIcons(refs, { A: ICONS, noFetch, cache: iconCache, dirs: [process.cwd(), outDir, dirname(resolve(modelFile)), here] });
    iconData = r.data;
    const ok = Object.keys(r.data).length, bad = Object.keys(r.unresolved);
    const how = [r.from.package ? r.from.package + ' from a local npm package' : '', r.from.cache ? r.from.cache + ' from the cache' : '', r.from.download ? r.from.download + ' downloaded from jsDelivr' : ''].filter(Boolean);
    const libs = Object.keys(r.versions).sort().map((k) => LIBRARIES[k].title + ' ' + r.versions[k]);
    parts.push(refs.length + ' library icon' + (refs.length > 1 ? 's' : '') + ': ' + ok + ' written into the page' + (how.length ? ' (' + how.join(', ') + (libs.length ? '; ' + libs.join(', ') : '') + ')' : '') +
      (bad.length ? ', ' + bad.length + ' not resolved (drawn as a placeholder)' : ''));
    if (r.from.download) parts.push('cache: ' + r.cacheDir);
    for (const ref of bad) parts.push('  not resolved  ' + ref + ': ' + r.unresolved[ref]);
    if (bad.some((ref) => /--no-fetch/.test(r.unresolved[ref]))) parts.push('  (build once without --no-fetch to fill the cache at ' + r.cacheDir + ', or install the simple-icons / @tabler/icons npm package)');
  }
  if (parts.length) console.log('ICONS    ' + parts.join('\n         '));
}

// ---- versions for the timeline bar and compare mode (architecture-history skill)
// the icon data first, so that nothing in the model text can be taken for its block
let page = html;
if (ICON_DATA_BLOCK.test(page)) page = page.replace(ICON_DATA_BLOCK, () => iconDataScript(iconData));
else if (Object.keys(iconData).length) console.log('ICONS    the template has no <script id="icon-data"> block, so the library icons are left out');
page = page.replace(block, () => '/* BEGIN MODEL */\n' + model + '\n/* END MODEL */');
if (historyFile) {
  const hblock = /\/\* BEGIN HISTORY \*\/[\s\S]*?\/\* END HISTORY \*\//;
  const coreFile = resolve(here, '../../architecture-history/scripts/history-core.js');
  let hist, core;
  try { hist = JSON.parse(readFileSync(historyFile, 'utf8')); core = readFileSync(coreFile, 'utf8').trim(); }
  catch (e) { console.error('Cannot read the history: ' + e.message); process.exit(2); }
  if (hist.format !== 'c4-architecture-history' || !Array.isArray(hist.versions)) { console.error(historyFile + ' is not a history.json written by arch-history.mjs timeline'); process.exit(2); }
  if (!hblock.test(page)) { console.error('Template has no /* BEGIN HISTORY */ … /* END HISTORY */ block: ' + template); process.exit(2); }
  // "</" would end the script block; U+2028 and U+2029 are line breaks to older script parsers: all three written as escapes
  const BS = String.fromCharCode(92), LS = String.fromCharCode(0x2028), PS = String.fromCharCode(0x2029);
  const data = JSON.stringify(hist).split('</').join('<' + BS + '/').split(LS).join(BS + 'u2028').split(PS).join(BS + 'u2029');
  page = page.replace(hblock, () => '/* BEGIN HISTORY */\nwindow.ARCH_HISTORY = ' + data + ';\n' + core + '\n/* END HISTORY */');
  console.log('HISTORY  ' + hist.versions.length + ' versions embedded from ' + historyFile + ' (' + hist.resolution + (hist.demo ? ', DEMONSTRATION DATA' : '') + ', ' + Math.round(data.length / 1024) + ' KB)');
}
// the version stamp (update-communications.mjs reads it): the plugin's version, and the template's fingerprint with its
// line endings normalised, so a CRLF and an LF checkout write the same page
page = stampPage(page, 'explorer', PAGE_FORMAT, html);
mkdirSync(outDir, { recursive: true });
writeFileSync(outFile, page);
console.log('WROTE    ' + outFile);

const check = spawnSync(process.execPath, [resolve(here, 'check-model.mjs'), outFile].concat(root ? ['--root', root] : [], strict ? ['--strict'] : []), { stdio: 'inherit' });

// ---- RDF graph, from the mapping code embedded in the template
if (!noRdf && check.status === 0) {
  try {
    const rdfCode = (html.match(/<script id="rdf">([\s\S]*?)<\/script>/) || [])[1];
    if (!rdfCode) throw new Error('the template has no <script id="rdf"> block');
    const sb = { window: {}, encodeURIComponent }; vm.createContext(sb);
    vm.runInContext(model, sb, { filename: 'model.js' }); vm.runInContext(rdfCode, sb, { filename: 'rdf.js' });
    const g = sb.window.archRdf(sb.window.MODEL);
    const jsonld = join(outDir, 'architecture.jsonld'), ttl = join(outDir, 'architecture.ttl'), reteOut = join(outDir, 'architecture.rete');
    writeFileSync(jsonld, JSON.stringify(g.toJsonLd(), null, 2) + '\n');
    console.log('WROTE    ' + jsonld + '  (' + g.tripleCount() + ' triples, base ' + g.base + ')');
    writeFileSync(ttl, g.toTurtle());
    console.log('WROTE    ' + ttl + '  (the same graph as Turtle' + (g.ontology ? '; terms ' + g.ontology : '; vocabulary overridden: ' + g.vocab) + ')');
    const note = await buildRete(g, jsonld, reteOut);
    console.log(note);
  } catch (e) { console.log('RDF      skipped: ' + e.message); }
}
// ---- coherence findings, embedded in the page (after the RDF step: the same graph, from the page's own MODEL block)
if (!noCoherence && !noRdf && check.status === 0) {   // --no-rdf: no graph work at all (the playground stays the template and its model)
  try {
    const C = await import(pathToFileURL(join(here, 'check-coherence.mjs')).href);
    const rete = await C.findRete([outDir]);
    if (!rete) console.log('COHERENCE skipped: rete-graph is not installed (npm install in the plugin\'s mcp/ folder); the page can still check in the browser (Issues → Re-check, with the network)');
    else {
      const report = await C.coherenceReport(await C.readModel(outFile), { template, rete });
      const built = readFileSync(outFile, 'utf8'), re = /^<script id="coherence-data">[\s\S]*?<\/script>/m;   // the block itself, at the start of a line (not a mention in a comment)
      if (!re.test(built)) console.log('COHERENCE skipped: the template has no <script id="coherence-data"> block');
      else {
        writeFileSync(outFile, built.replace(re, () => '<script id="coherence-data">window.ARCH_COHERENCE = ' + JSON.stringify(report).replace(/<\//g, '<\\/') + ';</script>'));
        console.log(C.summaryLine(report));
      }
    }
  } catch (e) { console.log('COHERENCE skipped: ' + e.message); }
}
process.exit(check.status === 0 && !imageErrors ? 0 : 1);

async function buildRete(g, jsonld, reteOut) {
  // 1. the rete CLI: the only route that can embed a dataset card and title
  const cli = spawnSync('rete', ['--version'], { encoding: 'utf8' });
  if (cli.status === 0) {
    const r = spawnSync('rete', ['build', jsonld, '-o', reteOut, '--card', '--title', g.title], { encoding: 'utf8' });
    if (r.status === 0 && existsSync(reteOut)) return 'WROTE    ' + reteOut + '  (rete CLI, with dataset card)';
    return 'RETE     the rete CLI failed: ' + String(r.stderr || r.stdout || r.error || '').trim().split('\n')[0];
  }
  // 2. the rete-graph npm package, wherever it resolves from (working directory, output directory, this script)
  for (const from of [process.cwd(), outDir, here]) {
    let entry;
    try { entry = createRequire(join(from, 'noop.js')).resolve('rete-graph'); } catch (e) { continue; }
    try {
      const rete = await import(pathToFileURL(entry).href);
      const bytes = await (rete.build || rete.default.build)(g.toNTriples(), 'nt');
      writeFileSync(reteOut, bytes);
      return 'WROTE    ' + reteOut + '  (rete-graph npm package, ' + bytes.length + ' bytes; no dataset card: only the CLI embeds one)';
    } catch (e) { return 'RETE     rete-graph was found but failed: ' + e.message; }
  }
  return 'RETE     architecture.rete skipped: neither the rete CLI nor the rete-graph npm package is available (the page can still build it in the browser; or run: rete build architecture.jsonld -o architecture.rete --card --title "' + g.title + '")';
}
