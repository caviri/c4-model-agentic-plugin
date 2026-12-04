---
description: Explore this project and generate the explainer deck, the architecture explorer and the user stories page
argument-hint: "[deck | explorer | stories | both | all] [audience or focus]"
---

Document the project in the current working directory. Request: `$ARGUMENTS` (empty means `both`: the deck and the explorer, for a general audience).

1. Run the `explore-project` skill. Reuse `communications/project-brief.md` if it exists and still matches the code; otherwise explore, ask the user the scoping questions, and write it.
2. Show the user the brief's one-paragraph summary and the container list, and let them correct it before generating anything. Check the list against the container test in `${CLAUDE_PLUGIN_ROOT}/skills/architecture-explorer/references/modelling.md` first: each entry runs, or holds data, as a unit of its own (no libraries, folders or infrastructure).
3. Generate what was asked for:
   - `deck` → the `project-deck` skill
   - `explorer` → the `architecture-explorer` skill
   - `stories` → the `user-stories` skill. It needs the explorer's `communications/architecture-explorer/model.js` (people and scenarios): if there is none, build the explorer first, or at least write its model.
   - `both` or nothing → deck and explorer, deck first. They are independent once the brief exists, so they may be delegated to two subagents in parallel; give each the path to the brief.
   - `all` → deck and explorer as for `both`, then the stories once the explorer's model exists.
4. Report the output paths and what was verified (opened, built, checked) versus not.
5. Suggest next steps. When the explorer was generated: commit `communications/architecture-explorer/model.js` with the code, so its history can be followed; if it already has committed versions (`git log --oneline -- communications/architecture-explorer/model.js`), offer `/c4-model-agentic-plugin:architecture-history` for a timeline of the architecture and a compare mode in the explorer, `… diff A B` to compare two branches, or `… pr N` for a pull request's architecture impact. When the stories page was generated: readers can annotate its screens and send stories back, and the `user-stories` skill's "Feedback from readers" turns their notes into work.
