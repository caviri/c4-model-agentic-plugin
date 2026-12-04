#!/usr/bin/env node
// Coherence checks for an architecture model: the rules in the template's <script id="coherence"> block (flows that no arrow
// carries, data a step cannot reach, a queue with one side, containers that call each other, lifecycles with unreachable
// states, …), run as SPARQL over the model's RDF graph with rete-graph (WebAssembly). references/coherence-rules.md lists
// the rules; the same block runs in the page (Issues), in build-explorer.mjs (the findings embedded in the page) and in the
// MCP server (check_coherence). Findings the model dismisses (view.coherence.ignore) are counted apart.
// Usage: node check-coherence.mjs <index.html | model.js | graph.(ttl|jsonld|nt|nq|rete)> [--json] [--rule id[,id]] [--strict]
//          [--all] [--explain] [--sparql] [--log] [--template explorer.html]
//        node check-coherence.mjs --write-shapes [file]   ontology/c4-coherence-shapes.ttl from the rules (SHACL-SPARQL)
//        node check-coherence.mjs --check-shapes [file]   exit 1 when that file is not what --write-shapes would write
//   --json    the report as JSON (rules, findings with ids, focus and dismissals, counts)
//   --strict  warnings fail too
//   --all     also list the findings the model dismisses
//   --explain under each finding, how it was found: the rule's logic with the names, the values that matched, what was
//             checked and not found (the boxes it walked), the facts (triples); --sparql adds the two ASK queries
//             (where, true for it; unless, false). With --json: an "explain" object on each finding
//   --log     what the run did, per rule: candidates (where's), kept (none cleared by unless), findings, dismissed, ms, and
//             the cleared candidates by key; with --json the report keeps its timings
//   rete-graph is resolved from the working directory, the input's directory, this script's directory and the plugin's
//   mcp/ folder (npm install there, or `npm install rete-graph` anywhere on that path).
// Exit code: 0 = no error (no warning with --strict), 1 = errors (or warnings with --strict), 2 = usage, unreadable input or no rete-graph.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve, join, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_TEMPLATE = resolve(here, '../templates/explorer.html');
const PLUGIN = resolve(here, '../../..');
export const SHAPES_FILE = join(PLUGIN, 'ontology', 'c4-coherence-shapes.ttl');

// window.archRdf and window.archCoherence from the template, without a browser
export function loadCoherence(template = DEFAULT_TEMPLATE) {
  const html = readFileSync(template, 'utf8');
  const block = (id) => (html.match(new RegExp('<script id="' + id + '">([\\s\\S]*?)<\\/script>')) || [])[1];
  const rdf = block('rdf'), coh = block('coherence');
  if (!rdf) throw new Error('the template has no <script id="rdf"> block: ' + template);
  if (!coh) throw new Error('the template has no <script id="coherence"> block: ' + template);
  const sb = { window: {}, encodeURIComponent, decodeURIComponent }; vm.createContext(sb);
  vm.runInContext(rdf, sb, { filename: 'rdf.js' }); vm.runInContext(coh, sb, { filename: 'coherence.js' });
  return { archRdf: sb.window.archRdf, archCoherence: sb.window.archCoherence };
}

// the rete-graph package: { R (build, open), version, from } or null
export async function findRete(dirs = []) {
  for (const from of [process.cwd(), ...dirs, here, join(PLUGIN, 'mcp')]) {
    let entry;
    try { entry = createRequire(join(from, 'noop.js')).resolve('rete-graph'); } catch (e) { continue; }
    try {
      const m = await import(pathToFileURL(entry).href), R = m.build ? m : m.default;
      let version = '';
      try { let d = dirname(entry); for (let i = 0; i < 3 && !existsSync(join(d, 'package.json')); i++) d = dirname(d); version = JSON.parse(readFileSync(join(d, 'package.json'), 'utf8')).version || ''; } catch (e) { /* no version */ }
      return { R, version, from: entry };
    } catch (e) { /* found but broken: try the next */ }
  }
  return null;
}
export const RETE_MISSING = 'rete-graph is not installed: run `npm install` in the plugin\'s mcp/ folder (it depends on rete-graph), or `npm install rete-graph` in this project.';

// the plugin's version (its .claude-plugin/plugin.json), for the log
export function pluginStamp() {
  try { return 'c4-model-agentic-plugin ' + JSON.parse(readFileSync(join(PLUGIN, '.claude-plugin', 'plugin.json'), 'utf8')).version; } catch (e) { return 'c4-model-agentic-plugin'; }
}
// the findings for a model: { version, base, engine, triples, plugin, rules (per rule: count, candidates, kept, cleared),
// findings (each with bind: the values that matched), counts }. timings: keep ms (the report's and each rule's); a build
// leaves them out, so the same model gives the same bytes. $SOURCE_DATE_EPOCH, when set, dates the run (at)
export async function coherenceReport(model, { template = DEFAULT_TEMPLATE, rete = null, rules = null, timings = false } = {}) {
  const { archRdf, archCoherence } = loadCoherence(template);
  rete = rete || await findRete();
  if (!rete) { const e = new Error(RETE_MISSING); e.noRete = true; throw e; }
  const g = archRdf(model), nt = g.toNTriples();
  const graph = await rete.R.open(await rete.R.build(nt, 'nt'));
  // rete's rows (Term objects) → plain { kind, value, datatype } (the sandbox's runner reads them; JSON keeps it realm-free)
  const Q = async (q) => JSON.parse(JSON.stringify(archCoherence.fromRete(await graph.query(q))));
  const report = await archCoherence.run(JSON.parse(JSON.stringify(model)), Q, g.base, rules ? { rules } : {});
  const out = JSON.parse(JSON.stringify(report));
  out.engine = 'rete-graph' + (rete.version ? ' ' + rete.version : '');
  out.triples = g.tripleCount();
  out.plugin = pluginStamp();
  if (process.env.SOURCE_DATE_EPOCH && /^\d+$/.test(process.env.SOURCE_DATE_EPOCH)) out.at = new Date(+process.env.SOURCE_DATE_EPOCH * 1000).toISOString();
  if (!timings) { delete out.ms; out.rules.forEach((x) => { delete x.ms; }); }   // a build embeds the report: no timings (the same model gives the same bytes)
  return out;
}

// the model of a page (its MODEL block), a model.js, or a graph (via model-from-rdf.mjs)
export async function readModel(file, { template = DEFAULT_TEMPLATE } = {}) {
  const ext = extname(file).toLowerCase();
  if (['.ttl', '.jsonld', '.json', '.nt', '.nq', '.rete', '.trig'].includes(ext)) {
    const { modelFromRdf } = await import(pathToFileURL(join(here, 'model-from-rdf.mjs')).href);
    return (await modelFromRdf(file, { template })).model;
  }
  let text = readFileSync(file, 'utf8');
  if (ext === '.html' || ext === '.htm') {
    const m = text.match(/<script id="model">([\s\S]*?)<\/script>/);
    if (!m) throw new Error('no <script id="model"> block in ' + file);
    text = m[1];
  }
  const sb = { window: {} }; vm.createContext(sb);
  vm.runInContext(text, sb, { filename: 'model.js', timeout: 5000 });
  if (!sb.window.MODEL) throw new Error('no window.MODEL in ' + file);
  return JSON.parse(JSON.stringify(sb.window.MODEL));
}

// one finding as a report line: what it is about, where (its boxes, arrow, step), why it matters only in --json
export function findingLine(f) {
  const tag = f.dismissed ? 'DISMISSED' : f.severity === 'error' ? 'ISSUE' : f.severity === 'warning' ? 'WARN' : 'INFO';
  const where = f.focus.map((x) => x.kind === 'step' ? 'step ' + x.scenario + '#' + x.step : x.kind === 'relationship' ? 'edge ' + x.index + ' (' + x.from + ' → ' + x.to + ')' : x.kind === 'scenario' ? 'scenario ' + x.id : x.kind + ' ' + x.id);
  return (tag + ' '.repeat(Math.max(1, 9 - tag.length))) + '[' + f.rule + '] ' + f.message + (where.length ? '  · ' + where.join(', ') : '') + (f.dismissed ? '  · dismissed: ' + f.dismissed.reason : '');
}
export function summaryLine(r) {
  const c = r.counts;
  return 'COHERENCE ' + (c.open ? [c.error && c.error + ' error' + (c.error > 1 ? 's' : ''), c.warning && c.warning + ' warning' + (c.warning > 1 ? 's' : ''), c.info && c.info + ' note' + (c.info > 1 ? 's' : '')].filter(Boolean).join(', ') : 'nothing to report') +
    (c.dismissed ? ' (' + c.dismissed + ' dismissed in the model)' : '') + ' · ' + r.rules.length + ' rules · ' + r.engine + ' · references/coherence-rules.md explains each';
}

// ---- command line
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : null; };
  const template = resolve(opt('--template') || DEFAULT_TEMPLATE);
  const ruleOpt = opt('--rule');
  const json = args.includes('--json'), strict = args.includes('--strict'), all = args.includes('--all');
  const explainOpt = args.includes('--explain'), sparqlOpt = args.includes('--sparql'), logOpt = args.includes('--log');
  const ws = args.indexOf('--write-shapes'), cs = args.indexOf('--check-shapes');
  if (ws >= 0 || cs >= 0) {
    const i = ws >= 0 ? ws : cs, next = args[i + 1], file = resolve(next && !next.startsWith('--') ? next : SHAPES_FILE);
    const ttl = loadCoherence(template).archCoherence.shacl();
    if (ws >= 0) { writeFileSync(file, ttl); console.log('WROTE    ' + file + '  (' + loadCoherence(template).archCoherence.rules.length + ' SHACL-SPARQL shapes)'); process.exit(0); }
    const now = existsSync(file) ? readFileSync(file, 'utf8').replace(/\r\n/g, '\n') : '';
    if (now === ttl) { console.log('OK       ' + file + ' is up to date with the rules'); process.exit(0); }
    console.error('ERROR    ' + file + ' is out of date with the template\'s rules: run check-coherence.mjs --write-shapes'); process.exit(1);
  }
  const file = args.find((a) => !a.startsWith('--'));
  if (!file) { console.error('Usage: node check-coherence.mjs <index.html | model.js | graph.ttl> [--json] [--rule id[,id]] [--strict] [--all] [--explain] [--sparql] [--log]\n       node check-coherence.mjs --write-shapes | --check-shapes [file]'); process.exit(2); }
  let model;
  try { model = await readModel(resolve(file), { template }); } catch (e) { console.error('Cannot read ' + file + ': ' + e.message); process.exit(2); }
  const rete = await findRete([dirname(resolve(file))]);
  if (!rete) { console.error('ERROR    ' + RETE_MISSING); process.exit(2); }
  const { archCoherence } = loadCoherence(template);
  const rules = ruleOpt ? ruleOpt.split(',').map((s) => s.trim()).filter(Boolean) : null;
  const bad = (rules || []).filter((id) => !archCoherence.byId[id]);
  if (bad.length) { console.error('Unknown rule ' + bad.join(', ') + '. Rules: ' + archCoherence.rules.map((r) => r.id).join(', ')); process.exit(2); }
  let report;
  try { report = await coherenceReport(model, { template, rete, rules, timings: logOpt }); } catch (e) { console.error('ERROR    the rules could not run: ' + e.message); process.exit(2); }
  if (json) {
    if (explainOpt) report.findings.forEach((f) => { f.explain = archCoherence.explain(f, model, report); });
    if (logOpt) report.log = archCoherence.stats(report, model);
    console.log(JSON.stringify(report, null, 2));
  } else {
    report.findings.filter((f) => all || !f.dismissed).forEach((f) => {
      console.log(findingLine(f));
      if (explainOpt) archCoherence.explainText(archCoherence.explain(f, model, report), { sparql: sparqlOpt }).forEach((l) => console.log('         ' + l));
    });
    if (logOpt) console.log(archCoherence.logText(report, model, { source: 'check-coherence.mjs', at: new Date().toISOString().replace(/\.\d+Z$/, 'Z') }));
    console.log(summaryLine(report));
  }
  const c = report.counts;
  process.exit(c.error || (strict && c.warning) ? 1 : 0);
}
