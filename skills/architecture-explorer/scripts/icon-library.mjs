// Icons for the architecture explorer, shared by build-explorer.mjs, check-model.mjs, suggest-icons.mjs and check-roundtrip.mjs.
//   References (the `icon` field of nodes, edges, scenarios, schemas, entities; references/data-model.md, "Icons"):
//     'database'        a built-in name (the template's <script id="icons">, a subset of Tabler Icons)
//     'tabler:<name>'   any Tabler Icons icon (MIT); '<name>-filled' is its filled style
//     'si:<slug>'       a Simple Icons brand logo (CC0-1.0; the logo stays a trademark of its owner)
//     '<key>'           an entry of MODEL.icons (looked up first, whatever its form)
//     'img/icons/x.svg', 'https://…', 'data:image/svg+xml,…'   a file next to model.js, a URL, a data: URI (handled like images)
//   Library icons are resolved at build time, in this order: a local npm package (simple-icons, @tabler/icons, found in a
//   node_modules folder above the working directory, the output, the model or this script), then the pinned version below
//   from jsDelivr, cached on disk per version (cacheRoot()). Vendor cloud icon sets (AWS, Azure, GCP) are not open source:
//   they are neither bundled nor fetched; a model can still point `icon` at its own file.
import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { homedir } from 'node:os';
import vm from 'node:vm';

// pinned versions (published 2026-11-08, both): the same files on every machine and in every build
export const LIBRARIES = {
  tabler: { title: 'Tabler Icons', pkg: '@tabler/icons', version: '3.51.0', license: 'MIT, Tabler Icons', home: 'https://tabler.io/icons' },
  si: { title: 'Simple Icons', pkg: 'simple-icons', version: '16.37.0', license: 'CC0-1.0; logo is a trademark of its owner', home: 'https://simpleicons.org' },
};
export const CDN = 'https://cdn.jsdelivr.net/npm/';
const SI_INDEX = 'data/simple-icons.json';
export const cdnUrl = (lib, file, version = LIBRARIES[lib].version) => CDN + LIBRARIES[lib].pkg + '@' + version + '/' + file;
// where a library icon lives in its package
function iconFile(lib, name) {
  if (lib === 'si') return 'icons/' + name + '.svg';
  const m = /^(.+)-filled$/.exec(name);   // Tabler has no outline icon named *-filled: that is the filled style
  return m ? 'icons/filled/' + m[1] + '.svg' : 'icons/outline/' + name + '.svg';
}

// ---- references
const own = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
export const IMAGE_FILE = /\.(svg|png|jpe?g|gif|webp|avif)$/i;
// the page's own reading of a reference (ARCH_ICONS.parse in the template's icons block), mirrored for a template without it:
// { kind: name | tabler | si | path | url | data | key | bad, name?, builtin?, why? }
function pageParse(ref) {
  const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/, KEY = /^[A-Za-z0-9][\w.:-]{0,79}$/;
  if (typeof ref !== 'string' || !ref.trim()) return { kind: 'bad', why: 'an icon is a non-empty string' };
  if (/^\s*data:/i.test(ref)) return /^data:image\/(svg\+xml|png|jpeg|gif|webp|avif)[;,]/i.test(ref) ? { kind: 'data' } : { kind: 'bad', why: 'a data: URI must hold an image' };
  if (/^https?:\/\/[^\s\/]/i.test(ref)) return /[\s<>"]/.test(ref) ? { kind: 'bad', why: 'the URL has a space or a character a URL cannot hold' } : { kind: 'url' };
  const m = /^(tabler|si):(.*)$/.exec(ref);
  if (m) return m[1] === 'tabler' ? (NAME.test(m[2]) ? { kind: 'tabler', name: m[2], builtin: false } : { kind: 'bad', why: 'not tabler:<name>' }) : (/^[a-z0-9_]+$/.test(m[2]) ? { kind: 'si', name: m[2] } : { kind: 'bad', why: 'not si:<slug>' });
  if (/^[a-z][a-z0-9+.-]*:/i.test(ref) && !/^[a-z]:[\\\/]/i.test(ref)) return KEY.test(ref) ? { kind: 'key' } : { kind: 'bad', why: 'only tabler:, si:, https: and data: references are known' };
  if (IMAGE_FILE.test(ref.replace(/[?#].*$/, ''))) return /^[\/\\]/.test(ref) || ref.indexOf('\\') >= 0 || ref.split('/').indexOf('..') >= 0 || /[\s"<>]/.test(ref) ? { kind: 'bad', why: 'not a relative path next to model.js' } : { kind: 'path' };
  if (NAME.test(ref)) return { kind: 'name', name: ref, builtin: false };
  return KEY.test(ref) ? { kind: 'key' } : { kind: 'bad', why: 'names no icon' };
}
/* what a reference means here, as the page reads it (A: the template's window.ARCH_ICONS, which knows the built-in names):
   { kind, ref, name?, lib?, bare?, why? } with kind
     custom   a key of MODEL.icons (looked up first, whatever its form)
     builtin  a built-in name, or tabler:<built-in name>
     library  lib 'tabler' or 'si', name: what to fetch; bare: true for a name that is not built in ('kubernetes'), which the
              page reads as the Tabler icon of that name
     file · url (insecure: http) · data · key (no such key in MODEL.icons) · bad (why) */
export function parseIconRef(ref, custom, A) {
  if (typeof ref === 'string' && custom && own(custom, ref)) return { kind: 'custom', ref, name: ref };
  const P = A && typeof A.parse === 'function' ? A.parse(ref) : pageParse(ref);
  switch (P.kind) {
    case 'name': case 'tabler': return P.builtin ? { kind: 'builtin', ref, name: P.name } : { kind: 'library', lib: 'tabler', ref, name: P.name, bare: P.kind === 'name' };
    case 'si': return { kind: 'library', lib: 'si', ref, name: P.name };
    case 'path': return { kind: 'file', ref };
    case 'url': return { kind: 'url', ref, insecure: /^http:/i.test(ref) };
    case 'data': return { kind: 'data', ref };
    case 'key': return { kind: 'key', ref };
    default: return { kind: 'bad', ref, why: P.why || 'names no icon' };
  }
}

// every icon of a model: [{ where, owner, ref }]; where in check-model.mjs' style (Node "api", edges[3], Scenario "x", Schema "pg", Entity "tasks")
export function iconOwners(M) {
  const out = [], push = (where, o) => { if (o && typeof o === 'object' && o.icon !== undefined && o.icon !== '') out.push({ where, owner: o, ref: o.icon }); };
  const list = (v) => (Array.isArray(v) ? v : []);
  list(M && M.nodes).forEach((n) => n && push('Node "' + n.id + '"', n));
  list(M && M.edges).forEach((e, i) => push('edges[' + i + ']', e));
  list(M && M.scenarios).forEach((s) => s && push('Scenario "' + s.id + '"', s));
  list(M && M.schemas).forEach((s) => s && push('Schema "' + s.id + '"', s));
  list(M && M.entities).forEach((e) => e && push('Entity "' + e.id + '"', e));
  return out;
}
export const customIcons = (M) => (M && M.icons && typeof M.icons === 'object' && !Array.isArray(M.icons) ? M.icons : {});

// window.ARCH_ICONS of a page or a template (its <script id="icons">: the built-in set, parse(), sanitize()); null without it
export function iconsBlockCode(html) { return (String(html).match(/^<script id="icons">([\s\S]*?)<\/script>/m) || [])[1] || null; }
export function loadIcons(html) {
  const code = iconsBlockCode(html);
  if (!code) return null;
  try {
    const sb = { window: {} }; vm.createContext(sb); vm.runInContext(code, sb, { filename: 'icons.js', timeout: 2000 });
    const A = sb.window.ARCH_ICONS;
    return A && typeof A === 'object' && A.icons && typeof A.icons === 'object' ? A : null;
  } catch (e) { return null; }
}

// ---- SVG: what the page draws of an icon (svg, g and the basic shapes, their geometry, fill and stroke), and what is unsafe
export const SVG_MAX_BYTES = 64 * 1024;
const SHAPES = new Set(['svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon']);
const UNSAFE_EL = new Set(['script', 'foreignobject', 'iframe', 'object', 'embed', 'image', 'use', 'a', 'animate', 'animatemotion', 'animatetransform',
  'animatecolor', 'set', 'style', 'link', 'meta', 'base', 'handler', 'listener', 'feimage', 'audio', 'video', 'canvas', 'html', 'body', 'form', 'input']);
const ATTRS = new Set(['xmlns', 'viewbox', 'width', 'height', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'd', 'points', 'transform',
  'pathlength', 'preserveaspectratio', 'fill', 'fill-rule', 'fill-opacity', 'clip-rule', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin',
  'stroke-miterlimit', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-opacity', 'opacity', 'color', 'vector-effect', 'shape-rendering', 'style']);
const QUIET = /^(xmlns:.*|version|id|class|role|aria-.*|data-.*|xml:space|focusable|baseprofile|enable-background|overflow)$/;
// { errors: [], dropped: [] } for an icon's SVG text; errors: not an <svg>, too large, or something unsafe (a script, an event
// attribute, a link, an external reference); dropped: elements and attributes the page leaves out when it draws the icon
export function checkSvg(svg) {
  const errors = [], dropped = new Set();
  if (typeof svg !== 'string' || !svg.trim()) return { errors: ['svg is missing: an <svg …>…</svg> string'], dropped: [] };
  const bytes = Buffer.byteLength(svg);
  if (bytes > SVG_MAX_BYTES) errors.push('svg is ' + Math.round(bytes / 1024) + ' KB: an icon is drawn at 16 to 24 px, keep it under ' + SVG_MAX_BYTES / 1024 + ' KB (simplify its paths)');
  const body = svg.replace(/<\?xml[\s\S]*?\?>/g, '').replace(/<!--[\s\S]*?-->/g, '').trim();
  if (/<!DOCTYPE|<!ENTITY/i.test(body)) errors.push('svg declares a DOCTYPE or entities: not allowed');
  if (!/^<svg[\s>\/]/i.test(body) || !/<\/svg>$|\/>$/i.test(body)) errors.push('svg must be one <svg …>…</svg> element');
  for (const m of body.matchAll(/<\s*(\/?)\s*([A-Za-z][\w:.-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g)) {
    if (m[1]) continue;
    const el = m[2].toLowerCase().replace(/^svg:/, '');
    if (UNSAFE_EL.has(el)) { errors.push('svg contains <' + m[2] + '>: no scripts, styles, links, images or animations'); continue; }
    if (!SHAPES.has(el)) { dropped.add('<' + m[2] + '>'); continue; }
    for (const a of m[3].matchAll(/([^\s=\/"']+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"'>]+))?/g)) {
      const name = a[1].toLowerCase(), value = (a[2] || '').replace(/^["']|["']$/g, '');
      if (/^on/.test(name)) errors.push('svg has an event attribute (' + a[1] + '): not allowed');
      else if (/(^|:)href$|^src$/.test(name)) errors.push('svg has a link (' + a[1] + '): not allowed');
      else if (/javascript:|vbscript:|data:text|expression\s*\(|@import|behavior\s*:/i.test(value)) errors.push('svg has an unsafe value in ' + a[1]);
      else if (name === 'style' && /url\s*\(/i.test(value)) errors.push('svg has a style with url(…): not allowed');
      else if (/url\s*\(/i.test(value)) dropped.add(a[1] + '="url(…)"');
      else if (!ATTRS.has(name) && !QUIET.test(name)) dropped.add(a[1]);
    }
  }
  return { errors: [...new Set(errors)], dropped: [...dropped] };
}
// a library file as the page gets it: no XML prolog, comments, <title>, class or role; whitespace collapsed
export function normalizeSvg(text) {
  return String(text).replace(/<\?xml[\s\S]*?\?>/g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<title>[\s\S]*?<\/title>/gi, '')
    .replace(/\s(?:class|role)\s*=\s*"[^"]*"/g, '').replace(/>\s+</g, '><').replace(/\s+/g, ' ').replace(/\s+(\/?>)/g, '$1').trim();
}

// ---- where library files come from: a local package, the cache, the CDN
export function cacheRoot(override) {
  if (override) return resolve(override);
  if (process.env.C4_ICON_CACHE) return resolve(process.env.C4_ICON_CACHE);
  const home = homedir();
  if (process.platform === 'win32') return join(process.env.LOCALAPPDATA || join(home, 'AppData', 'Local'), 'c4-model-agentic-plugin', 'Cache', 'icons');
  if (process.platform === 'darwin') return join(home, 'Library', 'Caches', 'c4-model-agentic-plugin', 'icons');
  return join(process.env.XDG_CACHE_HOME || join(home, '.cache'), 'c4-model-agentic-plugin', 'icons');
}
const libDir = (root, lib, version) => join(root, LIBRARIES[lib].pkg.replace(/^@/, '').replace('/', '-') + '@' + version);
// a package in a node_modules folder above one of the directories (how Node finds it, without its "exports" map)
export function findPackage(pkg, dirs) {
  for (const d0 of dirs.filter(Boolean)) {
    for (let d = resolve(d0); ; d = dirname(d)) {
      const p = join(d, 'node_modules', ...pkg.split('/')), pj = join(p, 'package.json');
      if (existsSync(pj)) { try { const j = JSON.parse(readFileSync(pj, 'utf8')); if (j.name === pkg) return { dir: p, version: j.version }; } catch (e) { /* next */ } }
      if (dirname(d) === d) break;
    }
  }
  return null;
}
function readIf(file) { try { return existsSync(file) ? readFileSync(file, 'utf8') : null; } catch (e) { return null; } }
function writeAtomic(file, text) { mkdirSync(dirname(file), { recursive: true }); const tmp = file + '.' + process.pid + '.tmp'; writeFileSync(tmp, text); renameSync(tmp, file); }

// a library source: get(file) → { text, from: 'package' | 'cache' | 'download', version } | { missing } | { unavailable, why }
export function librarySource(lib, { noFetch = false, cache, dirs = [], timeoutMs = 20000 } = {}) {
  const L = LIBRARIES[lib], local = findPackage(L.pkg, dirs), root = cacheRoot(cache), state = { offline: null };
  async function get(file) {
    if (local) { const t = readIf(join(local.dir, ...file.split('/'))); if (t !== null) return { text: t, from: 'package', version: local.version }; }
    const cached = join(libDir(root, lib, L.version), ...file.split('/')), c = readIf(cached);
    if (c !== null) return { text: c, from: 'cache', version: L.version };
    if (noFetch) return { unavailable: true, why: 'not in the cache, and --no-fetch forbids the download' };
    if (state.offline) return { unavailable: true, why: 'not downloaded (' + state.offline + ')' };
    try {
      const r = await fetch(cdnUrl(lib, file), { signal: AbortSignal.timeout(timeoutMs) });
      if (r.status === 404) return { missing: true };
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const text = await r.text();
      try { writeAtomic(cached, text); } catch (e) { /* a read-only cache: use it once */ }
      return { text, from: 'download', version: L.version };
    } catch (e) { state.offline = String(e && e.cause && e.cause.code || e.message || e); return { unavailable: true, why: 'download failed: ' + state.offline }; }
  }
  return { lib, local, root, get, dir: libDir(root, lib, L.version) };
}

// the Simple Icons index (title, slug, hex, aliases, license of every logo): { icons, version, from }, or { icons: null, why }
export async function simpleIconsIndex(opts = {}) {
  const src = librarySource('si', opts), r = await src.get(SI_INDEX);
  if (!r.text) return { icons: null, why: r.missing ? 'no index in the package' : r.why, version: null, from: null };
  try { return { icons: JSON.parse(r.text), version: r.version, from: r.from }; } catch (e) { return { icons: null, why: 'the index does not parse: ' + e.message }; }
}

// resolves library references ('tabler:<name>', 'si:<slug>', a bare name that is not built in) to { svg, title, hex?, source,
// license }, keyed by the reference as written (the page looks it up so)
//   A: the template's ARCH_ICONS (which names are built in); returns { data: { ref: entry }, unresolved: { ref: why },
//   from: { package, cache, download }, versions: { tabler, si }, cacheDir }
export async function resolveLibraryIcons(refs, { A = null, noFetch = false, cache, dirs = [], concurrency = 8 } = {}) {
  const data = {}, unresolved = {}, from = { package: 0, cache: 0, download: 0 }, versions = {};
  const want = [...new Set(refs)].sort().map((ref) => parseIconRef(ref, null, A)).filter((p) => p.kind === 'library').map((p) => ({ ...p, kind: p.lib }));
  if (!want.length) return { data, unresolved, from, versions, cacheDir: cacheRoot(cache) };
  const src = { tabler: librarySource('tabler', { noFetch, cache, dirs }), si: librarySource('si', { noFetch, cache, dirs }) };
  let index = null;   // Simple Icons' titles, brand colours and licences (the index is not counted in `from`)
  if (want.some((p) => p.kind === 'si')) {
    const r = await src.si.get(SI_INDEX);
    if (r.text) { try { index = new Map(JSON.parse(r.text).map((x) => [x.slug, x])); } catch (e) { index = null; } }
  }
  const title = (p) => p.kind === 'si' ? ((index && index.get(p.name)) || {}).title || p.name : p.name.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());
  const queue = want.slice();
  async function one(p) {
    const meta = p.kind === 'si' && index ? index.get(p.name) : null;
    if (p.kind === 'si' && index && !meta && !src.si.local) { unresolved[p.ref] = 'no logo "' + p.name + '" in Simple Icons ' + LIBRARIES.si.version + ' (see simpleicons.org for the slug)'; return; }
    const file = iconFile(p.kind, p.name), r = await src[p.kind].get(file);
    if (r.missing) { unresolved[p.ref] = 'no icon "' + p.name + '" in ' + LIBRARIES[p.kind].title + ' ' + LIBRARIES[p.kind].version; return; }
    if (!r.text) { unresolved[p.ref] = r.why; return; }
    const svg = normalizeSvg(r.text), chk = checkSvg(svg);
    if (chk.errors.length) { unresolved[p.ref] = 'the file is not a plain icon: ' + chk.errors[0]; return; }
    const lic = LIBRARIES[p.kind].license + (meta && meta.license && meta.license.type && meta.license.type !== 'CC0-1.0' ? '; the logo\'s own licence: ' + meta.license.type : '');
    data[p.ref] = { svg, title: title(p), hex: meta && meta.hex ? meta.hex : undefined, source: cdnUrl(p.kind, file, r.version), license: lic };
    if (!data[p.ref].hex) delete data[p.ref].hex;
    from[r.from]++; versions[p.kind] = r.version;
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, async () => { while (queue.length) await one(queue.shift()); }));
  return { data, unresolved, from, versions, local: { tabler: src.tabler.local, si: src.si.local }, cacheDir: src.si.root };
}

// what a model needs from the libraries: its references to library icons that are neither in MODEL.icons nor built in
export function libraryRefs(M, A) {
  const custom = customIcons(M), out = new Set();
  for (const { ref } of iconOwners(M)) if (parseIconRef(ref, custom, A).kind === 'library') out.add(ref);
  return [...out].sort();
}

// the page's <script id="icon-data"> block, keys sorted (the same refs give the same bytes)
// at the start of a line, so that page code quoting the tag never matches; the JSON inside has every "</" escaped
export const ICON_DATA_BLOCK = /^<script id="icon-data">window\.ARCH_ICON_DATA = [\s\S]*?;<\/script>/m;
export function iconDataScript(data) {
  const o = {}; Object.keys(data || {}).sort().forEach((k) => { o[k] = data[k]; });
  const json = JSON.stringify(o).split('</').join('<\\/').split('\u2028').join('\\u2028').split('\u2029').join('\\u2029');
  return '<script id="icon-data">window.ARCH_ICON_DATA = ' + json + ';</script>';
}
