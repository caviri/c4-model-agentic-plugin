# Changelog

All notable changes to this plugin. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and
versions follow [Semantic Versioning](https://semver.org/). A release is cut by tagging `vX.Y.Z` once the section below
carries its date: see [Releases](docs/development.md#releases).

## [Unreleased]

### C4 semantics

- **`references/c4-semantics.md`**: the C4 model's abstractions and diagrams after Simon Brown's book *The C4 Model*
  (O'Reilly, 2026), and numbered rules (structure S, relationships R, notation N, views V, deployment D), each with
  its severity and where it is checked. The other guides apply it; the MCP server serves it (`get_method` part
  `semantics`, resource `c4-explorer://reference/c4-semantics.md`, and `modelling.md` as a resource too).
- **SHACL**: new shapes for rules S1 (people and systems are top-level), S4 (code is part of a component), S5 (people,
  external and neighbouring systems have no parts), S6 (level matches type), N1 (description, warning) and N2
  (container technology, warning).
- **modelling.md**: the book's same-process test, a single-page app and its static content as two containers (the
  web server goes in the deployment), queues and topics rather than the broker as data stores, prepositions and
  protocols on relationships, groupings (bounded contexts, layers, microservices) instead of extra levels.
- **The deciding facts as data**: nodes take `runtime` (a container's one runtime boundary, a store's one data
  boundary: the same-process test as a cardinality), `owner` (a system's team), `interface` (a component's entry
  point), `classifiedBy` and `evidence` (the C4 test that decided the type, and what shows it); edges take `tech` (the
  protocol). They round-trip through RDF (`c4:runtimeBoundary`, `c4:owner`, `c4:interface`, `c4:classifiedBy`,
  `c4:classificationEvidence`, `c4:technology` on relationships), show under **C4** in the panel, and are checked by
  the validator, `check-model.mjs` hints (S7, R5) and SHACL (S7, S8, S10).
- **OWL**: `c4:Application` (containers that are not data stores, written by the exporter), `c4:Container` as the
  union of applications and data stores, runtime-boundary and classification-test individuals, containment as
  universal restrictions, and `c4:Grouping` (vocabulary only: bounded contexts, layers, microservices).
- **Alignments** (`alignments.ttl`): CodeMeta, DOAP, SPDX 3 and Wikidata mappings and Structurizr, ArchiMate and
  ISO/IEC/IEEE 42010 pointers; `c4:SoftwareSystem` and `c4:hasStep` were too close to `schema:SoftwareApplication`
  and `schema:step` (now `skos:relatedMatch`), and `c4:Application` takes the close match.
- **Classification step**: `explore-project` and `architecture-explorer` classify every element with the tests of
  `c4-semantics.md` §4 before writing it, and record the test, its evidence and the runtime, owner or interface it
  turns on; the project brief has columns for them.
- **CodeMeta**: `scripts/codemeta.mjs` reads a `codemeta.json` into level-1 facts and hints (`hints`), and writes or
  merges one from the model (`export`). The RDF export says the model is `schema:about` the `schema:SoftwareSourceCode`
  at `source.repoUrl`, the IRI codemeta.json identifies the code by.
- **Evals** (`evals/`): `claude plugin eval` cases that ask an agent to classify the usual traps (a database server,
  a message broker, a shared library, a single-page app and its web server, a team's neighbouring system) and grade
  the answer against `c4-semantics.md`.
- **Example**: `examples/internet-banking-system`, the book's Internet Banking System as an explorer model, with
  components, code, three scenarios and a development and a live deployment.
- **Example**: the Image Annotation Tool's `web` box was tagged `REACT + NGINX` with nginx as a component inside it,
  which fails the same-process test. It is now a browser app (`CONTAINER · TYPESCRIPT + REACT`) plus a `Static Content`
  store; nginx, with its `/api/` reverse proxy as an infrastructure node, is in the deployment, and the app runs in a
  browser node there. Every L1 and L2 box records its `classifiedBy` test and `evidence`.
- **Example**: the Image Annotation Tool's Redis box stood for both RQ queues (S8). It is now two stores,
  `thumbnails-queue` and `exports-queue` (`runtime: queue`), each with its own job schema; Redis is the deployment node
  that runs them.

### Fixed

- `c4-shapes.ttl`: the deployment relationship shape used `sh:or`, which rete-graph does not skip; every deployment
  relationship was reported as a violation.
- The chat method (`mcp/lib/method.md`) modelled a library's API, core and adapters as containers; they are
  components of one container.

## [0.1.0] - 2026-12-04

The first release.

### Skills and commands

- **explore-project**: explores a codebase with a playbook and a question bank and writes `project-brief.md`, the
  source every other page is built from. `/explain-project` runs the whole chain.
- **project-deck**: a self-contained reveal.js deck that explains what the project is about, with diagrams, code
  slides and animations.
- **architecture-explorer**: a C4 model page, from system context down to code, built from one `model.js`, plus a
  guide to modelling with C4 (what is a system, a container, a component; anti-patterns; a review checklist).
- **architecture-history**: the architecture at each commit, compared version by version in the explorer
  (`/architecture-history`).
- **user-stories**: who does what and why, each story's journey through the system, acceptance criteria checked
  against the code, and the screens people see, which readers annotate with drawings and voice notes; optionally the
  stories as an RDF graph (`c4us:`) linked to the architecture's graph, readers' feedback only on request.
- **update-communications**: brings pages made by an older version up to date (`/update-communications`): it reads
  the version stamp every page now carries, recovers what only a page holds (a model edited in the page, its history,
  readers' notes), migrates old formats, rebuilds, backs up and reports.

### Architecture explorer

- Map, Pinned board, Dynamic view (collaboration, sequence, steps), Data view (schemas, entities, the data each step
  reads and writes) and Deployment view (one C4 deployment diagram per environment), in six colour themes, with every
  view addressable from the URL. The Pinned board and the sequences pan and zoom like the map; pinned boxes sit in
  frames for the box they belong to.
- Boxes open in place; arrows are routed around boxes and around open boxes that are not theirs. Labels sit in the
  boxes as IN and OUT rows (or on the arrows), with a card per arrow and a click that selects a connection.
- A scenario plays inside an open container as a numbered collaboration diagram (`⇄ flow`), step by step, with the
  people who act in it and an optional left-to-right layout; the map and the scenario's sequence side by side (`V`),
  in step; a sequence inside a box takes its arrows on the message rows they carry.
- Arrange (`R`): Tidy, Flow left → right or top → bottom, or Layers, for the whole map or one box, as the reader's
  own layout or, in edit mode, the model's `at`.
- Zoomed out, names stay readable, the pointer shows a box at full size, and a click collects boxes; long text
  slides by under the pointer (Long text); a status bar along the bottom says what is open, selected, hidden or
  moved.
- The frame beyond the view names where arrows go, the minimap is coloured by type, and readers can move boxes,
  hide them, pin them and keep their layout.
- Edit mode: a tool rail on the left (the `✎ edit` handle), drag new boxes by C4 level, edit a box in a card on the
  map, colour boxes and arrows with swatches, draw connections from a box's dots, undo, and download the model, the
  page, the graph or everything as a ZIP. Boxes a reader moved keep their places in edit mode.
- Coherence checks (Issues): rules over the RDF graph (rete-graph; also as SHACL-SPARQL shapes) find steps no arrow
  carries, data out of reach, one-sided queues, call cycles and lifecycle gaps; the Issues area shows each finding
  with a verdict, a small diagram, how it was found and a run log; agents go through them with `list_issues` →
  `next_issue` → … → `recheck_issues`, and dismissals carry a reason in the model.
- History: long histories show a window of versions with a settings dialog (milestones, the last N, kinds, dates,
  an author); the example ships a simulated history of the project growing one function at a time (DEMO DATA).
- Exports: SVG, PNG, HTML of the view on screen; the whole explorer as one file; Mermaid (flowchart or C4) with edits
  applied back; RDF as JSON-LD, Turtle or `.rete`, with the `c4:`, `c4d:`, `c4v:` and `c4h:` ontology.
- Agents in the page: WebMCP tools to look at, navigate and edit the model.
- Scripts: `build-explorer.mjs`, `check-model.mjs` (validator, layout report, modelling hints, `--arrange`,
  `--coherence`), `check-coherence.mjs`, schema import, Mermaid and RDF round trips, icon suggestions, screenshots.
- Every page says where it comes from: a version stamp in its head and a credit line linking to this repository.

### MCP server

- `mcp/`: a remote MCP server with an MCP Apps widget that builds C4 models as RDF in ChatGPT or Claude and shows
  the explorer inline; a container image and a Hugging Face Space recipe.

[0.1.0]: https://github.com/caviri/c4-model-agentic-plugin/releases/tag/v0.1.0
