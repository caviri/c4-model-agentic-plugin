window.MODEL = {
  project: {
    name: 'Image Annotation Tool',
    subtitle: 'examples/image-annotation-tool',
    title: 'Architecture map',
    id: 'image-annotation-tool',
    intro: 'Humans draw labelled bounding boxes on images; every task is reviewed before it can be exported as COCO JSON. Start at the API service, then open "Task lifecycle" to see the statuses a task moves through. The Dynamic tab walks through upload, annotate, review and export; the Data tab shows the tables, buckets, job messages, the COCO file and the domain vocabulary, how their identifiers connect, and which step reads or writes what.'
  },
  view: { startLevel: 2 },

  nodes: [
    // ───────────── Level 1: context ─────────────
    // icons: built-in names (user, photo, terminal …, Tabler Icons) and technology logos (si:<slug>, Simple Icons; trademarks of
    // their owners, shown to identify the technology), resolved by build-explorer.mjs into the page
    // classifiedBy names the test of references/c4-semantics.md §4 that decided each L1 and L2 box; evidence says what shows it
    { id: 'admin', at: [2, 0], type: 'person', classifiedBy: 'human-role', evidence: 'README.md: role "admin"; users.role in db/migrations/001_init.sql', name: 'Admin', icon: 'user', sub: 'uploads batches · exports',
      desc: 'Uploads batches of images and triggers exports of approved annotations. Role "admin" in the users table.',
      path: 'README.md', line: 14 },
    { id: 'annotator', at: [0, 0], type: 'person', classifiedBy: 'human-role', evidence: 'README.md: role "annotator"; users.role in db/migrations/001_init.sql', name: 'Annotator', icon: 'user', sub: 'draws + labels boxes',
      desc: 'Claims a task, draws and labels bounding boxes on the image, submits it for review, and fixes rejected tasks.',
      path: 'README.md', line: 15 },
    { id: 'reviewer', at: [1, 0], type: 'person', classifiedBy: 'human-role', evidence: 'README.md: role "reviewer"; users.role in db/migrations/001_init.sql', name: 'Reviewer', icon: 'user', sub: 'approves or rejects',
      desc: 'Works through the review queue and approves each submitted task or rejects it with a mandatory comment.',
      path: 'README.md', line: 16 },
    { id: 'iat', at: [0, 1], type: 'system', classifiedBy: 'ownership', evidence: 'One repository and one docker-compose.yml build and run all of it; the owning team is not named', name: 'Image Annotation Tool', icon: 'photo', sub: 'annotate · review · export', path: '',
      desc: 'Bounding-box annotation with a review step. Each uploaded image gets exactly one task; only approved tasks are exported as COCO-style JSON.',
      notes: [
        'Everything runs from one docker-compose.yml; there are no external systems. PostgreSQL, Redis and MinIO come from public images.',
        'Theoretical example project: a documentation fixture that has never been executed.'
      ] },

    // ───────────── Level 2: containers and stores ─────────────
    // The same-process test (C4-SEMANTICS §2.2, S7): the React app runs in the browser, nginx on a server, so they are not
    // one container. The app is a container; the built files it is loaded from are a store (Static Content); nginx, which
    // serves those files and proxies /api/, is in the deployment (as in examples/internet-banking-system).
    { id: 'web', at: [0, 0], parent: 'iat', type: 'container', runtime: 'browser', classifiedBy: 'runs-separately', evidence: 'web/src/main.tsx: a React app built by Vite (web/Dockerfile) that runs in the user\'s browser',
      name: 'Web app', icon: 'si:react', tag: 'CONTAINER · TYPESCRIPT + REACT',
      sub: 'in the browser · a page per role', tech: ['TypeScript', 'React 18', 'react-router 6', 'Vite'], path: 'web/',
      desc: 'React single-page app, built with Vite, that runs in the user\'s browser. It calls the API on the relative path /api, so the browser only talks to one origin for API calls.',
      notes: [
        'The web server that hands out its files and forwards /api/ to the API container is nginx: see the Deployment tab.',
        'Images, thumbnails and export files do not go through the API: the browser fetches them straight from MinIO through presigned URLs.'
      ] },
    // The files the browser loads the app from, named by what they hold, not by the server that hands them out (nginx here).
    { id: 'static', at: [2, 0], parent: 'iat', type: 'store', runtime: 'directory', classifiedBy: 'holds-data', evidence: 'web/Dockerfile: the Vite build (dist/) is copied to /usr/share/nginx/html',
      name: 'Static Content', icon: 'folder', tag: 'DATA STORE · DIRECTORY',
      sub: 'HTML · CSS · JS of the app', tech: ['HTML', 'CSS', 'JavaScript'], path: 'web/Dockerfile', line: 10,
      desc: 'The built single-page app: the index.html, JavaScript and CSS files that a browser loads before the UI can start. Produced by npm run build (Vite) when the web image is built. Each person\'s browser fetches these files itself, so the arrows go from the people straight to this store, as in the book\'s Internet Banking System.',
      notes: ['Every path the files do not have falls back to index.html, so client-side routes such as /annotate load the app (web/nginx.conf).'] },
    { id: 'api', at: [1, 0], parent: 'iat', type: 'container', runtime: 'process', classifiedBy: 'runs-separately', evidence: 'docker-compose.yml: service api (uvicorn, port 8000)', kind: 'highlight', name: 'API service', icon: 'si:fastapi', tag: 'CONTAINER · FASTAPI',
      sub: 'REST · auth · task rules', tech: ['Python 3.12', 'FastAPI', 'SQLAlchemy 2', 'PyJWT', 'boto3', 'RQ'], path: 'api/',
      desc: 'Owns all business rules: login, image upload, task claiming, annotations, review decisions and export requests. The only writer of task status.',
      notes: [
        'Entry point: api/app/main.py registers six routers and seeds one demo user per role on startup (lifespan).',
        'Published on host port 8000; OpenAPI docs at /docs. GET /api/health is the only route without auth besides login.',
        'Only enqueues background jobs, by dotted path, so it never imports worker code.'
      ] },
    { id: 'worker', at: [1, 2], parent: 'iat', type: 'container', runtime: 'process', classifiedBy: 'runs-separately', evidence: 'docker-compose.yml: service worker (python main.py)', name: 'Worker', icon: 'si:python', tag: 'CONTAINER · RQ WORKER',
      sub: 'thumbnails · COCO export', tech: ['Python 3.12', 'RQ', 'Pillow', 'SQLAlchemy Core', 'boto3'], path: 'worker/',
      desc: 'Background worker that consumes the "thumbnails" and "exports" queues from Redis and runs the matching job.',
      notes: [
        'Talks to PostgreSQL and MinIO directly through worker/clients.py; it never calls the API.',
        'No retry or failure queue is configured in the code.'
      ] },
    { id: 'postgres', at: [1, 1], parent: 'iat', type: 'store', runtime: 'schema', classifiedBy: 'holds-data', evidence: 'db/migrations/001_init.sql: six tables, the system of record', name: 'PostgreSQL', icon: 'si:postgresql', tag: 'DATA STORE · POSTGRES 16',
      sub: 'users · tasks · boxes · reviews', tech: ['PostgreSQL 16'], path: 'db/migrations/001_init.sql',
      desc: 'System of record: users, images, tasks, annotations, reviews and exports.',
      notes: [
        'Schema is created by mounting db/migrations into /docker-entrypoint-initdb.d; there is no migration tool.',
        'CHECK constraints repeat the allowed task statuses, review decisions and export statuses.',
        'tasks.image_id is UNIQUE: exactly one task per image.'
      ] },
    // One store per queue, not one for the broker (C4-SEMANTICS S8): Redis is the server both queues run on, so it is in
    // the deployment, and the queues are the containers the system needs to work.
    { id: 'thumbnails-queue', at: [2, 1], parent: 'iat', type: 'store', runtime: 'queue', classifiedBy: 'holds-data', evidence: 'api/app/queue.py: Queue("thumbnails"); worker/main.py listens on it',
      name: 'thumbnails queue', icon: 'stack-push', tag: 'QUEUE · RQ ON REDIS 7',
      sub: 'one job per uploaded image', tech: ['RQ', 'Redis 7'], path: 'api/app/queue.py', line: 13,
      desc: 'The RQ queue "thumbnails": the API puts one generate_thumbnail job on it per uploaded image, the worker takes them off.' },
    { id: 'exports-queue', at: [2, 2], parent: 'iat', type: 'store', runtime: 'queue', classifiedBy: 'holds-data', evidence: 'api/app/queue.py: Queue("exports"); worker/main.py listens on it',
      name: 'exports queue', icon: 'stack-push', tag: 'QUEUE · RQ ON REDIS 7',
      sub: 'one job per export request', tech: ['RQ', 'Redis 7'], path: 'api/app/queue.py', line: 14,
      desc: 'The RQ queue "exports": the API puts one export_approved job on it per export request (job timeout 600 s), the worker takes them off.' },
    { id: 'minio', at: [0, 1], parent: 'iat', type: 'store', runtime: 'bucket', classifiedBy: 'holds-data', evidence: 'docker-compose.yml: minio-init creates the images, thumbnails and exports buckets', name: 'MinIO', icon: 'si:minio', tag: 'OBJECT STORE · S3 API',
      sub: 'images · thumbnails · exports', tech: ['MinIO', 'S3 API'], path: 'docker-compose.yml', line: 51,
      desc: 'S3-compatible object storage with three buckets: original images, thumbnails and export files.',
      notes: [
        'Internal endpoint S3_ENDPOINT (http://minio:9000) for uploads; S3_PUBLIC_ENDPOINT (http://localhost:9000) is what presigned URLs are signed against.',
        'Console on host port 9001.'
      ] },
    { id: 'minio-init', at: [0, 2], parent: 'iat', type: 'container', runtime: 'process', classifiedBy: 'runs-separately', evidence: 'docker-compose.yml: service minio-init; api and worker wait for it to complete', kind: 'plain', dashed: true, name: 'minio-init', icon: 'terminal', tag: 'ONE-SHOT JOB · MC',
      sub: 'creates buckets · exits', tech: ['minio/mc'], path: 'docker-compose.yml', line: 62,
      desc: 'One-shot container that creates the three buckets and exits. The API and the worker wait for it to complete successfully before starting.' },

    // ───────────── Level 3: web components ─────────────
    { id: 'app', at: [1, 2], parent: 'web', type: 'component', name: 'App shell', sub: 'login · route by role', path: 'web/src/App.tsx', line: 16,
      desc: 'Shows the login form until a role is known, then mounts exactly one route for that role and redirects everything else to it.',
      notes: ['Role comes from localStorage, set at login; the API enforces roles independently.', 'Mounts AnnotatePage, ReviewQueuePage or AdminUploadPage at /annotate, /review or /admin. These render relationships are not drawn as arrows.'] },
    { id: 'annotate-page', at: [0, 0], parent: 'web', type: 'component', name: 'AnnotatePage', sub: 'one task · rejected list', path: 'web/src/pages/AnnotatePage.tsx', line: 15,
      desc: 'Annotator view: works on one task at a time and lists the annotator\'s rejected tasks with the reviewer comment and a Fix button.',
      notes: ['Submit saves the boxes first, then submits, then claims the next task.'],
      // the example was never run, so there are no screenshots: hand-drawn wireframes from the JSX, marked illustrative
      images: [{ src: 'img/annotate-page.svg', kind: 'illustration', illustrative: true,
        alt: 'Wireframe of the Annotate page: task number and file name, a Label field, the image with two drawn boxes, Save draft and Submit for review buttons, and a Rejected list with a Fix button.',
        caption: 'Illustrative wireframe drawn from AnnotatePage.tsx, not a screenshot: the example project was never run.', credit: 'Wireframe drawn for the plugin example' }] },
    { id: 'review-page', at: [1, 0], parent: 'web', type: 'component', name: 'ReviewQueuePage', sub: 'queue · approve / reject', path: 'web/src/pages/ReviewQueuePage.tsx', line: 7,
      desc: 'Reviewer view: submitted tasks with thumbnails, the selected task read-only, and approve / reject buttons.',
      notes: ['Reject is disabled until a comment is typed; the API enforces the same rule.', 'Thumbnails in the queue list are loaded by the browser straight from MinIO through presigned URLs (not drawn as an arrow).'],
      images: [{ src: 'img/review-queue.svg', kind: 'illustration', illustrative: true,
        alt: 'Wireframe of the Review queue page: three submitted tasks with thumbnails, the selected image with its boxes, a comment box, an Approve button and a disabled Reject button.',
        caption: 'Illustrative wireframe drawn from ReviewQueuePage.tsx, not a screenshot: the example project was never run.', credit: 'Wireframe drawn for the plugin example' }] },
    { id: 'admin-page', at: [2, 0], parent: 'web', type: 'component', name: 'AdminUploadPage', sub: 'upload batch · export', path: 'web/src/pages/AdminUploadPage.tsx', line: 8,
      desc: 'Admin view: uploads a named batch of JPEG/PNG files and starts a COCO export, polling until the worker has finished.',
      notes: ['Polls GET /exports/{id} every 2000 ms until status is done or failed.', 'The download link is a presigned MinIO URL, so the file is fetched from MinIO directly (not drawn as an arrow).'],
      images: [{ src: 'img/admin-upload.svg', kind: 'illustration', illustrative: true,
        alt: 'Wireframe of the admin page: a batch name field, a file picker and an Upload button, the uploaded count, then an Export button, the export status and a download link.',
        caption: 'Illustrative wireframe drawn from AdminUploadPage.tsx, not a screenshot: the example project was never run.', credit: 'Wireframe drawn for the plugin example' }] },
    { id: 'canvas', at: [0, 1], parent: 'web', type: 'component', name: 'BoundingBoxCanvas', sub: 'draw boxes on image', path: 'web/src/components/BoundingBoxCanvas.tsx', line: 15,
      desc: 'Shows an image with its boxes. In edit mode dragging draws a new box and double-click removes one; without onChange it is read-only (review).',
      notes: ['Boxes are stored in original-image pixels; screen coordinates are divided by the display scale.', 'Boxes smaller than 2 px in either direction are discarded.'] },
    { id: 'client', at: [1, 1], parent: 'web', type: 'component', name: 'API client', icon: 'api', sub: 'fetch /api · bearer token', path: 'web/src/api/client.ts',
      desc: 'Thin typed wrapper around fetch for every API call. Keeps the JWT and the role in localStorage and adds the Authorization header.',
      notes: ['All calls go to the relative path /api, which the web server forwards to the API container (nginx; see the Deployment tab).', 'claimNextTask() turns any failure (including 404 "no pending tasks") into null.'] },

    // ───────────── Level 3: API components ─────────────
    { id: 'auth', at: [2, 3], parent: 'api', type: 'component', name: 'Auth', icon: 'fingerprint', sub: 'login · JWT · role checks', path: 'api/app/auth.py',
      desc: 'Password login, HS256 bearer tokens and the role-check dependencies used by every router.',
      notes: ['Every router depends on it: Depends(require_role(...)) for role-restricted routes, Depends(get_current_user) for the rest. These cross-cutting dependencies are not drawn as arrows.', 'JWT_SECRET defaults to "change-me"; JWT_TTL_MINUTES defaults to 480.', 'Roles: admin, annotator, reviewer.'] },
    { id: 'images', at: [2, 1], parent: 'api', type: 'component', name: 'Images routes', tag: 'COMPONENT · /api/images', sub: 'batch upload', path: 'api/app/routes/images.py',
      desc: 'Batch upload for admins, plus the image serialiser that adds presigned URLs.',
      notes: ['Accepts image/jpeg and image/png only (415 otherwise).'] },
    { id: 'tasks', at: [1, 1], parent: 'api', type: 'component', kind: 'highlight', name: 'Tasks routes', tag: 'COMPONENT · /api/tasks', sub: 'claim · submit · reopen', path: 'api/app/routes/tasks.py',
      desc: 'Listing, claiming, submitting and reopening annotation tasks. Also holds the helpers the annotation and review routers reuse.',
      notes: ['require_assignee() (line 48): only the assigned annotator may change, submit or reopen a task (403).', 'get_task_or_404() (line 31) is shared with the annotations and reviews routers.'] },
    { id: 'annotations', at: [0, 2], parent: 'api', type: 'component', name: 'Annotations routes', tag: 'COMPONENT · …/annotations', sub: 'replace boxes of a task', path: 'api/app/routes/annotations.py', line: 33,
      desc: 'replace_annotations() swaps all boxes of a task in one PUT; list_annotations() reads them.',
      notes: ['Boxes are writable only while the task is in_progress (409 otherwise) and only by the assignee.', 'Validation: label non-empty, x and y >= 0, width and height > 0.', 'Reuses get_task_or_404(), require_assignee() and task_to_dict() from the tasks router.'] },
    { id: 'reviews', at: [0, 1], parent: 'api', type: 'component', name: 'Reviews routes', tag: 'COMPONENT · /api/reviews', sub: 'queue · decisions', path: 'api/app/routes/reviews.py',
      desc: 'The review queue and the endpoint that records a decision and moves the task to approved or rejected.' },
    { id: 'export', at: [3, 1], parent: 'api', type: 'component', name: 'Export routes', tag: 'COMPONENT · /api/exports', sub: 'request · poll export', path: 'api/app/routes/export.py',
      desc: 'Lets an admin request a COCO export and poll its status. The file itself is built by the worker.' },
    { id: 'sm', at: [1, 0], parent: 'api', type: 'component', kind: 'highlight', name: 'Task state machine', sub: 'status lifecycle · pure logic', path: 'api/app/state_machine.py',
      desc: 'The annotation task lifecycle: which action moves a task from which status to which, and which role may perform it. The statuses themselves are drawn in the Task lifecycle box beside it.',
      notes: [
        'Pure logic with no database or framework imports; unit-tested in api/tests/test_state_machine.py.',
        'approved is the only terminal status (TERMINAL_STATUSES).'
      ] },
    { id: 'models', at: [1, 2], parent: 'api', type: 'component', name: 'ORM models + session', icon: 'table', sub: 'SQLAlchemy · 6 tables', path: 'api/app/models.py',
      desc: 'SQLAlchemy models User, Image, Task, Annotation, Review and Export, with the engine and the per-request session from api/app/db.py.',
      notes: ['The schema itself is owned by db/migrations/001_init.sql; the models only map it.', 'get_db() (api/app/db.py line 20) yields one session per request.', 'Route handlers use the Session directly; there is no repository layer.'] },
    { id: 'storage', at: [2, 2], parent: 'api', type: 'component', name: 'Object storage client', icon: 'bucket', sub: 'upload · presign', path: 'api/app/storage.py',
      desc: 'boto3 wrapper for MinIO. Uses two clients: an internal one for uploads and a public one for signing URLs the browser will fetch.' },
    { id: 'queue', at: [3, 2], parent: 'api', type: 'component', name: 'Job queue client', icon: 'stack-push', sub: 'enqueue only', path: 'api/app/queue.py',
      desc: 'RQ producer. Jobs are referenced by dotted path so the API does not import worker code.' },

    // ───────────── Level 3: worker components ─────────────
    { id: 'wmain', parent: 'worker', type: 'component', name: 'Worker entrypoint', icon: 'cpu', sub: 'RQ Worker loop', path: 'worker/main.py', line: 16,
      desc: 'Connects to Redis and runs an RQ Worker on the queues "thumbnails" and "exports".' },
    { id: 'thumb', parent: 'worker', type: 'component', name: 'Thumbnail job', tag: 'COMPONENT · RQ JOB', sub: 'generate_thumbnail(image_id)', path: 'worker/jobs/thumbnail.py', line: 14,
      desc: 'Reads the original image, records its width and height, and stores a JPEG thumbnail of at most 320 x 320.',
      notes: ['Thumbnail key is "<image_id>.jpg" in the thumbnails bucket, JPEG quality 85.', 'Until this job has run, images.width, height and thumbnail_key are NULL.'] },
    { id: 'coco', parent: 'worker', type: 'component', name: 'COCO export job', tag: 'COMPONENT · RQ JOB', sub: 'approved tasks → COCO JSON', path: 'worker/jobs/export_coco.py',
      desc: 'Exports the annotations of all approved tasks as one COCO-style JSON file and tracks the run in the exports table.' },

    // ───────────── Level 4: code ─────────────
    { id: 'login', parent: 'auth', type: 'code', name: 'login()', tag: 'POST /api/auth/login', sub: 'bcrypt verify → JWT', path: 'api/app/auth.py', line: 36,
      desc: 'Verifies email and password and returns an HS256 token carrying the user id and role, plus the role.' },
    { id: 'get-current-user', parent: 'auth', type: 'code', name: 'get_current_user()', tag: 'DEPENDENCY', sub: 'decode token → User', path: 'api/app/auth.py', line: 45,
      desc: 'Decodes the bearer token and loads the user; 401 when the token is invalid or the user is unknown.' },
    { id: 'require-role', parent: 'auth', type: 'code', name: 'require_role()', tag: 'DEPENDENCY FACTORY', sub: '403 unless role matches', path: 'api/app/auth.py', line: 59,
      desc: 'Builds a FastAPI dependency that returns the current user only if their role is one of the given roles.' },
    { id: 'seed', parent: 'auth', type: 'code', name: 'seed_demo_users()', tag: 'FUNCTION', sub: 'one user per role', path: 'api/app/auth.py', line: 70,
      desc: 'Creates admin@, annotator@ and reviewer@example.com with password "demo" when the users table is empty. Called from the API lifespan hook.' },

    { id: 'upload-batch', parent: 'images', type: 'code', name: 'upload_batch()', tag: 'POST /api/images', sub: 'store · create task · enqueue', path: 'api/app/routes/images.py', line: 30,
      desc: 'For each file: stores it in MinIO, inserts the Image row and its pending Task. After the commit, queues one thumbnail job per image.',
      notes: ['Storage key: "<batch_name>/<uuid hex>-<filename>".', 'Objects are uploaded before the commit, so a failure mid-batch can leave objects without rows.'] },
    { id: 'image-to-dict', parent: 'images', type: 'code', name: 'image_to_dict()', tag: 'FUNCTION', sub: 'adds presigned URLs', path: 'api/app/routes/images.py', line: 17,
      desc: 'Serialises an Image and adds presigned URLs for the original and, when it exists, the thumbnail.' },

    { id: 'claim-next', parent: 'tasks', type: 'code', name: 'claim_next_task()', tag: 'POST /api/tasks/next', sub: 'resume or claim oldest', path: 'api/app/routes/tasks.py', line: 69,
      desc: 'Returns the annotator\'s in_progress task if there is one; otherwise claims the oldest pending task and assigns it.',
      notes: ['Uses SELECT ... FOR UPDATE SKIP LOCKED so two annotators never get the same task.', '404 when no task is pending.'] },
    { id: 'submit-task', parent: 'tasks', type: 'code', name: 'submit_task()', tag: 'POST /api/tasks/{id}/submit', sub: 'needs ≥ 1 box', path: 'api/app/routes/tasks.py', line: 103,
      desc: 'Moves the assignee\'s task to submitted. 422 when the task has no annotations.' },
    { id: 'reopen-task', parent: 'tasks', type: 'code', name: 'reopen_task()', tag: 'POST /api/tasks/{id}/reopen', sub: 'rejected → in_progress', path: 'api/app/routes/tasks.py', line: 118,
      desc: 'Takes a rejected task back into work for its assignee.' },
    { id: 'list-tasks', parent: 'tasks', type: 'code', name: 'list_tasks()', tag: 'GET /api/tasks', sub: 'filter: status · mine', path: 'api/app/routes/tasks.py', line: 54,
      desc: 'Lists tasks, optionally filtered by status and by "assigned to me". Any authenticated role may call it.' },
    { id: 'apply-action', parent: 'tasks', type: 'code', kind: 'highlight', name: 'apply_action()', tag: 'FUNCTION', sub: 'state machine → HTTP errors', path: 'api/app/routes/tasks.py', line: 38,
      desc: 'The single place where task.status is changed. Asks the state machine for the next status and maps InvalidTransition to 409 and RoleNotAllowed to 403.' },
    { id: 'task-to-dict', parent: 'tasks', type: 'code', name: 'task_to_dict()', tag: 'FUNCTION', sub: 'task + image + boxes + review', path: 'api/app/routes/tasks.py', line: 15,
      desc: 'Serialises a task with its image, its annotations and the most recent review decision and comment.' },

    { id: 'review-queue', parent: 'reviews', type: 'code', name: 'review_queue()', tag: 'GET /api/reviews/queue', sub: 'submitted, oldest first', path: 'api/app/routes/reviews.py', line: 24,
      desc: 'Submitted tasks waiting for a decision, ordered by updated_at.' },
    { id: 'review-task', parent: 'reviews', type: 'code', name: 'review_task()', tag: 'POST /api/tasks/{id}/reviews', sub: 'decide · record review', path: 'api/app/routes/reviews.py', line: 34,
      desc: 'Applies APPROVE or REJECT to the task and inserts a Review row. 422 when rejecting without a comment.' },

    { id: 'request-export', parent: 'export', type: 'code', name: 'request_export()', tag: 'POST /api/exports', sub: '202 · queued', path: 'api/app/routes/export.py', line: 25,
      desc: 'Inserts an Export row with status queued, enqueues the export job and returns 202.' },
    { id: 'get-export', parent: 'export', type: 'code', name: 'get_export()', tag: 'GET /api/exports/{id}', sub: 'poll status', path: 'api/app/routes/export.py', line: 37,
      desc: 'Returns the export status; download_url is set once the worker has stored the file.' },
    { id: 'export-to-dict', parent: 'export', type: 'code', name: 'export_to_dict()', tag: 'FUNCTION', sub: 'adds download_url', path: 'api/app/routes/export.py', line: 13,
      desc: 'Serialises an Export and presigns a download URL when storage_key is set.' },

    { id: 'next-status', at: [0, 2], parent: 'sm', type: 'code', kind: 'highlight', name: 'next_status()', tag: 'FUNCTION', sub: '(status, action, role) → status', path: 'api/app/state_machine.py', line: 49,
      desc: 'Returns the status a task moves to, or raises InvalidTransition (no such move) or RoleNotAllowed (wrong role).' },
    { id: 'transitions', at: [1, 2], parent: 'sm', type: 'code', name: 'TRANSITIONS', tag: 'CONSTANT', sub: '5 allowed moves', path: 'api/app/state_machine.py', line: 38,
      desc: 'Table mapping (current status, action) to (next status, role allowed to perform it). The five transitions drawn between the status boxes are exactly its entries.' },
    { id: 'allowed-actions', at: [2, 2], parent: 'sm', type: 'code', name: 'allowed_actions()', tag: 'FUNCTION', sub: 'actions for status + role', path: 'api/app/state_machine.py', line: 60,
      desc: 'Lists the actions a role may perform on a task in a given status. Only used by the tests.' },
    { id: 'lifecycle', at: [2, 0], parent: 'api', type: 'component', name: 'Task lifecycle', sub: 'five statuses · five moves', path: 'api/app/state_machine.py', line: 14,
      desc: 'The statuses a task moves through, from pending to approved, with rejected tasks going back to in_progress. Each arrow is labelled with the action and the role allowed to take it.' },
    { id: 'st-pending', parent: 'lifecycle', type: 'state', initial: true, name: 'pending', sub: 'new · unassigned', path: 'api/app/state_machine.py', line: 14,
      desc: 'Initial status of every task, created together with its image at upload.' },
    { id: 'st-in-progress', parent: 'lifecycle', type: 'state', name: 'in_progress', sub: 'claimed · boxes editable', path: 'api/app/state_machine.py', line: 15,
      desc: 'An annotator has claimed the task. The only status in which annotations can be changed.' },
    { id: 'st-submitted', parent: 'lifecycle', type: 'state', name: 'submitted', sub: 'in the review queue', path: 'api/app/state_machine.py', line: 16,
      desc: 'Waiting for a reviewer. Annotations are read-only.' },
    { id: 'st-approved', parent: 'lifecycle', type: 'state', final: true, name: 'approved', sub: 'final · exported', path: 'api/app/state_machine.py', line: 17,
      desc: 'Final status. Only approved tasks are included in COCO exports.' },
    { id: 'st-rejected', parent: 'lifecycle', type: 'state', name: 'rejected', sub: 'needs rework', path: 'api/app/state_machine.py', line: 18,
      desc: 'A reviewer rejected the task with a comment. The assignee can reopen it.' },

    { id: 'upload-image', parent: 'storage', type: 'code', name: 'upload_image()', tag: 'FUNCTION', sub: 'PUT to images bucket', path: 'api/app/storage.py', line: 32,
      desc: 'Stores the original image bytes in the images bucket through the internal endpoint.' },
    { id: 'presigned-url', parent: 'storage', type: 'code', name: 'presigned_url()', tag: 'FUNCTION', sub: 'signed GET · 1 h', path: 'api/app/storage.py', line: 36,
      desc: 'Signs a GET URL against the public endpoint, valid for 3600 s by default. Returns None when the key is None.',
      notes: ['Signing is local computation; no request is sent to MinIO.'] },

    { id: 'enqueue-thumbnail', parent: 'queue', type: 'code', name: 'enqueue_thumbnail()', tag: 'FUNCTION', sub: 'queue "thumbnails"', path: 'api/app/queue.py', line: 17,
      desc: 'Enqueues jobs.thumbnail.generate_thumbnail(image_id).' },
    { id: 'enqueue-export', parent: 'queue', type: 'code', name: 'enqueue_export()', tag: 'FUNCTION', sub: 'queue "exports" · 600 s', path: 'api/app/queue.py', line: 22,
      desc: 'Enqueues jobs.export_coco.export_approved(export_id) with a job timeout of 600 s.' },

    { id: 'export-approved', parent: 'coco', type: 'code', name: 'export_approved()', tag: 'RQ JOB', sub: 'running → done / failed', path: 'worker/jobs/export_coco.py', line: 51,
      desc: 'Marks the export running, builds the COCO document, stores it as "export-<id>.coco.json" and marks the export done; on any exception marks it failed and re-raises.',
      notes: ['task_count is the number of images in the export.'] },
    { id: 'build-coco', parent: 'coco', type: 'code', name: 'build_coco()', tag: 'FUNCTION', sub: 'rows → images · boxes · categories', path: 'worker/jobs/export_coco.py', line: 24,
      desc: 'Turns the query rows into COCO images, annotations (bbox, area) and categories. Category ids are assigned in order of first appearance of each label.' },
    { id: 'approved-boxes', parent: 'coco', type: 'code', name: 'APPROVED_BOXES', tag: 'SQL QUERY', sub: "WHERE status = 'approved'", path: 'worker/jobs/export_coco.py', line: 11,
      desc: 'Joins tasks, images and annotations and keeps only tasks whose status is approved.' }
  ],

  edges: [
    // people → web
    { from: 'admin', to: 'admin-page', label: 'uploads batches, exports', kind: 'accent' },
    { from: 'annotator', to: 'annotate-page', label: 'draws + submits boxes', kind: 'accent' },
    { from: 'reviewer', to: 'review-page', label: 'approves / rejects', kind: 'accent' },

    // inside web
    { from: 'app', to: 'client', label: 'login() · getRole()' },
    { from: 'annotate-page', to: 'canvas', label: 'edit boxes' },
    { from: 'review-page', to: 'canvas', label: 'show boxes read-only' },
    { from: 'annotate-page', to: 'client', label: 'claim · save · submit · reopen' },
    { from: 'review-page', to: 'client', label: 'getReviewQueue · reviewTask' },
    { from: 'admin-page', to: 'client', label: 'uploadBatch · requestExport' },

    // people → the files the app is loaded from (the web server that sends them is in the deployment)
    { from: 'admin', to: 'static', label: 'loads the app from', tech: 'HTTP' },
    { from: 'annotator', to: 'static', label: 'loads the app from', tech: 'HTTP' },
    { from: 'reviewer', to: 'static', label: 'loads the app from', tech: 'HTTP' },

    // web → api (the web server's /api/ proxy in between is in the deployment)
    { from: 'client', to: 'login', label: 'POST /api/auth/login', tech: 'JSON/HTTP' },
    { from: 'client', to: 'upload-batch', label: 'POST /api/images', tech: 'JSON/HTTP' },
    { from: 'client', to: 'claim-next', label: 'POST /api/tasks/next', tech: 'JSON/HTTP' },
    { from: 'client', to: 'list-tasks', label: 'GET rejected tasks', tech: 'JSON/HTTP' },
    { from: 'client', to: 'submit-task', label: 'POST /tasks/{id}/submit', tech: 'JSON/HTTP' },
    { from: 'client', to: 'reopen-task', label: 'POST /tasks/{id}/reopen', tech: 'JSON/HTTP' },
    { from: 'client', to: 'annotations', label: 'PUT annotations', tech: 'JSON/HTTP' },
    { from: 'client', to: 'review-queue', label: 'GET /api/reviews/queue', tech: 'JSON/HTTP' },
    { from: 'client', to: 'review-task', label: 'POST /tasks/{id}/reviews', tech: 'JSON/HTTP' },
    { from: 'client', to: 'request-export', label: 'POST /api/exports', tech: 'JSON/HTTP' },
    { from: 'client', to: 'get-export', label: 'GET /api/exports/{id}', tech: 'JSON/HTTP' },

    // browser → MinIO, bypassing the API
    { from: 'canvas', to: 'minio', label: 'GET presigned URLs', tech: 'HTTPS (S3 presigned URL)', reads: ['bucket-images'], dashed: true },

    // api: auth
    { from: 'require-role', to: 'get-current-user', label: 'resolves the user' },
    { from: 'get-current-user', to: 'models', label: 'loads User by token sub', reads: ['users'] },
    { from: 'login', to: 'models', label: 'SELECT user by email', reads: ['users.email', 'users.password_hash', 'users.role'] },
    { from: 'seed', to: 'models', label: 'inserts demo users', reads: ['users'], writes: ['users'] },

    // api: task lifecycle
    { from: 'claim-next', to: 'apply-action', label: 'CLAIM' },
    { from: 'submit-task', to: 'apply-action', label: 'SUBMIT' },
    { from: 'reopen-task', to: 'apply-action', label: 'REOPEN' },
    { from: 'review-task', to: 'apply-action', label: 'APPROVE / REJECT' },
    { from: 'apply-action', to: 'next-status', label: 'next_status(status, action, role)' },
    { from: 'next-status', to: 'transitions', label: 'looks up (status, action)' },
    { from: 'allowed-actions', to: 'transitions', label: 'filters by status + role' },
    { from: 'next-status', to: 'lifecycle', label: 'moves a task' },
    { from: 'st-pending', to: 'st-in-progress', label: 'claim · annotator' },
    { from: 'st-in-progress', to: 'st-submitted', label: 'submit · annotator' },
    { from: 'st-submitted', to: 'st-approved', label: 'approve · reviewer' },
    { from: 'st-submitted', to: 'st-rejected', label: 'reject · reviewer' },
    { from: 'st-rejected', to: 'st-in-progress', label: 'reopen · annotator' },

    // api: persistence
    { from: 'upload-batch', to: 'models', label: 'INSERT Image + pending Task' },
    { from: 'claim-next', to: 'models', label: 'FOR UPDATE SKIP LOCKED' },
    { from: 'list-tasks', to: 'models', label: 'SELECT tasks', reads: ['tasks.status', 'tasks.assignee_id', 'tasks.created_at'] },
    { from: 'submit-task', to: 'models', label: 'commit status' },
    { from: 'reopen-task', to: 'models', label: 'commit status' },
    { from: 'annotations', to: 'models', label: 'replaces Annotation rows' },
    { from: 'review-queue', to: 'models', label: 'SELECT submitted tasks' },
    { from: 'review-task', to: 'models', label: 'INSERT Review' },
    { from: 'request-export', to: 'models', label: 'INSERT Export (queued)' },
    { from: 'get-export', to: 'models', label: 'loads Export' },
    { from: 'models', to: 'postgres', label: 'SQL (SQLAlchemy)', tech: 'SQL over TCP (psycopg)', icon: 'sql' },

    // api: storage and queue
    { from: 'task-to-dict', to: 'image-to-dict', label: 'embeds image' },
    { from: 'image-to-dict', to: 'presigned-url', label: 'image + thumbnail URLs' },
    { from: 'export-to-dict', to: 'presigned-url', label: 'download_url' },
    { from: 'upload-batch', to: 'upload-image', label: 'stores each original' },
    { from: 'upload-image', to: 'minio', label: 'PUT originals', tech: 'S3 API (boto3)' },
    { from: 'upload-batch', to: 'enqueue-thumbnail', label: 'per image, after commit' },
    { from: 'request-export', to: 'enqueue-export', label: 'enqueue export' },
    { from: 'enqueue-thumbnail', to: 'thumbnails-queue', label: 'enqueues generate_thumbnail', tech: 'Redis protocol (RQ)', writes: ['job-thumbnail'], dashed: true, icon: 'stack-push' },
    { from: 'enqueue-export', to: 'exports-queue', label: 'enqueues export_approved', tech: 'Redis protocol (RQ)', writes: ['job-export'], dashed: true, icon: 'stack-push' },

    // worker
    { from: 'wmain', to: 'thumbnails-queue', label: 'consumes jobs', tech: 'Redis protocol (RQ)', dashed: true },
    { from: 'wmain', to: 'exports-queue', label: 'consumes jobs', tech: 'Redis protocol (RQ)', dashed: true },
    { from: 'wmain', to: 'thumb', label: 'runs generate_thumbnail' },
    { from: 'wmain', to: 'export-approved', label: 'runs export_approved' },
    { from: 'thumb', to: 'postgres', label: 'thumb key + size', tech: 'SQL over TCP (psycopg)' },
    { from: 'thumb', to: 'minio', label: 'GET original · PUT thumb', tech: 'S3 API (boto3)' },
    { from: 'export-approved', to: 'approved-boxes', label: 'executes' },
    { from: 'export-approved', to: 'build-coco', label: 'rows → COCO dict' },
    { from: 'export-approved', to: 'postgres', label: 'reads approved · updates exports', tech: 'SQL over TCP (psycopg)' },
    { from: 'export-approved', to: 'minio', label: 'PUT COCO file', tech: 'S3 API (boto3)' },

    // infrastructure
    { from: 'minio-init', to: 'minio', label: 'creates buckets', tech: 'S3 API (mc)', dashed: true }
  ],

  scenarios: [
    { id: 'upload', name: 'Upload a batch + thumbnails',
      desc: 'An admin uploads images. The API stores them and creates one pending task per image; thumbnails are produced afterwards by the worker. All /api calls pass through the /api/ proxy of the web server (Deployment tab).',
      steps: [
        { from: 'admin', to: 'admin-page', label: 'batch name + files, Upload' },
        { from: 'admin-page', to: 'client', label: 'uploadBatch(batchName, files)' },
        { from: 'client', to: 'upload-batch', label: 'POST /api/images (multipart)' },
        { from: 'upload-batch', to: 'require-role', label: 'require_role("admin")', reads: ['users.id', 'users.role'] },
        { from: 'upload-batch', to: 'upload-image', label: 'per file: upload_image(key, bytes)' },
        { from: 'upload-image', to: 'minio', label: 'PUT images/<batch>/<uuid>-<name>', writes: ['bucket-images'] },
        { from: 'upload-batch', to: 'models', label: 'add Image, flush, add Task(pending)', writes: ['images.batch_name', 'images.filename', 'images.storage_key', 'images.uploaded_by', 'tasks.image_id', 'tasks.status'] },
        { from: 'models', to: 'postgres', label: 'INSERT images, tasks · COMMIT', writes: ['images', 'tasks'] },
        { from: 'upload-batch', to: 'enqueue-thumbnail', label: 'per image: enqueue_thumbnail(id)' },
        { from: 'enqueue-thumbnail', to: 'thumbnails-queue', label: 'enqueue generate_thumbnail', writes: ['job-thumbnail'] },
        { from: 'upload-batch', to: 'client', label: '201 · image_ids', reads: ['images.id'], reply: true },
        { from: 'thumbnails-queue', to: 'wmain', label: 'next job', reads: ['job-thumbnail'] },
        { from: 'wmain', to: 'thumb', label: 'generate_thumbnail(image_id)', reads: ['job-thumbnail.image_id'] },
        { from: 'thumb', to: 'postgres', label: 'SELECT storage_key', reads: ['images.id', 'images.storage_key'] },
        { from: 'thumb', to: 'minio', label: 'GET original from images', reads: ['bucket-images'] },
        { from: 'thumb', to: 'minio', label: 'PUT thumbnails/<id>.jpg (≤ 320 px)', writes: ['bucket-thumbnails'] },
        { from: 'thumb', to: 'postgres', label: 'UPDATE images: thumbnail_key, w, h', writes: ['images.thumbnail_key', 'images.width', 'images.height'] }
      ] },

    { id: 'annotate', name: 'Annotate + submit',
      desc: 'An annotator claims the oldest pending task, draws boxes and submits it. Status: pending → in_progress → submitted.',
      actor: 'annotator',
      goal: 'Get the next image annotated with labelled boxes and handed over for review.',
      trigger: 'The annotator opens /annotate, which asks the API for the next task.',
      preconditions: [
        'Signed in with the annotator role: POST /api/tasks/next and POST /api/tasks/{id}/submit require it.',
        'A task is pending, or the annotator already has one in progress; otherwise the API answers 404 "no pending tasks".'
      ],
      outcome: 'The task is submitted with at least one box (an empty submit is refused with 422) and appears in the review queue.',
      steps: [
        { from: 'annotator', to: 'annotate-page', label: 'opens /annotate' },
        { from: 'annotate-page', to: 'client', label: 'claimNextTask()' },
        { from: 'client', to: 'claim-next', label: 'POST /api/tasks/next' },
        { from: 'claim-next', to: 'models', label: 'no open task → oldest pending, SKIP LOCKED', reads: ['tasks.assignee_id', 'tasks.status', 'tasks.created_at'] },
        { from: 'claim-next', to: 'apply-action', label: 'apply_action(task, CLAIM, annotator)' },
        { from: 'apply-action', to: 'next-status', label: 'pending + claim → in_progress' },
        { from: 'claim-next', to: 'models', label: 'set assignee_id · commit', writes: ['tasks.status', 'tasks.assignee_id', 'tasks.updated_at'] },
        { from: 'claim-next', to: 'task-to-dict', label: 'task_to_dict(task)', reads: ['tasks.id', 'tasks.status', 'tasks.assignee_id', 'annotations', 'reviews.decision', 'reviews.comment'], writes: ['task-json'] },
        { from: 'task-to-dict', to: 'image-to-dict', label: 'image_to_dict(task.image)', reads: ['images'], writes: ['image-json'] },
        { from: 'image-to-dict', to: 'presigned-url', label: 'sign image + thumbnail URLs', reads: ['images.storage_key', 'images.thumbnail_key'], writes: ['image-json.url', 'image-json.thumbnail_url'] },
        { from: 'claim-next', to: 'client', label: '200 · task with image.url', reads: ['task-json'], reply: true },
        { from: 'annotate-page', to: 'canvas', label: 'render image + boxes' },
        { from: 'canvas', to: 'minio', label: 'GET image (presigned URL)', reads: ['bucket-images'] },
        { from: 'annotator', to: 'canvas', label: 'drags to draw labelled boxes' },
        { from: 'annotator', to: 'annotate-page', label: 'Submit for review',
          images: [{ src: 'img/annotate-page.svg', kind: 'illustration', illustrative: true,
            alt: 'Wireframe of the Annotate page with two boxes drawn and the Submit for review button, which is enabled once there is at least one box.',
            caption: 'What the annotator sees at this step: an illustrative wireframe from AnnotatePage.tsx, not a screenshot.' }] },
        { from: 'annotate-page', to: 'client', label: 'saveAnnotations(task.id, boxes)' },
        { from: 'client', to: 'annotations', label: 'PUT /api/tasks/{id}/annotations', writes: ['box-json'] },
        { from: 'annotations', to: 'models', label: 'in_progress? replace Annotation rows', reads: ['tasks.assignee_id', 'tasks.status'], writes: ['annotations'] },
        { from: 'annotate-page', to: 'client', label: 'submitTask(task.id)' },
        { from: 'client', to: 'submit-task', label: 'POST /api/tasks/{id}/submit' },
        { from: 'submit-task', to: 'apply-action', label: 'apply_action(task, SUBMIT, annotator)' },
        { from: 'apply-action', to: 'next-status', label: 'in_progress + submit → submitted' },
        { from: 'submit-task', to: 'models', label: 'commit', reads: ['tasks.assignee_id', 'annotations.task_id'], writes: ['tasks.status', 'tasks.updated_at'] },
        { from: 'models', to: 'postgres', label: "UPDATE tasks SET status = 'submitted'", writes: ['tasks.status', 'tasks.updated_at'] }
      ] },

    { id: 'review', name: 'Review: reject, rework, approve',
      desc: 'A reviewer rejects a submitted task with a comment, the annotator reopens and resubmits it, and the reviewer approves. Status: submitted → rejected → in_progress → submitted → approved.',
      steps: [
        { from: 'reviewer', to: 'review-page', label: 'opens /review' },
        { from: 'review-page', to: 'client', label: 'getReviewQueue()' },
        { from: 'client', to: 'review-queue', label: 'GET /api/reviews/queue' },
        { from: 'review-queue', to: 'models', label: 'SELECT submitted ORDER BY updated_at', reads: ['tasks.status', 'tasks.updated_at', 'images', 'annotations', 'reviews.decision', 'reviews.comment'] },
        { from: 'review-page', to: 'minio', label: 'GET thumbnails (presigned URLs)', reads: ['bucket-thumbnails'] },
        { from: 'review-page', to: 'canvas', label: 'selected task, read-only' },
        { from: 'reviewer', to: 'review-page', label: 'types comment, Reject',
          images: [{ src: 'img/review-queue.svg', kind: 'illustration', illustrative: true,
            alt: 'Wireframe of the Review queue page with a task selected; Reject stays disabled until a comment is typed.',
            caption: 'What the reviewer sees at this step: an illustrative wireframe from ReviewQueuePage.tsx, not a screenshot.' }] },
        { from: 'review-page', to: 'client', label: 'reviewTask(id, "rejected", comment)' },
        { from: 'client', to: 'review-task', label: 'POST /api/tasks/{id}/reviews' },
        { from: 'review-task', to: 'apply-action', label: 'apply_action(task, REJECT, reviewer)' },
        { from: 'apply-action', to: 'next-status', label: 'submitted + reject → rejected' },
        { from: 'review-task', to: 'models', label: 'add Review(rejected, comment) · commit', writes: ['reviews', 'tasks.status', 'tasks.updated_at'] },
        { from: 'annotate-page', to: 'client', label: 'listMyRejectedTasks()' },
        { from: 'client', to: 'list-tasks', label: 'GET /api/tasks?status=rejected&mine=true' },
        { from: 'list-tasks', to: 'client', label: 'tasks with last_review.comment', reads: ['task-json', 'review-json.comment'], reply: true },
        { from: 'annotator', to: 'annotate-page', label: 'reads comment, Fix' },
        { from: 'annotate-page', to: 'client', label: 'reopenTask(id)' },
        { from: 'client', to: 'reopen-task', label: 'POST /api/tasks/{id}/reopen' },
        { from: 'reopen-task', to: 'apply-action', label: 'apply_action(task, REOPEN, annotator)', writes: ['tasks.status', 'tasks.updated_at'] },
        { from: 'apply-action', to: 'next-status', label: 'rejected + reopen → in_progress' },
        { from: 'annotator', to: 'canvas', label: 'corrects the boxes' },
        { from: 'annotate-page', to: 'client', label: 'saveAnnotations() then submitTask()', writes: ['box-json', 'annotations'] },
        { from: 'client', to: 'submit-task', label: 'POST /api/tasks/{id}/submit' },
        { from: 'submit-task', to: 'apply-action', label: 'in_progress + submit → submitted', writes: ['tasks.status', 'tasks.updated_at'] },
        { from: 'reviewer', to: 'review-page', label: 'Approve' },
        { from: 'review-page', to: 'client', label: 'reviewTask(id, "approved", "")' },
        { from: 'client', to: 'review-task', label: 'POST /api/tasks/{id}/reviews' },
        { from: 'review-task', to: 'apply-action', label: 'apply_action(task, APPROVE, reviewer)' },
        { from: 'apply-action', to: 'next-status', label: 'submitted + approve → approved (final)' },
        { from: 'review-task', to: 'models', label: 'add Review(approved) · commit', writes: ['reviews', 'tasks.status', 'tasks.updated_at'] }
      ] },

    { id: 'export', name: 'Export approved tasks (COCO)', color: 'teal',   // a flow colour by hand; the other scenarios get theirs by order
      desc: 'An admin requests an export. The API only queues it; the worker builds the file and the page polls until a download URL appears.',
      actor: 'admin',
      goal: 'Download every approved annotation as one COCO-style JSON file.',
      trigger: 'The admin clicks "Export approved annotations" on the admin page.',
      preconditions: 'Signed in with the admin role: POST /api/exports and GET /api/exports/{id} require it.',
      outcome: 'The worker writes exports/export-<id>.coco.json to MinIO and marks the export done with its task count; the page shows a presigned download URL.',
      steps: [
        { from: 'admin', to: 'admin-page', label: 'Export approved annotations' },
        { from: 'admin-page', to: 'client', label: 'requestExport()' },
        { from: 'client', to: 'request-export', label: 'POST /api/exports' },
        { from: 'request-export', to: 'models', label: 'add Export(status=queued) · commit', writes: ['exports'] },
        { from: 'request-export', to: 'enqueue-export', label: 'enqueue_export(export.id)' },
        { from: 'enqueue-export', to: 'exports-queue', label: 'enqueue export_approved (600 s)', writes: ['job-export'] },
        { from: 'request-export', to: 'client', label: '202 · status queued', reads: ['export-json'], reply: true },
        { from: 'exports-queue', to: 'wmain', label: 'next job', reads: ['job-export'] },
        { from: 'wmain', to: 'export-approved', label: 'export_approved(export_id)', reads: ['job-export.export_id'] },
        { from: 'export-approved', to: 'postgres', label: "UPDATE exports SET status = 'running'", writes: ['exports.status'] },
        { from: 'export-approved', to: 'approved-boxes', label: 'execute APPROVED_BOXES' },
        { from: 'export-approved', to: 'postgres', label: "SELECT boxes WHERE status = 'approved'", reads: ['tasks.id', 'tasks.image_id', 'tasks.status', 'images.id', 'images.filename', 'images.width', 'images.height', 'annotations.id', 'annotations.task_id', 'annotations.label', 'annotations.x', 'annotations.y', 'annotations.width', 'annotations.height'] },
        { from: 'export-approved', to: 'build-coco', label: 'build_coco(rows)', writes: ['coco-file', 'coco-image', 'coco-annotation', 'coco-category'] },
        { from: 'export-approved', to: 'minio', label: 'PUT exports/export-<id>.coco.json', writes: ['bucket-exports'] },
        { from: 'export-approved', to: 'postgres', label: 'UPDATE exports: done, key, task_count', writes: ['exports.status', 'exports.storage_key', 'exports.task_count', 'exports.finished_at'] },
        { from: 'admin-page', to: 'client', label: 'getExport(id) every 2 s' },
        { from: 'client', to: 'get-export', label: 'GET /api/exports/{id}' },
        { from: 'get-export', to: 'export-to-dict', label: 'export_to_dict(export)', reads: ['exports'], writes: ['export-json'] },
        { from: 'export-to-dict', to: 'presigned-url', label: 'sign exports/<storage_key>', reads: ['exports.storage_key'], writes: ['export-json.download_url'] },
        { from: 'get-export', to: 'client', label: '200 · done + download_url', reads: ['export-json'], reply: true },
        { from: 'admin', to: 'admin-page', label: 'clicks Download COCO JSON' },
        { from: 'admin-page', to: 'minio', label: 'GET export file (presigned URL)', reads: ['bucket-exports', 'coco-file'] }
      ] }
  ],

  // ───────────── Data layer: the data models, where they live, and how their identifiers connect ─────────────
  schemas: [
    { id: 'pg', name: 'PostgreSQL schema', icon: 'si:postgresql', kind: 'relational', format: 'sql', in: 'postgres', tech: ['PostgreSQL 16', 'SQLAlchemy 2'],
      path: 'db/migrations/001_init.sql',
      desc: 'The system of record: six tables created once by db/migrations/001_init.sql. The API maps them with SQLAlchemy models; the worker uses plain SQL.' },
    { id: 'buckets', name: 'MinIO buckets', icon: 'si:minio', kind: 'object-store', in: 'minio', tech: ['MinIO', 'S3 API'],
      path: 'docker-compose.yml', line: 70,
      desc: 'The three buckets minio-init creates (mc mb). An object is found by its key; PostgreSQL keeps the keys, never the bytes.' },
    // one schema per queue: a schema lives in one store
    { id: 'rq-thumbnails', name: 'RQ thumbnail jobs', icon: 'si:redis', kind: 'queue', in: 'thumbnails-queue', tech: ['RQ', 'Redis 7'],
      path: 'api/app/queue.py', line: 13,
      desc: 'The job the API enqueues on "thumbnails" and the worker runs. It names its function by dotted path and carries one id; the worker reads everything else from PostgreSQL.' },
    { id: 'rq-exports', name: 'RQ export jobs', icon: 'si:redis', kind: 'queue', in: 'exports-queue', tech: ['RQ', 'Redis 7'],
      path: 'api/app/queue.py', line: 14,
      desc: 'The job the API enqueues on "exports" and the worker runs, with the same shape: a dotted function path and one id.' },
    { id: 'coco', name: 'COCO export file', icon: 'si:json', kind: 'json-schema', format: 'json-schema', in: 'minio', tech: ['JSON', 'JSON Schema 2020-12'],
      path: 'schemas/coco-export.schema.json',
      desc: 'The JSON file an export produces, stored as an object of the exports bucket (so it lives in MinIO). The worker builds it (build_coco, see "Defined in"); the admin downloads it through a presigned URL.' },
    { id: 'api-json', name: 'API JSON payloads', icon: 'si:fastapi', kind: 'api', in: 'api', tech: ['FastAPI', 'TypeScript'],
      path: 'api/app/routes/',
      desc: 'Plain dicts built by the routers (there are no response models), typed again in web/src/api/client.ts. Only the task and export payloads are drawn: they carry the presigned URLs and nest the other objects.' },
    { id: 'vocab', name: 'Annotation vocabulary', icon: 'topology-star', kind: 'ontology', format: 'owl', in: 'iat', namespace: 'https://example.org/iat#',
      tech: ['OWL 2', 'SKOS'], path: 'schemas/annotation-vocabulary.ttl', line: 16,
      desc: 'A small OWL ontology of the domain, aligned with the W3C Web Annotation vocabulary (oa:), schema.org and Dublin Core. A documentation artefact that no service loads, so it sits on the system as a whole.' },
    { id: 'task-ld', name: 'Task JSON-LD context', icon: 'file-code', kind: 'other', format: 'jsonld-context', in: 'api', namespace: 'https://example.org/iat#',
      tech: ['JSON-LD'], path: 'schemas/task.context.jsonld', line: 2,
      desc: 'Turns the task JSON of the API into linked data in the terms of the annotation vocabulary. The API does not serve it yet: a client applies it to a task answer.' }
  ],

  entities: [
    // PostgreSQL: db/migrations/001_init.sql, mapped by the SQLAlchemy models in api/app/models.py
    { id: 'users', schema: 'pg', name: 'users', code: 'models', path: 'db/migrations/001_init.sql', line: 3,
      desc: 'Accounts. One demo user per role is created on the first API start (seed_demo_users).',
      fields: [
        { name: 'id',            type: 'SERIAL', pk: true, line: 4 },
        { name: 'email',         type: 'TEXT', required: true, unique: true, line: 5, desc: 'The login name.' },
        { name: 'password_hash', type: 'TEXT', required: true, line: 6, desc: 'bcrypt hash (passlib). Never returned by the API.' },
        { name: 'role',          type: 'TEXT', required: true, values: ['admin', 'annotator', 'reviewer'], line: 7 }
      ] },
    { id: 'images', schema: 'pg', name: 'images', code: 'models', path: 'db/migrations/001_init.sql', line: 10,
      desc: 'One row per uploaded file. The bytes are in MinIO: storage_key and thumbnail_key are object keys.',
      fields: [
        { name: 'id',            type: 'SERIAL', pk: true, line: 11 },
        { name: 'batch_name',    type: 'TEXT', required: true, line: 12 },
        { name: 'filename',      type: 'TEXT', required: true, line: 13, desc: 'The name of the uploaded file.' },
        { name: 'storage_key',   type: 'TEXT', required: true, ref: 'bucket-images.key', refLabel: 'object key', soft: true, line: 14 },
        { name: 'thumbnail_key', type: 'TEXT', ref: 'bucket-thumbnails.key', refLabel: 'object key', soft: true, line: 15, desc: 'Set by the thumbnail job; NULL until it has run.' },
        { name: 'width',         type: 'INTEGER', line: 16, desc: 'Pixels, set by the thumbnail job.' },
        { name: 'height',        type: 'INTEGER', line: 17, desc: 'Pixels, set by the thumbnail job.' },
        { name: 'uploaded_by',   type: 'INTEGER', required: true, ref: 'users.id', refLabel: 'uploaded by', line: 18 },
        { name: 'created_at',    type: 'TIMESTAMPTZ', required: true, default: 'now()', line: 19 }
      ] },
    { id: 'tasks', schema: 'pg', name: 'tasks', code: 'models', path: 'db/migrations/001_init.sql', line: 23,
      desc: 'One task per image (image_id is UNIQUE). Its status is the annotation lifecycle; apply_action() is the only code that changes it.',
      notes: ['tasks_status_idx serves claim_next_task() (pending, oldest first). The review queue orders by updated_at, which no index covers.'],
      fields: [
        { name: 'id',          type: 'SERIAL', pk: true, line: 24 },
        { name: 'image_id',    type: 'INTEGER', required: true, unique: true, ref: 'images.id', onDelete: 'cascade', line: 25 },
        { name: 'assignee_id', type: 'INTEGER', ref: 'users.id', refLabel: 'assignee', line: 26, desc: 'The annotator who claimed the task; NULL while it is pending.' },
        { name: 'status',      type: 'TEXT', required: true, default: "'pending'", values: ['pending', 'in_progress', 'submitted', 'approved', 'rejected'], states: 'lifecycle', line: 27 },
        { name: 'created_at',  type: 'TIMESTAMPTZ', required: true, default: 'now()', line: 29 },
        { name: 'updated_at',  type: 'TIMESTAMPTZ', required: true, default: 'now()', line: 30, desc: 'Refreshed by the ORM on every UPDATE (onupdate=func.now(), api/app/models.py line 41); the database has no trigger.' }
      ],
      indexes: [{ name: 'tasks_status_idx', fields: ['status', 'created_at'] }] },
    { id: 'annotations', schema: 'pg', name: 'annotations', code: 'models', path: 'db/migrations/001_init.sql', line: 35,
      desc: 'Labelled bounding boxes, in pixels of the original image. Saving a task replaces all its rows (delete-orphan cascade on Task.annotations).',
      fields: [
        { name: 'id',         type: 'SERIAL', pk: true, line: 36 },
        { name: 'task_id',    type: 'INTEGER', required: true, ref: 'tasks.id', onDelete: 'cascade', line: 37 },
        { name: 'label',      type: 'TEXT', required: true, line: 38, desc: 'Free text. Non-empty is checked by the API (BoxIn), not by the database.' },
        { name: 'x',          type: 'REAL', required: true, line: 39 },
        { name: 'y',          type: 'REAL', required: true, line: 40 },
        { name: 'width',      type: 'REAL', required: true, line: 41 },
        { name: 'height',     type: 'REAL', required: true, line: 42 },
        { name: 'created_at', type: 'TIMESTAMPTZ', required: true, default: 'now()', line: 43 }
      ],
      indexes: [{ name: 'annotations_task_idx', fields: ['task_id'] }] },
    { id: 'reviews', schema: 'pg', name: 'reviews', code: 'models', path: 'db/migrations/001_init.sql', line: 48,
      desc: 'Review history: a task that is rejected and resubmitted has several rows. The task JSON shows only the latest (last_review).',
      fields: [
        { name: 'id',          type: 'SERIAL', pk: true, line: 49 },
        { name: 'task_id',     type: 'INTEGER', required: true, ref: 'tasks.id', onDelete: 'cascade', line: 50 },
        { name: 'reviewer_id', type: 'INTEGER', required: true, ref: 'users.id', refLabel: 'reviewer', line: 51 },
        { name: 'decision',    type: 'TEXT', required: true, values: ['approved', 'rejected'], line: 52 },
        { name: 'comment',     type: 'TEXT', required: true, default: "''", line: 53, desc: 'Required when rejecting: checked by the API (422), not by the database.' },
        { name: 'created_at',  type: 'TIMESTAMPTZ', required: true, default: 'now()', line: 54 }
      ],
      indexes: [{ name: 'reviews_task_idx', fields: ['task_id', 'created_at'] }] },
    { id: 'exports', schema: 'pg', name: 'exports', code: 'models', path: 'db/migrations/001_init.sql', line: 59,
      desc: 'One row per COCO export run. The API inserts it as queued; the worker moves it to running, then done or failed, with plain SQL.',
      fields: [
        { name: 'id',           type: 'SERIAL', pk: true, line: 60 },
        { name: 'requested_by', type: 'INTEGER', required: true, ref: 'users.id', refLabel: 'requested by', line: 61 },
        { name: 'status',       type: 'TEXT', required: true, default: "'queued'", values: ['queued', 'running', 'done', 'failed'], line: 62 },
        { name: 'storage_key',  type: 'TEXT', ref: 'bucket-exports.key', refLabel: 'object key', soft: true, line: 64, desc: 'Set when the file is stored; NULL before, and after a failure.' },
        { name: 'task_count',   type: 'INTEGER', line: 65, desc: 'The number of images in the file (len(coco["images"])): one per approved task, since a task cannot be submitted without a box.' },
        { name: 'created_at',   type: 'TIMESTAMPTZ', required: true, default: 'now()', line: 66 },
        { name: 'finished_at',  type: 'TIMESTAMPTZ', line: 67, desc: 'Set together with status done; stays NULL when the export fails.' }
      ] },

    // MinIO: one entity per bucket; the key layout is its identifier (names in api/app/storage.py and worker/clients.py)
    { id: 'bucket-images', schema: 'buckets', name: 'images', code: ['minio-init', 'upload-batch', 'upload-image'], path: 'api/app/routes/images.py', line: 41,
      desc: 'Original uploads, stored by the API before the rows are committed. Read by the thumbnail job and, through presigned URLs, by the browser.',
      fields: [
        { name: 'key',          type: '<batch_name>/<uuid hex>-<filename>', pk: true, line: 41, desc: 'Built in upload_batch(); kept in images.storage_key.' },
        { name: 'Content-Type', type: 'string', values: ['image/jpeg', 'image/png'], line: 14, desc: 'ALLOWED_TYPES; anything else is refused with 415.' },
        { name: 'body',         type: 'bytes', desc: 'The uploaded file as sent.' }
      ] },
    { id: 'bucket-thumbnails', schema: 'buckets', name: 'thumbnails', code: ['minio-init', 'thumb'], path: 'worker/jobs/thumbnail.py', line: 28,
      desc: 'JPEG thumbnails written by the thumbnail job; the review queue loads them through presigned URLs.',
      fields: [
        { name: 'key',          type: '<image_id>.jpg', pk: true, line: 28, desc: 'Kept in images.thumbnail_key.' },
        { name: 'image_id',     type: 'INTEGER', required: true, ref: 'images.id', refLabel: 'in the key', soft: true, line: 28, desc: 'Key segment: the image it was made from.' },
        { name: 'Content-Type', type: 'string', values: ['image/jpeg'], line: 30 },
        { name: 'body',         type: 'JPEG', line: 26, desc: 'At most 320 × 320 px, RGB, quality 85.' }
      ] },
    { id: 'bucket-exports', schema: 'buckets', name: 'exports', code: ['minio-init', 'export-approved'], path: 'worker/jobs/export_coco.py', line: 57,
      desc: 'COCO files written by the export job; the admin downloads them through a presigned URL.',
      fields: [
        { name: 'key',          type: 'export-<export_id>.coco.json', pk: true, line: 57, desc: 'Kept in exports.storage_key.' },
        { name: 'export_id',    type: 'INTEGER', required: true, ref: 'exports.id', refLabel: 'in the key', soft: true, line: 57, desc: 'Key segment: the export run that wrote it.' },
        { name: 'Content-Type', type: 'string', values: ['application/json'], line: 62 },
        { name: 'body',         type: 'CocoExport', line: 61, desc: 'json.dumps(coco), UTF-8: the COCO export file.' }
      ] },

    // RQ: enqueued in api/app/queue.py, consumed by worker/main.py
    { id: 'job-thumbnail', schema: 'rq-thumbnails', name: 'generate_thumbnail(image_id)', code: ['enqueue-thumbnail', 'thumb'], path: 'api/app/queue.py', line: 18,
      desc: 'Enqueued once per uploaded image, after the commit, on the queue "thumbnails". No job timeout is set (RQ default).',
      fields: [
        { name: 'id',        type: 'string', pk: true, desc: 'RQ job id, returned by enqueue_thumbnail() and not stored anywhere.' },
        { name: 'origin',    type: 'string', required: true, values: ['thumbnails'], line: 13, desc: 'The queue.' },
        { name: 'func_name', type: 'string', required: true, values: ['jobs.thumbnail.generate_thumbnail'], line: 18 },
        { name: 'image_id',  type: 'int', required: true, ref: 'images.id', refLabel: 'job argument', soft: true, line: 18, desc: 'args[0], the only argument.' }
      ] },
    { id: 'job-export', schema: 'rq-exports', name: 'export_approved(export_id)', code: ['enqueue-export', 'export-approved'], path: 'api/app/queue.py', line: 23,
      desc: 'Enqueued by request_export() on the queue "exports".',
      fields: [
        { name: 'id',        type: 'string', pk: true, desc: 'RQ job id, returned by enqueue_export() and not stored anywhere.' },
        { name: 'origin',    type: 'string', required: true, values: ['exports'], line: 14, desc: 'The queue.' },
        { name: 'func_name', type: 'string', required: true, values: ['jobs.export_coco.export_approved'], line: 23 },
        { name: 'export_id', type: 'int', required: true, ref: 'exports.id', refLabel: 'job argument', soft: true, line: 23, desc: 'args[0], the only argument.' },
        { name: 'timeout',   type: 'int', line: 23, desc: 'job_timeout=600: seconds before RQ stops the job.' }
      ] },

    // COCO export file: built by build_coco() in worker/jobs/export_coco.py, documented by schemas/coco-export.schema.json
    { id: 'coco-file', schema: 'coco', name: 'CocoExport', code: ['build-coco', 'export-approved'], iri: 'https://example.org/iat/schemas/coco-export.schema.json',
      path: 'schemas/coco-export.schema.json', line: 4,
      desc: 'The whole file: three arrays. A subset of the COCO object detection format (no info, licenses or segmentation).',
      fields: [
        { name: 'images',      type: 'CocoImage[]', required: true, many: true, line: 10 },
        { name: 'annotations', type: 'CocoAnnotation[]', required: true, many: true, line: 15 },
        { name: 'categories',  type: 'CocoCategory[]', required: true, many: true, line: 20 }
      ] },
    { id: 'coco-image', schema: 'coco', name: 'CocoImage', code: 'build-coco', iri: 'https://example.org/iat/schemas/coco-export.schema.json#/$defs/CocoImage',
      path: 'schemas/coco-export.schema.json', line: 27,
      desc: 'One per approved image, ordered by images.id.',
      fields: [
        { name: 'id',        type: 'integer', pk: true, ref: 'images.id', refLabel: 'same id', soft: true, line: 32 },
        { name: 'file_name', type: 'string', required: true, line: 33, desc: 'images.filename, not the object key.' },
        { name: 'width',     type: 'integer | null', required: true, line: 34, desc: 'images.width; null while the thumbnail job has not run.' },
        { name: 'height',    type: 'integer | null', required: true, line: 35, desc: 'images.height; null while the thumbnail job has not run.' }
      ] },
    { id: 'coco-annotation', schema: 'coco', name: 'CocoAnnotation', code: 'build-coco', iri: 'https://example.org/iat/schemas/coco-export.schema.json#/$defs/CocoAnnotation',
      path: 'schemas/coco-export.schema.json', line: 38,
      desc: 'One per box of an approved task, ordered by image, then by annotation id.',
      fields: [
        { name: 'id',          type: 'integer', pk: true, ref: 'annotations.id', refLabel: 'same id', soft: true, line: 43 },
        { name: 'image_id',    type: 'integer', required: true, ref: 'coco-image.id', soft: true, line: 44 },
        { name: 'category_id', type: 'integer', required: true, ref: 'coco-category.id', soft: true, line: 45 },
        { name: 'bbox',        type: 'number[4]', required: true, many: true, line: 46, desc: '[x, y, width, height]: annotations.x, y, width, height.' },
        { name: 'area',        type: 'number', required: true, line: 58, desc: 'width * height, in square pixels.' },
        { name: 'iscrowd',     type: 'integer', required: true, line: 59, desc: 'Always 0 ("const": 0).' }
      ] },
    { id: 'coco-category', schema: 'coco', name: 'CocoCategory', code: 'build-coco', iri: 'https://example.org/iat/schemas/coco-export.schema.json#/$defs/CocoCategory',
      path: 'schemas/coco-export.schema.json', line: 62,
      desc: 'One per distinct label. Ids are given 1, 2, 3 … in order of first appearance in this export, so they are not stable across exports.',
      fields: [
        { name: 'id',   type: 'integer', pk: true, line: 67 },
        { name: 'name', type: 'string', required: true, unique: true, ref: 'annotations.label', refLabel: 'distinct label', soft: true, line: 68 }
      ] },

    // API JSON: dicts built in api/app/routes/*.py, typed again in web/src/api/client.ts
    { id: 'task-json', schema: 'api-json', name: 'task', code: ['task-to-dict', 'client'], path: 'api/app/routes/tasks.py', line: 15,
      desc: 'What every task route returns (task_to_dict). The web app types it as Task.',
      fields: [
        { name: 'id',          type: 'int', pk: true, ref: 'tasks.id', soft: true, line: 18 },
        { name: 'status',      type: 'string', required: true, values: ['pending', 'in_progress', 'submitted', 'approved', 'rejected'], states: 'lifecycle', line: 19 },
        { name: 'assignee_id', type: 'int | null', required: true, ref: 'users.id', soft: true, line: 20 },
        { name: 'image',       type: 'image', required: true, line: 21 },
        { name: 'annotations', type: 'box[]', required: true, many: true, line: 22 },
        { name: 'last_review', type: 'last_review | null', required: true, line: 26, desc: 'The most recent review only (task.reviews[-1]).' }
      ] },
    { id: 'image-json', schema: 'api-json', name: 'image', code: ['image-to-dict', 'client'], path: 'api/app/routes/images.py', line: 17,
      desc: 'image_to_dict(), also the answer of GET /api/images/{id}. The object keys never leave the API: the browser gets presigned URLs instead.',
      fields: [
        { name: 'id',            type: 'int', pk: true, ref: 'images.id', soft: true, line: 19 },
        { name: 'batch_name',    type: 'string', required: true, line: 20, desc: 'Sent, but missing from the Task type in web/src/api/client.ts.' },
        { name: 'filename',      type: 'string', required: true, line: 21 },
        { name: 'width',         type: 'int | null', required: true, line: 22 },
        { name: 'height',        type: 'int | null', required: true, line: 23 },
        { name: 'url',           type: 'string', required: true, ref: 'bucket-images', refLabel: 'presigned GET', soft: true, line: 24, desc: 'Signed for 1 h against the public MinIO endpoint.' },
        { name: 'thumbnail_url', type: 'string | null', required: true, ref: 'bucket-thumbnails', refLabel: 'presigned GET', soft: true, line: 25, desc: 'null until the thumbnail job has run.' }
      ] },
    { id: 'box-json', schema: 'api-json', name: 'box', code: ['task-to-dict', 'annotations', 'client'], path: 'api/app/routes/tasks.py', line: 23,
      desc: 'One annotation in the task JSON. PUT …/annotations takes a list of the same objects without id (BoxIn, api/app/routes/annotations.py line 15).',
      fields: [
        { name: 'id',     type: 'int', pk: true, ref: 'annotations.id', soft: true, line: 23, desc: 'Absent in the PUT body.' },
        { name: 'label',  type: 'string', required: true, line: 23, desc: 'BoxIn: at least one character.' },
        { name: 'x',      type: 'float', required: true, line: 23, desc: 'BoxIn: ≥ 0.' },
        { name: 'y',      type: 'float', required: true, line: 23, desc: 'BoxIn: ≥ 0.' },
        { name: 'width',  type: 'float', required: true, line: 23, desc: 'BoxIn: > 0.' },
        { name: 'height', type: 'float', required: true, line: 23, desc: 'BoxIn: > 0.' }
      ] },
    { id: 'review-json', schema: 'api-json', name: 'last_review', code: ['task-to-dict', 'client'], path: 'api/app/routes/tasks.py', line: 26,
      desc: 'The latest row of reviews for the task, without its id; null when the task was never reviewed.',
      fields: [
        { name: 'decision', type: 'string', required: true, values: ['approved', 'rejected'], line: 27 },
        { name: 'comment',  type: 'string', required: true, line: 27 }
      ] },
    { id: 'export-json', schema: 'api-json', name: 'export', code: ['export-to-dict', 'client'], path: 'api/app/routes/export.py', line: 13,
      desc: 'export_to_dict(), the answer of POST /api/exports and GET /api/exports/{id}. The web app types it as ExportJob, without the two timestamps.',
      fields: [
        { name: 'id',           type: 'int', pk: true, ref: 'exports.id', soft: true, line: 15 },
        { name: 'status',       type: 'string', required: true, values: ['queued', 'running', 'done', 'failed'], line: 16 },
        { name: 'task_count',   type: 'int | null', required: true, line: 17 },
        { name: 'created_at',   type: 'datetime', required: true, line: 18 },
        { name: 'finished_at',  type: 'datetime | null', required: true, line: 19 },
        { name: 'download_url', type: 'string | null', required: true, ref: 'bucket-exports', refLabel: 'presigned GET', soft: true, line: 20, desc: 'null until the worker has stored the file.' }
      ] },

    // Annotation vocabulary: schemas/annotation-vocabulary.ttl (one entity per class; its properties are the fields)
    { id: 'iat-user', schema: 'vocab', name: 'iat:User', iri: 'https://example.org/iat#User', path: 'schemas/annotation-vocabulary.ttl', line: 23,
      desc: 'Someone who can sign in; a schema:Person. The role is one of three disjoint subclasses.',
      fields: [
        { name: 'iat:email', type: 'xsd:string', iri: 'https://example.org/iat#email', line: 46, desc: 'Sub-property of schema:email.' }
      ] },
    { id: 'iat-admin', schema: 'vocab', name: 'iat:Admin', iri: 'https://example.org/iat#Admin', path: 'schemas/annotation-vocabulary.ttl', line: 28,
      desc: "users.role = 'admin'." },
    { id: 'iat-annotator', schema: 'vocab', name: 'iat:Annotator', iri: 'https://example.org/iat#Annotator', path: 'schemas/annotation-vocabulary.ttl', line: 33,
      desc: "users.role = 'annotator'." },
    { id: 'iat-reviewer', schema: 'vocab', name: 'iat:Reviewer', iri: 'https://example.org/iat#Reviewer', path: 'schemas/annotation-vocabulary.ttl', line: 38,
      desc: "users.role = 'reviewer'." },
    { id: 'iat-image', schema: 'vocab', name: 'iat:Image', iri: 'https://example.org/iat#Image', path: 'schemas/annotation-vocabulary.ttl', line: 54,
      desc: 'An uploaded image; a schema:ImageObject.',
      fields: [
        { name: 'iat:batch',      type: 'xsd:string', iri: 'https://example.org/iat#batch', line: 59 },
        { name: 'iat:fileName',   type: 'xsd:string', iri: 'https://example.org/iat#fileName', line: 64 },
        { name: 'iat:width',      iri: 'https://example.org/iat#width', line: 74, desc: 'Pixels. No domain or range: boxes use it too.' },
        { name: 'iat:height',     iri: 'https://example.org/iat#height', line: 77, desc: 'Pixels. No domain or range: boxes use it too.' },
        { name: 'iat:uploadedBy', type: 'iat:Admin', ref: 'iat-admin', iri: 'https://example.org/iat#uploadedBy', line: 69 },
        { name: 'iat:created',    type: 'xsd:dateTime', iri: 'https://example.org/iat#created', line: 80, desc: 'Sub-property of dcterms:created.' }
      ] },
    { id: 'iat-task', schema: 'vocab', name: 'iat:Task', iri: 'https://example.org/iat#Task', path: 'schemas/annotation-vocabulary.ttl', line: 87,
      desc: 'The annotation work on one image.',
      fields: [
        { name: 'iat:image',    type: 'iat:Image', unique: true, ref: 'iat-image', iri: 'https://example.org/iat#image', line: 91, desc: 'Functional and inverse functional: one task per image.' },
        { name: 'iat:assignee', type: 'iat:Annotator', ref: 'iat-annotator', iri: 'https://example.org/iat#assignee', line: 96 },
        { name: 'iat:status',   type: 'iat:TaskStatus', ref: 'iat-task-status', iri: 'https://example.org/iat#status', line: 101 }
      ] },
    { id: 'iat-task-status', schema: 'vocab', name: 'iat:TaskStatus', kind: 'enum', iri: 'https://example.org/iat#TaskStatus', path: 'schemas/annotation-vocabulary.ttl', line: 106,
      desc: 'An enumerated class of five SKOS concepts. skos:notation holds the value stored in tasks.status (iat:inProgress is "in_progress").',
      values: ['iat:pending', 'iat:inProgress', 'iat:submitted', 'iat:approved', 'iat:rejected'] },
    { id: 'iat-annotation', schema: 'vocab', name: 'iat:Annotation', iri: 'https://example.org/iat#Annotation', path: 'schemas/annotation-vocabulary.ttl', line: 147,
      desc: 'A labelled box: an oa:Annotation motivated by oa:classifying, whose body is the label and whose target is the xywh region of the image.',
      fields: [
        { name: 'iat:task',    type: 'iat:Task', ref: 'iat-task', iri: 'https://example.org/iat#task', line: 153 },
        { name: 'iat:label',   type: 'xsd:string', iri: 'https://example.org/iat#label', line: 158 },
        { name: 'iat:x',       type: 'xsd:double', iri: 'https://example.org/iat#x', line: 163 },
        { name: 'iat:y',       type: 'xsd:double', iri: 'https://example.org/iat#y', line: 168 },
        { name: 'iat:width',   iri: 'https://example.org/iat#width', line: 74 },
        { name: 'iat:height',  iri: 'https://example.org/iat#height', line: 77 },
        { name: 'iat:created', type: 'xsd:dateTime', iri: 'https://example.org/iat#created', line: 80 }
      ] },
    { id: 'iat-review', schema: 'vocab', name: 'iat:Review', iri: 'https://example.org/iat#Review', path: 'schemas/annotation-vocabulary.ttl', line: 175,
      desc: 'A review decision: an oa:Annotation motivated by oa:assessing, whose target is the task.',
      fields: [
        { name: 'iat:reviewOf', type: 'iat:Task', ref: 'iat-task', iri: 'https://example.org/iat#reviewOf', line: 181, desc: 'Sub-property of oa:hasTarget.' },
        { name: 'iat:reviewer', type: 'iat:Reviewer', ref: 'iat-reviewer', iri: 'https://example.org/iat#reviewer', line: 187, desc: 'Sub-property of dcterms:creator.' },
        { name: 'iat:decision', type: 'string', values: ['approved', 'rejected'], iri: 'https://example.org/iat#decision', line: 193 },
        { name: 'iat:comment',  type: 'xsd:string', iri: 'https://example.org/iat#comment', line: 198 },
        { name: 'iat:created',  type: 'xsd:dateTime', iri: 'https://example.org/iat#created', line: 80 }
      ] },

    // JSON-LD context: schemas/task.context.jsonld (one field per term; type = what the term expands to)
    { id: 'task-context', schema: 'task-ld', name: 'task.context.jsonld', kind: 'document', path: 'schemas/task.context.jsonld', line: 2,
      desc: 'One term per key of the task JSON and of the image, box and last_review inside it. Each status value is a term too, so "in_progress" becomes the individual iat:inProgress.',
      notes: ['assignee_id is left out on purpose: it is a bare integer, not the IRI of a user, and keys without a term are dropped.', 'The nodes stay untyped (the JSON has no type key); their classes follow from the rdfs:domain of the properties.'],
      fields: [
        { name: 'id',            type: 'dcterms:identifier', iri: 'http://purl.org/dc/terms/identifier', line: 8 },
        { name: 'status',        type: 'iat:status · @vocab', values: ['pending', 'in_progress', 'submitted', 'approved', 'rejected'], iri: 'https://example.org/iat#status', line: 9 },
        { name: 'image',         type: 'iat:image', iri: 'https://example.org/iat#image', line: 16 },
        { name: 'batch_name',    type: 'iat:batch', iri: 'https://example.org/iat#batch', line: 17 },
        { name: 'filename',      type: 'iat:fileName', iri: 'https://example.org/iat#fileName', line: 18 },
        { name: 'width',         type: 'iat:width', iri: 'https://example.org/iat#width', line: 19 },
        { name: 'height',        type: 'iat:height', iri: 'https://example.org/iat#height', line: 20 },
        { name: 'url',           type: 'schema:contentUrl · @id', iri: 'https://schema.org/contentUrl', line: 21 },
        { name: 'thumbnail_url', type: 'schema:thumbnailUrl · @id', iri: 'https://schema.org/thumbnailUrl', line: 22 },
        { name: 'annotations',   type: '@reverse iat:task', many: true, iri: 'https://example.org/iat#task', line: 24, desc: 'Each box points at the task.' },
        { name: 'label',         type: 'iat:label', iri: 'https://example.org/iat#label', line: 25 },
        { name: 'x',             type: 'iat:x · xsd:double', iri: 'https://example.org/iat#x', line: 26 },
        { name: 'y',             type: 'iat:y · xsd:double', iri: 'https://example.org/iat#y', line: 27 },
        { name: 'last_review',   type: '@reverse iat:reviewOf', iri: 'https://example.org/iat#reviewOf', line: 29, desc: 'The review points at the task.' },
        { name: 'decision',      type: 'iat:decision', iri: 'https://example.org/iat#decision', line: 30 },
        { name: 'comment',       type: 'iat:comment', iri: 'https://example.org/iat#comment', line: 31 }
      ] }
  ],

  relations: [
    // nesting: objects inside objects, a file inside a bucket
    { from: 'task-json.image',       to: 'image-json',      kind: 'contains', card: ['1', '1'] },
    { from: 'task-json.annotations', to: 'box-json',        kind: 'contains', card: ['1', '0..*'] },
    { from: 'task-json.last_review', to: 'review-json',     kind: 'contains', card: ['1', '0..1'] },
    { from: 'coco-file.images',      to: 'coco-image',      kind: 'contains', card: ['1', '0..*'] },
    { from: 'coco-file.annotations', to: 'coco-annotation', kind: 'contains', card: ['1', '0..*'] },
    { from: 'coco-file.categories',  to: 'coco-category',   kind: 'contains', card: ['1', '0..*'] },
    { from: 'bucket-exports.body',   to: 'coco-file',       kind: 'contains', label: 'JSON body', card: ['1', '1'] },
    { from: 'review-json', to: 'reviews', kind: 'maps', label: 'latest row' },

    // ontology: the roles are subclasses of iat:User
    { from: 'iat-admin',     to: 'iat-user', kind: 'extends' },
    { from: 'iat-annotator', to: 'iat-user', kind: 'extends' },
    { from: 'iat-reviewer',  to: 'iat-user', kind: 'extends' },

    // tables ↔ classes
    { from: 'users',       to: 'iat-user',       kind: 'maps' },
    { from: 'images',      to: 'iat-image',      kind: 'maps' },
    { from: 'tasks',       to: 'iat-task',       kind: 'maps' },
    { from: 'annotations', to: 'iat-annotation', kind: 'maps' },
    { from: 'reviews',     to: 'iat-review',     kind: 'maps' },

    // columns ↔ properties (a role value ↔ its subclass)
    { from: 'users.email',           to: 'iat-user.iat:email',          kind: 'maps' },
    { from: 'users.role',            to: 'iat-admin',                   kind: 'maps', label: "'admin'" },
    { from: 'users.role',            to: 'iat-annotator',               kind: 'maps', label: "'annotator'" },
    { from: 'users.role',            to: 'iat-reviewer',                kind: 'maps', label: "'reviewer'" },
    { from: 'images.uploaded_by',    to: 'iat-image.iat:uploadedBy',    kind: 'maps' },
    { from: 'tasks.image_id',        to: 'iat-task.iat:image',          kind: 'maps' },
    { from: 'tasks.assignee_id',     to: 'iat-task.iat:assignee',       kind: 'maps' },
    { from: 'tasks.status',          to: 'iat-task.iat:status',         kind: 'maps', label: 'skos:notation' },
    { from: 'annotations.task_id',   to: 'iat-annotation.iat:task',     kind: 'maps' },
    { from: 'annotations.label',     to: 'iat-annotation.iat:label',    kind: 'maps' },
    { from: 'reviews.task_id',       to: 'iat-review.iat:reviewOf',     kind: 'maps' },
    { from: 'reviews.reviewer_id',   to: 'iat-review.iat:reviewer',     kind: 'maps' },
    { from: 'reviews.decision',      to: 'iat-review.iat:decision',     kind: 'maps' },

    // JSON keys ↔ properties, through the JSON-LD context
    { from: 'task-json', to: 'task-context', kind: 'maps', label: '@context' },
    { from: 'task-context.status',      to: 'iat-task.iat:status',        kind: 'maps' },
    { from: 'task-context.image',       to: 'iat-task.iat:image',         kind: 'maps' },
    { from: 'task-context.batch_name',  to: 'iat-image.iat:batch',        kind: 'maps' },
    { from: 'task-context.filename',    to: 'iat-image.iat:fileName',     kind: 'maps' },
    { from: 'task-context.annotations', to: 'iat-annotation.iat:task',    kind: 'maps', label: '@reverse' },
    { from: 'task-context.label',       to: 'iat-annotation.iat:label',   kind: 'maps' },
    { from: 'task-context.x',           to: 'iat-annotation.iat:x',       kind: 'maps' },
    { from: 'task-context.y',           to: 'iat-annotation.iat:y',       kind: 'maps' },
    { from: 'task-context.last_review', to: 'iat-review.iat:reviewOf',    kind: 'maps', label: '@reverse' },
    { from: 'task-context.decision',    to: 'iat-review.iat:decision',    kind: 'maps' },
    { from: 'task-context.comment',     to: 'iat-review.iat:comment',     kind: 'maps' }
  ],

  // Where it runs: the one environment the repository describes, docker-compose.yml. One Docker host runs a container per
  // compose service; the technology says the image and what compose publishes (ports, the named volumes). The single-page
  // app runs in the user's browser; the web service is nginx, which holds the static content and forwards /api/.
  deployment: {
    environments: [
      { id: 'local', name: 'Local (Docker Compose)',
        desc: 'docker compose up on one machine: one container per compose service on the default network. The API and the worker read .env; minio-init runs once and exits. The app runs in a browser opened on http://localhost:3000.',
        nodes: [
          { id: 'browser', name: 'Web browser', tech: 'Any modern browser · http://localhost:3000', icon: 'world-www',
            containers: [{ of: 'web' }] },
          { id: 'docker-host', name: 'Docker host', tech: 'Docker Engine · Docker Compose', icon: 'server',
            desc: 'The machine that runs docker compose up.', path: 'docker-compose.yml', line: 1,
            nodes: [
              { id: 'redis-server', name: 'redis', tech: 'redis:7-alpine · port 6379', icon: 'si:redis',
                desc: 'The compose service redis: one Redis server that holds both RQ queues.', path: 'docker-compose.yml', line: 46,
                containers: [{ of: 'thumbnails-queue', tech: 'RQ queue "thumbnails"' }, { of: 'exports-queue', tech: 'RQ queue "exports"' }] },
              { id: 'web-server', name: 'web', tech: 'nginx 1.27-alpine image built from web/Dockerfile · port 3000 → 80', icon: 'si:nginx',
                desc: 'The compose service web: nginx with the built app baked into the image.', path: 'docker-compose.yml', line: 2,
                containers: [{ of: 'static', tech: '/usr/share/nginx/html, copied from the Vite build', path: 'web/Dockerfile', line: 10 }],
                infra: [{ id: 'api-proxy', name: '/api/ reverse proxy', tech: 'nginx location /api/ → http://api:8000', icon: 'arrows-exchange',
                  desc: 'Forwards every /api/ request to the API container, so the app and its API share one origin. Allows request bodies up to 200 MB for image batches.',
                  path: 'web/nginx.conf', line: 9 }] }
            ],
            containers: [
              { of: 'api', tech: 'python:3.12-slim image built from api/Dockerfile · uvicorn · port 8000', path: 'docker-compose.yml', line: 9 },
              { of: 'worker', tech: 'python:3.12-slim image built from worker/Dockerfile', path: 'docker-compose.yml', line: 22 },
              { of: 'postgres', tech: 'postgres:16-alpine · port 5432 · volume pgdata', path: 'docker-compose.yml', line: 33 },
              { of: 'minio', tech: 'minio/minio · ports 9000, 9001 · volume miniodata', path: 'docker-compose.yml', line: 51 },
              { of: 'minio-init', tech: 'minio/mc · runs once, then exits', path: 'docker-compose.yml', line: 62 }
            ] }
        ],
        relationships: [
          { from: 'browser', to: 'web-server', label: 'loads the app from', tech: 'HTTP · localhost:3000' },
          { from: 'web', to: 'api-proxy', label: 'sends /api/ calls to', tech: 'JSON/HTTP · localhost:3000' },
          { from: 'api-proxy', to: 'api', label: 'forwards to', tech: 'HTTP · api:8000' }
        ] }
    ]
  },

  defaultPins: ['annotator', 'reviewer', 'web', 'static', 'apply-action', 'next-status', 'queue', 'postgres', 'thumbnails-queue', 'exports-queue', 'worker', 'minio']
};
