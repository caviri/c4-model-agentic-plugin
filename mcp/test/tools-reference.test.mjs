// The tool reference (skills/architecture-explorer/references/agent-tools.md, included in the docs) is generated from the
// template's tools block by scripts/list-tools.mjs: this fails when the file no longer says what the tools are.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO } from './helpers.mjs';

const script = join(REPO, 'skills/architecture-explorer/scripts/list-tools.mjs');

test('references/agent-tools.md is the reference list-tools.mjs writes from the template', async () => {
  const { toolsMarkdown, loadTools, REFERENCE } = await import(pathToFileURL(script).href);
  const T = loadTools(), md = toolsMarkdown(T), file = readFileSync(REFERENCE, 'utf8').replace(/\r\n/g, '\n');
  assert.equal(file, md, 'references/agent-tools.md is out of date: run node skills/architecture-explorer/scripts/list-tools.mjs --write');
  // every tool has its section, and every edit tool is also an operation of apply_edits
  for (const t of T.tools) assert.ok(md.includes('\n### ' + t.name + '\n'), t.name);
  const ops = T.find('apply_edits').inputSchema.properties.edits.items.anyOf.map((s) => s.properties.op.enum[0]);
  assert.deepEqual(ops.sort(), T.tools.filter((t) => t.needs.includes('edit') && !/^(apply_edits|undo_edit|redo_edit)$/.test(t.name)).map((t) => t.name).sort());
  // every schema is closed and every tool says what it is for
  for (const t of T.tools) { assert.equal(t.inputSchema.additionalProperties, false, t.name); assert.ok(t.description.length > 60, t.name); }
});
