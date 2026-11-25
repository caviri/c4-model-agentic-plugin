#!/usr/bin/env node
// Schema sources → the data layer of an explorer MODEL: schemas, entities (tables, classes, objects, enums) with their
// fields, keys and references, and relations, with path and line filled in. Prints a fragment to paste into model.js
// (the three properties schemas / entities / relations of window.MODEL), or JSON. With --check, compares the source with
// the entities a model already has and lists the drift (exit code 1), to keep an explorer honest against migrations.
//
// Usage: node import-schema.mjs <file | directory | glob>... [options]
//
//   Inputs (several in one run make one fragment; links between them are found):
//     *.sql, *.ddl          SQL DDL: PostgreSQL first, MySQL and SQLite tolerated. Several files are migrations,
//                           applied in the order given (a directory or a glob is read in natural order: 2_ before 10_).
//     *.json, *.yaml        JSON Schema (2020-12, 2019-09, draft-07/-04) or OpenAPI 3 / Swagger 2 (told apart by content).
//                           YAML needs the yaml or js-yaml npm package; otherwise convert to JSON.
//     *.ttl, *.nt           OWL / RDFS ontologies, SHACL shapes, SKOS concept schemes (built-in reader, with lines).
//     *.jsonld              a JSON-LD context (a file with only "@context": a schema of kind other with one document
//                           entity, a field per term) or a JSON-LD ontology (needs rete-graph or jsonld). Packages are
//                           resolved from the working directory, the inputs' directories and this script's directory.
//   Globs are expanded by the script too (PowerShell and cmd do not): "db/migrations/*.sql".
//
//   Options (a value can be given per schema as <key>=<value>, the key being a file name, the schema's default id, its
//   kind or format, or sql · json · openapi · ttl · rdf · context; e.g. --in sql=postgres --in ttl=api --in context=api):
//     --format [file=]<f>   sql · json-schema · openapi · turtle · ntriples · jsonld · jsonld-context (default: detected)
//     --schema [k=]<id>     schema id (default: db for SQL, the ontology prefix, the API title, the file name)
//     --name [k=]<text>     schema name (default: "PostgreSQL schema", the ontology title, the API title, …)
//     --in [k=]<node id>    the node of the model the schema lives in (a store, a container, a component)
//     --desc [k=]<text>     schema description (default: the leading comment, the ontology / API description)
//     --id-prefix [k=]<p>   prefix for the entity ids of that schema (ids clash across schemas otherwise get <schema>-)
//     --match-names         also link tables / JSON objects to ontology classes (and columns to properties) by name
//     --no-guess            do not guess soft refs such as image_id → Image.id inside JSON Schemas
//     --root <dir>          paths in the fragment are relative to this directory (default: the working directory,
//                           which should be the project root the model's other paths are relative to)
//     --json                print JSON { schemas, entities, relations } instead of JavaScript
//     --out <file>          write the fragment to a file instead of stdout
//     --check <model>       compare with model.js (or model.json, or a built explorer .html) instead of printing:
//                           missing / extra entities and fields, changed types, keys, refs, defaults, values, indexes
//     --quiet               no summary on stderr
//
//   Cross-schema links (relations of kind maps): a JSON-LD context term whose IRI is an imported ontology property or
//   class; a JSON Schema $id equal to a class IRI; a "maps: iat:Annotation" marker in a table's or a column's SQL
//   comment (or an "x-maps" keyword in a JSON Schema); with --match-names, equal names.
//
// Examples:
//   node import-schema.mjs db/migrations --in postgres > data-layer.js
//   node import-schema.mjs api/openapi.json --in api --id-prefix api-
//   node import-schema.mjs ontology/iat.ttl ontology/iat-shapes.ttl context.jsonld --in ttl=web --in context=api
//   node import-schema.mjs db/migrations --schema db --check communications/architecture-explorer/model.js
//
// Exit code: 0 = done (no drift), 1 = drift found (--check), 2 = usage error or unreadable input.
import { readFileSync, writeFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { dirname, resolve, join, relative, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { importSchemas, summaryLines, toModelJs, toJson, checkDrift, ImportError, naturalCompare } from './schema-import-core.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const INPUT_EXT = new Set(['.sql', '.ddl', '.json', '.jsonld', '.yaml', '.yml', '.ttl', '.turtle', '.nt']);

function usage(msg) {
  if (msg) console.error(msg);
  console.error('Usage: node import-schema.mjs <file | directory | glob>... [--format [file=]f] [--schema [k=]id] [--name [k=]text] [--in [k=]node]\n' +
    '         [--desc [k=]text] [--id-prefix [k=]p] [--match-names] [--no-guess] [--root dir] [--json] [--out file] [--check model.js] [--quiet]\n' +
    '  (the full description is at the top of this script)');
  process.exit(2);
}

// ---- arguments
const argv = process.argv.slice(2);
if (!argv.length || argv.includes('-h') || argv.includes('--help')) {
  const all = readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1), end = all.findIndex((l) => !l.startsWith('//'));
  const head = all.slice(0, end < 0 ? all.length : end).map((l) => l.replace(/^\/\/ ?/, ''));
  console.log(head.join('\n')); process.exit(argv.length ? 0 : 2);
}
const multi = { format: [], schema: [], name: [], in: [], desc: [], 'id-prefix': [] };
const single = { root: null, out: null, check: null };
const flags = new Set(), inputs = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith('--')) {
    let name = a.slice(2), v;
    const eq = name.indexOf('=');
    if (eq > 0 && (multi[name.slice(0, eq)] || name.slice(0, eq) in single)) { v = name.slice(eq + 1); name = name.slice(0, eq); }
    if (multi[name] || name in single) {
      if (v === undefined) v = argv[++i];
      if (v === undefined) usage('--' + name + ' needs a value.');
      if (multi[name]) multi[name].push(v); else single[name] = v;
      continue;
    }
    if (['json', 'match-names', 'no-guess', 'quiet'].includes(a.slice(2))) { flags.add(a.slice(2)); continue; }
    usage('Unknown option ' + a + '.');
  }
  inputs.push(a);
}
if (!inputs.length) usage('Give at least one schema file, directory or glob.');
// "[key=]value" lists → a string, or { key: value, '*': value }
function keyed(list) {
  if (!list.length) return undefined;
  const o = {}; let plain;
  for (const v of list) { const m = /^([A-Za-z0-9_.\-/\\]+)=(.*)$/s.exec(v); if (m) o[m[1]] = m[2]; else plain = v; }
  if (!Object.keys(o).length) return plain;
  if (plain !== undefined) o['*'] = plain;
  return o;
}

// ---- inputs: files, directories (natural order), simple globs (* ? **)
function globToRe(p) { return new RegExp('^' + p.split('/').map((seg) => (seg === '**' ? '(?:.*/)?' : seg.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]') + '/')).join('').replace(/\(\?:\.\*\/\)\?\/?$/, '.*').replace(/\/$/, '') + '$'); }
function walk(dir, recursive, out = []) {
  for (const name of readdirSync(dir).sort(naturalCompare)) {
    const p = join(dir, name), st = statSync(p);
    if (st.isDirectory()) { if (recursive && !/^(node_modules|\.git)$/.test(name)) walk(p, true, out); } else out.push(p);
  }
  return out;
}
const files = [];
for (const raw of inputs) {
  const p = raw.replace(/\\/g, '/');
  if (existsSync(p) && statSync(p).isDirectory()) { const found = walk(p, false).filter((f) => INPUT_EXT.has(extname(f).toLowerCase())); if (!found.length) usage('No schema files in ' + raw + '.'); files.push(...found); continue; }
  if (existsSync(p)) { files.push(p); continue; }
  if (/[*?]/.test(p)) {
    const segs = p.split('/'), k = segs.findIndex((s) => /[*?]/.test(s)), base = segs.slice(0, k).join('/') || '.', rest = segs.slice(k).join('/');
    const re = globToRe(rest), recursive = rest.includes('/') || rest.includes('**');
    const found = existsSync(base) ? walk(base, recursive).filter((f) => re.test(relative(base, f).replace(/\\/g, '/'))) : [];
    if (!found.length) usage('No file matches ' + raw + '.');
    files.push(...found.sort(naturalCompare)); continue;
  }
  usage('Cannot read ' + raw + ': no such file.');
}

// ---- optional packages, resolved the way model-from-rdf.mjs resolves them
const search = [process.cwd(), ...new Set(files.map((f) => dirname(resolve(f)))), here];
const cache = new Map();
async function pkg(name) {
  if (cache.has(name)) return cache.get(name);
  let m = null;
  for (const from of search) { try { m = await import(pathToFileURL(createRequire(join(from, 'noop.js')).resolve(name)).href); break; } catch (e) { /* next */ } }
  cache.set(name, m); return m;
}
async function parseRdf(text, fmt) {
  const rete = await pkg('rete-graph');
  if (rete) {
    const R = rete.open ? rete : rete.default, g = await R.open(await R.build(text, fmt)), out = [];
    const term = (t) => (t.kind === 'iri' ? { type: 'iri', value: t.value } : t.kind === 'bnode' ? { type: 'bnode', value: String(t.value).replace(/^_:/, '') } : { type: 'literal', value: t.value, datatype: t.datatype || null, language: t.lang || null });
    for await (const [s, p, o, gr] of g.dump()) if (gr === null || gr === undefined) out.push([term(s), term(p), term(o)]);
    return { triples: out, via: 'rete-graph' };
  }
  if (fmt === 'ttl') {
    const n3 = await pkg('n3');
    if (n3) {
      const N = n3.Parser ? n3 : n3.default;
      const term = (t) => (t.termType === 'NamedNode' ? { type: 'iri', value: t.value } : t.termType === 'BlankNode' ? { type: 'bnode', value: t.value } : { type: 'literal', value: t.value, datatype: t.datatype ? t.datatype.value : null, language: t.language || null });
      return { triples: new N.Parser({ format: 'text/turtle' }).parse(text).filter((q) => q.graph.termType === 'DefaultGraph').map((q) => [term(q.subject), term(q.predicate), term(q.object)]), via: 'n3' };
    }
  }
  if (fmt === 'jsonld') {
    const jl = await pkg('jsonld');
    if (jl) {
      const J = jl.toRDF ? jl : jl.default, quads = await J.toRDF(JSON.parse(text));
      const term = (t) => (t.termType === 'NamedNode' ? { type: 'iri', value: t.value } : t.termType === 'BlankNode' ? { type: 'bnode', value: t.value.replace(/^_:/, '') } : { type: 'literal', value: t.value, datatype: t.datatype ? t.datatype.value : null, language: t.language || null });
      return { triples: quads.filter((q) => !q.graph || q.graph.termType === 'DefaultGraph').map((q) => [term(q.subject), term(q.predicate), term(q.object)]), via: 'jsonld' };
    }
  }
  throw new Error('reading ' + fmt + ' needs the ' + (fmt === 'jsonld' ? 'rete-graph or jsonld' : 'rete-graph or n3') + ' npm package (npm install rete-graph)');
}
async function parseYaml(text, path) {
  const y = await pkg('yaml');
  if (y) {
    const Y = y.parseDocument ? y : y.default, lc = new Y.LineCounter(), doc = Y.parseDocument(text, { lineCounter: lc });
    if (doc.errors && doc.errors.length) throw new ImportError(path + ': ' + doc.errors[0].message);
    const lines = new Map(), esc = (k) => String(k).replace(/~/g, '~0').replace(/\//g, '~1');
    const visit = (node, ptr) => {
      if (Y.isMap(node)) for (const pair of node.items) { const k = Y.isScalar(pair.key) ? pair.key.value : pair.key; const p = ptr + '/' + esc(k); if (pair.key && pair.key.range) lines.set(p, lc.linePos(pair.key.range[0]).line); visit(pair.value, p); }
      else if (Y.isSeq(node)) node.items.forEach((it, i) => { const p = ptr + '/' + i; if (it && it.range) lines.set(p, lc.linePos(it.range[0]).line); visit(it, p); });
    };
    visit(doc.contents, ''); lines.set('', 1);
    return { value: doc.toJS(), lines };
  }
  const j = await pkg('js-yaml');
  if (j) return { value: (j.load ? j : j.default).load(text), lines: null };
  throw new ImportError(path + ': reading YAML needs the yaml or js-yaml npm package (npm install yaml), or convert the file to JSON first.');
}

// ---- model for --check: model.js (window.MODEL = …), model.json, or a built explorer page
function loadModel(file) {
  const text = readFileSync(file, 'utf8');
  if (/\.json$/i.test(file)) return JSON.parse(text);
  const code = /\.html?$/i.test(file) ? (text.match(/\/\* BEGIN MODEL \*\/([\s\S]*?)\/\* END MODEL \*\//) || [])[1] : text;
  if (!code) throw new Error(file + ' has no /* BEGIN MODEL */ block');
  const sb = { window: {} }; vm.createContext(sb, { codeGeneration: { strings: false, wasm: false } });
  vm.runInContext(code, sb, { filename: file, timeout: 5000 });
  if (!sb.window.MODEL) throw new Error(file + ' does not set window.MODEL');
  return JSON.parse(JSON.stringify(sb.window.MODEL));
}

// ---- run
const root = resolve(single.root || process.cwd());
const formats = keyed(multi.format);
const sources = files.map((f) => {
  const abs = resolve(f); let rel = relative(root, abs).replace(/\\/g, '/');
  if (rel.startsWith('../') || /^[A-Za-z]:/.test(rel)) console.error('WARNING  ' + f + ' is outside ' + root + ' (--root): its path will not link to the code.');
  const fmt = typeof formats === 'string' ? formats : formats ? (formats[f] || formats[f.replace(/\\/g, '/')] || formats[f.replace(/\\/g, '/').split('/').pop()] || formats['*']) : undefined;
  return { path: rel, text: readFileSync(abs, 'utf8'), format: fmt };
});
let res;
try {
  res = await importSchemas(sources, {
    schema: keyed(multi.schema), name: keyed(multi.name), in: keyed(multi.in), desc: keyed(multi.desc), idPrefix: keyed(multi['id-prefix']),
    matchNames: flags.has('match-names'), guessRefs: !flags.has('no-guess'), parseRdf, parseYaml,
  });
} catch (e) {
  console.error((e instanceof ImportError ? 'Cannot import: ' : 'Import failed: ') + e.message);
  if (!(e instanceof ImportError) && process.env.DEBUG) console.error(e.stack);
  process.exit(2);
}
if (!flags.has('quiet') || single.check) for (const l of summaryLines(res)) console.error(l);

if (single.check) {
  let model;
  try { model = loadModel(single.check); } catch (e) { console.error('Cannot read the model: ' + e.message); process.exit(2); }
  const d = checkDrift(res, model, { schema: keyed(multi.schema) || null });
  for (const x of d.drift) console.log('DRIFT    ' + x);
  for (const x of d.notes) console.log('NOTE     ' + x);
  const n = res.entities.length;
  console.log(d.drift.length ? 'DRIFT    ' + d.drift.length + ' difference(s) between the source and ' + single.check + (d.compared.length ? ' (schema ' + d.compared.map(([a, b]) => (a === b ? a : a + ' ↔ ' + b)).join(', ') + ')' : '')
    : 'OK       ' + single.check + ' matches the source: ' + n + ' entities compared (schema ' + d.compared.map(([a, b]) => (a === b ? a : a + ' ↔ ' + b)).join(', ') + ')');
  process.exit(d.drift.length ? 1 : 0);
}

const quote = (a) => (/^[\w./\\:=@+-]+$/.test(a) ? a : '"' + a.replace(/"/g, '\\"') + '"');
const script = relative(process.cwd(), fileURLToPath(import.meta.url)).replace(/\\/g, '/');
const out = flags.has('json') ? toJson(res) : toModelJs(res, { header: [
  'Data layer imported by import-schema.mjs from ' + sources.map((s) => s.path).join(', ') + ':',
  'node ' + script + ' ' + argv.filter((a, i) => !(a === '--out' || argv[i - 1] === '--out')).map(quote).join(' '),
  'Paste into window.MODEL = { … }; then add `code` (ORM classes), `states` (lifecycle boxes) and step reads / writes by hand.',
] });
if (single.out) { writeFileSync(single.out, out); if (!flags.has('quiet')) console.error('WROTE    ' + single.out); }
else process.stdout.write(out);
