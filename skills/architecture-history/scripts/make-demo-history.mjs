#!/usr/bin/env node
/* make-demo-history.mjs: builds a DEMONSTRATION git repository for the architecture-history skill, and the history the
   plugin's example ships with (examples/image-annotation-tool/communications/architecture-history/).

   It replays a made-up but coherent evolution of examples/image-annotation-tool, one basic function at a time, with the
   code, the model and its data layer growing together:

     1. sign in and upload image batches (direct commit)    6. PR #4  rejected tasks go back to the annotator  (v0.1)
     2. PR #1  one task per image, claim the next           7. PR #5  thumbnails: Redis, an RQ worker (2 commits)
     3. PR #2  draw boxes and submit                        8. PR #6  COCO export (2 commits; table export_jobs)
     4. PR #3  review: approve or reject                    9. data docs, export_jobs renamed exports  (v1.0)
     5. the task lifecycle drawn as a state machine        10. a code-only commit: the model is now stale
                                                           11. PR #7, open: e-mail the annotator on rejection

   The last model commit is the example exactly as it is (its model.js and code), so a page built from the example
   with this history shows "this page" as the last version. Files that several functions share (the compose file, the
   migration, the ORM models, the routers, the client, the pages, the README) arrive trimmed to what is built so far
   (CUTS below); every source path and line in each version's model points at that version's code (lines are carried
   through the trims exactly). Text files are written with LF endings, so the commits are the same on every machine.

   Everything in it is labelled as demo: the authors are fictional (example.invalid addresses), the dates are
   invented, the pull requests exist only as merge-commit messages and a local refs/pull/7/head ref. Build its
   history with --demo so the dataset and the page say so.

   Usage: node make-demo-history.mjs <new directory outside any repository> [--example <project dir>]
   Then:  node arch-history.mjs timeline --resolution merges --pr 7 --demo   (in that directory) */
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync, copyFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(n); return i >= 0 ? args.splice(i, 2)[1] : null; };
const example = resolve(flag('--example') || join(here, '..', '..', '..', 'examples', 'image-annotation-tool'));
const USAGE = 'Usage: node make-demo-history.mjs <new directory outside any repository> [--example <project dir>]';
if (args.some((a) => a === '--help' || a === '-h')) { console.log(USAGE); process.exit(0); }
const unknown = args.find((a) => a.startsWith('-'));
if (unknown) { console.error('Unknown option ' + unknown + '. ' + USAGE); process.exit(2); }
const dest = args[0] ? resolve(args[0]) : null;
if (!dest) { console.error(USAGE); process.exit(2); }
if (existsSync(dest) && readdirSync(dest).length) { console.error('Not empty: ' + dest); process.exit(2); }
const inRepo = spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd: existsSync(dest) ? dest : dirname(dest), encoding: 'utf8' });
if (inRepo.status === 0) { console.error('Refusing to create the demo inside an existing git repository: ' + inRepo.stdout.trim()); process.exit(2); }

const lf = (s) => s.replace(/\r\n/g, '\n');
const MODEL_PATH = 'communications/architecture-explorer/model.js';
const realText = lf(readFileSync(join(example, MODEL_PATH), 'utf8'));
const sb = { window: {} }; vm.createContext(sb); vm.runInContext(realText, sb);
const REAL = JSON.parse(JSON.stringify(sb.window.MODEL));
const clone = (x) => JSON.parse(JSON.stringify(x));

// ---- fictional people (example.invalid can never be a real address)
const P = {
  alex: ['Alex Example', 'alex@example.invalid'], bo: ['Bo Sample', 'bo@example.invalid'],
  chris: ['Chris Fixture', 'chris@example.invalid'], dana: ['Dana Placeholder', 'dana@example.invalid']
};
function git(argv, who, date, input) {
  const env = Object.assign({}, process.env, who ? { GIT_AUTHOR_NAME: who[0], GIT_AUTHOR_EMAIL: who[1], GIT_COMMITTER_NAME: who[0], GIT_COMMITTER_EMAIL: who[1] } : {},
    date ? { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } : {});
  const r = spawnSync('git', argv, { cwd: dest, encoding: 'utf8', env, input });
  if (r.status !== 0) { console.error('git ' + argv.join(' ') + ' failed: ' + r.stderr); process.exit(1); }
  return r.stdout.trim();
}

/* ---------------------------------------------------------------------------------------------------------------
   The functions, in the order they arrive. "-model" and "-scenario" steps change only the model (the code arrived the
   commit before): the thumbnail branch's second commit adds the worker's columns of images, the export branch's second
   commit adds the export walkthrough. */
const FEATURES = ['base', 'tasks', 'annotate', 'review', 'lifecycle', 'rework', 'thumbnails', 'thumbnails-model', 'export', 'export-scenario', 'docs'];
const upTo = (f) => new Set(FEATURES.slice(0, FEATURES.indexOf(f) + 1));

// ---- code: the feature each file arrives with (base when not listed; a folder covers what is under it)
const FILE_FEATURE = {
  'api/app/routes/tasks.py': 'tasks', 'api/app/state_machine.py': 'tasks', 'api/tests/': 'tasks', 'web/src/pages/AnnotatePage.tsx': 'tasks',
  'api/app/routes/annotations.py': 'annotate', 'web/src/components/BoundingBoxCanvas.tsx': 'annotate',
  'api/app/routes/reviews.py': 'review', 'web/src/pages/ReviewQueuePage.tsx': 'review',
  'worker/': 'thumbnails', 'api/app/queue.py': 'thumbnails',
  'api/app/routes/export.py': 'export', 'worker/jobs/export_coco.py': 'export', 'schemas/coco-export.schema.json': 'export',
  'schemas/annotation-vocabulary.ttl': 'docs', 'schemas/task.context.jsonld': 'docs'
};
const featureOf = (f) => { const hit = Object.keys(FILE_FEATURE).filter((k) => (k.endsWith('/') ? f.startsWith(k) : f === k)).sort((a, b) => b.length - a.length)[0]; return hit ? FILE_FEATURE[hit] : 'base'; };

/* ---- code: what a shared file holds before a feature arrives. Each cut names a line of the example's file (trimmed,
   matched from its start; nth: which match) and how many lines it covers (count, or 'eof'; back: blank lines before it).
   With f, the lines are left out while the feature is missing (or replaced by `with`, or edited by `sub`). With
   variants, the first variant whose feature is missing replaces them. */
const C = (f, at, o) => Object.assign({ f, at }, o || {});
const V = (at, variants, o) => Object.assign({ at, variants }, o || {});
const CUTS = {
  'docker-compose.yml': [
    C('thumbnails', 'redis:', { nth: 1, count: 2 }),
    C('thumbnails', 'worker:', { count: 11 }),
    C('thumbnails', 'redis:', { nth: 3, count: 5 }),
    V('mc mb --ignore-existing', [['thumbnails', ['      mc mb --ignore-existing local/$$S3_BUCKET_IMAGES']],
      ['export', ['      mc mb --ignore-existing local/$$S3_BUCKET_IMAGES local/$$S3_BUCKET_THUMBNAILS']]])
  ],
  '.env.example': [C('thumbnails', '# Redis (job queue', { count: 3 }), C('thumbnails', 'S3_BUCKET_THUMBNAILS='), C('export', 'S3_BUCKET_EXPORTS=')],
  'api/requirements.txt': [C('thumbnails', 'redis=='), C('thumbnails', 'rq=='), C('tasks', 'pytest==')],
  'api/app/main.py': [
    V('from app.routes import', [['tasks', ['from app.routes import images']], ['annotate', ['from app.routes import images, tasks']],
      ['review', ['from app.routes import annotations, images, tasks']], ['export', ['from app.routes import annotations, images, reviews, tasks']]]),
    C('tasks', 'app.include_router(tasks.router)'), C('annotate', 'app.include_router(annotations.router)'),
    C('review', 'app.include_router(reviews.router)'), C('export', 'app.include_router(export.router)')
  ],
  'api/app/models.py': [
    C('thumbnails', 'thumbnail_key: Mapped', { count: 3 }),
    C('tasks', 'class Task(Base):', { back: 2, count: 13 }),
    C('annotate', 'annotations: Mapped[list["Annotation"]]'), C('review', 'reviews: Mapped[list["Review"]]'),
    C('annotate', 'class Annotation(Base):', { back: 2, count: 11 }),
    C('review', 'class Review(Base):', { back: 2, count: 9 }),
    C('export', 'class Export(Base):', { back: 2, count: 'eof' }),
    C('docs', '__tablename__ = "exports"', { sub: ['"exports"', '"export_jobs"'] })
  ],
  'db/migrations/001_init.sql': [
    C('thumbnails', 'thumbnail_key TEXT,', { count: 3 }),
    C('tasks', '-- One task per image.', { back: 1, count: 11 }),
    C('annotate', '-- A labelled bounding box', { back: 1, count: 12 }),
    C('review', '-- Review history.', { back: 1, count: 10 }),
    C('export', '-- COCO export runs', { back: 1, count: 'eof' }),
    C('docs', 'CREATE TABLE exports (', { sub: ['exports', 'export_jobs'] })
  ],
  'api/app/routes/images.py': [
    V('from app import queue, storage', [['thumbnails', ['from app import storage']]]),
    V('from app.models import Image, Task, User', [['tasks', ['from app.models import Image, User']]]),
    C('thumbnails', '"thumbnail_url": storage.presigned_url'),
    V('"""Store each image in MinIO, create its pending task', [['tasks', ['    """Store each image in MinIO and record it."""']],
      ['thumbnails', ['    """Store each image in MinIO and create its pending task."""']]]),
    C('tasks', 'db.add(Task(image_id=image.id'),
    C('thumbnails', 'for image in created:', { back: 1, count: 2 })
  ],
  'api/app/storage.py': [C('thumbnails', 'BUCKET_THUMBNAILS ='), C('export', 'BUCKET_EXPORTS =')],
  'api/app/routes/tasks.py': [
    V('"""Annotation tasks:', [['annotate', ['"""Annotation tasks: listing and claiming."""']], ['rework', ['"""Annotation tasks: listing, claiming, submitting."""']]]),
    C('review', 'last_review = task.reviews[-1]'),
    C('annotate', '"annotations": [', { count: 4 }),
    C('review', '"last_review": last_review', { count: 2 }),
    C('annotate', 'def require_assignee(', { back: 2, count: 3 }),
    C('rework', 'mine: bool = False,'), C('rework', 'if mine:', { count: 2 }),
    C('annotate', '@router.post("/{task_id}/submit")', { back: 2, count: 13 }),
    C('rework', '@router.post("/{task_id}/reopen")', { back: 2, count: 'eof' })
  ],
  'api/app/state_machine.py': [
    C('annotate', 'SUBMIT = "submit"'), C('review', 'APPROVE = "approve"'), C('review', 'REJECT = "reject"'), C('rework', 'REOPEN = "reopen"'),
    C('annotate', '(TaskStatus.IN_PROGRESS, Action.SUBMIT)'), C('review', '(TaskStatus.SUBMITTED, Action.APPROVE)'),
    C('review', '(TaskStatus.SUBMITTED, Action.REJECT)'), C('rework', '(TaskStatus.REJECTED, Action.REOPEN)')
  ],
  'api/tests/test_state_machine.py': [
    V('def test_happy_path_ends_in_approved', [['annotate', ['def test_claim_starts_the_work():']], ['review', ['def test_happy_path_ends_in_submitted():']]]),
    C('annotate', 'status = next_status(status, Action.SUBMIT', { count: 2 }),
    C('review', 'status = next_status(status, Action.APPROVE', { count: 2 }),
    C('rework', 'def test_rejected_task_goes_back_to_in_progress', { back: 2, count: 5 }),
    V('(TaskStatus.PENDING, Action.SUBMIT, "annotator")', [['annotate', ['        (TaskStatus.IN_PROGRESS, Action.CLAIM, "annotator"),']]]),
    C('review', '(TaskStatus.IN_PROGRESS, Action.APPROVE, "reviewer")'), C('review', '(TaskStatus.APPROVED, Action.REJECT, "reviewer")'),
    C('rework', '(TaskStatus.APPROVED, Action.REOPEN, "annotator")'),
    C('review', 'def test_annotator_cannot_approve_own_work', { back: 2, count: 3 })
  ],
  'web/src/App.tsx': [
    C('tasks', 'import { AnnotatePage }'), C('review', 'import { ReviewQueuePage }'),
    C('tasks', 'annotator: "/annotate",'), C('review', 'reviewer: "/review",'),
    C('tasks', '{role === "annotator" && <Route'), C('review', '{role === "reviewer" && <Route')
  ],
  'web/src/api/client.ts': [
    C('annotate', 'export interface Box {', { count: 9 }),
    C('tasks', 'export interface Task {', { count: 16 }),
    C('thumbnails', 'thumbnail_url: string | null;'), C('annotate', 'annotations: Box[];'), C('review', 'last_review: {'),
    C('export', 'export interface ExportJob {', { count: 7 }),
    C('tasks', '// --- annotator ---', { count: 10 }),
    C('rework', 'export const listMyRejectedTasks'), C('annotate', 'export const saveAnnotations', { count: 2 }),
    C('annotate', 'export const submitTask'), C('rework', 'export const reopenTask'),
    C('review', '// --- reviewer ---', { count: 6 }),
    C('export', 'export const requestExport', { back: 1, count: 2 })
  ],
  'web/src/pages/AnnotatePage.tsx': [
    C('annotate', 'Box,'), C('rework', 'listMyRejectedTasks,'), C('rework', 'reopenTask,'), C('annotate', 'saveAnnotations,'), C('annotate', 'submitTask,'),
    C('annotate', 'import { BoundingBoxCanvas }'),
    V('/** Annotator view:', [['annotate', ['/** Annotator view: claim the next task and see its image. */']], ['rework', ['/** Annotator view: work on one task at a time. */']]]),
    C('annotate', 'const [boxes, setBoxes]'), C('annotate', 'const [label, setLabel]'), C('rework', 'const [rejected, setRejected]'),
    C('annotate', 'setBoxes(next?.annotations'), C('rework', 'setRejected(await listMyRejectedTasks());', { nth: 1 }),
    C('annotate', 'async function submit()', { back: 1, count: 6 }),
    C('rework', 'async function reopen(', { back: 1, count: 5 }),
    C('rework', '{task.last_review?.decision === "rejected"', { count: 3 }),
    C('annotate', '<label>', { count: 3 }),
    V('<BoundingBoxCanvas imageUrl', [['annotate', ['          <img src={task.image.url} alt={task.image.filename} />']]]),
    C('annotate', '<p>Drag to draw a box', { count: 5 }),
    C('rework', '<h2>Rejected (', { back: 1, count: 9 })
  ],
  'web/src/pages/AdminUploadPage.tsx': [
    V('import { FormEvent, useEffect, useState }', [['export', ['import { FormEvent, useState } from "react";']]]),
    V('import { ExportJob, getExport', [['export', ['import { uploadBatch } from "../api/client";']]]),
    C('export', 'const POLL_INTERVAL_MS', { count: 2 }),
    V('/** Admin view:', [['export', ['/** Admin view: upload a batch of images. */']]]),
    C('export', 'const [exportJob, setExportJob]'),
    C('export', '// The export is built by the worker', { back: 1, count: 6 }),
    V('{uploaded !== null && <p>', [['tasks', ['      {uploaded !== null && <p>{uploaded} images uploaded.</p>}']]]),
    C('export', '<h1>Export</h1>', { back: 1, count: 8 })
  ],
  'README.md': [
    V('| `admin`', [['export', ['| `admin`     | Uploads batches of images.                                                |']]]),
    C('tasks', '| `annotator`'), C('review', '| `reviewer`'),
    V('- `web/` - React', [['tasks', ['- `web/` - React single-page app (admin upload), served by nginx']],
      ['review', ['- `web/` - React single-page app (annotate, admin upload), served by nginx']]]),
    V('- `api/` - FastAPI service', [['tasks', ['- `api/` - FastAPI service: auth, images']], ['annotate', ['- `api/` - FastAPI service: auth, images, tasks']],
      ['review', ['- `api/` - FastAPI service: auth, images, tasks, annotations']], ['export', ['- `api/` - FastAPI service: auth, images, tasks, annotations, reviews']]]),
    V('- `worker/` - RQ worker', [['thumbnails', []], ['export', ['- `worker/` - RQ worker: thumbnails for uploaded images']]]),
    V('- `schemas/` - data documentation', [['export', []], ['docs', ['- `schemas/` - `coco-export.schema.json`: JSON Schema 2020-12 of the export file the worker writes']]], { count: 5 }),
    V('- PostgreSQL, Redis and MinIO', [['thumbnails', ['- PostgreSQL and MinIO come straight from public images']]]),
    C('tasks', '## Tests', { back: 1, count: 'eof' })
  ],
  'worker/main.py': [C('export', 'queue "exports"'), V('QUEUES = [', [['export', ['QUEUES = ["thumbnails"]']]])],
  'worker/clients.py': [C('export', 'BUCKET_EXPORTS =')],
  'api/app/queue.py': [C('export', 'exports_queue = Queue('), C('export', 'def enqueue_export(', { back: 2, count: 3 })],
  'worker/jobs/export_coco.py': [C('docs', '"UPDATE exports SET status = \'done\'', { sub: ['UPDATE exports', 'UPDATE export_jobs'] }),
    C('docs', 'text("UPDATE exports SET status = :status', { sub: ['UPDATE exports', 'UPDATE export_jobs'] })]
};

// a file as it is when the features `have` are built: its text, and where each line of the example's file went (-1: left out)
function materialize(rel, have) {
  const lines = lf(readFileSync(join(example, rel), 'utf8')).split('\n');
  const n = lines.length, gone = new Array(n).fill(false), put = new Array(n).fill(null), edit = new Array(n).fill(null);
  for (const c of CUTS[rel] || []) {
    let start = -1, seen = 0;
    for (let i = 0; i < n; i++) if (lines[i].trim().startsWith(c.at) && ++seen === (c.nth || 1)) { start = i; break; }
    if (start < 0) throw new Error(rel + ': no line starts with "' + c.at + '"' + (c.nth ? ' (match ' + c.nth + ')' : ''));
    let end = c.count === 'eof' ? n - 1 : start + (c.count || 1) - 1;
    if (c.count === 'eof') while (end > start && lines[end].trim() === '') end--;   // the file's last newline stays
    const from = start - (c.back || 0);
    let repl = null;
    if (c.variants) { const v = c.variants.find(([f]) => !have.has(f)); if (!v) continue; repl = v[1]; }
    else if (have.has(c.f)) continue;
    else if (c.sub) { for (let i = start; i <= end; i++) edit[i] = [c.sub[0], c.sub[1]]; continue; }
    else repl = c.with || null;
    for (let i = from; i <= end; i++) gone[i] = true;
    if (repl && repl.length) put[from + (c.back || 0)] = repl;
  }
  const out = [], map = new Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    if (put[i]) { map[i] = out.length; out.push(...put[i]); continue; }
    if (gone[i]) continue;
    map[i] = out.length; out.push(edit[i] ? lines[i].replace(edit[i][0], edit[i][1]) : lines[i]);
  }
  return { text: out.join('\n'), map };
}
function files(dir, base = '') {
  return readdirSync(dir).flatMap((n) => {
    const rel = base + n, abs = join(dir, n);
    if (rel === 'communications') return [];
    return statSync(abs).isDirectory() ? files(abs, rel + '/') : [rel];
  });
}
const ALL = files(example);
let MAPS = {};   // rel → line map of the code as last written
function writeCode(have) {
  MAPS = {};
  for (const rel of ALL) {
    if (!have.has(featureOf(rel))) continue;
    const to = join(dest, rel), m = materialize(rel, have);
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, m.text);
    MAPS[rel] = m.map;
  }
}

/* ---- models: the example's model minus what is not built yet, with the wording of the time, its source lines moved
   with the code */
const NODE_FEATURE = {
  annotator: 'tasks', 'annotate-page': 'tasks', tasks: 'tasks', sm: 'tasks',
  canvas: 'annotate', annotations: 'annotate', 'submit-task': 'annotate',
  reviewer: 'review', 'review-page': 'review', reviews: 'review',
  lifecycle: 'lifecycle', 'reopen-task': 'rework',
  worker: 'thumbnails', redis: 'thumbnails', queue: 'thumbnails',
  export: 'export', 'enqueue-export': 'export', coco: 'export'
};
const EDGE_FEATURE = { 'client>list-tasks': 'rework', 'st-rejected>st-in-progress': 'rework' };
// scenario steps by their number in the example's scenario (from 1)
const STEP_FEATURE = {
  upload: { thumbnails: [9, 10, 12, 13, 14, 15, 16, 17] },
  annotate: { annotate: [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24] },
  review: { thumbnails: [5], rework: [13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24] }
};
const SCENARIO_FEATURE = { upload: 'base', annotate: 'tasks', review: 'review', export: 'export-scenario' };
const SCHEMA_FEATURE = { rq: 'thumbnails', coco: 'export', vocab: 'docs', 'task-ld': 'docs' };
const ENTITY_FEATURE = {
  tasks: 'tasks', 'task-json': 'tasks', annotations: 'annotate', 'box-json': 'annotate', reviews: 'review', 'review-json': 'review',
  'bucket-thumbnails': 'thumbnails', 'job-thumbnail': 'thumbnails', exports: 'export', 'bucket-exports': 'export', 'job-export': 'export', 'export-json': 'export'
};
const FIELD_FEATURE = {   // entity → feature → its fields that arrive then
  images: { 'thumbnails-model': ['thumbnail_key', 'width', 'height'] },
  'image-json': { 'thumbnails-model': ['thumbnail_url'] },
  'task-json': { annotate: ['annotations'], review: ['last_review'] }
};
const NODE_IMAGES = { 'admin-page': 'export', 'annotate-page': 'rework' };   // the wireframes show the finished pages

// wording of the time: per node, scenario, schema or edge, the first entry whose feature is missing wins
const WORDS = ['', 'one', 'two', 'three', 'four', 'five', 'six'];
const NODE_TEXT = {
  admin: [['export', { sub: 'uploads batches', desc: 'Uploads batches of images. Role "admin" in the users table.' }]],
  annotator: [['annotate', { sub: 'claims tasks', desc: 'Claims the next pending task and sees its image.' }],
    ['rework', { desc: 'Claims a task, draws and labels bounding boxes on the image and submits it for review.' }]],
  iat: [['tasks', { sub: 'upload images', desc: 'Image upload for an annotation tool: admins sign in and upload batches of images, which are stored in MinIO.' }],
    ['annotate', { sub: 'upload · tasks', desc: 'Annotation tool in the making: each uploaded image gets exactly one task, which annotators claim one at a time.' }],
    ['review', { sub: 'upload · annotate', desc: 'Bounding-box annotation: each uploaded image gets exactly one task, on which an annotator draws labelled boxes.' }],
    ['export', { sub: 'annotate · review', desc: 'Bounding-box annotation with a review step. Each uploaded image gets exactly one task.' }]],
  api: [['tasks', { desc: 'Owns all business rules: login and image upload.' }],
    ['annotate', { desc: 'Owns all business rules: login, image upload and task claiming. The only writer of task status.' }],
    ['review', { desc: 'Owns all business rules: login, image upload, task claiming and annotations. The only writer of task status.' }],
    ['export', { desc: 'Owns all business rules: login, image upload, task claiming, annotations and review decisions. The only writer of task status.' }]],
  web: [['thumbnails', { 'notes.1': 'Images are NOT proxied: the browser fetches them straight from MinIO through presigned URLs.' }],
    ['export', { 'notes.1': 'Images and thumbnails are NOT proxied: the browser fetches them straight from MinIO through presigned URLs.' }]],
  postgres: [['tasks', { sub: 'users · images', desc: 'System of record: users and images.', 'notes.1': 'A CHECK constraint keeps the roles to admin, annotator and reviewer.', 'notes.2': null }],
    ['annotate', { sub: 'users · images · tasks', desc: 'System of record: users, images and tasks.', 'notes.1': 'CHECK constraints repeat the allowed task statuses.' }],
    ['review', { sub: 'users · tasks · boxes', desc: 'System of record: users, images, tasks and annotations.', 'notes.1': 'CHECK constraints repeat the allowed task statuses.' }],
    ['export', { desc: 'System of record: users, images, tasks, annotations and reviews.', 'notes.1': 'CHECK constraints repeat the allowed task statuses and review decisions.' }]],
  minio: [['thumbnails', { sub: 'images', desc: 'S3-compatible object storage with one bucket: the original images.' }],
    ['export', { sub: 'images · thumbnails', desc: 'S3-compatible object storage with two buckets: original images and thumbnails.' }]],
  'minio-init': [['thumbnails', { desc: 'One-shot container that creates the images bucket and exits. The API waits for it to complete successfully before starting.' }],
    ['export', { desc: 'One-shot container that creates the two buckets and exits. The API and the worker wait for it to complete successfully before starting.' }]],
  app: [['tasks', { 'notes.1': 'Mounts AdminUploadPage at /admin. This render relationship is not drawn as an arrow.' }],
    ['review', { 'notes.1': 'Mounts AnnotatePage or AdminUploadPage at /annotate or /admin. These render relationships are not drawn as arrows.' }]],
  'admin-page': [['export', { sub: 'upload batch', desc: 'Admin view: uploads a named batch of JPEG/PNG files.', notes: null }]],
  'annotate-page': [['annotate', { sub: 'claim · see the image', desc: 'Annotator view: claims the next task and shows its image.', notes: null }],
    ['rework', { sub: 'one task · boxes', desc: 'Annotator view: works on one task at a time, draws boxes and submits them.' }]],
  'review-page': [['thumbnails', { desc: 'Reviewer view: submitted tasks, the selected task read-only, and approve / reject buttons.', 'notes.1': null }]],
  client: [['tasks', { 'notes.1': null }]],
  'upload-batch': [['tasks', { sub: 'store · record', desc: 'For each file: stores it in MinIO and inserts the Image row.' }],
    ['thumbnails', { sub: 'store · create task', desc: 'For each file: stores it in MinIO, inserts the Image row and its pending Task.' }]],
  'image-to-dict': [['thumbnails', { desc: 'Serialises an Image and adds a presigned URL for the original.' }]],
  tasks: [['annotate', { sub: 'list · claim', desc: 'Listing and claiming annotation tasks.', notes: ['get_task_or_404() (line 31) is used by GET /api/tasks/{id}.'] }],
    ['review', { sub: 'claim · submit', desc: 'Listing, claiming and submitting annotation tasks. Also holds the helpers the annotation router reuses.',
      'notes.1': 'get_task_or_404() (line 31) is shared with the annotations router.' }],
    ['rework', { sub: 'claim · submit', desc: 'Listing, claiming and submitting annotation tasks. Also holds the helpers the annotation and review routers reuse.' }]],
  'list-tasks': [['rework', { sub: 'filter: status', desc: 'Lists tasks, optionally filtered by status. Any authenticated role may call it.' }]],
  sm: [['lifecycle', { desc: 'The annotation task lifecycle: which action moves a task from which status to which, and which role may perform it.' }]],
  models: [['tasks', { sub: 'SQLAlchemy · 2 tables', desc: 'SQLAlchemy models User and Image, with the engine and the per-request session from api/app/db.py.' }],
    ['annotate', { sub: 'SQLAlchemy · 3 tables', desc: 'SQLAlchemy models User, Image and Task, with the engine and the per-request session from api/app/db.py.' }],
    ['review', { sub: 'SQLAlchemy · 4 tables', desc: 'SQLAlchemy models User, Image, Task and Annotation, with the engine and the per-request session from api/app/db.py.' }],
    ['export', { sub: 'SQLAlchemy · 5 tables', desc: 'SQLAlchemy models User, Image, Task, Annotation and Review, with the engine and the per-request session from api/app/db.py.' }]],
  canvas: [['review', { desc: 'Shows an image with its boxes: dragging draws a new box and double-click removes one.' }]],
  worker: [['export', { sub: 'thumbnails', desc: 'Background worker that consumes the "thumbnails" queue from Redis and runs the job.' }]],
  redis: [['thumbnails-model', { sub: 'RQ queue: thumbnails', desc: 'Job queue between the API (producer) and the worker (consumer).' }],
    ['export', { sub: 'RQ queue: thumbnails', desc: 'Job queue between the API (producer) and the worker (consumer). One RQ queue for now: "thumbnails".' }]],
  wmain: [['export', { desc: 'Connects to Redis and runs an RQ Worker on the queue "thumbnails".' }]],
  thumb: [['thumbnails-model', { notes: null }]]
};
const API_ROUTERS = [['tasks', 2], ['annotate', 3], ['review', 4], ['export', 5]];
const SCENARIO_TEXT = {
  upload: [['tasks', { name: 'Upload a batch', desc: 'An admin uploads images. The API stores each one in MinIO and records it in PostgreSQL. All /api calls pass through the nginx proxy.' }],
    ['thumbnails', { name: 'Upload a batch', desc: 'An admin uploads images. The API stores them and creates one pending task per image. All /api calls pass through the nginx proxy.' }]],
  annotate: [['annotate', { name: 'Claim the next task', desc: 'An annotator asks for work: the oldest pending task is claimed for them and its image is shown. Status: pending → in_progress.',
    goal: 'Get the next image to annotate.', outcome: 'The task is in_progress and assigned to the annotator, whose page shows its image.',
    preconditions: ['Signed in with the annotator role: POST /api/tasks/next requires it.',
      'A task is pending, or the annotator already has one in progress; otherwise the API answers 404 "no pending tasks".'] }]],
  review: [['rework', { name: 'Review: reject or approve', desc: 'A reviewer rejects a submitted task with a comment, or approves it. Status: submitted → rejected, or submitted → approved.' }]]
};
const SCHEMA_TEXT = {
  pg: [['tasks', { desc: 'The system of record: two tables created by db/migrations/001_init.sql. The API maps them with SQLAlchemy models.' }],
    ['annotate', { desc: 'The system of record: three tables created by db/migrations/001_init.sql. The API maps them with SQLAlchemy models.' }],
    ['review', { desc: 'The system of record: four tables created by db/migrations/001_init.sql. The API maps them with SQLAlchemy models.' }],
    ['thumbnails', { desc: 'The system of record: five tables created by db/migrations/001_init.sql. The API maps them with SQLAlchemy models.' }],
    ['export', { desc: 'The system of record: five tables created once by db/migrations/001_init.sql. The API maps them with SQLAlchemy models; the worker uses plain SQL.' }]],
  buckets: [['thumbnails', { desc: 'The bucket minio-init creates (mc mb). An object is found by its key; PostgreSQL keeps the keys, never the bytes.' }],
    ['export', { desc: 'The two buckets minio-init creates (mc mb). An object is found by its key; PostgreSQL keeps the keys, never the bytes.' }]],
  rq: [['export', { desc: 'The job type the API enqueues and the worker runs. A job names its function by dotted path and carries one id; the worker reads everything else from PostgreSQL.' }]]
};
const EDGE_LABEL = {
  'admin>admin-page': [['export', 'uploads batches']],
  'annotator>annotate-page': [['annotate', 'claims the next task']],
  'annotate-page>client': [['annotate', 'claimNextTask'], ['rework', 'claim · save · submit']],
  'admin-page>client': [['export', 'uploadBatch']],
  'upload-batch>models': [['tasks', 'INSERT Image']],
  'image-to-dict>presigned-url': [['thumbnails', 'image URL']]
};
const STEP_TEXT = {   // scenario → step number → [feature, label]
  upload: { 7: [['tasks', 'add Image, flush']], 8: [['tasks', 'INSERT images · COMMIT']] },
  annotate: { 10: [['thumbnails', 'sign the image URL']] }
};
// while a feature is built but the next is not: what the page did before (the annotate page showed the plain image)
const INTERIM = [{ has: 'tasks', not: 'annotate',
  edges: [{ from: 'annotate-page', to: 'minio', label: 'GET image (presigned URL)', reads: ['bucket-images'] }],
  steps: { annotate: [{ after: 11, step: { from: 'annotate-page', to: 'minio', label: 'GET image (presigned URL)', reads: ['bucket-images'] } }] } }];
const INTRO = [
  ['tasks', 'Admins sign in and upload batches of images; the API stores each image in MinIO and records it in PostgreSQL. Start at the API service; the Dynamic tab walks through an upload, and the Data tab shows the tables and the bucket.'],
  ['annotate', 'Admins upload batches of images, and each image gets one annotation task that annotators claim one at a time. Start at the API service; the Dynamic tab walks through an upload and claiming a task.'],
  ['review', 'Humans draw labelled bounding boxes on images: an annotator claims a task, draws boxes and submits it. Start at the API service; the Dynamic tab walks through upload and annotate.'],
  ['lifecycle', 'Humans draw labelled bounding boxes on images, and every task is reviewed: a reviewer approves or rejects it. Start at the API service; the Dynamic tab walks through upload, annotate and review.'],
  ['rework', 'Humans draw labelled bounding boxes on images, and every task is reviewed: a reviewer approves or rejects it. Start at the API service, then open "Task lifecycle" to see the statuses a task moves through. The Dynamic tab walks through upload, annotate and review.'],
  ['thumbnails', 'Humans draw labelled bounding boxes on images; every task is reviewed, and a rejected task goes back to its annotator. Start at the API service, then open "Task lifecycle" to see the statuses a task moves through. The Dynamic tab walks through upload, annotate and review.'],
  ['export', 'Humans draw labelled bounding boxes on images; every task is reviewed, and a rejected task goes back to its annotator. Thumbnails are made in the background by a worker. Start at the API service, then open "Task lifecycle" to see the statuses a task moves through. The Dynamic tab walks through upload, annotate and review.'],
  ['export-scenario', 'Humans draw labelled bounding boxes on images; every task is reviewed before it can be exported as COCO JSON. Start at the API service, then open "Task lifecycle" to see the statuses a task moves through. The Dynamic tab walks through upload, annotate and review; the Data tab shows the tables, buckets, job messages and the COCO file, and which step reads or writes what.'],
  ['docs', 'Humans draw labelled bounding boxes on images; every task is reviewed before it can be exported as COCO JSON. Start at the API service, then open "Task lifecycle" to see the statuses a task moves through. The Dynamic tab walks through upload, annotate, review and export; the Data tab shows the tables, buckets, job messages and the COCO file, and which step reads or writes what.']
];
const firstMissing = (list, have) => (list || []).find(([f]) => !have.has(f));

function applyText(o, patch) {
  for (const [k, v] of Object.entries(patch)) {
    const m = /^notes\.(\d+)$/.exec(k);
    if (m) { if (!Array.isArray(o.notes)) continue; if (v === null) o.notes[+m[1]] = undefined; else o.notes[+m[1]] = v; continue; }
    if (v === null) delete o[k]; else o[k] = clone(v);
  }
  if (Array.isArray(o.notes)) { o.notes = o.notes.filter((x) => x !== undefined); if (!o.notes.length) delete o.notes; }
}
function without(M, ids) {
  const gone = new Set(ids);
  let grew = true;
  while (grew) { grew = false; for (const n of M.nodes) if (!gone.has(n.id) && gone.has(n.parent)) { gone.add(n.id); grew = true; } }
  M.nodes = M.nodes.filter((n) => !gone.has(n.id));
  M.edges = M.edges.filter((e) => !gone.has(e.from) && !gone.has(e.to));
  M.scenarios = M.scenarios.map((s) => Object.assign(s, { steps: s.steps.filter((st) => !gone.has(st.from) && !gone.has(st.to)) })).filter((s) => s.steps.length);
  if (M.defaultPins) M.defaultPins = M.defaultPins.filter((id) => !gone.has(id));
  for (const e of M.entities || []) {
    if (e.code !== undefined) { const c = [].concat(e.code).filter((id) => !gone.has(id)); if (c.length) e.code = c.length === 1 && !Array.isArray(e.code) ? c[0] : c; else delete e.code; }
    for (const f of e.fields || []) if (gone.has(f.states)) delete f.states;
  }
  // the deployment: instances of boxes not built yet go, then the nodes left empty, the relationships that named them,
  // and an environment with nothing left
  if (M.deployment && Array.isArray(M.deployment.environments)) {
    const prune = (list) => (list || []).filter((d) => {
      for (const k of ['containers', 'systems']) if (d[k]) { d[k] = d[k].filter((c) => !gone.has(c.of)); if (!d[k].length) delete d[k]; }
      if (d.nodes) { d.nodes = prune(d.nodes); if (!d.nodes.length) delete d.nodes; }
      return !!(d.containers || d.systems || d.nodes || (d.infra && d.infra.length));
    });
    const ids = (list, out) => { for (const d of list || []) { out.add(d.id); for (const c of (d.containers || []).concat(d.systems || [])) out.add(c.id || c.of); for (const x of d.infra || []) out.add(x.id); ids(d.nodes, out); } return out; };
    for (const env of M.deployment.environments) {
      env.nodes = prune(env.nodes);
      if (env.relationships) {
        const have = ids(env.nodes, new Set());
        env.relationships = env.relationships.filter((r) => have.has(r.from) && have.has(r.to));
        if (!env.relationships.length) delete env.relationships;
      }
    }
    M.deployment.environments = M.deployment.environments.filter((env) => env.nodes.length);
    if (!M.deployment.environments.length) delete M.deployment;
  }
  return M;
}
// removes entities (or, with fields, only those fields of an entity) and every ref, relation, read and write that names them
function dropEntities(M, ids, fields) {
  const del = new Set(ids), hit = (r) => { if (typeof r !== 'string') return false; const i = r.indexOf('.'), e = i > 0 ? r.slice(0, i) : r; return fields ? i > 0 && del.has(e) && fields.includes(r.slice(i + 1)) : del.has(e); };
  if (fields) for (const e of M.entities || []) {
    if (!del.has(e.id)) continue;
    e.fields = (e.fields || []).filter((f) => !fields.includes(f.name));
    if (e.indexes) { e.indexes = e.indexes.filter((ix) => !(ix.fields || []).some((f) => fields.includes(f))); if (!e.indexes.length) delete e.indexes; }
  }
  else M.entities = (M.entities || []).filter((e) => !del.has(e.id));
  for (const e of M.entities || []) for (const f of e.fields || []) if (hit(f.ref)) { delete f.ref; delete f.refLabel; delete f.soft; delete f.onDelete; }
  if (M.relations) M.relations = M.relations.filter((r) => !hit(r.from) && !hit(r.to));
  for (const x of M.edges.concat(...M.scenarios.map((s) => s.steps))) for (const k of ['reads', 'writes']) if (Array.isArray(x[k])) { x[k] = x[k].filter((r) => !hit(r)); if (!x[k].length) delete x[k]; }
  return M;
}
// a table under another id and name: every ref, relation, read and write follows it
function renameEntity(M, from, to, name) {
  const e = (M.entities || []).find((x) => x.id === from);
  if (e) { e.id = to; if (name) e.name = name; }
  const re = (r) => (typeof r === 'string' && (r === from || r.startsWith(from + '.')) ? to + r.slice(from.length) : r);
  for (const x of M.entities || []) for (const f of x.fields || []) if (f.ref) f.ref = re(f.ref);
  for (const r of M.relations || []) { r.from = re(r.from); r.to = re(r.to); }
  for (const x of M.edges.concat(...M.scenarios.map((s) => s.steps))) for (const k of ['reads', 'writes']) if (Array.isArray(x[k])) x[k] = x[k].map(re);
  return M;
}
// every path:line of the model follows the code: line n of the example's file is line map[n-1]+1 of this version's
function reline(M) {
  // a line without a path of its own (an entity's field) is in the file of the nearest object above it that has one
  const walk = (o, where, inherited) => {
    if (Array.isArray(o)) return o.forEach((x, i) => walk(x, where + '[' + i + ']', inherited));
    if (!o || typeof o !== 'object') return;
    const path = typeof o.path === 'string' && o.path ? o.path : inherited;
    if (typeof o.line === 'number' && path) {
      const map = MAPS[path];
      if (!map) throw new Error(where + ': ' + path + ' is not in this version\'s code');
      const to = map[o.line - 1];
      if (to === undefined || to < 0) throw new Error(where + ': ' + path + ':' + o.line + ' is left out of this version\'s code');
      o.line = to + 1;
    }
    if (typeof o.path === 'string' && o.line === undefined && o.path && !o.path.endsWith('/') && !MAPS[o.path] && !/^https?:/.test(o.path)) throw new Error(where + ': ' + o.path + ' is not in this version\'s code');
    for (const [k, v] of Object.entries(o)) if (v && typeof v === 'object') walk(v, where + '.' + k, path);
  };
  walk(M, 'model', null);
  // "(line N)" in a box's notes names a line of the box's own file
  for (const n of M.nodes) if (n.notes && MAPS[n.path]) n.notes = n.notes.map((t) => t.replace(/\(line (\d+)\)/g, (m, l) => { const to = MAPS[n.path][+l - 1]; return to >= 0 ? '(line ' + (to + 1) + ')' : m; }));
  return M;
}

function modelAt(have) {
  if (have.has('docs')) return REAL;
  const M = clone(REAL);
  without(M, Object.keys(NODE_FEATURE).filter((id) => !have.has(NODE_FEATURE[id])));
  M.edges = M.edges.filter((e) => !(EDGE_FEATURE[e.from + '>' + e.to] && !have.has(EDGE_FEATURE[e.from + '>' + e.to])));
  // scenarios: the steps that exist, with the words of the time
  M.scenarios = M.scenarios.filter((s) => have.has(SCENARIO_FEATURE[s.id] || 'base'));
  const real = (id) => REAL.scenarios.find((s) => s.id === id);
  for (const s of M.scenarios) {
    const R = real(s.id), skip = new Set();
    for (const [f, nums] of Object.entries(STEP_FEATURE[s.id] || {})) if (!have.has(f)) nums.forEach((k) => skip.add(k));
    const steps = [];
    R.steps.forEach((st, i) => {
      const k = i + 1;
      if (skip.has(k)) return;
      const cur = s.steps.find((x) => x.from === st.from && x.to === st.to && x.label === st.label);
      if (!cur) return;   // an end is not built yet
      const c = clone(cur), t = firstMissing((STEP_TEXT[s.id] || {})[k], have);
      if (t) c.label = t[1];
      steps.push(c);
      for (const I of INTERIM) if (have.has(I.has) && !have.has(I.not)) for (const x of (I.steps[s.id] || [])) if (x.after === k) steps.push(clone(x.step));
    });
    s.steps = steps;
    const t = firstMissing(SCENARIO_TEXT[s.id], have); if (t) applyText(s, t[1]);
  }
  M.scenarios = M.scenarios.filter((s) => s.steps.length);
  for (const I of INTERIM) if (have.has(I.has) && !have.has(I.not)) M.edges.push(...clone(I.edges));
  for (const e of M.edges) { const t = firstMissing(EDGE_LABEL[e.from + '>' + e.to], have); if (t) e.label = t[1]; }
  // the data layer
  M.schemas = M.schemas.filter((s) => !(SCHEMA_FEATURE[s.id] && !have.has(SCHEMA_FEATURE[s.id])));
  const lostSchemas = new Set(REAL.schemas.map((s) => s.id).filter((id) => !M.schemas.some((s) => s.id === id)));
  dropEntities(M, (M.entities || []).filter((e) => lostSchemas.has(e.schema) || (ENTITY_FEATURE[e.id] && !have.has(ENTITY_FEATURE[e.id]))).map((e) => e.id));
  for (const [id, byF] of Object.entries(FIELD_FEATURE)) for (const [f, names] of Object.entries(byF)) if (!have.has(f)) dropEntities(M, [id], names);
  for (const s of M.schemas) { const t = firstMissing(SCHEMA_TEXT[s.id], have); if (t) applyText(s, t[1]); }
  if (!have.has('docs') && (M.entities || []).some((e) => e.id === 'exports')) renameEntity(M, 'exports', 'export-jobs', 'export_jobs');
  // the boxes' words
  for (const n of M.nodes) { const t = firstMissing(NODE_TEXT[n.id], have); if (t) applyText(n, t[1]); if (NODE_IMAGES[n.id] && !have.has(NODE_IMAGES[n.id])) delete n.images; }
  // a step shows a page's wireframe only once the page is finished too
  const early = new Set(Object.entries(NODE_IMAGES).filter(([, f]) => !have.has(f)).flatMap(([id]) => REAL.nodes.find((n) => n.id === id).images.map((x) => x.src)));
  for (const s of M.scenarios) for (const st of s.steps) if (st.images) { st.images = st.images.filter((im) => !early.has(im.src)); if (!st.images.length) delete st.images; }
  const api = M.nodes.find((n) => n.id === 'api');
  if (api) {
    const k = (firstMissing(API_ROUTERS, have) || [null, 6])[1];
    if (api.notes) api.notes = api.notes.map((t) => t.replace('registers six routers', 'registers ' + WORDS[k] + ' routers'));
    if (!have.has('thumbnails')) { api.tech = api.tech.filter((t) => t !== 'RQ'); api.notes = (api.notes || []).filter((t) => !/enqueues background jobs/.test(t)); }
  }
  const iat = M.nodes.find((n) => n.id === 'iat');
  if (iat && !have.has('thumbnails')) iat.notes[0] = 'Everything runs from one docker-compose.yml; there are no external systems. PostgreSQL and MinIO come from public images.';
  M.project.intro = (firstMissing(INTRO, have) || [null, REAL.project.intro])[1];
  return reline(M);
}
function write(M) {
  mkdirSync(join(dest, dirname(MODEL_PATH)), { recursive: true });
  writeFileSync(join(dest, MODEL_PATH), M === REAL ? realText : 'window.MODEL = ' + JSON.stringify(M, null, 2) + ';\n');
  // the images the model names (img/… next to model.js) go with it, so every version of the demo builds
  const imgs = new Set(JSON.stringify(M).match(/"src":"[^"]+"/g) || []);
  for (const m of imgs) {
    const src = m.slice(7, -1), from = join(example, dirname(MODEL_PATH), src);
    if (/^[a-z][a-z0-9+.-]*:/i.test(src) || !existsSync(from)) continue;
    mkdirSync(dirname(join(dest, dirname(MODEL_PATH), src)), { recursive: true });
    const b = readFileSync(from); writeFileSync(join(dest, dirname(MODEL_PATH), src), b.includes(0) ? b : lf(b.toString('utf8')));
  }
}
const at = (f) => { const have = upTo(f); writeCode(have); write(modelAt(have)); };

// ---- the history
mkdirSync(dest, { recursive: true });
git(['init', '-q', '-b', 'main']);
git(['config', 'core.autocrlf', 'false']);
git(['config', 'commit.gpgsign', 'false']);
git(['config', 'tag.gpgsign', 'false']);
const commit = (who, date, msg) => { git(['add', '-A']); git(['commit', '-q', '-m', msg], who, date); return git(['rev-parse', 'HEAD']); };
const merge = (branch, n, title, date) => git(['merge', '-q', '--no-ff', branch, '-m', 'Merge pull request #' + n + ' from demo/' + branch, '-m', title], P.alex, date);
const branch = (name) => git(['checkout', '-q', '-b', name]);
const main = () => git(['checkout', '-q', 'main']);

at('base');
commit(P.alex, '2026-09-01T09:12:00+02:00', 'Sign in and upload image batches\n\nFastAPI service with JWT login and one demo user per role, a React page for admins to upload a named batch\nof JPEG/PNG files, MinIO for the originals and PostgreSQL for the users and images. Includes the\narchitecture model (explorer model.js).');

branch('feature/tasks');
at('tasks');
commit(P.bo, '2026-09-08T10:40:00+01:00', 'Create one task per uploaded image; annotators claim the next\n\nThe annotate page asks POST /api/tasks/next for the oldest pending task (SELECT … FOR UPDATE SKIP LOCKED)\nand shows its image. Task statuses go through a small state machine module, with unit tests.');
main(); merge('feature/tasks', 1, 'Annotation tasks: one per image, claim the next', '2026-09-09T09:30:00+02:00');

branch('feature/annotate');
at('annotate');
commit(P.chris, '2026-09-15T16:05:00-04:00', 'Draw labelled boxes on the task image and submit for review\n\nBoundingBoxCanvas draws and removes boxes in original-image pixels; PUT /api/tasks/{id}/annotations replaces\nthem while the task is in progress, and POST /api/tasks/{id}/submit refuses an empty task (422).');
main(); merge('feature/annotate', 2, 'Annotate: bounding boxes and submit', '2026-09-16T11:00:00+02:00');

branch('feature/review');
at('review');
commit(P.chris, '2026-09-22T14:20:00-04:00', 'Review queue: approve or reject submitted tasks\n\nA reviewer works through the submitted tasks, oldest first. Rejecting needs a comment; every decision is\nkept in the reviews table.');
main(); merge('feature/review', 3, 'Review queue with approve and reject', '2026-09-23T10:15:00+02:00');

at('lifecycle');
commit(P.dana, '2026-09-24T17:45:00+02:00', 'Model the task lifecycle as a state machine\n\nDraws the statuses of state_machine.py as their own box, with the transitions and the role allowed to\ntake each one.');

branch('feature/rework');
at('rework');
commit(P.bo, '2026-09-29T15:10:00+01:00', 'Rejected tasks go back to their annotator\n\nThe annotate page lists the annotator\'s rejected tasks with the reviewer comment; Fix reopens one\n(rejected → in_progress) so it can be corrected and submitted again.');
main(); merge('feature/rework', 4, 'Rework of rejected tasks', '2026-09-30T09:45:00+02:00');
git(['tag', '-a', 'v0.1', '-m', 'v0.1: upload, annotate, review'], P.alex, '2026-10-01T09:00:00+02:00');

branch('feature/thumbnail-worker');
at('thumbnails');
commit(P.bo, '2026-10-06T11:05:00+01:00', 'Add an RQ worker that generates thumbnails\n\nThe API queues one job per uploaded image on Redis; the worker stores a JPEG of at most 320 x 320 in a\nthumbnails bucket and records the image size. The review queue shows the thumbnails.');
at('thumbnails-model');
commit(P.bo, '2026-10-07T14:20:00+01:00', 'Model: thumbnail key and size, queue name');
main(); merge('feature/thumbnail-worker', 5, 'Background thumbnails with an RQ worker', '2026-10-08T09:00:00+02:00');

branch('feature/coco-export');
at('export');
commit(P.chris, '2026-10-13T10:10:00-04:00', 'Export approved tasks as COCO JSON (routes and worker job)\n\nPOST /api/exports queues a job; the worker writes exports/export-<id>.coco.json and the admin page polls\nuntil the download link appears. Export runs are kept in the export_jobs table.');
at('export-scenario');
commit(P.chris, '2026-10-15T15:30:00-04:00', 'Model: export walkthrough scenario');
main(); merge('feature/coco-export', 6, 'COCO export of approved tasks', '2026-10-16T12:00:00+02:00');

at('docs');
commit(P.dana, '2026-10-20T10:30:00+02:00', 'Document the data; rename export_jobs to exports\n\nAdds the domain vocabulary (OWL), the JSON-LD context of the task JSON and the JSON Schema of the COCO\nfile under schemas/, and gives the export runs table its final name. Arrow labels and use cases in the model.');
git(['tag', '-a', 'v1.0', '-m', 'v1.0: upload, annotate, review, export'], P.alex, '2026-10-21T09:00:00+02:00');

// code moves on, the model does not: the tip of main is now stale
const thumb = join(dest, 'worker/jobs/thumbnail.py');
writeFileSync(thumb, readFileSync(thumb, 'utf8').replace('THUMBNAIL_SIZE = (320, 320)', 'THUMBNAIL_SIZE = (512, 512)'));
writeFileSync(join(dest, 'worker/jobs/cleanup.py'), '"""Job: delete thumbnails whose image row is gone (demo file)."""\n\n\ndef remove_orphan_thumbnails() -> int:\n    return 0\n');
commit(P.chris, '2026-10-28T08:50:00-04:00', 'Larger thumbnails; job to remove orphaned thumbnails');

// an open pull request: e-mail notification on rejection, and one code-only helper dropped from the model
const clone2 = (x) => JSON.parse(JSON.stringify(x));
git(['checkout', '-q', '-b', 'feature/review-notifications', 'v1.0']);
writeFileSync(join(dest, 'api/app/notify.py'), '"""Sends an e-mail to the annotator when a reviewer rejects a task (demo file)."""\nimport smtplib\n\n\ndef notify_rejected(task, comment: str) -> None:\n    with smtplib.SMTP("smtp", 25) as s:\n        s.sendmail("noreply@example.invalid", [task.assignee.email], comment)\n');
const N = clone2(REAL), node = (M, id) => M.nodes.find((n) => n.id === id);
N.nodes.splice(N.nodes.findIndex((n) => n.id === 'web'), 0, { id: 'smtp', at: [0, 2], type: 'ext', name: 'Mail server', sub: 'SMTP relay', desc: 'Organisation mail relay that delivers notification e-mails.', tech: ['SMTP'] });
N.nodes.splice(N.nodes.findIndex((n) => n.id === 'login'), 0, { id: 'notify', parent: 'api', at: [0, 3], type: 'component', name: 'Notifications', sub: 'e-mail on rejection', path: 'api/app/notify.py',
  desc: 'Sends the assigned annotator an e-mail with the reviewer comment when a task is rejected.' });
N.edges.push({ from: 'review-task', to: 'notify', label: 'on reject' }, { from: 'notify', to: 'smtp', label: 'SMTP', dashed: true });
const review = N.scenarios.find((s) => s.id === 'review');
review.steps.splice(review.steps.findIndex((s) => s.from === 'review-task' && /add Review\(rejected/.test(s.label)) + 1, 0,
  { from: 'review-task', to: 'notify', label: 'notify_rejected(task, comment)' }, { from: 'notify', to: 'smtp', label: 'e-mail to the annotator' });
node(N, 'reviewer').desc = 'Works through the review queue and approves each submitted task or rejects it with a mandatory comment, which is e-mailed to the annotator.';
write(without(N, ['allowed-actions']));
commit(P.dana, '2026-11-04T10:30:00+01:00', 'Notify annotators by e-mail when a task is rejected\n\nAlso drops allowed_actions() from the model: only the tests use it.');
git(['update-ref', 'refs/pull/7/head', 'HEAD']);
main();

console.log('DEMO     ' + dest);
console.log(git(['log', '--graph', '--all', '--format=%h %d %an: %s']));
console.log('\nEverything above is demonstration data: fictional authors, invented dates, pull requests that exist only in merge messages and refs/pull/7/head.');
