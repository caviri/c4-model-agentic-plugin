# Architecture history: Image Annotation Tool

5 versions of `examples/image-annotation-tool/communications/architecture-explorer/model.js` · resolution **all** · generated 2026-11-27 by arch-history.mjs

| # | version | date | by | what | change |
|---:|---|---|---|---|---|
| 1 | `888fcad` | 2026-11-27 | architecture-history skill (Claude; data layer added from the code at the commit) | model regenerated for 888fcad | first version: 64 nodes, 69 edges, 4 scenarios, 5 schemas, 20 entities |
| 2 | `1e415ac` | 2026-11-27 | architecture-history skill (Claude; data layer added from the code at the commit) | model regenerated for 1e415ac | ~2 scenarios (+16 −0 triples) |
| 3 | `24b46bd` | 2026-11-27 | architecture-history skill (Claude; data layer added from the code at the commit) | model regenerated for 24b46bd | ~3 boxes, ~3 scenarios (+44 −0 triples) |
| 4 | `30df7d5` | 2026-11-25 | caviri | Data layer: schemas, entities and fields in the explorer, R… | +2 schemas, +10 entities, +33 relations, ~1 schema, ~4 entities, ~15 fields, ~1 setting (+755 −28 triples) |
| 5 | `1d3ef25` (main) | 2026-11-27 | caviri | Icons on boxes and arrows, selecting connections, standalon… | ~18 boxes, ~4 arrows, ~7 schemas (+29 −0 triples) |

## `1e415ac`: model regenerated for 1e415ac

From `888fcad`. architecture-history skill (Claude; data layer added from the code at the commit), 2026-11-27, `regeneration`. Triples: +16 −0 (1 of them presentation only, c4v:).

### Scenarios

- **modified** `annotate` Annotate + submit · actor: ∅ → annotator · goal: ∅ → Get the next image annotated with labelled boxes and handed… · trigger: ∅ → The annotator opens /annotate, which asks the API for the n… · preconditions: ∅ → ["Signed in with the annotator role: POST /api/tasks/next a… · outcome: ∅ → The task is submitted with at least one box (an empty submi…  
  caviri, 2026-11-19, [`1e415ac`](https://github.com/caviri/c4-model-agentic-plugin/commit/1e415ac8413eb9e53fd1e596e04e3bb446097b15)
- **modified** `export` Export approved tasks (COCO) · actor: ∅ → admin · goal: ∅ → Download every approved annotation as one COCO-style JSON f… · trigger: ∅ → The admin clicks "Export approved annotations" on the admin… · preconditions: ∅ → ["Signed in with the admin role: POST /api/exports and GET … · outcome: ∅ → The worker writes exports/export-<id>.coco.json to MinIO an…  
  caviri, 2026-11-19, [`1e415ac`](https://github.com/caviri/c4-model-agentic-plugin/commit/1e415ac8413eb9e53fd1e596e04e3bb446097b15)

## `24b46bd`: model regenerated for 24b46bd

From `1e415ac`. architecture-history skill (Claude; data layer added from the code at the commit), 2026-11-27, `regeneration`. Triples: +44 −0 (6 of them presentation only, c4v:).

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

## `30df7d5`: Data layer: schemas, entities and fields in the explorer, RDF, history, importers

From `24b46bd`. caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb). Triples: +755 −28 (51 of them presentation only, c4v:).

### Schemas

- **modified** `coco` COCO export file (json-schema) · format: python → json-schema · path: worker/jobs/export_coco.py → schemas/coco-export.schema.json · line: 24 → ∅ · tech: ["JSON"] → ["JSON","JSON Schema 2020-12"]  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb); architecture-history skill (Claude; data layer added from the code at the commit), 2026-11-27, `regeneration`
- **added** `vocab` Annotation vocabulary (ontology)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)
- **added** `task-ld` Task JSON-LD context (other)  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb)

### Entities

- **modified** `coco-file` CocoExport (object) · iri: ∅ → https://example.org/iat/schemas/coco-export.schema.json · path: worker/jobs/export_coco.py → schemas/coco-export.schema.json · line: 44 → 4 · fields: ~images, ~annotations, ~categories  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb); architecture-history skill (Claude; data layer added from the code at the commit), 2026-11-27, `regeneration`
- **modified** `coco-image` CocoImage (object) · iri: ∅ → https://example.org/iat/schemas/coco-export.schema.json#/$d… · path: worker/jobs/export_coco.py → schemas/coco-export.schema.json · line: 31 → 27 · fields: ~id, ~file_name, ~width, ~height  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb); architecture-history skill (Claude; data layer added from the code at the commit), 2026-11-27, `regeneration`
- **modified** `coco-annotation` CocoAnnotation (object) · iri: ∅ → https://example.org/iat/schemas/coco-export.schema.json#/$d… · path: worker/jobs/export_coco.py → schemas/coco-export.schema.json · line: 35 → 38 · fields: ~id, ~image_id, ~category_id, ~bbox, ~area, ~iscrowd  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb); architecture-history skill (Claude; data layer added from the code at the commit), 2026-11-27, `regeneration`
- **modified** `coco-category` CocoCategory (object) · iri: ∅ → https://example.org/iat/schemas/coco-export.schema.json#/$d… · path: worker/jobs/export_coco.py → schemas/coco-export.schema.json · line: 47 → 62 · fields: ~id, ~name  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb); architecture-history skill (Claude; data layer added from the code at the commit), 2026-11-27, `regeneration`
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

### Fields

- **modified** `coco-file.images` (CocoImage[]) · line: 45 → 10  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb); architecture-history skill (Claude; data layer added from the code at the commit), 2026-11-27, `regeneration`
- **modified** `coco-file.annotations` (CocoAnnotation[]) · line: 46 → 15  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb); architecture-history skill (Claude; data layer added from the code at the commit), 2026-11-27, `regeneration`
- **modified** `coco-file.categories` (CocoCategory[]) · line: 47 → 20  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb); architecture-history skill (Claude; data layer added from the code at the commit), 2026-11-27, `regeneration`
- **modified** `coco-image.id` (integer) · line: 31 → 32  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb); architecture-history skill (Claude; data layer added from the code at the commit), 2026-11-27, `regeneration`
- **modified** `coco-image.file_name` (string) · line: 31 → 33  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb); architecture-history skill (Claude; data layer added from the code at the commit), 2026-11-27, `regeneration`
- **modified** `coco-image.width` (integer \| null) · line: 31 → 34  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb); architecture-history skill (Claude; data layer added from the code at the commit), 2026-11-27, `regeneration`
- **modified** `coco-image.height` (integer \| null) · line: 31 → 35  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb); architecture-history skill (Claude; data layer added from the code at the commit), 2026-11-27, `regeneration`
- **modified** `coco-annotation.id` (integer) · line: 36 → 43  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb); architecture-history skill (Claude; data layer added from the code at the commit), 2026-11-27, `regeneration`
- **modified** `coco-annotation.image_id` (integer) · line: 37 → 44  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb); architecture-history skill (Claude; data layer added from the code at the commit), 2026-11-27, `regeneration`
- **modified** `coco-annotation.category_id` (integer) · line: 38 → 45  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb); architecture-history skill (Claude; data layer added from the code at the commit), 2026-11-27, `regeneration`
- **modified** `coco-annotation.bbox` (number[4]) · line: 39 → 46  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb); architecture-history skill (Claude; data layer added from the code at the commit), 2026-11-27, `regeneration`
- **modified** `coco-annotation.area` (number) · line: 40 → 58  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb); architecture-history skill (Claude; data layer added from the code at the commit), 2026-11-27, `regeneration`
- **modified** `coco-annotation.iscrowd` (integer) · desc: Always 0. → Always 0 ("const": 0). · line: 41 → 59  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb); architecture-history skill (Claude; data layer added from the code at the commit), 2026-11-27, `regeneration`
- **modified** `coco-category.id` (integer) · line: 33 → 67  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb); architecture-history skill (Claude; data layer added from the code at the commit), 2026-11-27, `regeneration`
- **modified** `coco-category.name` (string) · line: 47 → 68  
  caviri, 2026-11-25, [`30df7d5`](https://github.com/caviri/c4-model-agentic-plugin/commit/30df7d5ee5ad782091ca8146f39ba971357a4ffb); architecture-history skill (Claude; data layer added from the code at the commit), 2026-11-27, `regeneration`

### Relations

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

## `1d3ef25` (main): Icons on boxes and arrows, selecting connections, standalone HTML export, minimap drag

From `30df7d5`. caviri, 2026-11-27, [`1d3ef25`](https://github.com/caviri/c4-model-agentic-plugin/commit/1d3ef250bf8982ed815e333b8a263dd28d920b3c). Triples: +29 −0 (29 of them presentation only, c4v:).

### Boxes

- **modified** `admin` Admin (person) · icon: ∅ → user  
  caviri, 2026-11-27, [`1d3ef25`](https://github.com/caviri/c4-model-agentic-plugin/commit/1d3ef250bf8982ed815e333b8a263dd28d920b3c)
- **modified** `annotator` Annotator (person) · icon: ∅ → user  
  caviri, 2026-11-27, [`1d3ef25`](https://github.com/caviri/c4-model-agentic-plugin/commit/1d3ef250bf8982ed815e333b8a263dd28d920b3c)
- **modified** `reviewer` Reviewer (person) · icon: ∅ → user  
  caviri, 2026-11-27, [`1d3ef25`](https://github.com/caviri/c4-model-agentic-plugin/commit/1d3ef250bf8982ed815e333b8a263dd28d920b3c)
- **modified** `iat` Image Annotation Tool (system) · icon: ∅ → photo  
  caviri, 2026-11-27, [`1d3ef25`](https://github.com/caviri/c4-model-agentic-plugin/commit/1d3ef250bf8982ed815e333b8a263dd28d920b3c)
- **modified** `web` Web app (container) · icon: ∅ → si:react  
  caviri, 2026-11-27, [`1d3ef25`](https://github.com/caviri/c4-model-agentic-plugin/commit/1d3ef250bf8982ed815e333b8a263dd28d920b3c)
- **modified** `api` API service (container) · icon: ∅ → si:fastapi  
  caviri, 2026-11-27, [`1d3ef25`](https://github.com/caviri/c4-model-agentic-plugin/commit/1d3ef250bf8982ed815e333b8a263dd28d920b3c)
- **modified** `worker` Worker (container) · icon: ∅ → si:python  
  caviri, 2026-11-27, [`1d3ef25`](https://github.com/caviri/c4-model-agentic-plugin/commit/1d3ef250bf8982ed815e333b8a263dd28d920b3c)
- **modified** `postgres` PostgreSQL (store) · icon: ∅ → si:postgresql  
  caviri, 2026-11-27, [`1d3ef25`](https://github.com/caviri/c4-model-agentic-plugin/commit/1d3ef250bf8982ed815e333b8a263dd28d920b3c)
- **modified** `redis` Redis (store) · icon: ∅ → si:redis  
  caviri, 2026-11-27, [`1d3ef25`](https://github.com/caviri/c4-model-agentic-plugin/commit/1d3ef250bf8982ed815e333b8a263dd28d920b3c)
- **modified** `minio` MinIO (store) · icon: ∅ → si:minio  
  caviri, 2026-11-27, [`1d3ef25`](https://github.com/caviri/c4-model-agentic-plugin/commit/1d3ef250bf8982ed815e333b8a263dd28d920b3c)
- **modified** `minio-init` (container) · icon: ∅ → terminal  
  caviri, 2026-11-27, [`1d3ef25`](https://github.com/caviri/c4-model-agentic-plugin/commit/1d3ef250bf8982ed815e333b8a263dd28d920b3c)
- **modified** `client` API client (component) · icon: ∅ → api  
  caviri, 2026-11-27, [`1d3ef25`](https://github.com/caviri/c4-model-agentic-plugin/commit/1d3ef250bf8982ed815e333b8a263dd28d920b3c)
- **modified** `nginx` (component) · icon: ∅ → si:nginx  
  caviri, 2026-11-27, [`1d3ef25`](https://github.com/caviri/c4-model-agentic-plugin/commit/1d3ef250bf8982ed815e333b8a263dd28d920b3c)
- **modified** `auth` Auth (component) · icon: ∅ → fingerprint  
  caviri, 2026-11-27, [`1d3ef25`](https://github.com/caviri/c4-model-agentic-plugin/commit/1d3ef250bf8982ed815e333b8a263dd28d920b3c)
- **modified** `models` ORM models + session (component) · icon: ∅ → table  
  caviri, 2026-11-27, [`1d3ef25`](https://github.com/caviri/c4-model-agentic-plugin/commit/1d3ef250bf8982ed815e333b8a263dd28d920b3c)
- **modified** `storage` Object storage client (component) · icon: ∅ → bucket  
  caviri, 2026-11-27, [`1d3ef25`](https://github.com/caviri/c4-model-agentic-plugin/commit/1d3ef250bf8982ed815e333b8a263dd28d920b3c)
- **modified** `queue` Job queue client (component) · icon: ∅ → stack-push  
  caviri, 2026-11-27, [`1d3ef25`](https://github.com/caviri/c4-model-agentic-plugin/commit/1d3ef250bf8982ed815e333b8a263dd28d920b3c)
- **modified** `wmain` Worker entrypoint (component) · icon: ∅ → cpu  
  caviri, 2026-11-27, [`1d3ef25`](https://github.com/caviri/c4-model-agentic-plugin/commit/1d3ef250bf8982ed815e333b8a263dd28d920b3c)

### Arrows

- **modified** `nginx` → `api` "proxies /api/" · icon: ∅ → world-www  
  caviri, 2026-11-27, [`1d3ef25`](https://github.com/caviri/c4-model-agentic-plugin/commit/1d3ef250bf8982ed815e333b8a263dd28d920b3c)
- **modified** `models` → `postgres` "SQL (SQLAlchemy)" · icon: ∅ → sql  
  caviri, 2026-11-27, [`1d3ef25`](https://github.com/caviri/c4-model-agentic-plugin/commit/1d3ef250bf8982ed815e333b8a263dd28d920b3c)
- **modified** `enqueue-thumbnail` → `redis` "enqueue "thumbnails"" · icon: ∅ → stack-push  
  caviri, 2026-11-27, [`1d3ef25`](https://github.com/caviri/c4-model-agentic-plugin/commit/1d3ef250bf8982ed815e333b8a263dd28d920b3c)
- **modified** `enqueue-export` → `redis` "enqueue "exports"" · icon: ∅ → stack-push  
  caviri, 2026-11-27, [`1d3ef25`](https://github.com/caviri/c4-model-agentic-plugin/commit/1d3ef250bf8982ed815e333b8a263dd28d920b3c)

### Schemas

- **modified** `pg` PostgreSQL schema (relational) · icon: ∅ → si:postgresql  
  caviri, 2026-11-27, [`1d3ef25`](https://github.com/caviri/c4-model-agentic-plugin/commit/1d3ef250bf8982ed815e333b8a263dd28d920b3c)
- **modified** `buckets` MinIO buckets (object-store) · icon: ∅ → si:minio  
  caviri, 2026-11-27, [`1d3ef25`](https://github.com/caviri/c4-model-agentic-plugin/commit/1d3ef250bf8982ed815e333b8a263dd28d920b3c)
- **modified** `rq` RQ job messages (queue) · icon: ∅ → si:redis  
  caviri, 2026-11-27, [`1d3ef25`](https://github.com/caviri/c4-model-agentic-plugin/commit/1d3ef250bf8982ed815e333b8a263dd28d920b3c)
- **modified** `coco` COCO export file (json-schema) · icon: ∅ → si:json  
  caviri, 2026-11-27, [`1d3ef25`](https://github.com/caviri/c4-model-agentic-plugin/commit/1d3ef250bf8982ed815e333b8a263dd28d920b3c)
- **modified** `api-json` API JSON payloads (api) · icon: ∅ → si:fastapi  
  caviri, 2026-11-27, [`1d3ef25`](https://github.com/caviri/c4-model-agentic-plugin/commit/1d3ef250bf8982ed815e333b8a263dd28d920b3c)
- **modified** `vocab` Annotation vocabulary (ontology) · icon: ∅ → topology-star  
  caviri, 2026-11-27, [`1d3ef25`](https://github.com/caviri/c4-model-agentic-plugin/commit/1d3ef250bf8982ed815e333b8a263dd28d920b3c)
- **modified** `task-ld` Task JSON-LD context (other) · icon: ∅ → file-code  
  caviri, 2026-11-27, [`1d3ef25`](https://github.com/caviri/c4-model-agentic-plugin/commit/1d3ef250bf8982ed815e333b8a263dd28d920b3c)

