---
description: Coherence checks for architecture models - flows that no arrow carries, data a step cannot reach, a queue with one side, containers that call each other, lifecycles with unreachable states - as SPARQL rules over the model's RDF graph, run with rete-graph or any SHACL engine, with an Issues area in the explorer and tools for agents.
---

![The example with the Issues area open: the toolbar chip reads 5 warnings and 6 notes; the details panel lists the findings grouped by severity and rule, the first one current: the verdict "No arrow carries this step", the Flows tag, the chips Annotator → BoundingBoxCanvas and Annotate + submit · step 14, its sentence and a diagram with the missing arrow dashed in orange; a card at the map's top left shows the same finding; on the map the boxes of the findings are ringed with a severity badge, the step no arrow carries is a dashed line with a numbered chip, and the rest of the map is faded](img/explorer-issues.png){ .shot }

![A finding opened in the Issues area of the example, with its card on the map: the verdict "No arrow carries this step" in bold, the chips Annotator → BoundingBoxCanvas and Annotate + submit · step 14, a diagram with the two boxes and a dashed red arrow labelled "step 14 · no arrow", and in grey the arrow Annotator does have, to AnnotatePage; below, "How this was found" opened: the rule's logic with the names, what matched, and what was checked and not found](img/explorer-issues-explain.png){ .shot }

--8<-- "skills/architecture-explorer/references/coherence-rules.md"

---

**Where the details are.** The terms the rules read are in the [ontology](ontology/c4.md) (and the
[data terms](ontology/c4-data.md) for the data rules); the shapes file is
[`ontology/c4-coherence-shapes.ttl`](https://caviri.github.io/c4-model-agentic-plugin/ontology/c4-coherence-shapes.ttl).
What makes a model well formed in the first place is the [modelling guide](modelling.md) and its hints; the agent
tools are listed in the [agent tools reference](reference/explorer-agent-tools.md).

!!! info "Source"
    This page is [`skills/architecture-explorer/references/coherence-rules.md`](https://github.com/caviri/c4-model-agentic-plugin/blob/main/skills/architecture-explorer/references/coherence-rules.md), which the skill reads when it checks a model. Edit it there; the documentation includes it as is. The rules themselves are in the explorer template's `<script id="coherence">` block.
