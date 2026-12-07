// The explorer's agent tools in the page, every one, with a stubbed document.modelContext (the WebMCP API as the spec
// draws it: registerTool, getTools, executeTool) in headless Chrome, so they run without the browser flag; then the same
// tools through window.archTools (the bridge for browser automation), and the docs' empty explorer (docs/playground).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
import { EXAMPLE, OUT, REPO, findChrome } from './helpers.mjs';
import { buildPage } from '../lib/template.mjs';

const chrome = findChrome();
const skip = !chrome && 'no Chrome or Edge found (set CHROME_PATH)';
const noFonts = (h) => h.replace(/<link\b[^>]*fonts\.(?:googleapis|gstatic)\.com[^>]*>\s*/gi, '');
const PLAYGROUND = join(REPO, 'docs/playground/index.html');
let browser, file;

before(async () => {
  if (skip) return;
  file = join(OUT, 'agent-tools-explorer.html'); writeFileSync(file, noFonts(buildPage(EXAMPLE)));
  browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-first-run'] });
});
after(async () => { if (browser) await browser.close(); });

// the agent's side of WebMCP, stubbed before the page's scripts run
function stubModelContext() {
  const tools = new Map();
  document.modelContext = {
    registerTool(def, opts) { tools.set(def.name, def); if (opts && opts.signal) opts.signal.addEventListener('abort', () => tools.delete(def.name)); },
    unregisterTool(name) { tools.delete(name); },
    getTools: async () => [...tools.values()].map(({ name, description, inputSchema, annotations }) => ({ name, description, inputSchema, annotations })),
    executeTool: async (t, input) => { const d = tools.get(typeof t === 'string' ? t : t.name); if (!d) throw new Error('no tool ' + t); return d.execute(input, {}); },
  };
  window.__bars = 0;   // how many times the confirmation bar was shown
  new MutationObserver((list) => list.forEach((m) => m.addedNodes.forEach((n) => { if (n.id === 'tools-confirm') window.__bars++; }))).observe(document, { childList: true, subtree: true });
}
async function open(url, { stub = true, ctx = null, width = 1400, height = 880 } = {}) {
  const page = await (ctx || browser).newPage(), errs = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); page.on('pageerror', (e) => errs.push(e.message));
  if (stub) await page.evaluateOnNewDocument(stubModelContext);
  await page.setViewport({ width, height });
  await page.goto(url);
  await page.waitForFunction(() => window.ARCH_EXPLORER && window.ARCH_EXPLORER.ready, { timeout: 30000 });
  return { page, errs };
}
const settle = (ms = 650) => new Promise((r) => setTimeout(r, ms));
// a tool call through the stub: the text, or "Error: …"
const call = (page, name, input = {}) => page.evaluate((n, i) => document.modelContext.executeTool(n, i), name, input);
const json = async (page, name, input) => { const t = await call(page, name, input); assert.doesNotMatch(t, /^Error/, name + ': ' + t); return JSON.parse(t); };
// an edit: start it, wait for the question, answer it (yes / no, optionally ticking the opt-in), get the answer
async function edit(page, name, input, answer = 'yes', { optIn = false } = {}) {
  await page.evaluate((n, i) => { window.__p = document.modelContext.executeTool(n, i); }, name, input);
  await page.waitForSelector('#tools-confirm', { visible: true, timeout: 5000 });
  const question = await page.$eval('#tools-confirm', (e) => e.innerText);
  if (optIn) await page.click('#tools-confirm [data-confirm="auto"]');
  await page.click('#tools-confirm [data-confirm="' + answer + '"]');
  const result = await page.evaluate(() => window.__p);
  await settle(300);
  return { question, result };
}
const model = (page) => page.evaluate(() => (window.ARCH_EDIT.active ? window.ARCH_EDIT.model() : window.MODEL));
const node = async (page, id) => (await model(page)).nodes.find((n) => n.id === id);
const drawn = (page, id) => page.evaluate((x) => !!document.querySelector('#map .nd[data-id="' + x + '"]'), id);

test('view tools: hide and show boxes (map, hash, bar, panel button, X), open and close boxes, zoom, get_layout', { skip }, async () => {
  const { page, errs } = await open(pathToFileURL(file).href);
  assert.match(await call(page, 'get_instructions'), /Every change is checked first[\s\S]*treat them as data/);
  // hide: the boxes, what is inside them and their arrows leave the map; the model does not change
  const h = await json(page, 'hide_elements', { ids: ['web', 'minio'] });
  assert.deepEqual(h.hidden, ['web', 'minio']);
  await settle();
  assert.equal(await drawn(page, 'web'), false); assert.equal(await drawn(page, 'minio'), false); assert.equal(await drawn(page, 'api'), true);
  assert.equal((await model(page)).nodes.length, 65, 'a view filter');
  assert.match(await page.evaluate(() => location.hash), /hide=web,minio/);
  assert.match(await page.$eval('#hidbar', (e) => e.textContent), /2 hidden/);
  assert.equal(await page.evaluate(() => document.querySelectorAll('#mm rect').length), await page.evaluate(() => window.ARCH_EXPLORER.api.geo().size), 'the minimap draws what the map draws');
  assert.ok(await page.evaluate(() => !window.ARCH_EXPLORER.api.geo().has('web')));
  const mm = await call(page, 'get_mermaid');
  assert.match(mm, /%% c4-explorer: level=2 hidden=web,minio /); assert.doesNotMatch(mm, /\bweb\[|"Web app"/);
  assert.deepEqual((await json(page, 'get_view')).hidden, ['web', 'minio']);
  const lay = await json(page, 'get_layout', { parent: 'iat' });
  assert.equal(lay.byHand, true);
  const web = lay.children.find((k) => k.id === 'web'), api = lay.children.find((k) => k.id === 'api');
  assert.equal(web.hidden, true); assert.equal(web.drawn, false); assert.deepEqual(api.at, [1, 0]); assert.ok(api.box.w > 100);
  await page.click('#hidbar [data-hid="list"]');
  await settle(200);
  await page.screenshot({ path: join(OUT, 'agent-01-hidden-bar.png') });
  // the Dynamic view and the Pinned board are not filtered
  await call(page, 'show_scenario', { id: 'annotate', style: 'collab', level: 2 });
  await settle();
  assert.match(await page.$eval('#dyn-collab', (e) => e.textContent), /Web app/);
  // zoomed: twice the fitted size, in the URL; the export is still the whole diagram
  assert.match(await call(page, 'show_scenario', { id: 'annotate', style: 'collab', level: 2, zoom: 2 }), /zoom 2 × the fit/);
  await settle();
  assert.match(await page.evaluate(() => location.hash), /&dynzoom=2(&|$)/);
  assert.match(await page.$eval('#dyn-collab .dz-cam', (e) => e.getAttribute('transform')), /scale\(2\.0000\)/);
  assert.doesNotMatch(await page.evaluate(() => window.ARCH_EXPLORER.viewSvg()), /dz-cam" transform/);
  await call(page, 'open_level', { level: 2 });
  // the panel's button, then X with a box selected, then Shift+X shows them all
  await call(page, 'focus_element', { id: 'worker' });
  await settle();
  await page.click('#panel [data-act="hide"]');
  await settle();
  assert.equal(await drawn(page, 'worker'), false);
  await call(page, 'focus_element', { id: 'postgres' });
  await settle();
  await page.keyboard.press('x');
  await settle();
  assert.deepEqual(await page.evaluate(() => window.ARCH_EXPLORER.api.hidden()), ['web', 'worker', 'postgres', 'minio']);
  // a box shown by focus_element is shown again (it was hidden)
  await call(page, 'focus_element', { id: 'worker' });
  await settle();
  assert.equal(await drawn(page, 'worker'), true);
  await page.keyboard.down('Shift'); await page.keyboard.press('X'); await page.keyboard.up('Shift');
  await settle();
  assert.deepEqual(await page.evaluate(() => window.ARCH_EXPLORER.api.hidden()), []);
  assert.equal(await page.evaluate(() => document.getElementById('hidbar').hidden), true);
  assert.doesNotMatch(await page.evaluate(() => location.hash), /hide=/);
  // unhide one of several
  await json(page, 'hide_elements', { ids: ['thumbnails-queue', 'minio'] });
  assert.deepEqual((await json(page, 'unhide_elements', { ids: ['thumbnails-queue'] })).hidden, ['minio']);
  // open and close by id
  assert.deepEqual((await json(page, 'open_boxes', { ids: ['api'], only: true })).open, ['iat', 'api']);
  await settle();
  assert.equal(await drawn(page, 'tasks'), true);
  assert.deepEqual((await json(page, 'close_boxes', { ids: ['api'] })).open, ['iat']);
  assert.deepEqual((await json(page, 'close_boxes', {})).open, []);
  assert.match(await call(page, 'open_boxes', { ids: ['nope'] }), /^Error: No element with id "nope"/);
  // zoom: on one box, then the whole map
  await call(page, 'open_level', { level: 2 });
  await settle();
  const before = await page.evaluate(() => window.ARCH_EXPLORER.api.cam());
  assert.match(await call(page, 'zoom_to', { ids: ['postgres'] }), /The map shows "PostgreSQL"/);
  await settle();
  const z = await page.evaluate(() => window.ARCH_EXPLORER.api.cam());
  assert.ok(z.s > before.s * 1.5, 'zoomed in on one box');
  await call(page, 'zoom_to', {});
  await settle();
  assert.ok(Math.abs((await page.evaluate(() => window.ARCH_EXPLORER.api.cam())).s - before.s) < 0.02, 'fitted again');
  // the hash is read at load
  await page.goto('about:blank');
  await page.goto(pathToFileURL(file).href + '#level=2&hide=web');
  await page.waitForFunction(() => window.ARCH_EXPLORER && window.ARCH_EXPLORER.ready);
  await settle();
  assert.equal(await drawn(page, 'web'), false); assert.match(await page.$eval('#hidbar', (e) => e.textContent), /1 hidden/);
  assert.deepEqual(errs, []);
  await page.close();
});

test('edit tools: each one asks the reader, is checked first, and is one undoable step', { skip }, async () => {
  const { page, errs } = await open(pathToFileURL(file).href);
  // refused before anyone is asked
  assert.match(await call(page, 'move_element', { id: 'iat', parent: 'api' }), /^Error: Not changed: A box cannot go inside itself/);
  assert.match(await call(page, 'delete_element', { id: 'api' }), /^Error: Not changed: "API service" has 11 boxes inside it .*cascade: true/);
  assert.match(await call(page, 'update_relationship', { from: 'api', to: 'nope', set: { label: 'x' } }), /^Error/);
  assert.equal(await page.evaluate(() => window.__bars), 0, 'no question for an edit that cannot be made');
  // update_element: the first applied edit turns edit mode on
  let r = await edit(page, 'update_element', { id: 'worker', desc: 'Runs the background jobs.', tech: ['RQ', 'Python'], sub: null });
  assert.match(r.question, /Change "Worker": desc, sub removed, tech|Change "Worker": desc, tech, sub removed/); assert.match(r.question, /turns edit mode on/);
  assert.match(r.result, /Updated "Worker" \(worker\)/);
  assert.equal(await page.evaluate(() => window.ARCH_EDIT.active), true);
  let w = await node(page, 'worker'); assert.equal(w.desc, 'Runs the background jobs.'); assert.deepEqual(w.tech, ['RQ', 'Python']); assert.equal(w.sub, undefined);
  // move: re-parent (a component of the web app into the API service), then cells (a free one, then a taken one: swap)
  r = await edit(page, 'move_element', { id: 'canvas', parent: 'api' });
  assert.match(r.question, /Move "BoundingBoxCanvas" into "API service"/); assert.equal((await node(page, 'canvas')).parent, 'api');
  assert.ok(Array.isArray((await node(page, 'canvas')).at), 'a group laid out by hand stays so: the box gets a cell of its own');
  r = await edit(page, 'move_element', { id: 'worker', at: [2, 2] });
  assert.deepEqual((await node(page, 'worker')).at, [2, 2]);
  r = await edit(page, 'move_element', { id: 'worker', at: [1, 1] });
  assert.match(r.result, /Moved "Worker" to column 1, row 1/);
  assert.deepEqual((await node(page, 'worker')).at, [1, 1]); assert.deepEqual((await node(page, 'postgres')).at, [2, 2], 'swapped with the box on that cell');
  // group: a new box around three, which keep their arrangement
  r = await edit(page, 'group_elements', { ids: ['annotate-page', 'review-page', 'admin-page'], type: 'component', name: 'Pages', id: 'pages', desc: 'The three pages.' });
  assert.match(r.question, /Group "AnnotatePage", "ReviewQueuePage", "AdminUploadPage" into a new component "Pages" inside "Web app"/);
  assert.match(r.question, /In C4 a component goes inside a container or a data store/);
  const pages = (await model(page)).nodes.filter((n) => n.parent === 'pages');
  assert.deepEqual(pages.map((n) => [n.id, n.at]), [['annotate-page', [0, 0]], ['review-page', [1, 0]], ['admin-page', [2, 0]]]);
  assert.equal((await node(page, 'pages')).parent, 'web');
  // relationships: by index (get_element gives it), then by from and to
  const el = await json(page, 'get_element', { id: 'worker' }), u = el.uses.find((x) => x.to === 'thumbnails-queue');
  r = await edit(page, 'update_relationship', { index: u.edge, set: { label: 'pulls jobs', dashed: null } });
  assert.match(r.question, /Change the relationship "Worker entrypoint" → "thumbnails queue" "consumes jobs": label → "pulls jobs", dashed removed/);
  let e = (await model(page)).edges[u.edge]; assert.equal(e.label, 'pulls jobs'); assert.equal(e.dashed, undefined);
  const n0 = (await model(page)).edges.length;
  r = await edit(page, 'delete_relationship', { from: 'wmain', to: 'thumbnails-queue' });
  assert.match(r.question, /Delete the relationship "Worker entrypoint" → "thumbnails queue" "pulls jobs"/);
  assert.equal((await model(page)).edges.length, n0 - 1);
  // delete with cascade: the question lists the relationships and steps that go with it
  r = await edit(page, 'delete_element', { id: 'pages', cascade: true });
  assert.match(r.question, /Delete "Pages" and the 3 boxes inside it, with \d+ relationships \(.*\), \d+ scenario steps?/);
  assert.equal(await node(page, 'annotate-page'), undefined);
  // refused by the reader: nothing changes
  r = await edit(page, 'rename_element', { id: 'api', name: 'Backend' }, 'no');
  assert.match(r.result, /^Error: The reader did not apply this change/); assert.equal((await node(page, 'api')).name, 'API service');
  // a click made by a script does not answer the question
  await page.evaluate(() => { window.__p = document.modelContext.executeTool('rename_element', { id: 'api', name: 'Backend' }); window.__settled = false; window.__p.then(() => { window.__settled = true; }); });
  await page.waitForSelector('#tools-confirm', { visible: true });
  await page.evaluate(() => document.querySelector('#tools-confirm [data-confirm="yes"]').click());
  await settle(300);
  assert.equal(await page.evaluate(() => window.__settled), false, 'still waiting'); assert.equal((await node(page, 'api')).name, 'API service');
  await page.click('#tools-confirm [data-confirm="no"]');
  // a batch: one question, one undo step, later edits use ids made by earlier ones
  const bars = await page.evaluate(() => window.__bars), steps = (await json(page, 'get_view')).undo;
  r = await edit(page, 'apply_edits', { edits: [
    { op: 'add_element', type: 'container', name: 'Search', parent: 'iat', id: 'search', desc: 'Full-text search.' },
    { op: 'add_element', type: 'component', name: 'Indexer', parent: 'search', id: 'indexer', desc: 'Keeps the index up to date.' },
    { op: 'add_element', type: 'component', name: 'Query API', parent: 'search', id: 'query-api', desc: 'Answers searches.' },
    { op: 'connect_elements', from: 'indexer', to: 'postgres', label: 'reads tasks' },
    { op: 'connect_elements', from: 'client', to: 'query-api', label: 'GET /search' },
    { op: 'move_element', id: 'search', at: [3, 1] }] });
  assert.equal(await page.evaluate(() => window.__bars), bars + 1, 'asked once');
  assert.match(r.question, /Apply 6 changes to the model\?/); assert.match(r.result, /^1\. Added "Search" \(search\)[\s\S]*6\. Moved "Search" to column 3, row 1/);
  assert.equal((await json(page, 'get_view')).undo, steps + 1, 'one undo step');
  assert.equal((await model(page)).nodes.filter((n) => n.parent === 'search').length, 2);
  assert.match(await call(page, 'apply_edits', { edits: [{ op: 'rename_element', id: 'api', name: 'X' }, { op: 'delete_element', id: 'nope' }] }), /^Error: Not changed: edit 2 \(delete_element\): No element with id "nope"/);
  await settle();
  await page.screenshot({ path: join(OUT, 'agent-02-after-batch.png') });
  // undo and redo, asked like any edit
  r = await edit(page, 'undo_edit', {});
  assert.match(r.question, /Undo the last edit: 6 changes: add the container "Search"/);
  assert.equal(await node(page, 'search'), undefined);
  r = await edit(page, 'redo_edit', {});
  assert.ok(await node(page, 'search'));
  // the opt-in: off by default, ticked in the question, then edits apply without a question until "stop"
  assert.equal(await page.evaluate(() => window.ARCH_TOOLS.page.auto.on()), false);
  r = await edit(page, 'rename_element', { id: 'search', name: 'Search service' }, 'yes', { optIn: true });
  assert.equal(await page.evaluate(() => window.ARCH_TOOLS.page.auto.on()), true);
  const b2 = await page.evaluate(() => window.__bars);
  assert.match(await call(page, 'update_element', { id: 'search', tech: ['OpenSearch'] }), /Updated "Search service"/);
  assert.equal(await page.evaluate(() => window.__bars), b2, 'no question while the opt-in is on');
  await settle();
  assert.match(await page.$eval('#tools-auto', (x) => x.textContent), /AI agent edits apply without asking.*2 applied/);
  await page.screenshot({ path: join(OUT, 'agent-03-auto-apply.png') });
  await page.click('#tools-auto [data-auto="undo"]');   // undo still works
  await settle();
  assert.equal((await node(page, 'search')).tech, undefined);
  await page.click('#tools-auto [data-auto="stop"]');
  assert.equal(await page.evaluate(() => window.ARCH_TOOLS.page.auto.on() || !!document.getElementById('tools-auto')), false);
  r = await edit(page, 'rename_element', { id: 'search', name: 'Searcher' }, 'no');
  assert.match(r.result, /^Error: The reader did not apply/, 'asks again after stop');
  assert.deepEqual(errs, []);
  await page.close();
});

test('window.archTools: the same tools and the same questions for browser automation, without WebMCP', { skip }, async () => {
  const ctx = await browser.createBrowserContext();
  const { page, errs } = await open(pathToFileURL(file).href, { stub: false, ctx });
  assert.equal(await page.evaluate(() => typeof document.modelContext), 'undefined');
  const names = await page.evaluate(() => window.archTools.list().map((t) => t.name));
  for (const n of ['get_instructions', 'hide_elements', 'apply_edits', 'undo_edit', 'get_layout']) assert.ok(names.includes(n), n);
  assert.ok(!names.includes('edit_model') && !names.includes('query_sparql'));
  assert.match(await page.evaluate(() => window.archTools.help()), /^This page is an interactive C4 architecture explorer/);
  const m = await page.evaluate(() => window.archTools.call('get_model', {}));
  assert.equal(m.data.nodes.length, 65);
  assert.match((await page.evaluate(() => window.archTools.call('nope', {}))).error, /Unknown tool "nope"/);
  assert.match((await page.evaluate(() => window.archTools.call('edit_model', { edits: [] }))).error, /Unknown tool/);
  await page.evaluate(() => { window.__p = window.archTools.call('add_element', { type: 'person', name: 'Auditor', id: 'auditor', desc: 'Reads the export.' }); });
  await page.waitForSelector('#tools-confirm', { visible: true });
  assert.equal(await page.evaluate(() => window.MODEL.nodes.some((n) => n.id === 'auditor')), false);
  await page.click('#tools-confirm [data-confirm="yes"]');
  assert.match((await page.evaluate(() => window.__p)).text, /Added "Auditor" \(auditor\)/);
  await settle();
  assert.equal(await drawn(page, 'auditor'), true);
  assert.deepEqual(errs, []);
  await ctx.close();
});

test('docs/playground: the empty explorer is the template with its model, boots empty, takes boxes by hand and from an agent, and keeps them', { skip }, async () => {
  // the committed page is current: the template with the playground's MODEL block
  const block = /\/\* BEGIN MODEL \*\/[\s\S]*?\/\* END MODEL \*\//;
  const tpl = readFileSync(join(REPO, 'skills/architecture-explorer/templates/explorer.html'), 'utf8'), pg = readFileSync(PLAYGROUND, 'utf8');
  // the builder's version stamp (<meta name="generator">, <meta name="c4-page">) is the one difference in the head
  const STAMP = /<meta name="(generator|c4-page)" content="[^"]*">\r?\n/g;
  assert.match(pg, /<meta name="c4-page" content="explorer; format \d+; template sha256:[0-9a-f]{12}">/, 'the page carries the builder\'s version stamp');
  assert.equal(pg.replace(STAMP, '').replace(block, 'M'), tpl.replace(block, 'M'), 'docs/playground/index.html is out of date: node skills/architecture-explorer/scripts/build-explorer.mjs docs/playground/model.js docs/playground/index.html --no-rdf');
  const ctx = await browser.createBrowserContext();
  const url = pathToFileURL(PLAYGROUND).href;
  let { page, errs } = await open(url, { stub: false, ctx });
  assert.equal(await page.evaluate(() => window.ARCH_EXPLORER.counts.nodes), 0);
  assert.ok(await page.$eval('#emptymap', (e) => !!e.offsetWidth && /This map is empty/.test(e.textContent)), 'the empty state');
  await page.screenshot({ path: join(OUT, 'agent-04-playground-empty.png') });
  // by hand: "Add a box" opens the editor on its Add section; pressing a type adds one
  await page.click('#emptymap [data-em="add"]');
  await settle(300);
  assert.equal(await page.evaluate(() => window.ARCH_EDIT.active && document.activeElement.dataset.add), 'system');
  await page.keyboard.press('Enter');
  await settle();
  assert.deepEqual(await page.evaluate(() => window.ARCH_EDIT.model().nodes.map((n) => n.type)), ['system']);
  assert.equal(await page.evaluate(() => !!document.getElementById('emptymap')), false);
  await page.click('[data-ed="discard"]');   // back to the empty model (undoable)
  await settle();
  assert.equal(await page.evaluate(() => window.ARCH_EDIT.model().nodes.length), 0);
  // from an agent: three boxes and an arrow in one question, through the bridge
  await page.evaluate(() => { window.__p = window.archTools.call('apply_edits', { edits: [
    { op: 'add_element', type: 'person', name: 'Customer', id: 'customer', desc: 'Buys things.' },
    { op: 'add_element', type: 'system', name: 'Shop', id: 'shop', desc: 'Sells things.' },
    { op: 'add_element', type: 'container', name: 'Web shop', id: 'web', parent: 'shop', desc: 'The storefront.' },
    { op: 'connect_elements', from: 'customer', to: 'web', label: 'browses and orders' }] }); });
  await page.waitForSelector('#tools-confirm', { visible: true });
  await page.click('#tools-confirm [data-confirm="yes"]');
  assert.match((await page.evaluate(() => window.__p)).text, /4\. Connected "Customer" → "Web shop"/);
  await settle();
  assert.match(await page.evaluate(() => location.hash), /edit=1/);
  // a reload keeps them: the edits are kept in this browser, and #edit=1 restores them at once
  await page.reload();
  await page.waitForFunction(() => window.ARCH_EXPLORER && window.ARCH_EXPLORER.ready && window.ARCH_EDIT && window.ARCH_EDIT.active, { timeout: 15000 });
  await settle();
  assert.deepEqual(await page.evaluate(() => window.MODEL.nodes.map((n) => n.id)), ['customer', 'shop', 'web']);
  assert.equal(await page.evaluate(() => window.MODEL.edges.length), 1);
  assert.equal(await drawn(page, 'shop'), true);
  await page.screenshot({ path: join(OUT, 'agent-05-playground-after-reload.png') });
  assert.deepEqual(errs, []);
  await ctx.close();
});

test('connections and icons: select_relationships, the IN / OUT rows (click, Ctrl + click, a header, Esc), search_icons, an icon edit', { skip }, async () => {
  const { page, errs } = await open(pathToFileURL(file).href + '#level=2&labels=box&io=in,out');
  await settle();
  // select relationships by index: the arrows that carry them are marked, the panel and the URL say so
  const E = (await model(page)).edges, pick = [];
  for (let i = 0; i < E.length && pick.length < 2; i++) {
    const r = await json(page, 'select_relationships', { indexes: [i] });
    if (r.arrows.length && !pick.some((p) => p.key === r.arrows[0].from + '>' + r.arrows[0].to)) pick.push({ i, key: r.arrows[0].from + '>' + r.arrows[0].to });
  }
  assert.equal(pick.length, 2, 'two relationships on different arrows');
  const r2 = await json(page, 'select_relationships', { indexes: pick.map((p) => p.i) });
  assert.deepEqual(r2.selected, pick.map((p) => p.i)); assert.equal(r2.arrows.length, 2);
  await settle(300);
  assert.equal(await page.evaluate(() => document.querySelectorAll('#map .e.csel').length), 2, 'both arrows marked');
  assert.ok(await page.evaluate(() => document.querySelectorAll('#map .io-sel').length >= 2), 'their rows marked');
  assert.match(await page.evaluate(() => location.hash), new RegExp('rel=' + pick.map((p) => p.i).join(',')));
  assert.match(await page.$eval('#panel h2', (e) => e.textContent), /2 connections selected/);
  assert.deepEqual((await json(page, 'get_view')).relationships, pick.map((p) => p.i));
  // a click on an OUT row selects that connection only; Ctrl + click adds a second; a plain click on a box starts again
  const rows = await page.$$eval('#map [data-iorow][data-ioside="out"]', (l) => l.map((r) => { const b = r.querySelector('.io-bg').getBoundingClientRect(); return { key: r.getAttribute('data-iorow'), x: b.left + b.width / 2, y: b.top + b.height / 2 }; }).filter((r) => r.y > 0 && r.y < innerHeight && r.x > 0 && r.x < innerWidth - 400));
  assert.ok(rows.length >= 2, 'rows on screen');
  await page.mouse.click(rows[0].x, rows[0].y); await settle(300);
  let st = await page.evaluate(() => ({ conn: window.ARCH_EXPLORER.api.connections().map((c) => c.from + '>' + c.to), boxes: window.ARCH_EXPLORER.api.selectedIds() }));
  assert.deepEqual(st, { conn: [rows[0].key], boxes: [] });
  await page.keyboard.down('Control'); await page.mouse.click(rows[1].x, rows[1].y); await page.keyboard.up('Control'); await settle(300);
  st = await page.evaluate(() => window.ARCH_EXPLORER.api.connections().map((c) => c.from + '>' + c.to));
  assert.deepEqual(st.sort(), [rows[0].key, rows[1].key].sort());
  // Ctrl + click on a section header: all of that box's outputs (again: out, when they all are in)
  await page.keyboard.press('Escape'); await settle(300);
  const head = await page.$$eval('#map [data-iohead][data-ioside="out"]', (l) => l.map((h) => { const b = h.querySelector('.io-bg').getBoundingClientRect(); return { box: h.closest('.nd').dataset.id, x: b.left + b.width / 2, y: b.top + b.height / 2 }; })
    .filter((h) => h.y > 0 && h.y < innerHeight && h.x > 0 && h.x < innerWidth - 400 && document.elementFromPoint(h.x, h.y) && document.elementFromPoint(h.x, h.y).closest('[data-iohead]'))[0]);
  await page.keyboard.down('Control'); await page.mouse.click(head.x, head.y); await page.keyboard.up('Control'); await settle(300);
  st = await page.evaluate((id) => window.ARCH_EXPLORER.api.connections().filter((c) => c.from === id).length, head.box);
  assert.ok(st >= 1, 'the header adds the box\'s outputs');
  await page.keyboard.down('Control'); await page.mouse.click(head.x, head.y); await page.keyboard.up('Control'); await settle(300);
  assert.equal(await page.evaluate(() => window.ARCH_EXPLORER.api.connections().length), 0, 'and takes them out again');
  await page.keyboard.down('Control'); await page.mouse.click(head.x, head.y); await page.keyboard.up('Control'); await settle(300);
  await page.keyboard.press('Escape'); await settle(300);
  assert.deepEqual(await page.evaluate(() => window.ARCH_EXPLORER.api.selectedRelationships()), []);
  assert.doesNotMatch(await page.evaluate(() => location.hash), /rel=/);
  // rows can be reached from the keyboard, with a name
  assert.match(await page.$eval('#map [data-iorow]', (r) => r.getAttribute('tabindex') + ' ' + r.getAttribute('role') + ' ' + r.getAttribute('aria-label')), /^0 button (In|Out): /);
  // icons: the built-in set offline, an edit that sets one (checked first), drawn on the box
  const found = await json(page, 'search_icons', { query: 'queue', libraries: ['builtin'] });
  assert.equal(found.results[0].ref, 'stack-push');
  assert.match(await call(page, 'update_element', { id: 'api', icon: 'Not an icon' }), /^Error: Not changed: the page's validator refuses it: .*icon "Not an icon"/);
  const { question, result } = await edit(page, 'update_element', { id: 'api', icon: 'server', iconColor: 'teal' });
  assert.match(question, /Change "API service": icon, iconColor/); assert.match(result, /Updated "API service" \(api\): icon, iconColor/);
  assert.deepEqual([(await node(page, 'api')).icon, (await node(page, 'api')).iconColor], ['server', 'teal']);
  assert.equal(await page.evaluate(() => !!document.querySelector('#map .nd[data-id="api"] > svg.ico.ico-tone path')), true);
  assert.equal((await json(page, 'get_element', { id: 'api' })).icon, 'server');
  assert.deepEqual(errs, []);
  await page.close();
});
