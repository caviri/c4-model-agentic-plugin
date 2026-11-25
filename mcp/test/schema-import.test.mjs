// The schema importer (skills/architecture-explorer/scripts/schema-import-core.mjs, shared by import-schema.mjs and the
// import_schema tool): every format, the links between files, the drift check, the JS output, and fragments that the
// explorer's validator, the RDF round trip and the SHACL shapes accept.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';
import { REPO, EXAMPLE } from './helpers.mjs';
import { importSchemas, parseTurtle, toModelJs, checkDrift, summaryLines, ImportError } from '../../skills/architecture-explorer/scripts/schema-import-core.mjs';
import { readTriples, shacl } from '../lib/rdf.mjs';
import { validate, rdf, fromTriples, parseNTriples, normalizeModel } from '../lib/template.mjs';

const FX = join(REPO, 'mcp/test/fixtures/schema-import');
const IAT = join(REPO, 'examples/image-annotation-tool');
const src = (dir, ...files) => files.map((f) => ({ path: f, text: readFileSync(join(dir, f), 'utf8') }));
const parseRdf = (t, fmt) => readTriples(t, fmt);
const ent = (res, id) => { const e = res.entities.find((x) => x.id === id); assert.ok(e, 'entity ' + id + ' in ' + res.entities.map((x) => x.id).join(', ')); return e; };
const fld = (e, name) => { const f = (e.fields || []).find((x) => x.name === name); assert.ok(f, e.id + '.' + name); return f; };
const rel = (res, from, to, kind) => res.relations.find((r) => r.from === from && r.to === to && (r.kind || 'ref') === kind);
// the example without its hand-written data layer, to put a fragment into
function bare() {
  const m = JSON.parse(JSON.stringify(EXAMPLE)); delete m.schemas; delete m.entities; delete m.relations;
  for (const e of m.edges || []) { delete e.reads; delete e.writes; }
  for (const s of m.scenarios || []) for (const st of s.steps) { delete st.reads; delete st.writes; }
  return m;
}

describe('SQL DDL', () => {
  test('the example\'s 001_init.sql: 6 tables, keys, references with ON DELETE, CHECK values, defaults, indexes, comments', async () => {
    const res = await importSchemas(src(IAT, 'db/migrations/001_init.sql'), { in: 'postgres' });
    assert.deepEqual(res.schemas.map((s) => [s.id, s.kind, s.format, s.in, s.tech, s.path]), [['db', 'relational', 'sql', 'postgres', 'PostgreSQL', 'db/migrations/001_init.sql']]);
    assert.equal(res.schemas[0].desc, 'Initial schema for the image annotation tool.');
    assert.deepEqual(res.entities.map((e) => e.id), ['users', 'images', 'tasks', 'annotations', 'reviews', 'exports']);
    assert.ok(res.entities.every((e) => !e.kind && e.path === 'db/migrations/001_init.sql' && fld(e, 'id').pk && fld(e, 'id').type === 'SERIAL'));
    const users = ent(res, 'users'), images = ent(res, 'images'), tasks = ent(res, 'tasks');
    assert.equal(users.line, 3); assert.deepEqual(fld(users, 'email'), { name: 'email', type: 'TEXT', required: true, unique: true, line: 5 });
    assert.deepEqual(fld(users, 'role').values, ['admin', 'annotator', 'reviewer']);
    assert.deepEqual(fld(images, 'uploaded_by'), { name: 'uploaded_by', type: 'INTEGER', required: true, ref: 'users.id', line: 18 });
    assert.equal(fld(images, 'storage_key').desc, 'object key in the "images" bucket');
    assert.equal(fld(images, 'width').desc, 'set by the worker');
    assert.equal(fld(images, 'created_at').default, 'now()');
    assert.equal(tasks.desc, 'One task per image. The task status is the annotation lifecycle.');
    assert.deepEqual(fld(tasks, 'image_id'), { name: 'image_id', type: 'INTEGER', required: true, unique: true, ref: 'images.id', onDelete: 'cascade', line: 25 });
    assert.equal(fld(tasks, 'assignee_id').ref, 'users.id'); assert.equal(fld(tasks, 'assignee_id').required, undefined);
    assert.deepEqual(fld(tasks, 'status').values, ['pending', 'in_progress', 'submitted', 'approved', 'rejected']);
    assert.equal(fld(tasks, 'status').default, "'pending'");
    assert.deepEqual(tasks.indexes, [{ name: 'tasks_status_idx', fields: ['status', 'created_at'] }]);
    assert.deepEqual(ent(res, 'annotations').indexes, [{ name: 'annotations_task_idx', fields: ['task_id'] }]);
    assert.equal(fld(ent(res, 'reviews'), 'task_id').onDelete, 'cascade');
    assert.equal(fld(ent(res, 'reviews'), 'comment').default, "''");
    assert.deepEqual(fld(ent(res, 'exports'), 'status').values, ['queued', 'running', 'done', 'failed']);
    assert.equal(res.entities.reduce((n, e) => n + e.fields.filter((f) => f.ref).length, 0), 7);
    assert.equal(res.relations.length, 0);
    assert.match(summaryLines(res).join('\n'), /6 tables · 40 columns · 7 refs · 3 indexes/);
  });

  test('PostgreSQL migrations in order: enum types, ALTER TABLE, renames, drops, views, composite keys, pg_dump CHECKs, COMMENT ON', async () => {
    const res = await importSchemas(src(FX, 'migrations/001_init.sql', 'migrations/002_shipping.sql'));
    const s = res.schemas[0];
    assert.equal(s.path, 'migrations/'); assert.equal(s.desc, 'Shop schema: customers, orders and their lines.');
    assert.deepEqual(ent(res, 'order_status'), { id: 'order_status', schema: 'db', name: 'order_status', kind: 'enum', path: 'migrations/001_init.sql', line: 4, values: ['cart', 'placed', 'paid', 'shipped', 'cancelled'] });
    const c = ent(res, 'customers'), o = ent(res, 'orders');
    assert.equal(c.name, 'customers', 'public. is dropped'); assert.equal(c.desc, 'People who buy.');
    assert.deepEqual(c.fields.map((f) => f.name), ['id', 'email', 'display_name', 'created_at'], 'renamed and dropped columns');
    assert.equal(fld(c, 'email').unique, true); assert.equal(fld(c, 'created_at').type, 'TIMESTAMP WITH TIME ZONE');
    assert.ok(c.notes.some((n) => /Unique index customers_lower_email on \(lower\(email\)\)/.test(n)));
    assert.ok(c.notes.some((n) => /002_shipping\.sql: RENAME COLUMN full_name TO display_name, DROP COLUMN tier/.test(n)));
    assert.equal(o.desc, "A customer's order, from cart to delivery.");
    assert.equal(fld(o, 'customer_id').onDelete, 'cascade', 'the FK dropped and added again by name');
    assert.deepEqual([fld(o, 'status').ref, fld(o, 'status').default], ['order_status', "'cart'"]);
    assert.equal(fld(o, 'tags').many, true);
    assert.equal(fld(o, 'total_cents').desc, 'Sum of the lines, in cents.');
    assert.deepEqual(fld(o, 'note'), { name: 'note', type: 'TEXT', required: true, default: "''" }, 'added later: no line (it is in another file)');
    assert.ok(o.notes.includes('CHECK (total_cents >= 0)'));
    assert.deepEqual(o.indexes.map((i) => i.fields), [['customer_id', 'status'], ['status']]);
    assert.ok(ent(res, 'catalog_items'), 'RENAME TO');
    const lines = ent(res, 'order_lines');
    assert.deepEqual(lines.fields.filter((f) => f.pk).map((f) => f.name), ['order_id', 'line_no']);
    assert.equal(fld(lines, 'sku').ref, 'catalog_items.sku', 'a ref follows the renamed table');
    assert.equal(fld(lines, 'order_id').ref, 'orders');
    const v = ent(res, 'order_totals');
    assert.equal(v.kind, 'view');
    assert.deepEqual(v.fields.map((f) => [f.name, f.type || null]), [['order_id', 'BIGINT'], ['email', 'VARCHAR(320)'], ['status', 'order_status'], ['lines', null]]);
    assert.ok(rel(res, 'order_totals', 'customers', 'assoc'));
    assert.equal(fld(ent(res, 'shipments'), 'order_id').ref, 'orders.id');
    assert.equal(res.report.schemas[0].ignored.INSERT, 1);
    // without an ontology in the run, the "maps:" markers are reported
    assert.ok(res.warnings.some((w) => /customers maps to shop:Customer/.test(w)));
  });

  test('MySQL and SQLite', async () => {
    const my = await importSchemas(src(FX, 'mysql.sql'));
    assert.equal(my.schemas[0].name, 'MySQL schema');
    const a = ent(my, 'authors'), b = ent(my, 'books');
    assert.equal(a.desc, 'Who wrote it', 'COMMENT= wins');
    assert.deepEqual(fld(a, 'kind').values, ['person', 'collective']); assert.equal(fld(a, 'name').desc, 'Pen name'); assert.equal(fld(a, 'name').unique, true);
    assert.equal(fld(a, 'updated_at').default, 'CURRENT_TIMESTAMP');
    assert.deepEqual([fld(b, 'author_id').ref, fld(b, 'author_id').onDelete, fld(b, 'author_id').default], ['authors.id', 'set null', undefined]);
    assert.equal(fld(b, 'isbn').type, 'char(13)');
    assert.deepEqual(b.indexes, [{ name: 'books_author_idx', fields: ['author_id'] }, { name: 'books_isbn_title', fields: ['isbn', 'title'], unique: true }]);
    const lite = await importSchemas(src(FX, 'sqlite.sql'));
    assert.equal(lite.schemas[0].name, 'SQLite schema');
    const n = ent(lite, 'notes');
    assert.deepEqual(fld(n, 'body'), { name: 'body', unique: true, desc: 'untyped column', line: 4 });
    assert.equal(fld(n, 'folder_id').ref, 'folders.id', 'a forward reference');
    assert.equal(fld(ent(lite, 'folders'), 'parent_id').ref, 'folders');
  });
});

describe('JSON Schema and OpenAPI', () => {
  test('the COCO export schema: root and $defs, arrays as contains, required, const, tuples, guessed soft refs', async () => {
    const res = await importSchemas(src(IAT, 'schemas/coco-export.schema.json'), { schema: 'coco' });
    assert.deepEqual(res.schemas.map((s) => [s.id, s.kind, s.format, s.tech]), [['coco', 'json-schema', 'json-schema', 'JSON Schema 2020-12']]);
    assert.deepEqual(res.entities.map((e) => e.id), ['CocoExport', 'CocoImage', 'CocoAnnotation', 'CocoCategory']);
    const root = ent(res, 'CocoExport'), an = ent(res, 'CocoAnnotation');
    assert.equal(root.iri, 'https://example.org/iat/schemas/coco-export.schema.json');
    assert.deepEqual(fld(root, 'images'), { name: 'images', type: 'CocoImage[]', required: true, many: true, desc: 'One entry per approved image that has at least one box, ordered by images.id.', line: 10 });
    assert.deepEqual(rel(res, 'CocoExport.images', 'CocoImage', 'contains').card, ['1', '0..*']);
    assert.equal(fld(ent(res, 'CocoImage'), 'id').pk, true);
    assert.equal(fld(ent(res, 'CocoImage'), 'width').type, 'integer | null');
    assert.deepEqual([fld(an, 'image_id').ref, fld(an, 'image_id').soft], ['CocoImage.id', true]);
    assert.equal(fld(an, 'category_id').ref, 'CocoCategory.id');
    assert.equal(fld(an, 'bbox').type, 'number[4]');
    assert.deepEqual([fld(an, 'iscrowd').type, fld(an, 'iscrowd').values], ['integer', ['0']]);
    assert.equal(an.line, 38);
    const off = await importSchemas(src(IAT, 'schemas/coco-export.schema.json'), { guessRefs: false });
    assert.equal(fld(ent(off, 'CocoAnnotation'), 'image_id').ref, undefined);
  });

  test('draft-07 definitions and a $ref into another file (one schema), additionalProperties maps, nested objects', async () => {
    const res = await importSchemas(src(FX, 'event.schema.json', 'payload.schema.json'));
    assert.equal(res.schemas.length, 1); assert.deepEqual(res.schemas[0].notes, ['Also from payload.schema.json.']);
    const ev = ent(res, 'Event');
    assert.equal(fld(ev, 'id').type, 'string (uuid)'); assert.equal(fld(ev, 'labels').type, 'Record<string, string>');
    assert.ok(rel(res, 'Event.actor', 'Actor', 'contains')); assert.ok(rel(res, 'Event.payload', 'Payload', 'contains'));
    assert.equal(ent(res, 'Actor').iri, 'https://example.org/schemas/event.schema.json#/definitions/Actor');
    assert.equal(ent(res, 'Payload-items').name, 'Payload.items');
    assert.equal(fld(ent(res, 'Payload'), 'event_id').ref, 'Event.id');
  });

  test('OpenAPI 3: components.schemas, allOf → extends, enums, aliases, inline objects, which operations use a schema', async () => {
    const res = await importSchemas(src(FX, 'openapi.json'), { in: 'api' });
    assert.deepEqual(res.schemas.map((s) => [s.id, s.name, s.kind, s.format, s.tech, s.desc]), [['shop-api', 'Shop API', 'api', 'openapi', 'OpenAPI 3.0.3', 'Orders over HTTP. Internal only.']]);
    assert.deepEqual(ent(res, 'Status').values, ['placed', 'paid', 'shipped']); assert.equal(ent(res, 'Status').kind, 'enum');
    assert.ok(rel(res, 'Order', 'NewOrder', 'extends'));
    const o = ent(res, 'Order');
    assert.deepEqual(o.fields.map((f) => f.name), ['id', 'status', 'total', 'note']);
    assert.deepEqual([fld(o, 'status').ref, fld(o, 'status').required, fld(o, 'total').type, fld(o, 'note').type, fld(o, 'note').default], ['Status', true, 'Money', 'string | null', '""']);
    assert.deepEqual(o.notes, ['Used by GET /orders → 200 · POST /orders → 201.']);
    assert.deepEqual(rel(res, 'NewOrder.lines', 'Line', 'contains').card, ['1', '1..*']);
    assert.equal(fld(ent(res, 'NewOrder'), 'shipping').type, 'Address'); assert.equal(fld(ent(res, 'Address'), 'city').required, true);
    assert.equal(res.report.schemas[0].inlineBodies, 1);
  });

  test('YAML needs a parser; unknown formats and empty input are clear errors', async () => {
    await assert.rejects(importSchemas([{ path: 'api.yaml', text: 'openapi: 3.0.0\ninfo: {title: x}\n' }]), /YAML needs the yaml or js-yaml npm package/);
    const y = await importSchemas([{ path: 'api.yaml', text: 'openapi: 3.0.0' }], { parseYaml: async () => ({ value: JSON.parse(readFileSync(join(FX, 'openapi.json'), 'utf8')) }) });
    assert.equal(y.schemas[0].kind, 'api');
    await assert.rejects(importSchemas([{ path: 'x.owl', text: '<?xml version="1.0"?><rdf:RDF/>' }]), /RDF\/XML .* convert the ontology to Turtle/);
    await assert.rejects(importSchemas([{ path: 'a.sql', text: 'x', format: 'cobol' }]), ImportError);
    await assert.rejects(importSchemas([]), /Nothing to import/);
  });
});

describe('RDF: OWL, RDFS, SHACL, SKOS; JSON-LD contexts', () => {
  test('the built-in Turtle reader gives the same triples as rete-graph for every Turtle file in the repository', async () => {
    const files = [];
    const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); if (/^(node_modules|\.git|site)$/.test(n)) continue; if (statSync(p).isDirectory()) walk(p); else if (/\.ttl$/.test(n)) files.push(p); } };
    walk(join(REPO, 'ontology')); walk(join(REPO, 'examples')); walk(FX);
    assert.ok(files.length >= 8, files.length + ' files');
    const key = (t) => (t.type === 'bnode' ? '_' : t.type === 'iri' ? '<' + t.value + '>' : JSON.stringify(t.value) + '@' + (t.language || '') + '^' + (t.datatype && t.datatype !== 'http://www.w3.org/2001/XMLSchema#string' ? t.datatype : ''));
    for (const f of files) {
      const text = readFileSync(f, 'utf8');
      const mine = parseTurtle(text).triples, theirs = (await readTriples(text, 'ttl')).triples;
      const set = (ts) => new Set(ts.map(([s, p, o]) => key(s) + ' ' + key(p) + ' ' + key(o)));
      const a = set(mine), b = set(theirs);
      assert.deepEqual([...a].filter((x) => !b.has(x)), [], f + ': only in the built-in reader');
      assert.deepEqual([...b].filter((x) => !a.has(x)), [], f + ': only in rete-graph');
      assert.equal(mine.filter((t) => t.slice(0, 3).some((x) => x.type === 'bnode')).length, theirs.filter((t) => t.some((x) => x.type === 'bnode')).length, f + ': blank-node triples');
    }
  });

  test('the example vocabulary: classes, subclasses, object properties as refs, enumerations, restrictions, keys of SKOS', async () => {
    const res = await importSchemas(src(IAT, 'schemas/annotation-vocabulary.ttl'));
    const s = res.schemas[0];
    assert.deepEqual([s.id, s.name, s.kind, s.format, s.namespace, s.line], ['iat', 'Image annotation vocabulary', 'ontology', 'owl', 'https://example.org/iat#', 16]);
    assert.deepEqual(res.entities.map((e) => e.id), ['iat-user', 'iat-admin', 'iat-annotator', 'iat-reviewer', 'iat-image', 'iat-task', 'iat-task-status', 'iat-annotation', 'iat-review']);
    const task = ent(res, 'iat-task');
    assert.deepEqual([task.name, task.iri, task.line], ['iat:Task', 'https://example.org/iat#Task', 87]);
    assert.deepEqual(fld(task, 'iat:image'), { name: 'iat:image', type: 'iat:Image', unique: true, ref: 'iat-image', iri: 'https://example.org/iat#image', desc: 'tasks.image_id, unique: one task per image.', line: 91 });
    assert.equal(fld(task, 'iat:status').ref, 'iat-task-status');
    const st = ent(res, 'iat-task-status');
    assert.deepEqual([st.kind, st.values], ['enum', ['iat:pending', 'iat:inProgress', 'iat:submitted', 'iat:approved', 'iat:rejected']]);
    assert.ok(st.notes.some((n) => /scheme iat:TaskStatuses/.test(n)), 'the SKOS scheme with the same members is not a second enum');
    assert.deepEqual(fld(ent(res, 'iat-review'), 'iat:decision').values, ['approved', 'rejected']);
    assert.deepEqual(fld(ent(res, 'iat-annotation'), 'oa:motivatedBy').values, ['oa:classifying'], 'owl:hasValue restriction');
    assert.ok(rel(res, 'iat-admin', 'iat-user', 'extends'));
    assert.ok(ent(res, 'iat-image').notes.includes('Subclass of schema:ImageObject (not in the imported files).'));
    assert.deepEqual(res.report.schemas[0].unattached, ['iat:width', 'iat:height', 'iat:created']);
  });

  test('an ontology with its SHACL shapes in another file: one schema; keys, cardinalities, sh:in, sh:order, sh:node, inverse paths', async () => {
    const res = await importSchemas(src(FX, 'shop.ttl', 'shop-shapes.ttl'));
    assert.equal(res.schemas.length, 1);
    assert.deepEqual([res.schemas[0].id, res.schemas[0].tech], ['shop', ['OWL', 'SHACL']]);
    const cu = ent(res, 'shop-customer'), or = ent(res, 'shop-order');
    assert.equal(fld(cu, 'shop:email').pk, true, 'owl:hasKey');
    assert.equal(fld(cu, 'shop:places').required, true, 'owl:minCardinality 1');
    assert.ok(fld(ent(res, 'shop-party'), 'shop:name'), 'a union domain');
    assert.deepEqual(or.fields.map((f) => f.name), ['shop:status', 'shop:total', 'shop:line', '^shop:places'], 'sh:order first');
    assert.deepEqual(fld(or, 'shop:status').values, ['shop:placed', 'shop:paid']);
    assert.deepEqual([fld(or, 'shop:total').type, fld(or, 'shop:total').required, fld(or, 'shop:total').many], ['xsd:integer', true, undefined]);
    assert.deepEqual([fld(or, 'shop:line').ref, fld(or, 'shop:line').many], ['ex-line-shape', true]);
    assert.equal(fld(or, '^shop:places').ref, 'shop-customer');
    assert.equal(ent(res, 'ex-line-shape').kind, 'type');
    assert.equal(ent(res, 'shop-status').kind, 'enum');
  });

  test('the plugin\'s own ontology (c4.ttl with c4-shapes.ttl) imports into something sensible', async () => {
    const res = await importSchemas(src(REPO, 'ontology/c4.ttl', 'ontology/c4-shapes.ttl'));
    const s = res.schemas[0];
    assert.deepEqual([s.id, s.name, s.format], ['c4', 'C4 architecture ontology', 'owl']);
    for (const id of ['c4-element', 'c4-person', 'c4-container', 'c4-data-store', 'c4-component', 'c4-relationship', 'c4-scenario', 'c4-step', 'c4-model']) ent(res, id);
    assert.ok(rel(res, 'c4-data-store', 'c4-container', 'extends') && rel(res, 'c4-container', 'c4-element', 'extends'));
    const el = ent(res, 'c4-element');
    assert.deepEqual([fld(el, 'c4:level').type, fld(el, 'c4:level').required], ['xsd:integer', true]);
    assert.deepEqual([fld(el, 'c4:uses').ref, fld(el, 'c4:uses').many], ['c4-element', true]);
    assert.equal(fld(el, 'c4:note').many, true); assert.equal(fld(el, 'c4:tag').many, undefined);
    assert.equal(fld(ent(res, 'c4-scenario'), 'c4:hasStep').ref, 'c4-step');
  });

  test('a JSON-LD context: one document entity, terms with their IRIs, @id alias as key, values from @vocab terms, maps to the ontology', async () => {
    const res = await importSchemas(src(IAT, 'schemas/annotation-vocabulary.ttl', 'schemas/task.context.jsonld'), { in: { ttl: 'iat', context: 'api' } });
    const s = res.schemas.find((x) => x.format === 'jsonld-context');
    assert.deepEqual([s.id, s.kind, s.in, s.line, s.tech], ['task-context', 'other', 'api', 2, 'JSON-LD']);
    assert.equal(res.schemas.find((x) => x.kind === 'ontology').in, 'iat');
    const c = ent(res, 'task-context');
    assert.deepEqual([c.name, c.kind, c.line], ['task.context.jsonld', 'document', 2]);
    assert.deepEqual(fld(c, 'id'), { name: 'id', type: 'dcterms:identifier', iri: 'http://purl.org/dc/terms/identifier', line: 8 });
    const status = fld(c, 'status');
    assert.deepEqual([status.type, status.values, status.ref], ['iat:status · @vocab', ['pending', 'in_progress', 'submitted', 'approved', 'rejected'], 'iat-task-status']);
    assert.equal(fld(c, 'x').type, 'iat:x · xsd:double'); assert.equal(fld(c, 'annotations').type, '^iat:task');
    assert.ok(!c.fields.some((f) => f.name === 'pending'), 'value terms are not fields');
    for (const [f, t] of [['status', 'iat-task.iat:status'], ['batch_name', 'iat-image.iat:batch'], ['label', 'iat-annotation.iat:label'], ['comment', 'iat-review.iat:comment']]) assert.ok(rel(res, 'task-context.' + f, t, 'maps'), f);
    assert.equal(rel(res, 'task-context.annotations', 'iat-annotation.iat:task', 'maps').label, '@reverse');
    assert.equal(res.relations.filter((r) => r.kind === 'maps').length, 11);
    const own = await importSchemas(src(FX, 'shop.context.jsonld'));
    const e = own.entities[0];
    assert.deepEqual([fld(e, 'id').pk, fld(e, 'id').type, fld(e, 'type').type, fld(e, 'orders').many], [true, '@id', '@type', true]);
    assert.ok(!e.fields.some((f) => f.name === 'ignored'));
  });

  test('a JSON-LD ontology through rete-graph (the parseRdf hook), with lines from the "@id" keys', async () => {
    await assert.rejects(importSchemas(src(FX, 'vocab.jsonld')), /needs the rete-graph or jsonld npm package/);
    const res = await importSchemas(src(FX, 'vocab.jsonld'), { parseRdf });
    assert.equal(res.report.schemas[0].via, 'rete-graph');
    assert.deepEqual(res.entities.map((e) => [e.id, e.line]), [['ex-thing', 12], ['ex-widget', 13]]);
    assert.deepEqual(ent(res, 'ex-widget').fields.map((f) => [f.name, f.type, f.ref || null]), [['ex:weight', 'xsd:decimal', null], ['ex:partOf', 'ex:Thing', 'ex-thing']]);
    assert.ok(rel(res, 'ex-widget', 'ex-thing', 'extends'));
  });
});

describe('links, options, output, drift', () => {
  test('SQL "maps:" markers, x-maps, JSON-LD terms and (with matchNames) names link schemas; ids stay unique', async () => {
    const res = await importSchemas([...src(FX, 'migrations/001_init.sql', 'migrations/002_shipping.sql', 'shop.ttl', 'shop.context.jsonld', 'openapi.json')], { schema: { sql: 'db' } });
    assert.ok(rel(res, 'customers', 'shop-customer', 'maps'));
    assert.ok(rel(res, 'customers.display_name', 'shop-customer.shop:name', 'maps'), 'a column marker, after the rename');
    assert.ok(rel(res, 'Customer.email', 'shop-customer.shop:email', 'maps'), 'x-maps');
    assert.ok(rel(res, 'shop-context', 'shop-customer', 'maps'), 'a context term for a class');
    assert.equal(fld(ent(res, 'shop-context'), 'orders').ref, 'shop-order', '"@type": "@id" → a soft ref to the range');
    assert.equal(new Set(res.entities.map((e) => e.id)).size, res.entities.length);
    assert.ok(res.report.links.possible >= 1, 'name matches are only counted');
    const named = await importSchemas(src(IAT, 'db/migrations/001_init.sql', 'schemas/annotation-vocabulary.ttl'), { matchNames: true });
    for (const [a, b] of [['users', 'iat-user'], ['tasks', 'iat-task'], ['tasks.image_id', 'iat-task.iat:image'], ['annotations.task_id', 'iat-annotation.iat:task'], ['images.uploaded_by', 'iat-image.iat:uploadedBy']]) assert.ok(rel(named, a, b, 'maps'), a + ' ↔ ' + b);
  });

  test('per-schema options; several schemas need a key; pasted text has no path or line', async () => {
    await assert.rejects(importSchemas(src(IAT, 'db/migrations/001_init.sql', 'schemas/annotation-vocabulary.ttl'), { schema: 'one' }), /makes 2 schemas .* --schema per schema/);
    const res = await importSchemas(src(IAT, 'db/migrations/001_init.sql', 'schemas/annotation-vocabulary.ttl'), { schema: { sql: 'pg', 'annotation-vocabulary.ttl': 'vocab' }, name: { relational: 'Postgres' }, in: { '*': 'iat', sql: 'postgres' }, idPrefix: { ttl: 'v-' } });
    assert.deepEqual(res.schemas.map((s) => [s.id, s.name, s.in]), [['pg', 'Postgres', 'postgres'], ['vocab', 'Image annotation vocabulary', 'iat']]);
    assert.ok(res.entities.some((e) => e.id === 'v-iat-task'));
    const pasted = await importSchemas([{ text: readFileSync(join(IAT, 'db/migrations/001_init.sql'), 'utf8') }]);
    assert.equal(pasted.schemas[0].path, undefined);
    assert.ok(pasted.entities.every((e) => e.path === undefined && e.line === undefined && e.fields.every((f) => f.line === undefined)));
  });

  test('every fragment is a valid data layer: the explorer\'s validator (0 errors), the RDF round trip, the SHACL shapes', async () => {
    const runs = [
      [src(IAT, 'db/migrations/001_init.sql', 'schemas/annotation-vocabulary.ttl', 'schemas/task.context.jsonld', 'schemas/coco-export.schema.json'), { in: 'postgres', matchNames: true }],
      [src(FX, 'migrations/001_init.sql', 'migrations/002_shipping.sql', 'shop.ttl', 'shop-shapes.ttl', 'shop.context.jsonld', 'openapi.json', 'event.schema.json', 'payload.schema.json'), { in: 'api', schema: { sql: 'db' } }],
      [src(REPO, 'ontology/c4.ttl', 'ontology/c4-shapes.ttl', 'ontology/c4-data.ttl'), { in: 'iat' }],
    ];
    for (const [sources, opts] of runs) {
      const res = await importSchemas(sources, opts);
      const m = bare(); Object.assign(m, { schemas: res.schemas, entities: res.entities, relations: res.relations });
      const v = validate(m);
      assert.deepEqual(v.errors, [], sources.map((s) => s.path).join(', '));
      assert.deepEqual(v.warnings.filter((w) => /^(schemas|entities|relations)\[/.test(w) && !/no desc/.test(w)), []);
      const g = rdf(m, ['ntriples']);
      assert.equal(JSON.stringify(fromTriples(parseNTriples(g.ntriples))), JSON.stringify(normalizeModel(m)), 'lossless through RDF');
      const s = await shacl(g.ntriples, g.iris);
      assert.equal(s.conforms, true, JSON.stringify(s.results.slice(0, 3)));
    }
  });

  test('the JS fragment evaluates to the same data, and the drift check finds what changed', async () => {
    const res = await importSchemas(src(IAT, 'db/migrations/001_init.sql'), { in: 'postgres' });
    const js = toModelJs(res, { header: ['test'] });
    const sb = { window: {} }; vm.createContext(sb);
    vm.runInContext('window.MODEL = {\n' + js + '};', sb);
    assert.deepEqual(JSON.parse(JSON.stringify(sb.window.MODEL)), { schemas: res.schemas, entities: res.entities, relations: res.relations });
    assert.ok(js.split('\n').every((l) => l.length < 200), 'readable lines');
    const same = checkDrift(res, { schemas: res.schemas, entities: res.entities });
    assert.deepEqual([same.drift, same.compared], [[], [['db', 'db']]]);
    const m = JSON.parse(JSON.stringify({ schemas: [{ ...res.schemas[0], id: 'pg' }], entities: res.entities.map((e) => ({ ...e, schema: 'pg' })) }));
    const t = m.entities.find((e) => e.id === 'tasks');
    t.fields = t.fields.filter((f) => f.name !== 'updated_at'); t.fields.find((f) => f.name === 'status').values.pop(); t.fields.push({ name: 'priority', type: 'INTEGER' });
    m.entities.find((e) => e.id === 'images').fields.find((f) => f.name === 'uploaded_by').ref = 'users';   // the same as users.id
    m.entities = m.entities.filter((e) => e.id !== 'exports');
    const d = checkDrift(res, m);
    assert.deepEqual(d.compared, [['db', 'pg']], 'matched by entity names');
    assert.equal(d.drift.length, 4, d.drift.join('\n'));
    assert.ok(d.drift.some((x) => /tasks.*updated_at .*not in the model/.test(x)) && d.drift.some((x) => /priority is in the model but not in the source/.test(x)));
    assert.ok(d.drift.some((x) => /status: values/.test(x)) && d.drift.some((x) => /"exports" is in db\/migrations\/001_init\.sql:59 but not in the model/.test(x)));
    // the example's hand-written data layer: the only differences are refs into the buckets, which no SQL file states
    const ex = checkDrift(await importSchemas(src(IAT, 'db/migrations/001_init.sql')), EXAMPLE, { schema: 'pg' });
    assert.deepEqual(ex.drift, []);
    assert.equal(ex.notes.filter((n) => /ref into another schema/.test(n)).length, 3);
  });

  test('the command line: a directory, the JS fragment, --json, --check with exit codes', () => {
    const cli = join(REPO, 'skills/architecture-explorer/scripts/import-schema.mjs');
    const run = (...a) => spawnSync(process.execPath, [cli, ...a], { cwd: IAT, encoding: 'utf8' });
    const js = run('db/migrations', '--in', 'postgres');
    assert.equal(js.status, 0, js.stderr);
    assert.match(js.stdout, /^ {2}\/\/ Data layer imported by import-schema\.mjs from db\/migrations\/001_init\.sql/);
    assert.match(js.stdout, /\{ name: 'image_id', type: 'INTEGER', required: true, unique: true, ref: 'images\.id', onDelete: 'cascade', line: 25 \}/);
    assert.match(js.stderr, /SCHEMA {3}db · relational \(sql, PostgreSQL\) · in postgres · 6 tables/);
    const json = JSON.parse(run('db/migrations/001_init.sql', '--json', '--quiet').stdout);
    assert.equal(json.entities.length, 6);
    const model = join(REPO, 'examples/image-annotation-tool/communications/architecture-explorer/model.js');
    const ok = run('db/migrations/001_init.sql', '--schema', 'pg', '--check', model);
    assert.equal(ok.status, 0, ok.stdout); assert.match(ok.stdout, /^OK .*6 entities compared \(schema pg\)/m);
    const bad = run('db/migrations/001_init.sql', 'schemas/annotation-vocabulary.ttl', '--schema', 'sql=pg', '--schema', 'ttl=vocab', '--check', model);
    assert.equal(bad.status, 1, 'the vocabulary\'s hand-written entities differ from the import'); assert.match(bad.stdout, /^DRIFT /m);
    assert.equal(run('nope.sql').status, 2);
  });
});
