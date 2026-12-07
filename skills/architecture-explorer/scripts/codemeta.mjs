#!/usr/bin/env node
// CodeMeta (https://codemeta.github.io/, version 3.0) and the explorer's model, both ways.
//
//   hints <codemeta.json | repository directory> [--json]
//     Reads a project's codemeta.json and prints what it says about C4 level 1: the software system (name,
//     description, owner, repository) as a model fragment to start from, and hints for level 2. These are hints, not
//     a model: codemeta.json describes the code base, not how it runs.
//       - programmingLanguage and runtimePlatform name technologies. Look in the deployment files for the
//         containers that run them; one language can run in several containers, and one container is one runtime.
//       - softwareRequirements are build dependencies, not external systems. An SDK among them (boto3, stripe) is a
//         lead: add the external system it talks to only where the code calls it at run time.
//       - maintainer, author and their affiliation give the owner. C4's owner is a team; a person's name is a lead.
//     With --json: { fragment, hints } on standard output.
//
//   export <model.js | page.html | graph> [--merge codemeta.json] [--repo url] [--out file]
//     Writes a codemeta.json for the system the model describes: name, description, codeRepository (source.repoUrl or
//     --repo), maintainer (the system's owner, as an organization), and relatedLink to the architecture graph when it
//     sits next to the model. Container technologies are not written: a technology (PostgreSQL, Spring MVC) is neither
//     a programming language nor a build dependency, and codemeta.json has no term for what runs where. With --merge, the values of
//     an existing codemeta.json win and only missing keys are added; the keys added are listed on standard error.
//     Without --out the JSON goes to standard output.
//
// The RDF graph the build writes links the same way: the model is schema:about a schema:SoftwareSourceCode whose
// schema:codeRepository is source.repoUrl, which is how codemeta.json identifies the code. The alignments of each C4
// term to CodeMeta, schema.org, DOAP and Wikidata are in ontology/alignments.ttl.
//
// Exit code: 0 = done, 1 = the input has nothing to use (no name), 2 = usage / unreadable input.
import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { resolve, dirname, join, relative, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

export const CODEMETA_CONTEXT = 'https://w3id.org/codemeta/3.0';

// SDK names in softwareRequirements that point at an external system (a lead to check in the code, never a box)
const SDK_HINTS = [
  [/^(boto3|botocore|aws-sdk|@aws-sdk\/.*|aws-cdk.*|software\.amazon\.awssdk.*)$/i, 'Amazon Web Services'],
  [/^(google-cloud-.*|@google-cloud\/.*|firebase.*|googleapis)$/i, 'Google Cloud'],
  [/^(azure-.*|@azure\/.*)$/i, 'Microsoft Azure'],
  [/^(stripe|@stripe\/.*)$/i, 'Stripe'],
  [/^(twilio)$/i, 'Twilio'],
  [/^(sendgrid|@sendgrid\/.*)$/i, 'SendGrid'],
  [/^(sentry-sdk|@sentry\/.*|raven)$/i, 'Sentry'],
  [/^(slack[-_]sdk|@slack\/.*|slackclient)$/i, 'Slack'],
  [/^(openai)$/i, 'OpenAI API'],
  [/^(anthropic|@anthropic-ai\/sdk)$/i, 'Anthropic API'],
  [/^(auth0.*|@auth0\/.*)$/i, 'Auth0'],
  [/^(okta.*|@okta\/.*)$/i, 'Okta'],
  [/^(github3\.py|pygithub|@octokit\/.*|octokit)$/i, 'GitHub API'],
];

const arr = (v) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);
const text = (v) => (typeof v === 'string' ? v.trim() : v && typeof v === 'object' ? String(v.name || v['@value'] || v.identifier || v['@id'] || '').trim() : '');
const slug = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'system';
const iri = (v) => { const s = text(v); return /^https?:\/\//.test(s) ? s : ''; };
// a requirement's name: "boto3>=1.26", {name: "stripe", version: "5"}, "https://pypi.org/project/requests"
const reqName = (r) => {
  let s = text(r); if (!s) return '';
  const m = /^https?:\/\/[^/]+\/(?:project\/|package\/|packages\/)?([^/?#]+)\/?$/.exec(s); if (m) s = m[1];
  return s.split(/[\s<>=!~;\[]/)[0];
};

// the owner a codemeta record suggests: maintainer first, then the authors' affiliation; organizations before people
function ownerOf(cm) {
  const people = [...arr(cm.maintainer), ...arr(cm.author), ...arr(cm.contributor)];
  const org = people.find((p) => p && typeof p === 'object' && /organi[sz]ation/i.test(String(p['@type'] || p.type || '')));
  if (org) return { owner: text(org), from: 'an organization among the maintainers or authors', person: false };
  for (const p of people) for (const a of arr(p && p.affiliation)) if (text(a)) return { owner: text(a), from: 'the affiliation of ' + (text(p) || 'an author'), person: false };
  const first = people.find((p) => text(p) || (p && (p.givenName || p.familyName)));
  if (first) return { owner: text(first) || [first.givenName, first.familyName].filter(Boolean).join(' '), from: 'the first maintainer or author', person: true };
  return null;
}

export function hintsFrom(cm, file = 'codemeta.json') {
  const name = text(cm.name);
  if (!name) return null;
  const repo = iri(cm.codeRepository) || iri(cm.url) || '';
  const own = ownerOf(cm);
  const id = slug(cm.identifier && !/^https?:/.test(text(cm.identifier)) ? text(cm.identifier) : name);
  const node = { id, type: 'system', name, desc: text(cm.description) || undefined };
  if (own) node.owner = own.owner;
  node.classifiedBy = 'ownership';
  node.evidence = file + ': one code base' + (repo ? ' (' + repo + ')' : '') + (own ? ', ' + (own.person ? 'maintained by ' : 'owned by ') + own.owner : '');
  const fragment = { project: { name, intro: text(cm.description) || undefined }, nodes: [node] };
  if (repo) fragment.source = { repoUrl: repo, branch: 'main' };

  const hints = [];
  const langs = arr(cm.programmingLanguage).map(text).filter(Boolean);
  const platforms = arr(cm.runtimePlatform).map(text).filter(Boolean);
  if (own && own.person) hints.push({ rule: 'owner', text: 'owner "' + own.owner + '" comes from ' + own.from + ': C4 ownership is a team. Ask who builds and runs it, and write the team.' });
  if (!own) hints.push({ rule: 'owner', text: 'no maintainer, author or affiliation: ask who owns the system (ownership, not hosting, decides between a system and a container).' });
  if (langs.length || platforms.length) hints.push({ rule: 'S7', text: 'technologies ' + [...langs, ...platforms].join(', ') + ': find the containers that run them in the deployment files (docker-compose, Dockerfiles, k8s). Each container has one runtime; a language is not a container.' });
  const reqs = arr(cm.softwareRequirements).map(reqName).filter(Boolean);
  if (reqs.length) {
    const leads = [];
    for (const r of reqs) for (const [re, sys] of SDK_HINTS) if (re.test(r) && !leads.some((l) => l.sys === sys)) leads.push({ sys, r });
    hints.push({ rule: 'S2', text: reqs.length + ' software requirement(s): build dependencies, not external systems or containers.' + (leads.length ? ' SDKs that point at an external system (add it only where the code calls it at run time): ' + leads.map((l) => l.sys + ' (' + l.r + ')').join(', ') + '.' : '') });
  }
  if (cm.applicationCategory || cm.keywords) hints.push({ rule: 'N1', text: 'category and keywords (' + [...arr(cm.applicationCategory), ...arr(cm.keywords)].map(text).filter(Boolean).slice(0, 8).join(', ') + ') can help the system description; they do not decide any type.' });
  return { fragment, hints };
}

export function codemetaFrom(model, { repo, graphLink } = {}) {
  const P = model.project || {}, nodes = Array.isArray(model.nodes) ? model.nodes : [];
  const sys = nodes.filter((n) => n.type === 'system');
  const main = sys.length === 1 ? sys[0] : null;
  const out = { '@context': CODEMETA_CONTEXT, '@type': 'SoftwareSourceCode', name: (main && main.name) || P.name };
  const desc = (main && main.desc) || P.intro; if (desc) out.description = desc;
  const code = repo || (model.source && model.source.repoUrl) || ''; if (code) out.codeRepository = code;
  if (main && main.owner) out.maintainer = { '@type': 'Organization', name: main.owner };
  if (graphLink) out.relatedLink = graphLink;
  return out;
}

function readJson(f) {
  const p = existsSync(f) && statSync(f).isDirectory() ? join(f, 'codemeta.json') : f;
  return { path: p, json: JSON.parse(readFileSync(p, 'utf8')) };
}

async function main(argv) {
  const [cmd, ...rest] = argv;
  const opt = (k) => { const i = rest.indexOf(k); return i >= 0 ? rest.splice(i, 2)[1] : undefined; };
  const usage = 'Usage: node codemeta.mjs hints <codemeta.json | dir> [--json]\n       node codemeta.mjs export <model.js | page.html | graph> [--merge codemeta.json] [--repo url] [--out file]';
  if (cmd === 'hints') {
    const json = rest.includes('--json'); const file = rest.find((a) => !a.startsWith('--'));
    if (!file) { console.error(usage); return 2; }
    let cm; try { cm = readJson(file); } catch (e) { console.error('Cannot read ' + file + ': ' + e.message); return 2; }
    const r = hintsFrom(cm.json, basename(cm.path));
    if (!r) { console.error(cm.path + ' has no name: nothing to start a model from.'); return 1; }
    if (json) { console.log(JSON.stringify(r, null, 2)); return 0; }
    console.log('FRAGMENT  level 1, to merge into model.js (check every value):');
    console.log(JSON.stringify(r.fragment, null, 2).split('\n').map((l) => '  ' + l).join('\n'));
    console.log('HINTS     ' + r.hints.length);
    for (const h of r.hints) console.log('  hint ' + h.rule.padEnd(5) + ' ' + h.text);
    return 0;
  }
  if (cmd === 'export') {
    const merge = opt('--merge'), repo = opt('--repo'), out = opt('--out');
    const file = rest.find((a) => !a.startsWith('--'));
    if (!file) { console.error(usage); return 2; }
    const { loadModel } = await import('./model-to-mermaid.mjs');
    let model; try { model = await loadModel(resolve(file)); } catch (e) { console.error('Cannot read ' + file + ': ' + e.message); return 2; }
    const dir = dirname(resolve(file)), graph = join(dir, 'architecture.jsonld');
    let graphLink;
    if (existsSync(graph)) graphLink = relative(out ? dirname(resolve(out)) : process.cwd(), graph).split('\\').join('/');
    const cm = codemetaFrom(model, { repo, graphLink });
    if (!cm.name) { console.error(file + ': no system or project name.'); return 1; }
    let result = cm;
    if (merge) {
      let old; try { old = readJson(merge).json; } catch (e) { console.error('Cannot read ' + merge + ': ' + e.message); return 2; }
      result = { ...old };
      const added = [];
      for (const [k, v] of Object.entries(cm)) if (result[k] === undefined) { result[k] = v; added.push(k); }
      console.error('ADDED     ' + (added.length ? added.join(', ') : 'nothing: every key is already there'));
    }
    const s = JSON.stringify(result, null, 2) + '\n';
    if (out) { writeFileSync(out, s); console.error('WROTE     ' + out); } else process.stdout.write(s);
    return 0;
  }
  console.error(usage); return 2;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error(e.stack || e.message); process.exit(2); });
}
