#!/usr/bin/env node
// The user stories as an RDF graph: JSON-LD, Turtle, and .rete when a builder is available, in the terms of the user
// stories module of the C4 ontology (c4us:), linked into the architecture graph the explorer exports (its people,
// scenarios and steps, by the same IRIs). Optional: nothing else in the skill needs it.
//
// Readers' feedback goes in only with --with-feedback, into files of their own (stories-and-feedback.*), because it
// holds people's comments and the transcripts of their voice notes; the audio itself never does.
//
// The mapping is the page's own (the "stories-rdf" script of the plugin's template, never code from the page read), so
// the page's Download ▾ → "Stories as an RDF graph" gives the same triples. The page is read as data (its STORIES and
// NOTES blocks); nothing in it runs. No dependencies; Node 18 or later.
//
// Usage: node stories-rdf.mjs <stories page.html> [--out dir] [--with-feedback] [--notes file ...] [--model model.js]
//                             [--no-rete] [--check]
//   <page>           a page built by build-stories.mjs (or a story downloaded from it)
//   --out            default: the page's folder
//   --with-feedback  add the readers' notes: those inside the page and those in --notes files (story pages or feedback
//                    JSON), merged by id as the page merges them (the later `updated` wins); writes
//                    stories-and-feedback.jsonld / .ttl / .rete instead of stories.*
//   --model          the explorer's model.js: every architecture IRI the stories point at (people, scenarios, steps,
//                    the model) must be in its graph. Default: ../architecture-explorer/model.js from the page, when
//                    it exists; without a model the links are not checked
//   --no-rete        do not try to build the .rete file
//   --check          build and check, write nothing
// Exit code: 0 ok · 1 a link does not resolve, or a file cannot be read · 2 usage
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve, dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';

const HERE = dirname(fileURLToPath(import.meta.url));
const TEMPLATE = join(HERE, '..', 'templates', 'stories.html');
const EXPLORER = join(HERE, '..', '..', 'architecture-explorer', 'templates', 'explorer.html');
const USAGE = 'Usage: node stories-rdf.mjs <stories page.html> [--out dir] [--with-feedback] [--notes file ...] [--model model.js] [--no-rete] [--check]';

const argv = process.argv.slice(2), pos = [], notesFiles = [];
let out = null, withFeedback = false, modelArg = null, noRete = false, checkOnly = false;
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--help' || a === '-h') { console.log(USAGE); process.exit(0); }
  else if (a === '--out') out = argv[++i];
  else if (a === '--with-feedback') withFeedback = true;
  else if (a === '--notes') { while (argv[i + 1] && !argv[i + 1].startsWith('--')) notesFiles.push(argv[++i]); }
  else if (a === '--model') modelArg = argv[++i];
  else if (a === '--no-rete') noRete = true;
  else if (a === '--check') checkOnly = true;
  else if (a.startsWith('--')) { console.error('Unknown option ' + a + '\n' + USAGE); process.exit(2); }
  else pos.push(a);
}
if (pos.length !== 1) { console.error(USAGE); process.exit(2); }
if (notesFiles.length && !withFeedback) { console.error('--notes adds feedback: give --with-feedback too (feedback is left out unless asked for)'); process.exit(2); }
const page = resolve(pos[0]);
if (!existsSync(page)) { console.error('No such file: ' + pos[0]); process.exit(2); }
const outDir = resolve(out || dirname(page));

// ---------- read: the page's data blocks, as JSON ----------
function blockJSON(text, name, varName) {
  const B = `/* BEGIN ${name} */`, Z = `/* END ${name} */`, b = text.indexOf(B);
  if (b < 0) return undefined;
  const e = text.indexOf(Z, b); if (e < 0) throw new Error(`its ${name} block is cut off`);
  return JSON.parse(text.slice(b + B.length, e).trim().replace(new RegExp('^window\\.' + varName + '\\s*=\\s*'), '').replace(/;\s*$/, ''));
}
let S, pageNotes;
try {
  const t = readFileSync(page, 'utf8');
  S = blockJSON(t, 'STORIES', 'STORIES'); pageNotes = blockJSON(t, 'NOTES', 'STORY_NOTES') || [];
} catch (e) { console.error(`${pos[0]}: ${e.message}`); process.exit(1); }
if (!S || !Array.isArray(S.stories)) { console.error(`${pos[0]} is not a user stories page (no STORIES block)`); process.exit(1); }

let notes = null;
if (withFeedback) {
  const byId = new Map();
  const take = (list, from) => { for (const n of Array.isArray(list) ? list : []) { if (!n || typeof n.id !== 'string') continue; const o = byId.get(n.id); if (!o || Date.parse(n.updated) > Date.parse(o.updated)) byId.set(n.id, n); } };
  take(pageNotes, pos[0]);
  for (const f of notesFiles) {
    if (!existsSync(f)) { console.error('--notes: no such file ' + f); process.exit(1); }
    try { const t = readFileSync(f, 'utf8'), b = blockJSON(t, 'NOTES', 'STORY_NOTES'); take(b !== undefined ? b : (() => { const j = JSON.parse(t); return Array.isArray(j) ? j : j.notes; })(), f); }
    catch (e) { console.error(`--notes ${f}: ${e.message}`); process.exit(1); }
  }
  notes = [...byId.values()].filter((n) => !n.deleted);
}

// ---------- the mapping, from the plugin's template ----------
function scriptOf(file, id) {
  const m = readFileSync(file, 'utf8').match(new RegExp(`<script id="${id}">([\\s\\S]*?)</script>`));
  if (!m) { console.error(`${relative(process.cwd(), file)} has no <script id="${id}"> block`); process.exit(1); }
  return m[1];
}
const sb = { window: {}, encodeURIComponent }; vm.createContext(sb);
for (const id of ['stories-geom', 'stories-feedback', 'stories-rdf']) vm.runInContext(scriptOf(TEMPLATE, id), sb, { filename: id + '.js' });

// the architecture's graph, for the base of the IRIs (a page built before stories carried it) and to check the links
let modelFile = modelArg ? resolve(modelArg) : resolve(dirname(page), '..', 'architecture-explorer', 'model.js');
let arch = null;
if (existsSync(modelFile) && existsSync(EXPLORER)) {
  try {
    const ab = { window: {}, encodeURIComponent }; vm.createContext(ab);
    vm.runInContext(readFileSync(modelFile, 'utf8'), ab, { filename: 'model.js', timeout: 5000 });
    vm.runInContext(scriptOf(EXPLORER, 'rdf'), ab, { filename: 'rdf.js' });
    const g = ab.window.archRdf(ab.window.MODEL);
    arch = { base: g.base, model: g.modelIri, ids: new Set(g.resources.map((r) => r.id)) };
  } catch (e) { console.error(`${relative(process.cwd(), modelFile)}: ${e.message}`); process.exit(1); }
} else if (modelArg) { console.error('No such model: ' + modelArg); process.exit(2); }
else modelFile = null;

const rdf = S.rdf || {};
if (!rdf.base && arch) { S.rdf = { base: arch.base, model: arch.model }; }
const g = sb.window.StoriesRdf.graph(S, notes);
const warnings = [], errors = [];
if (!S.rdf || !S.rdf.base) warnings.push('the page carries no base IRI and no model was found: the stories get URN IRIs of their own and point at no architecture (rebuild the page with build-stories.mjs, next to the explorer\'s model.js)');
if (arch) {
  if (g.base !== arch.base) errors.push(`the page's base IRI ${g.base} is not the architecture's (${arch.base}): rebuild the page with build-stories.mjs`);
  for (const l of g.links) if (!arch.ids.has(l)) errors.push(`${l} is not in the architecture's graph (${relative(process.cwd(), modelFile)})`);
} else if (g.links.length) warnings.push(`no model to check against: ${g.links.length} links into the architecture's graph were not checked (--model)`);

for (const w of warnings) console.log('warning: ' + w);
for (const e of errors) console.error('error: ' + e);
const n = g.tripleCount(), stem = withFeedback ? 'stories-and-feedback' : 'stories';
console.log(`GRAPH    ${S.stories.length} stories, ${(S.personas || []).length} personas` + (withFeedback ? `, ${g.notes} notes` : ', no feedback') +
  `: ${n} triples, base ${g.base}` + (arch ? `; ${g.links.length} links into the architecture's graph, ${errors.length ? errors.length + ' broken' : 'all there'}` : ''));
if (errors.length) process.exit(1);
if (checkOnly) process.exit(0);

mkdirSync(outDir, { recursive: true });
const jsonld = join(outDir, stem + '.jsonld'), ttl = join(outDir, stem + '.ttl');
writeFileSync(jsonld, JSON.stringify(g.toJsonLd(), null, 2) + '\n');
console.log('WROTE    ' + relative(process.cwd(), jsonld));
writeFileSync(ttl, g.toTurtle());
console.log('WROTE    ' + relative(process.cwd(), ttl) + '  (the same graph as Turtle; terms ' + g.ontology + ')');
if (!noRete) console.log(await buildRete(g, jsonld, join(outDir, stem + '.rete'), (S.project || 'Project') + (withFeedback ? ' user stories and feedback' : ' user stories')));

// .rete, as build-explorer.mjs makes it: the rete CLI (with a dataset card), else the rete-graph npm package
async function buildRete(g, jsonld, reteOut, title) {
  const cli = spawnSync('rete', ['--version'], { encoding: 'utf8' });
  if (cli.status === 0) {
    const r = spawnSync('rete', ['build', jsonld, '-o', reteOut, '--card', '--title', title], { encoding: 'utf8' });
    if (r.status === 0 && existsSync(reteOut)) return 'WROTE    ' + relative(process.cwd(), reteOut) + '  (rete CLI, with dataset card)';
    return 'RETE     the rete CLI failed: ' + String(r.stderr || r.stdout || r.error || '').trim().split('\n')[0];
  }
  for (const from of [process.cwd(), outDir, HERE, join(HERE, '..', '..', '..', 'mcp')]) {
    let entry;
    try { entry = createRequire(join(from, 'noop.js')).resolve('rete-graph'); } catch { continue; }
    try {
      const rete = await import(pathToFileURL(entry).href);
      const bytes = await (rete.build || rete.default.build)(g.toNTriples(), 'nt');
      writeFileSync(reteOut, bytes);
      return 'WROTE    ' + relative(process.cwd(), reteOut) + '  (rete-graph npm package, ' + bytes.length + ' bytes)';
    } catch (e) { return 'RETE     rete-graph was found but failed: ' + e.message; }
  }
  return `RETE     ${relative(process.cwd(), reteOut)} skipped: neither the rete CLI nor the rete-graph npm package is available (or run: rete build ${relative(process.cwd(), jsonld)} -o ${relative(process.cwd(), reteOut)} --card --title "${title}")`;
}
