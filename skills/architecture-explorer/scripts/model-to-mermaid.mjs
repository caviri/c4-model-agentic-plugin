#!/usr/bin/env node
// The explorer's map as Mermaid text, without a browser: the template's <script id="mermaid"> block (window.archMermaid,
// the code the page's Mermaid panel runs), loaded with node:vm after the validator and the core (its edge lifting), so
// the text is the one the page shows for the same view. For a README, a pull request description or a wiki: GitHub,
// GitLab and most wikis draw ```mermaid blocks.
// Usage: node model-to-mermaid.mjs <model.js | page.html | graph.(ttl|jsonld|nt|nq|rete)> [--level N] [--open a,b]
//          [--variant id] [--syntax flowchart|c4] [--direction TB|LR] [--all] [--deployment [env]] [--out file] [--template explorer.html]
//   Without --level and --open: the model's opening view (view.open, else view.startLevel, else level 2).
//   --open a,b   exactly these boxes open (and the boxes around them), as #open= in the page's URL
//   --variant id only the boxes and relationships of that variant
//   --syntax     flowchart (default: open boxes as nested subgraphs, the explorer's colours) or c4 (Mermaid's C4Context,
//                C4Container or C4Component, chosen from the deepest level drawn, with technology and descriptions)
//   --all        one Markdown file: the system context, the containers, and what is inside each container (its
//                components), each diagram under a heading in a ```mermaid block; and, with a deployment, one
//                C4Deployment diagram per environment
//   --deployment [env]  the deployment of one environment (the first when no id follows) as Mermaid C4Deployment, as
//                the page's Deployment view draws it
//   Without --out the text goes to standard output. A graph is read as model-from-rdf.mjs reads it.
// Exit code: 0 = written, 1 = the model has errors (the page's validator), 2 = usage / unreadable input.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { DEFAULT_TEMPLATE, modelFromRdf } from './model-from-rdf.mjs';

const block = (html, id) => { const m = html.match(new RegExp('<script id="' + id + '">([\\s\\S]*?)</script>')); return m ? m[1] : null; };

// window.archMermaid (with archCore and validateArchModel) from the template, without a browser
export function loadArchMermaid(template = DEFAULT_TEMPLATE) {
  const html = readFileSync(template, 'utf8');
  const sb = { window: {}, Map, Set, Math, encodeURIComponent, decodeURIComponent }; vm.createContext(sb);
  for (const id of ['validator', 'core', 'mermaid']) {
    const code = block(html, id);
    if (!code) throw new Error('the template has no <script id="' + id + '"> block: ' + template);
    vm.runInContext(code, sb, { filename: id + '.js', timeout: 10000 });
  }
  return { archMermaid: sb.window.archMermaid, archCore: sb.window.archCore, validate: sb.window.validateArchModel };
}

// a model from model.js, a page (its MODEL block) or an RDF graph
export async function loadModel(file, { template = DEFAULT_TEMPLATE } = {}) {
  if (/\.(ttl|turtle|jsonld|json|nt|nq|rete)$/i.test(file)) return (await modelFromRdf(file, { template })).model;
  const text = readFileSync(file, 'utf8');
  const code = /<script id="model">/.test(text) ? block(text, 'model') : text;
  const sb = { window: {} }; vm.createContext(sb);
  vm.runInContext(code, sb, { filename: basename(file), timeout: 5000 });
  if (!sb.window.MODEL) throw new Error(file + ' does not set window.MODEL');
  return JSON.parse(JSON.stringify(sb.window.MODEL));
}

// the views of --all: the context, the containers, then each level-2 box with something inside it, opened on its own
export function allViews(core) {
  const out = [];
  for (const l of [1, 2]) if (l <= core.MAXL && core.NODES.some((n) => n.lv === l)) out.push({ heading: core.LEVEL_NAME[l], view: { level: l }, note: 'The map at level ' + l + '.' });
  core.NODES.filter((n) => n.lv === 2 && n.kids.length).forEach((n) => {
    const comps = n.kids.some((k) => k.t === 'component');
    out.push({ heading: (comps ? 'Components of ' : 'Inside ') + n.name, view: { open: [n.id] }, note: 'The map with ' + n.name + ' open.' });
  });
  return out;
}
export function markdownAll(A, archCore, model, { syntax = 'flowchart', direction = 'TB', variant = null, source = '' } = {}) {
  const C = archCore(model), name = (model.project && model.project.name) || 'Architecture';
  const parts = ['# ' + name + ' architecture', '',
    'Diagrams of the architecture explorer\'s map' + (source ? ', made from `' + source + '`' : '') + ' by model-to-mermaid.mjs. Each one is a view of the map: ' +
    'an arrow between boxes inside closed boxes is drawn between those boxes, and parallel arrows are merged into one labelled "first label +N" (or the relationships\' summary).' +
    (variant ? ' Only the boxes and relationships of the variant ' + variant + '.' : ''), ''];
  for (const s of allViews(C)) {
    const v = Object.assign({}, s.view, variant ? { variant } : {});
    parts.push('## ' + s.heading, '', s.note, '', '```mermaid', A.fromView(model, v, { syntax, direction, core: C }).replace(/\s+$/, ''), '```', '');
  }
  // the deployment: one C4Deployment diagram per environment
  (model.deployment && Array.isArray(model.deployment.environments) ? model.deployment.environments : []).forEach((env) => {
    const B = env && A.deployment ? A.deployment(model, env.id) : null;
    if (B) parts.push('## Deployment · ' + B.view.envName, '', 'Where the containers run in ' + B.view.envName + ': deployment nodes nested, the instances of containers and software systems on them, and the relationships between them.', '', '```mermaid', B.text.replace(/\s+$/, ''), '```', '');
  });
  return parts.join('\n');
}

// ---- command line
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const USAGE = 'Usage: node model-to-mermaid.mjs <model.js | page.html | graph.(ttl|jsonld|nt|rete)> [--level N] [--open a,b] [--variant id]\n' +
    '         [--syntax flowchart|c4] [--direction TB|LR] [--all] [--deployment [env]] [--out file] [--template explorer.html]';
  if (args.includes('--help') || args.includes('-h')) { console.log(USAGE); process.exit(0); }
  const VALUE = ['--level', '--open', '--variant', '--syntax', '--direction', '--out', '--template'], FLAGS = ['--all'];
  const o = {}, rest = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--deployment') { o.deployment = i + 1 < args.length && !args[i + 1].startsWith('--') && !/\.(js|html?|ttl|jsonld|nt|nq|rete)$/i.test(args[i + 1]) ? args[++i] : true; continue; }   // an environment id, or the first
    if (VALUE.includes(a)) { if (i + 1 >= args.length) { console.error(a + ' needs a value.\n' + USAGE); process.exit(2); } o[a.slice(2)] = args[++i]; }
    else if (FLAGS.includes(a)) o[a.slice(2)] = true;
    else if (a.startsWith('--')) { console.error('Unknown option ' + a + '.\n' + USAGE); process.exit(2); }
    else rest.push(a);
  }
  if (rest.length !== 1) { console.error(USAGE); process.exit(2); }
  const syntax = (o.syntax || 'flowchart').toLowerCase(), direction = (o.direction || 'TB').toUpperCase();
  if (!['flowchart', 'c4'].includes(syntax)) { console.error('--syntax is flowchart or c4.'); process.exit(2); }
  if (!['TB', 'TD', 'LR', 'BT', 'RL'].includes(direction)) { console.error('--direction is TB or LR (BT and RL work too).'); process.exit(2); }
  if (o.level != null && !/^[1-4]$/.test(o.level)) { console.error('--level is 1, 2, 3 or 4.'); process.exit(2); }
  const template = resolve(o.template || DEFAULT_TEMPLATE);
  let A, model;
  try { A = loadArchMermaid(template); } catch (e) { console.error('Cannot load the template: ' + e.message); process.exit(2); }
  try { model = await loadModel(rest[0], { template }); } catch (e) { console.error('Cannot read ' + rest[0] + ': ' + e.message); process.exit(2); }
  const chk = A.validate(model);
  if (chk.errors.length) { chk.errors.forEach((e) => console.error('ERROR    ' + e)); console.error('The model has ' + chk.errors.length + ' error(s): nothing written.'); process.exit(1); }
  const C = A.archCore(model);
  if (o.variant && !C.VCH.some((c) => C.VBY[c].id === o.variant)) { console.error('No variant "' + o.variant + '". Variants: ' + (C.VCH.map((c) => C.VBY[c].id).join(', ') || 'none') + '.'); process.exit(2); }
  const open = o.open != null ? o.open.split(',').map((s) => s.trim()).filter(Boolean) : null;
  const unknown = (open || []).filter((id) => !C.byId[id]);
  if (unknown.length) { console.error('No box with id ' + unknown.map((x) => '"' + x + '"').join(', ') + '.'); process.exit(2); }
  let text, what;
  if (o.deployment) {
    const envs = model.deployment && Array.isArray(model.deployment.environments) ? model.deployment.environments : [];
    if (!envs.length) { console.error('This model has no deployment.'); process.exit(2); }
    if (o.deployment !== true && !envs.some((e) => e && e.id === o.deployment)) { console.error('No environment "' + o.deployment + '". Environments: ' + envs.map((e) => e.id).join(', ') + '.'); process.exit(2); }
    const B = A.archMermaid.deployment(model, o.deployment === true ? null : o.deployment);
    text = B.text; what = 'C4Deployment, ' + B.nodes + ' items, ' + B.edges + ' arrows: ' + B.title;
  }
  else if (o.all) { text = markdownAll(A.archMermaid, A.archCore, model, { syntax, direction, variant: o.variant || null, source: basename(rest[0]) }); what = allViews(C).length + ' diagrams'; }
  else {
    const view = open ? { open } : o.level ? { level: +o.level } : null;
    const B = A.archMermaid.build(model, view ? Object.assign(view, o.variant ? { variant: o.variant } : {}) : (o.variant ? { variant: o.variant, open: A.archMermaid.view(model, null).open } : null), { syntax, direction, core: C });
    text = B.text; what = B.diagram + ', ' + B.nodes.length + ' boxes, ' + B.edges.length + ' arrows: ' + B.title;
    B.notes.forEach((n) => console.error('NOTE     ' + n));
  }
  if (o.out) {
    try { writeFileSync(o.out, text); } catch (e) { console.error('Cannot write ' + o.out + ': ' + e.message); process.exit(2); }
    console.log('WROTE    ' + o.out + '  (' + what + ')');
  } else process.stdout.write(text);
}
