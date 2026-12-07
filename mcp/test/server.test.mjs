// The MCP server end to end, over stdio and over Streamable HTTP, with the SDK's own client:
// every tool with the example model, the exports parsed back, the round trip, and a broken model.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { request } from 'node:http';
import { EXAMPLE, OUT, REPO, MCP, OFFLINE, brokenModel, shaclBrokenModel, stdioClient, startHttp, httpClient, textOf } from './helpers.mjs';
import { readTriples } from '../lib/rdf.mjs';
import { normalizeModel, rdf } from '../lib/template.mjs';

// the explorer's agent tools the server offers: the ones that read a model, and edit_model (the page's apply_edits as a pure
// function: a model in, the edited model out); never the page's view or edit tools
const TOOLS = ['get_method', 'github_tree', 'github_read_file', 'github_search', 'validate_model', 'export_rdf', 'model_from_rdf', 'show_explorer', 'build_explorer_page', 'import_schema', 'list_elements', 'get_element', 'list_relationships', 'get_layout', 'get_mermaid', 'query_sparql', 'list_schemas', 'get_entity', 'search_icons', 'edit_model', 'check_coherence'];
const IAT = join(REPO, 'examples/image-annotation-tool');
const read = (f) => readFileSync(join(IAT, f), 'utf8');
const TRIPLES = rdf(EXAMPLE, []).tripleCount;
const NORMAL = JSON.stringify(normalizeModel(EXAMPLE));

for (const transport of ['stdio', 'http']) {
  describe('over ' + transport, () => {
    let c, http;
    before(async () => {
      if (transport === 'stdio') c = await stdioClient();
      else { http = await startHttp(); c = await httpClient(http.url); }
    });
    after(async () => { await c.close(); if (http) await http.stop(); });

    test('lists the tools, with the UI resource on show_explorer', async () => {
      const { tools } = await c.listTools();
      assert.deepEqual(tools.map((t) => t.name).sort(), [...TOOLS].sort());
      for (const t of tools) { assert.ok(t.description.length > 40, t.name + ' has a description'); assert.equal(t.inputSchema.type, 'object'); assert.equal(t.annotations.readOnlyHint, true); }
      const show = tools.find((t) => t.name === 'show_explorer');
      assert.equal(show._meta.ui.resourceUri, 'ui://c4-explorer/explorer.html');
      assert.equal(show._meta['openai/outputTemplate'], 'ui://c4-explorer/explorer.html');
      assert.ok(tools.find((t) => t.name === 'github_read_file').description.includes('untrusted'));
      assert.deepEqual(tools.find((t) => t.name === 'list_elements').inputSchema.required, ['model']);
      assert.ok(show.inputSchema.properties.model.properties.nodes.items.properties.type.enum.includes('container'), 'enums from the template');
      const mp = show.inputSchema.properties.model.properties;
      assert.ok(mp.entities.items.properties.kind.enum.includes('table') && mp.relations.items.properties.kind.enum.includes('maps'), 'the data layer, enums from the template');
      assert.ok(mp.scenarios.items.properties.steps.items.properties.writes && mp.edges.items.properties.reads);
      assert.ok(show.inputSchema.properties.view.properties.tab.enum.includes('data'));
      const imp = tools.find((t) => t.name === 'import_schema');
      assert.ok(imp.inputSchema.properties.sources && imp.inputSchema.properties.format.enum.includes('jsonld-context') && imp.annotations.openWorldHint === false);
    });

    test('the widget resource: MCP Apps MIME type, empty CSP, no external requests', async () => {
      const { resources } = await c.listResources();
      const ui = resources.find((r) => r.uri === 'ui://c4-explorer/explorer.html');
      assert.equal(ui.mimeType, 'text/html;profile=mcp-app');
      const { contents: [w] } = await c.readResource({ uri: ui.uri });
      assert.equal(w.mimeType, 'text/html;profile=mcp-app');
      assert.deepEqual(w._meta.ui.csp, { connectDomains: [], resourceDomains: [], frameDomains: [], baseUriDomains: [] });
      assert.match(w.text, /^<!doctype html>/i);
      assert.ok(!/<link\b[^>]*fonts\.(googleapis|gstatic)/.test(w.text), 'no web font links');
      assert.ok(!/<(?:link|script|img)\b[^>]*(?:src|href)=["']?https?:/i.test(w.text), 'no external src/href');
      assert.ok(w.text.includes('globalThis.McpExtApps=') && w.text.includes('id="c4-bridge"') && w.text.includes('id="tools"'));
      for (const uri of ['c4-explorer://ontology/c4.ttl', 'c4-explorer://ontology/c4-data.ttl', 'c4-explorer://ontology/c4-shapes.ttl', 'c4-explorer://reference/data-model.md', 'c4-explorer://method', 'c4-explorer://ontology/summary.md']) {
        const r = await c.readResource({ uri }); assert.ok(r.contents[0].text.length > 1000, uri);
      }
      const ex = await c.readResource({ uri: 'c4-explorer://examples/image-annotation-tool/model.json' });
      assert.deepEqual(JSON.parse(ex.contents[0].text), EXAMPLE);
    });

    test('prompts', async () => {
      const { prompts } = await c.listPrompts();
      assert.deepEqual(prompts.map((p) => p.name).sort(), ['c4_method', 'explore_github_repository', 'model_from_description']);
      const p = await c.getPrompt({ name: 'explore_github_repository', arguments: { repo: 'owner/name' } });
      assert.equal(p.messages[0].content.type, 'resource');
      assert.match(p.messages[1].content.text, /owner\/name/);
    });

    test('get_method', async () => {
      const r = await c.callTool({ name: 'get_method', arguments: {} });
      const t = textOf(r);
      assert.ok(t.includes('# Building a C4 architecture explorer in a chat') && t.includes('MODEL schema') && t.includes('c4:Container'), 'method, schema and ontology');
      assert.ok(t.length > 30000 && t.length < 90000, 'about 70 KB: ' + t.length);
      assert.ok(t.includes('import_schema') && t.includes('c4d:Entity'), 'the data layer: method and ontology');
      const s = textOf(await c.callTool({ name: 'get_method', arguments: { part: 'ontology' } }));
      assert.ok(s.startsWith('## Ontology summary') && s.length < 20000, 'ontology summary: ' + s.length);
      const sem = textOf(await c.callTool({ name: 'get_method', arguments: { part: 'semantics' } }));
      assert.ok(sem.startsWith('# C4 semantics') && sem.includes('| S1 |') && sem.includes('same-process test'), 'the C4 semantics and rules');
    });

    test('validate_model passes the example (validator, SHACL, layout)', async () => {
      const r = await c.callTool({ name: 'validate_model', arguments: { model: EXAMPLE } });
      assert.ok(!r.isError);
      assert.match(textOf(r), /^VALID · 65 boxes/);
      assert.equal(r.structuredContent.valid, true);
      assert.equal(r.structuredContent.shacl.conforms, true);
      assert.equal(r.structuredContent.shacl.triples, TRIPLES);
      assert.equal(r.structuredContent.layout.behind, 0);
    });

    test('validate_model reports a broken model with actionable messages', async () => {
      const r = await c.callTool({ name: 'validate_model', arguments: { model: brokenModel() } });
      const t = textOf(r);
      assert.match(t, /^INVALID/);
      assert.equal(r.structuredContent.valid, false);
      assert.match(t, /"search": type must be one of person, system/, 'names the node with the bad type');
      assert.match(t, /Duplicate node id "api"/);
      assert.match(t, /parent "system-x" does not exist/);
      assert.match(t, /"nowhere" is not a node id/);
      const s = await c.callTool({ name: 'validate_model', arguments: { model: shaclBrokenModel() } });
      assert.equal(s.structuredContent.shacl.conforms, false);
      assert.match(textOf(s), /SHACL violation on node "oops".*component is part of a container/);
      const bad = await c.callTool({ name: 'validate_model', arguments: { model: 'not an object' } });
      assert.equal(bad.isError, true);
      assert.match(textOf(bad), /Invalid arguments for validate_model/);
      const shapeless = await c.callTool({ name: 'validate_model', arguments: { model: { nodes: 'x' } } });
      assert.match(textOf(shapeless), /^INVALID[\s\S]*project\.name is required/);
    });

    test('images and flow colours: validated, and carried by the graph (schema:ImageObject, c4v:tone)', async () => {
      assert.ok(EXAMPLE.nodes.some((n) => n.images && /^data:image\//.test(n.images[0].src)), 'the example carries data: images');
      const m = JSON.parse(JSON.stringify(EXAMPLE)), n = m.nodes.find((x) => x.id === 'api');
      n.images = [{ src: 'https://example.org/a.png' }, { src: 'javascript:alert(1)', alt: 'x' }, { src: '../outside.png', alt: 'up' }, { src: 'data:text/html,hi', alt: 'h' }];
      m.scenarios[0].color = 'pink';
      const r = await c.callTool({ name: 'validate_model', arguments: { model: m } }), t = textOf(r);
      assert.match(t, /^INVALID/);
      assert.match(t, /"api" image 1: alt is required/); assert.match(t, /image 2: src "javascript:alert\(1\)" is not allowed/);
      assert.match(t, /image 3: src "\.\.\/outside\.png" leaves the folder of model\.js/); assert.match(t, /image 4: a data: URI must hold an image/);
      assert.match(t, /color must be one of teal, orange, green, violet, rose, blue, gold, brown/);
      const ttl = textOf(await c.callTool({ name: 'export_rdf', arguments: { model: EXAMPLE, format: 'ttl' } }));
      assert.match(ttl, /:image:annotate-page:1 a schema:ImageObject/); assert.match(ttl, /c4:illustrative true/); assert.match(ttl, /c4v:tone "teal"/);
      const show = await c.callTool({ name: 'show_explorer', arguments: { model: EXAMPLE, view: { level: 2, flows: ['annotate'] } } });
      assert.ok(!show.isError); assert.deepEqual(show.structuredContent.view.flows, ['annotate']);
    });

    test('export_rdf: ttl, jsonld and nt parse back to every triple; rete is a blob that opens', async () => {
      for (const format of ['ttl', 'jsonld', 'nt']) {
        const r = await c.callTool({ name: 'export_rdf', arguments: { model: EXAMPLE, format } });
        assert.ok(!r.isError, format);
        const body = r.content[1].text;
        const { triples } = await readTriples(body, format);
        assert.equal(triples.length, TRIPLES, format + ' triples');
      }
      const r = await c.callTool({ name: 'export_rdf', arguments: { model: EXAMPLE, format: 'rete' } });
      const res = r.content.find((x) => x.type === 'resource').resource;
      assert.equal(res.uri, 'file:///image-annotation-tool-architecture.rete');
      const bytes = new Uint8Array(Buffer.from(res.blob, 'base64'));
      const { triples } = await readTriples(bytes, 'rete');
      assert.equal(triples.length, TRIPLES);
      writeFileSync(join(OUT, 'example.rete'), bytes);
      const bad = await c.callTool({ name: 'export_rdf', arguments: { model: brokenModel(), format: 'ttl' } });
      assert.equal(bad.isError, true);
    });

    test('model_from_rdf round-trips every format to the normal form', async () => {
      for (const format of ['ttl', 'jsonld', 'nt', 'rete']) {
        const e = await c.callTool({ name: 'export_rdf', arguments: { model: EXAMPLE, format } });
        const text = format === 'rete' ? e.content[1].resource.blob : e.content[1].text;
        const r = await c.callTool({ name: 'model_from_rdf', arguments: { text, format } });
        assert.ok(!r.isError, format + ': ' + textOf(r).slice(0, 200));
        assert.equal(JSON.stringify(r.structuredContent.model), NORMAL, format + ' gives the normal form');
        assert.equal(JSON.parse(r.content[1].text).nodes.length, 65);
      }
      const junk = await c.callTool({ name: 'model_from_rdf', arguments: { text: '<a> <b> "c" .', format: 'nt' } });
      assert.equal(junk.isError, true);
    });

    test('show_explorer returns the model as structured content, a text fallback, and errors for a broken model', async () => {
      const r = await c.callTool({ name: 'show_explorer', arguments: { model: EXAMPLE, view: { level: 2, select: 'api' } } });
      assert.ok(!r.isError);
      assert.deepEqual(r.structuredContent.model, EXAMPLE);
      assert.deepEqual(r.structuredContent.view, { level: 2, select: 'api' });
      assert.equal(r.structuredContent.counts.nodes, 65);
      assert.match(textOf(r), /Showing the architecture explorer for Image Annotation Tool: 65 boxes/);
      assert.match(textOf(r), /build_explorer_page/);
      assert.ok(JSON.stringify(r).length < 150000, 'under Claude\'s ~150 K inline limit');
      const bad = await c.callTool({ name: 'show_explorer', arguments: { model: brokenModel() } });
      assert.equal(bad.isError, true);
      assert.match(textOf(bad), /error/);
    });

    test('build_explorer_page returns a page that passes check-model.mjs', async () => {
      const r = await c.callTool({ name: 'build_explorer_page', arguments: { model: EXAMPLE } });
      const res = r.content.find((x) => x.type === 'resource').resource;
      assert.equal(res.mimeType, 'text/html');
      assert.ok(res.text.includes('/* BEGIN MODEL */') && res.text.includes('Image Annotation Tool'));
      const file = join(OUT, transport + '-page.html');
      writeFileSync(file, res.text);
      const chk = spawnSync(process.execPath, [join(REPO, 'skills/architecture-explorer/scripts/check-model.mjs'), file, '--no-layout'], { encoding: 'utf8' });
      assert.equal(chk.status, 0, chk.stdout + chk.stderr);
      assert.match(chk.stdout, /OK\s+0 error\(s\), 0 warning\(s\)/);
    });

    test('import_schema: one file, several files with links, a JSON-LD ontology, drift against a model, errors', async () => {
      const r = await c.callTool({ name: 'import_schema', arguments: { text: read('db/migrations/001_init.sql'), path: 'db/migrations/001_init.sql', schema: 'pg', in: 'postgres' } });
      assert.ok(!r.isError, textOf(r));
      const f = r.structuredContent.fragment;
      assert.deepEqual(f.schemas.map((s) => [s.id, s.kind, s.in]), [['pg', 'relational', 'postgres']]);
      assert.deepEqual(f.entities.map((e) => e.id), ['users', 'images', 'tasks', 'annotations', 'reviews', 'exports']);
      assert.deepEqual(JSON.parse(r.content[1].text), f, 'the JSON text is the fragment');
      assert.match(textOf(r), /pg · relational \(sql, PostgreSQL\) · in postgres · 6 tables · 40 columns · 7 refs · 3 indexes/);
      assert.match(textOf(r), /tasks .* ref image_id → images\.id \(cascade\)/);
      const two = await c.callTool({ name: 'import_schema', arguments: { sources: [{ text: read('schemas/annotation-vocabulary.ttl'), path: 'schemas/annotation-vocabulary.ttl' }, { text: read('schemas/task.context.jsonld'), path: 'schemas/task.context.jsonld' }], in: { ttl: 'iat', context: 'api' } } });
      assert.ok(!two.isError, textOf(two));
      assert.equal(two.structuredContent.fragment.relations.filter((x) => x.kind === 'maps').length, 11, 'context terms → ontology properties');
      const ld = await c.callTool({ name: 'import_schema', arguments: { text: readFileSync(join(MCP, 'test/fixtures/schema-import/vocab.jsonld'), 'utf8'), path: 'vocab.jsonld' } });
      assert.ok(!ld.isError && ld.structuredContent.report.schemas[0].via === 'rete-graph', textOf(ld));
      const drift = await c.callTool({ name: 'import_schema', arguments: { text: read('db/migrations/001_init.sql'), path: 'db/migrations/001_init.sql', schema: 'pg', in: 'postgres', model: EXAMPLE } });
      assert.deepEqual(drift.structuredContent.drift.differences, [], textOf(drift));
      assert.deepEqual(drift.structuredContent.merged.errors, []);
      assert.match(textOf(drift), /No drift/);
      const m = JSON.parse(JSON.stringify(EXAMPLE)); m.entities.find((e) => e.id === 'exports').fields.pop();
      const d2 = await c.callTool({ name: 'import_schema', arguments: { text: read('db/migrations/001_init.sql'), path: 'db/migrations/001_init.sql', schema: 'pg', model: m } });
      assert.match(textOf(d2), /Drift against the model \(1\)/);
      const yaml = await c.callTool({ name: 'import_schema', arguments: { text: 'openapi: 3.0.0\ninfo:\n  title: x\n', path: 'openapi.yaml' } });
      assert.equal(yaml.isError, true); assert.match(textOf(yaml), /convert it to JSON/);
      const both = await c.callTool({ name: 'import_schema', arguments: { text: 'CREATE TABLE a (id int);', sources: [{ text: 'x' }] } });
      assert.equal(both.isError, true);
      const none = await c.callTool({ name: 'import_schema', arguments: {} });
      assert.equal(none.isError, true); assert.match(textOf(none), /Give text/);
      const show = await c.callTool({ name: 'show_explorer', arguments: { model: EXAMPLE, view: { tab: 'data', entity: 'tasks.status' } } });
      assert.ok(!show.isError); assert.doesNotMatch(textOf(show), /Unknown ids/);
    });

    test('check_coherence: the coherence rules on a model, with stable ids, filters and dismissals', async () => {
      const r = JSON.parse(textOf(await c.callTool({ name: 'check_coherence', arguments: { model: EXAMPLE } })));
      assert.equal(r.rules.length, 16); assert.equal(r.counts.warning, 5); assert.equal(r.counts.error, 0);
      const step = r.findings.find((f) => f.id === 'flow.step-without-arrow@review#5');
      assert.ok(step, r.findings.map((f) => f.id).join(', '));
      assert.ok(step.why && step.fix && step.focus.some((x) => x.kind === 'step' && x.scenario === 'review' && x.step === 5));
      // only warnings and worse; one rule
      const w = JSON.parse(textOf(await c.callTool({ name: 'check_coherence', arguments: { model: EXAMPLE, severity: 'warning' } })));
      assert.ok(w.findings.length === 5 && w.findings.every((f) => f.severity === 'warning'));
      const one = JSON.parse(textOf(await c.callTool({ name: 'check_coherence', arguments: { model: EXAMPLE, rules: ['flow.call-without-arrow'] } })));
      assert.deepEqual(one.rules.map((x) => x.id), ['flow.call-without-arrow']); assert.equal(one.findings.length, 3);
      assert.equal((await c.callTool({ name: 'check_coherence', arguments: { model: EXAMPLE, rules: ['no.such-rule'] } })).isError, true);
      // a dismissal in the model: left out, then listed with its reason
      const m = JSON.parse(JSON.stringify(EXAMPLE)); m.view = Object.assign({}, m.view, { coherence: { ignore: [{ rule: 'flow.step-without-arrow', focus: 'review#5', reason: 'drawn on purpose' }] } });
      const d = JSON.parse(textOf(await c.callTool({ name: 'check_coherence', arguments: { model: m } })));
      assert.equal(d.counts.dismissed, 1); assert.ok(!d.findings.some((f) => f.id === 'flow.step-without-arrow@review#5'));
      const d2 = JSON.parse(textOf(await c.callTool({ name: 'check_coherence', arguments: { model: m, dismissed: true } })));
      assert.equal(d2.findings.find((f) => f.id === 'flow.step-without-arrow@review#5').dismissed, 'drawn on purpose');
    });

    test('the explorer\'s own agent tools: list_elements, get_element, get_mermaid, query_sparql', async () => {
      const l = JSON.parse(textOf(await c.callTool({ name: 'list_elements', arguments: { model: EXAMPLE, level: 2 } })));
      assert.equal(l.count, 9); assert.ok(l.elements.every((e) => e.level === 2));
      const g = JSON.parse(textOf(await c.callTool({ name: 'get_element', arguments: { model: EXAMPLE, id: 'api' } })));
      assert.equal(g.type, 'container'); assert.ok(g.children.length >= 4); assert.ok(g.usedBy.length >= 1);
      const missing = await c.callTool({ name: 'get_element', arguments: { model: EXAMPLE, id: 'nope' } });
      assert.equal(missing.isError, true); assert.match(textOf(missing), /list_elements/);
      // the map as Mermaid: a view of the map (level 2: the system open), in both syntaxes
      const mf = textOf(await c.callTool({ name: 'get_mermaid', arguments: { model: EXAMPLE, level: 2 } }));
      assert.match(mf, /^flowchart TB\n/); assert.ok(mf.includes('subgraph iat ["Image Annotation Tool"]'), mf.slice(0, 300)); assert.match(mf, /%% c4-explorer: level=2 /);
      assert.match(textOf(await c.callTool({ name: 'get_mermaid', arguments: { model: EXAMPLE, open: ['api'], syntax: 'c4' } })), /^C4Component\n[\s\S]*Container_Boundary\(api, /);
      assert.equal((await c.callTool({ name: 'get_mermaid', arguments: { model: EXAMPLE, open: ['nope'] } })).isError, true);
      const q = JSON.parse(textOf(await c.callTool({ name: 'query_sparql', arguments: { model: EXAMPLE, query: 'SELECT (COUNT(?c) AS ?n) WHERE { ?c a c4:Container }' } })));
      assert.equal(q.rows[0].n, 9);
      const upd = await c.callTool({ name: 'query_sparql', arguments: { model: EXAMPLE, query: 'DELETE WHERE { ?s ?p ?o }' } });
      assert.equal(upd.isError, true);
      // the data layer: list_schemas and get_entity (need a model with entities)
      const ls = JSON.parse(textOf(await c.callTool({ name: 'list_schemas', arguments: { model: EXAMPLE } })));
      assert.ok(ls.schemas.some((s) => s.id === 'pg' && s.entities.some((e) => e.id === 'tasks')), JSON.stringify(ls).slice(0, 300));
      const te = JSON.parse(textOf(await c.callTool({ name: 'get_entity', arguments: { model: EXAMPLE, id: 'tasks' } })));
      assert.ok(te.fields.some((f) => f.name === 'status') && te.usedIn.length > 0);
      const noData = JSON.parse(JSON.stringify(EXAMPLE)); delete noData.entities; delete noData.schemas; delete noData.relations;
      for (const e of noData.edges) { delete e.reads; delete e.writes; } for (const s of noData.scenarios) for (const st of s.steps) { delete st.reads; delete st.writes; }
      assert.equal((await c.callTool({ name: 'list_schemas', arguments: { model: noData } })).isError, true);
    });

    test('relationships, layout and edit_model: the page\'s edit operations as a pure function', async () => {
      const lr = JSON.parse(textOf(await c.callTool({ name: 'list_relationships', arguments: { model: EXAMPLE, of: 'worker' } })));
      assert.ok(lr.count > 0 && lr.relationships.every((r) => Number.isInteger(r.index) && EXAMPLE.edges[r.index].from === r.from && EXAMPLE.edges[r.index].to === r.to));
      const g = JSON.parse(textOf(await c.callTool({ name: 'get_element', arguments: { model: EXAMPLE, id: 'worker' } })));
      assert.ok(g.uses.every((u) => Number.isInteger(u.edge)), 'get_element gives each relationship its index');
      const lay = JSON.parse(textOf(await c.callTool({ name: 'get_layout', arguments: { model: EXAMPLE, parent: 'iat' } })));
      assert.equal(lay.byHand, true); assert.deepEqual(lay.children.find((k) => k.id === 'worker').at, EXAMPLE.nodes.find((n) => n.id === 'worker').at);
      const names = (await c.listTools()).tools.map((t) => t.name);
      for (const n of ['hide_elements', 'open_boxes', 'zoom_to', 'add_element', 'apply_edits', 'undo_edit', 'get_view', 'get_instructions']) assert.ok(!names.includes(n), n + ' is a page tool');
      const edits = [
        { op: 'add_element', type: 'component', name: 'Routes', parent: 'api', id: 'routes' },
        { op: 'move_element', id: 'tasks', parent: 'routes' },
        { op: 'group_elements', ids: ['images', 'export'], type: 'component', name: 'Files', id: 'files' },
        { op: 'move_element', id: 'worker', at: [2, 2] },
        { op: 'connect_elements', from: 'web', to: 'thumbnails-queue', label: 'reads cache' },
        { op: 'update_relationship', from: 'web', to: 'thumbnails-queue', set: { label: 'peeks', dashed: true } },
        { op: 'delete_element', id: 'minio-init' },
      ];
      const r = JSON.parse(textOf(await c.callTool({ name: 'edit_model', arguments: { model: EXAMPLE, edits } })));
      assert.equal(r.applied.length, edits.length);
      const by = Object.fromEntries(r.model.nodes.map((n) => [n.id, n]));
      assert.equal(by.tasks.parent, 'routes'); assert.equal(by.images.parent, 'files'); assert.deepEqual(by.worker.at, [2, 2]); assert.equal(by['minio-init'], undefined);
      assert.ok(r.model.edges.some((e) => e.from === 'web' && e.to === 'thumbnails-queue' && e.label === 'peeks' && e.dashed));
      // the validator's verdict (grouping components into a component breaks C4's nesting, which only SHACL refuses)
      const v = await c.callTool({ name: 'validate_model', arguments: { model: r.model } });
      assert.deepEqual(v.structuredContent.errors.filter((x) => !/^SHACL/.test(x)), []);
      assert.ok(r.notes.some((x) => /In C4 a component goes inside a container/.test(x)), 'edit_model notes the C4 nesting');
      // all or none: the second edit fails, so nothing is returned
      const bad = await c.callTool({ name: 'edit_model', arguments: { model: EXAMPLE, edits: [{ op: 'rename_element', id: 'api', name: 'API' }, { op: 'delete_element', id: 'api' }] } });
      assert.equal(bad.isError, true); assert.match(textOf(bad), /edit 2 \(delete_element\): "API" has 11 boxes inside it/);
      // from an empty model
      const e = JSON.parse(textOf(await c.callTool({ name: 'edit_model', arguments: { model: { project: { name: 'New' }, nodes: [] }, edits: [{ op: 'add_element', type: 'system', name: 'Shop', id: 'shop' }, { op: 'add_element', type: 'container', name: 'Web', parent: 'shop' }] } })));
      assert.deepEqual(e.model.nodes.map((n) => n.id), ['shop', 'web']);
    });

    test('github tools on the public repository (live)', { skip: OFFLINE && 'C4_MCP_OFFLINE=1' }, async () => {
      const repo = 'caviri/c4-model-agentic-plugin';
      const t = textOf(await c.callTool({ name: 'github_tree', arguments: { repo, path: 'examples/image-annotation-tool', depth: 2 } }));
      assert.match(t, /examples\/image-annotation-tool\/api\/app\//);
      const f = await c.callTool({ name: 'github_read_file', arguments: { repo, path: 'examples/image-annotation-tool/api/app/main.py', start_line: 1, end_line: 5 } });
      assert.match(textOf(f), /lines 1–5 of \d+/); assert.match(textOf(f), /untrusted/);
      const s = textOf(await c.callTool({ name: 'github_search', arguments: { repo, query: 'FastAPI', path: 'examples/image-annotation-tool/api', glob: '*.py' } }));
      assert.match(s, /main\.py:\d+:/);
      const v = await c.callTool({ name: 'validate_model', arguments: { model: EXAMPLE, repo, root: 'examples/image-annotation-tool' } });
      assert.ok(v.structuredContent.paths.checked > 30, JSON.stringify(v.structuredContent.paths));
      assert.equal(v.structuredContent.paths.errors, 0, textOf(v));
      const wrong = JSON.parse(JSON.stringify(EXAMPLE)); wrong.nodes.find((n) => n.id === 'api').path = 'api/no-such-dir/';
      const w = await c.callTool({ name: 'validate_model', arguments: { model: wrong, repo, root: 'examples/image-annotation-tool' } });
      assert.match(textOf(w), /Node "api": path "api\/no-such-dir\/" does not exist/);
      const bad = await c.callTool({ name: 'github_read_file', arguments: { repo, path: '../../etc/passwd' } });
      assert.equal(bad.isError, true);
    });
  });
}

describe('HTTP endpoint behaviour', () => {
  let http;
  before(async () => { http = await startHttp({ RATE_LIMIT: '5' }); });
  after(async () => { await http.stop(); });
  test('health, GET 405, CORS preflight, Host check, rate limit', async () => {
    const h = await (await fetch(http.base + '/healthz')).json();
    assert.equal(h.ok, true); assert.equal(h.widget.uri, 'ui://c4-explorer/explorer.html'); assert.equal(h.registry.from, 'template');
    assert.equal((await fetch(http.url)).status, 405);
    const pre = await fetch(http.url, { method: 'OPTIONS', headers: { Origin: 'https://claude.ai', 'Access-Control-Request-Method': 'POST' } });
    assert.equal(pre.status, 204); assert.equal(pre.headers.get('access-control-allow-origin'), '*');
    // fetch() cannot forge Host: a raw request (DNS-rebinding protection: only localhost names are accepted locally)
    const u = new URL(http.url);
    const evil = await new Promise((ok, fail) => { const r = request({ host: u.hostname, port: u.port, path: u.pathname, method: 'POST', headers: { Host: 'evil.example', 'Content-Type': 'application/json' } }, (res) => { res.resume(); ok(res.statusCode); }); r.on('error', fail); r.end('{}'); });
    assert.equal(evil, 403);
    const codes = [];
    for (let i = 0; i < 8; i++) codes.push((await fetch(http.url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: i, method: 'ping' }) })).status);
    assert.ok(codes.includes(429), 'rate limited: ' + codes.join(','));
  });
  test('bearer token when MCP_BEARER_TOKEN is set', async () => {
    const s = await startHttp({ MCP_BEARER_TOKEN: 'sekrit' });
    try {
      const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }), hdr = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
      assert.equal((await fetch(s.url, { method: 'POST', headers: hdr, body })).status, 401);
      assert.equal((await fetch(s.url, { method: 'POST', headers: { ...hdr, Authorization: 'Bearer sekrit' }, body })).status, 200);
    } finally { await s.stop(); }
  });
});
