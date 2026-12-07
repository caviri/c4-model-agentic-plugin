---
description: The guides the plugin's skills follow while they work, included here as they are.
---

# Reference

Each skill carries reference guides that Claude reads while it works. They are written for Claude, but they are
also the most complete description of what the plugin does and why, so they are included here unchanged.

| Skill | Guides |
|---|---|
| `architecture-explorer` | [C4 semantics and rules](explorer-c4-semantics.md) · [Modelling with C4](../modelling.md) · [Coherence checks](../coherence.md) · [Data model](explorer-data-model.md) · [Features and layout](explorer-features.md) · [RDF graph](explorer-rdf-graph.md) · [Agent tools](explorer-agent-tools.md) (generated from the tools) |
| `architecture-history` | [Workflows](history-workflows.md) · [History graph](history-graph.md) |
| `project-deck` | [Structure](deck-structure.md) · [Animated or static](deck-animations.md) · [Code slides](deck-code-slides.md) · [Diagrams and images](deck-diagrams.md) |
| `user-stories` | [stories.js format](stories-format.md) · [Feedback](stories-feedback.md) · [RDF graph](stories-graph.md) |
| `explore-project` | [Playbook](explore-playbook.md) · [Question bank](explore-questions.md) · [Brief template](explore-brief-template.md) |

The skills themselves (`SKILL.md`, templates and scripts) are in
[`skills/`](https://github.com/caviri/c4-model-agentic-plugin/tree/main/skills) on GitHub. The ontology's terms,
shapes and extension guide are under [Ontology](../ontology/index.md); the MCP server's tools, view and deployment are
in [`mcp/README.md`](https://github.com/caviri/c4-model-agentic-plugin/blob/main/mcp/README.md).
