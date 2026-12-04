#!/usr/bin/env node
// Release helper for c4-model-agentic-plugin. No dependencies; Node 20 or later.
//
//   node .github/scripts/release.mjs check   [--tag vX.Y.Z]
//       The versions agree: .claude-plugin/plugin.json, mcp/package.json and a dated "## [X.Y.Z] - YYYY-MM-DD" section in
//       CHANGELOG.md (with --tag, or $GITHUB_REF_NAME on a tag, the tag is vX.Y.Z too). Without a tag a section still
//       "Unreleased" is fine: CI runs this on every push.
//   node .github/scripts/release.mjs package [--tag vX.Y.Z] [--out dist] [--worktree]
//       The release assets, in --out (default dist/):
//         c4-model-agentic-plugin-X.Y.Z.zip       the plugin as Claude Code loads it (claude --plugin-dir <folder>)
//         example-image-annotation-tool-X.Y.Z.zip  the example's pages: explorer, user stories, deck, history, brief
//         empty-explorer-X.Y.Z.html                an empty explorer, to start a model in the browser
//         SHA256SUMS.txt
//       Files come from git (`git ls-files`: what is committed, as it is on disk); --worktree adds untracked files, to
//       preview a release locally. Entries are sorted and dated with the commit's date ($SOURCE_DATE_EPOCH wins), so the
//       same commit gives the same bytes.
//   node .github/scripts/release.mjs notes   [--tag vX.Y.Z]
//       The release notes on stdout: the CHANGELOG section, what each download is, and how to install.
//
// Exit code: 0 ok, 1 a check failed, 2 usage.
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { deflateRawSync } from 'node:zlib';
import { createHash } from 'node:crypto';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const REPO = 'caviri/c4-model-agentic-plugin';
const args = process.argv.slice(2), cmd = args[0];
const opt = (name, dflt) => { const i = args.indexOf('--' + name); return i < 0 ? dflt : args[i + 1]; };
const flag = (name) => args.includes('--' + name);
const die = (msg, code = 1) => { console.error('ERROR    ' + msg); process.exit(code); };
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 });

function versions() {
  const plugin = JSON.parse(read('.claude-plugin/plugin.json')).version;
  const mcp = JSON.parse(read('mcp/package.json')).version;
  const market = (JSON.parse(read('.claude-plugin/marketplace.json')).plugins || []).map((p) => p.version).filter(Boolean);
  // the deck's build.py is copied into each project, so it stamps its pages with a constant
  const deck = (read('skills/project-deck/scripts/build.py').match(/^PLUGIN_VERSION = "([^"]+)"/m) || [])[1] || null;
  return { plugin, mcp, market, deck };
}
function tagArg() {
  const t = opt('tag', process.env.GITHUB_REF_TYPE === 'tag' ? process.env.GITHUB_REF_NAME : undefined);
  if (t !== undefined && !/^v\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(t)) die('the tag must look like v1.2.3 or v1.2.3-rc.1, not "' + t + '"', 2);
  return t;
}
// the CHANGELOG section of a version: { head, date, body } or null
function section(version) {
  const text = read('CHANGELOG.md').replace(/\r\n/g, '\n');
  const re = new RegExp('^## \\[' + version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\]([^\\n]*)\\n([\\s\\S]*?)(?=^## \\[|^\\[[^\\]]+\\]:|(?![\\s\\S]))', 'm');
  const m = text.match(re);
  if (!m) return null;
  const date = (m[1].match(/(\d{4}-\d{2}-\d{2})/) || [])[1] || null;
  return { head: m[1].replace(/^\s*[-–—]\s*/, '').trim(), date, body: m[2].trim() };
}

function check() {
  const tag = tagArg(), v = versions(), errs = [];
  if (v.mcp !== v.plugin) errs.push(`mcp/package.json is ${v.mcp}, .claude-plugin/plugin.json is ${v.plugin}: give both the same version`);
  v.market.forEach((m) => { if (m !== v.plugin) errs.push(`.claude-plugin/marketplace.json lists ${m}, plugin.json is ${v.plugin}`); });
  if (v.deck !== v.plugin) errs.push(`skills/project-deck/scripts/build.py has PLUGIN_VERSION = "${v.deck}", plugin.json is ${v.plugin}: the deck's pages are stamped with it`);
  const s = section(v.plugin);
  if (!s) errs.push(`CHANGELOG.md has no "## [${v.plugin}]" section`);
  if (tag !== undefined) {
    if (tag.replace(/^v/, '') !== v.plugin) errs.push(`the tag ${tag} does not match the version in .claude-plugin/plugin.json (${v.plugin}): tag v${v.plugin}, or change the version first`);
    if (s && !s.date) errs.push(`CHANGELOG.md: "## [${v.plugin}]" has no release date; write "## [${v.plugin}] - YYYY-MM-DD" before tagging`);
  }
  if (errs.length) { errs.forEach((e) => console.error('ERROR    ' + e)); process.exit(1); }
  console.log(`OK       version ${v.plugin}` + (tag ? `, tag ${tag}` : '') + (s ? `, CHANGELOG "${s.head || '(no date)'}"` : ''));
}

// ---- zip (deflate, UTF-8 names, unix permissions), deterministic
const CRC = new Uint32Array(256).map((_, i) => { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b) => { let r = 0xffffffff; for (const x of b) r = CRC[(r ^ x) & 0xff] ^ (r >>> 8); return (r ^ 0xffffffff) >>> 0; };
function zip(entries, when) {   // [{ name, data: Buffer, mode }] → Buffer
  const d = new Date(when * 1000);
  const time = (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1);
  const date = ((Math.max(1980, d.getUTCFullYear()) - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate();
  const parts = [], central = []; let off = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name, 'utf8'), raw = e.data, def = deflateRawSync(raw, { level: 9 });
    const store = def.length >= raw.length, body = store ? raw : def, crc = crc32(raw);
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(store ? 0 : 8, 8);
    h.writeUInt16LE(time, 10); h.writeUInt16LE(date, 12); h.writeUInt32LE(crc, 14); h.writeUInt32LE(body.length, 18); h.writeUInt32LE(raw.length, 22);
    h.writeUInt16LE(name.length, 26); h.writeUInt16LE(0, 28);
    parts.push(h, name, body);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE((3 << 8) | 20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(store ? 0 : 8, 10);
    c.writeUInt16LE(time, 12); c.writeUInt16LE(date, 14); c.writeUInt32LE(crc, 16); c.writeUInt32LE(body.length, 20); c.writeUInt32LE(raw.length, 24);
    c.writeUInt16LE(name.length, 28); c.writeUInt32LE(((e.mode || 0o100644) << 16) >>> 0, 38); c.writeUInt32LE(off, 42);
    central.push(c, name);
    off += 30 + name.length + body.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, end]);
}

function files(worktree) {
  const out = git('ls-files', '-z', '--cached', ...(worktree ? ['--others', '--exclude-standard'] : [])).split('\0').filter(Boolean);
  return [...new Set(out)].filter((f) => existsSync(join(ROOT, f)) && statSync(join(ROOT, f)).isFile() && !/(^|\/)(__pycache__|node_modules|\.DS_Store)(\/|$)/.test(f)).sort();
}
function pick(all, include, prefix, strip = '') {
  return all.filter((f) => include.some((p) => (p.endsWith('/') ? f.startsWith(p) : f === p)))
    .map((f) => ({ name: prefix + f.slice(strip.length), data: readFileSync(join(ROOT, f)), mode: /\.(sh|py|mjs)$/.test(f) && f.includes('/scripts/') ? 0o100755 : 0o100644 }));
}

function pkg() {
  const tag = tagArg(), v = versions().plugin;
  if (tag !== undefined && tag.replace(/^v/, '') !== v) die(`the tag ${tag} does not match the version ${v}; run "release.mjs check" first`);
  const out = resolve(ROOT, opt('out', 'dist')); mkdirSync(out, { recursive: true });
  const when = Number(process.env.SOURCE_DATE_EPOCH) || Number(git('log', '-1', '--format=%ct').trim());
  const all = files(flag('worktree'));
  const assets = [];
  const plugin = pick(all, ['.claude-plugin/', 'commands/', 'skills/', 'ontology/', 'LICENSE', 'README.md', 'INSTALL.md', 'CHANGELOG.md'], 'c4-model-agentic-plugin/');
  if (!plugin.some((e) => e.name.endsWith('/.claude-plugin/plugin.json'))) die('no .claude-plugin/plugin.json among the files');
  assets.push([`c4-model-agentic-plugin-${v}.zip`, zip(plugin, when), plugin.length]);
  const EX = 'examples/image-annotation-tool/communications/';
  const example = pick(all, [EX], 'image-annotation-tool/', EX);
  if (!example.some((e) => e.name === 'image-annotation-tool/architecture-explorer/index.html')) die('the example explorer is not built: ' + EX + 'architecture-explorer/index.html');
  assets.push([`example-image-annotation-tool-${v}.zip`, zip(example, when), example.length]);
  if (!all.includes('docs/playground/index.html')) die('docs/playground/index.html (the empty explorer) is missing');
  assets.push([`empty-explorer-${v}.html`, readFileSync(join(ROOT, 'docs/playground/index.html')), 1]);
  const sums = [];
  for (const [name, data, n] of assets) {
    writeFileSync(join(out, name), data);
    sums.push(createHash('sha256').update(data).digest('hex') + '  ' + name);
    console.log(`WROTE    ${name}  (${n} file${n === 1 ? '' : 's'}, ${(data.length / 1024).toFixed(0)} KB)`);
  }
  writeFileSync(join(out, 'SHA256SUMS.txt'), sums.join('\n') + '\n');
  console.log(`WROTE    SHA256SUMS.txt  (in ${out})`);
}

function notes() {
  const tag = tagArg(), v = versions().plugin, t = tag || 'v' + v, s = section(v);
  const prev = (() => { try { return execFileSync('git', ['describe', '--tags', '--abbrev=0', t + '^'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; } })();   // none before the first tag
  const lines = [];
  lines.push(s && s.body ? s.body : `Release ${t}.`, '');
  lines.push('## Downloads', '');
  lines.push('| File | What it is |', '|---|---|');
  lines.push(`| \`c4-model-agentic-plugin-${v}.zip\` | The Claude Code plugin: skills, commands, templates, scripts and the ontology. Unzip it and run \`claude --plugin-dir ./c4-model-agentic-plugin\`. |`);
  lines.push(`| \`example-image-annotation-tool-${v}.zip\` | The example's pages, to open from disk: the architecture explorer, the user stories, the project deck, the history and the brief. |`);
  lines.push(`| \`empty-explorer-${v}.html\` | An empty architecture explorer: open it, press ✎ edit, and build a model in the browser. |`);
  lines.push('| `SHA256SUMS.txt` | Checksums (`sha256sum -c SHA256SUMS.txt`). Every file also has a build provenance attestation: `gh attestation verify <file> -R ' + REPO + '`. |', '');
  lines.push('## Install', '');
  lines.push('From the marketplace (follows the default branch):', '', '```bash', `claude plugin marketplace add ${REPO}`, 'claude plugin install c4-model-agentic-plugin@c4-model-agentic-plugin', '```', '');
  lines.push(`This release only: unzip \`c4-model-agentic-plugin-${v}.zip\` and start Claude Code with \`claude --plugin-dir ./c4-model-agentic-plugin\`.`, '');
  lines.push(`The MCP server for ChatGPT and Claude: \`docker run --rm -p 7860:7860 ghcr.io/${REPO.split('/')[0]}/c4-explorer-mcp:${v}\`, then \`http://localhost:7860/mcp\`.`, '');
  if (prev) lines.push(`**Full changes**: https://github.com/${REPO}/compare/${prev}...${t}`, '');
  process.stdout.write(lines.join('\n'));
}

if (cmd === 'check') check();
else if (cmd === 'package') pkg();
else if (cmd === 'notes') notes();
else die('usage: node .github/scripts/release.mjs check|package|notes [--tag vX.Y.Z] [--out dist] [--worktree]', 2);
