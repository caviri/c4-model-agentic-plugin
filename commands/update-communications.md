---
description: Update pages made by an older version of this plugin (the communications folder, a downloaded page or an Everything ZIP) to the current version, keeping edits and readers' notes
argument-hint: "[communications folder | page.html | export.zip]"
---

Update the communication pages at `$ARGUMENTS` (empty means `communications/` in the current working directory) to the
current version of this plugin.

1. Run the `update-communications` skill. Find what to update: the `communications/` folder (or the project that holds
   it), a single downloaded page, or an explorer's Everything ZIP. If nothing was given and there is no
   `communications/` folder here, ask where the pages are.
2. Run its script with `--dry-run` and show the user the plan: which version built each page, what will be recovered
   (a model edited in the page, its embedded history, readers' notes), migrated and rebuilt, and anything that cannot be
   updated (a deck without its source, a stories page without the explorer's model). If the plan reports a CONFLICT
   between an explorer page and its `model.js`, ask which one is right.
3. Ask the user before writing. Then run it, with `--prefer-page` or `--prefer-source` as decided, and `--root` or
   `--model` if the plan asked for them. Old files are backed up first.
4. Read `update-report.md`. Check that nothing failed, that readers' notes were all kept, and that the explorer's checks
   show no errors; open or screenshot the updated pages (the skill's Verify step) and look at them.
5. Report what was updated (old → new version), where the backup and the report are, and what could not be updated.
   Then offer the new features listed in the report's "New since" section (from `CHANGELOG.md`), such as arranging the
   boxes, the ⇄ flow inside a container, labels in the boxes or the stories as an RDF graph, without changing the model
   or the stories unless the user agrees.
