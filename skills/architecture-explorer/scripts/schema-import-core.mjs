// Schema sources → the data layer of an architecture MODEL (schemas[], entities[], relations[]; see
// references/data-model.md). Shared by import-schema.mjs (command line) and the MCP server (tool import_schema).
// No dependencies: SQL DDL, JSON (with line numbers), JSON Schema, OpenAPI 3 / Swagger 2 in JSON, Turtle and
// N-Triples, and JSON-LD contexts are read here. Two inputs need a parser from outside, passed in as hooks:
//   parseRdf(text, 'jsonld', path) → { triples, via }   JSON-LD documents that are ontologies (rete-graph, jsonld)
//   parseYaml(text, path) → { value, lines? }            OpenAPI / JSON Schema written in YAML (yaml, js-yaml)
// parseRdf is also tried for Turtle the built-in reader cannot read (it covers Turtle 1.1 without RDF-star / TriG).
//
// importSchemas(sources, options) → { schemas, entities, relations, warnings, report }
//   sources: [{ path, text, format? }]   path: repository-relative (it becomes `path`; `line` is filled in)
//   format: auto (default) · sql · json-schema · openapi · turtle · ntriples · jsonld · jsonld-context
//   options: schema, name, in, desc, idPrefix: a string, or { '<group>': value } where <group> is a schema kind
//            (relational, json-schema, api, ontology, document), a format, a default schema id or a file name;
//            matchNames (maps between tables / JSON objects and ontology classes by name), guessRefs (default true:
//            `image_id` → `Image.id` inside a JSON Schema), parseRdf, parseYaml.
// toModelJs(fragment) → the fragment as a readable JS literal to paste into model.js; toJson(fragment);
// summaryLines(result) → a short report; checkDrift(result, model, { schema }) → differences with a model.

export class ImportError extends Error {}

const RDF = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#', RDFS = 'http://www.w3.org/2000/01/rdf-schema#';
const OWL = 'http://www.w3.org/2002/07/owl#', XSD = 'http://www.w3.org/2001/XMLSchema#';
const SH = 'http://www.w3.org/ns/shacl#', SKOS = 'http://www.w3.org/2004/02/skos/core#';
const DCT = 'http://purl.org/dc/terms/', DCE = 'http://purl.org/dc/elements/1.1/', SDO = 'https://schema.org/';
const VANN = 'http://purl.org/vocab/vann/';
export const WELL_KNOWN_PREFIXES = {
  rdf: RDF, rdfs: RDFS, owl: OWL, xsd: XSD, sh: SH, skos: SKOS, dcterms: DCT, dc: DCE, schema: SDO, vann: VANN,
  foaf: 'http://xmlns.com/foaf/0.1/', prov: 'http://www.w3.org/ns/prov#', dcat: 'http://www.w3.org/ns/dcat#',
  csvw: 'http://www.w3.org/ns/csvw#', time: 'http://www.w3.org/2006/time#', geo: 'http://www.opengis.net/ont/geosparql#',
};
const BUILTIN_NS = [RDF, RDFS, OWL, XSD, SH];
export const FORMATS = ['sql', 'json-schema', 'openapi', 'turtle', 'ntriples', 'jsonld', 'jsonld-context'];
const FORMAT_ALIASES = { ddl: 'sql', postgres: 'sql', postgresql: 'sql', mysql: 'sql', sqlite: 'sql', jsonschema: 'json-schema', schema: 'json-schema',
  swagger: 'openapi', oas: 'openapi', ttl: 'turtle', nt: 'ntriples', 'n-triples': 'ntriples', 'json-ld': 'jsonld', context: 'jsonld-context',
  'jsonld-ctx': 'jsonld-context', owl: 'turtle', rdfs: 'turtle', shacl: 'turtle', rdf: 'turtle' };

// ---------------------------------------------------------------- small helpers
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const squash = (s) => String(s).replace(/\s+/g, ' ').trim();
const baseName = (p) => String(p || '').replace(/\\/g, '/').split('/').pop();
const dirName = (p) => { const s = String(p || '').replace(/\\/g, '/'); const i = s.lastIndexOf('/'); return i < 0 ? '' : s.slice(0, i); };
const stem = (p) => baseName(p).replace(/\.(schema|context|ctx|openapi|swagger)?\.?(json|jsonld|yaml|yml|ttl|turtle|nt|sql|ddl)$/i, '').replace(/\.(schema|context)$/i, '') || 'schema';
const slug = (s) => String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'schema';
const idSafe = (s) => String(s).replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'entity';
const dropUndef = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length)));
const ptrEsc = (k) => String(k).replace(/~/g, '~0').replace(/\//g, '~1');
const ptrUnesc = (k) => k.replace(/~1/g, '/').replace(/~0/g, '~');
function sentences(s, max = 3) {
  const t = squash(s); if (!t) return '';
  const parts = t.split(/(?<=[.!?])\s+(?=[A-Z0-9"'(«“])/);
  let out = parts.slice(0, max).join(' ').trim();
  if (out.length > 600) out = out.slice(0, 597).replace(/\s+\S*$/, '') + '…';
  return out;
}
// natural order: 2_x.sql before 10_x.sql
export function naturalCompare(a, b) { return String(a).localeCompare(String(b), 'en', { numeric: true, sensitivity: 'base' }); }
// annotations → (table | annotation), image_tags → imagetag, createdAt → createdat
function normName(s) {
  let t = String(s).replace(/^.*[:#/]/, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (t.length > 4 && t.endsWith('ies')) t = t.slice(0, -3) + 'y';
  else if (t.length > 4 && /(ses|xes|zes|ches|shes)$/.test(t)) t = t.slice(0, -2);
  else if (t.length > 3 && t.endsWith('s') && !t.endsWith('ss')) t = t.slice(0, -1);
  return t;
}
// "maps: iat:Annotation" (or "maps: <https://…>") in a comment or description: an explicit mapping to an ontology term
const MAPS_RE = /\bmaps(?:\s+to)?\s*:\s*(<[^>\s]+>|[A-Za-z][\w.-]*:[^\s,;)]*[^\s,;).]|https?:\/\/[^\s,;)]+)/gi;
function takeMaps(text) {
  if (!text) return { text, maps: [] };
  const maps = []; const t = String(text).replace(MAPS_RE, (m, v) => { maps.push(v.replace(/^<|>$/g, '')); return ''; });
  return { text: squash(t.replace(/\s+([.,;])/g, '$1').replace(/^[\s.,;:-]+|[\s,;:-]+$/g, '')), maps };
}

// ---------------------------------------------------------------- JSON with line numbers (JSON pointer → line)
export function parseJsonLines(text) {
  const n = text.length; let i = text.charCodeAt(0) === 0xfeff ? 1 : 0, line = 1; const lines = new Map();
  const fail = (m) => { throw new ImportError('JSON line ' + line + ': ' + m); };
  const ws = () => { for (;;) { const c = text[i]; if (c === '\n') { line++; i++; } else if (c === ' ' || c === '\t' || c === '\r') i++; else return; } };
  const ESC = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', '/': '/', '\\': '\\', '"': '"' };
  function str() {
    let out = ''; i++;
    for (;;) {
      if (i >= n) fail('unterminated string');
      const c = text[i++];
      if (c === '"') return out;
      if (c === '\\') { const e = text[i++]; if (e === 'u') { out += String.fromCharCode(parseInt(text.substr(i, 4), 16)); i += 4; } else if (ESC[e]) out += ESC[e]; else fail('bad escape \\' + e); }
      else { if (c === '\n') fail('newline in a string'); out += c; }
    }
  }
  const NUM = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
  function val(ptr) {
    ws(); if (!lines.has(ptr)) lines.set(ptr, line);
    const c = text[i];
    if (c === '{') {
      i++; const o = {}; ws();
      if (text[i] === '}') { i++; return o; }
      for (;;) {
        ws(); if (text[i] !== '"') fail('expected a property name');
        const kl = line, k = str(), p = ptr + '/' + ptrEsc(k); lines.set(p, kl);
        ws(); if (text[i] !== ':') fail('expected ":" after "' + k + '"'); i++;
        const v = val(p);
        if (k === '__proto__') Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true }); else o[k] = v;
        ws(); if (text[i] === ',') { i++; continue; } if (text[i] === '}') { i++; return o; } fail('expected "," or "}"');
      }
    }
    if (c === '[') {
      i++; const a = []; ws();
      if (text[i] === ']') { i++; return a; }
      for (;;) { a.push(val(ptr + '/' + a.length)); ws(); if (text[i] === ',') { i++; continue; } if (text[i] === ']') { i++; return a; } fail('expected "," or "]"'); }
    }
    if (c === '"') return str();
    if (text.startsWith('true', i)) { i += 4; return true; }
    if (text.startsWith('false', i)) { i += 5; return false; }
    if (text.startsWith('null', i)) { i += 4; return null; }
    NUM.lastIndex = i; const m = NUM.exec(text);
    if (m && m[0]) { i += m[0].length; return Number(m[0]); }
    return fail(i >= n ? 'unexpected end of the text' : 'unexpected "' + text.slice(i, i + 12) + '"');
  }
  const value = val(''); ws();
  if (i < n) fail('unexpected text after the JSON value');
  return { value, lines };
}

// ---------------------------------------------------------------- Turtle / N-Triples (no RDF-star, no TriG)
// → { triples: [[s, p, o, line]], prefixes, subjectLines: Map(iri → first line as a subject) }
// terms as the explorer's archRdf writes them: { type: 'iri' | 'bnode' | 'literal', value, datatype, language }
export function parseTurtle(text, { base = null } = {}) {
  const n = text.length; let i = text.charCodeAt(0) === 0xfeff ? 1 : 0, line = 1, bn = 0, baseIri = base;
  const prefixes = {}, triples = [], subjectLines = new Map(), labels = new Map();
  const fail = (m) => { throw new ImportError('Turtle line ' + line + ': ' + m); };
  const ws = () => { while (i < n) { const c = text[i]; if (c === '\n') { line++; i++; } else if (c === ' ' || c === '\t' || c === '\r') i++; else if (c === '#') { while (i < n && text[i] !== '\n') i++; } else return; } };
  const iri = (v) => ({ type: 'iri', value: v }), newB = () => ({ type: 'bnode', value: 'b' + (bn++) });
  const resolveIri = (r) => { if (/^[a-z][a-z0-9+.-]*:/i.test(r) || !baseIri) return r; try { return new URL(r, baseIri).href; } catch (e) { return baseIri + r; } };
  const hex = (len) => { const h = text.substr(i, len); if (!/^[0-9a-fA-F]+$/.test(h) || h.length !== len) fail('bad \\u escape'); i += len; return String.fromCodePoint(parseInt(h, 16)); };
  function iriRef() {
    i++; let out = '';
    for (;;) {
      if (i >= n) fail('unterminated IRI');
      const c = text[i++];
      if (c === '>') return resolveIri(out);
      if (c === '\\') { const e = text[i++]; if (e === 'u') out += hex(4); else if (e === 'U') out += hex(8); else fail('bad escape in an IRI'); }
      else if (c === '\n' || c === ' ') fail('space in an IRI'); else out += c;
    }
  }
  const NAME = /[A-Za-z0-9_\-.\u00B7\u00C0-\uFFFF]/, LOCAL = /[A-Za-z0-9_\-.:\u00B7\u00C0-\uFFFF]/;
  function pname() {
    const st = i; let p = '';
    while (i < n && NAME.test(text[i])) p += text[i++];
    if (text[i] !== ':') { i = st; return null; }
    i++; let l = '';
    for (;;) {
      const c = text[i];
      if (c !== undefined && LOCAL.test(c)) { l += c; i++; }
      else if (c === '%' && /^[0-9a-fA-F]{2}$/.test(text.substr(i + 1, 2))) { l += text.substr(i, 3); i += 3; }
      else if (c === '\\' && i + 1 < n) { l += text[i + 1]; i += 2; }
      else break;
    }
    while (l.endsWith('.') && text[i - 1] === '.' && text[i - 2] !== '\\') { l = l.slice(0, -1); i--; }
    if (!own(prefixes, p)) fail('the prefix "' + p + ':" is not declared');
    return prefixes[p] + l;
  }
  const SESC = { t: '\t', b: '\b', n: '\n', r: '\r', f: '\f', '"': '"', "'": "'", '\\': '\\' };
  function string() {
    const q = text[i], long = text.substr(i, 3) === q + q + q; i += long ? 3 : 1; let out = '';
    for (;;) {
      if (i >= n) fail('unterminated string');
      const c = text[i];
      if (long ? text.substr(i, 3) === q + q + q : c === q) { i += long ? 3 : 1; return out; }
      if (c === '\\') { const e = text[i + 1]; i += 2; if (e === 'u') out += hex(4); else if (e === 'U') out += hex(8); else if (own(SESC, e)) out += SESC[e]; else fail('bad escape \\' + e); continue; }
      if (c === '\n') { if (!long) fail('newline in a short string'); line++; }
      out += c; i++;
    }
  }
  function literal(value) {
    let language = null, datatype = null;
    if (text[i] === '@') { const m = /@([a-zA-Z]+(?:-[a-zA-Z0-9]+)*)/y; m.lastIndex = i; const r = m.exec(text); if (!r) fail('bad language tag'); language = r[1].toLowerCase(); i += r[0].length; }
    else if (text[i] === '^' && text[i + 1] === '^') { i += 2; datatype = text[i] === '<' ? iriRef() : pname(); if (!datatype) fail('bad datatype'); }
    if (datatype === XSD + 'string') datatype = null;
    return { type: 'literal', value, datatype, language };
  }
  const NUMBER = /[+-]?(?:\d+\.\d*[eE][+-]?\d+|\.\d+[eE][+-]?\d+|\d+[eE][+-]?\d+|\d*\.\d+|\d+)/y;
  function term(role) {
    ws(); const c = text[i];
    if (c === undefined) fail('unexpected end of the text');
    if (c === '<') { if (text[i + 1] === '<') fail('RDF-star quoted triples are not supported'); return iri(iriRef()); }
    if (c === '_' && text[i + 1] === ':') {
      i += 2; let l = ''; while (i < n && NAME.test(text[i])) l += text[i++];
      while (l.endsWith('.')) { l = l.slice(0, -1); i--; }
      if (!labels.has(l)) labels.set(l, newB()); return labels.get(l);
    }
    if (c === '[') {
      i++; ws(); const b = newB();
      if (text[i] === ']') { i++; return b; }
      predicateObjectList(b); ws(); if (text[i] !== ']') fail('expected "]"'); i++; return b;
    }
    if (c === '(') {
      i++; const items = [], ln = line;
      for (;;) { ws(); if (text[i] === ')') { i++; break; } items.push(term('object')); }
      if (!items.length) return iri(RDF + 'nil');
      const nodes = items.map(newB);
      items.forEach((it, k) => { triples.push([nodes[k], iri(RDF + 'first'), it, ln]); triples.push([nodes[k], iri(RDF + 'rest'), k + 1 < items.length ? nodes[k + 1] : iri(RDF + 'nil'), ln]); });
      return nodes[0];
    }
    if (role === 'object' && (c === '"' || c === "'")) return literal(string());
    if (role === 'object' && /[+\-0-9.]/.test(c)) {
      NUMBER.lastIndex = i; const m = NUMBER.exec(text);
      if (m) { i += m[0].length; return { type: 'literal', value: m[0], datatype: XSD + (/[eE]/.test(m[0]) ? 'double' : m[0].includes('.') ? 'decimal' : 'integer'), language: null }; }
    }
    if (role === 'verb' && c === 'a' && !LOCAL.test(text[i + 1] || ' ')) { i++; return iri(RDF + 'type'); }
    const p = pname(); if (p !== null) return iri(p);
    if (role === 'object' && /^(true|false)(?![A-Za-z0-9_:-])/.test(text.substr(i, 6))) { const v = text.startsWith('true', i) ? 'true' : 'false'; i += v.length; return { type: 'literal', value: v, datatype: XSD + 'boolean', language: null }; }
    if (c === '{') fail('TriG graphs are not supported: give the triples as Turtle');
    return fail('unexpected "' + text.slice(i, i + 20).split('\n')[0] + '"');
  }
  function predicateObjectList(s) {
    for (;;) {
      ws(); const ln = line, p = term('verb');
      if (p.type !== 'iri') fail('a predicate must be an IRI');
      for (;;) { const o = term('object'); triples.push([s, p, o, ln]); ws(); if (text[i] !== ',') break; i++; }
      ws(); if (text[i] !== ';') return;
      while (text[i] === ';') { i++; ws(); }
      if (text[i] === '.' || text[i] === ']' || i >= n) return;
    }
  }
  for (;;) {
    ws(); if (i >= n) break;
    const at = text[i] === '@', kw = /(@?)(prefix|base)\b/iy; kw.lastIndex = i; const d = kw.exec(text);
    if (d && (at || /\s/.test(text[i + d[0].length] || ''))) {
      i += d[0].length; ws();
      if (d[2].toLowerCase() === 'prefix') {
        let p = ''; while (i < n && NAME.test(text[i])) p += text[i++];
        if (text[i] !== ':') fail('expected ":" in a prefix declaration'); i++; ws();
        if (text[i] !== '<') fail('expected <namespace IRI>'); prefixes[p] = iriRef();
      } else { if (text[i] !== '<') fail('expected <base IRI>'); baseIri = iriRef(); }
      if (at) { ws(); if (text[i] !== '.') fail('expected "." after @' + d[2]); i++; }
      continue;
    }
    const ln = line, bracket = text[i] === '[', s = term('subject');
    if (s.type === 'literal') fail('a subject cannot be a literal');
    if (s.type === 'iri' && !subjectLines.has(s.value)) subjectLines.set(s.value, ln);
    ws();
    if (!(bracket && text[i] === '.')) predicateObjectList(s);
    ws(); if (text[i] !== '.') fail('expected "." at the end of a statement'); i++;
  }
  return { triples, prefixes, subjectLines, base: baseIri };
}

// ---------------------------------------------------------------- format detection
export function normalizeFormat(f) {
  if (!f || f === 'auto') return null;
  const k = String(f).toLowerCase();
  if (FORMATS.includes(k)) return k;
  if (FORMAT_ALIASES[k]) return FORMAT_ALIASES[k];
  throw new ImportError('Unknown format "' + f + '": use ' + FORMATS.join(', ') + ' (or auto).');
}
const CONTEXT_META = new Set(['@context', '@version', '$schema', '$comment', 'name', 'title', 'description', 'version', 'comment']);
function jsonKind(v) {
  if (Array.isArray(v)) return v.some((x) => isObj(x) && (own(x, '@id') || own(x, '@type') || own(x, '@context'))) ? 'jsonld' : null;
  if (!isObj(v)) return null;
  if (typeof v.openapi === 'string' || typeof v.swagger === 'string') return 'openapi';
  if (own(v, '@context') || own(v, '@graph') || own(v, '@id')) return Object.keys(v).every((k) => CONTEXT_META.has(k)) && own(v, '@context') ? 'jsonld-context' : 'jsonld';
  return 'json-schema';
}
export function detectFormat(path, text) {
  const name = baseName(path).toLowerCase(), ext = (name.match(/\.([a-z0-9]+)$/) || [])[1] || '';
  if (ext === 'sql' || ext === 'ddl') return 'sql';
  if (ext === 'ttl' || ext === 'turtle' || ext === 'n3') return 'turtle';
  if (ext === 'nt') return 'ntriples';
  if (ext === 'owl' || ext === 'rdf' || ext === 'xml') {
    if (/^\s*(<\?xml|<rdf:RDF|<Ontology)/.test(text)) throw new ImportError(path + ': RDF/XML and OWL/XML are not read: convert the ontology to Turtle first (e.g. `rapper -o turtle`, `riot --output=ttl` or Protégé "Save as Turtle").');
    return 'turtle';
  }
  if (ext === 'yaml' || ext === 'yml') return /^\s*(openapi|swagger)\s*:/m.test(text) ? 'openapi' : 'json-schema';
  const t = text.replace(/^\uFEFF/, '').trimStart();
  if (t.startsWith('{') || t.startsWith('[')) {
    let v = null; try { v = JSON.parse(t); } catch (e) { /* reported by the reader */ }
    return jsonKind(v) || (ext === 'jsonld' ? 'jsonld' : 'json-schema');
  }
  if (/^\s*(openapi|swagger)\s*:/m.test(t)) return 'openapi';
  if (/^\s*(@prefix|@base|PREFIX\s|BASE\s|<[^>]*>\s*<)/im.test(t)) return /^\s*<[^>]*>\s+<[^>]*>\s+\S.*\.\s*$/m.test(t) && !/@prefix|PREFIX\s/i.test(t) ? 'ntriples' : 'turtle';
  if (/\bCREATE\s+(TABLE|TYPE|VIEW|INDEX|DOMAIN)\b/i.test(t)) return 'sql';
  throw new ImportError(path + ': cannot tell the format: give it (sql, json-schema, openapi, turtle, ntriples, jsonld, jsonld-context).');
}

// ---------------------------------------------------------------- internal model
// entity: { g, kind, name, desc, iri, path, line, fields: [], values, indexes: [], notes: [], baseId, _maps: [] }
// field:  { name, type, pk, required, unique, many, default, values, ref: { e | eName, f | fName, soft, label, onDelete }, iri, desc, line, file, _maps }
// relation: { from: { e, f }, to: { e, f }, kind, label, card, soft, desc }
let uidCounter = 0;
function newEntity(g, o) { const e = { uid: ++uidCounter, g, kind: null, name: '', fields: [], indexes: [], notes: [], _maps: [], ...o }; g.entities.push(e); return e; }
function fieldOf(e, name, ci = true) { const l = String(name).toLowerCase(); return e.fields.find((f) => f.name === name) || (ci ? e.fields.find((f) => f.name.toLowerCase() === l) : null) || null; }
function addField(e, f) { const ex = fieldOf(e, f.name, false); if (ex) return Object.assign(ex, f, { name: ex.name }); e.fields.push(f); return f; }
function rel(run, from, to, kind, extra = {}) {
  const key = [from.e.uid, from.f ? from.f.name : '', to.e.uid, to.f ? to.f.name : '', kind, extra.label || ''].join('|');
  if (run.relKeys.has(key)) return null;
  run.relKeys.add(key); const r = { from, to, kind, ...extra }; run.relations.push(r); return r;
}

// ---------------------------------------------------------------- SQL DDL
const SQL_STOP = new Set(['CONSTRAINT', 'NOT', 'NULL', 'PRIMARY', 'UNIQUE', 'REFERENCES', 'DEFAULT', 'CHECK', 'COLLATE', 'GENERATED',
  'AUTO_INCREMENT', 'AUTOINCREMENT', 'COMMENT', 'ON', 'IDENTITY', 'AS', 'VISIBLE', 'INVISIBLE', 'STORED', 'VIRTUAL', 'CHARACTER', 'CHARSET']);
const SQL_DEFAULT_STOP = new Set(['CONSTRAINT', 'NOT', 'NULL', 'PRIMARY', 'UNIQUE', 'REFERENCES', 'CHECK', 'COLLATE', 'GENERATED', 'COMMENT', 'ON', 'AUTO_INCREMENT', 'AUTOINCREMENT', 'VISIBLE', 'INVISIBLE']);
const SQL_TYPES = new Set(('INT INTEGER SMALLINT BIGINT TINYINT MEDIUMINT SERIAL BIGSERIAL SMALLSERIAL REAL FLOAT DOUBLE DECIMAL NUMERIC NUMBER MONEY BOOLEAN BOOL BIT ' +
  'CHAR CHARACTER VARCHAR NCHAR NVARCHAR TEXT TINYTEXT MEDIUMTEXT LONGTEXT CLOB BLOB BYTEA BINARY VARBINARY DATE TIME TIMESTAMP TIMESTAMPTZ DATETIME INTERVAL YEAR ' +
  'UUID JSON JSONB XML INET CIDR MACADDR ENUM SET GEOMETRY POINT').split(' '));
const SQL_KEYWORDS = new Set(('SELECT FROM WHERE AND OR NOT NULL TRUE FALSE CASE WHEN THEN ELSE END AS ON JOIN LEFT RIGHT INNER OUTER FULL CROSS NATURAL USING GROUP BY ORDER ' +
  'HAVING LIMIT OFFSET UNION ALL DISTINCT INTERSECT EXCEPT WINDOW FETCH FOR LATERAL WITH IS IN LIKE ILIKE BETWEEN EXISTS ASC DESC').split(' '));
// migration-tool directives and pg_dump banners, not descriptions
const SQL_DIRECTIVE = /^(?:\+goose\b|\+migrate\b|migrate:(?:up|down)\b|liquibase\b|changeset\s|rollback\s|(?:up|down)$|PostgreSQL database dump|Dumped (?:from|by)\b|TOC entry\b|Name: .*; Type:|=+$|-+$)/i;

function sqlTokens(text) {
  const toks = []; const n = text.length; let i = 0, line = 1, lineHasToken = false;
  const push = (t) => { toks.push(t); if (t.t !== 'comment') lineHasToken = true; };
  while (i < n) {
    const c = text[i];
    if (c === '\n') { line++; i++; lineHasToken = false; continue; }
    if (c === ' ' || c === '\t' || c === '\r' || c === '\f') { i++; continue; }
    const s = i, l = line;
    if ((c === '-' && text[i + 1] === '-') || (c === '#' && !lineHasToken && text[i + 1] !== '{')) {
      let j = text.indexOf('\n', i); if (j < 0) j = n;
      push({ t: 'comment', v: text.slice(i + (c === '#' ? 1 : 2), j).trim(), line: l, end: l, own: !lineHasToken, s, e: j }); i = j; continue;
    }
    if (c === '/' && text[i + 1] === '*') {
      let j = text.indexOf('*/', i + 2); if (j < 0) j = n - 2;
      const body = text.slice(i + 2, j); const nl = (body.match(/\n/g) || []).length;
      push({ t: 'comment', v: body.split('\n').map((x) => x.replace(/^\s*\*?\s?/, '')).join(' ').trim(), line: l, end: l + nl, own: !lineHasToken, s, e: j + 2 });
      line += nl; i = j + 2; continue;
    }
    if (c === "'" || ((c === 'E' || c === 'e' || c === 'N' || c === 'n') && text[i + 1] === "'")) {
      const bs = c !== "'" && (c === 'E' || c === 'e'); i += c === "'" ? 1 : 2; let v = '';
      for (;;) {
        if (i >= n) break;
        const ch = text[i];
        if (ch === "'" && text[i + 1] === "'") { v += "'"; i += 2; continue; }
        if (ch === "'") { i++; break; }
        if (ch === '\\' && (bs || text[i + 1] === "'")) { v += text[i + 1]; i += 2; continue; }
        if (ch === '\n') line++;
        v += ch; i++;
      }
      push({ t: 'str', v, line: l, s, e: i }); continue;
    }
    if (c === '"' || c === '`') {
      let v = ''; i++;
      while (i < n) { if (text[i] === c && text[i + 1] === c) { v += c; i += 2; continue; } if (text[i] === c) { i++; break; } if (text[i] === '\n') line++; v += text[i++]; }
      push({ t: 'qid', v, line: l, s, e: i }); continue;
    }
    if (c === '$') {
      const m = /\$([A-Za-z_][A-Za-z0-9_]*)?\$/y; m.lastIndex = i; const r = m.exec(text);
      if (r) {
        const tag = r[0]; let j = text.indexOf(tag, i + tag.length); if (j < 0) j = n;
        const body = text.slice(i + tag.length, j); line += (body.match(/\n/g) || []).length;
        push({ t: 'str', v: body, line: l, s, e: Math.min(n, j + tag.length), dollar: true }); i = Math.min(n, j + tag.length); continue;
      }
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(text[i + 1] || ''))) {
      const m = /(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y; m.lastIndex = i; const r = m.exec(text);
      push({ t: 'num', v: r[0], line: l, s, e: i + r[0].length }); i += r[0].length; continue;
    }
    if (/[A-Za-z_\u0080-\uFFFF]/.test(c)) {
      const m = /[A-Za-z0-9_$\u0080-\uFFFF]+/y; m.lastIndex = i; const r = m.exec(text);
      push({ t: 'id', v: r[0], u: r[0].toUpperCase(), line: l, s, e: i + r[0].length }); i += r[0].length; continue;
    }
    const two = text.substr(i, 2);
    if (['::', '<>', '<=', '>=', '!=', '||', '->', '=>'].includes(two)) { push({ t: 'p', v: two, line: l, s, e: i + 2 }); i += 2; continue; }
    push({ t: 'p', v: c, line: l, s, e: i + 1 }); i++;
  }
  return toks;
}

class Cur {
  constructor(t) { this.t = t; this.i = 0; }
  peek(k = 0) { return this.t[this.i + k]; }
  next() { return this.t[this.i++]; }
  done() { return this.i >= this.t.length; }
  is(w, k = 0) { const x = this.t[this.i + k]; return !!x && x.t === 'id' && x.u === w; }
  p(ch, k = 0) { const x = this.t[this.i + k]; return !!x && x.t === 'p' && x.v === ch; }
  kw(...w) { for (let k = 0; k < w.length; k++) if (!this.is(w[k], k)) return false; this.i += w.length; return true; }
  name() {
    const x = this.peek(); if (!x || !(x.t === 'id' || x.t === 'qid' || x.t === 'str')) return null;
    const parts = [x.v]; this.i++;
    while (this.p('.') && this.peek(1) && (this.peek(1).t === 'id' || this.peek(1).t === 'qid')) { this.i++; parts.push(this.next().v); }
    return { parts, text: parts.join('.'), line: x.line, quoted: x.t === 'qid' };
  }
  group() {
    if (!this.p('(')) return null;
    let d = 0; const st = this.i;
    for (; this.i < this.t.length; this.i++) {
      const x = this.t[this.i];
      if (x.t === 'p' && x.v === '(') d++;
      else if (x.t === 'p' && x.v === ')') { d--; if (d === 0) { const inner = this.t.slice(st + 1, this.i); this.i++; return inner; } }
    }
    return this.t.slice(st + 1);
  }
  rest() { const r = this.t.slice(this.i); this.i = this.t.length; return r; }
}
function splitTop(toks, sep = ',') {
  const out = []; let cur = [], d = 0;
  for (const x of toks) {
    if (x.t === 'p' && (x.v === '(' || x.v === '[')) d++;
    else if (x.t === 'p' && (x.v === ')' || x.v === ']')) d--;
    if (d === 0 && x.t === 'p' && x.v === sep) { out.push(cur); cur = []; } else cur.push(x);
  }
  if (cur.length) out.push(cur);
  return out;
}

function importSql(run, g, files) {
  const reg = new Map();          // table / type name (lower case) → entity
  const constraints = new Map();  // constraint name → what it set, so DROP CONSTRAINT can undo it
  const domains = new Map();      // CREATE DOMAIN without IN: name → base type
  const pending = [];             // refs and extends to resolve at the end (forward references)
  const ignored = {};
  const dialect = { PostgreSQL: 0, MySQL: 0, SQLite: 0 };
  const W = (m) => run.warnings.push(m);
  const keyOf = (nm) => nm.parts[nm.parts.length - 1].toLowerCase();
  const fullKey = (nm) => nm.parts.map((p) => p.toLowerCase()).join('.');
  const shown = (nm) => (nm.parts.length > 1 && /^(public|dbo|main)$/i.test(nm.parts[0]) ? nm.parts.slice(1) : nm.parts).join('.');
  const find = (nm) => (nm ? reg.get(fullKey(nm)) || reg.get(keyOf(nm)) || null : null);
  const register = (nm, e) => { reg.set(fullKey(nm), e); reg.set(keyOf(nm), e); e._sqlName = nm; };
  const unregister = (e) => { for (const [k, v] of reg) if (v === e) reg.delete(k); };

  for (const file of files) {
    const text = file.text, toks = sqlTokens(text);
    const comments = toks.filter((t) => t.t === 'comment' && t.v && !SQL_DIRECTIVE.test(t.v));
    const body = toks.filter((t) => t.t !== 'comment');
    body.forEach((x, k) => { x.k = k; });
    const byEnd = new Map(), byLine = new Map();
    for (const c of comments) { if (!byEnd.has(c.end)) byEnd.set(c.end, []); byEnd.get(c.end).push(c); if (!byLine.has(c.line)) byLine.set(c.line, []); byLine.get(c.line).push(c); }
    if (/\bSERIAL\b|\bBIGSERIAL\b|\bTIMESTAMPTZ\b|\bJSONB\b|::|\$\$|\bAS\s+ENUM\b|\bCREATE\s+EXTENSION\b|\bgen_random_uuid\b|\bBYTEA\b/i.test(text)) dialect.PostgreSQL++;
    if (/`|\bAUTO_INCREMENT\b|\bENGINE\s*=|\bUNSIGNED\b|\bTINYINT\b|\bDEFAULT\s+CHARSET\b/i.test(text)) dialect.MySQL++;
    if (/\bAUTOINCREMENT\b|\bWITHOUT\s+ROWID\b|\bPRAGMA\b|\)\s*STRICT\b/i.test(text)) dialect.SQLite++;
    // a full-line comment block right above a line (no blank line between) → its description
    const blockAbove = (ln, before) => {
      const blk = []; let want = ln - 1;
      for (;;) {
        const c = (byEnd.get(want) || []).filter((x) => x.own && !x.used && x.s < before).pop();
        if (!c) break;
        blk.unshift(c); want = c.line - 1;
      }
      return blk;
    };
    const above = (ln) => { const blk = blockAbove(ln, Infinity); blk.forEach((c) => (c.used = true)); return blk.map((c) => c.v).join(' '); };
    // comments on the lines of an element, after its first token
    const trailing = (first, last) => {
      const out = [];
      for (let ln = first.line; ln <= last.line; ln++) for (const c of byLine.get(ln) || []) if (!c.used && !c.own && c.s > first.s) { c.used = true; out.push(c.v); }
      return out.join(' ');
    };
    const tokRaw = (ts) => {
      if (!ts.length) return '';
      const a = ts[0].s, b = ts[ts.length - 1].e;
      if (!comments.some((c) => c.s >= a && c.s < b) && !ts.some((x) => x.dollar)) return squash(text.slice(a, b));
      let out = '';
      ts.forEach((x, k) => { const prev = ts[k - 1]; const v = x.t === 'str' ? "'" + x.v.replace(/'/g, "''") + "'" : x.t === 'qid' ? '"' + x.v + '"' : x.v;
        const tight = !prev || ['(', '[', '.', '::'].includes(prev.v) || [')', ']', ',', '.', '::', '['].includes(x.v) || (x.v === '(' && prev.t === 'id');
        out += (tight ? '' : ' ') + v; });
      return out;
    };
    const descOf = (raw) => { const r = takeMaps(raw); return r; };
    // schema description: a comment block at the top of the first file, separated from the first statement
    if (g._sqlFileIndex === undefined) {
      g._sqlFileIndex = 0;
      const first = body[0], top = [];
      for (const c of comments) { if (!c.own || (first && c.s > first.s)) break; if (top.length && c.line !== top[top.length - 1].end + 1) break; top.push(c); }
      if (top.length && (!first || top[top.length - 1].end < first.line - 1)) { const d = descOf(top.map((c) => c.v).join(' ')); if (d.text) g.desc0 = sentences(d.text); top.forEach((c) => (c.used = true)); }
    }

    const statements = splitTop(body, ';').filter((s) => s.length);
    for (const st of statements) {
      const c = new Cur(st), head = st[0], ln = head.line;
      const remember = (what) => { ignored[what] = (ignored[what] || 0) + 1; };
      if (!c.is('CREATE') && !c.is('ALTER') && !c.is('COMMENT') && !c.is('DROP')) { remember(head.v.toUpperCase()); continue; }
      if (c.kw('COMMENT', 'ON')) { commentOn(c); continue; }
      if (c.kw('DROP')) { drop(c, file); continue; }
      if (c.kw('ALTER')) {
        if (c.kw('TABLE')) { alterTable(c, file); continue; }
        remember('ALTER ' + ((c.peek() && c.peek().v) || '').toUpperCase()); continue;
      }
      c.kw('CREATE'); c.kw('OR', 'REPLACE');
      while (['GLOBAL', 'LOCAL', 'TEMP', 'TEMPORARY', 'UNLOGGED', 'RECURSIVE', 'MATERIALIZED', 'FOREIGN', 'VIRTUAL', 'UNIQUE', 'FULLTEXT', 'SPATIAL'].some((w) => c.is(w))) c.next();
      const what = c.peek() && c.peek().u, words = st.slice(0, c.i).map((x) => x.u);
      const desc = () => { const d = descOf(above(ln)); return d; };
      if (what === 'TABLE') { c.next(); createTable(c, file, ln, desc(), trailing, tokRaw, words.includes('TEMP') || words.includes('TEMPORARY')); }
      else if (what === 'VIEW') { c.next(); createView(c, file, ln, desc(), tokRaw, words.includes('MATERIALIZED')); }
      else if (what === 'INDEX') { c.next(); createIndex(c, words.includes('UNIQUE'), tokRaw); }
      else if (what === 'TYPE') { c.next(); createType(c, file, ln, desc(), trailing, tokRaw); }
      else if (what === 'DOMAIN') { c.next(); createDomain(c, file, ln, desc(), tokRaw); }
      else remember('CREATE ' + (what || ''));
    }

    // ---- statements
    function createTable(c, f, ln, d, trailing, raw, temp) {
      const ifne = c.kw('IF', 'NOT', 'EXISTS'), nm = c.name();
      if (!nm) return W(f.path + ':' + ln + ': CREATE TABLE without a name, skipped.');
      const old = find(nm);
      if (old && ifne) return;
      if (old) { W(f.path + ':' + ln + ': table ' + nm.text + ' is created again; the later definition replaces the earlier one.'); dropEntity(old); }
      const e = newEntity(g, { kind: 'table', name: shown(nm), path: f.path, line: ln, file: f.path, desc: d.text || undefined });
      e._maps.push(...d.maps); register(nm, e);
      if (temp) e.notes.push('Temporary table.');
      if (c.is('AS')) { c.next(); fromSelect(e, c.rest(), raw); return; }
      if (c.kw('PARTITION', 'OF')) { const p = c.name(); e.notes.push('Partition of ' + (p ? p.text : '?') + '.'); if (p) pending.push({ kind: 'extends', e, target: p, label: 'partition of' }); return; }
      const inner = c.group();
      if (!inner) return W(f.path + ':' + ln + ': CREATE TABLE ' + nm.text + ' has no column list, skipped.');
      for (const el of splitTop(inner)) tableElement(e, el, f, trailing, raw, false);
      while (!c.done()) {
        if (c.kw('INHERITS')) { for (const part of splitTop(c.group() || [])) { const p = new Cur(part).name(); if (p) pending.push({ kind: 'extends', e, target: p }); } continue; }
        if (c.kw('COMMENT')) { if (c.p('=')) c.next(); const s = c.next(); if (s && s.t === 'str') { const x = takeMaps(s.v); if (x.text) e.desc = x.text; e._maps.push(...x.maps); } continue; }
        if (c.kw('WITHOUT', 'ROWID')) { e.notes.push('WITHOUT ROWID table.'); continue; }
        c.next();
      }
    }
    function tableElement(e, el, f, trailing, raw, later) {
      const c = new Cur(el); let cname = null;
      if (c.kw('CONSTRAINT')) { const x = c.next(); cname = x && x.v; }
      if (c.kw('PRIMARY', 'KEY')) {
        const cols = colList(c.group() || []);
        cols.forEach((col) => { const fl = fieldOf(e, col); if (fl) fl.pk = true; else W(where(e) + ': PRIMARY KEY names an unknown column "' + col + '".'); });
        if (cname) constraints.set(cname.toLowerCase(), { type: 'pk', e, cols }); return;
      }
      if (c.kw('FOREIGN', 'KEY')) {
        if (!c.p('(')) c.next();
        const cols = colList(c.group() || []); c.kw('REFERENCES'); const r = refClause(c);
        cols.forEach((col, k) => { const fl = fieldOf(e, col); if (!fl) return W(where(e) + ': FOREIGN KEY names an unknown column "' + col + '".'); setRef(e, fl, r, r.cols ? r.cols[k] : null, cname); });
        return;
      }
      if (c.is('UNIQUE')) {
        c.next(); c.kw('KEY') || c.kw('INDEX'); c.kw('NULLS', 'NOT', 'DISTINCT');
        let iname = cname; if (!c.p('(') && c.peek()) iname = c.next().v;
        const cols = colList(c.group() || []);
        if (cols.length === 1) { const fl = fieldOf(e, cols[0]); if (fl) fl.unique = true; if (cname) constraints.set(cname.toLowerCase(), { type: 'unique', e, cols }); }
        else if (cols.length) { e.indexes.push({ name: iname || undefined, fields: cols.map((x) => (fieldOf(e, x) || { name: x }).name), unique: true }); if (cname) constraints.set(cname.toLowerCase(), { type: 'index', e, name: iname }); }
        return;
      }
      if (c.is('CHECK') && c.p('(', 1)) { c.next(); check(e, null, c.group(), cname, raw); return; }
      if ((c.is('KEY') || c.is('INDEX') || c.is('FULLTEXT') || c.is('SPATIAL')) && (c.p('(', 1) || ((c.peek(1) || {}).t !== 'p' && !SQL_TYPES.has((c.peek(1) || {}).u) && (c.p('(', 2) || c.is('KEY', 1) || c.is('INDEX', 1))))) {
        const kind = c.next().u; if (c.is('KEY') || c.is('INDEX')) c.next();
        const iname = c.p('(') ? null : c.next().v; const cols = colList(c.group() || []);
        if (cols.length) e.indexes.push({ name: iname || undefined, fields: cols.map((x) => (fieldOf(e, x) || { name: x }).name), ...(kind === 'FULLTEXT' ? {} : {}) });
        if (kind === 'FULLTEXT' || kind === 'SPATIAL') e.notes.push(kind + ' index ' + (iname || '') + ' on ' + cols.join(', ') + '.');
        return;
      }
      if (c.is('EXCLUDE')) { e.notes.push(raw(el)); return; }
      if (c.is('LIKE')) { c.next(); const src = find(c.name()); if (src) src.fields.forEach((x) => addField(e, { ...x, line: undefined, file: null, ref: undefined })); else W(where(e) + ': LIKE ' + raw(el.slice(1)) + ' copies an unknown table.'); return; }
      if (c.is('PERIOD')) return;
      column(e, c, f, trailing, raw, later);
    }
    function column(e, c, f, trailing, raw, later) {
      const nameTok = c.next(); if (!nameTok) return;
      const first = nameTok, typeToks = []; let d = 0;
      while (!c.done()) {
        const x = c.peek();
        if (d === 0 && x.t === 'id' && SQL_STOP.has(x.u) && !(x.u === 'CHARACTER' && !c.is('SET', 1))) break;
        if (d === 0 && x.t === 'p' && x.v === ',') break;
        if (x.t === 'p' && (x.v === '(' || x.v === '[')) d++; else if (x.t === 'p' && (x.v === ')' || x.v === ']')) d--;
        typeToks.push(c.next());
      }
      const fl = { name: nameTok.v, line: nameTok.line, file: f.path };
      if (typeToks.length) {
        fl.type = raw(typeToks);
        if (/\[\s*\d*\s*\]$|\bARRAY\b/i.test(fl.type)) fl.many = true;
        const tu = typeToks[0].u;
        if ((tu === 'ENUM' || tu === 'SET') && typeToks.some((x) => x.t === 'str')) { fl.values = typeToks.filter((x) => x.t === 'str').map((x) => x.v); if (tu === 'SET') fl.many = true; }
        fl._typeName = typeToks.filter((x) => x.t === 'id' || x.t === 'qid').map((x) => x.v);
      }
      let cn = null;
      while (!c.done()) {
        if (c.kw('CONSTRAINT')) { const x = c.next(); cn = x && x.v; continue; }
        if (c.kw('NOT', 'NULL')) { fl.required = true; continue; }
        if (c.kw('NULL')) continue;
        if (c.kw('PRIMARY', 'KEY')) { fl.pk = true; c.kw('ASC') || c.kw('DESC'); if (cn) constraints.set(cn.toLowerCase(), { type: 'pk', e, cols: [fl.name] }); cn = null; continue; }
        if (c.kw('UNIQUE')) { c.kw('KEY'); fl.unique = true; if (cn) constraints.set(cn.toLowerCase(), { type: 'unique', e, cols: [fl.name] }); cn = null; continue; }
        if (c.kw('REFERENCES')) { const r = refClause(c); fl._pendingRef = { r, col: r.cols ? r.cols[0] : null, cn }; cn = null; continue; }
        if (c.kw('DEFAULT')) { const ts = []; let dd = 0; while (!c.done()) { const x = c.peek(); if (dd === 0 && ts.length && x.t === 'id' && SQL_DEFAULT_STOP.has(x.u)) break; if (x.t === 'p' && x.v === '(') dd++; else if (x.t === 'p' && x.v === ')') dd--; ts.push(c.next()); } fl.default = raw(ts); if (/^null$/i.test(fl.default)) delete fl.default; continue; }
        if (c.is('CHECK') && c.p('(', 1)) { c.next(); fl._checks = (fl._checks || []).concat([{ toks: c.group(), cn }]); cn = null; continue; }
        if (c.kw('COLLATE')) { c.name(); continue; }
        if (c.kw('GENERATED')) {
          c.kw('ALWAYS') || c.kw('BY', 'DEFAULT'); c.kw('AS');
          if (c.kw('IDENTITY')) { if (c.p('(')) c.group(); } else if (c.p('(')) { fl._generated = raw(c.group()); c.kw('STORED') || c.kw('VIRTUAL'); }
          continue;
        }
        if (c.is('AS') && c.p('(', 1)) { c.next(); fl._generated = raw(c.group()); c.kw('STORED') || c.kw('VIRTUAL'); continue; }
        if (c.kw('IDENTITY')) { if (c.p('(')) c.group(); continue; }
        if (c.kw('COMMENT')) { const s = c.next(); if (s && s.t === 'str') { const x = takeMaps(s.v); fl.desc = x.text; fl._maps = x.maps; } continue; }
        if (c.kw('ON', 'UPDATE')) { const x = c.next(); if (x && c.p('(')) c.group(); continue; }
        if (c.kw('CHARACTER', 'SET') || c.kw('CHARSET')) { c.next(); continue; }
        c.next();
      }
      const last = c.t[c.t.length - 1] || first;
      if (!fl.desc) {
        const tr = trailing(first, last), ab = tr ? '' : aboveField(first);
        const x = takeMaps(tr || ab); if (x.text) fl.desc = x.text; if (x.maps.length) fl._maps = x.maps;
      }
      if (fl._generated && !fl.desc) fl.desc = 'Generated: ' + fl._generated + '.';
      delete fl._generated;
      const pend = fl._pendingRef, checks = fl._checks || []; delete fl._pendingRef; delete fl._checks;
      const prior = fieldOf(e, fl.name, false);
      if (prior && later) return prior;                  // ADD COLUMN of a column that exists (IF NOT EXISTS): unchanged
      let target = fl;
      if (prior) { for (const k of Object.keys(prior)) delete prior[k]; Object.assign(prior, fl); target = prior; }
      else e.fields.push(fl);
      if (pend) setRef(e, target, pend.r, pend.col, pend.cn);
      for (const ch of checks) check(e, target, ch.toks, ch.cn, raw);
      return target;
    }
    function aboveField(first) {
      // full-line comments directly above a column, inside the table (no blank line, no other column between)
      const blk = blockAbove(first.line, first.s);
      const prevTok = first.k > 0 ? body[first.k - 1] : null;
      if (!blk.length || (prevTok && prevTok.line >= blk[0].line)) return '';
      if (prevTok && !(prevTok.t === 'p' && (prevTok.v === ',' || prevTok.v === '('))) return '';
      blk.forEach((c) => (c.used = true));
      return blk.map((c) => c.v).join(' ');
    }
    function refClause(c) {
      const target = c.name(); const cols = c.p('(') ? colList(c.group()) : null; let onDelete = null;
      for (;;) {
        if (c.kw('MATCH')) { c.next(); continue; }
        if (c.kw('ON', 'DELETE')) { onDelete = action(c); continue; }
        if (c.kw('ON', 'UPDATE')) { action(c); continue; }
        if (c.kw('NOT', 'DEFERRABLE') || c.kw('DEFERRABLE')) continue;
        if (c.kw('INITIALLY')) { c.next(); continue; }
        break;
      }
      return { target, cols, onDelete };
    }
    function action(c) {
      if (c.kw('NO', 'ACTION')) return 'no action';
      if (c.kw('SET', 'NULL')) { if (c.p('(')) c.group(); return 'set null'; }
      if (c.kw('SET', 'DEFAULT')) { if (c.p('(')) c.group(); return 'set default'; }
      const x = c.next(); return x ? x.v.toLowerCase() : null;
    }
    function setRef(e, fl, r, col, cn) {
      if (!r.target) return;
      // resolved now when the table exists (so a later RENAME keeps the link), else at the end (forward reference)
      const t = find(r.target), tf = t && col ? fieldOf(t, col) : null;
      fl.ref = { e: t || null, f: tf || null, eName: r.target, fName: col, onDelete: r.onDelete || undefined };
      if (cn) constraints.set(cn.toLowerCase(), { type: 'fk', e, field: fl });
      pending.push({ kind: 'ref', e, field: fl });
    }
    function check(e, fl, toks, cn, raw) {
      if (!toks) return;
      const clean = [];
      for (let k = 0; k < toks.length; k++) {
        const x = toks[k];
        if (x.t === 'p' && x.v === '::') { k++; while (toks[k + 1] && toks[k + 1].t === 'p' && (toks[k + 1].v === '[' || toks[k + 1].v === ']')) k++; continue; }
        clean.push(x);
      }
      const lits = (ts) => { const v = []; for (const part of splitTop(ts)) { const q = part.filter((x) => !(x.t === 'p' && (x.v === '(' || x.v === ')'))); if (q.length === 1 && (q[0].t === 'str' || q[0].t === 'num')) v.push(q[0].v); else if (q.length === 2 && q[0].t === 'p' && q[0].v === '-' && q[1].t === 'num') v.push('-' + q[1].v); else return null; } return v; };
      let found = null;
      for (let k = 0; k < clean.length && !found; k++) {
        const a = clean[k]; if (!(a.t === 'id' || a.t === 'qid') || SQL_KEYWORDS.has(a.u)) continue;
        const cc = new Cur(clean.slice(k + 1));
        if (cc.kw('IN') && cc.p('(')) { const v = lits(cc.group()); if (v) found = { col: a.v, values: v }; }
        else if (cc.p('=') && cc.is('ANY', 1)) {
          cc.i += 2; let g2 = cc.group(); if (!g2) continue;
          const ic = new Cur(g2.filter((x) => !(x.t === 'p' && (x.v === '(' || x.v === ')'))));
          if (ic.kw('ARRAY') && ic.p('[')) { const inner = ic.t.slice(ic.i + 1, ic.t.length - 1); const v = lits(inner); if (v) found = { col: a.v, values: v }; }
        }
      }
      const target = found && (found.col.toUpperCase() === 'VALUE' ? fl : fieldOf(e, found.col) || (fl && fl.name.toLowerCase() === found.col.toLowerCase() ? fl : null));
      if (found && target) { target.values = found.values; if (cn) constraints.set(cn.toLowerCase(), { type: 'check', e, field: target }); return found; }
      const note = (cn ? cn + ': ' : '') + 'CHECK (' + raw(toks) + ')';
      if (e) e.notes.push(note);
      return null;
    }
    function colList(ts) {
      return splitTop(ts || []).map((part) => { const x = part.find((t) => t.t === 'id' || t.t === 'qid'); return x ? x.v : null; }).filter(Boolean);
    }
    function createIndex(c, unique, raw) {
      c.kw('CONCURRENTLY'); c.kw('IF', 'NOT', 'EXISTS');
      let iname = null; if (!c.is('ON')) { const nm = c.name(); iname = nm && nm.parts[nm.parts.length - 1]; }
      c.kw('ON'); c.kw('ONLY'); const tn = c.name(), e = find(tn);
      if (!e) return W('CREATE INDEX ' + (iname || '') + ' on ' + (tn ? tn.text : '?') + ': the table is not in the imported files.');
      if (c.kw('USING')) c.next();
      const items = splitTop(c.group() || []); const cols = []; let expr = false;
      for (const it of items) {
        const x = it[0], rest = it.slice(1);
        const plain = x && (x.t === 'id' || x.t === 'qid') && (rest.length === 0 || rest.every((t) => t.t === 'id' && /^(ASC|DESC|NULLS|FIRST|LAST|[A-Za-z0-9_]+_ops)$/i.test(t.v)) || (rest[0] && rest[0].t === 'p' && rest[0].v === '(' && rest.length === 3 && rest[1].t === 'num'));
        if (plain && fieldOf(e, x.v)) cols.push(fieldOf(e, x.v).name); else expr = true;
      }
      const where = []; while (!c.done()) { if (c.kw('WHERE')) { where.push(...c.rest()); break; } c.next(); }
      if (expr || !cols.length) { e.notes.push((unique ? 'Unique index ' : 'Index ') + (iname ? iname + ' ' : '') + 'on (' + items.map(raw).join(', ') + ')' + (where.length ? ' WHERE ' + raw(where) : '') + '.'); return; }
      e.indexes.push({ name: iname || undefined, fields: cols, ...(unique ? { unique: true } : {}) });
      if (where.length) e.notes.push('Index ' + (iname || cols.join(', ')) + ' is partial: WHERE ' + raw(where) + '.');
      if (unique && cols.length === 1 && !where.length) fieldOf(e, cols[0]).unique = true;
    }
    function createType(c, f, ln, d, trailing, raw) {
      const nm = c.name(); if (!nm) return;
      c.kw('AS');
      if (c.kw('ENUM')) {
        const vals = (c.group() || []).filter((x) => x.t === 'str').map((x) => x.v);
        const e = newEntity(g, { kind: 'enum', name: shown(nm), path: f.path, line: ln, file: f.path, values: vals, desc: d.text || undefined }); e._maps.push(...d.maps); register(nm, e); return;
      }
      if (c.p('(')) {
        const e = newEntity(g, { kind: 'type', name: shown(nm), path: f.path, line: ln, file: f.path, desc: d.text || undefined }); register(nm, e);
        for (const el of splitTop(c.group())) column(e, new Cur(el), f, trailing, raw, false);
      }
    }
    function createDomain(c, f, ln, d, raw) {
      const nm = c.name(); if (!nm) return; c.kw('AS');
      const typeToks = []; while (!c.done() && !(c.peek().t === 'id' && ['DEFAULT', 'CONSTRAINT', 'NOT', 'NULL', 'CHECK', 'COLLATE'].includes(c.peek().u))) typeToks.push(c.next());
      let vals = null;
      while (!c.done()) { if (c.is('CHECK') && c.p('(', 1)) { c.next(); const probe = { name: 'VALUE', fields: [] }; const r = check(null, probe, c.group(), null, raw); if (r && probe.values) vals = probe.values; continue; } c.next(); }
      if (vals) { const e = newEntity(g, { kind: 'enum', name: shown(nm), path: f.path, line: ln, file: f.path, values: vals, desc: d.text || 'Domain over ' + raw(typeToks) + '.' }); register(nm, e); }
      else domains.set(fullKey(nm), raw(typeToks));
    }
    function createView(c, f, ln, d, raw, materialized) {
      c.kw('IF', 'NOT', 'EXISTS'); const nm = c.name(); if (!nm) return;
      const old = find(nm); if (old) dropEntity(old);
      const cols = c.p('(') ? colList(c.group()) : null;
      if (c.kw('WITH')) { if (c.p('(')) c.group(); }
      c.kw('AS');
      const e = newEntity(g, { kind: 'view', name: shown(nm), path: f.path, line: ln, file: f.path, desc: d.text || undefined }); e._maps.push(...d.maps); register(nm, e);
      if (materialized) e.notes.push('Materialized view.');
      fromSelect(e, c.rest(), raw, cols);
    }
    function fromSelect(e, toks, raw, names) {
      let d = 0, k = -1;
      for (let j = 0; j < toks.length; j++) { const x = toks[j]; if (x.t === 'p' && x.v === '(') d++; else if (x.t === 'p' && x.v === ')') d--; else if (d === 0 && x.t === 'id' && x.u === 'SELECT') { k = j; break; } }
      if (k < 0) return;
      const c = new Cur(toks.slice(k + 1));
      if (c.kw('DISTINCT')) { if (c.kw('ON')) c.group(); } else c.kw('ALL');
      const list = []; d = 0;
      while (!c.done()) { const x = c.peek(); if (x.t === 'p' && x.v === '(') d++; else if (x.t === 'p' && x.v === ')') d--; if (d === 0 && x.t === 'id' && ['FROM', 'WHERE', 'GROUP', 'ORDER', 'LIMIT', 'UNION', 'WINDOW'].includes(x.u)) break; list.push(c.next()); }
      const tables = [];
      if (c.kw('FROM')) {
        const fromToks = []; d = 0;
        while (!c.done()) { const x = c.peek(); if (x.t === 'p' && x.v === '(') d++; else if (x.t === 'p' && x.v === ')') d--; if (d === 0 && x.t === 'id' && ['WHERE', 'GROUP', 'HAVING', 'ORDER', 'LIMIT', 'UNION', 'INTERSECT', 'EXCEPT', 'WINDOW', 'OFFSET', 'FETCH', 'FOR'].includes(x.u)) break; fromToks.push(c.next()); }
        const fc = new Cur(fromToks); let expect = true;
        while (!fc.done()) {
          if (fc.p(',') || ['JOIN'].some((w) => fc.is(w))) { fc.next(); expect = true; continue; }
          if (fc.p('(')) { fc.group(); fc.kw('AS'); if (fc.peek() && fc.peek().t === 'id' && !SQL_KEYWORDS.has(fc.peek().u)) fc.next(); expect = false; continue; }
          if (expect && fc.peek() && (fc.peek().t === 'id' || fc.peek().t === 'qid') && !SQL_KEYWORDS.has(fc.peek().u)) {
            const nm = fc.name(); let alias = null;
            if (fc.kw('AS')) alias = fc.next().v; else if (fc.peek() && (fc.peek().t === 'qid' || (fc.peek().t === 'id' && !SQL_KEYWORDS.has(fc.peek().u)))) alias = fc.next().v;
            tables.push({ nm, alias }); expect = false; continue;
          }
          fc.next();
        }
      }
      const byAlias = (q) => { const l = q.toLowerCase(); const t = tables.find((x) => (x.alias && x.alias.toLowerCase() === l) || keyOf(x.nm) === l); return t ? find(t.nm) : null; };
      let auto = 0;
      splitTop(list).forEach((item, idx) => {
        if (!item.length) return;
        const last = item[item.length - 1], prev = item[item.length - 2];
        if (item.length === 1 && last.t === 'p' && last.v === '*') { for (const t of tables) { const src = find(t.nm); if (src) src.fields.forEach((x) => addField(e, { name: x.name, type: x.type })); } return; }
        if (item.length === 3 && last.t === 'p' && last.v === '*') { const src = byAlias(item[0].v); if (src) src.fields.forEach((x) => addField(e, { name: x.name, type: x.type })); return; }
        let name = null, expr = item;
        if (prev && prev.t === 'id' && prev.u === 'AS') { name = last.v; expr = item.slice(0, -2); }
        else if (item.length > 1 && (last.t === 'id' || last.t === 'qid') && !SQL_KEYWORDS.has(last.u) && !(prev.t === 'p' && prev.v === '.')) { name = last.v; expr = item.slice(0, -1); }
        let type;
        const isCol = expr.every((x, j) => (j % 2 === 0 ? x.t === 'id' || x.t === 'qid' : x.t === 'p' && x.v === '.'));
        if (isCol) {
          const col = expr[expr.length - 1].v; if (!name) name = col;
          const src = expr.length >= 3 ? byAlias(expr[expr.length - 3].v) : tables.map((t) => find(t.nm)).find((s) => s && fieldOf(s, col));
          const sf = src && fieldOf(src, col); if (sf && sf.type) type = ({ SERIAL: 'INTEGER', SERIAL4: 'INTEGER', BIGSERIAL: 'BIGINT', SERIAL8: 'BIGINT', SMALLSERIAL: 'SMALLINT', SERIAL2: 'SMALLINT' })[sf.type.toUpperCase()] || sf.type;
        }
        if (!name) name = expr[0] && expr[0].t === 'id' && expr[1] && expr[1].v === '(' ? expr[0].v.toLowerCase() : 'column' + (++auto);
        if (names && names[idx]) name = names[idx];
        addField(e, { name, ...(type ? { type } : {}), ...(isCol ? {} : { desc: raw(expr) }) });
      });
      const seen = new Set();
      for (const t of tables) { const src = find(t.nm); if (src && src !== e && !seen.has(src)) { seen.add(src); pending.push({ kind: 'selects', e, target: src }); } }
    }
    function commentOn(c) {
      const what = c.next(); if (!what) return;
      if (what.u === 'COLUMN') {
        const nm = c.name(); c.kw('IS'); const s = c.next(); if (!nm || nm.parts.length < 2) return;
        const e = find({ parts: nm.parts.slice(0, -1) }), fl = e && fieldOf(e, nm.parts[nm.parts.length - 1]);
        if (fl && s && s.t === 'str') { const x = takeMaps(s.v); fl.desc = x.text || undefined; fl._maps = (fl._maps || []).concat(x.maps); }
        return;
      }
      if (['TABLE', 'VIEW', 'TYPE', 'DOMAIN'].includes(what.u) || (what.u === 'MATERIALIZED' && c.kw('VIEW'))) {
        const nm = c.name(); c.kw('IS'); const s = c.next(); const e = find(nm);
        if (e && s && s.t === 'str') { const x = takeMaps(s.v); e.desc = x.text || undefined; e._maps.push(...x.maps); }
      }
    }
    function drop(c, f) {
      const what = c.next(); if (!what) return;
      if (what.u === 'MATERIALIZED') c.next();
      c.kw('CONCURRENTLY'); c.kw('IF', 'EXISTS');
      const names = splitTop(c.rest()).map((part) => new Cur(part).name()).filter(Boolean);
      if (what.u === 'INDEX') { for (const nm of names) { const n0 = nm.parts[nm.parts.length - 1].toLowerCase(); for (const e of g.entities) e.indexes = e.indexes.filter((ix) => !ix.name || ix.name.toLowerCase() !== n0); } return; }
      if (['TABLE', 'VIEW', 'TYPE', 'DOMAIN'].includes(what.u)) for (const nm of names) { const e = find(nm); if (e) { dropEntity(e); noteLater(null, f, 'DROP ' + what.u + ' ' + nm.text); } }
    }
    function dropEntity(e) { unregister(e); e._dropped = true; g.entities.splice(g.entities.indexOf(e), 1); }
    function noteLater(e, f, what) { if (!e) return; if (!e._changes) e._changes = new Map(); const k = f.path; if (!e._changes.has(k)) e._changes.set(k, []); if (!e._changes.get(k).includes(what)) e._changes.get(k).push(what); }
    function alterTable(c, f) {
      c.kw('IF', 'EXISTS'); c.kw('ONLY'); const nm = c.name(); if (c.p('*')) c.next();
      const e = find(nm);
      if (!e) return W(f.path + ': ALTER TABLE ' + (nm ? nm.text : '?') + ': the table is not created in the imported files.');
      const later = e.file !== f.path;
      for (const a of splitTop(c.rest())) {
        const ac = new Cur(a), head = a.map((x) => x.u || x.v).slice(0, 3).join(' ');
        if (ac.kw('ADD')) {
          if (ac.is('CONSTRAINT') || ac.is('PRIMARY') || ac.is('FOREIGN') || ac.is('UNIQUE') || ac.is('CHECK') || ac.is('EXCLUDE') || ac.is('INDEX') || ac.is('KEY') || ac.is('FULLTEXT')) {
            tableElement(e, a.slice(1), f, trailing, tokRaw, later);
            if (later) noteLater(e, f, 'ADD ' + (ac.is('CONSTRAINT') ? 'CONSTRAINT ' + (a[2] ? a[2].v : '') : tokRaw(a.slice(1, 3))));
            continue;
          }
          ac.kw('COLUMN'); ac.kw('IF', 'NOT', 'EXISTS');
          const fl = column(e, new Cur(a.slice(ac.i)), f, trailing, tokRaw, true);
          if (later && fl) noteLater(e, f, 'ADD COLUMN ' + fl.name);
          continue;
        }
        if (ac.kw('DROP')) {
          if (ac.kw('CONSTRAINT') || ac.kw('FOREIGN', 'KEY') || ac.kw('INDEX') || ac.kw('KEY') || ac.kw('CHECK')) {
            ac.kw('IF', 'EXISTS'); const n0 = ac.next(); const k = n0 && n0.v.toLowerCase(); const u = constraints.get(k);
            if (u) undo(u); else if (k) e.indexes = e.indexes.filter((ix) => !ix.name || ix.name.toLowerCase() !== k);
            if (later) noteLater(e, f, 'DROP ' + (n0 ? n0.v : ''));
            continue;
          }
          if (ac.kw('PRIMARY', 'KEY')) { e.fields.forEach((x) => delete x.pk); continue; }
          ac.kw('COLUMN'); ac.kw('IF', 'EXISTS'); const n0 = ac.next(); if (!n0) continue;
          const fl = fieldOf(e, n0.v); if (fl) { e.fields.splice(e.fields.indexOf(fl), 1); e.indexes = e.indexes.filter((ix) => !ix.fields.some((x) => x === fl.name)); fl._dropped = true; }
          if (later) noteLater(e, f, 'DROP COLUMN ' + n0.v);
          continue;
        }
        if (ac.kw('ALTER') || ac.kw('MODIFY') || ac.kw('CHANGE')) {
          const verb = a[0].u; ac.kw('COLUMN');
          if (verb === 'MODIFY' || verb === 'CHANGE') {
            const oldName = ac.peek() && ac.peek().v; if (verb === 'CHANGE') ac.next();
            const fl = fieldOf(e, oldName), rest = a.slice(ac.i);
            if (fl) { const keep = { ref: fl.ref, line: fl.line, file: fl.file, desc: fl.desc }; const nf = column(e, new Cur(rest), f, trailing, tokRaw, false); if (nf && nf !== fl) { e.fields.splice(e.fields.indexOf(nf), 1); for (const k of Object.keys(fl)) delete fl[k]; Object.assign(fl, nf); } Object.assign(fl, { line: keep.line, file: keep.file, ...(fl.ref ? {} : keep.ref ? { ref: keep.ref } : {}), ...(fl.desc ? {} : keep.desc ? { desc: keep.desc } : {}) }); }
            if (later) noteLater(e, f, verb + ' ' + oldName);
            continue;
          }
          const n0 = ac.next(); const fl = n0 && fieldOf(e, n0.v); if (!fl) continue;
          if (ac.kw('TYPE') || ac.kw('SET', 'DATA', 'TYPE')) { const ts = []; while (!ac.done() && !ac.is('USING') && !ac.is('COLLATE')) ts.push(ac.next()); fl.type = tokRaw(ts); }
          else if (ac.kw('SET', 'NOT', 'NULL')) fl.required = true;
          else if (ac.kw('DROP', 'NOT', 'NULL')) delete fl.required;
          else if (ac.kw('SET', 'DEFAULT')) fl.default = tokRaw(ac.rest());
          else if (ac.kw('DROP', 'DEFAULT')) delete fl.default;
          if (later) noteLater(e, f, 'ALTER COLUMN ' + fl.name);
          continue;
        }
        if (ac.kw('RENAME')) {
          if (ac.kw('TO')) { const nn = ac.name(); if (nn) { unregister(e); e.name = shown(nn); register(nn, e); } if (later) noteLater(e, f, 'RENAME TO ' + (nn ? nn.text : '')); continue; }
          if (ac.kw('CONSTRAINT')) { const a1 = ac.next(), _t = ac.kw('TO'), a2 = ac.next(); if (a1 && a2 && constraints.has(a1.v.toLowerCase())) { constraints.set(a2.v.toLowerCase(), constraints.get(a1.v.toLowerCase())); constraints.delete(a1.v.toLowerCase()); } continue; }
          ac.kw('COLUMN'); const a1 = ac.next(); ac.kw('TO'); const a2 = ac.next(); const fl = a1 && fieldOf(e, a1.v);
          if (fl && a2) { const old = fl.name; fl.name = a2.v; for (const ix of e.indexes) ix.fields = ix.fields.map((x) => (x === old ? a2.v : x)); if (later) noteLater(e, f, 'RENAME COLUMN ' + old + ' TO ' + a2.v); }
          continue;
        }
        if (!/^(OWNER|ENABLE|DISABLE|SET|RESET|FORCE|NO|ATTACH|DETACH|INHERIT|CLUSTER|REPLICA|OF|NOT|VALIDATE)/.test(head)) W(f.path + ': ALTER TABLE ' + nm.text + ' ' + head + '… is not understood, skipped.');
      }
    }
    function undo(u) {
      if (u.type === 'fk' && u.field) delete u.field.ref;
      else if (u.type === 'pk') u.cols.forEach((col) => { const fl = fieldOf(u.e, col); if (fl) delete fl.pk; });
      else if (u.type === 'unique') u.cols.forEach((col) => { const fl = fieldOf(u.e, col); if (fl) delete fl.unique; });
      else if (u.type === 'check' && u.field) delete u.field.values;
      else if (u.type === 'index') u.e.indexes = u.e.indexes.filter((ix) => ix.name !== u.name);
    }
    function where(e) { return e.path + ':' + e.line + ' (' + e.name + ')'; }
  }

  // ---- resolve references now that every file has been read
  for (const p of pending) {
    if (p.e._dropped) continue;
    if (p.kind === 'ref') {
      const fl = p.field; if (!fl.ref || fl._dropped || !fl.ref.eName) continue;
      const t = fl.ref.e && !fl.ref.e._dropped ? fl.ref.e : find(fl.ref.eName);
      if (!t || t._dropped) { W(p.e.path + ':' + (fl.line || p.e.line) + ': ' + p.e.name + '.' + fl.name + ' references ' + fl.ref.eName.text + ', which is not in the imported files: the reference is left out.'); delete fl.ref; continue; }
      const tf = fl.ref.f && t.fields.includes(fl.ref.f) ? fl.ref.f : fl.ref.fName ? fieldOf(t, fl.ref.fName) : null;
      if (fl.ref.fName && !tf) W(p.e.name + '.' + fl.name + ' references ' + t.name + ' (' + fl.ref.fName + '), a column that does not exist: the reference points to the table.');
      fl.ref = { e: t, f: tf || null, onDelete: fl.ref.onDelete };
    } else if (p.kind === 'extends') {
      const t = find(p.target); if (t) rel(run, { e: p.e }, { e: t }, 'extends', p.label ? { label: p.label } : {});
    } else if (p.kind === 'selects') {
      if (!p.target._dropped) rel(run, { e: p.e }, { e: p.target }, 'assoc', { label: 'selects from' });
    }
  }
  // a column whose type is an imported enum or composite type points to it
  for (const e of g.entities) for (const fl of e.fields) {
    if (fl.ref || !fl._typeName || !fl._typeName.length) continue;
    const t = reg.get(fl._typeName.map((x) => x.toLowerCase()).join('.')) || reg.get(fl._typeName[fl._typeName.length - 1].toLowerCase());
    if (t && (t.kind === 'enum' || t.kind === 'type') && t !== e) fl.ref = { e: t, f: null };
  }
  for (const e of g.entities) {
    if (e._changes) for (const [file, what] of e._changes) e.notes.push('Changed in ' + file + ': ' + what.join(', ') + '.');
    for (const fl of e.fields) delete fl._typeName;
  }
  const best = Object.entries(dialect).sort((a, b) => b[1] - a[1])[0];
  g.dialect = best[1] > 0 ? best[0] : null;
  g.ignored = ignored;
}

// ---------------------------------------------------------------- JSON Schema and OpenAPI
const OBJECT_KEYS = ['properties', 'additionalProperties', 'patternProperties', 'allOf', 'required'];
function importJsonSchema(run, g, docs) {
  // docs: [{ file, value, lines, openapi }]
  const W = (m) => run.warnings.push(m);
  const byKey = new Map();                 // doc index + '#' + pointer → entity
  const all = [];
  docs.forEach((d, di) => {
    d.di = di; const v = d.value;
    d.id = typeof v.$id === 'string' ? v.$id : typeof v.id === 'string' && /^[a-z][a-z0-9+.-]*:/i.test(v.id) ? v.id : null;
    d.defsAt = [];
    if (d.openapi) {
      if (isObj(v.components) && isObj(v.components.schemas)) d.defsAt.push('/components/schemas');
      if (isObj(v.definitions)) d.defsAt.push('/definitions');
    } else {
      if (isObj(v.$defs)) d.defsAt.push('/$defs');
      if (isObj(v.definitions)) d.defsAt.push('/definitions');
    }
  });
  const get = (d, ptr) => { let v = d.value; for (const k of ptr.split('/').slice(1)) { if (v === null || typeof v !== 'object') return undefined; v = v[ptrUnesc(k)]; } return v; };
  const lineOf = (d, ptr) => (d.lines && d.lines.get(ptr)) || undefined;
  const classify = (s) => {
    if (!isObj(s)) return null;
    if (Array.isArray(s.enum) && !s.properties) return 'enum';
    const t = Array.isArray(s.type) ? s.type : [s.type];
    if (t.includes('object') || OBJECT_KEYS.some((k) => own(s, k))) return 'object';
    if ((Array.isArray(s.oneOf) || Array.isArray(s.anyOf)) && (s.oneOf || s.anyOf).every((x) => isObj(x) && x.$ref)) return 'union';
    return null;
  };
  // entities for the root and every definition that is an object, an enum or a union of references
  for (const d of docs) {
    const v = d.value;
    if (!d.openapi && classify(v) && !(v.$ref && !v.properties)) {
      const name = typeof v.title === 'string' && v.title.trim() ? v.title.trim() : stem(d.file.path);
      const e = newEntity(g, { kind: classify(v) === 'enum' ? 'enum' : null, name, path: d.file.path, line: 1, file: d.file.path, iri: d.id || undefined, _js: { d, ptr: '', s: v } });
      byKey.set(d.di + '#', e); all.push(e);
    }
    for (const at of d.defsAt) for (const name of Object.keys(get(d, at))) {
      const ptr = at + '/' + ptrEsc(name), s = get(d, ptr), k = classify(s);
      if (!k) continue;
      const id = isObj(s) && typeof s.$id === 'string' ? absIri(s.$id, d.id) : d.id ? d.id.replace(/#.*$/, '') + '#' + ptr : undefined;
      const e = newEntity(g, { kind: k === 'enum' ? 'enum' : null, name, path: d.file.path, line: lineOf(d, ptr), file: d.file.path, iri: id, _js: { d, ptr, s } });
      byKey.set(d.di + '#' + ptr, e); all.push(e);
    }
  }
  function absIri(ref, baseId) { if (/^[a-z][a-z0-9+.-]*:/i.test(ref) || !baseId) return ref; try { return new URL(ref, baseId).href; } catch (e) { return ref; } }
  function resolveRef(d, ref) {
    if (typeof ref !== 'string') return null;
    const h = ref.indexOf('#'), url = h < 0 ? ref : ref.slice(0, h); let frag = h < 0 ? '' : decodeURIComponent(ref.slice(h + 1));
    let td = d;
    if (url) {
      const abs = absIri(url, d.id);
      td = docs.find((x) => x.id && x.id.replace(/#.*$/, '') === abs.replace(/#.*$/, '')) || docs.find((x) => baseName(x.file.path) === baseName(url)) || docs.find((x) => x.id && baseName(x.id) === baseName(url));
      if (!td) return null;
    }
    if (frag && !frag.startsWith('/')) {   // $anchor
      for (const at of td.defsAt) for (const name of Object.keys(get(td, at))) { const s = get(td, at + '/' + ptrEsc(name)); if (isObj(s) && s.$anchor === frag) frag = at + '/' + ptrEsc(name); }
      if (!frag.startsWith('/')) return null;
    }
    const s = get(td, frag); if (s === undefined) return null;
    return { d: td, ptr: frag, s };
  }
  const entityAt = (t) => byKey.get(t.d.di + '#' + t.ptr) || null;
  const refName = (ref) => decodeURIComponent(String(ref).replace(/^.*[#/]/, '')) || ref;

  // fields
  const queue = all.slice();
  while (queue.length) {
    const e = queue.shift(), { d, ptr, s } = e._js;
    if (!e.kind) e.kind = 'object';
    const desc = typeof s.description === 'string' ? s.description : typeof s.title === 'string' && s.title !== e.name ? s.title : '';
    const dm = takeMaps(desc); if (dm.text && !e.desc) e.desc = sentences(dm.text, 4); e._maps.push(...dm.maps, ...xMaps(s));
    if (e.kind === 'enum') { e.values = (s.enum || []).filter((x) => x !== null).map(String); continue; }
    if (classify(s) === 'union' && !s.properties) {
      const alts = (s.oneOf || s.anyOf).map((x) => resolveRef(d, x.$ref)).filter(Boolean).map(entityAt).filter(Boolean);
      if (alts.length) e.desc = e.desc || (s.oneOf ? 'One of ' : 'Any of ') + alts.map((x) => x.name).join(', ') + '.';
      for (const a of alts) rel(run, { e: a }, { e }, 'extends');
      continue;
    }
    const required = new Set();
    const merge = (sch, p, depth) => {
      if (!isObj(sch) || depth > 8) return;
      (Array.isArray(sch.required) ? sch.required : []).forEach((x) => required.add(x));
      if (isObj(sch.properties)) for (const [k, ps] of Object.entries(sch.properties)) {
        const fp = p + '/properties/' + ptrEsc(k);
        const fl = addField(e, { name: k, line: lineOf(d, fp), file: d.file.path });
        describeInto(fl, d, ps, fp, e, k);
      }
      if (isObj(sch.additionalProperties)) { const fl = addField(e, { name: '*', line: lineOf(d, p + '/additionalProperties'), file: d.file.path }); describeInto(fl, d, sch.additionalProperties, p + '/additionalProperties', e, 'value'); if (!fl.desc) fl.desc = 'Any other key (additionalProperties).'; }
      if (isObj(sch.patternProperties)) for (const [k, ps] of Object.entries(sch.patternProperties)) { const fl = addField(e, { name: k, line: lineOf(d, p + '/patternProperties/' + ptrEsc(k)), file: d.file.path }); describeInto(fl, d, ps, p + '/patternProperties/' + ptrEsc(k), e, 'value'); if (!fl.desc) fl.desc = 'Keys matching this pattern.'; }
      (Array.isArray(sch.allOf) ? sch.allOf : []).forEach((part, j) => {
        if (isObj(part) && part.$ref) {
          const t = resolveRef(d, part.$ref), te = t && entityAt(t);
          if (te && te !== e) rel(run, { e }, { e: te }, 'extends');
          else if (t) merge(t.s, t.ptr, depth + 1);
          else W(d.file.path + ': ' + e.name + ': allOf $ref "' + part.$ref + '" is not in the imported files.');
        } else merge(part, p + '/allOf/' + j, depth + 1);
      });
    };
    merge(s, ptr, 0);
    for (const fl of e.fields) if (required.has(fl.name)) fl.required = true;
  }
  function xMaps(s) { const out = []; for (const k of ['x-maps', 'x-iri', 'x-rdf-type', 'x-jsonld-type']) { const v = s && s[k]; if (typeof v === 'string') out.push(v); else if (Array.isArray(v)) out.push(...v.filter((x) => typeof x === 'string')); } return out; }
  function describeInto(fl, d, ps, fp, owner, fname) {
    const r = describe(d, ps, fp, owner, fname, 0);
    if (r.type) fl.type = r.type;
    if (r.many) fl.many = true;
    if (r.values && r.values.length) fl.values = r.values;
    if (r.default !== undefined) fl.default = r.default;
    if (r.desc) { const x = takeMaps(r.desc); if (x.text) fl.desc = x.text; if (x.maps.length) fl._maps = x.maps; }
    if (r.maps && r.maps.length) fl._maps = (fl._maps || []).concat(r.maps);
    if (r.ref) fl.ref = { e: r.ref, f: null };
    for (const t of r.contains || []) rel(run, { e: owner, f: fl }, { e: t }, 'contains', { card: ['1', r.many ? (r.minItems >= 1 ? '1..*' : '0..*') : null] });
  }
  function describe(d, s, ptr, owner, fname, depth) {
    if (s === true || s === undefined || s === null) return { type: 'any' };
    if (s === false || !isObj(s) || depth > 6) return {};
    const out = { desc: typeof s.description === 'string' ? s.description : typeof s.title === 'string' ? s.title : undefined, maps: xMaps(s) };
    if (s.default !== undefined) out.default = JSON.stringify(s.default);
    if (s.$ref) {
      const t = resolveRef(d, s.$ref);
      if (!t) { W(d.file.path + ':' + (lineOf(d, ptr) || '') + ': $ref "' + s.$ref + '" is not in the imported files.'); return { ...out, type: refName(s.$ref) }; }
      const te = entityAt(t);
      if (te) return te.kind === 'enum' || classify(t.s) === 'enum' ? { ...out, type: te.name, ref: te } : { ...out, type: te.name, contains: [te] };
      const inner = describe(t.d, t.s, t.ptr, owner, fname, depth + 1);
      const alias = refName(t.ptr);
      return { ...inner, ...dropUndef(out), type: inner.many ? inner.type : alias && !/^\d+$/.test(alias) && !['items'].includes(alias) ? alias : inner.type, desc: out.desc || inner.desc };
    }
    let types = Array.isArray(s.type) ? s.type.slice() : s.type ? [s.type] : [];
    if (s.nullable === true && !types.includes('null')) types.push('null');
    const nullable = types.includes('null'); types = types.filter((t) => t !== 'null');
    if (types.includes('array') || (!types.length && (s.items || s.prefixItems))) {
      const tuple = Array.isArray(s.prefixItems) ? s.prefixItems : Array.isArray(s.items) ? s.items : null;
      if (tuple) {
        const ts = tuple.map((x, j) => describe(d, x, ptr + (s.prefixItems ? '/prefixItems/' : '/items/') + j, owner, fname, depth + 1).type || 'any');
        const closed = s.items === false || Array.isArray(s.items) || s.additionalItems === false;
        const t = ts.every((x) => x === ts[0]) && closed ? ts[0] + '[' + ts.length + ']' : '[' + ts.join(', ') + (closed ? '' : ', …') + ']';
        return { ...out, type: t + (nullable ? ' | null' : ''), many: true };
      }
      const it = isObj(s.items) ? describe(d, s.items, ptr + '/items', owner, fname, depth + 1) : { type: 'any' };
      return { ...out, type: (it.type ? (/\|/.test(it.type) ? '(' + it.type + ')' : it.type) : 'any') + '[]' + (nullable ? ' | null' : ''), many: true, contains: it.contains, ref: it.ref, values: it.values, minItems: s.minItems };
    }
    if (classify(s) === 'object' && (isObj(s.properties) || Array.isArray(s.allOf))) {
      const name = typeof s.title === 'string' && s.title.trim() ? s.title.trim() : owner.name + '.' + fname;
      const ne = newEntity(g, { kind: 'object', name, path: d.file.path, line: lineOf(d, ptr), file: d.file.path, _js: { d, ptr, s }, _nested: owner });
      byKey.set(d.di + '#' + ptr, ne); queue.push(ne);
      return { ...out, desc: typeof s.description === 'string' ? s.description : undefined, type: (typeof s.title === 'string' && s.title.trim() ? name : 'object') + (nullable ? ' | null' : ''), contains: [ne] };
    }
    const alts = Array.isArray(s.oneOf) ? s.oneOf : Array.isArray(s.anyOf) ? s.anyOf : null;
    if (alts) {
      const rs = alts.map((x, j) => describe(d, x, ptr + (s.oneOf ? '/oneOf/' : '/anyOf/') + j, owner, fname, depth + 1));
      const ts = [...new Set(rs.map((r) => r.type).filter(Boolean))];
      return { ...out, type: ts.join(' | ') || 'any', contains: rs.flatMap((r) => r.contains || []), ref: rs.length === 1 ? rs[0].ref : undefined, many: rs.every((r) => r.many) || undefined, values: rs.every((r) => r.values) ? rs.flatMap((r) => r.values) : undefined };
    }
    if (Array.isArray(s.enum)) out.values = s.enum.filter((x) => x !== null).map((x) => (typeof x === 'string' ? x : JSON.stringify(x)));
    if (s.const !== undefined) out.values = [typeof s.const === 'string' ? s.const : JSON.stringify(s.const)];
    let type = types.join(' | ');
    if (!type && out.values) { const vs = s.enum || [s.const]; type = vs.every((x) => Number.isInteger(x)) ? 'integer' : vs.every((x) => typeof x === 'number') ? 'number' : vs.every((x) => typeof x === 'boolean') ? 'boolean' : 'string'; }
    if (!type && isObj(s.allOf ? s.allOf[0] : null)) { const r = describe(d, s.allOf[0], ptr + '/allOf/0', owner, fname, depth + 1); return { ...r, ...dropUndef(out) }; }
    if (typeof s.format === 'string') type = (type || 'string') + ' (' + s.format + ')';
    if ((!type || type === 'object') && isObj(s.additionalProperties)) { const v = describe(d, s.additionalProperties, ptr + '/additionalProperties', owner, fname, depth + 1); return { ...out, type: 'Record<string, ' + (v.type || 'any') + '>' + (nullable ? ' | null' : ''), contains: v.contains, ref: v.ref }; }
    if (!type) type = classify(s) === 'object' ? 'object' : 'any';
    return { ...out, type: type + (nullable ? ' | null' : '') };
  }

  // identifiers: `id` / `@id` is the entity's key; `image_id` holds the id of the entity named image
  const ents = g.entities.filter((e) => e._js);
  for (const e of ents) { const k = e.fields.find((f) => f.name === 'id' || f.name === '@id'); if (k && !/object|\[\]/.test(k.type || '')) k.pk = true; }
  if (run.options.guessRefs !== false) {
    const byNorm = new Map(), byLast = new Map();
    for (const e of ents) {
      const nm = e.name.replace(/^.*\./, ''), k = normName(nm); if (!byNorm.has(k)) byNorm.set(k, e);
      const words = nm.replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[\s_-]+/).filter(Boolean);
      if (words.length > 1) { const lk = normName(words[words.length - 1]); byLast.set(lk, byLast.has(lk) ? null : e); }
    }
    let n = 0;
    for (const e of ents) for (const fl of e.fields) {
      if (fl.ref || fl.pk) continue;
      const m = /^(.+?)[_-]?(id|Id|ID|ids|Ids|IDs)$/.exec(fl.name); if (!m || !/^(integer|number|string)/.test(fl.type || '')) continue;
      const t = byNorm.get(normName(m[1])) || byLast.get(normName(m[1])); if (!t || t === e) continue;
      const pk = t.fields.find((x) => x.pk); if (!pk) continue;
      fl.ref = { e: t, f: pk, soft: true, guessed: true }; n++;
    }
    g.guessedRefs = n;
  }
  // OpenAPI: which operations use each schema
  for (const d of docs) if (d.openapi && isObj(d.value.paths)) {
    const uses = new Map();
    const visit = (s, label, depth = 0) => {
      if (!isObj(s) || depth > 4) return;
      if (s.$ref) { const t = resolveRef(d, s.$ref), te = t && entityAt(t); if (te) { if (!uses.has(te)) uses.set(te, []); if (!uses.get(te).includes(label)) uses.get(te).push(label); } else if (t && isObj(t.s)) visit(t.s, label, depth + 1); return; }
      if (isObj(s.items)) visit(s.items, label, depth + 1);
      for (const k of ['allOf', 'oneOf', 'anyOf']) if (Array.isArray(s[k])) s[k].forEach((x) => visit(x, label, depth + 1));
      if (isObj(s.properties)) Object.values(s.properties).forEach((x) => visit(x, label, depth + 1));
    };
    const body = (b) => { if (isObj(b) && b.$ref) { const t = resolveRef(d, b.$ref); return t && t.s; } return b; };
    let inline = 0;
    for (const [path, item] of Object.entries(d.value.paths)) if (isObj(item)) for (const m of ['get', 'put', 'post', 'delete', 'patch', 'head', 'options', 'trace']) {
      const op = item[m]; if (!isObj(op)) continue; const name = m.toUpperCase() + ' ' + path;
      const rb = body(op.requestBody); if (isObj(rb) && isObj(rb.content)) for (const c of Object.values(rb.content)) if (isObj(c) && c.schema) { if (!c.schema.$ref && !(c.schema.items && c.schema.items.$ref)) inline++; visit(c.schema, name + ' (request)'); }
      if (isObj(op.responses)) for (const [code, resp0] of Object.entries(op.responses)) { const resp = body(resp0); if (isObj(resp) && isObj(resp.content)) for (const c of Object.values(resp.content)) if (isObj(c) && c.schema) visit(c.schema, name + ' → ' + code); if (isObj(resp) && resp.schema) visit(resp.schema, name + ' → ' + code); }
      (Array.isArray(op.parameters) ? op.parameters : []).forEach((p) => { if (isObj(p) && p.in === 'body' && p.schema) visit(p.schema, name + ' (request)'); });
    }
    for (const [e, list] of uses) e.notes.push('Used by ' + list.slice(0, 8).join(' · ') + (list.length > 8 ? ' · … ' + (list.length - 8) + ' more' : '') + '.');
    g.inlineBodies = (g.inlineBodies || 0) + inline;
  }
}

// ---------------------------------------------------------------- RDF: OWL / RDFS / SHACL / SKOS
function rdfGraph(files) {
  const out = new Map(), inc = new Map(), first = new Map(), plines = new Map();
  const key = (t) => (t.type === 'iri' ? t.value : t.type === 'bnode' ? '_:' + t.file + ':' + t.value : null);
  for (const f of files) for (const tr of f.triples) {
    const [s0, p, o0, line] = tr;
    const s = s0.type === 'bnode' ? { ...s0, file: f.i } : s0, o = o0.type === 'bnode' ? { ...o0, file: f.i } : o0;
    const sk = key(s); let m = out.get(sk); if (!m) out.set(sk, (m = new Map()));
    if (!m.has(p.value)) m.set(p.value, []);
    const list = m.get(p.value); if (!list.some((x) => sameTerm(x, o))) list.push(o);
    if (!first.has(sk)) first.set(sk, { file: f.i, line: (f.subjectLines && s.type === 'iri' && f.subjectLines.get(s.value)) || line || null });
    if (!plines.has(sk + ' ' + p.value)) plines.set(sk + ' ' + p.value, { file: f.i, line: line || null });
    const ok = key(o); if (ok) { let n = inc.get(ok); if (!n) inc.set(ok, (n = [])); n.push([s, p.value]); }
  }
  const G = {
    key,
    objs: (s, p) => { const m = out.get(typeof s === 'string' ? s : key(s)); return (m && m.get(p)) || []; },
    one: (s, p) => G.objs(s, p)[0] || null,
    subjects: (p, oIri) => { const r = []; for (const [sk, m] of out) { const l = m.get(p); if (l && (oIri === undefined || l.some((o) => o.type === 'iri' && o.value === oIri))) r.push(sk); } return r; },
    has: (s) => out.has(s),
    preds: (s) => out.get(s) || new Map(),
    where: (s) => first.get(s) || null,
    pline: (s, p) => plines.get(s + ' ' + p) || null,
    list(head) {
      const items = []; let cur = head, guard = 0;
      while (cur && !(cur.type === 'iri' && cur.value === RDF + 'nil') && guard++ < 10000) { const f = G.one(cur, RDF + 'first'); if (!f) break; items.push(f); cur = G.one(cur, RDF + 'rest'); }
      return items;
    },
    isA: (s, cls) => G.objs(s, RDF + 'type').some((o) => o.type === 'iri' && cls.includes(o.value)),
    subjectsOrder: () => [...out.keys()],
  };
  return G;
}
function sameTerm(a, b) { return a.type === b.type && a.value === b.value && (a.datatype || null) === (b.datatype || null) && (a.language || null) === (b.language || null) && (a.file === b.file); }
function textOf(G, s, preds) {
  for (const p of preds) {
    const ls = G.objs(s, p).filter((o) => o.type === 'literal'); if (!ls.length) continue;
    const pick = ls.find((l) => !l.language || /^en\b/i.test(l.language)) || ls[0]; return pick.value;
  }
  return '';
}
function compactor(prefixes) {
  const ns = Object.entries(prefixes).filter(([, v]) => typeof v === 'string' && v).sort((a, b) => b[1].length - a[1].length);
  return (iri) => {
    if (typeof iri !== 'string') return String(iri);
    for (const [p, v] of ns) if (iri.startsWith(v) && iri.length > v.length) { const l = iri.slice(v.length); if (/^[A-Za-z0-9_][A-Za-z0-9_.\-]*$/.test(l) && !l.endsWith('.')) return p + ':' + l; }
    return localName(iri) || iri;
  };
}
const localName = (iri) => String(iri).replace(/[#/]+$/, '').replace(/^.*[#/:]/, '');

function importRdfGroups(run, files) {
  // files: [{ file, triples, prefixes, subjectLines, via }]; returns the groups made (one per ontology)
  files.forEach((f, k) => { f.i = k; });
  const G = rdfGraph(files);
  const prefixes = { ...WELL_KNOWN_PREFIXES };
  for (const f of files) for (const [p, v] of Object.entries(f.prefixes || {})) if (p && !Object.values(prefixes).includes(v)) prefixes[p] = prefixes[p] && prefixes[p] !== v ? prefixes[p] : v;
  for (const f of files) for (const [p, v] of Object.entries(f.prefixes || {})) if (p === '' && !Object.values(prefixes).includes(v)) prefixes[''] = v;
  Object.assign(run.prefixes, prefixes);
  const C = compactor(prefixes);
  const iriOf = (t) => (t && t.type === 'iri' ? t.value : null);
  const builtin = (iri) => BUILTIN_NS.some((n) => iri.startsWith(n));
  const CLASS_T = [OWL + 'Class', RDFS + 'Class'], SHAPE_T = [SH + 'NodeShape'];
  const PROP_T = [OWL + 'DatatypeProperty', OWL + 'ObjectProperty', RDF + 'Property', OWL + 'FunctionalProperty', OWL + 'InverseFunctionalProperty', OWL + 'TransitiveProperty', OWL + 'SymmetricProperty', OWL + 'AsymmetricProperty', OWL + 'ReflexiveProperty', OWL + 'IrreflexiveProperty'];
  const OBJ_T = [OWL + 'ObjectProperty', OWL + 'InverseFunctionalProperty', OWL + 'TransitiveProperty', OWL + 'SymmetricProperty', OWL + 'AsymmetricProperty', OWL + 'ReflexiveProperty', OWL + 'IrreflexiveProperty'];
  const order = G.subjectsOrder();
  const unionMembers = (t) => { if (!t) return []; if (t.type === 'iri') return [t.value]; const u = G.one(t, OWL + 'unionOf'); return u ? G.list(u).map(iriOf).filter(Boolean) : []; };

  // ---- which files go together: shapes-only files join the ontology whose classes they target
  const fileClasses = files.map(() => new Set()), fileShapes = files.map(() => 0), fileOnt = files.map(() => null);
  const classes = [];
  const addClass = (iri) => { if (!classes.includes(iri) && !builtin(iri) && iri !== OWL + 'Thing') classes.push(iri); };
  for (const sk of order) {
    if (sk.startsWith('_:')) continue;
    const w = G.where(sk);
    if (G.isA(sk, CLASS_T) || G.objs(sk, RDFS + 'subClassOf').length || G.isA(sk, [SKOS + 'ConceptScheme'])) { addClass(sk); if (w) fileClasses[w.file].add(sk); }
    if (G.isA(sk, [OWL + 'Ontology']) && w && !fileOnt[w.file]) fileOnt[w.file] = sk;
  }
  const declFile = new Map(); // class → file index where it is declared
  for (const c of classes) { const tl = G.pline(c, RDF + 'type') || G.where(c); if (tl) declFile.set(c, tl.file); }
  const targets = [];
  for (const sk of order) {
    const isShape = G.isA(sk, SHAPE_T) || G.objs(sk, SH + 'property').length || G.objs(sk, SH + 'targetClass').length;
    if (!isShape) continue;
    const w = G.where(sk); if (w) fileShapes[w.file]++;
    for (const t of G.objs(sk, SH + 'targetClass')) if (t.type === 'iri') { targets.push([t.value, w ? w.file : 0, w ? w.line : null]); }
  }
  const parent = files.map((f, k) => k);
  const root = (k) => (parent[k] === k ? k : (parent[k] = root(parent[k])));
  const union = (a, b) => { const ra = root(a), rb = root(b); if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb); };
  files.forEach((f, k) => {
    if (fileClasses[k].size || !fileShapes[k]) return;
    const hit = targets.filter(([, fi]) => fi === k).map(([c]) => declFile.get(c)).find((x) => x !== undefined && x !== k);
    if (hit !== undefined) union(k, hit);
  });
  files.forEach((f, k) => files.forEach((f2, k2) => { if (k2 > k && fileOnt[k] && fileOnt[k] === fileOnt[k2]) union(k, k2); }));
  const groupOf = new Map();
  files.forEach((f, k) => {
    const r = root(k);
    if (!groupOf.has(r)) {
      const ont = fileOnt[r] || files.map((x, j) => (root(j) === r ? fileOnt[j] : null)).find(Boolean) || null;
      const g = makeGroup(run, { kind: 'ontology', format: null, files: [], family: 'rdf' });
      g.ontology = ont; groupOf.set(r, g);
    }
    groupOf.get(r).files.push(f.file.path); groupOf.get(r).fileIdx = (groupOf.get(r).fileIdx || []).concat([k]);
  });
  const gOfFile = (k) => groupOf.get(root(k));

  // ---- entities: classes, concept schemes, shape targets, shapes without a target
  const ents = new Map(); // iri / shape key → entity
  const where = (sk) => { const d = G.pline(sk, RDF + 'type'), w = G.where(sk); if (d && w && d.file === w.file && w.line) return w; return (d && d.line ? d : null) || w || d; };
  const makeEnt = (sk, kind, gIdx, lineHint) => {
    if (ents.has(sk)) return ents.get(sk);
    const w = where(sk) || (gIdx !== undefined && lineHint ? { file: gIdx, line: lineHint } : null), fi = gIdx !== undefined ? gIdx : w ? w.file : 0, g = gOfFile(fi);
    const lab = textOf(G, sk, [RDFS + 'label', SKOS + 'prefLabel']);
    const d = textOf(G, sk, [SKOS + 'definition', RDFS + 'comment', DCT + 'description', SH + 'description', SKOS + 'scopeNote']) || (lab && normName(lab) !== normName(localName(sk)) ? lab : '');
    const e = newEntity(g, { kind, name: C(sk), iri: sk.startsWith('_:') ? undefined : sk, path: files[w ? w.file : fi].file.path, line: w ? w.line || undefined : undefined, file: files[w ? w.file : fi].file.path, desc: d ? sentences(d) : undefined, _rdf: sk, _fileIdx: w ? w.file : fi });
    const dep = G.one(sk, OWL + 'deprecated'); if (dep && dep.value === 'true') e.notes.push('Deprecated.');
    ents.set(sk, e); return e;
  };
  for (const c of classes) {
    if (G.isA(c, [SKOS + 'ConceptScheme'])) {
      const e = makeEnt(c, 'enum');
      const members = [...new Set([...G.subjects(SKOS + 'inScheme', c), ...G.objs(c, SKOS + 'hasTopConcept').map(iriOf).filter(Boolean)])];
      e.values = members.map(C);
      continue;
    }
    const one = G.one(c, OWL + 'oneOf');
    const e = makeEnt(c, one ? 'enum' : 'class');
    if (one) e.values = G.list(one).map((t) => (t.type === 'iri' ? C(t.value) : t.value));
  }
  for (const [sk, e] of [...ents]) {
    if (!G.isA(sk, [SKOS + 'ConceptScheme']) || !e.values) continue;
    const twin = [...ents.values()].find((x) => x !== e && x.kind === 'enum' && x.values && x.values.length === e.values.length && x.values.every((v) => e.values.includes(v)));
    if (twin) { twin.notes.push('Its values are the concepts of the scheme ' + e.name + '.'); e.g.entities.splice(e.g.entities.indexOf(e), 1); ents.delete(sk); }
  }
  for (const [t, fi, ln] of targets) if (!ents.has(t) && !builtin(t)) makeEnt(t, 'class', fi, ln);
  const shapes = order.filter((sk) => G.isA(sk, SHAPE_T) || G.objs(sk, SH + 'property').length || G.objs(sk, SH + 'targetClass').length);
  const shapeEnt = new Map();
  for (const sk of shapes) {
    const tc = G.objs(sk, SH + 'targetClass').map(iriOf).filter(Boolean).filter((t) => ents.has(t));
    if (tc.length) { shapeEnt.set(sk, tc.map((t) => ents.get(t))); continue; }
    if (ents.has(sk)) { shapeEnt.set(sk, [ents.get(sk)]); continue; }    // implicit class target
    if (G.objs(sk, SH + 'targetSubjectsOf').length || G.objs(sk, SH + 'targetObjectsOf').length || G.objs(sk, SH + 'targetNode').length) { run.skippedShapes = (run.skippedShapes || 0) + 1; continue; }
    if (sk.startsWith('_:')) continue;
    shapeEnt.set(sk, [makeEnt(sk, 'type')]);
  }

  // ---- properties → fields
  const props = order.filter((sk) => !sk.startsWith('_:') && G.isA(sk, PROP_T));
  const unattached = [];
  const fieldName = (e, p) => C(p);   // as written in the source: iat:email, dcterms:identifier
  const propField = (e, p) => {
    let f = e.fields.find((x) => x.iri === p);
    if (f) return f;
    const pl = G.where(p), d = textOf(G, p, [SKOS + 'definition', RDFS + 'comment', DCT + 'description']) || textOf(G, p, [RDFS + 'label']);
    f = { name: fieldName(e, p), iri: p, desc: d ? sentences(d, 2) : undefined, file: pl ? files[pl.file].file.path : null, line: pl ? pl.line || undefined : undefined };
    const rangeTerms = [...G.objs(p, RDFS + 'range'), ...G.objs(p, SDO + 'rangeIncludes')];
    const ranges = rangeTerms.flatMap(unionMembers);
    if (ranges.length) f.type = ranges.map(C).join(' | ');
    for (const r of rangeTerms) if (r.type === 'bnode') {
      const one = G.one(r, OWL + 'oneOf'), on = iriOf(G.one(r, OWL + 'onDatatype'));
      if (one) { const vals = G.list(one); f.values = vals.map((t) => (t.type === 'iri' ? C(t.value) : t.value)); if (!f.type) f.type = vals[0] && vals[0].type === 'literal' ? C(vals[0].datatype || XSD + 'string') : 'enumeration'; }
      else if (on && !f.type) f.type = C(on);
    }
    if (G.isA(p, [OWL + 'InverseFunctionalProperty'])) f.unique = true;
    const isObjP = G.isA(p, OBJ_T) || (ranges.length && ranges.every((r) => ents.has(r)));
    const re = ranges.filter((r) => ents.has(r));
    if (isObjP && re.length === 1) f.ref = { e: ents.get(re[0]), f: null };
    e.fields.push(f); return f;
  };
  for (const p of props) {
    const doms = [...G.objs(p, RDFS + 'domain'), ...G.objs(p, SDO + 'domainIncludes')].flatMap(unionMembers);
    const de = doms.filter((d) => ents.has(d));
    if (!de.length) { unattached.push(p); continue; }
    for (const d of de) propField(ents.get(d), p);
  }
  // ---- per class: subclasses, restrictions, keys, equivalences
  for (const [sk, e] of ents) {
    if (e.kind === 'type' || sk.startsWith('_:')) continue;
    for (const sup of G.objs(sk, RDFS + 'subClassOf')) {
      if (sup.type === 'iri') { if (ents.has(sup.value)) rel(run, { e }, { e: ents.get(sup.value) }, 'extends'); else if (sup.value !== OWL + 'Thing') e.notes.push('Subclass of ' + C(sup.value) + ' (not in the imported files).'); continue; }
      const onP = iriOf(G.one(sup, OWL + 'onProperty')); if (!onP) continue;
      const f = propField(e, onP);
      const num = (p) => { const l = G.one(sup, OWL + p); return l && l.type === 'literal' ? Number(l.value) : null; };
      const cls = iriOf(G.one(sup, OWL + 'someValuesFrom')) || iriOf(G.one(sup, OWL + 'allValuesFrom')) || iriOf(G.one(sup, OWL + 'onClass')) || iriOf(G.one(sup, OWL + 'onDataRange'));
      if (cls) { f.type = C(cls); if (ents.has(cls)) f.ref = { e: ents.get(cls), f: null }; }
      if (G.one(sup, OWL + 'someValuesFrom')) f.required = true;
      const hv = G.one(sup, OWL + 'hasValue'); if (hv) f.values = [hv.type === 'iri' ? C(hv.value) : hv.value];
      const min = num('minCardinality') ?? num('minQualifiedCardinality'), max = num('maxCardinality') ?? num('maxQualifiedCardinality'), ex = num('cardinality') ?? num('qualifiedCardinality');
      if ((min !== null && min >= 1) || (ex !== null && ex >= 1)) f.required = true;
      if ((max !== null && max > 1) || (ex !== null && ex > 1)) f.many = true;
    }
    for (const eq of G.objs(sk, OWL + 'equivalentClass')) if (eq.type === 'iri' && ents.has(eq.value)) rel(run, { e }, { e: ents.get(eq.value) }, 'maps', { label: 'equivalent class' });
    for (const k of G.objs(sk, OWL + 'hasKey')) for (const p of G.list(k).map(iriOf).filter(Boolean)) propField(e, p).pk = true;
  }
  // ---- SHACL node shapes
  // a SHACL property path as text: p, ^p, p/q, p|q, p*, p+, p?
  const pathText = (t, short, depth = 0) => {
    if (!t || depth > 8) return null;
    if (t.type === 'iri') return short ? localName(t.value) : C(t.value);
    for (const [p, pre, post] of [[SH + 'inversePath', '^', ''], [SH + 'zeroOrMorePath', '', '*'], [SH + 'oneOrMorePath', '', '+'], [SH + 'zeroOrOnePath', '', '?']]) {
      const x = G.one(t, p); if (x) { const s = pathText(x, short, depth + 1); return s && pre + (/[/|]/.test(s) ? '(' + s + ')' : s) + post; }
    }
    const alt = G.one(t, SH + 'alternativePath'); if (alt) return G.list(alt).map((x) => pathText(x, short, depth + 1)).join('|');
    const seq = G.list(t);
    // p / rdf:rest* / rdf:first: the members of the RDF list in p, written p[]
    const n = seq.length, restStar = n >= 3 && seq[n - 2].type !== 'iri' && iriOf(G.one(seq[n - 2], SH + 'zeroOrMorePath')) === RDF + 'rest';
    if (restStar && iriOf(seq[n - 1]) === RDF + 'first') { const head = seq.slice(0, -2).map((x) => pathText(x, short, depth + 1)).join('/'); return head + '[]'; }
    return n ? seq.map((x) => pathText(x, short, depth + 1)).join('/') : null;
  };
  const pathName = (t) => (!t ? null : t.type === 'iri' ? { iri: t.value } : { name: pathText(t, false), label: pathText(t, false) });
  const maxUnset = [];
  for (const sk of shapes) {
    const targetsE = shapeEnt.get(sk); if (!targetsE) continue;
    const sd = textOf(G, sk, [RDFS + 'comment', SH + 'description', SKOS + 'definition']);
    for (const e of targetsE) if (sd && !e.desc) e.desc = sentences(sd);
    if (G.objs(sk, SH + 'closed').some((o) => o.value === 'true')) for (const e of targetsE) if (!e.notes.includes('Closed shape: no other properties.')) e.notes.push('Closed shape: no other properties.');
    for (const ps of G.objs(sk, SH + 'property')) {
      const pk = G.key(ps), path = pathName(G.one(ps, SH + 'path')); if (!path) continue;
      for (const e of targetsE) {
        let f;
        if (path.iri) f = propField(e, path.iri);
        else {
          f = e.fields.find((x) => x.name === path.name);
          if (!f) { f = { name: path.name, desc: path.name.endsWith('[]') ? 'The members of the RDF list in ' + path.name.slice(0, -2) + '.' : 'Path ' + path.label + '.' }; e.fields.push(f); }
          if (path.name.endsWith('[]')) f.many = true;
        }
        const pl = G.pline(pk, SH + 'path'); if (pl && !f.line) { f.file = files[pl.file].file.path; f.line = pl.line || undefined; }
        const dt = iriOf(G.one(ps, SH + 'datatype')); if (dt) f.type = C(dt);
        const cl = G.objs(ps, SH + 'class').map(iriOf).filter(Boolean);
        if (cl.length) { f.type = cl.map(C).join(' & '); const ce = cl.filter((x) => ents.has(x)); if (ce.length === 1) f.ref = { e: ents.get(ce[0]), f: null }; }
        const node = iriOf(G.one(ps, SH + 'node')) || (G.one(ps, SH + 'node') ? G.key(G.one(ps, SH + 'node')) : null);
        if (node && shapeEnt.has(node)) { const ne = shapeEnt.get(node); if (ne.length === 1) { f.ref = { e: ne[0], f: null }; if (!f.type) f.type = ne[0].name; } }
        const nk = iriOf(G.one(ps, SH + 'nodeKind')); if (nk && !f.type) f.type = localName(nk);
        const min = G.one(ps, SH + 'minCount'), max = G.one(ps, SH + 'maxCount');
        if (min && Number(min.value) >= 1) f.required = true;
        if (max) { if (Number(max.value) > 1) f.many = true; else { delete f.many; f._max1 = true; } } else if (!f._max1) maxUnset.push([e, f]);
        const inl = G.one(ps, SH + 'in'); if (inl) f.values = G.list(inl).map((t) => (t.type === 'iri' ? C(t.value) : t.value));
        const hv = G.one(ps, SH + 'hasValue'); if (hv && !f.values) f.values = [hv.type === 'iri' ? C(hv.value) : hv.value];
        const ord = G.one(ps, SH + 'order'); if (ord) f._order = Number(ord.value);
        const pd = textOf(G, ps, [SH + 'description', RDFS + 'comment']) || textOf(G, ps, [SH + 'name']); if (pd && !f.desc) f.desc = sentences(pd, 2);
      }
    }
  }
  // no sh:maxCount: a list, unless the same property is single-valued on a superclass's shape
  const supers = (e, seen = new Set()) => { const out = []; for (const r of run.relations) if (r.kind === 'extends' && r.from.e === e && !seen.has(r.to.e)) { seen.add(r.to.e); out.push(r.to.e, ...supers(r.to.e, seen)); } return out; };
  for (const [e, f] of maxUnset) {
    if (f._max1) continue;
    const inherited = f.iri && supers(e).some((s) => s.fields.some((x) => x.iri === f.iri && x._max1));
    if (!inherited) f.many = true;
  }
  for (const e of ents.values()) {
    if (e.fields.some((f) => f._order !== undefined)) { const idx = new Map(e.fields.map((f, k) => [f, k])); e.fields.sort((a, b) => (a._order ?? 1e9) - (b._order ?? 1e9) || idx.get(a) - idx.get(b)); }
    for (const f of e.fields) { delete f._order; delete f._max1; }
  }
  // ---- what each IRI is (JSON-LD contexts are read after the ontologies and use this)
  for (const [sk, e] of ents) if (!sk.startsWith('_:')) run.iriKinds.set(sk, e.kind === 'type' ? 'shape' : 'class');
  for (const p of props) run.iriKinds.set(p, 'property');
  for (const e of ents.values()) for (const f of e.fields) if (f.iri && !run.iriKinds.has(f.iri)) run.iriKinds.set(f.iri, 'property');
  for (const sk of order) {
    if (sk.startsWith('_:') || run.iriKinds.has(sk)) continue;
    const ts = G.objs(sk, RDF + 'type').map(iriOf).filter((t) => t && ents.has(t));
    if (ts.length || G.objs(sk, SKOS + 'inScheme').length) { run.iriKinds.set(sk, 'individual'); run.individualTypes.set(sk, ts); }
  }
  for (const [sk, e] of ents) if (e.kind === 'enum') { const one = G.one(sk, OWL + 'oneOf'); for (const t of one ? G.list(one) : []) if (t.type === 'iri') { run.iriKinds.set(t.value, 'individual'); const l = run.individualTypes.get(t.value) || []; if (!l.includes(sk)) l.push(sk); run.individualTypes.set(t.value, l); } }

  // ---- schema metadata
  for (const g of groupOf.values()) {
    const ont = g.ontology;
    const nsCount = new Map();
    for (const e of g.entities) if (e.iri) { const ns = e.iri.replace(/[^#/]*$/, ''); nsCount.set(ns, (nsCount.get(ns) || 0) + 1); }
    const prefNs = ont && textOf(G, ont, [VANN + 'preferredNamespaceUri']);
    g.namespace = prefNs || [...nsCount.entries()].sort((a, b) => b[1] - a[1]).map((x) => x[0])[0] || undefined;
    const pref = ont && textOf(G, ont, [VANN + 'preferredNamespacePrefix']);
    const bound = g.namespace && Object.entries(prefixes).find(([p, v]) => v === g.namespace && p);
    g.defaultId = pref || (bound && bound[0]) || stem(g.files[0]);
    g.defaultName = (ont && textOf(G, ont, [DCT + 'title', RDFS + 'label', DCE + 'title'])) || stem(g.files[0]) + ' ontology';
    const ow = ont && G.where(ont); if (ow && ow.line && files[ow.file].file.path === g.files[0]) g.line = ow.line;
    const od = ont && textOf(G, ont, [DCT + 'description', RDFS + 'comment', DCE + 'description']); if (od) g.desc0 = sentences(od, 2);
    const fis = g.fileIdx;
    const anyOwl = fis.some((k) => files[k].triples.some((t) => t[2].type === 'iri' && t[2].value.startsWith(OWL)));
    const anySh = fis.some((k) => fileShapes[k] > 0), anyRdfsOnly = !anyOwl && fis.some((k) => fileClasses[k].size);
    g.format = anyOwl ? 'owl' : anyRdfsOnly ? 'rdfs' : anySh ? 'shacl' : 'rdfs';
    g.tech = [anyOwl ? 'OWL' : anyRdfsOnly ? 'RDFS' : null, anySh ? 'SHACL' : null, fis.some((k) => G && files[k].triples.some((t) => t[1].value.startsWith(SKOS))) && g.entities.some((e) => e.kind === 'enum') ? 'SKOS' : null].filter(Boolean);
    const used = new Set(); for (const e of ents.values()) for (const f of e.fields) if (f.iri) used.add(f.iri);
    g.unattached = unattached.filter((p) => { const w = G.where(p); return !used.has(p) && w && fis.includes(w.file); }).map(C);
    g.via = [...new Set(fis.map((k) => files[k].via))].join(', ');
  }
  return [...groupOf.values()];
}

// ---------------------------------------------------------------- JSON-LD contexts
const JSONLD_KW = new Set(['@base', '@vocab', '@language', '@version', '@protected', '@propagate', '@import', '@direction']);
function importContext(run, g, file, value, lines) {
  let ctx = value['@context'];
  const list = Array.isArray(ctx) ? ctx : [ctx];
  const merged = {}, remote = [];
  list.forEach((c, k) => { if (typeof c === 'string') remote.push(c); else if (isObj(c)) for (const [t, v] of Object.entries(c)) merged[t] = { v, ptr: '/@context' + (Array.isArray(ctx) ? '/' + k : '') + '/' + ptrEsc(t) }; });
  const prefixes = {}, vocab = merged['@vocab'] && typeof merged['@vocab'].v === 'string' ? merged['@vocab'].v : null;
  for (const [t, { v }] of Object.entries(merged)) {
    if (t.startsWith('@') || t.includes(':')) continue;
    if (typeof v === 'string' && /[#/:]$/.test(v) && /^[a-z][a-z0-9+.-]*:/i.test(v)) prefixes[t] = v;
    else if (isObj(v) && v['@prefix'] === true && typeof v['@id'] === 'string') prefixes[t] = v['@id'];
  }
  const allP = { ...WELL_KNOWN_PREFIXES, ...prefixes };
  for (const [p, v] of Object.entries(prefixes)) if (!run.prefixes[p]) run.prefixes[p] = v;
  const expand = (s, term) => {
    if (typeof s !== 'string') return term && vocab ? vocab + term : null;
    if (s.startsWith('@')) return s;
    const m = /^([A-Za-z][\w.-]*):(.*)$/.exec(s);
    if (m && !m[2].startsWith('//') && allP[m[1]]) return allP[m[1]] + m[2];
    if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return s;
    if (merged[s] && typeof merged[s].v === 'string' && s !== term) return expand(merged[s].v, s);
    return vocab ? vocab + s : null;
  };
  const C = compactor({ ...allP });
  const name = stem(file.path).replace(/[-_.]?(context|ctx)$/i, '') || stem(file.path);
  const e = newEntity(g, { kind: 'document', name: baseName(file.path), path: file.path, line: lines.get('/@context') || 1, file: file.path, _ctx: true, _baseId: slug(name) + '-context' });
  g.line = lines.get('/@context') || undefined;
  if (remote.length) e.notes.push('Also uses the remote context' + (remote.length > 1 ? 's ' : ' ') + remote.join(', ') + ' (not read).');
  const types = [], valueTerms = [];
  for (const [t, { v, ptr }] of Object.entries(merged)) {
    if (JSONLD_KW.has(t) || prefixes[t] !== undefined || v === null) continue;
    const line = lines.get(ptr);
    if (typeof v === 'string' && v.startsWith('@')) {
      if (v === '@id') addField(e, { name: t, type: '@id', pk: true, line, file: file.path, desc: 'The identifier (alias of @id).' });
      else if (v === '@type') addField(e, { name: t, type: '@type', line, file: file.path, desc: 'The type (alias of @type).', _typeAlias: true });
      else addField(e, { name: t, type: v, line, file: file.path, desc: 'Alias of ' + v + '.' });
      continue;
    }
    const def = isObj(v) ? v : { '@id': v };
    const iri = def['@reverse'] ? expand(def['@reverse']) : def['@id'] !== undefined ? expand(def['@id'], t) : expand(t, t);
    if (!iri) { run.warnings.push(file.path + ':' + (line || '') + ': the term "' + t + '" has no IRI (no @id and no @vocab), skipped.'); continue; }
    const known = run.iriKinds.get(iri);
    if (!def['@type'] && !def['@reverse'] && !def['@container'] && (known === 'class' || (!known && typeof v === 'string' && /^[A-Z]/.test(t)))) { types.push({ t, iri, line }); continue; }
    if (!def['@type'] && !def['@reverse'] && known === 'individual') { valueTerms.push({ t, iri, line }); continue; }
    // the type column shows what the key means: the term's IRI, then how its value is read (· @vocab, · xsd:double)
    const f = { name: t, iri, line, file: file.path };
    const ty = def['@type'];
    let tt = (def['@reverse'] ? '^' : '') + C(iri);
    if (ty === '@id' || ty === '@vocab') { tt += ' · ' + ty; f._idRef = true; }
    else if (typeof ty === 'string') tt += ' · ' + (ty.startsWith('@') ? ty : C(expand(ty) || ty));
    const cont = [].concat(def['@container'] || []);
    if (cont.includes('@list') || cont.includes('@set')) f.many = true;
    const mapC = cont.find((x) => ['@language', '@index', '@id', '@type', '@graph'].includes(x)); if (mapC) tt += ' · ' + mapC + ' map';
    f.type = tt;
    if (def['@reverse']) { f.desc = 'Reverse of ' + C(iri) + ': the objects whose ' + C(iri) + ' is this one.'; f._reverse = true; }
    if (ty === '@vocab' && !f.desc) f.desc = 'Its values are terms of this context (or IRIs).';
    if (def['@context']) e.notes.push('The term ' + t + ' has a scoped context (not read).');
    addField(e, f);
  }
  const ta = e.fields.find((f) => f._typeAlias);
  if (types.length) { if (ta) ta.values = types.map((x) => x.t); else addField(e, { name: '@type', type: '@type', values: types.map((x) => x.t), desc: 'Type names this context defines.' }); }
  e._typeTerms = types;
  // terms for individuals (enum values): the values of the @vocab-typed term whose ontology range they belong to
  if (valueTerms.length) {
    const vocabFields = e.fields.filter((f) => f._idRef && f.iri);
    const rangeOf = (f) => { const ont = run.fieldsByIri && run.fieldsByIri.get(f.iri); return ont ? ont.map((x) => x.f.ref && x.f.ref.e && x.f.ref.e.iri).filter(Boolean) : []; };
    const left = [];
    for (const vt of valueTerms) {
      const types0 = run.individualTypes.get(vt.iri) || [];
      const hit = vocabFields.filter((f) => rangeOf(f).some((r) => types0.includes(r)));
      const target = hit.length === 1 ? hit[0] : vocabFields.length === 1 ? vocabFields[0] : null;
      if (target) target.values = (target.values || []).concat([vt.t]); else left.push(vt.t);
    }
    if (left.length) e.notes.push('Terms for values: ' + left.join(', ') + '.');
  }
  for (const f of e.fields) delete f._typeAlias;
  g.namespace = vocab || Object.values(prefixes)[0] || undefined;
  g.defaultId = slug(name) + '-context';
  g.defaultName = name.charAt(0).toUpperCase() + name.slice(1) + ' JSON-LD context';
  g.tech = ['JSON-LD'];
}

// ---------------------------------------------------------------- groups and options
function makeGroup(run, o) { const g = { entities: [], warnings: [], ...o }; run.groups.push(g); return g; }
// keys that pick a schema in per-schema options, most specific first: a file, the schema id, its kind or format
const KIND_SYNONYMS = { relational: ['sql', 'db', 'ddl'], 'json-schema': ['json', 'schema', 'jsonschema'], api: ['openapi', 'swagger', 'oas', 'json', 'yaml'],
  ontology: ['rdf', 'owl', 'rdfs', 'shacl', 'ttl', 'turtle', 'nt', 'skos'], other: ['context', 'jsonld', 'json-ld'], document: ['context', 'jsonld', 'json-ld'] };
function optFor(opt, g) {
  if (opt === undefined || opt === null || opt === '') return undefined;
  if (typeof opt === 'string') return opt;
  if (!isObj(opt)) return undefined;
  const lc = (x) => String(x).toLowerCase().replace(/\\/g, '/');
  const ranks = [
    [...g.files, ...g.files.map(baseName), ...g.files.map((f) => stem(f))],
    [g.defaultId],
    [g.kind, g.format, g.family],
    [...(KIND_SYNONYMS[g.kind] || []), ...g.files.map((f) => (baseName(f).match(/\.([a-z0-9]+)$/i) || [])[1])],
  ].map((l) => l.filter(Boolean).map(lc));
  for (const keys of ranks) for (const [k, v] of Object.entries(opt)) if (k !== '*' && keys.includes(lc(k))) return v;
  return opt['*'];
}

// ---------------------------------------------------------------- the import
export async function importSchemas(sources, options = {}) {
  if (!Array.isArray(sources) || !sources.length) throw new ImportError('Nothing to import: give at least one file.');
  const run = { groups: [], relations: [], relKeys: new Set(), warnings: [], prefixes: {}, options, iriKinds: new Map(), individualTypes: new Map(), anon: new Set() };
  const items = [];
  for (const [k, src] of sources.entries()) {
    const path = String(src.path || 'input-' + (k + 1)).replace(/\\/g, '/');
    if (!src.path) run.anon.add(path);   // pasted text: no path or line in the result
    const text = String(src.text ?? '');
    if (!text.trim()) { run.warnings.push(path + ': empty, skipped.'); continue; }
    const format = normalizeFormat(src.format) || detectFormat(path, text);
    items.push({ path, text, format, k });
  }
  // ---- read every source
  const sqlFiles = [], jsonDocs = [], rdfFiles = [], contexts = [];
  for (const it of items) {
    if (it.format === 'sql') { sqlFiles.push(it); continue; }
    if (it.format === 'turtle' || it.format === 'ntriples' || it.format === 'jsonld') { rdfFiles.push(await readRdf(it, options)); continue; }
    let parsed;
    if (/\.(ya?ml)$/i.test(it.path) || (!/^\s*[{[]/.test(it.text) && /^\s*[\w"'$-]+\s*:/m.test(it.text))) {
      if (!options.parseYaml) throw new ImportError(it.path + ': reading YAML needs the yaml or js-yaml npm package (npm install yaml), or convert the file to JSON first.');
      parsed = await options.parseYaml(it.text, it.path);
      if (!parsed.lines) parsed.lines = new Map();
    } else parsed = parseJsonLines(it.text);
    const v = parsed.value;
    if (it.format === 'jsonld-context') { if (!isObj(v) || !own(v, '@context')) throw new ImportError(it.path + ': a JSON-LD context is a JSON object with "@context".'); contexts.push({ it, value: v, lines: parsed.lines }); continue; }
    if (!isObj(v)) throw new ImportError(it.path + ': expected a JSON object (a JSON Schema or an OpenAPI document).');
    if (it.format === 'openapi' && !(typeof v.openapi === 'string' || typeof v.swagger === 'string')) run.warnings.push(it.path + ': no "openapi" version field; read as OpenAPI anyway.');
    if (typeof v.openapi === 'string' && !/^3\./.test(v.openapi)) run.warnings.push(it.path + ': OpenAPI ' + v.openapi + ': only 3.x is known; read anyway.');
    jsonDocs.push({ file: it, value: v, lines: parsed.lines, openapi: it.format === 'openapi' });
  }
  // ---- groups, in the order of the first file of each
  const plan = [];
  if (sqlFiles.length) plan.push({ k: sqlFiles[0].k, make: () => { const g = makeGroup(run, { kind: 'relational', format: 'sql', family: 'sql', files: sqlFiles.map((f) => f.path) }); importSql(run, g, sqlFiles); } });
  if (jsonDocs.length) {
    // JSON Schemas that $ref each other are one schema; each OpenAPI document is one schema with the JSON Schemas it uses
    const parent = jsonDocs.map((d, i) => i), root = (i) => (parent[i] === i ? i : (parent[i] = root(parent[i])));
    const refsOf = (v, acc = new Set(), depth = 0) => { if (depth > 60 || v === null || typeof v !== 'object') return acc; if (typeof v.$ref === 'string' && !v.$ref.startsWith('#')) acc.add(v.$ref.split('#')[0]); for (const x of Object.values(v)) refsOf(x, acc, depth + 1); return acc; };
    jsonDocs.forEach((d, i) => { for (const r of refsOf(d.value)) { const j = jsonDocs.findIndex((x, jj) => jj !== i && (baseName(x.file.path) === baseName(r) || (typeof x.value.$id === 'string' && (x.value.$id === r || baseName(x.value.$id) === baseName(r))))); if (j >= 0) { const a = root(i), b = root(j); if (a !== b) parent[Math.max(a, b)] = Math.min(a, b); } } });
    const sets = new Map(); jsonDocs.forEach((d, i) => { const r = root(i); if (!sets.has(r)) sets.set(r, []); sets.get(r).push(d); });
    for (const docs of sets.values()) plan.push({ k: docs[0].file.k, make: () => {
      const api = docs.find((d) => d.openapi), lead = api || docs[0];
      const g = makeGroup(run, { kind: api ? 'api' : 'json-schema', format: api ? 'openapi' : 'json-schema', family: api ? 'openapi' : 'json-schema', files: docs.map((d) => d.file.path) });
      if (api) { const info = isObj(api.value.info) ? api.value.info : {}; g.defaultName = info.title || stem(api.file.path) + ' API'; g.defaultId = slug(info.title || 'api'); if (info.description) g.desc0 = sentences(info.description, 2); g.tech = ['OpenAPI ' + (api.value.openapi || api.value.swagger)]; }
      else { const v = lead.value; g.defaultName = (typeof v.title === 'string' && v.title) || stem(lead.file.path); g.defaultId = slug(stem(lead.file.path)); if (typeof v.description === 'string') g.desc0 = sentences(v.description, 2); const dr = typeof v.$schema === 'string' ? /draft-0?(\d+)|(\d{4}-\d{2})/.exec(v.$schema) : null; g.tech = ['JSON Schema' + (dr ? ' ' + (dr[1] ? 'draft-0' + dr[1] : dr[2]) : '')]; }
      importJsonSchema(run, g, docs);
    } });
  }
  if (rdfFiles.length) plan.push({ k: rdfFiles[0].file.k, make: () => importRdfGroups(run, rdfFiles) });
  for (const c of contexts) plan.push({ k: c.it.k, late: true, make: () => { const g = makeGroup(run, { kind: 'other', format: 'jsonld-context', family: 'jsonld-context', files: [c.it.path] }); importContext(run, g, c.it, c.value, c.lines); } });
  // JSON-LD contexts last: they look up the ontologies' properties, classes and individuals; then back to input order
  plan.sort((a, b) => (a.late ? 1 : 0) - (b.late ? 1 : 0) || a.k - b.k);
  for (const p of plan) {
    const before = run.groups.length;
    if (p.late && !run.fieldsByIri) { run.fieldsByIri = new Map(); for (const g of run.groups) if (g.kind === 'ontology') for (const e of g.entities) for (const f of e.fields) if (f.iri) { if (!run.fieldsByIri.has(f.iri)) run.fieldsByIri.set(f.iri, []); run.fieldsByIri.get(f.iri).push({ e, f }); } }
    p.make();
    for (const g of run.groups.slice(before)) g.k = p.k;
  }
  run.groups.sort((a, b) => a.k - b.k);
  if (!run.groups.length) throw new ImportError('Nothing was imported.');

  // ---- options per schema, ids
  const multi = run.groups.length > 1;
  for (const k of ['schema', 'name']) if (multi && typeof options[k] === 'string') throw new ImportError('This import makes ' + run.groups.length + ' schemas (' + run.groups.map((g) => g.kind + ' from ' + baseName(g.files[0])).join('; ') + '): give --' + k + ' per schema as <kind|format|file>=<value>, e.g. --' + k + ' ' + run.groups[0].kind + '=' + (k === 'schema' ? 'db' : '"PostgreSQL schema"') + '.');
  const schemaIds = new Set();
  for (const g of run.groups) {
    if (g.kind === 'relational') { g.defaultId = 'db'; g.defaultName = (g.dialect ? g.dialect : 'SQL') + ' schema'; if (g.dialect) g.tech = [g.dialect]; }
    let id = idSafe(optFor(options.schema, g) || g.defaultId || g.kind);
    g.defaultId = g.defaultId || g.kind;
    if (schemaIds.has(id)) { let n = 2; while (schemaIds.has(id + '-' + n)) n++; id += '-' + n; }
    schemaIds.add(id); g.id = id;
    g.name = optFor(options.name, g) || g.defaultName || id;
    g.in = optFor(options.in, g) || undefined;
    g.desc = optFor(options.desc, g) || g.desc0 || undefined;
    g.idPrefix = optFor(options.idPrefix, g) || '';
    g.path = g.files.length > 1 && g.kind === 'relational' && g.files.every((f) => dirName(f) === dirName(g.files[0])) ? (dirName(g.files[0]) ? dirName(g.files[0]) + '/' : g.files[0]) : g.files[0];
    if (g.files.length > 1 && g.kind !== 'relational') g.notes = ['Also from ' + g.files.slice(1).join(', ') + '.'];
  }
  // entity ids: the real name when it is free, else prefixed with the schema id
  const taken = new Set();
  for (const g of run.groups) {
    const local = new Map();
    for (const e of g.entities) {
      let base = e._nested ? null : e.name.replace(/^[^:]*:/, '');
      if (e._sqlName && e._sqlName.parts.length > 1 && g.entities.some((x) => x !== e && x.name.replace(/^.*\./, '') === e.name.replace(/^.*\./, ''))) base = e.name;
      else if (e._sqlName) base = e.name.replace(/^.*\./, '');
      if (e._nested) base = e.name;
      if (e._rdf) base = e.name.replace(':', '-').replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2').toLowerCase();
      if (e._baseId) base = e._baseId;
      let id = idSafe(g.idPrefix + base);
      if (taken.has(id)) id = idSafe(g.id + '-' + base);
      if (taken.has(id)) { let n = 2; while (taken.has(id + '-' + n)) n++; id += '-' + n; }
      taken.add(id); local.set(base, e); e.id = id;
    }
  }
  link(run);
  return finish(run);
}

async function readRdf(it, options) {
  if (it.format === 'turtle' || it.format === 'ntriples') {
    try { const r = parseTurtle(it.text); return { file: it, triples: r.triples, prefixes: r.prefixes, subjectLines: r.subjectLines, via: 'built-in Turtle reader' }; }
    catch (e) {
      if (!options.parseRdf) throw new ImportError(it.path + ': ' + e.message);
      try { const r = await options.parseRdf(it.text, 'ttl', it.path); return { file: it, triples: r.triples.map((t) => [t[0], t[1], t[2], null]), prefixes: prefixesIn(it.text), subjectLines: new Map(), via: r.via }; }
      catch (e2) { throw new ImportError(it.path + ': ' + e.message + ' (and ' + e2.message + ')'); }
    }
  }
  // JSON-LD: an outside parser, line numbers from the "@id" keys
  if (!options.parseRdf) throw new ImportError(it.path + ': reading a JSON-LD document as RDF needs the rete-graph or jsonld npm package (npm install rete-graph), or convert it to Turtle / N-Triples first. A JSON file with only "@context" is read as a JSON-LD context (format jsonld-context).');
  const r = await options.parseRdf(it.text, 'jsonld', it.path);
  let prefixes = {}, subjectLines = new Map();
  try {
    const { value, lines } = parseJsonLines(it.text);
    const ctx = isObj(value) && isObj(value['@context']) ? value['@context'] : {};
    for (const [k, v] of Object.entries(ctx)) if (typeof v === 'string' && /[#/:]$/.test(v)) prefixes[k] = v; else if (isObj(v) && v['@prefix'] === true && typeof v['@id'] === 'string') prefixes[k] = v['@id'];
    const exp = (s) => { const m = /^([A-Za-z][\w.-]*):(.*)$/.exec(s); return m && prefixes[m[1]] ? prefixes[m[1]] + m[2] : s; };
    for (const [ptr, line] of lines) if (ptr.endsWith('/@id')) { const v = ptr.split('/').slice(1).reduce((o, k) => (o == null ? o : o[ptrUnesc(k)]), value); if (typeof v === 'string' && !subjectLines.has(exp(v))) subjectLines.set(exp(v), line); }
  } catch (e) { /* lines are optional */ }
  // keep the order of the source: triples sorted by the line of their subject's "@id"
  const at = (t) => (t[0].type === 'iri' && subjectLines.has(t[0].value) ? subjectLines.get(t[0].value) : Infinity);
  const triples = r.triples.map((t, k) => [t, k]).sort((a, b) => at(a[0]) - at(b[0]) || a[1] - b[1]).map(([t]) => [t[0], t[1], t[2], null]);
  return { file: it, triples, prefixes, subjectLines, via: r.via };
}
function prefixesIn(text) { const out = {}; for (const m of text.matchAll(/@?prefix\s+([A-Za-z][\w.-]*)?:\s*<([^>]*)>/gi)) out[m[1] || ''] = m[2]; return out; }

// ---------------------------------------------------------------- links between schemas: maps, soft refs
function link(run) {
  const expand = (s) => { const m = /^([A-Za-z][\w.-]*):(.*)$/.exec(s); if (m && !m[2].startsWith('//') && run.prefixes[m[1]]) return run.prefixes[m[1]] + m[2]; return s; };
  const entIri = new Map(), fieldIri = new Map();
  for (const g of run.groups) for (const e of g.entities) {
    if (e.iri && (g.kind === 'ontology')) { if (!entIri.has(e.iri)) entIri.set(e.iri, []); entIri.get(e.iri).push(e); }
    if (g.kind === 'ontology') for (const f of e.fields) if (f.iri) { if (!fieldIri.has(f.iri)) fieldIri.set(f.iri, []); fieldIri.get(f.iri).push({ e, f }); }
  }
  let explicit = 0, byIri = 0, byName = 0, possible = 0;
  const W = (m) => run.warnings.push(m);
  const mapTo = (from, iri, label) => {
    const full = expand(iri);
    const es = entIri.get(full);
    if (es) { for (const t of es) if (t !== from.e) rel(run, from, { e: t }, 'maps', label ? { label } : {}); return true; }
    const fs = fieldIri.get(full);
    if (fs) {
      const mappedTo = new Set(run.relations.filter((r) => r.kind === 'maps' && r.from.e === from.e && !r.from.f).map((r) => r.to.e));
      const pick = fs.filter((x) => mappedTo.has(x.e)); for (const t of (pick.length ? pick : fs)) rel(run, from, { e: t.e, f: t.f }, 'maps', label ? { label } : {});
      return true;
    }
    return false;
  };
  for (const g of run.groups) for (const e of g.entities) {
    for (const m of e._maps || []) { if (mapTo({ e }, m)) explicit++; else W(e.path + ':' + (e.line || '') + ': ' + e.name + ' maps to ' + m + ', but no imported class or property has that IRI.'); }
    for (const f of e.fields) for (const m of f._maps || []) { if (mapTo({ e, f }, m)) explicit++; else W(e.path + ':' + (f.line || e.line || '') + ': ' + e.name + '.' + f.name + ' maps to ' + m + ', but no imported class or property has that IRI.'); }
    if (g.kind === 'json-schema' && e.iri && entIri.has(e.iri)) { mapTo({ e }, e.iri); byIri++; }
    if (e._ctx) {
      for (const t of e._typeTerms || []) if (entIri.has(t.iri)) { mapTo({ e }, t.iri, t.t); byIri++; }
      for (const f of e.fields) {
        if (!f.iri) continue;
        const ts = fieldIri.get(f.iri), es = entIri.get(f.iri);
        if (ts) { for (const t of ts) rel(run, { e, f }, { e: t.e, f: t.f }, 'maps', f._reverse ? { label: '@reverse' } : {}); byIri++; }
        else if (es) { for (const t of es) rel(run, { e, f }, { e: t }, 'maps'); byIri++; }
        if (f._idRef && ts) { const refs = [...new Set(ts.map((t) => t.f.ref && t.f.ref.e).filter(Boolean))]; if (refs.length === 1) f.ref = { e: refs[0], f: null, soft: true }; }
      }
    }
  }
  // by name (tables and JSON objects ↔ ontology classes, columns ↔ properties): only with matchNames
  const classes = []; for (const g of run.groups) if (g.kind === 'ontology') for (const e of g.entities) if (e.kind === 'class') classes.push(e);
  if (classes.length) {
    const byN = new Map(); for (const c of classes) { const k = normName(c.name); if (!byN.has(k)) byN.set(k, c); }
    for (const g of run.groups) {
      if (g.kind === 'ontology' || g.format === 'jsonld-context') continue;
      for (const e of g.entities) {
        if (e.kind === 'enum') continue;
        const c = byN.get(normName(e.name.replace(/^.*\./, ''))); if (!c) continue;
        if (run.relations.some((r) => r.kind === 'maps' && r.from.e === e && r.to.e === c && !r.from.f)) continue;
        if (!run.options.matchNames) { possible++; continue; }
        rel(run, { e }, { e: c }, 'maps', { desc: 'Matched by name.' }); byName++;
        for (const f of e.fields) {
          const n1 = normName(f.name), n2 = /[_-]?(id|Id|ID)$/.test(f.name) ? normName(f.name.replace(/[_-]?(id|Id|ID)$/, '')) : null;
          const cf = c.fields.find((x) => normName(x.name) === n1) || (n2 && c.fields.find((x) => normName(x.name) === n2 && x.ref));
          if (cf) { rel(run, { e, f }, { e: c, f: cf }, 'maps', { desc: 'Matched by name.' }); byName++; }
        }
      }
    }
  }
  run.links = { explicit, byIri, byName, possible };
}

// ---------------------------------------------------------------- output objects
const refStr = (r) => (r.e.id + (r.f ? '.' + r.f.name : ''));
function finish(run) {
  const schemas = [], entities = [], relations = [];
  for (const g of run.groups) {
    const s = { id: g.id, name: g.name, kind: g.kind };
    if (g.format) s.format = g.format;
    if (g.in) s.in = g.in;
    if (g.tech && g.tech.length) s.tech = g.tech.length === 1 ? g.tech[0] : g.tech;
    if (g.namespace) s.namespace = g.namespace;
    if (!g.files.every((f) => run.anon.has(f))) { s.path = g.path; if (g.line && g.path === g.files[0]) s.line = g.line; }
    if (g.desc) s.desc = g.desc;
    if (g.notes && g.notes.length) s.notes = g.notes;
    schemas.push(s);
    for (const e of g.entities) {
      const o = { id: e.id, schema: g.id, name: e.name };
      const defKind = DEFAULT_ENTITY_KIND[g.kind] || 'type';
      if (e.kind && e.kind !== defKind) o.kind = e.kind;
      if (e.iri) o.iri = e.iri;
      if (!run.anon.has(e.path)) { o.path = e.path; if (e.line) o.line = e.line; }
      if (e.desc) o.desc = e.desc;
      if (e.values) o.values = e.values;
      if (e.fields.length || e.kind !== 'enum') o.fields = e.fields.map((f) => outField(f, e, run.anon.has(e.path)));
      if (!o.fields || !o.fields.length) delete o.fields;
      const idx = e.indexes.filter((ix) => ix.fields.length && ix.fields.every((n) => e.fields.some((f) => f.name === n)));
      if (idx.length) o.indexes = idx.map((ix) => ({ ...(ix.name ? { name: ix.name } : {}), fields: ix.fields, ...(ix.unique ? { unique: true } : {}) }));
      const notes = [...new Set(e.notes)]; if (notes.length) o.notes = notes;
      entities.push(o);
    }
  }
  for (const r of run.relations) {
    if (r.from.e._dropped || r.to.e._dropped || !r.from.e.id || !r.to.e.id) continue;
    const o = { from: refStr(r.from), to: refStr(r.to) };
    if (r.kind && r.kind !== 'ref') o.kind = r.kind;
    if (r.label) o.label = r.label;
    if (r.card && r.card.every(Boolean)) o.card = r.card;
    if (r.soft !== undefined) o.soft = r.soft;
    if (r.desc) o.desc = r.desc;
    relations.push(o);
  }
  const fragment = { schemas, entities, relations };
  return { ...fragment, fragment, warnings: run.warnings, report: report(run, fragment) };
}
function outField(f, e, noLines) {
  const o = { name: f.name };
  if (f.type) o.type = f.type;
  if (f.pk) o.pk = true;
  if (f.required && !f.pk) o.required = true;
  if (f.unique && !f.pk) o.unique = true;
  if (f.many) o.many = true;
  if (f.default !== undefined && f.default !== null && f.default !== '') o.default = f.default;
  if (f.values && f.values.length) o.values = f.values;
  if (f.ref && f.ref.e && !f.ref.e._dropped && f.ref.e.id) {
    o.ref = refStr(f.ref);
    if (f.ref.soft && f.ref.e.g === e.g) o.soft = true;
    if (f.ref.onDelete) o.onDelete = f.ref.onDelete;
  }
  if (f.iri) o.iri = f.iri;
  if (f.desc) o.desc = f.desc;
  if (f.line && f.file === e.path && !noLines) o.line = f.line;
  return o;
}

function report(run, fr) {
  const per = run.groups.map((g) => {
    const es = fr.entities.filter((e) => e.schema === g.id);
    const kinds = {}; for (const e of es) { const k = e.kind || DEFAULT_ENTITY_KIND[g.kind] || 'type'; kinds[k] = (kinds[k] || 0) + 1; }
    const fields = es.reduce((n, e) => n + (e.fields || []).length, 0), refs = es.reduce((n, e) => n + (e.fields || []).filter((f) => f.ref).length, 0);
    const indexes = es.reduce((n, e) => n + (e.indexes || []).length, 0);
    const rels = fr.relations.filter((r) => es.some((e) => e.id === r.from.split('.')[0]));
    return { id: g.id, kind: g.kind, format: g.format, name: g.name, in: g.in || null, files: g.files, entities: es.length, kinds, fields, refs, indexes,
      relations: rels.length, ignored: g.ignored || null, unattached: g.unattached || [], guessedRefs: g.guessedRefs || 0, inlineBodies: g.inlineBodies || 0, via: g.via || null, dialect: g.dialect || null };
  });
  return { schemas: per, links: run.links, skippedShapes: run.skippedShapes || 0, entities: fr.entities.length, relations: fr.relations.length };
}

// ---------------------------------------------------------------- text output
const DEFAULT_ENTITY_KIND = { relational: 'table', ontology: 'class', 'json-schema': 'object', api: 'object', document: 'object', 'object-store': 'bucket', queue: 'message', other: 'type' };
const KIND_WORD = { table: ['table', 'tables'], view: ['view', 'views'], class: ['class', 'classes'], object: ['object', 'objects'], enum: ['enum', 'enums'], type: ['type', 'types'] };
const plural = (n, k) => n + ' ' + ((KIND_WORD[k] || [k, k + 's'])[n === 1 ? 0 : 1]);
export function summaryLines(res, { entityLines = true } = {}) {
  const out = [];
  for (const s of res.report.schemas) {
    const fw = s.kind === 'relational' ? 'columns' : s.kind === 'ontology' ? 'properties' : 'fields';
    out.push('SCHEMA   ' + s.id + ' · ' + s.kind + ' (' + s.format + (s.dialect ? ', ' + s.dialect : '') + ')' + (s.in ? ' · in ' + s.in : ' · no "in" yet') + ' · ' +
      Object.entries(s.kinds).map(([k, n]) => plural(n, k)).join(', ') + ' · ' + s.fields + ' ' + fw + ' · ' + s.refs + ' ref' + (s.refs === 1 ? '' : 's') + (s.indexes ? ' · ' + s.indexes + ' index' + (s.indexes === 1 ? '' : 'es') : '') +
      (s.relations ? ' · ' + s.relations + ' relation' + (s.relations > 1 ? 's' : '') : '') + ' · from ' + s.files.join(', ') + (s.via ? ' (' + s.via + ')' : ''));
    if (entityLines) for (const e of res.entities.filter((x) => x.schema === s.id)) {
      const fs = e.fields || [], bits = [];
      const pk = fs.filter((f) => f.pk).map((f) => f.name); if (pk.length) bits.push('pk ' + pk.join(', '));
      const refs = fs.filter((f) => f.ref).map((f) => f.name + ' → ' + f.ref + (f.onDelete ? ' (' + f.onDelete + ')' : '') + (f.soft ? ' (soft)' : '')); if (refs.length) bits.push('ref ' + refs.join(', '));
      const vals = fs.filter((f) => f.values).map((f) => f.name + ' ∈ ' + f.values.length); if (vals.length) bits.push(vals.join(', '));
      if (e.values) bits.push(e.values.length + ' values');
      if (e.indexes) bits.push(e.indexes.length + ' index' + (e.indexes.length > 1 ? 'es' : ''));
      const label = (e.kind && e.kind !== 'table' && e.kind !== 'class' ? e.kind + ' ' : '') + e.name;
      out.push('  ' + label.padEnd(22) + ' ' + String(fs.length).padStart(3) + ' ' + (fs.length === 1 ? fw.replace(/s$/, '').replace(/ie$/, 'y') : fw).padEnd(10) + ' ' + bits.join(' · '));
    }
    if (s.ignored && Object.keys(s.ignored).length) out.push('  (not data definitions, skipped: ' + Object.entries(s.ignored).map(([k, n]) => n + ' ' + k).join(', ') + ')');
    if (s.unattached.length) out.push('  ' + s.unattached.length + ' properties have no rdfs:domain on an imported class and no shape: ' + s.unattached.slice(0, 12).join(', ') + (s.unattached.length > 12 ? ', …' : '') + ' (import the SHACL shapes too, or add domains)');
    if (s.guessedRefs) out.push('  ' + s.guessedRefs + ' soft refs guessed from names such as image_id → Image.id (turn off with --no-guess)');
    if (s.inlineBodies) out.push('  ' + s.inlineBodies + ' request bodies are inline schemas (not imported: move them to components.schemas to see them)');
  }
  const L = res.report.links || {};
  const rels = res.relations.length;
  out.push('LINKS    ' + rels + ' relation' + (rels === 1 ? '' : 's') + (L.explicit ? ' · ' + L.explicit + ' maps from "maps:" markers' : '') + (L.byIri ? ' · ' + L.byIri + ' maps by IRI' : '') + (L.byName ? ' · ' + L.byName + ' maps by name' : '') +
    (L.possible ? ' · ' + L.possible + ' more would match an ontology class by name (--match-names)' : ''));
  if (res.report.skippedShapes) out.push('NOTE     ' + res.report.skippedShapes + ' SHACL shapes target subjects/objects of a property or single nodes: not drawn.');
  for (const w of res.warnings) out.push('WARNING  ' + w);
  return out;
}

// the fragment as JS: three properties to paste into window.MODEL = { … }
const IDENT = /^[A-Za-z_$][\w$]*$/;
function lit(v) {
  if (typeof v === 'string' && v.includes("'") && !v.includes('"')) return JSON.stringify(v).replace(/<\//g, '<\\/');
  if (typeof v === 'string') return "'" + v.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029').replace(/<\//g, '<\\/') + "'";
  if (typeof v === 'number' || typeof v === 'boolean' || v === null) return String(v);
  if (Array.isArray(v)) return '[' + v.map(lit).join(', ') + ']';
  return '{ ' + Object.entries(v).map(([k, x]) => (IDENT.test(k) ? k : lit(k)) + ': ' + lit(x)).join(', ') + ' }';
}
function pp(v, ind, width = 150) {
  const flat = lit(v);
  if (ind.length + flat.length <= width || v === null || typeof v !== 'object') return flat;
  if (Array.isArray(v)) {
    if (v.every((x) => typeof x !== 'object' || x === null)) {
      const lines = []; let cur = '';
      for (const x of v) { const s = lit(x); if (cur && ind.length + 2 + cur.length + s.length + 2 > width) { lines.push(cur.trimEnd()); cur = ''; } cur += s + ', '; }
      if (cur) lines.push(cur.replace(/, $/, ''));
      return '[\n' + lines.map((l) => ind + '  ' + l).join('\n') + '\n' + ind + ']';
    }
    return '[\n' + v.map((x) => ind + '  ' + pp(x, ind + '  ', width) + ',').join('\n') + '\n' + ind + ']';
  }
  // an object: short entries on the first lines, arrays of objects broken one item per line
  const lines = []; let cur = '{ ';
  const entries = Object.entries(v);
  entries.forEach(([k, x], idx) => {
    const key = (IDENT.test(k) ? k : lit(k)) + ': ', sep = idx < entries.length - 1 ? ', ' : ' }';
    const s = lit(x);
    if (typeof x === 'object' && x !== null && (ind.length + 4 + key.length + s.length > width || (Array.isArray(x) && x.some((y) => typeof y === 'object')))) {
      lines.push(cur.trimEnd()); cur = '';
      lines.push(ind + '  ' + key + pp(x, ind + '  ', width) + (idx < entries.length - 1 ? ',' : ' }'));
      cur = ind + '  '; return;
    }
    if (cur.length + s.length + key.length + (lines.length ? 0 : ind.length) > width && cur.trim() !== '{') { lines.push(cur.trimEnd()); cur = ind + '  '; }
    cur += key + s + sep;
  });
  if (cur.trim()) lines.push(cur.trimEnd());
  return lines.filter((l) => l.trim()).join('\n');
}
export function toModelJs(fr, { header = [] } = {}) {
  const out = [];
  for (const h of header) out.push('  // ' + h);
  for (const k of ['schemas', 'entities', 'relations']) {
    const arr = fr[k] || [];
    if (!arr.length) { out.push('  ' + k + ': [],'); continue; }
    out.push('  ' + k + ': [');
    for (const x of arr) out.push('    ' + pp(x, '    ') + ',');
    out.push('  ],');
  }
  return out.join('\n') + '\n';
}
export function toJson(fr) { return JSON.stringify({ schemas: fr.schemas, entities: fr.entities, relations: fr.relations }, null, 2) + '\n'; }

// ---------------------------------------------------------------- drift: the import against a model's entities
export function checkDrift(res, model, { schema = null } = {}) {
  const mSchemas = Array.isArray(model && model.schemas) ? model.schemas : [], mEnts = Array.isArray(model && model.entities) ? model.entities : [];
  const drift = [], notes = [], compared = [];
  const norm = (t) => String(t || '').toLowerCase().replace(/\s+/g, ' ').replace(/\s*\(\s*/g, '(').replace(/\s*,\s*/g, ',').replace(/\s*\)/g, ')').trim();
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  for (const s of res.schemas) {
    const want = typeof schema === 'string' ? schema : isObj(schema) ? optFor(schema, { kind: s.kind, format: s.format, family: s.format, defaultId: s.id, files: [s.path] }) : null;
    const imp = res.entities.filter((e) => e.schema === s.id);
    let ms = want ? mSchemas.find((x) => x.id === want) : mSchemas.find((x) => x.id === s.id);
    if (!ms) {
      let best = null, bestN = 0;
      for (const x of mSchemas) { const names = new Set(mEnts.filter((e) => e.schema === x.id).map((e) => String(e.name).toLowerCase())); const n = imp.filter((e) => names.has(e.name.toLowerCase())).length; if (n > bestN) { best = x; bestN = n; } }
      ms = best;
    }
    if (!ms) { drift.push('schema ' + s.id + ' (' + s.kind + ' from ' + s.path + '): no schema of the model matches it' + (want ? ' (no schema "' + want + '")' : '') + '.'); continue; }
    compared.push([s.id, ms.id]);
    const model0 = mEnts.filter((e) => e.schema === ms.id), byName = new Map(model0.map((e) => [String(e.name).toLowerCase(), e]));
    const impById = new Map(imp.map((e) => [e.id, e])), modById = new Map(mEnts.map((e) => [e.id, e]));
    const refKey = (ref, ents, ownSchemaIds) => {
      if (!ref) return null;
      const i = ref.indexOf('.'), eid = i < 0 ? ref : ref.slice(0, i); let fname = i < 0 ? null : ref.slice(i + 1);
      const t = ents.get(eid); if (!t) return ref;
      if (!fname) { const pk = (t.fields || []).filter((f) => f.pk); if (pk.length === 1) fname = pk[0].name; }
      return String(t.name).toLowerCase() + (fname ? '.' + fname.toLowerCase() : '');
    };
    const label = (e) => (e.kind || (s.kind === 'relational' ? 'table' : s.kind === 'ontology' ? 'class' : 'entity')) + ' "' + e.name + '"';
    for (const e of imp) {
      const m = byName.get(e.name.toLowerCase());
      if (!m) { drift.push(ms.id + ': ' + label(e) + ' is in ' + e.path + (e.line ? ':' + e.line : '') + ' but not in the model.'); continue; }
      if ((m.kind || null) !== (e.kind || null) && (m.kind || e.kind) && !((m.kind || '') === '' && ['table', 'class', 'object'].includes(e.kind))) drift.push(ms.id + ': ' + label(e) + ': kind is ' + (m.kind || '(default)') + ' in the model, ' + (e.kind || '(default)') + ' in the source.');
      if (e.values && !same(e.values, m.values)) drift.push(ms.id + ': ' + label(e) + ': values are ' + JSON.stringify(m.values || []) + ' in the model, ' + JSON.stringify(e.values) + ' in the source.');
      const mf = new Map((m.fields || []).map((f) => [String(f.name).toLowerCase(), f]));
      for (const f of e.fields || []) {
        const g = mf.get(f.name.toLowerCase());
        if (!g) { drift.push(ms.id + ': ' + label(e) + ': ' + f.name + ' (' + (f.type || '') + ') is in the source' + (f.line ? ' (line ' + f.line + ')' : '') + ' but not in the model.'); continue; }
        const diffs = [];
        if (f.type && norm(f.type) !== norm(g.type)) diffs.push('type ' + (g.type || '(none)') + ' → ' + f.type);
        for (const k of ['pk', 'unique', 'many']) if (!!f[k] !== !!g[k]) diffs.push(k + ' ' + !!g[k] + ' → ' + !!f[k]);
        if (!!(f.required || f.pk) !== !!(g.required || g.pk)) diffs.push('required ' + !!(g.required || g.pk) + ' → ' + !!(f.required || f.pk));
        if (norm(f.default) !== norm(g.default)) diffs.push('default ' + (g.default ?? '(none)') + ' → ' + (f.default ?? '(none)'));
        if (!same(f.values, g.values) && (f.values || g.values)) diffs.push('values ' + JSON.stringify(g.values || []) + ' → ' + JSON.stringify(f.values || []));
        const rf = refKey(f.ref, impById), rg = refKey(g.ref, modById);
        const other = g.ref && modById.get(String(g.ref).split('.')[0]), handAdded = !f.ref && other && other.schema !== ms.id;
        if (handAdded) notes.push(ms.id + ': ' + e.name + '.' + f.name + ' has a ref into another schema (' + g.ref + ') that the source cannot state: kept.');
        else if ((rf || rg) && rf !== rg) diffs.push('ref ' + (g.ref || '(none)') + ' → ' + (f.ref || '(none)'));
        if ((f.onDelete || g.onDelete) && String(f.onDelete || '').toLowerCase() !== String(g.onDelete || '').toLowerCase()) diffs.push('onDelete ' + (g.onDelete || '(none)') + ' → ' + (f.onDelete || '(none)'));
        if (f.iri && g.iri && f.iri !== g.iri) diffs.push('iri ' + g.iri + ' → ' + f.iri);
        if (diffs.length) drift.push(ms.id + ': ' + label(e) + ': ' + f.name + ': ' + diffs.join(', ') + ' (model → source).');
        if (f.line && g.line && f.line !== g.line) notes.push(ms.id + ': ' + e.name + '.' + f.name + ' is on line ' + f.line + ' now (the model says ' + g.line + ').');
      }
      for (const g of m.fields || []) if (!(e.fields || []).some((f) => f.name.toLowerCase() === String(g.name).toLowerCase())) drift.push(ms.id + ': ' + label(e) + ': ' + g.name + ' is in the model but not in the source.');
      const ix = (list) => (list || []).map((x) => (x.unique ? 'unique ' : '') + '(' + x.fields.map((y) => y.toLowerCase()).join(',') + ')').sort();
      if (!same(ix(e.indexes), ix(m.indexes))) drift.push(ms.id + ': ' + label(e) + ': indexes ' + JSON.stringify(ix(m.indexes)) + ' in the model, ' + JSON.stringify(ix(e.indexes)) + ' in the source.');
      if (e.line && m.line && e.line !== m.line) notes.push(ms.id + ': ' + e.name + ' starts on line ' + e.line + ' now (the model says ' + m.line + ').');
      if (e.path && m.path && e.path !== m.path) notes.push(ms.id + ': ' + e.name + ' is defined in ' + e.path + ' (the model says ' + m.path + ').');
    }
    for (const m of model0) if (!imp.some((e) => e.name.toLowerCase() === String(m.name).toLowerCase())) drift.push(ms.id + ': ' + (m.kind || 'entity') + ' "' + m.name + '" is in the model but not in the source.');
  }
  return { drift, notes, compared };
}
