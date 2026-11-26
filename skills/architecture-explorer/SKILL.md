---
name: architecture-explorer
description: Generate a single self-contained interactive HTML page for exploring a software project's architecture, C4-style - system context, containers, components and code as nested boxes that open in place, with details panels, search, state machines, a pinned board and step-through dynamic (sequence) diagrams and use cases, plus an RDF export (Turtle, JSON-LD and .rete) in the terms of the plugin's C4 ontology, from which the page can be recreated. Use when the user asks for an architecture explorer, interactive architecture diagram or map, C4 diagram or model, a clickable system overview, an architecture knowledge graph, or a visual way to show how a codebase's parts fit together and talk to each other.
---

# Architecture explorer

Produces one HTML file that opens from disk and lets a reader drill from the system context down to code. All project content goes into a single data block (`window.MODEL`); the rendering engine in the template is never edited. The same model is also written out as an RDF graph in the terms of the plugin's ontology, complete enough to recreate the page.

Files in this skill (`${CLAUDE_PLUGIN_ROOT}/skills/architecture-explorer/`):

- `templates/explorer.html`: the template, shipped with a placeholder model.
- `references/data-model.md`: schema of the MODEL block, including use cases and extension terms. Read it before writing a model.
- `references/features.md`: what the explorer does, how layout and arrow routing work, how to switch features off, and how to make the diagram good. Read "How layout is decided" and "Making a good architecture diagram" before deciding what to include.
- `references/rdf-graph.md`: the mapping from MODEL to RDF and back, extension terms, SHACL, recreating a page from a graph, and SPARQL queries. Read it when the user cares about the graph, or adds extension terms.
- `scripts/build-explorer.mjs`, `check-model.mjs`, `screenshot.mjs`: build, validate and screenshot with Node (no dependencies).
- `scripts/check-roundtrip.mjs`: proves that the model's RDF graph recreates the page (run it before declaring the work done). `scripts/model-from-rdf.mjs`: a graph back to `model.js`.
- `scripts/import-schema.mjs`: schema files (SQL, JSON Schema, ontologies and the like) in, a MODEL fragment for the data layer out. See "Data layer".
- `scripts/model-to-mermaid.mjs`: the map as Mermaid text (one view, or a Markdown file with one diagram per level); `scripts/check-mermaid.mjs` checks that export. See "Mermaid".

The shared vocabulary is the plugin's ontology, `${CLAUDE_PLUGIN_ROOT}/ontology/`: `c4.ttl` (the architecture: C4 elements, relationships, scenarios and steps, states, use cases), `c4-view.ttl` (how the explorer draws it), `c4-shapes.ttl` (SHACL shapes every exported graph must pass), `EXTENDING.md` (how to add terms of your own), `README.md` (what each term means).

## Prerequisite

An understanding of the project, as produced by the `explore-project` skill: actors, external systems, containers, components, relationships, lifecycles and key flows, with file paths. That skill writes `communications/project-brief.md` in the target project. If the file exists, read it and build from it; if not, run `explore-project` first. Do not build a model from the README alone, and do not invent elements, relationships or line numbers; leave out what you could not confirm in the code.

## Procedure

### 1. Plan the model

From the project understanding, decide:

- The system box, the people who use it, the externals it depends on.
- Containers and stores (things that run or are deployed separately).
- Which containers deserve components, and which components deserve code-level entries. Not every box needs children.
- The edges, each declared once between the most specific elements known. Draw cross-cutting dependencies (auth, ORM) too; arrows route around boxes. See "Cross-cutting hubs" in `features.md`.
- Lifecycles: if a status field drives the domain, model it as a state machine (`type: 'state'` nodes, `data-model.md` "State machines").
- Two to four scenarios from the key flows, as ordered steps written in the direction messages travel. Each is also a use case: add `actor` (a `person` node), `goal`, `trigger`, `preconditions` and `outcome` where the code shows them (`data-model.md`, "Use cases"): the role check on the route gives the actor, error answers give preconditions, the last writes give the outcome. Leave a field out rather than guess.
- Whether the data deserves the Data tab: tables, payloads, files, messages, an ontology, and which steps read and write them. See "Data layer" below.
- Whether a `variants` dimension exists (runtime modes, editions). Usually not.
- Whether pictures would help a reader: the screens a user sees, a diagram from the docs. They go on the box they show (a page component, a CLI), on a step (what the user sees at that step) or on a scenario. See "Images" below; a model without images is fine.
- Whether the user wants facts the model has no field for (deployment, ownership, data classification). Those go into the graph through the `rdf` hook, never as new `c4:` terms (step 2).

Keep within the size guidance in `features.md` (roughly 4 to 9 boxes per group). Group or merge rather than exceed it.

### Images

Optional `images` on nodes, edges, scenarios and steps (`data-model.md`, "Images"). Get them in this order, and stop at the first that works:

1. **Reuse what the repository has.** Screenshots and diagrams in the README, `docs/`, design folders or a website folder. Copy the ones that show a part of the model into `communications/architecture-explorer/img/` (or link a stable `https://raw.githubusercontent.com/…` URL), with a `credit` that says where each came from.
2. **Capture screenshots, only if the app runs locally and the user agrees.** Ask first: running someone's app can start services, write data or call paid APIs. Use demo or seed data, never a real account. Capture with headless Chrome the way `scripts/screenshot.mjs` does (`chrome --headless=new --screenshot=img/<screen>.png --window-size=1440,900 <url>`), one screen per image, about 1440 px wide, into `communications/architecture-explorer/img/`. `kind: 'screenshot'`; the caption says which version and data it shows.
3. **Otherwise draw illustrative wireframes**: simple hand-made SVGs from the page's code (its headings, fields and buttons), with `illustrative: true`, `kind: 'illustration'`, a caption that says "illustrative wireframe, not a screenshot", and a visible label inside the picture. Never present a mock-up as a screenshot, and never make one look like real data.

Always: never capture or embed secrets, tokens, personal data or real user content; blur or crop them out, or leave the screen out. Write `alt` text that says what the image shows that matters here ("the review queue: three tasks, Reject disabled until a comment is typed"), not "screenshot of the page". Keep files small (PNG or SVG, under about 500 KB); the build copies `img/` next to the page, or `--embed-images` puts them inside it.

### Data layer

Optional `schemas`, `entities` and `relations`, plus `reads` / `writes` on steps and edges (`data-model.md`, "Data: schemas, entities, relations"). They give the page a Data tab: the tables, JSON payloads and files, object-store keys, queue messages, ontology classes and JSON-LD terms, drawn as cards whose lines join specific fields, each placed in the store or container it lives in and linked to the steps that use it. Add them when the data is part of what the reader must understand: the tables carry the domain rules, identifiers cross stores (an object key in a column, an id in a job or an export file), the project publishes a file format, an API others consume, an ontology or a JSON-LD context. Leave them out when the data is incidental; the brief's "Data model" section and the user's answers (explore-project, questions) say which schemas matter.

1. **Find the definitions.** The brief lists them with paths: migrations or DDL, ORM models, Prisma, JSON Schema and OpenAPI files, Pydantic / Zod / TypeScript types, GraphQL SDL, protobuf / Avro, `.ttl` / `.owl` / SHACL files and JSON-LD contexts, plus the formats that exist only in code: object keys built in an f-string, job arguments, the dict a serialiser returns.
2. **Import what has a schema file.** Run `node "${CLAUDE_PLUGIN_ROOT}/skills/architecture-explorer/scripts/import-schema.mjs" --help` for the formats it reads and its options; give it one or more files and it prints a MODEL fragment (`schemas`, `entities`, `relations`) to merge into `model.js`. Write by hand what has no file (buckets, queue messages, plain-dict payloads), from the code that builds them, with `path` and `line` on each entity and field. Follow "Modelling each kind of source" in `data-model.md`.
3. **Tie it to the map.** `in` on every schema (the store, container or component it lives in), `code` on entities (the ORM model, the serialiser, the job that writes the file, a message's producer and consumer), `states` on a status column whose values are a lifecycle's states, soft `ref`s for identifiers that cross stores, `maps` between a table and its ontology class or a JSON key and its property.
4. **Link the flows.** For every scenario step that touches data, add `reads` / `writes` with exactly the entities and fields its SQL statement, S3 call, enqueue or serialiser uses: read the statement, not the step label (`data-model.md`, "`reads` and `writes`"). Add them to a few edges for relationships no scenario shows (login reads `users`).
5. **Keep it readable and safe.** One schema per store or format; internal tables (migration bookkeeping, sessions, caches) only if the user wants them; sensitive columns (password hashes, tokens, personal data) as the user decided: keep the column with its type and say what it holds, or leave it out. Only types, constraints and allowed values go in the model, never sample values or real data.

### 2. Write the model

Default output directory: `communications/architecture-explorer/` in the target project, unless the user names another location.

Write the model to `communications/architecture-explorer/model.js`. The file contains exactly `window.MODEL = { ... };` following `data-model.md`. Do not copy `placeholder: true` from the template. Start without `at` positions; automatic layout is the baseline.

The model must export RDF that conforms to the ontology (`c4.ttl`) and passes its SHACL shapes (`c4-shapes.ttl`). In practice: use the types for what they mean in C4 (`data-model.md`, Types), keep components inside containers or data stores and containers inside a software system (the validator warns otherwise), and do not set `rdf.vocab`. Extension terms go through the `rdf` hook (an `rdf` object on a node, edge or scenario) in a namespace of your own declared in `rdf.prefixes`; never add or invent `c4:` or `c4v:` terms. If the user wants a whole new vocabulary, follow `${CLAUDE_PLUGIN_ROOT}/ontology/EXTENDING.md` and write its ontology and shapes files too.

### 3. Build

Run from the root of the target project (the paths below are relative to it):

```bash
node "${CLAUDE_PLUGIN_ROOT}/skills/architecture-explorer/scripts/build-explorer.mjs" \
  communications/architecture-explorer/model.js \
  communications/architecture-explorer/index.html --root .
```

This copies the template, replaces the block between `/* BEGIN MODEL */` and `/* END MODEL */`, validates the result, checks every `path` and `line` against the repository (`--root`), prints a LAYOUT report, and writes `architecture.jsonld` and `architecture.ttl` next to the page (plus `architecture.rete` when the `rete` CLI or the `rete-graph` npm package is available; otherwise it says so in one line, which is fine).

Then work the output until it is clean:

- Fix every `ERROR`. Reconsider every `WARNING` (text that does not fit a box or an arrow, missing descriptions, a path that is a directory without a trailing `/`).
- Read the `LAYOUT` lines (they describe the default right-angled arrow style; `view.edges: 'straight'` in the model switches the default, see `features.md` "Arrow styles"). `BEHIND` must be fixed and `OVERLAP` should be: both mean a group is too crowded for its gutters. For `cross` (and `bend` in the straight style), decide whether a different grid would remove them; if so add `at: [col, row]` to every node of that group, putting the two ends in neighbouring cells, and rebuild. Some crossings around a shared hub are expected.

Images: relative `src` paths must exist next to `model.js`; the build reports a missing one as an error and copies them next to the page (`IMAGES` line). For a page that has to travel as one file (an attachment, a chat upload), add `--embed-images`: the images go into the page as data URIs.

Keep `model.js` next to `index.html` as the editable source for later updates. Commit it with the code: its git history is what the `architecture-history` skill turns into versions, and a page rebuilt with `--history communications/architecture-history/history.json` gets a history bar with a version list and a compare mode (`features.md`, "Versions and compare mode"). When `communications/architecture-history/history.json` already exists, rebuild with it, after re-running `arch-history.mjs timeline` so the history includes the latest model.

Without Node: copy the template to `index.html` and replace the text between the two markers with the model by hand. Edit nothing outside the markers. Then open the page; model errors are listed on screen.

### 4. Verify

- [ ] The build ends with `OK` and 0 errors, with no placeholder warning and no `BEHIND` line.
- [ ] `PATHS` line present (you passed `--root`), so every `path` exists and every `line` is inside its file. Spot-check that a few `line` values point at the named symbol.
- [ ] Each scenario's steps follow the real call order in the code, and its use-case fields (actor, goal, trigger, preconditions, outcome) are backed by code or docs you read.
- [ ] Data layer, if there is one: every schema has `in`; every entity and field `line` points at its definition (the build's `PATHS` check covers nodes, so spot-check these by hand); for three steps, the `reads` / `writes` match the statement the code runs.
- [ ] `architecture.jsonld` and `architecture.ttl` exist next to `index.html`.
- [ ] The RDF graph recreates the page. Run, before declaring the work done:

  ```bash
  node "${CLAUDE_PLUGIN_ROOT}/skills/architecture-explorer/scripts/check-roundtrip.mjs" communications/architecture-explorer/model.js
  ```

  It must end with `OK round trip complete`. It converts the model to N-Triples, Turtle and JSON-LD and back, rebuilds the page from the graph alone, and (with Chrome or Edge) compares screenshots of both pages. Turtle and JSON-LD need the `rete-graph` npm package to parse; without it they are reported as `SKIP`, which is acceptable, the N-Triples round trip is not. `NORMAL` lines list harmless normalisations (a string `tech` becomes a list), not failures.
- [ ] The graph passes the SHACL shapes, when a SHACL engine is at hand: `pyshacl -s "${CLAUDE_PLUGIN_ROOT}/ontology/c4-shapes.ttl" -df turtle communications/architecture-explorer/architecture.ttl` (or `rete-graph`'s `shacl()`, see `rdf-graph.md`). Without one, a build with no warnings about component or container placement is the best available check; say that you could not run the shapes.
- [ ] Every image has meaningful `alt` text, mock-ups say `illustrative: true` and say so in their caption, and no image shows secrets or personal data.
- [ ] Look at the page. Take screenshots of the states that matter and read them:

  ```bash
  node "${CLAUDE_PLUGIN_ROOT}/skills/architecture-explorer/scripts/screenshot.mjs" \
    communications/architecture-explorer/index.html communications/architecture-explorer/screenshots \
    "level=2" "open=<container-id>&zoom=<container-id>" "open=<lifecycle-id>&zoom=<lifecycle-id>" \
    "view=dynamic&scenario=<scenario-id>&style=seq&at=3" "view=pins" \
    "level=2&seq=<container-id>:<scenario-id>&zoom=<container-id>" "level=2&flows=<scenario-id>,<scenario-id>" \
    "sel=<id of a box with images>" "view=data"
  ```

  The last one is the Data tab, for a model with a data layer (features.md describes its other URL states).

  The last state draws the scenario inside the container on the map. Check that its lifelines are that container's components; if they are not, the scenario's steps name the container instead of its parts.

  The script prints `READY` when the page booted (or the model errors if it did not) and one `SHOT` line per PNG. It finds Chrome or Edge on its own. If it cannot, pass the full path: on Windows `--browser "C:\Program Files\Google\Chrome\Application\chrome.exe"` or `--browser "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"`; on macOS `--browser "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"`. Bare `chrome` or `msedge` is usually not on `PATH` on Windows.

  Any state is addressable through the URL hash (`features.md`, "URL state"), so the same strings work in a browser: `index.html#open=api&zoom=api`.
- [ ] In the screenshots: no label sitting on a box, no arrow through a box, the opened container readable, the lifecycle showing its initial state first.
- [ ] If the user wants the graph export checked: open the page, `export ▾` → JSON-LD and Turtle download files; → rete graph downloads a `.rete` file when online and shows an explanatory message when offline.

Delete the `screenshots` folder afterwards unless the user wants it. If you could not look at the page in a browser, say so.

### 5. Report

Tell the user where the files are (`index.html`, `model.js`, `img/` if there are images, `architecture.jsonld`, `architecture.ttl`, and `architecture.rete` if it was built), where each image came from (reused, captured, or drawn as an illustrative wireframe), how to open the page (double-click; no server needed), what the model covers (counts per level, lifecycles, scenarios and which have use-case fields, schemas and entities with the steps that read or write them), the round-trip and SHACL results, and what was left out or could not be confirmed.

### Mermaid

The map also exists as Mermaid text, which GitHub, GitLab, most wikis and many doc sites draw from a ```` ```mermaid ```` block. Offer it when the architecture has to live where the page cannot: the repository's README or `docs/`, a pull request description that changes the architecture (the diagram of the containers it touches), an issue, a wiki page, a design doc. It is one view of the map (a level, or some boxes opened), with the arrows lifted and merged as the map draws them, so pick the view that tells the story: level 2 for a README, the one container opened for a pull request.

```bash
node "${CLAUDE_PLUGIN_ROOT}/skills/architecture-explorer/scripts/model-to-mermaid.mjs" communications/architecture-explorer/model.js --level 2
node "${CLAUDE_PLUGIN_ROOT}/skills/architecture-explorer/scripts/model-to-mermaid.mjs" communications/architecture-explorer/model.js --open api --syntax c4 --out api.mmd
node "${CLAUDE_PLUGIN_ROOT}/skills/architecture-explorer/scripts/model-to-mermaid.mjs" communications/architecture-explorer/model.js --all --out docs/architecture.md
```

`--all` writes one Markdown file: the context, the containers, and what is inside each container, each in a mermaid block under a heading. `--syntax flowchart` (default) draws open boxes as nested subgraphs in the explorer's colours and renders everywhere Mermaid does; `--syntax c4` uses Mermaid's C4 diagrams (C4Context, C4Container, C4Component) with technology and descriptions, but Mermaid's C4 layout is basic, so prefer the flowchart for anything with more than a dozen boxes. The input can also be a page or an RDF graph. Paste the text as it is: its `%% c4-explorer` comment lines record the view and the ids, so a reader can paste an edited version into the page's Mermaid panel (`G`, `features.md` "Mermaid") and apply it back to the model. The text is generated, so regenerate it after the model changes rather than editing two copies. `check-mermaid.mjs` (no arguments: the template and the example) checks the export, and with Chrome or Edge draws every diagram with mermaid.js; run it after changing the template's `mermaid` script.

## Rules

- Only the MODEL block changes. If the user asks for a behaviour or style change, see "Extending and switching off" in `features.md`, make the smallest edit, and mention it.
- The page needs no network. Images given as `https` URLs load from the web; relative ones from next to the page. Three other things reach out, all optional: the web-font links in `<head>` (remove the three `<link>` lines for a network-silent page), the `.rete` export, which fetches its builder only when the reader clicks it, and the Mermaid panel's preview, which fetches mermaid.js the first time the panel opens (the text and its downloads work without it).
- Updating an existing explorer: edit `model.js` and rebuild, so template improvements are picked up. If only `index.html` exists, edit its MODEL block in place.
- Readers can edit the model in the page itself (`✎ edit`) and download it as `model.js` or as the whole page. If the user hands you such a file, it is the source: rebuild from it, then check its paths and lines against the code as usual, since the page cannot.
- If the user hands you only a graph (`architecture.ttl`, `.jsonld`, `.nt` or `.rete`), recreate the page from it: `build-explorer.mjs architecture.ttl index.html`, or `model-from-rdf.mjs architecture.ttl model.js` to get an editable model first (`rdf-graph.md`, "Recreating the diagrams from the graph").
