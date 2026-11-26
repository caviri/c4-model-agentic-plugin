#!/usr/bin/env node
// Checks the Mermaid export, the template's <script id="mermaid"> block (window.archMermaid), on models:
//   1. ROUND TRIP  every view of the map (each level, each box with something inside opened on its own, each variant at
//      level 2 and at the last level), in both syntaxes (flowchart TB and LR, C4): parse(the generated text) gives back the
//      same boxes (Mermaid ids, labels, parents, open boxes) and arrows (ends, labels, and dashed in a flowchart), every id
//      maps back to its box, and changes() on the unedited text is empty, with the view given and with the view read from
//      the text's "%% c4-explorer:" line.
//   2. EDITS      scripted edits of the text (rename, a name full of characters Mermaid treats specially, retag, description
//      and technology (C4), add a box, add a data store by its shape, move a box into a new system, move a container to the
//      top level, change a box's type, a new box with the id of a box the view does not draw, add an arrow, relabel, dash
//      and remove a 1:1 arrow, relabel a merged and a lifted arrow, remove a box, all of them at once) give exactly the
//      expected changes and skips; applied with archMermaid.apply the model passes the validator, and the edited text then
//      says what the model says (changes() is empty).
//   3. RENDER     with Chrome or Edge, every text above is drawn by mermaid.js (the CDN build the page loads,
//      archMermaid.URL, or --mermaid <file>) in a headless browser driven over the DevTools protocol; a parse or render
//      error fails, and so does a flowchart that draws a different number of boxes or open boxes. --shots <dir> saves
//      PNGs of the flowchart at level 1 and 2, with the main container open, and of the C4 diagram at level 2.
// Usage: node check-mermaid.mjs [model.js | page.html ...] [--template explorer.html] [--no-render] [--mermaid file.js]
//          [--shots dir] [--browser path] [--verbose]
//   Without a model: the template's placeholder model and, when the plugin has it, examples/image-annotation-tool.
//   The browser is found like screenshot.mjs finds it (--browser, $CHROME_PATH, the usual places); without one, or with a
//   Node older than 22 (no WebSocket), RENDER is skipped. A mermaid.js that cannot be loaded (offline) fails RENDER:
//   pass --mermaid <file> or --no-render.
// Exit code: 0 = all passed, 1 = a check failed, 2 = usage / unreadable input.
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, resolve, join, basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { DEFAULT_TEMPLATE } from './model-from-rdf.mjs';
import { loadArchMermaid, loadModel } from './model-to-mermaid.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const EXAMPLE = resolve(here, '../../../examples/image-annotation-tool/communications/architecture-explorer/model.js');
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : null; };
const template = resolve(opt('--template') || DEFAULT_TEMPLATE), mermaidFile = opt('--mermaid'), shotsDir = opt('--shots'), browserArg = opt('--browser');
const noRender = args.includes('--no-render'), verbose = args.includes('--verbose');
const inputs = args.filter((a) => !a.startsWith('--'));
if (args.includes('--help')) { console.log('Usage: node check-mermaid.mjs [model.js | page.html ...] [--template explorer.html] [--no-render] [--mermaid file.js] [--shots dir] [--browser path] [--verbose]'); process.exit(0); }

let A;
try { A = loadArchMermaid(template); } catch (e) { console.error('Cannot load the template: ' + e.message); process.exit(2); }
const MM = A.archMermaid;
let failed = 0, passed = 0;
const fail = (msg) => { failed++; console.log('FAIL     ' + msg); };
const clone = (x) => JSON.parse(JSON.stringify(x));
const one = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const toRender = [];   // { name, text, syntax, boxes, groups }

const cases = inputs.length ? inputs.map((f) => ({ file: f, name: basename(f) })) : [{ file: template, name: 'template placeholder' }].concat(existsSync(EXAMPLE) ? [{ file: EXAMPLE, name: 'example (image-annotation-tool)' }] : []);
for (const c of cases) {
  let M;
  try { M = await loadModel(c.file, { template }); } catch (e) { console.error('Cannot read ' + c.file + ': ' + e.message); process.exit(2); }
  const chk = A.validate(M);
  if (chk.errors.length) { fail(c.name + ': the model has errors: ' + chk.errors[0]); continue; }
  console.log('MODEL    ' + c.name + ': ' + M.nodes.length + ' boxes, ' + (M.edges || []).length + ' edges');
  const C = A.archCore(M);
  // ---- 1. round trip
  const views = C.LEVELS.map((l) => ({ label: 'level=' + l, view: { level: l } }))
    .concat(C.NODES.filter((n) => n.kids.length).map((n) => ({ label: 'open=' + n.id, view: { open: [n.id] } })));
  C.VCH.forEach((ch) => { const v = C.VBY[ch].id; views.push({ label: 'level=2 variant=' + v, view: { level: Math.min(2, C.MAXL), variant: v } }, { label: 'level=' + C.MAXL + ' variant=' + v, view: { level: C.MAXL, variant: v } }); });
  let n1 = 0, bad1 = 0;
  for (const { label, view } of views) for (const [syntax, direction] of [['flowchart', 'TB'], ['flowchart', 'LR'], ['c4', 'TB']]) {
    n1++;
    const B = MM.build(M, view, { syntax, direction, core: C }), P = MM.parse(B.text), where = c.name + ' ' + label + ' ' + syntax + (syntax === 'flowchart' ? ' ' + direction : '');
    const problems = [];
    if (P.errors.length) problems.push('parse errors: ' + P.errors.slice(0, 2).map((e) => 'line ' + e.line + ' ' + e.message).join('; '));
    if (P.syntax !== syntax) problems.push('read back as ' + P.syntax);
    const pn = {}; P.nodes.forEach((x) => { pn[x.id] = x; });
    const midOf = {}; B.nodes.forEach((x) => { midOf[x.id] = x.mid; });
    for (const x of B.nodes) {
      const p = pn[x.mid];
      if (!p) { problems.push('box ' + x.id + ' (' + x.mid + ') is missing'); continue; }
      if (p.label !== one(x.label)) problems.push('box ' + x.mid + ' reads back as ' + JSON.stringify(p.label) + ', not ' + JSON.stringify(x.label));
      if ((p.parent || null) !== (x.parent ? midOf[x.parent] : null)) problems.push('box ' + x.mid + ' is in ' + p.parent + ', not ' + (x.parent ? midOf[x.parent] : 'the top level'));
      if (!!p.group !== !!x.group) problems.push('box ' + x.mid + (x.group ? ' should be open' : ' should be closed'));
      const back = (P.ids && P.ids[x.mid]) || x.mid;
      if (back !== x.id) problems.push('id ' + x.mid + ' maps back to ' + back + ', not ' + x.id);
    }
    if (P.nodes.length !== B.nodes.length) problems.push(P.nodes.length + ' boxes read back, ' + B.nodes.length + ' drawn');
    const key = (e) => e.from + '>' + e.to + ' "' + e.label + '"' + (syntax === 'flowchart' && e.dashed ? ' dashed' : '');
    const be = B.edges.filter((e) => !e.omitted).map((e) => key({ from: e.fromMid, to: e.toMid, label: e.label, dashed: e.dashed })).sort(), pe = P.edges.map(key).sort();
    if (JSON.stringify(be) !== JSON.stringify(pe)) problems.push('arrows differ: drawn ' + be.filter((x) => !pe.includes(x)).slice(0, 2).join(', ') + ' | read ' + pe.filter((x) => !be.includes(x)).slice(0, 2).join(', '));
    if (!P.meta || JSON.stringify((P.meta.open || [])) !== JSON.stringify(B.view.level != null ? [] : B.view.open) || (P.meta.level != null ? P.meta.level : null) !== B.view.level) problems.push('the %% c4-explorer line does not give the view back');
    for (const [how, v] of [['view given', view], ['view from the text', null]]) {
      const ch = MM.changes(M, v, B.text, { core: C });
      if (ch.changes.length || ch.skipped.length || ch.errors.length) problems.push('changes() on the unedited text (' + how + '): ' + JSON.stringify({ changes: ch.changes.map((x) => x.text), skipped: ch.skipped.map((x) => x.text), errors: ch.errors }).slice(0, 240));
    }
    if (problems.length) { bad1++; fail('ROUND TRIP ' + where + ': ' + problems.slice(0, 4).join(' · ')); }
    else if (verbose) console.log('OK       round trip ' + where + ': ' + B.nodes.length + ' boxes, ' + B.edges.length + ' arrows');
    toRender.push({ name: where, text: B.text, syntax, boxes: B.nodes.filter((x) => !x.group).length, groups: B.nodes.filter((x) => x.group).length });
  }
  if (!bad1) { passed++; console.log('OK       round trip: ' + n1 + ' diagrams (' + views.length + ' views × flowchart TB, LR and C4): same boxes, parents and arrows, nothing to change'); }

  // ---- 2. scripted edits
  for (const syntax of ['flowchart', 'c4']) {
    const res = edits(M, C, syntax, c.name);
    if (res.bad) failed += res.bad; else passed++;
    console.log((res.bad ? 'FAIL     ' : 'OK       ') + 'edits ' + syntax + ': ' + res.n + ' cases (' + res.changes + ' changes, ' + res.skips + ' skips checked)' + (res.bad ? ', ' + res.bad + ' failed' : '') + ' · ' + res.names.join(', '));
  }
}

/* ---------------- scripted edits ---------------- */
function edits(M, C, syntax, modelName) {
  const out = { n: 0, bad: 0, changes: 0, skips: 0, names: [] }, flow = syntax === 'flowchart';
  const allViews = C.LEVELS.map((l) => ({ level: l })).concat(C.NODES.filter((n) => n.kids.length).map((n) => ({ open: [n.id] })));
  const L2 = { level: Math.min(2, C.MAXL) };
  const built = (v) => MM.build(M, v, { syntax, core: C });
  const lines = (t) => t.split('\n');
  const esc = (s) => (flow ? MM.escFlow(s) : MM.escC4(s));
  const declAt = (t, mid) => lines(t).findIndex((l) => flow ? new RegExp('^\\s*' + mid + '(\\(|\\[)').test(l) : new RegExp('^\\s*\\w+\\(' + mid + ',').test(l));
  const groupAt = (t, mid) => lines(t).findIndex((l) => flow ? new RegExp('^\\s*subgraph ' + mid + ' ').test(l) : new RegExp('^\\s*\\w*Boundary\\(' + mid + ',.*\\{\\s*$').test(l));
  const edgeAt = (t, e) => lines(t).findIndex((l) => flow ? new RegExp('^\\s*' + e.fromMid + ' -\\.?->(\\|.*\\|)? ' + e.toMid + '\\s*$').test(l) : l.trim().startsWith('Rel(' + e.fromMid + ', ' + e.toMid + ', '));
  const setLine = (t, i, f) => { const ls = lines(t); ls[i] = f(ls[i]); return ls.join('\n'); };
  const insertAfter = (t, i, s) => { const ls = lines(t); ls.splice(i + 1, 0, s); return ls.join('\n'); };
  const removeLines = (t, idx) => lines(t).filter((l, i) => !idx.includes(i)).join('\n');
  const relabel = (line, label) => flow ? line.replace(/\|"[^"]*"\|/, '|"' + esc(label) + '"|') : line.replace(/^(\s*Rel\(\w+, \w+, )"[^"]*"/, '$1"' + esc(label) + '"');
  const childType = { system: 'container', sibling: 'container', ext: 'container', container: 'component', store: 'component', component: 'code', code: 'state' };
  function find(pred) { for (const v of [L2].concat(allViews)) { const B = built(v); const x = pred(B); if (x) return { B, v, x }; } return null; }
  function check(name, B, view, text, expect) {
    out.n++; out.names.push(name);
    const ch = MM.changes(M, view, text, { core: C }), problems = [];
    if (ch.errors.length) problems.push('parse errors: ' + ch.errors.slice(0, 2).join('; '));
    const want = expect.changes || [], skips = expect.skipped || [];
    if (ch.changes.length !== want.length) problems.push(ch.changes.length + ' changes, expected ' + want.length + ': ' + ch.changes.map((x) => x.text).join(' | '));
    want.forEach((w) => { if (!ch.changes.some((g) => Object.keys(w).every((k) => JSON.stringify(k === 'node' ? pick(g.node, Object.keys(w.node)) : g[k]) === JSON.stringify(w[k])))) problems.push('missing change ' + JSON.stringify(w) + ' in ' + JSON.stringify(ch.changes.map((g) => Object.assign({}, g, { text: undefined })))); });
    if (ch.skipped.length !== skips.length) problems.push(ch.skipped.length + ' skipped, expected ' + skips.length + ': ' + ch.skipped.map((s) => s.text + ' (' + s.reason + ')').join(' | '));
    skips.forEach((re) => { if (!ch.skipped.some((s) => re.test(s.text + ' ' + s.reason))) problems.push('no skip matching ' + re + ' in ' + ch.skipped.map((s) => s.reason).join(' | ')); });
    out.changes += want.length; out.skips += skips.length;
    if (!problems.length && ch.changes.length) {
      // applied, the model is valid and the edited text says what it says (for the same boxes open, new open boxes too)
      const m2 = MM.apply(clone(M), ch.changes), v = A.validate(m2);
      if (v.errors.length) problems.push('applied, the model has errors: ' + v.errors[0]);
      else {
        const open = (B.view.level != null ? MM.view(M, { level: B.view.level }).open : B.view.open).concat(ch.open).filter((id) => m2.nodes.some((n) => n.id === id));
        const after = MM.changes(m2, { open, variant: B.view.variant }, text, { core: A.archCore(m2) });
        if (after.changes.length || after.errors.length) problems.push('after apply the text still differs from the model: ' + after.changes.map((x) => x.text).concat(after.errors).join(' | '));
        if (expect.after) { const r = expect.after(m2); if (r) problems.push(r); }
        // and the model's own text for that view draws (the renderer checks it)
        toRender.push({ name: modelName + ' edit "' + name + '" ' + syntax + ' (regenerated)', text: MM.fromView(m2, { open }, { syntax }), syntax });
      }
    }
    toRender.push({ name: modelName + ' edit "' + name + '" ' + syntax, text, syntax });
    if (problems.length) { out.bad++; fail('EDIT ' + modelName + ' ' + syntax + ' "' + name + '": ' + problems.join(' · ')); }
    else if (verbose) console.log('OK       edit ' + syntax + ' "' + name + '": ' + want.length + ' change(s), ' + skips.length + ' skip(s)');
  }
  const pick = (o, ks) => { const r = {}; ks.forEach((k) => { if (o && o[k] !== undefined) r[k] = o[k]; }); return r; };

  const B = built(L2), T = B.text;
  const leaves = B.nodes.filter((x) => !x.group), groups = B.nodes.filter((x) => x.group);
  // rename
  const r1 = leaves[0];
  check('rename', B, L2, setLine(T, declAt(T, r1.mid), (l) => l.replace('"' + esc(r1.label) + '"', '"Renamed box"')), { changes: [{ op: 'set', id: r1.id, field: 'name', value: 'Renamed box' }] });
  // a name full of characters Mermaid reads specially
  const odd = 'Quote "q" #1; <b>x</b> & | [a] (b) {c} ; 50% · → end';
  check('special characters', B, L2, setLine(T, declAt(T, r1.mid), (l) => l.replace('"' + esc(r1.label) + '"', '"' + esc(odd) + '"')),
    { changes: [{ op: 'set', id: r1.id, field: 'name', value: odd }], after: (m) => { const B2 = MM.build(m, L2, { syntax }), p = MM.parse(B2.text).nodes.find((x) => x.id === r1.mid); return p && p.label === odd ? '' : 'the name reads back as ' + JSON.stringify(p && p.label); } });
  if (!flow) {
    const tg = leaves.find((x) => x.tag);
    if (tg) check('retag', B, L2, setLine(T, declAt(T, tg.mid), (l) => l.replace(/\$tags="[^"]*"/, '$tags="NEW TAG · X"')), { changes: [{ op: 'set', id: tg.id, field: 'tag', value: 'NEW TAG · X' }] });
    const ds = leaves.find((x) => x.desc && /^(Container|Component)/.test(x.fn));
    if (ds) {
      const ln = declAt(T, ds.mid);
      check('description', B, L2, setLine(T, ln, (l) => l.replace('"' + esc(ds.desc) + '"', '"A new description, with (parentheses)."')), { changes: [{ op: 'set', id: ds.id, field: 'desc', value: 'A new description, with (parentheses).' }] });
      check('technology', B, L2, setLine(T, ln, (l) => l.replace(new RegExp('^(\\s*\\w+\\(' + ds.mid + ', "[^"]*", )"[^"]*"'), '$1"Go, gRPC"')), { changes: [{ op: 'set', id: ds.id, field: 'tech', value: ['Go', 'gRPC'] }] });
    }
  }
  // add a box inside the first open box (or at the top level)
  const g0 = groups[0], gi = g0 ? groupAt(T, g0.mid) : -1, ind = g0 ? '    ' : '  ';
  const t0 = g0 ? childType[g0.type] || 'component' : 'system';
  const decl = (mid, label, fn, extra) => flow ? ind + mid + (fn === 'store' ? '[("' + label + '")]' : '["' + label + '"]') : ind + fn + '(' + mid + ', "' + label + '"' + (extra || '') + ')';
  const c4fn = { system: 'System', container: 'Container', component: 'Component', code: 'Component', state: 'Component' }[t0];
  check('add a box', B, L2, g0 ? insertAfter(T, gi, decl('new_box', 'New box', c4fn, /^(Container|Component)/.test(c4fn) ? ', "Go", "Does new things."' : ', "Does new things."')) : insertAfter(T, 2, decl('new_box', 'New box', c4fn, ', "Does new things."')),
    { changes: [{ op: 'add', node: Object.assign({ id: 'new_box', type: t0, name: 'New box' }, g0 ? { parent: g0.id } : {}, flow ? {} : { desc: 'Does new things.' }, !flow && /^(Container|Component)/.test(c4fn) ? { tech: ['Go'] } : {}) }] });
  const sys = groups.find((x) => x.type === 'system');
  if (sys) check('add a data store by its shape', B, L2, insertAfter(T, groupAt(T, sys.mid), flow ? '    cache[("Cache")]' : '    ContainerDb(cache, "Cache", "Redis", "Keeps sessions.")'),
    { changes: [{ op: 'add', node: { id: 'cache', type: 'store', parent: sys.id, name: 'Cache' } }] });
  // move a container into a new system; a container to the top level is refused
  const ct = leaves.find((x) => x.type === 'container' && x.parent);
  if (ct) {
    const li = declAt(T, ct.mid), line = lines(T)[li].trim(), rest = removeLines(T, [li]);
    const opened = flow ? ['  subgraph new_sys ["New system"]', '    ' + line, '  end'] : ['  System_Boundary(new_sys, "New system") {', '    ' + line, '  }'];
    const ls = lines(rest); ls.splice(3, 0, ...opened);
    check('move a box into a new system', B, L2, ls.join('\n'), { changes: [{ op: 'add', node: { id: 'new_sys', type: 'system', name: 'New system' } }, { op: 'move', id: ct.id, parent: 'new_sys' }],
      after: (m) => (m.nodes.find((n) => n.id === ct.id) || {}).parent === 'new_sys' ? '' : 'the box did not move' });
    const ls2 = lines(rest); ls2.splice(3, 0, '  ' + line);
    check('move a container to the top level (refused)', B, L2, ls2.join('\n'), { skipped: [/goes inside a software system/] });
    // a new shape or C4 function would change its type: refused
    check('change the type (refused)', B, L2, setLine(T, li, (l) => flow ? l.replace(/\["/, '[("').replace(/"\]$/, '")]') : l.replace('Container(', 'ContainerDb(')), { skipped: [/type/] });
  }
  // a new box whose id is the id of a box this view does not draw
  const hidden = C.NODES.find((n) => !B.nodes.some((x) => x.id === n.id));
  if (hidden) { const hm = MM.build(M, { open: [hidden.id] }, { syntax, core: C }).nodes.find((x) => x.id === hidden.id).mid;
    check('a new box with the id of a hidden box (refused)', B, L2, insertAfter(T, 2, flow ? '  ' + hm + '["Something else"]' : '  System(' + hm + ', "Something else")'), { skipped: [/does not draw/] }); }
  // a new arrow between two boxes that have none
  const pair = (() => { for (const a of leaves) for (const b of leaves) { if (a === b || B.edges.some((e) => e.from === a.id && e.to === b.id)) continue; const na = C.byId[a.id], nb = C.byId[b.id]; if (C.within(na, nb) || C.within(nb, na)) continue; return [a, b]; } return null; })();
  if (pair) check('add an arrow', B, L2, T.replace(/\n*$/, '') .split('\n').concat([flow ? '  ' + pair[0].mid + ' -->|"new link"| ' + pair[1].mid : '  Rel(' + pair[0].mid + ', ' + pair[1].mid + ', "new link")']).join('\n'),
    { changes: [{ op: 'connect', edge: { from: pair[0].id, to: pair[1].id, label: 'new link' } }] });
  // arrows: 1:1 (relabel, dash, remove), merged, lifted (refused); found in whichever view draws one
  const o = find((b) => b.edges.find((e) => e.one && !e.omitted && !e.loop));
  if (o) {
    const li = edgeAt(o.B.text, o.x);
    check('relabel a 1:1 arrow', o.B, o.v, setLine(o.B.text, li, (l) => relabel(l, 'renamed link')), { changes: [{ op: 'relabel', edge: o.x.raw[0], value: 'renamed link' }] });
    check('remove a 1:1 arrow', o.B, o.v, removeLines(o.B.text, [li]), { changes: [{ op: 'disconnect', edge: o.x.raw[0] }] });
  }
  if (flow) { const d = find((b) => b.edges.find((e) => e.one && !e.omitted && !e.loop && !e.forced));
    if (d) check(d.x.dashed ? 'draw a 1:1 arrow solid' : 'dash a 1:1 arrow', d.B, d.v, setLine(d.B.text, edgeAt(d.B.text, d.x), (l) => d.x.dashed ? l.replace(' -.-> ', ' --> ').replace(/ -\.->\|/, ' -->|') : l.replace(' -->', ' -.->')), { changes: [{ op: 'dash', edge: d.x.raw[0], dashed: !d.x.dashed }] }); }
  const mg = find((b) => b.edges.find((e) => e.merged && !e.omitted));
  if (mg) check('relabel a merged arrow (refused)', mg.B, mg.v, setLine(mg.B.text, edgeAt(mg.B.text, mg.x), (l) => relabel(l, 'one label')), { skipped: [/merged/] });
  const lf = find((b) => b.edges.find((e) => e.lifted && !e.omitted));
  if (lf) {
    check('relabel a lifted arrow (refused)', lf.B, lf.v, setLine(lf.B.text, edgeAt(lf.B.text, lf.x), (l) => relabel(l, 'one label')), { skipped: [/declared between/] });
    check('remove a lifted arrow (refused)', lf.B, lf.v, removeLines(lf.B.text, [edgeAt(lf.B.text, lf.x)]), { skipped: [/declared between/] });
  }
  // remove a box (its declaration and its arrows)
  const rm = leaves.find((x) => B.edges.some((e) => e.from === x.id || e.to === x.id) && x.type !== 'person') || leaves[leaves.length - 1];
  const rmLines = [declAt(T, rm.mid)].concat(B.edges.filter((e) => (e.from === rm.id || e.to === rm.id) && !e.omitted).map((e) => edgeAt(T, e)));
  check('remove a box', B, L2, removeLines(T, rmLines), { changes: [{ op: 'remove', id: rm.id }], after: (m) => m.nodes.some((n) => n.id === rm.id) ? 'the box is still there' : '' });
  // all at once: rename, add a box, add an arrow, relabel a merged arrow (refused)
  if (pair && mg && mg.v === L2) {
    let t = setLine(T, declAt(T, r1.mid), (l) => l.replace('"' + esc(r1.label) + '"', '"Renamed box"'));
    t = setLine(t, edgeAt(t, mg.x), (l) => relabel(l, 'one label'));
    t = t.replace(/\n*$/, '').split('\n').concat([flow ? '  ' + pair[0].mid + ' -->|"new link"| ' + pair[1].mid : '  Rel(' + pair[0].mid + ', ' + pair[1].mid + ', "new link")']).join('\n');
    t = g0 ? insertAfter(t, groupAt(t, g0.mid), decl('new_box', 'New box', c4fn)) : t;
    check('several edits at once', B, L2, t, { changes: [{ op: 'set', id: r1.id, field: 'name', value: 'Renamed box' }, { op: 'connect', edge: { from: pair[0].id, to: pair[1].id, label: 'new link' } }].concat(g0 ? [{ op: 'add', node: { id: 'new_box', type: t0 } }] : []), skipped: [/merged/] });
  }
  return out;
}

/* ---------------- 3. render with mermaid.js in headless Chrome (DevTools protocol over WebSocket) ---------------- */
function findBrowser() {
  const env = process.env, cands = [browserArg, env.CHROME_PATH];
  for (const base of [env['PROGRAMFILES'], env['PROGRAMFILES(X86)'], env['LOCALAPPDATA']]) if (base) cands.push(join(base, 'Google/Chrome/Application/chrome.exe'), join(base, 'Microsoft/Edge/Application/msedge.exe'));
  cands.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Chromium.app/Contents/MacOS/Chromium');
  for (const c of cands) if (c && existsSync(c)) return c;
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'chrome', 'msedge']) {
    const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', [name], { encoding: 'utf8' });
    if (r.status === 0 && r.stdout.trim()) return r.stdout.trim().split(/\r?\n/)[0];
  }
  return null;
}
async function chrome(browser) {
  const profile = mkdtempSync(join(tmpdir(), 'arch-mermaid-'));
  const p = spawn(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--window-size=1600,1200', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const url = await new Promise((ok, no) => {
    let err = ''; const t = setTimeout(() => no(new Error('the browser did not open its DevTools port: ' + err.slice(0, 300))), 30000);
    p.stderr.on('data', (d) => { err += d; const m = err.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(t); ok(m[1]); } });
    p.once('exit', (code) => { clearTimeout(t); no(new Error('the browser exited (' + code + ')')); });
  });
  const ws = new WebSocket(url); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('cannot connect to ' + url)); });
  let id = 0; const wait = new Map(), events = [];
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && wait.has(m.id)) { const w = wait.get(m.id); wait.delete(m.id); if (m.error) w.no(new Error(m.error.message)); else w.ok(m.result); } else events.forEach((f) => f(m)); };
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => { const i = ++id; wait.set(i, { ok, no }); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const s = (m, pr) => send(m, pr, sessionId), logs = [];
  events.push((m) => { if (m.sessionId !== sessionId) return; if (m.method === 'Runtime.exceptionThrown') logs.push(m.params.exceptionDetails.exception ? m.params.exceptionDetails.exception.description : m.params.exceptionDetails.text); if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') logs.push(m.params.args.map((a) => a.value || a.description).join(' ')); });
  await s('Page.enable'); await s('Runtime.enable');
  return {
    logs,
    async goto(u) { const loaded = new Promise((ok) => events.push((m) => { if (m.sessionId === sessionId && m.method === 'Page.loadEventFired') ok(); })); await s('Page.navigate', { url: u }); await loaded; },
    async eval(expr) { const r = await s('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception ? r.exceptionDetails.exception.description : r.exceptionDetails.text); return r.result.value; },
    async shot(file, clip) { await s('Emulation.setDeviceMetricsOverride', { width: Math.ceil(clip.width), height: Math.ceil(clip.height), deviceScaleFactor: 1, mobile: false }); const r = await s('Page.captureScreenshot', { format: 'png', clip: Object.assign({ scale: 1 }, clip) }); writeFileSync(file, Buffer.from(r.data, 'base64')); },
    async close() { try { await send('Browser.close'); } catch (e) { /* gone */ } try { p.kill(); } catch (e) { /* gone */ } setTimeout(() => { try { rmSync(profile, { recursive: true, force: true }); } catch (e) { /* locked on Windows */ } }, 800); }
  };
}
if (noRender) console.log('SKIP     render (--no-render)');
else if (typeof WebSocket !== 'function') console.log('SKIP     render: needs Node 22 or later (WebSocket) to drive the browser');
else {
  const browser = findBrowser();
  if (!browser) console.log('SKIP     render: no Chrome, Chromium or Edge found (--browser or CHROME_PATH)');
  else {
    const work = mkdtempSync(join(tmpdir(), 'arch-mermaid-page-')), src = mermaidFile ? pathToFileURL(resolve(mermaidFile)).href : MM.URL;
    writeFileSync(join(work, 'render.html'), '<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;background:#fff}#out>div{display:inline-block;padding:16px}</style>' +
      '<script src="' + src + '"></script></head><body><div id="out"></div><script>\n' +
      'window.ok = !!window.mermaid; if (window.mermaid) mermaid.initialize({ startOnLoad: false, securityLevel: "strict" });\n' +
      'window.draw = async function (id, text, keep) { var out = document.getElementById("out"); try { await mermaid.parse(text); var r = await mermaid.render(id, text); var d = document.createElement("div"); d.innerHTML = r.svg; out.innerHTML = ""; out.appendChild(d);\n' +
      '  var s = d.querySelector("svg"), bad = /Syntax error in text/.test(d.textContent), vb = s.viewBox && s.viewBox.baseVal;\n' +
      '  if (vb && vb.width) { s.setAttribute("width", vb.width); s.setAttribute("height", vb.height); s.style.maxWidth = "none"; } var b = d.getBoundingClientRect();\n' +
      '  return { ok: !bad, error: bad ? "mermaid drew its error picture" : null, nodes: s.querySelectorAll("g.node").length, clusters: s.querySelectorAll("g.cluster").length, w: b.width, h: b.height };\n' +
      '} catch (e) { var x = document.getElementById("d" + id); if (x) x.remove(); return { ok: false, error: String(e && (e.message || e.str) || e).slice(0, 400) }; } };\n</script></body></html>');
    let page;
    try {
      page = await chrome(browser);
      await page.goto(pathToFileURL(join(work, 'render.html')).href);
      if (!(await page.eval('window.ok'))) fail('RENDER mermaid.js did not load from ' + src + ' (offline?): pass --mermaid <file> or --no-render');
      else {
        const version = (/mermaid@([\d.]+)/.exec(src) || [])[1] || 'from ' + basename(src);
        const seen = new Set(); let n = 0, bad = 0;
        for (const r of toRender) {
          if (seen.has(r.text)) continue; seen.add(r.text); n++;
          const res = await page.eval('draw(' + JSON.stringify('m' + n) + ', ' + JSON.stringify(r.text) + ')');
          let why = res.ok ? '' : res.error;
          if (res.ok && r.syntax === 'flowchart' && r.boxes != null && (res.nodes !== r.boxes || res.clusters !== r.groups)) why = 'drew ' + res.nodes + ' boxes and ' + res.clusters + ' open boxes, expected ' + r.boxes + ' and ' + r.groups;
          if (why) { bad++; fail('RENDER ' + r.name + ': ' + why); } else if (verbose) console.log('OK       render ' + r.name + ' (' + Math.round(res.w) + ' × ' + Math.round(res.h) + ')');
        }
        if (page.logs.length) { bad++; fail('RENDER the browser logged errors: ' + page.logs.slice(0, 3).join(' | ')); }
        if (!bad) { passed++; console.log('OK       render: ' + n + ' diagrams drawn by mermaid.js ' + version + ' without an error (' + (mermaidFile ? basename(mermaidFile) : src) + ')'); }
        if (shotsDir) {
          mkdirSync(shotsDir, { recursive: true });
          const ex = cases.length ? cases[cases.length - 1] : null, M = ex && await loadModel(ex.file, { template });
          if (M) {
            const C = A.archCore(M), box = (C.NODES.find((x) => x.t === 'container' && x.k === 'system' && x.kids.length) || C.NODES.find((x) => x.t === 'container' && x.kids.length) || {}).id;
            const shots = [['flowchart-l1', { level: 1 }, 'flowchart'], ['flowchart-l2', { level: Math.min(2, C.MAXL) }, 'flowchart']].concat(box ? [['flowchart-' + box + '-open', { open: [box] }, 'flowchart']] : [], [['c4-l2', { level: Math.min(2, C.MAXL) }, 'c4']]);
            for (const [name, v, syntax] of shots) {
              const res = await page.eval('draw("shot-' + name + '", ' + JSON.stringify(MM.fromView(M, v, { syntax })) + ')');
              if (!res.ok) { fail('RENDER shot ' + name + ': ' + res.error); continue; }
              const f = join(shotsDir, name + '.png'); await page.shot(f, { x: 0, y: 0, width: Math.min(res.w, 2400), height: Math.min(res.h, 4000) }); console.log('SHOT     ' + f);
            }
          }
        }
      }
    } catch (e) { fail('RENDER ' + e.message); }
    finally { if (page) await page.close(); setTimeout(() => { try { rmSync(work, { recursive: true, force: true }); } catch (e) { /* locked */ } }, 1000); }
  }
}
console.log((failed ? 'FAILED   ' + failed + ' check(s) failed, ' : 'OK       ') + passed + ' passed');
process.exit(failed ? 1 : 0);
