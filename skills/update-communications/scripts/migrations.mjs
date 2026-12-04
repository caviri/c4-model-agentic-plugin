// Format migrations for the data a communication carries: the explorer's MODEL (model.js) and the user stories
// (stories.js). Each migration recognises an old shape and rewrites it to the current one, in place; update-communications.mjs
// runs them in order and logs every one that applied. A page's own format (what its blocks hold) is stamped by its builder
// (<meta name="c4-page" content="explorer; format 1; …">); a model or stories file has no stamp, so a migration tests the
// shape itself.
//
// Adding one: when a field is renamed, reshaped or removed in references/data-model.md or stories-format.md, append an
// entry here, with `since` naming the commit or version that changed it, and raise PAGE_FORMAT in the builder if the page's
// blocks change too. Never remove an entry: an old communication may still need it.

export const MODEL_MIGRATIONS = [
  {
    id: 'model-rdf-object',
    since: '1e415ac (the C4 ontology and the lossless RDF round trip)',
    what: '`rdf` was the base IRI as a string; it is now an object { base, vocab, prefixes }',
    test: (m) => typeof m.rdf === 'string',
    apply: (m) => { m.rdf = m.rdf.trim() ? { base: m.rdf.trim() } : {}; if (!Object.keys(m.rdf).length) delete m.rdf; },
  },
];

// stories.js format 1 is the first one: nothing to migrate yet. The framework is the same as for models (see the test in
// the update-communications skill's references).
export const STORIES_MIGRATIONS = [];

// run a list of migrations on an object; returns the log ([{ id, what, since }]) of the ones that applied
export function migrate(obj, list) {
  const log = [];
  if (!obj || typeof obj !== 'object') return log;
  for (const mg of list) {
    let hit = false;
    try { hit = !!mg.test(obj); } catch (e) { hit = false; }
    if (!hit) continue;
    mg.apply(obj);
    log.push({ id: mg.id, what: mg.what, since: mg.since });
  }
  return log;
}
