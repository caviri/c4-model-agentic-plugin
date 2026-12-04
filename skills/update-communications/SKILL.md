---
name: update-communications
description: Update the pages this plugin made (a project's communications/ folder - the architecture explorer, the user stories, the project deck, the architecture history - or a single downloaded page, or an explorer's Everything ZIP) to the plugin's current version - recovering sources the pages hold, migrating old model and stories formats, rebuilding with the current templates, keeping readers' notes and edits, and reporting what changed. Use when the user asks to update, upgrade, refresh or migrate old pages, an old explorer or story page, or communications built with an earlier version of the plugin.
---

# Update communications

Pages built by an older version of this plugin keep working, but they miss what came later: new features in the
explorer and the stories page, fixes, and format changes. This skill rebuilds them with the current templates without
losing what only the pages hold: the model as edited in the page, the history embedded in it, readers' notes on the
stories. All project content stays as it is, apart from format migrations, which are logged.

Files (`${CLAUDE_PLUGIN_ROOT}/skills/update-communications/`):

- `scripts/update-communications.mjs`: inventory, plan, backup, recover, migrate, rebuild, check and report. No packages;
  Node 18 or later. The deck needs Python (as `build.py` always does).
- `scripts/migrations.mjs`: the format migrations, in order, for `model.js` and `stories.js`.

## How pages say which version made them

Every builder stamps its page's `<head>`:

```html
<meta name="generator" content="c4-model-agentic-plugin 0.1.0">
<meta name="c4-page" content="explorer; format 1; template sha256:fec282c4eb62">
```

`kind` is `explorer`, `stories` or `deck`; `format` is the shape of the page's data blocks; the fingerprint is of the
template the page was built from (line endings normalised). A page without these lines was built before they existed,
that is before 0.1.0 was released. The stories page's data also carries `formatVersion`.

## Procedure

### 1. Find what to update

Ask what, if the user did not say: the project's `communications/` folder (or the project folder that holds it), one
downloaded page (an explorer page, a story page with notes), or an explorer's Everything ZIP. Work on the user's files
where they are; the script backs them up first.

### 2. Plan with a dry run

```bash
node "${CLAUDE_PLUGIN_ROOT}/skills/update-communications/scripts/update-communications.mjs" <path> --dry-run
```

It prints, per page: which version and template built it, which sources exist (`model.js`, `stories.js`,
`src/deck.src.html`, `history.json`), what it will recover, migrate and rebuild, and whether the page is already up to
date. Show the user that plan, and in particular:

- **CONFLICT** (explorer): the page's model differs from `model.js`, usually because someone edited the model in the page
  and saved it over `index.html`. Ask which one is right: `--prefer-page` takes the page's model into `model.js`,
  `--prefer-source` keeps `model.js`. Without either, `model.js` wins and the page's model is kept as
  `model.from-page.js`, so nothing is lost.
- **Reader notes** in a stories page: they are saved to `notes-from-page.json` and built back into the new page.
- **NO MODEL** for a single stories page: its journeys come from the explorer's model; pass `--model <model.js>`.
- **No deck source**: a deck page does not carry its source; without `src/deck.src.html` the deck stays as it is.
- **Source paths**: the project root is the folder that holds `communications/`, used for `check-model --root` and
  `build-stories --root` when the model's paths are found there; otherwise pass `--root`.

Ask the user before writing anything. Running the deck's `figures.py` and `build.py` runs the project's own figure
script, as the deck's build always does.

### 3. Update

```bash
node "${CLAUDE_PLUGIN_ROOT}/skills/update-communications/scripts/update-communications.mjs" <path> [--prefer-page | --prefer-source] [--root <dir>] [--model <model.js>]
```

- The old files go to `<communications>/.backup-<date>/` first (`--backup <dir>` elsewhere; next to a single page for
  a page). Tell the user where.
- A folder is updated in place; a single page is updated in place; a ZIP becomes `<name>-updated.zip` next to it.
- `--only explorer,stories,deck,history` limits it; `--force` rebuilds pages that are already current; `--json` gives
  the result to read programmatically.

It writes `update-report.md` (in the communications folder, or `<page>.update-report.md` next to a page, or
`<zip>-update-report.md`). Exit 1 means a page could not be rebuilt or a check failed: read the report.

### 4. Verify

- [ ] Read the report: every page "updated" or "up to date"; nothing "FAILED"; for stories, "Reader notes: N in the old
      page, N in the new one".
- [ ] The explorer's check-model lines show 0 errors (the build runs it). If `check-coherence.mjs` exists in this plugin,
      its findings are in the report too.
- [ ] Spot-check the pages in a browser, or with the skills' own checks:
      `node "${CLAUDE_PLUGIN_ROOT}/skills/architecture-explorer/scripts/screenshot.mjs" <index.html> <temporary folder>` and
      `node "${CLAUDE_PLUGIN_ROOT}/skills/user-stories/scripts/check-stories.mjs" <index.html> <temporary folder>`. Look
      at the screenshots.
- [ ] A conflict was decided by the user, or `model.from-page.js` is pointed out to them.

### 5. Report

Tell the user what was updated (before → after versions), where the backup and the report are, what was recovered or
migrated, and what could not be updated and why. Then offer what the new version brings: the report's "New since"
section lists the `CHANGELOG.md` sections between the old and the new version. Offer to turn on what fits the project
(for example arranging the boxes, the ⇄ flow inside a container, the stories as an RDF graph); do not change the model
or the stories for it without asking.

## Rules

- Never change a model's or stories' content beyond the logged migrations without asking. A migration that rewrites
  `model.js` writes it as JSON, so comments in it are lost: the report says so, and the backup has the original.
- Keep readers' notes. A stories page's notes are always carried over; edits kept only in a reader's browser (the
  explorer's edit mode, story notes never downloaded) are not in any file: ask readers to download the page or the
  model first.
- Do not commit the backup or the report unless the user asks; suggest adding `communications/.backup-*/` to
  `.gitignore`.

## Adding a migration

When a release renames, reshapes or removes a field in `references/data-model.md` (explorer) or
`references/stories-format.md` (user stories), add an entry to `scripts/migrations.mjs`: an `id`, `since` (the commit or
version), `what` (one line for the report), `test(obj)` that recognises the old shape and `apply(obj)` that rewrites it
in place. Never remove an entry. When the page's own blocks change shape, also raise `PAGE_FORMAT` in that builder
(`build-explorer.mjs`, `build-stories.mjs`, the deck's `build.py`).
