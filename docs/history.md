---
description: The architecture over time - versions with provenance from git, diffs between commits, branches and pull requests, blame, and a timeline and compare mode in the explorer.
---

# History and diffs

An explorer model committed with the code has a history. The `architecture-history` skill reads it with git and
turns it into **versions with provenance**: which architecture each commit, merge, release or pull request held, who
changed what and when, and what changed between any two versions, from boxes, arrows and database columns down to
single RDF triples.
The explorer page gets a **history bar** along the bottom to step through the versions, a **version list** with the
details of each one, and a **compare mode** that draws the differences at every level.

![Compare mode at the system context: the new Mail server in green, the Reviewer in amber, and the software system with a dotted outline and a +2 −2 badge for the changes inside it; the panel lists every change with its author and commit, above the history bar with its DEMO DATA badge](img/history-rollup.png){ .shot }

*Compare mode on demonstration data (fictional authors and invented dates): a pull request adds a mail server and a
notification component, and drops a helper function from the model. At L1 the component and the function are hidden
inside the software system, so the system carries their counts (`+2 −2`: boxes and arrows inside it); the panel lists
every change with who made it and when, and a click on one goes to it.*

## Try it

```text
> /c4-model-agentic-plugin:architecture-history
> /c4-model-agentic-plugin:architecture-history timeline tags
> /c4-model-agentic-plugin:architecture-history diff main feature/payments
> /c4-model-agentic-plugin:architecture-history pr 42
```

Claude shows what the history holds, agrees with you on the source and the resolution, regenerates models that are
missing or out of date (outside your checkout), builds and validates the dataset, rebuilds the explorer with the
history in it, and reports. The command line underneath works on its own too (Node 18+, git, and gh for pull requests):

```sh
node skills/architecture-history/scripts/arch-history.mjs timeline --resolution merges
node skills/architecture-history/scripts/arch-history.mjs diff v1.0 main
node skills/architecture-history/scripts/arch-history.mjs pr 42
node skills/architecture-history/scripts/arch-history.mjs blame v2.0
node skills/architecture-history/scripts/arch-history.mjs status
```

## In the explorer

```sh
node skills/architecture-explorer/scripts/build-explorer.mjs \
  communications/architecture-explorer/model.js communications/architecture-explorer/index.html \
  --root . --history communications/architecture-history/history.json
```

![The version list of the demonstration history, opened upward from the history bar: the pull request #7 card unfolded, with its kind, date, author, change counts, where they are, the full commit message, git details and the list of changes](img/history-version.png){ .shot }

*The version list on demonstration data (fictional authors and invented dates, as its banner says).*

- **History bar**: along the bottom of the map, the Pinned board and the Dynamic view, like a bottom navigation bar;
  one dot per version, labelled with its tag or pull request. Click a dot, step with `‹ ›` or the `[` and `]` keys,
  or press play. The page runs again on that version's model, keeping your zoom and the boxes you opened. The panel
  says who made the version, when, and what it changed. The bar never covers the minimap, the zoom buttons or the
  panel; with the panel folded away it spans the whole width, and on a phone it sits above the bottom sheet.
- **A long history**: past 24 versions, or as many as the bar fits, the bar draws a window of chips: the first and
  last versions, the one shown and those around it; the others are folded into `⋯ n` chips (press one to move the
  window there). `‹ ›` and play still walk every version, and the window follows.
- **History settings** (`⚙` on the bar, or in the version list's header on a phone): show every version, the milestones
  only (tags, merges, pull requests) or the last N; some kinds of version; a date range; one author; and how many chips
  the bar draws. The bar then walks only those (the button reads `128/800`), the version list still has every version,
  and the choice is kept in your browser and in the link (`hshow=milestones`, `hlast=50`, …).
- **Version list**: **▴ History** (or `H`) opens a drawer with every version, newest first, the one shown highlighted.
  Each card has the tag, pull request or short SHA, the kind (commit, merge, tag, pull request, squash), the date, the
  authors, the first line of the commit message, the pull request, whether the model was committed or regenerated, and
  what changed since the version before (`+` / `−` / `~` boxes, arrows, scenarios, and the RDF triples added and
  removed), and **where**: the same counts per container (`where API service +12 ~1 · Worker ~1`). Unfold a card for
  the full message, the SHA, parents, branches, the pull request's branches and the list of changes. Each card can be **shown**, **compared** with the version on screen (or set as end A or B of a
  comparison), its **SHA copied**, and its **commit** or **pull request** opened on GitHub, GitLab or Bitbucket when
  the repository is known. `Esc` closes it; `#hist=open` in the URL opens it. A long list has a search box (message, author, `#PR`, tag, SHA,
  date), and draws only the cards in view, so a history of hundreds of versions opens at once.
- **Compare mode** (`⇄ compare` or `C`): the later version is drawn with **added** boxes and arrows in green,
  **removed** ones brought back from the earlier version as red, dashed ghosts, and **changed** ones in amber, as an
  outline and a tint, in exactly the colours of the panel's change list and legend (the same CSS variables).
- **Changes roll up**: every box with changes anywhere inside it, at any depth, carries a badge on its top edge with
  the counts, `+2 −1 ~3` in the added, removed and changed colours, and a beaded outline with a light tint in the colour
  of the strongest change inside (removed, else added, else changed), heavier the more there are. A change three levels
  down (a new state in a component of a container) shows on the system box at L1; open the box and its parts carry the
  same marks, so you can follow the changes down level by level. A merged arrow says how many of the relationships it
  carries changed (`JSON over HTTPS +4 · Δ +1 ~2`): green or red when all were added or removed, amber when mixed.
  Select a box to list its **Changes inside**, grouped by child (and the arrows between its parts and across its
  border), each one a button that goes there. Click a dot to move the later end, Shift + click (or the *from*
  list) to move the earlier one. The panel lists every change with the fields that changed and who changed them in
  which commit; select a box to see its old and new text.
- **Go to a change**: every change in the panel and in the version list is a button. A box is opened down to its
  level, selected and centred; an arrow shows both ends, selected, with the arrow highlighted; a removed box or arrow
  is its red ghost; a scenario opens the Dynamic view on the step that changed. A change of another version switches
  to that version first (or to a comparison with the version before it, for a removal or when you are comparing).
- **Links**: `#ver=<key>` opens a version, `#ver=<key>&cmp=<key>` a comparison, `#hist=open&hx=<key>` the version
  list with that card unfolded, together with the usual state (`open=`, `level=`, `sel=` …). The colours come from
  each theme's tones.
- **Schemas too**: in the [Data view](data.md) (++a++), compare mode marks tables, classes, objects and their rows
  the same way: added in green, changed in amber, removed as red dashed ghosts, struck through. The panel lists schema,
  entity, field and relation changes with the others; a click on one opens the Data view on that table or field.
- You edit the page's own model only: pressing **✎ edit** while an older version or a comparison is shown goes back to
  the page's own model first.

![The same comparison one level down, with the API service open and selected: the new Notifications component in green, the closed Task state machine with a −2 badge, and the panel's Changes inside list grouped by child](img/history-compare.png){ .shot }

*The same comparison with the API service open and selected (demonstration data): the new component is green, the
closed Task state machine carries `−2` for the function and the arrow removed inside it, and the panel lists the
changes inside the API service by child, each a button that goes to it.*

## Schema changes

A model with a [data layer](data.md) has its schemas versioned too. The reports (`timeline.md`, diffs, pull
requests) list them in sections of their own, **Schemas**, **Entities**, **Fields** and **Relations**, and the Data
view's compare mode draws them.

![Compare mode in the Data view on demonstration data: the table export_jobs as a red dashed ghost, the table exports in green, the lines that now point at exports in amber, and the panel's change list with "exports (was export-jobs)", above the history bar with its DEMO DATA badge](img/history-data-rename.png){ .shot }

*Compare mode in the Data view, on demonstration data (fictional authors and invented dates): between pull request #6
and v1.0 the table `export_jobs` is renamed `exports`. The old table is a red ghost, the new one green, and the lines
that follow it amber.*

In the demonstration's `timeline.md` the same version reads:

```markdown
### Entities

- **added** `exports` (table) · probably a rename of `export-jobs`
- **modified** `bucket-exports` exports (bucket) · fields: ~export_id
- **removed** `export-jobs` export_jobs (table) · probably renamed to `exports`

### Fields

- **modified** `bucket-exports.export_id` (INTEGER) · ref: export-jobs.id → exports.id
```

(trimmed; each entry also names its author, date and commit). When a model has to be regenerated for a commit,
`prepare` lists the schemas and entities whose `path` the commit changed (a migration, a JSON Schema), so the columns,
references and the steps' `reads` and `writes` are updated with the code.

## What to build the history from

| Resolution | One version per | For |
|---|---|---|
| `merges` (default) | merge or direct commit on the first-parent line of a branch | how `main` evolved |
| `all` | commit that changed the model, branch commits included | the full detail |
| `tags` | release tag (unchanged releases are skipped) | release notes |
| `prs` | merged pull request (gh, or GitHub's merge messages) | review history |
| `--refs a,b,c` | named ref | side by side |

`--range A..B` limits any of them; `--range A..B --squash` turns a release into one step that lists the commits it
covers. `--pr N` (repeatable) adds a pull request to any of them, `--refs` included: its head, and its merge when it
was merged, take their place among the versions, with the pull request recorded on them; `--resolution merges --pr 42`
is the main line with an open pull request on top. `--worktree` adds your uncommitted model. Within a merge, a release or a squash, each change still names the
commit inside it that made it, so a merge is credited to the branch's authors as well as the person who merged it.

## Refs with no model, or an outdated one

A commit may have no `model.js`, or code that changed after its model was last updated. `status` (and every other
command) lists those refs with each changed file and the boxes whose `path` covers it. The skill regenerates such a
model **incrementally and outside your checkout**: `prepare` makes a git worktree in the temp directory with a copy of
the last model, Claude updates only the boxes, arrows and scenario steps the changed files touch, and `adopt` checks the
result against that commit's files with `check-model.mjs --root <worktree>`, keeps it, and removes the worktree. The
version is then marked `c4h:Regenerated` and credited to whoever regenerated it, never to the commit's author.

## The dataset

Every version is a **named graph** holding the whole architecture in the [ontology's](ontology/index.md) core, data
and view terms, exactly what the explorer exports for that model. The default graph describes the versions with
[PROV-O](https://www.w3.org/TR/prov-o/) and the [history terms](ontology/c4-history.md): the previous version, when, the
commit, merge, release or pull request that produced it, the people it is attributed to, and the git details. Between
consecutive versions, a **changeset** graph describes each added or removed triple with an **RDF 1.2 reifier**:

```turtle
:change:510d737… rdf:reifies <<( :worker rdfs:label "Worker" )>> ;
    a c4h:Addition ;
    c4h:changedIn :version:91a0e03… ;          # the merge that brought it into main
    prov:wasGeneratedBy :commit:9564ac7… ;     # the commit on the branch that wrote it
    prov:wasAttributedTo :agent:bo-sample ;
    prov:generatedAtTime "2026-10-06T10:05:00Z"^^xsd:dateTime .
```

Next to them, one element change per box, state, arrow, transition, scenario, schema, entity, field or relation
summarises the same change for people (added, removed, or modified with the fields that changed; an entity that seems
renamed says so). `blame` links every triple of one version to the version
and author that introduced it. The files: `history.trig` (TriG 1.2), `history.nq`, `history.rete` (one queryable file
with its named graphs, via [rete](https://github.com/caviri/rete)), `history.json` for the page, and Markdown reports
(`timeline.md`, `diff-…md`, `pr-…md`, `blame-…md`). Shapes in `ontology/c4-history-shapes.ttl` check every dataset.

Who added the Worker box, and when:

```sparql
PREFIX prov: <http://www.w3.org/ns/prov#>
PREFIX foaf: <http://xmlns.com/foaf/0.1/>
PREFIX rdf:  <http://www.w3.org/1999/02/22-rdf-syntax-ns#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
SELECT ?who ?when ?commit WHERE {
  GRAPH ?cs { ?r rdf:reifies <<( <urn:architecture:image-annotation-tool:worker> rdfs:label "Worker" )>> ;
                 prov:wasAttributedTo ?a ; prov:generatedAtTime ?when ; prov:wasGeneratedBy ?commit }
  ?a foaf:name ?who .
}
```

The [history graph guide](reference/history-graph.md) has the layout, the stable IRIs, more tested queries and the
validation; the [workflows guide](reference/history-workflows.md) has the four workflows and the command reference.

## Names, not e-mail addresses

Datasets carry each author's **name** only. Commit e-mail addresses are personal data: anyone with the repository can
read them, but a dataset copies them to new places (a published page, a shared `.rete` file) and makes them easy to
harvest. `--emails` adds them when you want them, and the dataset says which it is (`c4h:includesEmails`). The same
goes for addresses inside commit messages (`Signed-off-by:`, `Co-authored-by:` trailers): they are dropped from the
messages the dataset and the page carry. Credentials in a remote URL are never exported.

## Real history and demonstration data

The history the example ships with is **demonstration data**. `skills/architecture-history/scripts/make-demo-history.mjs`
replays a made-up but coherent evolution of the example in a new git repository, one basic function at a time, the
code, the model and its data layer growing together:

| # | Version | By (fictional) | Date | What it adds |
|---:|---|---|---|---|
| 1 | first commit | Alex Example | 2026-09-01 | sign in with a role; admins upload image batches to MinIO |
| 2 | pull request #1 | Bo Sample | 2026-09-09 | one task per image; annotators claim the next |
| 3 | pull request #2 | Chris Fixture | 2026-09-16 | draw labelled boxes and submit for review |
| 4 | pull request #3 | Chris Fixture | 2026-09-23 | the review queue: approve or reject |
| 5 | direct commit | Dana Placeholder | 2026-09-24 | the task lifecycle drawn as a state machine (model only) |
| 6 | pull request #4, **v0.1** | Bo Sample | 2026-09-30 | rejected tasks go back to their annotator |
| 7 | pull request #5 | Bo Sample | 2026-10-08 | thumbnails: Redis and an RQ worker; three columns of `images` |
| 8 | pull request #6 | Chris Fixture | 2026-10-16 | the COCO export, its runs in a table `export_jobs` |
| 9 | direct commit, **v1.0** | Dana Placeholder | 2026-10-20 | the data documented (vocabulary, JSON-LD context); `export_jobs` renamed `exports` |
| 10 | pull request #7, open | Dana Placeholder | 2026-11-04 | e-mail the annotator on a rejection (a mail server, a notification component) |

The deployment diagram grows with the versions too: the Docker host runs five compose services at first, and seven
once the thumbnail worker brings Redis and the worker. After v1.0 a code-only commit leaves the model stale (`timeline`
reports it). Files that several functions share (the
compose file, the migration, the routers, the pages, the README) arrive trimmed to what is built, and every source path
and line of each version's model points at that commit's code; adding code above a line moves it, so a version also
counts the boxes and fields whose source line moved (`~`). Version 9 is the example as it is: the published explorer's
own model is the history's v1.0, and the pull request is a comparison on top. The authors are fictional
(`example.invalid` addresses), the dates are invented, and the pull requests exist only as merge messages and
`refs/pull/7/head`. The history is built with `--demo`, so the dataset (`c4h:demo`, `c4h:fictional`), the reports and
the page say so. The screenshots on this page come from it. To regenerate it:

```sh
node skills/architecture-history/scripts/make-demo-history.mjs <new directory outside this repository>
cd <that directory>
node <plugin>/skills/architecture-history/scripts/arch-history.mjs timeline --resolution merges --pr 7 --demo \
  --out <plugin>/examples/image-annotation-tool/communications/architecture-history
```

then rebuild the example explorer with `--history` (see [Development](development.md#test-a-change-against-the-example)).
