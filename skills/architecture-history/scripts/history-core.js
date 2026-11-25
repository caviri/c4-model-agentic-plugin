/* BEGIN HISTORY CORE */
/* Element-level comparison of two explorer MODELs: which boxes, states, arrows, transitions, scenarios and variants were
   added, removed or changed, and which fields changed. Shared by scripts/arch-history.mjs (run in a node:vm sandbox) and
   the explorer page's timeline and compare mode, so the command line and the page always agree.
   ES5, no dependencies, no DOM. Defines window.archHistory (or module.exports).

   The data layer too: schemas, entities with their fields (added, removed, changed, and which properties of a field),
   relations, and what steps and edges read and write (step and edge fields reads / writes).

   Identities, the same ones the history graphs use for their IRIs (references/history-graph.md, "Stable IRIs"):
     box or state      its id
     arrow, transition from, to, and k: the k-th edge between that pair, in declaration order
     scenario          its id
     scenario step     from, to, and k inside its scenario
     schema, entity    its id
     field             its entity's id and its name ('tasks.status')
     relation          from, to, kind (ref when absent), and k: the k-th relation of that kind between that pair
   Positions in the arrays (declaration order) are not compared: moving a node or an edge within model.js is not a change.
   The order of an entity's fields is (it is part of its definition): a field moved is "reordered". */
(function (root) {
'use strict';

var NODE_FIELDS = ['parent', 'type', 'kind', 'name', 'tag', 'sub', 'desc', 'notes', 'tech', 'path', 'line', 'url',
  'initial', 'final', 'dashed', 'variants', 'at', 'images', 'rdf'];
var EDGE_FIELDS = ['label', 'summary', 'kind', 'dashed', 'variants', 'reads', 'writes', 'images', 'rdf'];
var SCENARIO_FIELDS = ['name', 'desc', 'actor', 'goal', 'trigger', 'preconditions', 'outcome', 'color', 'images', 'rdf', 'steps'];
var STEP_FIELDS = ['label', 'reply', 'variants', 'reads', 'writes', 'images'];
var SCHEMA_FIELDS = ['name', 'kind', 'in', 'desc', 'format', 'path', 'line', 'url', 'tech', 'namespace', 'color', 'notes', 'images', 'rdf'];
var ENTITY_FIELDS = ['schema', 'name', 'kind', 'desc', 'fields', 'values', 'indexes', 'code', 'iri', 'path', 'line', 'url', 'at', 'dashed', 'notes', 'images', 'rdf'];
var FIELD_PROPS = ['type', 'pk', 'required', 'unique', 'many', 'default', 'values', 'ref', 'refLabel', 'soft', 'onDelete', 'states', 'iri', 'desc', 'line'];
var RELATION_FIELDS = ['label', 'card', 'soft', 'desc', 'rdf'];
// an entity's kind when it gives none, from its schema's kind (as the explorer draws it)
var ENTITY_KIND = { relational: 'table', ontology: 'class', 'json-schema': 'object', api: 'object', document: 'object', 'object-store': 'bucket', queue: 'message', other: 'type' };
var VARIANT_FIELDS = ['name', 'short', 'tone'];
var SETTINGS = ['project', 'source', 'view', 'defaultPins', 'levelNames', 'legend', 'rdf', 'placeholder'];

function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
// a value as compared: empty strings, empty lists, null and false dropped; object keys sorted
function clean(v) {
  if (v === undefined || v === null || v === '' || v === false) return undefined;
  if (typeof v === 'number') return isFinite(v) ? v : undefined;
  if (typeof v === 'function') return undefined;
  if (Array.isArray(v)) { var a = v.map(clean).filter(function (x) { return x !== undefined; }); return a.length ? a : undefined; }
  if (typeof v === 'object') {
    var o = {}, n = 0;
    Object.keys(v).sort().forEach(function (k) { var c = clean(v[k]); if (c !== undefined) { o[k] = c; n++; } });
    return n ? o : undefined;
  }
  return v;
}
function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
function list(v) { return v == null ? undefined : [].concat(v); }
function normNode(n) {
  var c = clean(n) || {};
  if (typeof n.path === 'string') c.path = n.path === '.' ? '' : n.path;   // '' is the repository root, not "no path"
  if (c.tech !== undefined) c.tech = list(c.tech);
  if (c.notes !== undefined) c.notes = list(c.notes);
  return c;
}
function normScenario(s) {
  var c = clean(s) || {};
  if (c.preconditions !== undefined) c.preconditions = list(c.preconditions);
  return c;
}
// the data layer: false is meaningful for soft (an enforced reference across schemas) and as a default or an allowed value
function normSchema(s) {
  var c = clean(s) || {};
  if (typeof s.path === 'string') c.path = s.path === '.' ? '' : s.path;
  if (c.tech !== undefined) c.tech = list(c.tech);
  if (c.notes !== undefined) c.notes = list(c.notes);
  return c;
}
function scalars(v) { var a = (Array.isArray(v) ? v : []).filter(function (x) { return (typeof x === 'string' && x !== '') || typeof x === 'boolean' || (typeof x === 'number' && isFinite(x)); }); return a.length ? a : undefined; }
function normField(f) {
  var c = clean(f) || {};
  if (typeof f.soft === 'boolean') c.soft = f.soft;
  if (f['default'] === false) c['default'] = false;
  if (f.values !== undefined) c.values = scalars(f.values);
  return c;
}
function normEntity(e) {
  var c = clean(e) || {};
  if (typeof e.path === 'string') c.path = e.path === '.' ? '' : e.path;
  if (c.code !== undefined) c.code = list(c.code);
  if (c.notes !== undefined) c.notes = list(c.notes);
  if (e.values !== undefined) c.values = scalars(e.values);
  delete c.fields;   // compared field by field (diffFields)
  return c;
}
function normRelation(r) {
  var c = clean(r) || {};
  if (typeof r.soft === 'boolean') c.soft = r.soft;
  c.kind = r.kind || 'ref';
  return c;
}
function byIdOf(items, norm) {
  var by = {}, order = [];
  (Array.isArray(items) ? items : []).forEach(function (x) {
    if (!x || x.id == null || own(by, String(x.id))) return;
    by[String(x.id)] = norm(x); order.push(String(x.id));
  });
  return { by: by, order: order };
}
function fieldList(e) {
  var seen = {}, out = [];
  ((e && Array.isArray(e.fields)) ? e.fields : []).forEach(function (f, i) {
    if (!f || f.name == null || seen[String(f.name)]) return;
    seen[String(f.name)] = true; out.push({ name: String(f.name), index: i, value: normField(f) });
  });
  return out;
}
// relations keyed like edges, by their ends and their kind: "from→to (kind)", " #k" for the k-th of that kind between that pair
function keyedRelations(items) {
  var seen = {}, out = [];
  (items || []).forEach(function (r, i) {
    if (!r) return;
    var kind = r.kind || 'ref', pair = String(r.from) + '→' + String(r.to) + ' (' + kind + ')';
    var k = seen[pair] = (seen[pair] || 0) + 1;
    out.push({ key: pair + (k > 1 ? ' #' + k : ''), from: String(r.from), to: String(r.to), relKind: kind, k: k, index: i, value: normRelation(r) });
  });
  return out;
}
// what changed among the fields of an entity present in both models: by name; the order of the fields counts
function diffFields(a, b) {
  var fa = fieldList(a), fb = fieldList(b), ma = {}, mb = {}, r = { added: [], removed: [], changed: [], reordered: false };
  fa.forEach(function (x) { ma[x.name] = x; }); fb.forEach(function (x) { mb[x.name] = x; });
  fb.forEach(function (x) {
    if (!ma[x.name]) r.added.push({ name: x.name, at: x.index + 1, type: x.value.type });
    else { var f = fieldsChanged(ma[x.name].value, x.value, FIELD_PROPS).filter(function (k) { return k !== 'name'; }); if (f.length) r.changed.push({ name: x.name, at: x.index + 1, fields: f, before: pick(ma[x.name].value, f), after: pick(x.value, f) }); }
  });
  fa.forEach(function (x) { if (!mb[x.name]) r.removed.push({ name: x.name, at: x.index + 1, type: x.value.type }); });
  var ca = fa.filter(function (x) { return mb[x.name]; }).map(function (x) { return x.name; });
  var cb = fb.filter(function (x) { return ma[x.name]; }).map(function (x) { return x.name; });
  r.reordered = !same(ca, cb);
  r.count = r.added.length + r.removed.length + r.changed.length + (r.reordered ? 1 : 0);
  return r;
}
function nodesOf(M) {
  var by = {}, order = [];
  (M && Array.isArray(M.nodes) ? M.nodes : []).forEach(function (n) {
    if (!n || n.id == null || own(by, String(n.id))) return;
    by[String(n.id)] = normNode(n); order.push(String(n.id));
  });
  return { by: by, order: order };
}
// keyed entries for edges (or steps): k counts earlier entries between the same two ends
function keyed(items, prefix) {
  var seen = {}, out = [];
  (items || []).forEach(function (e, i) {
    if (!e) return;
    var pair = String(e.from) + '→' + String(e.to);
    var k = seen[pair] = (seen[pair] || 0) + 1;
    out.push({ key: (prefix || '') + pair + (k > 1 ? ' #' + k : ''), from: String(e.from), to: String(e.to), k: k, index: i, value: clean(e) || {} });
  });
  return out;
}
function byKey(entries) { var m = {}; entries.forEach(function (x) { m[x.key] = x; }); return m; }
function fieldsChanged(a, b, order) {
  var keys = order.slice();
  Object.keys(a).concat(Object.keys(b)).forEach(function (k) { if (keys.indexOf(k) < 0 && k !== 'id' && k !== 'from' && k !== 'to' && k !== 'steps') keys.push(k); });
  return keys.filter(function (k) { return k !== 'steps' && !same(a[k], b[k]); });
}
function pick(o, fields) { var r = {}; fields.forEach(function (f) { if (o[f] !== undefined) r[f] = o[f]; }); return r; }
function isState(n) { return !!n && n.type === 'state'; }

function diffSteps(A, B) {
  var ea = keyed(A), eb = keyed(B), ma = byKey(ea), mb = byKey(eb), r = { added: [], removed: [], changed: [], reordered: false };
  eb.forEach(function (x) {
    if (!ma[x.key]) r.added.push({ key: x.key, at: x.index + 1, label: x.value.label });
    else { var f = fieldsChanged(ma[x.key].value, x.value, STEP_FIELDS); if (f.length) r.changed.push({ key: x.key, at: x.index + 1, fields: f, before: pick(ma[x.key].value, f), after: pick(x.value, f) }); }
  });
  ea.forEach(function (x) { if (!mb[x.key]) r.removed.push({ key: x.key, at: x.index + 1, label: x.value.label }); });
  var ca = ea.filter(function (x) { return mb[x.key]; }).map(function (x) { return x.key; });
  var cb = eb.filter(function (x) { return ma[x.key]; }).map(function (x) { return x.key; });
  r.reordered = !same(ca, cb);
  r.count = r.added.length + r.removed.length + r.changed.length + (r.reordered ? 1 : 0);
  return r;
}

/* diff(A, B): what changed from model A to model B.
   Returns { nodes, edges, scenarios, variants, schemas, entities, fields, relations, settings: [...], counts: {...} }.
   Each entry: { key, change: 'added' | 'removed' | 'modified', kind, name, fields, before, after, ... }.
   Data layer: kind 'schema' (key: id, type: its kind), 'entity' (key: id, type: its kind in effect, schema; a modified one
   with fields including 'fields' carries fieldChanges { added, removed, changed: [{ name, at, fields, before, after }],
   reordered, count }), 'field' (one entry per field added, removed or changed in an entity of both models: key
   '<entity>.<name>', entity, field, type, fields: the field's properties that changed), 'relation' (key
   "from→to (kind)" + " #k", from, to, relKind, k). */
function diff(A, B) {
  A = A || {}; B = B || {};
  var na = nodesOf(A), nb = nodesOf(B), out = { nodes: [], edges: [], scenarios: [], variants: [], schemas: [], entities: [], fields: [], relations: [], settings: [] };

  nb.order.forEach(function (id) {
    var b = nb.by[id], a = na.by[id];
    if (!a) { out.nodes.push({ key: id, change: 'added', kind: isState(b) ? 'state' : 'box', type: b.type, name: b.name, parent: b.parent }); return; }
    var f = fieldsChanged(a, b, NODE_FIELDS);
    if (f.length) out.nodes.push({ key: id, change: 'modified', kind: isState(b) ? 'state' : 'box', type: b.type, name: b.name, parent: b.parent,
      fields: f, before: pick(a, f), after: pick(b, f), moved: f.indexOf('parent') >= 0 || undefined });
  });
  na.order.forEach(function (id) {
    if (nb.by[id]) return;
    var a = na.by[id];
    out.nodes.push({ key: id, change: 'removed', kind: isState(a) ? 'state' : 'box', type: a.type, name: a.name, parent: a.parent });
  });
  // a removed and an added node of the same type and name under the same parent: most likely an id rename
  out.nodes.forEach(function (x) {
    if (x.change !== 'added') return;
    out.nodes.forEach(function (y) {
      if (y.change === 'removed' && !y.renamedTo && y.type === x.type && y.name === x.name && y.parent === x.parent) { x.renamedFrom = y.key; y.renamedTo = x.key; }
    });
  });

  var ea = keyed(A.edges), eb = keyed(B.edges), ma = byKey(ea), mb = byKey(eb);
  function edgeKind(e, N) { return isState(N.by[e.from]) && isState(N.by[e.to]) ? 'transition' : 'arrow'; }
  eb.forEach(function (x) {
    var a = ma[x.key];
    if (!a) { out.edges.push({ key: x.key, change: 'added', kind: edgeKind(x, nb), from: x.from, to: x.to, k: x.k, name: x.value.label }); return; }
    var f = fieldsChanged(a.value, x.value, EDGE_FIELDS);
    if (f.length) out.edges.push({ key: x.key, change: 'modified', kind: edgeKind(x, nb), from: x.from, to: x.to, k: x.k, name: x.value.label,
      fields: f, before: pick(a.value, f), after: pick(x.value, f) });
  });
  ea.forEach(function (x) { if (!mb[x.key]) out.edges.push({ key: x.key, change: 'removed', kind: edgeKind(x, na), from: x.from, to: x.to, k: x.k, name: x.value.label }); });

  var sa = {}, sb = {}, sOrder = [];
  (A.scenarios || []).forEach(function (s) { if (s && s.id != null) sa[String(s.id)] = s; });
  (B.scenarios || []).forEach(function (s) { if (s && s.id != null) { sb[String(s.id)] = s; sOrder.push(String(s.id)); } });
  sOrder.forEach(function (id) {
    var b = sb[id], a = sa[id];
    if (!a) { out.scenarios.push({ key: id, change: 'added', kind: 'scenario', name: b.name, steps: (b.steps || []).length }); return; }
    var ca = normScenario(a), cb = normScenario(b), f = fieldsChanged(ca, cb, SCENARIO_FIELDS), st = diffSteps(a.steps, b.steps);
    if (st.count) f.push('steps');
    if (f.length) {
      var fv = f.filter(function (k) { return k !== 'steps'; });
      out.scenarios.push({ key: id, change: 'modified', kind: 'scenario', name: b.name, fields: f, before: pick(ca, fv), after: pick(cb, fv), stepChanges: st.count ? st : undefined });
    }
  });
  Object.keys(sa).forEach(function (id) { if (!sb[id]) out.scenarios.push({ key: id, change: 'removed', kind: 'scenario', name: sa[id].name, steps: (sa[id].steps || []).length }); });

  function items(M) { var m = {}; ((M.variants && M.variants.items) || []).forEach(function (v) { if (v && v.id != null) m[String(v.id)] = clean(v) || {}; }); return m; }
  var va = items(A), vb = items(B);
  Object.keys(vb).forEach(function (id) {
    if (!va[id]) out.variants.push({ key: id, change: 'added', kind: 'variant', name: vb[id].name || id });
    else { var f = fieldsChanged(va[id], vb[id], VARIANT_FIELDS); if (f.length) out.variants.push({ key: id, change: 'modified', kind: 'variant', name: vb[id].name || id, fields: f, before: pick(va[id], f), after: pick(vb[id], f) }); }
  });
  Object.keys(va).forEach(function (id) { if (!vb[id]) out.variants.push({ key: id, change: 'removed', kind: 'variant', name: va[id].name || id }); });

  // the data layer: schemas, entities and their fields, relations
  var dsa = byIdOf(A.schemas, normSchema), dsb = byIdOf(B.schemas, normSchema);
  dsb.order.forEach(function (id) {
    var b = dsb.by[id], a = dsa.by[id];
    if (!a) { out.schemas.push({ key: id, change: 'added', kind: 'schema', type: b.kind, name: b.name }); return; }
    var f = fieldsChanged(a, b, SCHEMA_FIELDS);
    if (f.length) out.schemas.push({ key: id, change: 'modified', kind: 'schema', type: b.kind, name: b.name, fields: f, before: pick(a, f), after: pick(b, f) });
  });
  dsa.order.forEach(function (id) { if (!dsb.by[id]) out.schemas.push({ key: id, change: 'removed', kind: 'schema', type: dsa.by[id].kind, name: dsa.by[id].name }); });
  var rawA = {}, rawB = {};
  (Array.isArray(A.entities) ? A.entities : []).forEach(function (e) { if (e && e.id != null && !own(rawA, String(e.id))) rawA[String(e.id)] = e; });
  (Array.isArray(B.entities) ? B.entities : []).forEach(function (e) { if (e && e.id != null && !own(rawB, String(e.id))) rawB[String(e.id)] = e; });
  var ea_ = byIdOf(A.entities, normEntity), eb_ = byIdOf(B.entities, normEntity);
  function ekind(e, S) { var s = S.by[e.schema]; return e.kind || (s && ENTITY_KIND[s.kind]) || undefined; }
  function fieldNames(e) { return fieldList(e).map(function (x) { return x.name; }).sort().join('\u0000'); }
  eb_.order.forEach(function (id) {
    var b = eb_.by[id], a = ea_.by[id];
    if (!a) { out.entities.push({ key: id, change: 'added', kind: 'entity', type: ekind(b, dsb), name: b.name, schema: b.schema, fieldCount: fieldList(rawB[id]).length }); return; }
    var f = fieldsChanged(a, b, ENTITY_FIELDS), fc = diffFields(rawA[id], rawB[id]);
    if (fc.count) f = f.concat(['fields']).sort(function (p, q) { var i = ENTITY_FIELDS.indexOf(p), j = ENTITY_FIELDS.indexOf(q); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j); });
    if (!f.length) return;
    var fv = f.filter(function (k) { return k !== 'fields'; });
    out.entities.push({ key: id, change: 'modified', kind: 'entity', type: ekind(b, dsb), name: b.name, schema: b.schema, fields: f, before: pick(a, fv), after: pick(b, fv), fieldChanges: fc.count ? fc : undefined });
    fc.added.forEach(function (x) { out.fields.push({ key: id + '.' + x.name, change: 'added', kind: 'field', entity: id, field: x.name, name: x.name, type: x.type, at: x.at }); });
    fc.changed.forEach(function (x) { out.fields.push({ key: id + '.' + x.name, change: 'modified', kind: 'field', entity: id, field: x.name, name: x.name, type: (rawB[id].fields || []).filter(function (y) { return y && String(y.name) === x.name; }).map(function (y) { return y.type; })[0], at: x.at, fields: x.fields, before: x.before, after: x.after }); });
    fc.removed.forEach(function (x) { out.fields.push({ key: id + '.' + x.name, change: 'removed', kind: 'field', entity: id, field: x.name, name: x.name, type: x.type, at: x.at }); });
  });
  ea_.order.forEach(function (id) {
    if (eb_.by[id]) return;
    var a = ea_.by[id];
    out.entities.push({ key: id, change: 'removed', kind: 'entity', type: ekind(a, dsa), name: a.name, schema: a.schema, fieldCount: fieldList(rawA[id]).length });
  });
  // a removed and an added entity of the same schema with the same field names (or the same name): most likely a rename
  out.entities.forEach(function (x) {
    if (x.change !== 'added') return;
    out.entities.forEach(function (y) {
      if (y.change !== 'removed' || y.renamedTo || x.renamedFrom || y.schema !== x.schema) return;
      var fx = fieldNames(rawB[x.key]), fy = fieldNames(rawA[y.key]);
      if ((fx && fx === fy) || (y.name && y.name === x.name)) { x.renamedFrom = y.key; y.renamedTo = x.key; }
    });
  });
  var ra = keyedRelations(A.relations), rb = keyedRelations(B.relations), rma = {}, rmb = {};
  ra.forEach(function (x) { rma[x.key] = x; }); rb.forEach(function (x) { rmb[x.key] = x; });
  rb.forEach(function (x) {
    var a = rma[x.key];
    if (!a) { out.relations.push({ key: x.key, change: 'added', kind: 'relation', from: x.from, to: x.to, relKind: x.relKind, k: x.k, name: x.value.label }); return; }
    var f = fieldsChanged(a.value, x.value, RELATION_FIELDS).filter(function (k) { return k !== 'kind'; });
    if (f.length) out.relations.push({ key: x.key, change: 'modified', kind: 'relation', from: x.from, to: x.to, relKind: x.relKind, k: x.k, name: x.value.label, fields: f, before: pick(a.value, f), after: pick(x.value, f) });
  });
  ra.forEach(function (x) { if (!rmb[x.key]) out.relations.push({ key: x.key, change: 'removed', kind: 'relation', from: x.from, to: x.to, relKind: x.relKind, k: x.k, name: x.value.label }); });

  // model-wide settings: one entry per changed field path (project.intro, view.startLevel, variants.label, legend …)
  SETTINGS.concat(['variants.label']).forEach(function (k) {
    var get = function (M) { return k === 'variants.label' ? clean(M.variants && M.variants.label) : clean(M[k]); };
    var a = get(A), b = get(B);
    if (same(a, b)) return;
    if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
      Object.keys(a).concat(Object.keys(b)).filter(function (x, i, all) { return all.indexOf(x) === i; }).sort().forEach(function (sub) {
        if (!same(a[sub], b[sub])) out.settings.push({ key: k + '.' + sub, change: a[sub] === undefined ? 'added' : b[sub] === undefined ? 'removed' : 'modified', before: a[sub], after: b[sub] });
      });
    } else out.settings.push({ key: k, change: a === undefined ? 'added' : b === undefined ? 'removed' : 'modified', before: a, after: b });
  });
  out.counts = counts(out);
  return out;
}

var KINDS = ['box', 'state', 'arrow', 'transition', 'scenario', 'variant', 'schema', 'entity', 'field', 'relation'];
function counts(d) {
  var c = {}, all = entries(d);
  KINDS.forEach(function (k) { c[k] = { added: 0, removed: 0, modified: 0 }; });
  all.forEach(function (x) { if (c[x.kind]) c[x.kind][x.change]++; });
  c.settings = d.settings.length;
  c.total = all.length + d.settings.length;
  return c;
}

// every element entry of a diff, in report order (a diff made before the data layer has no schemas, entities, fields, relations)
function entries(d) { return d.nodes.concat(d.edges, d.scenarios, d.variants, d.schemas || [], d.entities || [], d.fields || [], d.relations || []); }

// short human summary: "+2 boxes, −1 arrow, ~3 scenarios, ~1 entity, +1 field"
function summary(d) {
  var c = d.counts || counts(d), parts = [];
  var names = { box: ['box', 'boxes'], state: ['state', 'states'], arrow: ['arrow', 'arrows'], transition: ['transition', 'transitions'], scenario: ['scenario', 'scenarios'], variant: ['variant', 'variants'],
    schema: ['schema', 'schemas'], entity: ['entity', 'entities'], field: ['field', 'fields'], relation: ['relation', 'relations'] };
  [['added', '+'], ['removed', '−'], ['modified', '~']].forEach(function (ch) {
    Object.keys(names).forEach(function (k) { var n = c[k] && c[k][ch[0]]; if (n) parts.push(ch[1] + n + ' ' + names[k][n === 1 ? 0 : 1]); });
  });
  if (c.settings) parts.push('~' + c.settings + ' setting' + (c.settings === 1 ? '' : 's'));
  return parts.length ? parts.join(', ') : 'no architecture change';
}

/* A MODEL for compare mode: model B plus, as ghosts, the boxes and arrows that only model A has, and the schemas, entities,
   fields and relations that only A has (a removed field goes back into its entity at its place in A).
   Ghost boxes keep their A parent when that parent still exists in B (else they move up to the nearest ancestor that does).
   A ghost keeps only the references the merged model can resolve (a ref, states, code, reads / writes), so it stays valid.
   Returns { model, status } where status maps node ids and edge keys to 'added' | 'removed' | 'modified', and for the data
   layer: status.schemas[id], status.entities[id] ('modified' also when only fields changed), status.fields[entity][name],
   status.relationIndex[i] (the i-th entry of the merged model's relations). */
function overlay(A, B, d) {
  d = d || diff(A, B);
  var M = JSON.parse(JSON.stringify(B || {})), status = { nodes: {}, edges: {} };
  M.nodes = M.nodes || []; M.edges = M.edges || [];
  var inB = {}, cells = {};
  function cell(parent, at) { return String(parent == null ? '' : parent) + '|' + at[0] + ',' + at[1]; }
  M.nodes.forEach(function (n) { if (!n) return; inB[n.id] = true; if (Array.isArray(n.at)) cells[cell(n.parent, n.at)] = true; });
  var aBy = {}; ((A && A.nodes) || []).forEach(function (n) { if (n) aBy[n.id] = n; });
  d.nodes.forEach(function (x) { status.nodes[x.key] = x.change; });
  // ghost nodes, parents before children (A's order is parents-first only by convention, so sort by depth)
  function depth(n) { var k = 0, p = n; while (p && p.parent != null && aBy[p.parent] && k < 50) { p = aBy[p.parent]; k++; } return k; }
  d.nodes.filter(function (x) { return x.change === 'removed'; }).map(function (x) { return aBy[x.key]; }).filter(Boolean)
    .sort(function (a, b) { return depth(a) - depth(b); })
    .forEach(function (n) {
      var g = JSON.parse(JSON.stringify(n)), p = g.parent;
      while (p != null && !inB[p]) p = aBy[p] ? aBy[p].parent : null;
      if (p == null) delete g.parent; else g.parent = p;
      // keep its grid cell when it stays in the same box and the cell is still free; else let the layout place it
      if (Array.isArray(g.at) && p === n.parent && !cells[cell(p, g.at)]) cells[cell(p, g.at)] = true; else delete g.at;
      g.dashed = true;
      M.nodes.push(g); inB[g.id] = true;
    });
  var resolves = overlayData(A || {}, M, d, status, inB);
  d.edges.forEach(function (x) { status.edges[x.key] = x.change; });
  var removed = keyed(A && A.edges).filter(function (x) { return status.edges[x.key] === 'removed'; });
  removed.forEach(function (x) {
    var e = JSON.parse(JSON.stringify(A.edges[x.index]));
    if (!inB[e.from] || !inB[e.to]) return;
    e.dashed = true; useOnly(e, resolves); M.edges.push(e);
  });
  // ghost edges are appended after B's own edges, so their keys can shift: recompute keys on the merged list
  var merged = keyed(M.edges), nB = (B && B.edges ? B.edges.length : 0), edgeStatus = {};
  merged.forEach(function (x) {
    if (x.index >= nB) edgeStatus[x.key] = 'removed';
    else if (status.edges[x.key] && status.edges[x.key] !== 'removed') edgeStatus[x.key] = status.edges[x.key];
  });
  status.edges = edgeStatus;
  status.edgeIndex = merged.map(function (x) { return edgeStatus[x.key] || null; });
  return { model: M, status: status };
}
// keeps the reads / writes of a ghost edge that name data of the merged model
function useOnly(x, resolves) {
  ['reads', 'writes'].forEach(function (k) {
    if (!Array.isArray(x[k])) return;
    x[k] = x[k].filter(resolves); if (!x[k].length) delete x[k];
  });
}
// compare mode, the data layer: ghosts of what only A has merged into M (B's copy), and their status
function overlayData(A, M, d, status, inB) {
  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  status.schemas = {}; status.entities = {}; status.fields = {};
  (d.schemas || []).forEach(function (x) { status.schemas[x.key] = x.change; });
  (d.entities || []).forEach(function (x) { status.entities[x.key] = x.change; });
  (d.fields || []).forEach(function (x) { (status.fields[x.entity] = status.fields[x.entity] || {})[x.field] = x.change; });
  var aS = {}, aE = {}, inS = {}, inE = {};
  ((A && A.schemas) || []).forEach(function (s) { if (s && s.id != null && !aS[s.id]) aS[s.id] = s; });
  ((A && A.entities) || []).forEach(function (e) { if (e && e.id != null && !aE[e.id]) aE[e.id] = e; });
  (M.schemas || []).forEach(function (s) { if (s) inS[s.id] = true; });
  (M.entities || []).forEach(function (e) { if (e) inE[e.id] = e; });
  var ghostsOf = [];
  (d.schemas || []).forEach(function (x) {
    if (x.change !== 'removed' || !aS[x.key]) return;
    var g = clone(aS[x.key]);
    if (g['in'] != null && !inB[g['in']]) delete g['in'];
    (M.schemas = M.schemas || []).push(g); inS[g.id] = true;
  });
  (d.entities || []).forEach(function (x) {
    if (x.change !== 'removed' || !aE[x.key] || !inS[aE[x.key].schema]) return;
    var g = clone(aE[x.key]);
    g.dashed = true;
    (M.entities = M.entities || []).push(g); inE[g.id] = g; ghostsOf.push(g);
  });
  // a removed field of an entity both have: back in its place, after the field that comes before it in A
  var ghostFields = [];
  (d.fields || []).forEach(function (x) {
    var e = inE[x.entity], a = aE[x.entity];
    if (x.change !== 'removed' || !e || !a || !Array.isArray(a.fields)) return;
    var af = a.fields.filter(function (f) { return f && String(f.name) === x.field; })[0]; if (!af) return;
    var g = clone(af), list = e.fields = Array.isArray(e.fields) ? e.fields : [], at = 0, j = a.fields.indexOf(af);
    for (var p = j - 1; p >= 0; p--) { var prev = a.fields[p], k = prev ? list.map(function (f) { return f && String(f.name); }).indexOf(String(prev.name)) : -1; if (k >= 0) { at = k + 1; break; } }
    list.splice(at, 0, g); ghostFields.push(g);
  });
  function field(e, n) { return (e && Array.isArray(e.fields) ? e.fields : []).filter(function (f) { return f && String(f.name) === n; })[0]; }
  function resolves(r) {
    if (typeof r !== 'string') return false;
    var i = r.indexOf('.'), e = inE[i > 0 ? r.slice(0, i) : r];
    return !!e && (i < 0 || !!field(e, r.slice(i + 1)));
  }
  function tidy(f) {
    if (!f) return;
    if (f.ref !== undefined && !resolves(f.ref)) { delete f.ref; delete f.refLabel; delete f.onDelete; delete f.soft; }
    if (f.states !== undefined && !inB[f.states]) delete f.states;
  }
  ghostsOf.forEach(function (g) {
    if (g.code !== undefined) { var c = [].concat(g.code).filter(function (id) { return inB[id]; }); if (c.length) g.code = c; else delete g.code; }
    (Array.isArray(g.fields) ? g.fields : []).forEach(tidy);
    if (Array.isArray(g.indexes)) { g.indexes = g.indexes.filter(function (ix) { return ix && Array.isArray(ix.fields) && ix.fields.every(function (n) { return field(g, n); }); }); if (!g.indexes.length) delete g.indexes; }
  });
  ghostFields.forEach(tidy);
  var nB = (M.relations || []).length, ra = keyedRelations(A && A.relations), relStatus = {};
  (d.relations || []).forEach(function (x) { relStatus[x.key] = x.change; });
  ra.forEach(function (x) {
    if (relStatus[x.key] !== 'removed') return;
    var r = clone(A.relations[x.index]);
    if (!resolves(r.from) || !resolves(r.to)) return;
    (M.relations = M.relations || []).push(r);
  });
  // ghost relations come after B's own: keys recomputed on the merged list, as for edges
  var merged = keyedRelations(M.relations || []);
  status.relations = {};
  merged.forEach(function (x) {
    if (x.index >= nB) status.relations[x.key] = 'removed';
    else if (relStatus[x.key] && relStatus[x.key] !== 'removed') status.relations[x.key] = relStatus[x.key];
  });
  status.relationIndex = merged.map(function (x) { return status.relations[x.key] || null; });
  return resolves;
}

var api = { version: '0.2.0', clean: clean, diff: diff, diffSteps: diffSteps, diffFields: diffFields, counts: counts, summary: summary, entries: entries,
  keyed: keyed, keyedRelations: keyedRelations, overlay: overlay, kinds: KINDS.slice(),
  fields: { node: NODE_FIELDS, edge: EDGE_FIELDS, scenario: SCENARIO_FIELDS, step: STEP_FIELDS, schema: SCHEMA_FIELDS, entity: ENTITY_FIELDS, field: FIELD_PROPS, relation: RELATION_FIELDS } };
if (typeof module === 'object' && module.exports) module.exports = api;
root.archHistory = api;
})(typeof window !== 'undefined' ? window : this);
/* END HISTORY CORE */
