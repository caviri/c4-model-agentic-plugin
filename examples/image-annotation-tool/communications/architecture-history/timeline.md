# Architecture history: Image Annotation Tool

10 versions of `communications/architecture-explorer/model.js` · resolution **merges** · generated 2026-12-04 by arch-history.mjs

> **Demonstration data.** The commits are real commits of a demonstration repository; the authors are fictional.

| # | version | date | by | what | change |
|---:|---|---|---|---|---|
| 1 | `a1e2423` | 2026-09-01 | Alex Example | Sign in and upload image batches | first version: 23 nodes, 16 edges, 1 scenarios, 3 schemas, 4 entities |
| 2 | `0d56c17` | 2026-09-09 | Bo Sample, Alex Example | Merge pull request #1 from demo/feature/tasks | +11 boxes, +11 arrows, +1 scenario, +2 entities, +1 relation, ~7 boxes, ~1 arrow, ~1 scenario, ~1 schema, ~2 settings (+664 −67 triples) |
| 3 | `3de60c7` | 2026-09-16 | Chris Fixture, Alex Example | Merge pull request #2 from demo/feature/annotate | +3 boxes, +7 arrows, +2 entities, +1 field, +1 relation, −1 arrow, ~13 boxes, ~2 arrows, ~1 scenario, ~1 schema, ~1 entity, ~1 setting (+512 −98 triples) |
| 4 | `d458aa7` | 2026-09-23 | Chris Fixture, Alex Example | Merge pull request #3 from demo/feature/review | +5 boxes, +8 arrows, +1 scenario, +2 entities, +1 field, +2 relations, ~14 boxes, ~1 scenario, ~1 schema, ~2 entities, ~11 fields, ~2 settings (+580 −118 triples) |
| 5 | `0eb8166` | 2026-09-24 | Dana Placeholder | Model the task lifecycle as a state machine | +1 box, +5 states, +1 arrow, +4 transitions, ~1 box, ~2 entities, ~2 fields, ~1 setting (+129 −17 triples) |
| 6 | `7e691fd` v0.1 | 2026-09-30 | Bo Sample, Alex Example | Merge pull request #4 from demo/feature/rework | +1 box, +4 arrows, +1 transition, ~9 boxes, ~1 arrow, ~2 scenarios, ~1 setting (+247 −73 triples) |
| 7 | `91a0e03` | 2026-10-08 | Bo Sample, Alex Example | Merge pull request #5 from demo/feature/thumbnail-worker | +6 boxes, +6 arrows, +1 schema, +2 entities, +4 fields, ~10 boxes, ~1 arrow, ~3 scenarios, ~2 schemas, ~6 entities, ~23 fields, ~2 settings (+622 −147 triples) |
| 8 | `81b026a` | 2026-10-16 | Chris Fixture, Alex Example | Merge pull request #6 from demo/feature/coco-export | +9 boxes, +12 arrows, +1 scenario, +1 schema, +8 entities, +4 relations, ~15 boxes, ~2 arrows, ~3 schemas, ~1 entity, ~2 fields, ~1 setting (+1154 −117 triples) |
| 9 | `f96d7d9` v1.0 | 2026-10-20 | Dana Placeholder | Document the data; rename export_jobs to exports | +2 schemas, +11 entities, +33 relations, −1 entity, ~1 scenario, ~3 entities, ~3 fields, ~1 setting (+831 −111 triples) |
| 10 | `80f6a59` PR #7 (feature/review-notifications) | 2026-11-04 | Dana Placeholder | pull request #7 | +2 boxes, +2 arrows, −1 box, −1 arrow, ~1 box, ~1 scenario (+168 −135 triples) |

## Refs that need their model regenerated

- `HEAD` @ `9168db3`: model last changed in `f96d7d9`, code changed since: `worker/jobs/cleanup.py` → worker, `worker/jobs/thumbnail.py` → thumb · data: entity bucket-thumbnails

## `0d56c17`: Merge pull request #1 from demo/feature/tasks

From `a1e2423`. Alex Example, 2026-09-09, `0d56c17`. Triples: +664 −67 (137 of them presentation only, c4v:).

### Boxes

- **added** `annotator` Annotator (person)  
  Bo Sample, 2026-09-08, `22d22e5`
- **modified** `iat` Image Annotation Tool (system) · sub: upload images → upload · tasks · desc: Image upload for an annotation tool: admins sign in and upload batches of images, which are stored in MinIO. → Annotation tool in the making: each uploaded image gets exactly one task, which annotators claim one at a tim…  
  Bo Sample, 2026-09-08, `22d22e5`
- **modified** `api` API service (container) · desc: …ll business rules: login and image upload. → …ll business rules: login, image upload and task claiming. The only writer of task status. · notes: ["Entry point: api/app/main.py registers two routers and se… → ["Entry point: api/app/main.py registers three routers and …  
  Bo Sample, 2026-09-08, `22d22e5`
- **modified** `postgres` PostgreSQL (store) · sub: users · images → users · images · tasks · desc: System of record: users and images. → System of record: users, images and tasks. · notes: ["Schema is created by mounting db/migrations into /docker-… → ["Schema is created by mounting db/migrations into /docker-…  
  Bo Sample, 2026-09-08, `22d22e5`
- **modified** `app` App shell (component) · notes: ["Role comes from localStorage, set at login; the API enfor… → ["Role comes from localStorage, set at login; the API enfor… · line: 12 → 14  
  Bo Sample, 2026-09-08, `22d22e5`
- **added** `annotate-page` AnnotatePage (component)  
  Bo Sample, 2026-09-08, `22d22e5`
- **modified** `client` API client (component) · notes: ["All calls go to the relative path /api, which nginx proxi… → ["All calls go to the relative path /api, which nginx proxi…  
  Bo Sample, 2026-09-08, `22d22e5`
- **added** `tasks` Tasks routes (component)  
  Bo Sample, 2026-09-08, `22d22e5`
- **added** `sm` Task state machine (component)  
  Bo Sample, 2026-09-08, `22d22e5`
- **modified** `models` ORM models + session (component) · sub: SQLAlchemy · 2 tables → SQLAlchemy · 3 tables · desc: SQLAlchemy models User and Image, with the engine and th… → SQLAlchemy models User, Image and Task, with the engine and th…  
  Bo Sample, 2026-09-08, `22d22e5`
- **modified** `upload-batch` upload_batch() (code) · sub: store · record → store · create task · desc: …file: stores it in MinIO and inserts the Image row. → …file: stores it in MinIO, inserts the Image row and its pending Task.  
  Bo Sample, 2026-09-08, `22d22e5`
- **added** `claim-next` claim_next_task() (code)  
  Bo Sample, 2026-09-08, `22d22e5`
- **added** `list-tasks` list_tasks() (code)  
  Bo Sample, 2026-09-08, `22d22e5`
- **added** `apply-action` apply_action() (code)  
  Bo Sample, 2026-09-08, `22d22e5`
- **added** `task-to-dict` task_to_dict() (code)  
  Bo Sample, 2026-09-08, `22d22e5`
- **added** `next-status` next_status() (code)  
  Bo Sample, 2026-09-08, `22d22e5`
- **added** `transitions` TRANSITIONS (code)  
  Bo Sample, 2026-09-08, `22d22e5`
- **added** `allowed-actions` allowed_actions() (code)  
  Bo Sample, 2026-09-08, `22d22e5`

### Arrows

- **added** `annotator` → `annotate-page` "claims the next task"  
  Bo Sample, 2026-09-08, `22d22e5`
- **added** `annotate-page` → `client` "claimNextTask"  
  Bo Sample, 2026-09-08, `22d22e5`
- **added** `client` → `claim-next` "POST /api/tasks/next"  
  Bo Sample, 2026-09-08, `22d22e5`
- **added** `claim-next` → `apply-action` "CLAIM"  
  Bo Sample, 2026-09-08, `22d22e5`
- **added** `apply-action` → `next-status` "next_status(status, action, role)"  
  Bo Sample, 2026-09-08, `22d22e5`
- **added** `next-status` → `transitions` "looks up (status, action)"  
  Bo Sample, 2026-09-08, `22d22e5`
- **added** `allowed-actions` → `transitions` "filters by status + role"  
  Bo Sample, 2026-09-08, `22d22e5`
- **modified** `upload-batch` → `models` "INSERT Image + pending Task" · label: INSERT Image → INSERT Image + pending Task  
  Bo Sample, 2026-09-08, `22d22e5`
- **added** `claim-next` → `models` "FOR UPDATE SKIP LOCKED"  
  Bo Sample, 2026-09-08, `22d22e5`
- **added** `list-tasks` → `models` "SELECT tasks"  
  Bo Sample, 2026-09-08, `22d22e5`
- **added** `task-to-dict` → `image-to-dict` "embeds image"  
  Bo Sample, 2026-09-08, `22d22e5`
- **added** `annotate-page` → `minio` "GET image (presigned URL)"  
  Bo Sample, 2026-09-08, `22d22e5`

### Scenarios

- **modified** `upload` Upload a batch · desc: … images. The API stores each one in MinIO and records it in PostgreSQL. All /api calls pass th… → … images. The API stores them and creates one pending task per image. All /api calls pass th… · steps: ~2  
  Bo Sample, 2026-09-08, `22d22e5`
- **added** `annotate` Claim the next task  
  Bo Sample, 2026-09-08, `22d22e5`

### Schemas

- **modified** `pg` PostgreSQL schema (relational) · desc: The system of record: two tables created by db/mi… → The system of record: three tables created by db/mi…  
  Bo Sample, 2026-09-08, `22d22e5`

### Entities

- **added** `tasks` (table)  
  Bo Sample, 2026-09-08, `22d22e5`
- **added** `task-json` task (object)  
  Bo Sample, 2026-09-08, `22d22e5`

### Relations

- **added** `task-json.image` → `image-json` contains  
  Bo Sample, 2026-09-08, `22d22e5`

### Model settings

- **modified** `project.intro`: Admins sign in and upload batches of images; the API stores… → Admins upload batches of images, and each image gets one an…  
  Bo Sample, 2026-09-08, `22d22e5`
- **modified** `defaultPins`: ["web","postgres","minio"] → ["annotator","web","apply-action","next-status","postgres",…  
  Bo Sample, 2026-09-08, `22d22e5`

## `3de60c7`: Merge pull request #2 from demo/feature/annotate

From `0d56c17`. Alex Example, 2026-09-16, `3de60c7`. Triples: +512 −98 (126 of them presentation only, c4v:).

### Boxes

- **modified** `annotator` Annotator (person) · sub: claims tasks → draws + labels boxes · desc: Claims the next pending task and sees its image. → Claims a task, draws and labels bounding boxes on the image and submits it for review.  
  Chris Fixture, 2026-09-15, `d29eab9`
- **modified** `iat` Image Annotation Tool (system) · sub: upload · tasks → upload · annotate · desc: Annotation tool in the making: each uploaded image gets exactly one task, which annotators claim one at a tim… → Bounding-box annotation: each uploaded image gets exactly one task, on which an annotator draws labelled boxe…  
  Chris Fixture, 2026-09-15, `d29eab9`
- **modified** `api` API service (container) · desc: …les: login, image upload and task claiming. The only writer of tas… → …les: login, image upload, task claiming and annotations. The only writer of tas… · notes: ["Entry point: api/app/main.py registers three routers and … → ["Entry point: api/app/main.py registers four routers and s…  
  Chris Fixture, 2026-09-15, `d29eab9`
- **modified** `postgres` PostgreSQL (store) · sub: users · images · tasks → users · tasks · boxes · desc: …of record: users, images and tasks. → …of record: users, images, tasks and annotations.  
  Chris Fixture, 2026-09-15, `d29eab9`
- **modified** `annotate-page` AnnotatePage (component) · sub: claim · see the image → one task · boxes · desc: Annotator view: claims the next task and shows its image. → Annotator view: works on one task at a time, draws boxes and submits them. · notes: ∅ → ["Submit saves the boxes first, then submits, then claims t… · line: 9 → 13  
  Chris Fixture, 2026-09-15, `d29eab9`
- **added** `canvas` BoundingBoxCanvas (component)  
  Chris Fixture, 2026-09-15, `d29eab9`
- **modified** `tasks` Tasks routes (component) · sub: list · claim → claim · submit · desc: Listing and claiming annotation tasks. → Listing, claiming and submitting annotation tasks. Also holds the helpers the annotation router reuses. · notes: ["get_task_or_404() (line 24) is used by GET /api/tasks/{id… → ["require_assignee() (line 45): only the assigned annotator…  
  Chris Fixture, 2026-09-15, `d29eab9`
- **added** `annotations` Annotations routes (component)  
  Chris Fixture, 2026-09-15, `d29eab9`
- **modified** `models` ORM models + session (component) · sub: SQLAlchemy · 3 tables → SQLAlchemy · 4 tables · desc: …chemy models User, Image and Task, with the engine and th… → …chemy models User, Image, Task and Annotation, with the engine and th…  
  Chris Fixture, 2026-09-15, `d29eab9`
- **modified** `claim-next` claim_next_task() (code) · line: 54 → 63  
  Chris Fixture, 2026-09-15, `d29eab9`
- **added** `submit-task` submit_task() (code)  
  Chris Fixture, 2026-09-15, `d29eab9`
- **modified** `list-tasks` list_tasks() (code) · line: 42 → 51  
  Chris Fixture, 2026-09-15, `d29eab9`
- **modified** `apply-action` apply_action() (code) · line: 31 → 35  
  Chris Fixture, 2026-09-15, `d29eab9`
- **modified** `next-status` next_status() (code) · line: 41 → 43  
  Chris Fixture, 2026-09-15, `d29eab9`
- **modified** `transitions` TRANSITIONS (code) · line: 34 → 35  
  Chris Fixture, 2026-09-15, `d29eab9`
- **modified** `allowed-actions` allowed_actions() (code) · line: 52 → 54  
  Chris Fixture, 2026-09-15, `d29eab9`

### Arrows

- **modified** `annotator` → `annotate-page` "draws + submits boxes" · label: claims the next task → draws + submits boxes  
  Chris Fixture, 2026-09-15, `d29eab9`
- **added** `annotate-page` → `canvas` "edit boxes"  
  Chris Fixture, 2026-09-15, `d29eab9`
- **modified** `annotate-page` → `client` "claim · save · submit" · label: claimNextTask → claim · save · submit  
  Chris Fixture, 2026-09-15, `d29eab9`
- **added** `client` → `submit-task` "POST /tasks/{id}/submit"  
  Chris Fixture, 2026-09-15, `d29eab9`
- **added** `client` → `annotations` "PUT annotations"  
  Chris Fixture, 2026-09-15, `d29eab9`
- **added** `canvas` → `minio` "GET presigned URLs"  
  Chris Fixture, 2026-09-15, `d29eab9`
- **added** `submit-task` → `apply-action` "SUBMIT"  
  Chris Fixture, 2026-09-15, `d29eab9`
- **added** `submit-task` → `models` "commit status"  
  Chris Fixture, 2026-09-15, `d29eab9`
- **added** `annotations` → `models` "replaces Annotation rows"  
  Chris Fixture, 2026-09-15, `d29eab9`
- **removed** `annotate-page` → `minio` "GET image (presigned URL)"  
  Chris Fixture, 2026-09-15, `d29eab9`

### Scenarios

- **modified** `annotate` Annotate + submit · name: Claim the next task → Annotate + submit · desc: An annotator asks for work: the oldest pending task is claimed for them and its image is shown. Status: pendi… → An annotator claims the oldest pending task, draws boxes and submits it. Status: pending → in_progress → subm… · goal: Get the next image to annotate. → Get the next image annotated with labelled boxes and handed over for review. · preconditions: ["Signed in with the annotator role: POST /api/tasks/next r… → ["Signed in with the annotator role: POST /api/tasks/next a… · outcome: The task is in_progress and assigned to the annotator, whose page shows its image. → The task is submitted with at least one box (an empty submit is refused with 422) and appears in the review q… · steps: +13 −1 ~1  
  Chris Fixture, 2026-09-15, `d29eab9`

### Schemas

- **modified** `pg` PostgreSQL schema (relational) · desc: The system of record: three tables created by db/mi… → The system of record: four tables created by db/mi…  
  Chris Fixture, 2026-09-15, `d29eab9`

### Entities

- **added** `annotations` (table)  
  Chris Fixture, 2026-09-15, `d29eab9`
- **modified** `task-json` task (object) · fields: +annotations  
  Chris Fixture, 2026-09-15, `d29eab9`
- **added** `box-json` box (object)  
  Chris Fixture, 2026-09-15, `d29eab9`

### Fields

- **added** `task-json.annotations` (box[])  
  Chris Fixture, 2026-09-15, `d29eab9`

### Relations

- **added** `task-json.annotations` → `box-json` contains  
  Chris Fixture, 2026-09-15, `d29eab9`

### Model settings

- **modified** `project.intro`: Admins upload batches of images, and each image gets one an… → Humans draw labelled bounding boxes on images: an annotator…  
  Chris Fixture, 2026-09-15, `d29eab9`

## `d458aa7`: Merge pull request #3 from demo/feature/review

From `3de60c7`. Alex Example, 2026-09-23, `d458aa7`. Triples: +580 −118 (175 of them presentation only, c4v:).

### Boxes

- **added** `reviewer` Reviewer (person)  
  Chris Fixture, 2026-09-22, `19f8370`
- **modified** `iat` Image Annotation Tool (system) · sub: upload · annotate → annotate · review · desc: Bounding-box annotation: each uploaded image gets exactly one task, on which an annotator draws labelled boxe… → Bounding-box annotation with a review step. Each uploaded image gets exactly one task.  
  Chris Fixture, 2026-09-22, `19f8370`
- **modified** `api` API service (container) · desc: …ge upload, task claiming and annotations. The only writer of… → …ge upload, task claiming, annotations and review decisions. The only writer of… · notes: ["Entry point: api/app/main.py registers four routers and s… → ["Entry point: api/app/main.py registers five routers and s…  
  Chris Fixture, 2026-09-22, `19f8370`
- **modified** `postgres` PostgreSQL (store) · sub: users · tasks · boxes → users · tasks · boxes · reviews · desc: …rd: users, images, tasks and annotations. → …rd: users, images, tasks, annotations and reviews. · notes: ["Schema is created by mounting db/migrations into /docker-… → ["Schema is created by mounting db/migrations into /docker-…  
  Chris Fixture, 2026-09-22, `19f8370`
- **modified** `app` App shell (component) · notes: ["Role comes from localStorage, set at login; the API enfor… → ["Role comes from localStorage, set at login; the API enfor… · line: 14 → 16  
  Chris Fixture, 2026-09-22, `19f8370`
- **added** `review-page` ReviewQueuePage (component)  
  Chris Fixture, 2026-09-22, `19f8370`
- **modified** `canvas` BoundingBoxCanvas (component) · desc: … an image with its boxes: dragging draws a new box and double-click removes one. → … an image with its boxes. In edit mode dragging draws a new box and double-click removes one; without onChan…  
  Chris Fixture, 2026-09-22, `19f8370`
- **modified** `tasks` Tasks routes (component) · desc: … helpers the annotation router reuses. → … helpers the annotation and review routers reuse. · notes: ["require_assignee() (line 45): only the assigned annotator… → ["require_assignee() (line 48): only the assigned annotator…  
  Chris Fixture, 2026-09-22, `19f8370`
- **added** `reviews` Reviews routes (component)  
  Chris Fixture, 2026-09-22, `19f8370`
- **modified** `models` ORM models + session (component) · sub: SQLAlchemy · 4 tables → SQLAlchemy · 5 tables · desc: …models User, Image, Task and Annotation, with the engine and th… → …models User, Image, Task, Annotation and Review, with the engine and th…  
  Chris Fixture, 2026-09-22, `19f8370`
- **modified** `claim-next` claim_next_task() (code) · line: 63 → 66  
  Chris Fixture, 2026-09-22, `19f8370`
- **modified** `submit-task` submit_task() (code) · line: 97 → 100  
  Chris Fixture, 2026-09-22, `19f8370`
- **modified** `list-tasks` list_tasks() (code) · line: 51 → 54  
  Chris Fixture, 2026-09-22, `19f8370`
- **modified** `apply-action` apply_action() (code) · line: 35 → 38  
  Chris Fixture, 2026-09-22, `19f8370`
- **added** `review-queue` review_queue() (code)  
  Chris Fixture, 2026-09-22, `19f8370`
- **added** `review-task` review_task() (code)  
  Chris Fixture, 2026-09-22, `19f8370`
- **modified** `next-status` next_status() (code) · line: 43 → 47  
  Chris Fixture, 2026-09-22, `19f8370`
- **modified** `transitions` TRANSITIONS (code) · line: 35 → 37  
  Chris Fixture, 2026-09-22, `19f8370`
- **modified** `allowed-actions` allowed_actions() (code) · line: 54 → 58  
  Chris Fixture, 2026-09-22, `19f8370`

### Arrows

- **added** `reviewer` → `review-page` "approves / rejects"  
  Chris Fixture, 2026-09-22, `19f8370`
- **added** `review-page` → `canvas` "show boxes read-only"  
  Chris Fixture, 2026-09-22, `19f8370`
- **added** `review-page` → `client` "getReviewQueue · reviewTask"  
  Chris Fixture, 2026-09-22, `19f8370`
- **added** `client` → `review-queue` "GET /api/reviews/queue"  
  Chris Fixture, 2026-09-22, `19f8370`
- **added** `client` → `review-task` "POST /tasks/{id}/reviews"  
  Chris Fixture, 2026-09-22, `19f8370`
- **added** `review-task` → `apply-action` "APPROVE / REJECT"  
  Chris Fixture, 2026-09-22, `19f8370`
- **added** `review-queue` → `models` "SELECT submitted tasks"  
  Chris Fixture, 2026-09-22, `19f8370`
- **added** `review-task` → `models` "INSERT Review"  
  Chris Fixture, 2026-09-22, `19f8370`

### Scenarios

- **modified** `annotate` Annotate + submit · steps: ~1  
  Chris Fixture, 2026-09-22, `19f8370`
- **added** `review` Review: reject or approve  
  Chris Fixture, 2026-09-22, `19f8370`

### Schemas

- **modified** `pg` PostgreSQL schema (relational) · desc: The system of record: four tables created by db/mi… → The system of record: five tables created by db/mi…  
  Chris Fixture, 2026-09-22, `19f8370`

### Entities

- **added** `reviews` (table)  
  Chris Fixture, 2026-09-22, `19f8370`
- **modified** `task-json` task (object) · fields: +last_review ~id, ~status, ~assignee_id, ~image, ~annotations  
  Chris Fixture, 2026-09-22, `19f8370`
- **modified** `box-json` box (object) · line: 22 → 23 · fields: ~id, ~label, ~x, ~y, ~width, ~height  
  Chris Fixture, 2026-09-22, `19f8370`
- **added** `review-json` last_review (object)  
  Chris Fixture, 2026-09-22, `19f8370`

### Fields

- **added** `task-json.last_review` (last_review \| null)  
  Chris Fixture, 2026-09-22, `19f8370`
- **modified** `task-json.id` (int) · line: 17 → 18  
  Chris Fixture, 2026-09-22, `19f8370`
- **modified** `task-json.status` (string) · line: 18 → 19  
  Chris Fixture, 2026-09-22, `19f8370`
- **modified** `task-json.assignee_id` (int \| null) · line: 19 → 20  
  Chris Fixture, 2026-09-22, `19f8370`
- **modified** `task-json.image` (image) · line: 20 → 21  
  Chris Fixture, 2026-09-22, `19f8370`
- **modified** `task-json.annotations` (box[]) · line: 21 → 22  
  Chris Fixture, 2026-09-22, `19f8370`
- **modified** `box-json.id` (int) · line: 22 → 23  
  Chris Fixture, 2026-09-22, `19f8370`
- **modified** `box-json.label` (string) · line: 22 → 23  
  Chris Fixture, 2026-09-22, `19f8370`
- **modified** `box-json.x` (float) · line: 22 → 23  
  Chris Fixture, 2026-09-22, `19f8370`
- **modified** `box-json.y` (float) · line: 22 → 23  
  Chris Fixture, 2026-09-22, `19f8370`
- **modified** `box-json.width` (float) · line: 22 → 23  
  Chris Fixture, 2026-09-22, `19f8370`
- **modified** `box-json.height` (float) · line: 22 → 23  
  Chris Fixture, 2026-09-22, `19f8370`

### Relations

- **added** `task-json.last_review` → `review-json` contains  
  Chris Fixture, 2026-09-22, `19f8370`
- **added** `review-json` → `reviews` maps "latest row"  
  Chris Fixture, 2026-09-22, `19f8370`

### Model settings

- **modified** `project.intro`: Humans draw labelled bounding boxes on images: an annotator… → Humans draw labelled bounding boxes on images, and every ta…  
  Chris Fixture, 2026-09-22, `19f8370`
- **modified** `defaultPins`: ["annotator","web","apply-action","next-status","postgres",… → ["annotator","reviewer","web","apply-action","next-status",…  
  Chris Fixture, 2026-09-22, `19f8370`

## `0eb8166`: Model the task lifecycle as a state machine

From `d458aa7`. Dana Placeholder, 2026-09-24, `0eb8166`. Triples: +129 −17 (43 of them presentation only, c4v:).

### Boxes

- **modified** `sm` Task state machine (component) · desc: …ich role may perform it. → …ich role may perform it. The statuses themselves are drawn in the Task lifecycle box beside it.  
  Dana Placeholder, 2026-09-24, `0eb8166`
- **added** `lifecycle` Task lifecycle (component)  
  Dana Placeholder, 2026-09-24, `0eb8166`

### States

- **added** `st-pending` pending (state)  
  Dana Placeholder, 2026-09-24, `0eb8166`
- **added** `st-in-progress` in_progress (state)  
  Dana Placeholder, 2026-09-24, `0eb8166`
- **added** `st-submitted` submitted (state)  
  Dana Placeholder, 2026-09-24, `0eb8166`
- **added** `st-approved` approved (state)  
  Dana Placeholder, 2026-09-24, `0eb8166`
- **added** `st-rejected` rejected (state)  
  Dana Placeholder, 2026-09-24, `0eb8166`

### Arrows

- **added** `next-status` → `lifecycle` "moves a task"  
  Dana Placeholder, 2026-09-24, `0eb8166`

### Transitions

- **added** `st-pending` → `st-in-progress` "claim · annotator"  
  Dana Placeholder, 2026-09-24, `0eb8166`
- **added** `st-in-progress` → `st-submitted` "submit · annotator"  
  Dana Placeholder, 2026-09-24, `0eb8166`
- **added** `st-submitted` → `st-approved` "approve · reviewer"  
  Dana Placeholder, 2026-09-24, `0eb8166`
- **added** `st-submitted` → `st-rejected` "reject · reviewer"  
  Dana Placeholder, 2026-09-24, `0eb8166`

### Entities

- **modified** `tasks` (table) · fields: ~status  
  Dana Placeholder, 2026-09-24, `0eb8166`
- **modified** `task-json` task (object) · fields: ~status  
  Dana Placeholder, 2026-09-24, `0eb8166`

### Fields

- **modified** `tasks.status` (TEXT) · states: ∅ → lifecycle  
  Dana Placeholder, 2026-09-24, `0eb8166`
- **modified** `task-json.status` (string) · states: ∅ → lifecycle  
  Dana Placeholder, 2026-09-24, `0eb8166`

### Model settings

- **modified** `project.intro`: Humans draw labelled bounding boxes on images, and every ta… → Humans draw labelled bounding boxes on images, and every ta…  
  Dana Placeholder, 2026-09-24, `0eb8166`

## `7e691fd` v0.1: Merge pull request #4 from demo/feature/rework

From `0eb8166`. Alex Example, 2026-09-30, `7e691fd`. Triples: +247 −73 (110 of them presentation only, c4v:).

### Boxes

- **modified** `annotator` Annotator (person) · desc: …nding boxes on the image and submits it for review. → …nding boxes on the image, submits it for review, and fixes rejected tasks.  
  Bo Sample, 2026-09-29, `4a6c657`
- **modified** `annotate-page` AnnotatePage (component) · sub: one task · boxes → one task · rejected list · desc: …ks on one task at a time, draws boxes and submits them. → …ks on one task at a time and lists the annotator's rejected tasks with the reviewer comment and a Fix button. · line: 13 → 15 · images: ∅ → [{"alt":"Wireframe of the Annotate page: task number and fi…  
  Bo Sample, 2026-09-29, `4a6c657`
- **modified** `tasks` Tasks routes (component) · sub: claim · submit → claim · submit · reopen · desc: Listing, claiming and submitting annotation tasks. Al… → Listing, claiming, submitting and reopening annotation tasks. Al…  
  Bo Sample, 2026-09-29, `4a6c657`
- **modified** `claim-next` claim_next_task() (code) · line: 66 → 69  
  Bo Sample, 2026-09-29, `4a6c657`
- **modified** `submit-task` submit_task() (code) · line: 100 → 103  
  Bo Sample, 2026-09-29, `4a6c657`
- **added** `reopen-task` reopen_task() (code)  
  Bo Sample, 2026-09-29, `4a6c657`
- **modified** `list-tasks` list_tasks() (code) · sub: filter: status → filter: status · mine · desc: …nally filtered by status. Any authenticated role… → …nally filtered by status and by "assigned to me". Any authenticated role…  
  Bo Sample, 2026-09-29, `4a6c657`
- **modified** `next-status` next_status() (code) · line: 47 → 49  
  Bo Sample, 2026-09-29, `4a6c657`
- **modified** `transitions` TRANSITIONS (code) · line: 37 → 38  
  Bo Sample, 2026-09-29, `4a6c657`
- **modified** `allowed-actions` allowed_actions() (code) · line: 58 → 60  
  Bo Sample, 2026-09-29, `4a6c657`

### Arrows

- **modified** `annotate-page` → `client` "claim · save · submit · reopen" · label: claim · save · submit → claim · save · submit · reopen  
  Bo Sample, 2026-09-29, `4a6c657`
- **added** `client` → `list-tasks` "GET rejected tasks"  
  Bo Sample, 2026-09-29, `4a6c657`
- **added** `client` → `reopen-task` "POST /tasks/{id}/reopen"  
  Bo Sample, 2026-09-29, `4a6c657`
- **added** `reopen-task` → `apply-action` "REOPEN"  
  Bo Sample, 2026-09-29, `4a6c657`
- **added** `reopen-task` → `models` "commit status"  
  Bo Sample, 2026-09-29, `4a6c657`

### Transitions

- **added** `st-rejected` → `st-in-progress` "reopen · annotator"  
  Bo Sample, 2026-09-29, `4a6c657`

### Scenarios

- **modified** `annotate` Annotate + submit · steps: ~1  
  Bo Sample, 2026-09-29, `4a6c657`
- **modified** `review` Review: reject, rework, approve · name: Review: reject or approve → Review: reject, rework, approve · desc: …ed task with a comment, or approves it. Status: submitted → rejected, or submitted → approved. → …ed task with a comment, the annotator reopens and resubmits it, and the reviewer approves. Status: submitted… · steps: +12 ~1 reordered  
  Bo Sample, 2026-09-29, `4a6c657`

### Model settings

- **modified** `project.intro`: Humans draw labelled bounding boxes on images, and every ta… → Humans draw labelled bounding boxes on images; every task i…  
  Bo Sample, 2026-09-29, `4a6c657`

## `91a0e03`: Merge pull request #5 from demo/feature/thumbnail-worker

From `7e691fd`. Alex Example, 2026-10-08, `91a0e03`. Triples: +622 −147 (149 of them presentation only, c4v:).

### Boxes

- **modified** `iat` Image Annotation Tool (system) · notes: ["Everything runs from one docker-compose.yml; there are no… → ["Everything runs from one docker-compose.yml; there are no…  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `web` Web app (container) · notes: ["Published on host port 3000 (container port 80).","Images… → ["Published on host port 3000 (container port 80).","Images…  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `api` API service (container) · notes: ["Entry point: api/app/main.py registers five routers and s… → ["Entry point: api/app/main.py registers five routers and s… · tech: ["Python 3.12","FastAPI","SQLAlchemy 2","PyJWT","boto3"] → ["Python 3.12","FastAPI","SQLAlchemy 2","PyJWT","boto3","RQ…  
  Bo Sample, 2026-10-06, `9564ac7`
- **added** `worker` Worker (container)  
  Bo Sample, 2026-10-06, `9564ac7`
- **added** `redis` Redis (store)  
  Bo Sample, 2026-10-06, `9564ac7`; Bo Sample, 2026-10-07, `b32f917`
- **modified** `minio` MinIO (store) · sub: images → images · thumbnails · desc: …ble object storage with one bucket: the original images. → …ble object storage with two buckets: original images and thumbnails. · line: 33 → 51  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `minio-init` (container) · desc: …tainer that creates the images bucket and exits. The API waits for it to complete succ… → …tainer that creates the two buckets and exits. The API and the worker wait for it to complete succ… · line: 44 → 62  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `review-page` ReviewQueuePage (component) · desc: …er view: submitted tasks, the selected task read… → …er view: submitted tasks with thumbnails, the selected task read… · notes: ["Reject is disabled until a comment is typed; the API enfo… → ["Reject is disabled until a comment is typed; the API enfo…  
  Bo Sample, 2026-10-06, `9564ac7`
- **added** `queue` Job queue client (component)  
  Bo Sample, 2026-10-06, `9564ac7`
- **added** `wmain` Worker entrypoint (component)  
  Bo Sample, 2026-10-06, `9564ac7`
- **added** `thumb` Thumbnail job (component)  
  Bo Sample, 2026-10-06, `9564ac7`; Bo Sample, 2026-10-07, `b32f917`
- **modified** `upload-batch` upload_batch() (code) · sub: store · create task → store · create task · enqueue · desc: …ow and its pending Task. → …ow and its pending Task. After the commit, queues one thumbnail job per image. · line: 29 → 30  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `image-to-dict` image_to_dict() (code) · desc: …lises an Image and adds a presigned URL for the original. → …lises an Image and adds presigned URLs for the original and, when it exists, the thumbnail.  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `upload-image` upload_image() (code) · line: 30 → 31  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `presigned-url` presigned_url() (code) · line: 34 → 35  
  Bo Sample, 2026-10-06, `9564ac7`
- **added** `enqueue-thumbnail` enqueue_thumbnail() (code)  
  Bo Sample, 2026-10-06, `9564ac7`

### Arrows

- **modified** `image-to-dict` → `presigned-url` "image + thumbnail URLs" · label: image URL → image + thumbnail URLs  
  Bo Sample, 2026-10-06, `9564ac7`
- **added** `upload-batch` → `enqueue-thumbnail` "per image, after commit"  
  Bo Sample, 2026-10-06, `9564ac7`
- **added** `enqueue-thumbnail` → `redis` "enqueue "thumbnails""  
  Bo Sample, 2026-10-06, `9564ac7`
- **added** `wmain` → `redis` "consumes jobs"  
  Bo Sample, 2026-10-06, `9564ac7`
- **added** `wmain` → `thumb` "runs generate_thumbnail"  
  Bo Sample, 2026-10-06, `9564ac7`
- **added** `thumb` → `postgres` "thumb key + size"  
  Bo Sample, 2026-10-06, `9564ac7`
- **added** `thumb` → `minio` "GET original · PUT thumb"  
  Bo Sample, 2026-10-06, `9564ac7`

### Scenarios

- **modified** `upload` Upload a batch + thumbnails · name: Upload a batch → Upload a batch + thumbnails · desc: …e pending task per image. All /api calls pass th… → …e pending task per image; thumbnails are produced afterwards by the worker. All /api calls pass th… · steps: +8  
  Bo Sample, 2026-10-06, `9564ac7`; Bo Sample, 2026-10-07, `b32f917`
- **modified** `annotate` Annotate + submit · steps: ~1  
  Bo Sample, 2026-10-06, `9564ac7`; Bo Sample, 2026-10-07, `b32f917`
- **modified** `review` Review: reject, rework, approve · steps: +1  
  Bo Sample, 2026-10-06, `9564ac7`

### Schemas

- **modified** `pg` PostgreSQL schema (relational) · desc: …rd: five tables created by db/migrations/001_init.sql. The API maps them with SQLAlchemy models. → …rd: five tables created once by db/migrations/001_init.sql. The API maps them with SQLAlchemy models; the wo…  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `buckets` MinIO buckets (object-store) · desc: The bucket minio-init creates (mc … → The two buckets minio-init creates (mc … · line: 52 → 70  
  Bo Sample, 2026-10-06, `9564ac7`
- **added** `rq` RQ job messages (queue)  
  Bo Sample, 2026-10-06, `9564ac7`

### Entities

- **modified** `images` (table) · fields: +thumbnail_key, +width, +height ~uploaded_by, ~created_at  
  Bo Sample, 2026-10-07, `b32f917`
- **modified** `tasks` (table) · line: 20 → 23 · fields: ~id, ~image_id, ~assignee_id, ~status, ~created_at, ~updated_at  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `annotations` (table) · line: 32 → 35 · fields: ~id, ~task_id, ~label, ~x, ~y, ~width, ~height, ~created_at  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `reviews` (table) · line: 45 → 48 · fields: ~id, ~task_id, ~reviewer_id, ~decision, ~comment, ~created_at  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `bucket-images` images (bucket) · line: 40 → 41 · fields: ~key  
  Bo Sample, 2026-10-06, `9564ac7`
- **added** `bucket-thumbnails` thumbnails (bucket)  
  Bo Sample, 2026-10-06, `9564ac7`
- **added** `job-thumbnail` generate_thumbnail(image_id) (message)  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `image-json` image (object) · fields: +thumbnail_url  
  Bo Sample, 2026-10-06, `9564ac7`; Bo Sample, 2026-10-07, `b32f917`

### Fields

- **added** `images.thumbnail_key` (TEXT)  
  Bo Sample, 2026-10-07, `b32f917`
- **added** `images.width` (INTEGER)  
  Bo Sample, 2026-10-07, `b32f917`
- **added** `images.height` (INTEGER)  
  Bo Sample, 2026-10-07, `b32f917`
- **modified** `images.uploaded_by` (INTEGER) · line: 15 → 18  
  Bo Sample, 2026-10-06, `9564ac7`; Bo Sample, 2026-10-07, `b32f917`
- **modified** `images.created_at` (TIMESTAMPTZ) · line: 16 → 19  
  Bo Sample, 2026-10-06, `9564ac7`; Bo Sample, 2026-10-07, `b32f917`
- **modified** `tasks.id` (SERIAL) · line: 21 → 24  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `tasks.image_id` (INTEGER) · line: 22 → 25  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `tasks.assignee_id` (INTEGER) · line: 23 → 26  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `tasks.status` (TEXT) · line: 24 → 27  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `tasks.created_at` (TIMESTAMPTZ) · line: 26 → 29  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `tasks.updated_at` (TIMESTAMPTZ) · line: 27 → 30  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `annotations.id` (SERIAL) · line: 33 → 36  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `annotations.task_id` (INTEGER) · line: 34 → 37  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `annotations.label` (TEXT) · line: 35 → 38  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `annotations.x` (REAL) · line: 36 → 39  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `annotations.y` (REAL) · line: 37 → 40  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `annotations.width` (REAL) · line: 38 → 41  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `annotations.height` (REAL) · line: 39 → 42  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `annotations.created_at` (TIMESTAMPTZ) · line: 40 → 43  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `reviews.id` (SERIAL) · line: 46 → 49  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `reviews.task_id` (INTEGER) · line: 47 → 50  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `reviews.reviewer_id` (INTEGER) · line: 48 → 51  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `reviews.decision` (TEXT) · line: 49 → 52  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `reviews.comment` (TEXT) · line: 50 → 53  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `reviews.created_at` (TIMESTAMPTZ) · line: 51 → 54  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `bucket-images.key` (<batch_name>/<uuid hex>-<filename>) · line: 40 → 41  
  Bo Sample, 2026-10-06, `9564ac7`
- **added** `image-json.thumbnail_url` (string \| null)  
  Bo Sample, 2026-10-07, `b32f917`

### Model settings

- **modified** `project.intro`: Humans draw labelled bounding boxes on images; every task i… → Humans draw labelled bounding boxes on images; every task i…  
  Bo Sample, 2026-10-06, `9564ac7`
- **modified** `defaultPins`: ["annotator","reviewer","web","apply-action","next-status",… → ["annotator","reviewer","web","apply-action","next-status",…  
  Bo Sample, 2026-10-06, `9564ac7`

## `81b026a`: Merge pull request #6 from demo/feature/coco-export

From `91a0e03`. Alex Example, 2026-10-16, `81b026a`. Triples: +1154 −117 (212 of them presentation only, c4v:).

### Boxes

- **modified** `admin` Admin (person) · sub: uploads batches → uploads batches · exports · desc: …ploads batches of images. Role "admin" in the us… → …ploads batches of images and triggers exports of approved annotations. Role "admin" in the us…  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **modified** `iat` Image Annotation Tool (system) · sub: annotate · review → annotate · review · export · desc: …ge gets exactly one task. → …ge gets exactly one task; only approved tasks are exported as COCO-style JSON.  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **modified** `web` Web app (container) · notes: ["Published on host port 3000 (container port 80).","Images… → ["Published on host port 3000 (container port 80).","Images…  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **modified** `api` API service (container) · desc: …sk claiming, annotations and review decisions. The only writer of ta… → …sk claiming, annotations, review decisions and export requests. The only writer of ta… · notes: ["Entry point: api/app/main.py registers five routers and s… → ["Entry point: api/app/main.py registers six routers and se…  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **modified** `worker` Worker (container) · sub: thumbnails → thumbnails · COCO export · desc: …nsumes the "thumbnails" queue from Redis and runs the job. → …nsumes the "thumbnails" and "exports" queues from Redis and runs the matching job.  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **modified** `postgres` PostgreSQL (store) · desc: …ages, tasks, annotations and reviews. → …ages, tasks, annotations, reviews and exports. · notes: ["Schema is created by mounting db/migrations into /docker-… → ["Schema is created by mounting db/migrations into /docker-…  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **modified** `redis` Redis (store) · sub: RQ queue: thumbnails → RQ queues: thumbnails · exports · desc: … the worker (consumer). One RQ queue for now: "thumbnails". → … the worker (consumer). Two RQ queues: "thumbnails" and "exports".  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **modified** `minio` MinIO (store) · sub: images · thumbnails → images · thumbnails · exports · desc: …le object storage with two buckets: original images and thumbnails. → …le object storage with three buckets: original images, thumbnails and export files.  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **modified** `minio-init` (container) · desc: …ainer that creates the two buckets and exits. The … → …ainer that creates the three buckets and exits. The …  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **modified** `admin-page` AdminUploadPage (component) · sub: upload batch → upload batch · export · desc: … batch of JPEG/PNG files. → … batch of JPEG/PNG files and starts a COCO export, polling until the worker has finished. · notes: ∅ → ["Polls GET /exports/{id} every 2000 ms until status is don… · line: 6 → 8 · images: ∅ → [{"alt":"Wireframe of the admin page: a batch name field, a…  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `export` Export routes (component)  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **modified** `models` ORM models + session (component) · sub: SQLAlchemy · 5 tables → SQLAlchemy · 6 tables · desc: … Image, Task, Annotation and Review, with the engine and th… → … Image, Task, Annotation, Review and Export, with the engine and th…  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **modified** `wmain` Worker entrypoint (component) · desc: …n RQ Worker on the queue "thumbnails". → …n RQ Worker on the queues "thumbnails" and "exports". · line: 15 → 16  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `coco` COCO export job (component)  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `request-export` request_export() (code)  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `get-export` get_export() (code)  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `export-to-dict` export_to_dict() (code)  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **modified** `upload-image` upload_image() (code) · line: 31 → 32  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **modified** `presigned-url` presigned_url() (code) · line: 35 → 36  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **modified** `enqueue-thumbnail` enqueue_thumbnail() (code) · line: 16 → 17  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `enqueue-export` enqueue_export() (code)  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `export-approved` export_approved() (code)  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `build-coco` build_coco() (code)  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `approved-boxes` APPROVED_BOXES (code)  
  Chris Fixture, 2026-10-13, `81ecf7d`

### Arrows

- **modified** `admin` → `admin-page` "uploads batches, exports" · label: uploads batches → uploads batches, exports  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **modified** `admin-page` → `client` "uploadBatch · requestExport" · label: uploadBatch → uploadBatch · requestExport  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `client` → `request-export` "POST /api/exports"  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `client` → `get-export` "GET /api/exports/{id}"  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `request-export` → `models` "INSERT Export (queued)"  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `get-export` → `models` "loads Export"  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `export-to-dict` → `presigned-url` "download_url"  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `request-export` → `enqueue-export` "enqueue export"  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `enqueue-export` → `redis` "enqueue "exports""  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `wmain` → `export-approved` "runs export_approved"  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `export-approved` → `approved-boxes` "executes"  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `export-approved` → `build-coco` "rows → COCO dict"  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `export-approved` → `postgres` "reads approved · updates exports"  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `export-approved` → `minio` "PUT COCO file"  
  Chris Fixture, 2026-10-13, `81ecf7d`

### Scenarios

- **added** `export` Export approved tasks (COCO)  
  Chris Fixture, 2026-10-15, `e156185`

### Schemas

- **modified** `pg` PostgreSQL schema (relational) · desc: The system of record: five tables created once by … → The system of record: six tables created once by …  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **modified** `buckets` MinIO buckets (object-store) · desc: The two buckets minio-init crea… → The three buckets minio-init crea…  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **modified** `rq` RQ job messages (queue) · desc: The job type the API enqueues and th… → The two job types the API enqueues and th…  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `coco` COCO export file (json-schema)  
  Chris Fixture, 2026-10-13, `81ecf7d`

### Entities

- **added** `export-jobs` export_jobs (table)  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `bucket-exports` exports (bucket)  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **modified** `job-thumbnail` generate_thumbnail(image_id) (message) · line: 17 → 18 · fields: ~func_name, ~image_id  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `job-export` export_approved(export_id) (message)  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `coco-file` CocoExport (object)  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `coco-image` CocoImage (object)  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `coco-annotation` CocoAnnotation (object)  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `coco-category` CocoCategory (object)  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `export-json` export (object)  
  Chris Fixture, 2026-10-13, `81ecf7d`

### Fields

- **modified** `job-thumbnail.func_name` (string) · line: 17 → 18  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **modified** `job-thumbnail.image_id` (int) · line: 17 → 18  
  Chris Fixture, 2026-10-13, `81ecf7d`

### Relations

- **added** `coco-file.images` → `coco-image` contains  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `coco-file.annotations` → `coco-annotation` contains  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `coco-file.categories` → `coco-category` contains  
  Chris Fixture, 2026-10-13, `81ecf7d`
- **added** `bucket-exports.body` → `coco-file` contains "JSON body"  
  Chris Fixture, 2026-10-13, `81ecf7d`

### Model settings

- **modified** `project.intro`: Humans draw labelled bounding boxes on images; every task i… → Humans draw labelled bounding boxes on images; every task i…  
  Chris Fixture, 2026-10-13, `81ecf7d`; Chris Fixture, 2026-10-15, `e156185`

## `f96d7d9` v1.0: Document the data; rename export_jobs to exports

From `81b026a`. Dana Placeholder, 2026-10-20, `f96d7d9`. Triples: +831 −111 (56 of them presentation only, c4v:).

### Scenarios

- **modified** `export` Export approved tasks (COCO) · steps: ~5  
  Dana Placeholder, 2026-10-20, `f96d7d9`

### Schemas

- **added** `vocab` Annotation vocabulary (ontology)  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `task-ld` Task JSON-LD context (other)  
  Dana Placeholder, 2026-10-20, `f96d7d9`

### Entities

- **added** `exports` (table) · probably a rename of `export-jobs`  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **modified** `bucket-exports` exports (bucket) · fields: ~export_id  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **modified** `job-export` export_approved(export_id) (message) · fields: ~export_id  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **modified** `export-json` export (object) · fields: ~id  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `iat-user` iat:User (class)  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `iat-admin` iat:Admin (class)  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `iat-annotator` iat:Annotator (class)  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `iat-reviewer` iat:Reviewer (class)  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `iat-image` iat:Image (class)  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `iat-task` iat:Task (class)  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `iat-task-status` iat:TaskStatus (enum)  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `iat-annotation` iat:Annotation (class)  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `iat-review` iat:Review (class)  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `task-context` task.context.jsonld (document)  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **removed** `export-jobs` export_jobs (table) · probably renamed to `exports`  
  Dana Placeholder, 2026-10-20, `f96d7d9`

### Fields

- **modified** `bucket-exports.export_id` (INTEGER) · ref: export-jobs.id → exports.id  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **modified** `job-export.export_id` (int) · ref: export-jobs.id → exports.id  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **modified** `export-json.id` (int) · ref: export-jobs.id → exports.id  
  Dana Placeholder, 2026-10-20, `f96d7d9`

### Relations

- **added** `iat-admin` → `iat-user` extends  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `iat-annotator` → `iat-user` extends  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `iat-reviewer` → `iat-user` extends  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `users` → `iat-user` maps  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `images` → `iat-image` maps  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `tasks` → `iat-task` maps  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `annotations` → `iat-annotation` maps  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `reviews` → `iat-review` maps  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `users.email` → `iat-user.iat:email` maps  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `users.role` → `iat-admin` maps "'admin'"  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `users.role` → `iat-annotator` maps "'annotator'"  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `users.role` → `iat-reviewer` maps "'reviewer'"  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `images.uploaded_by` → `iat-image.iat:uploadedBy` maps  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `tasks.image_id` → `iat-task.iat:image` maps  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `tasks.assignee_id` → `iat-task.iat:assignee` maps  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `tasks.status` → `iat-task.iat:status` maps "skos:notation"  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `annotations.task_id` → `iat-annotation.iat:task` maps  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `annotations.label` → `iat-annotation.iat:label` maps  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `reviews.task_id` → `iat-review.iat:reviewOf` maps  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `reviews.reviewer_id` → `iat-review.iat:reviewer` maps  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `reviews.decision` → `iat-review.iat:decision` maps  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `task-json` → `task-context` maps "@context"  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `task-context.status` → `iat-task.iat:status` maps  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `task-context.image` → `iat-task.iat:image` maps  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `task-context.batch_name` → `iat-image.iat:batch` maps  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `task-context.filename` → `iat-image.iat:fileName` maps  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `task-context.annotations` → `iat-annotation.iat:task` maps "@reverse"  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `task-context.label` → `iat-annotation.iat:label` maps  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `task-context.x` → `iat-annotation.iat:x` maps  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `task-context.y` → `iat-annotation.iat:y` maps  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `task-context.last_review` → `iat-review.iat:reviewOf` maps "@reverse"  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `task-context.decision` → `iat-review.iat:decision` maps  
  Dana Placeholder, 2026-10-20, `f96d7d9`
- **added** `task-context.comment` → `iat-review.iat:comment` maps  
  Dana Placeholder, 2026-10-20, `f96d7d9`

### Model settings

- **modified** `project.intro`: Humans draw labelled bounding boxes on images; every task i… → Humans draw labelled bounding boxes on images; every task i…  
  Dana Placeholder, 2026-10-20, `f96d7d9`

## `80f6a59` PR #7 (feature/review-notifications): pull request #7

From `f96d7d9`. Dana Placeholder, 2026-11-04, `#7`. Triples: +168 −135 (203 of them presentation only, c4v:).

### Boxes

- **modified** `reviewer` Reviewer (person) · desc: …with a mandatory comment. → …with a mandatory comment, which is e-mailed to the annotator.  
  Dana Placeholder, 2026-11-04, `80f6a59`
- **added** `smtp` Mail server (ext)  
  Dana Placeholder, 2026-11-04, `80f6a59`
- **added** `notify` Notifications (component)  
  Dana Placeholder, 2026-11-04, `80f6a59`
- **removed** `allowed-actions` allowed_actions() (code)  
  Dana Placeholder, 2026-11-04, `80f6a59`

### Arrows

- **added** `review-task` → `notify` "on reject"  
  Dana Placeholder, 2026-11-04, `80f6a59`
- **added** `notify` → `smtp` "SMTP"  
  Dana Placeholder, 2026-11-04, `80f6a59`
- **removed** `allowed-actions` → `transitions` "filters by status + role"  
  Dana Placeholder, 2026-11-04, `80f6a59`

### Scenarios

- **modified** `review` Review: reject, rework, approve · steps: +2  
  Dana Placeholder, 2026-11-04, `80f6a59`

