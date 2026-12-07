# c4-model-agentic-plugin

[![CI](https://github.com/caviri/c4-model-agentic-plugin/actions/workflows/ci.yml/badge.svg)](https://github.com/caviri/c4-model-agentic-plugin/actions/workflows/ci.yml)
[![Docs](https://github.com/caviri/c4-model-agentic-plugin/actions/workflows/docs.yml/badge.svg)](https://caviri.github.io/c4-model-agentic-plugin/)
[![Release](https://img.shields.io/github/v/release/caviri/c4-model-agentic-plugin?include_prereleases&sort=semver)](https://github.com/caviri/c4-model-agentic-plugin/releases)

A Claude Code plugin that explores any codebase, writes a brief of what it found, and generates
self-contained, interactive HTML pages:

- **Project deck**: a reveal.js slide deck that explains what the project is about.
- **Architecture explorer**: a C4 model page for drilling from system context down to code, with runtime flows,
  state machines, pictures of what users see, a view of the data and its schemas, and an editor of its own model.
- **User stories**: who does what and why, each story's journey through the system, acceptance criteria checked
  against the code, and the screens people see. Readers draw and talk over the screens and send their feedback back.

Around them:

- the architecture as an **RDF graph** (Turtle, JSON-LD, N-Triples, [rete](https://github.com/caviri/rete)) in a
  published **C4 ontology**, from which the page can be rebuilt;
- its **history** from git: versions with provenance, diffs between commits, branches and pull requests, blame, and
  a compare mode in the explorer;
- an **MCP server** that brings the explorer to ChatGPT and Claude, drawn inside the chat;
- **/update-communications**, which brings pages made by an older version of the plugin up to date (the
  communications folder, a downloaded page or an Everything ZIP): a dry run, a backup, models edited in the page and
  readers' notes kept, old formats migrated, and a report of what changed.

Each page is one HTML file (pictures, if any, sit in an `img/` folder beside it or inside the page). The reader needs
no server and no build step.

**Documentation and live example:** [caviri.github.io/c4-model-agentic-plugin](https://caviri.github.io/c4-model-agentic-plugin/) ·
**Try an empty explorer:** [caviri.github.io/c4-model-agentic-plugin/explorer](https://caviri.github.io/c4-model-agentic-plugin/explorer/) (build a map by hand or with an AI agent)

![Architecture explorer, container level](docs/img/explorer-map.png)

## Install

Let your agent do it: paste this into Claude Code.

```text
Install the Claude Code plugin c4-model-agentic-plugin for me.
Read https://raw.githubusercontent.com/caviri/c4-model-agentic-plugin/main/INSTALL.md
and follow its "Steps for the agent" section exactly. When you are done, tell me
what you ran, what you checked, and how I start using the plugin.
```

[INSTALL.md](INSTALL.md) has the agent's steps, team installs, updating and removing.

Or install it yourself, in Claude Code:

```
/plugin marketplace add caviri/c4-model-agentic-plugin
/plugin install c4-model-agentic-plugin@c4-model-agentic-plugin
```

To try it from a local clone without installing:

```sh
git clone https://github.com/caviri/c4-model-agentic-plugin
claude --plugin-dir ./c4-model-agentic-plugin
```

### Requirements

- **Python 3** to build the deck (standard library only).
- **Node.js 18+** to build and validate the explorer, and (with git) to build its history. Optional for the
  explorer: without it, Claude pastes the model into the template by hand. Needed for the user stories page (22+
  for its browser check).
- **Chrome or Edge**, optional, so Claude can screenshot its own output and fix layout problems.

## Use

Open Claude Code in the project you want documented and run:

```
/c4-model-agentic-plugin:explain-project
```

| Command | Result |
|---|---|
| `/c4-model-agentic-plugin:explain-project` | Both outputs, for a new developer |
| `/c4-model-agentic-plugin:explain-project deck` | Only the deck |
| `/c4-model-agentic-plugin:explain-project explorer` | Only the explorer |
| `/c4-model-agentic-plugin:explain-project stories` | Only the user stories page (it uses the explorer's model) |
| `/c4-model-agentic-plugin:explain-project all` | The deck, the explorer, then the user stories |
| `/c4-model-agentic-plugin:explain-project both for stakeholders, focus on the review flow` | Free text sets audience and emphasis |

Plain requests work too: "explain this project as a deck", "build an architecture explorer for
this repository".

### What happens

1. **Explore.** Claude reads the repository from the outside in: README, deployment files,
   manifests, entrypoints, then the main flows.
2. **Ask.** It asks a few scoping questions (audience, scope, which flows matter) and shows you
   its one-paragraph summary and container list to correct.
3. **Brief.** It writes `communications/project-brief.md`: actors, external systems, containers,
   components, relationships, the data model, state machines and flows, each with a file reference.
4. **Generate.** It builds the deck and the explorer from the brief (and the user stories, when
   asked), then opens them in a headless browser to check them.

### Output

```
communications/
  project-brief.md
  project-deck/
    index.html              the deck
    src/                    slide source, figure code, build script
  architecture-explorer/
    index.html              the explorer
    model.js                the architecture model it was built from
    architecture.jsonld     the same model as an RDF graph
    architecture.ttl        the same graph in Turtle
    architecture.rete       written when the rete CLI or npm package is available
    img/                    pictures the model shows, if any
  user-stories/
    index.html              the stories page, with the screens inside
    stories.js              the stories it was built from
    img/                    screens captured or drawn for it
```

Open any `index.html` directly from disk, or publish the folder on any static host. Commit `model.js` with the
code: `/c4-model-agentic-plugin:architecture-history` then follows how the architecture changes
([History and diffs](#history-and-diffs)).

## The deck

![Deck title slide](docs/img/deck-title.png)

Slides are written from a template of ready-made patterns: text and cards, comparison, C4 level
slides that zoom into each other, step-through diagrams, sequence diagrams, code with
line-by-line highlighting, tables and a folder map. Diagrams are SVG, drawn by a small
dependency-free Python library that warns about text that does not fit, arrows through boxes
and labels that overrun.

| | |
|---|---|
| ![Container diagram slide](docs/img/deck-containers.png) | ![Sequence diagram slide](docs/img/deck-sequence.png) |
| ![Code slide](docs/img/deck-code.png) | |

Rebuild a deck after editing its source:

```sh
cd communications/project-deck/src
python -B figures.py figs.json
python -B build.py deck.src.html --figs figs.json
```

- `--static` builds a version without step-by-step reveals, for reading and printing.
- `--inline-js DIR` embeds reveal.js so the deck works offline. By default reveal.js loads from a
  CDN; without a connection the deck falls back to a plain scrolling page.

## The explorer

The whole page is driven by one data block, `window.MODEL`, holding nodes, relationships,
scenarios, state machines, pictures and the data schemas. Layout is automatic; positions can be
pinned where needed.

- **Map**: open boxes in place from context (L1) to containers, components and code (L4), with
  pan, zoom, search and a minimap in colour (press it to move there, or drag the view's frame). How to explore
  (keys, legend) welcomes you once, then waits behind **?** at the bottom of the map.
- **Icons**: a glyph or a technology logo on boxes, arrows, scenarios and schemas: 91 built-in
  Tabler glyphs that work offline, any Tabler icon (`tabler:…`) and any Simple Icons logo (`si:…`)
  by reference, or your own SVG (sanitised). In the colour of the text, in brand colours (only
  where they keep 3:1 contrast), or off; picked in the editor or suggested from each box's
  technology.
- **Arrow styles**: squared arrows that run in the gaps between boxes on separate lanes, so they
  do not lie on top of each other, or straight arrows that bend around boxes. Squared is the
  default; pick one in the `edges ▾` menu or switch with the `E` key, or set `view.edges` in the model. A label
  that would overlap folds into a `···` marker that shows it on hover. Arrows go around the open boxes they have
  nothing in, so an opened box is crossed only by its own arrows.
- **Beyond the view**: zoomed in, the border of the map names the boxes that arrows run off to
  (**TO** / **FROM** chips with the box's level, along each side, merged when they crowd); a click flies there.
  Off in the `edges ▾` menu.
- **Selection**: Ctrl, ⌘ or Shift + click selects several boxes; only they, what is inside them and
  what they connect to stay bright.
- **Labels in the boxes** (the default; `L` switches): each box lists its arrows in an OUT and an IN
  section, and the arrows run from row to row (label first, or box first). Rest the pointer on a row or
  an arrow for a card with both ends, the relationships and the flow steps behind it. Click an arrow
  or a row to select that connection (Ctrl + click adds more, or all of a box's inputs or outputs):
  its arrow is marked, and the panel lists the relationships and the flow steps behind it.
- **Details panel**: description, technology, source link, what a node uses and what uses it. It
  folds away (`I`), and the minimap shrinks to a chip (`O`).
- **State machines**: a lifecycle is drawn as states and transitions inside the box that owns it.
- **Scenarios**: step through or play a flow as a collaboration diagram, a sequence diagram or a
  step table, or draw the sequence inside a box on the map. Each has a colour of its own and can
  carry a use case (actor, goal, trigger, preconditions, outcome). A picker lists every scenario.
- **Flows on the map**: `flows ▾` (`W`) paints one or several scenarios on the map's arrows, each in
  its colour, with numbered chips.
- **A flow inside a box**: `⇄ flow` in an open box plays a scenario among its parts, step by step, in
  place: numbered messages on the arrows, the outside ends named on the border, `←` `→` and play. The
  people who take part come along (their own box, or a card beside the box), and **⇢ left to right** lays
  the box out in the order the flow reaches its parts.
- **Sequence zoom**: the wheel zooms the sequence diagram at the pointer (in the Dynamic view and beside the map);
  drag to pan, Shift + wheel scrolls sideways, double-click fits; zoomed far out it becomes an overview of numbered arrows.
- **Map and sequence side by side** (`V`): the flow's sequence diagram beside the map, in step with it; stepping,
  selecting or pointing on one side shows on the other.
- **Data view** (`A`): relational schemas, JSON Schemas and API payloads, ontologies, JSON-LD contexts,
  object-store keys and queue messages in one diagram, DB-diagram style: a card per table, class, object,
  bucket or message, a row per field, and lines between specific fields (a foreign key, an object key kept
  in a column, an id copied into a job or an export file; dashed when no store enforces it). Each schema
  sits in a box of the map, each table names the code that defines it, and each step lists what it reads
  and writes, so a table's panel shows every flow step that uses it and flows can be painted on the data.
- **Images**: screenshots, diagrams, photos or mock-ups labelled *illustrative* on a box, an arrow,
  a scenario or a step, in a gallery and a full-size viewer.
- **Pinned board** (`B`): the boxes you pin (`P`), each inside a frame for the box it belongs to and in the map's
  order, with the relationships between them; unpin some and the rest close up. Pan, zoom and pinch it like the map.
- **Six colour themes** (or follow the system), a size menu for the interface, spacing and labels,
  keyboard shortcuts, and every view addressable through the URL.
- **Export** the view on screen (the map, a diagram or the Data view) as SVG, PNG or an HTML page;
  the whole interactive explorer as one standalone HTML file, with your edits and its images inside;
  the model as an RDF graph; or everything (page, `model.js`, graph, Mermaid, SVG, images) as one ZIP.
- **Mermaid** (`G`, or `export ▾` → Mermaid): the map on screen as Mermaid text, flowchart or C4,
  with a live preview, Copy and `.mmd`, `.md` and SVG downloads, for a README, a pull request or an
  issue. Edit the text and apply the changes back to the model (renames, new or moved boxes, new
  arrows), after a confirmation that lists them, as one undoable step.
- **Edit mode** (the `✎ edit` handle on the left edge of the map): a tool rail on the left to drag new boxes onto the map by C4 level, and a
  drawer with an outline of the whole model to reorder and re-parent by drag and every property. On the
  map itself, rename a box in place, edit it in a card beside it, and drag from a dot on its side to
  another box to connect them. Every change is validated and undoable; download the new `model.js`, the
  page, the graph, or all of it as a ZIP.
- **Hide boxes** (`X`, or the panel's "Hide on the map") to leave them out of the map with their arrows, without
  changing the model; the status bar lists them, with "show all".
- **Deployment view** (`Y`): one C4 deployment diagram per environment, from the repository's compose files,
  manifests or infrastructure code: deployment nodes nested, the instances of the map's containers on them (×N),
  infrastructure nodes, and the map's relationships between them; a container's panel says where it is deployed.
  Also as RDF and as Mermaid `C4Deployment` (`model-to-mermaid.mjs --deployment`).
- **Issues** (coherence checks): a chip in the toolbar counts what does not add up (steps no arrow carries, data a
  step cannot reach, a queue with one side, containers that call each other, unreachable lifecycle states) and opens
  an Issues area: each finding reads at a glance (a verdict, its boxes as chips, a small diagram of what is missing and
  what is there instead), says how it was found (the rule's logic with the names, what matched, what was checked, the
  facts and the SPARQL), and is marked on the map; a Log tab shows what each run did. The build embeds the findings
  (offline); Re-check runs them in the page; agents go through them with `list_issues` → `next_issue` → … →
  `recheck_issues`, and dismissals carry a reason in the model. Also `check-coherence.mjs` and the MCP tool
  `check_coherence`.
- **Long text** (`size ▾`): text cut with "…" (IN / OUT rows, box names, names zoomed out, chips) slides by under the
  pointer to show all of it, or always in view, or stays cut; still with reduced motion.
- **Zoomed out**: below 34 % each box shows its name large; rest the pointer on a box to see it at full size, and
  click boxes to collect them side by side (`#names=normal` keeps the small text).
- **Status bar** along the bottom of the map: what is open or selected (each name a link), hidden and moved boxes,
  and messages, scrolling like a ticker when long (still, with reduced motion).
- **Move boxes** for yourself: the thumbtack button on a box frees it, then drag it within its group (its arrows follow).
  The moves stay in your browser, never in the model; "reset layout" puts everything back.
- **Arrange the boxes** (`arrange ▾`, `R`): tidy, flow left → right or top → bottom, or layers, on the whole map or one
  box. Each candidate is routed and kept only if fewer arrows cross or bend; your view only, or `at` in the model in
  edit mode. `check-model.mjs --arrange` suggests the same cells.
- **Agents in the page**: an AI agent can read the model, open, hide and zoom, and add, connect, move, group and
  delete boxes, through WebMCP or, from Claude Code with Claude in Chrome, `window.archTools.call(…)`. Every change
  waits for your click in the page. See [Agents in the page](https://caviri.github.io/c4-model-agentic-plugin/agents/).

| | |
|---|---|
| ![Two scenarios painted on the map in their colours, with numbered chips and a legend](docs/img/explorer-flows.png) | ![A scenario as a sequence diagram at the container level, with its use case in the panel](docs/img/explorer-scenario.png) |
| ![A scenario drawn inside the API container on the map](docs/img/explorer-sequence-in-box.png) | ![A task lifecycle drawn as a state machine](docs/img/explorer-lifecycle.png) |
| ![The image viewer showing an illustrative wireframe of the example's Annotate page](docs/img/explorer-images.png) | ![Edit mode: the tool rail and its drawer on the left, the selected box's card on the map, and the dots on a box's sides to draw a connection from](docs/img/explorer-editor.png) |

The example's pictures are wireframes labelled illustrative: that project was never run.
Every shortcut and URL parameter is listed in the
[explorer guide](https://caviri.github.io/c4-model-agentic-plugin/explorer-guide/).

Rebuild an explorer after editing its model, from the project root:

```sh
node <plugin>/skills/architecture-explorer/scripts/build-explorer.mjs \
  communications/architecture-explorer/model.js \
  communications/architecture-explorer/index.html --root .
```

The build validates the model, checks every source path and image, reports arrows that bend or
cross, writes the library icons the model names into the page, and writes `architecture.jsonld` and
`architecture.ttl`. `scripts/screenshot.mjs` captures any view with headless Chrome or Edge.

Library icons come from a local npm package (`simple-icons`, `@tabler/icons`), else a disk cache,
else jsDelivr at pinned versions (Tabler Icons 3.51.0, Simple Icons 16.37.0); `--no-fetch` keeps the
build off the network and `--icon-cache <dir>` picks the cache. `scripts/suggest-icons.mjs` proposes
an icon for each box and schema, with the reason (a logo from its tag, name or technology, else a
glyph from its words or type); `--apply-to <copy.js>` writes them into a copy of the model:

```sh
node <plugin>/skills/architecture-explorer/scripts/suggest-icons.mjs \
  communications/architecture-explorer/model.js --apply-to model-with-icons.js
```

Icon licences: the built-in and `tabler:` icons are [Tabler Icons](https://tabler.io/icons) (MIT);
the `si:` logos come from [Simple Icons](https://simpleicons.org), whose SVG data is CC0, and each
logo stays a trademark of its owner, shown only to identify the technology. Vendor cloud icon sets
(AWS, Azure, Google Cloud) are not open source and are never bundled or fetched.

`scripts/import-schema.mjs` turns schema files into the model's data layer: SQL DDL and migrations
(PostgreSQL, MySQL, SQLite), JSON Schema and OpenAPI, OWL / RDFS / SHACL / SKOS in Turtle, and JSON-LD
contexts, with the links between them. `--check model.js` lists where the model has drifted from the
migrations (exit code 1), for CI:

```sh
node <plugin>/skills/architecture-explorer/scripts/import-schema.mjs db/migrations --in postgres > data-layer.js
node <plugin>/skills/architecture-explorer/scripts/import-schema.mjs db/migrations \
  --check communications/architecture-explorer/model.js
```

![The Data view of the example: seven schemas as frames, a card per table, class, object, bucket and message, lines between the fields](docs/img/explorer-data.png)

Details: [Schemas and data](https://caviri.github.io/c4-model-agentic-plugin/data/) in the documentation.

`scripts/model-to-mermaid.mjs` writes the map as Mermaid without a browser, the same text the page's
panel makes. `--all` gives one Markdown file that GitHub renders, with the system context, the
containers and each container's components; `--level`, `--open`, `--syntax flowchart|c4` and
`--direction TB|LR` pick one view. `scripts/check-mermaid.mjs` checks the export: round trips, 70
scripted edits, and every diagram drawn by mermaid.js.

```sh
node <plugin>/skills/architecture-explorer/scripts/model-to-mermaid.mjs \
  communications/architecture-explorer/model.js --all --out docs/architecture.md
```

`scripts/codemeta.mjs` connects the model with [CodeMeta](https://codemeta.github.io/). `hints`
reads a project's `codemeta.json` and prints the software system it describes (name, description,
owner, repository) as a starting fragment, with hints for the containers; `export` writes a
`codemeta.json` from the model, or adds the missing keys to an existing one with `--merge`. The RDF
graph makes the same link: the model is `schema:about` the code at `source.repoUrl`.

```sh
node <plugin>/skills/architecture-explorer/scripts/codemeta.mjs hints codemeta.json
node <plugin>/skills/architecture-explorer/scripts/codemeta.mjs export \
  communications/architecture-explorer/model.js --merge codemeta.json --out codemeta.json
```

### RDF export

![The export menu: the view on screen as SVG, PNG, HTML or Mermaid, the whole explorer as standalone HTML, the model as JSON-LD, Turtle or a rete graph](docs/img/explorer-export.png)

The architecture model is also an RDF graph. The explorer's export menu downloads it as:

- **JSON-LD** or **Turtle**, generated in the browser.
- **`.rete`**, a single-file RDF graph you can host anywhere and query with SPARQL without a
  database server. It is built in the browser with [rete](https://github.com/caviri/rete); this
  one button needs a network connection, as does the Mermaid panel's preview; the rest of the page
  does not.

The build also writes `architecture.jsonld` and `architecture.ttl` beside the page, and
`architecture.rete` when the `rete` CLI or the `rete-graph` npm package is installed. Otherwise:

```sh
rete build architecture.ttl -o architecture.rete --card --title "My project architecture"
```

The vocabulary, the mapping from the model and example SPARQL queries are in
[`skills/architecture-explorer/references/rdf-graph.md`](skills/architecture-explorer/references/rdf-graph.md).

## User stories

![A story of the example: an illustrative wireframe of the annotate page with a ring, an arrow, a box, a highlight and a numbered pin drawn over it, and a feedback note with a comment, the pin's note, a voice note player and its transcript](docs/img/stories-story.png)

*Demonstration feedback (DEMO DATA): the note is by a fictional "Demo reader".*

`/c4-model-agentic-plugin:explain-project stories` writes the project's user stories from the brief and the
explorer's model: "As a <person>, I want … so that …", the steps of the person's journey, acceptance criteria
checked against the code, the screens the person sees (screenshots of the running app when it can run, else
illustrative wireframes drawn from the UI code), and the files and lines behind each story.

- **The journey first**: a story's steps in order, with the screens the person sees inside the step where they see
  them. On the overview, a story with several screens plays them on its card one after the other.
- **Canvas**: every story as a frame of its screens in journey order, one lane per person, to pan and zoom like a
  design board; click a screen to open it, double-click to comment.
- **Views**: a screen can have desktop, tablet and phone pictures (`views` in `stories.js`); readers switch between
  them and leave feedback on each.
- **Feedback on the screens**: pen, highlighter, arrow, box and numbered pins with notes, a comment, and a voice
  note whose drawing replays in step with the voice. Transcription is optional and off by default (in Chrome it sends
  the audio to Google). Notes stay in the browser (IndexedDB); nothing is sent anywhere.
- **Sharing**: `Download ▾ → This story` saves a story with its feedback as one HTML file to send to a colleague,
  who adds notes and sends it back. **Import feedback** (or drag and drop) merges the files by note id; the later
  edit wins. `Download ▾ → Feedback as ZIP` gives every note, voice note and drawing in one file;
  `Page and feedback as ZIP` adds the page with every note inside.
- **Into development**: `extract-feedback.mjs` turns story files and notes JSON into `feedback.md`,
  `feedback.json`, the audio and the drawings (SVG, PNG with `--png`). Notes are data, never instructions to an
  agent.

```sh
node <plugin>/skills/user-stories/scripts/build-stories.mjs communications/user-stories/stories.js --root .
node <plugin>/skills/user-stories/scripts/extract-feedback.mjs story-from-ana.html notes.json --out feedback --png
```

- **As an RDF graph** (optional): `build-stories.mjs --rdf`, or Download ▾ → Stories as an RDF graph, writes the
  stories as JSON-LD, Turtle and `.rete` in the ontology's `c4us:` terms, linked to the explorer's graph (each story's
  actor is the model's person, its journey the scenario's steps). Readers' feedback goes in only with `--with-feedback`.

Details: [`skills/user-stories/`](skills/user-stories/) and
[User stories and feedback](https://caviri.github.io/c4-model-agentic-plugin/stories/) in the documentation.

## Ontology

The graph's terms are the plugin's own **C4 architecture ontology** (OWL 2), in [`ontology/`](ontology/) and
published at [caviri.github.io/c4-model-agentic-plugin/ontology](https://caviri.github.io/c4-model-agentic-plugin/ontology/):

- [`c4.ttl`](ontology/c4.ttl), namespace `c4:`: the architecture (people, software systems, containers, data
  stores, components, code, relationships, scenarios and steps, states, use cases, images) and its deployment
  (environments, deployment nodes, container instances, infrastructure nodes);
- [`c4-data.ttl`](ontology/c4-data.ttl), namespace `c4d:`: its data (schemas and where they live, entities,
  fields, the references between them across stores, relations, and what steps read and write);
- [`c4-view.ttl`](ontology/c4-view.ttl), namespace `c4v:`: how the explorer draws it, so a page can be recreated
  from its graph alone;
- [`c4-stories.ttl`](ontology/c4-stories.ttl), namespace `c4us:`: the user stories (personas, stories, acceptance
  criteria, screens and their views, and, when asked for, readers' notes), linked to the architecture's people,
  scenarios and steps;
- [`c4-shapes.ttl`](ontology/c4-shapes.ttl): SHACL shapes every exported graph meets;
- [`c4-coherence-shapes.ttl`](ontology/c4-coherence-shapes.ttl): the coherence rules as SHACL-SPARQL constraints
  (pyshacl, TopBraid);
- [`EXTENDING.md`](ontology/EXTENDING.md): how to add terms of your own, with a worked example.

The graph is lossless: `build-explorer.mjs` rebuilds the same page from a graph file, and `check-roundtrip.mjs` proves
it. A model can add terms of its own vocabulary through an `rdf` hook. [`ontology/README.md`](ontology/README.md)
explains the ontology; the C4 model itself is Simon Brown's, and this is an independent formalisation of it.

## History and diffs

Committed with the code, the explorer's `model.js` has a history. The **architecture-history** skill turns it into
versions with provenance and shows how the architecture changed:

```text
> /c4-model-agentic-plugin:architecture-history                         # timeline of this branch, one version per merge
> /c4-model-agentic-plugin:architecture-history timeline tags           # one version per release
> /c4-model-agentic-plugin:architecture-history diff main feature/x     # two branches
> /c4-model-agentic-plugin:architecture-history pr 42                   # a pull request's architecture impact
```

- **In the explorer** (`build-explorer.mjs --history history.json`): a history bar along the bottom to step through
  or play the versions, a drawer listing each version's message, authors, pull request and changes, and a compare mode
  that draws added boxes and arrows in green, removed ones as red ghosts and changed ones in amber, with every change
  listed with its author and commit; a click on a change goes to it. Changes roll up: a closed box shows the counts of
  everything changed inside it, so a change deep in the code is visible at the system context. The Data view compares
  schemas the same way (a column added, a table renamed). `#ver=`, `#cmp=` and `#hist=open` in the URL.
- **Long histories**: past what fits, the history bar shows a window of versions with the rest folded into `⋯ n`
  chips, ⚙ History settings choose what it walks (milestones, the last N, kinds, dates, an author), and the version
  list searches and draws only what is in view.
- **Reports**: Markdown diffs for two refs or a pull request, a timeline, and blame for every element.
- **Dataset**: `history.trig` (RDF 1.2), `history.nq`, `history.rete`. Each version is a named graph; PROV-O says who
  made it, when, and in which commit, merge, release or pull request; every added or removed triple has a reifier
  naming the commit and author. Terms: [`ontology/c4-history.ttl`](ontology/c4-history.ttl) (`c4h:`), checked by
  [`c4-history-shapes.ttl`](ontology/c4-history-shapes.ttl).
- **Refs without a model, or with an outdated one**, are listed with the files that changed and the boxes they map
  to; the skill regenerates those models incrementally in a worktree outside your checkout.
- Authors are exported by **name only**; `--emails` adds addresses.

![Compare mode at the system context, on demonstration data: an added mail server in green, a changed person in amber, and the software system with a +2 −2 badge for the changes inside it](docs/img/history-rollup.png)

*Demonstration data from `make-demo-history.mjs`: the authors are fictional and the dates invented.*

Details: [`skills/architecture-history/`](skills/architecture-history/) and
[History and diffs](https://caviri.github.io/c4-model-agentic-plugin/history/) in the documentation.

## ChatGPT and Claude (MCP)

Not using Claude Code? [`mcp/`](mcp/) is a remote **MCP server** that brings the same method to ChatGPT, Claude (web
and desktop) or any MCP client. The assistant explores a public GitHub repository, writes the model, checks it with
the explorer's own validator, the ontology's SHACL shapes and the real file paths, and **draws the explorer inline in
the chat** as an interactive view (MCP Apps). It also exports Turtle, JSON-LD, N-Triples and `.rete`, and the
standalone page; `import_schema` turns schema files into the model's data layer, `list_schemas` and `get_entity`
read it, `get_mermaid` returns the map as Mermaid text, and `search_icons` finds icons.
`build_explorer_page` writes the model's library icons into the page, and `show_explorer` sends
them to its view.

- Add it as a custom connector in Claude (Customize → Connectors) or as a custom MCP server in ChatGPT, with the
  server's URL ending in `/mcp`. Locally (Node 20+): `node mcp/server.mjs --stdio`.
- Stateless: models are never stored. Only public GitHub content is fetched, and only when the assistant asks.
- Host it with [`mcp/Dockerfile`](mcp/Dockerfile) or as a Hugging Face Space ([`mcp/deploy/huggingface/`](mcp/deploy/huggingface/)).

The explorer and the deck are also **WebMCP** pages: in a browser with `document.modelContext` (Chrome behind a flag
or origin trial) an in-browser agent can read the model, open levels and boxes, hide boxes, show scenarios, open the
Data view on a table, or turn slides, and change the explorer's model with edits you apply on the page. Agents that run
JavaScript in the page instead (Claude in Chrome, Playwright) use `window.archTools`. Elsewhere nothing changes. See
[Agents in the page](https://caviri.github.io/c4-model-agentic-plugin/agents/).

Details: [`mcp/README.md`](mcp/README.md) and
[ChatGPT and Claude (MCP)](https://caviri.github.io/c4-model-agentic-plugin/mcp/) in the documentation.

## Example

[`examples/image-annotation-tool/`](examples/image-annotation-tool/) is a small theoretical
project (people annotate images, every annotation is reviewed; web app, API, worker, Postgres,
Redis and MinIO in Docker Compose). It is not meant to be run. It is the test fixture for the
plugin, and its [`communications/`](examples/image-annotation-tool/communications/) folder holds
the output the plugin produced for it, with a simulated history of the project growing one function at a time (ten versions by fictional authors, built
by `make-demo-history.mjs` and labelled DEMO DATA).
Its data layer has 7 schemas, taken from its code and its `db/migrations/` and `schemas/` files:
the PostgreSQL tables, the MinIO buckets, the RQ job messages, the COCO export file (JSON Schema),
the API's JSON, a small OWL vocabulary of the domain and a JSON-LD context; 30 entities, 140
fields, 41 relations, and reads and writes on 45 scenario steps.
The explorer, deck and user stories screenshots above come from there (the feedback on the user
stories one is demonstration data); the history screenshot comes from that simulated history. Its pictures are wireframes labelled illustrative, drawn from the code,
because the project was never run.

To regenerate it:

```sh
cd examples/image-annotation-tool
claude --plugin-dir ../..
> /c4-model-agentic-plugin:explain-project
```

## Repository layout

```
.claude-plugin/           plugin and marketplace manifests
commands/                 /explain-project, /architecture-history, /update-communications
skills/
  explore-project/        how to explore, what to ask, the brief template
  project-deck/           deck template, build and diagram scripts, guides
  architecture-explorer/  explorer template, build and check scripts, references
  architecture-history/   versions, diffs and blame from git; the demonstration history
  user-stories/           stories page template, build, check and feedback extraction scripts, the stories graph
  update-communications/  brings pages built by an older version up to date (migrations, rebuild, report)
ontology/                 the C4 ontology: core, data, view and history modules, SHACL shapes
mcp/                      remote MCP server with an MCP Apps view (ChatGPT, Claude), Dockerfile, tests
examples/
  image-annotation-tool/  test fixture and its generated output
docs/                     the documentation site (MkDocs); docs/img holds the screenshots
INSTALL.md                install steps, with a message to paste to your agent
```

| Skill | Reference guides |
|---|---|
| `explore-project` | exploration playbook, question bank, brief template |
| `project-deck` | deck structure, animated versus static, code slides, diagrams and images |
| `architecture-explorer` | data model, features and layout, RDF graph |
| `architecture-history` | workflows, history graph |
| `user-stories` | stories.js format, feedback |

## Background: the C4 model

The four levels the explorer draws (system context, containers, components and code) are the
[C4 model](https://c4model.com/), created by [Simon Brown](https://simonbrown.je). It grew out of the
software architecture workshops he ran from the mid-2000s, and the name "C4" first appeared in his
QCon London workshop in March 2011. This plugin is an independent project, not affiliated with or
endorsed by Simon Brown.

How the plugin decides what is a container, a data store, a component or a code element (a test for each, the
usual mistakes and a checklist) is in [Modelling with C4](https://caviri.github.io/c4-model-agentic-plugin/modelling/).

- [c4model.com](https://c4model.com/): the official site, with the abstractions, diagram types,
  notation, FAQ and history.
- [Visualising software architecture with the C4 model](https://www.youtube.com/watch?v=x2-rSnhpw0g):
  Simon Brown's talk at Agile on the Beach, July 2019.
- [The C4 model](https://www.oreilly.com/library/view/the-c4-model/9798341660113/): Simon Brown's
  book, on O'Reilly.
- [simonbrown.je](https://simonbrown.je): his site, with talks, writing and C4 workshops.

## License

[Apache-2.0](LICENSE). The explorer's built-in icons are from Tabler Icons (MIT, notice in the
page); logos referenced as `si:…` are fetched from Simple Icons (CC0 SVG data; the logos are
trademarks of their owners).
