// CodeMeta and the model (skills/architecture-explorer/scripts/codemeta.mjs): hints from a codemeta.json, a codemeta.json
// from a model, the merge that keeps existing values, and the schema:about link the RDF export writes.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { REPO } from './helpers.mjs';
import { hintsFrom, codemetaFrom, CODEMETA_CONTEXT } from '../../skills/architecture-explorer/scripts/codemeta.mjs';
import { validate, rdf } from '../lib/template.mjs';

const SCRIPT = join(REPO, 'skills/architecture-explorer/scripts/codemeta.mjs');
const CM = {
  '@context': CODEMETA_CONTEXT, '@type': 'SoftwareSourceCode', name: 'Image Annotation Tool', description: 'Annotate images in teams.',
  codeRepository: 'https://github.com/example/iat',
  author: [{ '@type': 'Person', givenName: 'Ada', familyName: 'L', affiliation: { '@type': 'Organization', name: 'Imaging Lab' } }],
  programmingLanguage: ['Python', 'TypeScript'], softwareRequirements: ['fastapi>=0.110', 'boto3', 'https://pypi.org/project/stripe'],
};

describe('codemeta hints', () => {
  test('the system, its owner from the affiliation, the repository; requirements are leads, not systems', () => {
    const { fragment, hints } = hintsFrom(CM);
    assert.equal(fragment.nodes.length, 1, 'only the system: no container or external system from codemeta.json');
    const sys = fragment.nodes[0];
    assert.equal(sys.type, 'system'); assert.equal(sys.owner, 'Imaging Lab'); assert.equal(sys.classifiedBy, 'ownership');
    assert.match(sys.evidence, /^codemeta\.json: /);
    assert.equal(fragment.source.repoUrl, 'https://github.com/example/iat');
    const s2 = hints.find((h) => h.rule === 'S2');
    assert.match(s2.text, /build dependencies/); assert.match(s2.text, /Amazon Web Services \(boto3\)/); assert.match(s2.text, /Stripe \(stripe\)/);
    assert.ok(hints.some((h) => h.rule === 'S7' && /a language is not a container/.test(h.text)));
  });
  test('the fragment passes the explorer validator', () => {
    const { fragment } = hintsFrom(CM);
    const r = validate(fragment);
    assert.deepEqual(r.errors, []);
  });
  test('a person as the only maintainer is a lead, and no name means nothing to start from', () => {
    const { hints } = hintsFrom({ name: 'x', maintainer: { '@type': 'Person', name: 'Ada' } });
    assert.ok(hints.some((h) => h.rule === 'owner' && /a team/.test(h.text)));
    assert.equal(hintsFrom({ description: 'no name' }), null);
  });
});

describe('codemeta export', () => {
  const model = { project: { name: 'Bank' }, source: { repoUrl: 'https://example.org/bank' },
    nodes: [{ id: 'ibs', type: 'system', name: 'Internet Banking System', desc: 'Lets customers bank online.', owner: 'Internet Banking team' },
      { id: 'api', type: 'container', parent: 'ibs', name: 'API', tech: 'Java', runtime: 'process' }] };
  test('name, description, repository and maintainer from the system', () => {
    const cm = codemetaFrom(model);
    assert.equal(cm['@context'], CODEMETA_CONTEXT); assert.equal(cm.name, 'Internet Banking System');
    assert.equal(cm.codeRepository, 'https://example.org/bank');
    assert.deepEqual(cm.maintainer, { '@type': 'Organization', name: 'Internet Banking team' });
    assert.equal(cm.programmingLanguage, undefined, 'a container technology is not a programming language');
  });
  test('--merge keeps the existing values and adds the missing keys', () => {
    const dir = mkdtempSync(join(tmpdir(), 'codemeta-'));
    writeFileSync(join(dir, 'model.js'), 'window.MODEL = ' + JSON.stringify(model) + ';');
    writeFileSync(join(dir, 'codemeta.json'), JSON.stringify({ '@context': CODEMETA_CONTEXT, name: 'Kept', license: 'MIT' }));
    const r = spawnSync(process.execPath, [SCRIPT, 'export', join(dir, 'model.js'), '--merge', join(dir, 'codemeta.json'), '--out', join(dir, 'out.json')], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const out = JSON.parse(readFileSync(join(dir, 'out.json'), 'utf8'));
    assert.equal(out.name, 'Kept'); assert.equal(out.license, 'MIT'); assert.equal(out.codeRepository, 'https://example.org/bank');
    assert.match(r.stderr, /ADDED\s+.*codeRepository/);
  });
  test('the RDF export says the model is about the code at source.repoUrl', () => {
    const nq = rdf(model, ['ntriples']).ntriples;
    assert.match(nq, /<https:\/\/schema\.org\/about> <https:\/\/example\.org\/bank>/);
    assert.match(nq, /<https:\/\/example\.org\/bank> <http:\/\/www\.w3\.org\/1999\/02\/22-rdf-syntax-ns#type> <https:\/\/schema\.org\/SoftwareSourceCode>/);
  });
});
