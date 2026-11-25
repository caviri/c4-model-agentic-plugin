# Architecture history: Image Annotation Tool

4 versions of `examples/image-annotation-tool/communications/architecture-explorer/model.js` · resolution **all** · generated 2026-11-25 by arch-history.mjs

| # | version | date | by | what | change |
|---:|---|---|---|---|---|
| 1 | `888fcad` | 2026-11-19 | caviri | Add C4 model plugin: exploration, deck and architecture exp… | first version: 64 nodes, 69 edges, 4 scenarios |
| 2 | `1e415ac` | 2026-11-19 | caviri | Ontology: publish the C4 architecture ontology, Turtle expo… | ~2 scenarios (+16 −0 triples) |
| 3 | `24b46bd` | 2026-11-19 | caviri | Explorer: images on elements, colours per flow, compare rol… | ~3 boxes, ~3 scenarios (+44 −0 triples) |
| 4 | `30df7d5` (main) | 2026-11-25 | caviri | Data layer: schemas, entities and fields in the explorer, R… | +7 schemas, +30 entities, +41 relations, ~7 arrows, ~4 scenarios, ~1 setting (+2643 −1 triples) |

## `1e415ac`: Ontology: publish the C4 architecture ontology, Turtle export, lossless RDF round trip

From `888fcad`. caviri, 2026-11-19, [`1e415ac`](https://github.com/caviri/c4-model-agentic-plugin/commit/1e415ac8413eb9e53fd1e596e04e3bb446097b15). Triples: +16 −0 (1 of them presentation only, c4v:).

### Scenarios

- **modified** `annotate` Annotate + submit · actor: ∅ → annotator · goal: ∅ → Get the next image annotated with labelled boxes and handed… · trigger: ∅ → The annotator opens /annotate, which asks the API for the n… · preconditions: ∅ → ["Signed in with the annotator role: POST /api/tasks/next a… · outcome: ∅ → The task is submitted with at least one box (an empty submi…  
  caviri, 2026-11-19, [`1e415ac`](https://github.com/caviri/c4-model-agentic-plugin/commit/1e415ac8413eb9e53fd1e596e04e3bb446097b15)
- **modified** `export` Export approved tasks (COCO) · actor: ∅ → admin · goal: ∅ → Download every approved annotation as one COCO-style JSON f… · trigger: ∅ → The admin clicks "Export approved annotations" on the admin… · preconditions: ∅ → ["Signed in with the admin role: POST /api/exports and GET … · outcome: ∅ → The worker writes exports/export-<id>.coco.json to MinIO an…  
  caviri, 2026-11-19, [`1e415ac`](https://github.com/caviri/c4-model-agentic-plugin/commit/1e415ac8413eb9e53fd1e596e04e3bb446097b15)

## `24b46bd`: Explorer: images on elements, colours per flow, compare roll-up, editor sidebar

From `1e415ac`. caviri, 2026-11-19, [`24b46bd`](https://github.com/caviri/c4-model-agentic-plugin/commit/24b46bd4c76756e902fce43b04bb82f1e0488135). Triples: +44 −0 (6 of them presentation only, c4v:).

### Boxes

- **modified** `annotate-page` AnnotatePage (component) · images: ∅ → [{"alt":"Wireframe of the Annotate page: task number and fi…  
  caviri, 2026-11-19, [`24b46bd`](https://github.com/caviri/c4-model-agentic-plugin/commit/24b46bd4c76756e902fce43b04bb82f1e0488135)
- **modified** `review-page` ReviewQueuePage (component) · images: ∅ → [{"alt":"Wireframe of the Review queue page: three submitte…  
  caviri, 2026-11-19, [`24b46bd`](https://github.com/caviri/c4-model-agentic-plugin/commit/24b46bd4c76756e902fce43b04bb82f1e0488135)
- **modified** `admin-page` AdminUploadPage (component) · images: ∅ → [{"alt":"Wireframe of the admin page: a batch name field, a…  
  caviri, 2026-11-19, [`24b46bd`](https://github.com/caviri/c4-model-agentic-plugin/commit/24b46bd4c76756e902fce43b04bb82f1e0488135)

### Scenarios

- **modified** `annotate` Annotate + submit · steps: ~1  
  caviri, 2026-11-19, [`24b46bd`](https://github.com/caviri/c4-model-agentic-plugin/commit/24b46bd4c76756e902fce43b04bb82f1e0488135)
- **modified** `review` Review: reject, rework, approve · steps: ~1  
  caviri, 2026-11-19, [`24b46bd`](https://github.com/caviri/c4-model-agentic-plugin/commit/24b46bd4c76756e902fce43b04bb82f1e0488135)
- **modified** `export` Export approved tasks (COCO) · color: ∅ → teal  
  caviri, 2026-11-19, [`24b46bd`](https://github.com/caviri/c4-model-agentic-plugin/commit/24b46bd4c76756e902fce43b04bb82f1e0488135)

## `30df7d5` (main): Data layer: schemas, entities and fields in the explorer, RDF, history, importers

From `24b46bd`. caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb). Triples: +2643 −1 (137 of them presentation only, c4v:).

### Arrows

- **modified** `canvas` → `minio` "GET presigned URLs" · reads: ∅ → ["bucket-images"]  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **modified** `get-current-user` → `models` "loads User by token sub" · reads: ∅ → ["users"]  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **modified** `login` → `models` "SELECT user by email" · reads: ∅ → ["users.email","users.password_hash","users.role"]  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **modified** `seed` → `models` "inserts demo users" · reads: ∅ → ["users"] · writes: ∅ → ["users"]  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **modified** `list-tasks` → `models` "SELECT tasks" · reads: ∅ → ["tasks.status","tasks.assignee_id","tasks.created_at"]  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **modified** `enqueue-thumbnail` → `redis` "enqueue "thumbnails"" · writes: ∅ → ["job-thumbnail"]  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **modified** `enqueue-export` → `redis` "enqueue "exports"" · writes: ∅ → ["job-export"]  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)

### Scenarios

- **modified** `upload` Upload a batch + thumbnails · steps: ~12  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **modified** `annotate` Annotate + submit · steps: ~11  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **modified** `review` Review: reject, rework, approve · steps: ~8  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **modified** `export` Export approved tasks (COCO) · steps: ~14  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)

### Schemas

- **added** `pg` PostgreSQL schema (relational)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `buckets` MinIO buckets (object-store)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `rq` RQ job messages (queue)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `coco` COCO export file (json-schema)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `api-json` API JSON payloads (api)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `vocab` Annotation vocabulary (ontology)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `task-ld` Task JSON-LD context (other)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)

### Entities

- **added** `users` (table)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `images` (table)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `tasks` (table)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `annotations` (table)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `reviews` (table)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `exports` (table)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `bucket-images` images (bucket)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `bucket-thumbnails` thumbnails (bucket)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `bucket-exports` exports (bucket)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `job-thumbnail` generate_thumbnail(image_id) (message)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `job-export` export_approved(export_id) (message)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `coco-file` CocoExport (object)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `coco-image` CocoImage (object)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `coco-annotation` CocoAnnotation (object)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `coco-category` CocoCategory (object)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `task-json` task (object)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `image-json` image (object)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `box-json` box (object)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `review-json` last_review (object)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `export-json` export (object)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `iat-user` iat:User (class)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `iat-admin` iat:Admin (class)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `iat-annotator` iat:Annotator (class)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `iat-reviewer` iat:Reviewer (class)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `iat-image` iat:Image (class)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `iat-task` iat:Task (class)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `iat-task-status` iat:TaskStatus (enum)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `iat-annotation` iat:Annotation (class)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `iat-review` iat:Review (class)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `task-context` task.context.jsonld (document)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)

### Relations

- **added** `task-json.image` → `image-json` contains  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `task-json.annotations` → `box-json` contains  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `task-json.last_review` → `review-json` contains  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `coco-file.images` → `coco-image` contains  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `coco-file.annotations` → `coco-annotation` contains  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `coco-file.categories` → `coco-category` contains  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `bucket-exports.body` → `coco-file` contains "JSON body"  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `review-json` → `reviews` maps "latest row"  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `iat-admin` → `iat-user` extends  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `iat-annotator` → `iat-user` extends  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `iat-reviewer` → `iat-user` extends  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `users` → `iat-user` maps  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `images` → `iat-image` maps  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `tasks` → `iat-task` maps  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `annotations` → `iat-annotation` maps  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `reviews` → `iat-review` maps  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `users.email` → `iat-user.iat:email` maps  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `users.role` → `iat-admin` maps "'admin'"  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `users.role` → `iat-annotator` maps "'annotator'"  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `users.role` → `iat-reviewer` maps "'reviewer'"  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `images.uploaded_by` → `iat-image.iat:uploadedBy` maps  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `tasks.image_id` → `iat-task.iat:image` maps  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `tasks.assignee_id` → `iat-task.iat:assignee` maps  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `tasks.status` → `iat-task.iat:status` maps "skos:notation"  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `annotations.task_id` → `iat-annotation.iat:task` maps  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `annotations.label` → `iat-annotation.iat:label` maps  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `reviews.task_id` → `iat-review.iat:reviewOf` maps  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `reviews.reviewer_id` → `iat-review.iat:reviewer` maps  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `reviews.decision` → `iat-review.iat:decision` maps  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `task-json` → `task-context` maps "@context"  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `task-context.status` → `iat-task.iat:status` maps  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `task-context.image` → `iat-task.iat:image` maps  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `task-context.batch_name` → `iat-image.iat:batch` maps  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `task-context.filename` → `iat-image.iat:fileName` maps  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `task-context.annotations` → `iat-annotation.iat:task` maps "@reverse"  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `task-context.label` → `iat-annotation.iat:label` maps  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `task-context.x` → `iat-annotation.iat:x` maps  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `task-context.y` → `iat-annotation.iat:y` maps  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `task-context.last_review` → `iat-review.iat:reviewOf` maps "@reverse"  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `task-context.decision` → `iat-review.iat:decision` maps  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `task-context.comment` → `iat-review.iat:comment` maps  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)

### Model settings

- **modified** `project.intro`: Humans draw labelled bounding boxes on images; every task i… → Humans draw labelled bounding boxes on images; every task i…  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)

