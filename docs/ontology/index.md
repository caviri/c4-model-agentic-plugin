---
description: The C4 architecture ontology behind the explorer's RDF graph - core, data and view modules, use cases, states, schemas and fields, SHACL shapes, downloads and extension.
---

--8<-- "ontology/README.md"

## Data module (c4d:)

The data section above is [`c4-data.ttl`](c4-data.ttl) (prefix `c4d:`, namespace
`https://caviri.github.io/c4-model-agentic-plugin/ontology/c4-data#`). Every class and property is listed in the
[data term reference](c4-data.md); its shapes are the data module section of [`c4-shapes.ttl`](c4-shapes.ttl), and its
mappings to CSVW, SHACL, OWL / RDFS and DCAT are in [`alignments.ttl`](alignments.ttl). [Schemas and data](../data.md)
shows the explorer's Data view that the module describes, and how a model's data layer is written or imported.

## History module (c4h:)

A third module describes an architecture **over time**: [`c4-history.ttl`](c4-history.ttl) (prefix `c4h:`,
namespace `https://caviri.github.io/c4-model-agentic-plugin/ontology/c4-history#`), with its SHACL shapes in
[`c4-history-shapes.ttl`](c4-history-shapes.ttl). Each version of a model is a named graph in the core and view terms;
`c4h:` and PROV-O say which commit, merge, release or pull request produced it and who it is attributed to, and RDF 1.2
reifiers describe every triple added or removed between two versions. The terms are listed in the
[history term reference](c4-history.md); [History and diffs](../history.md) shows how the `architecture-history`
skill builds such datasets from git.

## User stories module (c4us:)

[`c4-stories.ttl`](c4-stories.ttl) (prefix `c4us:`, namespace
`https://caviri.github.io/c4-model-agentic-plugin/ontology/c4-stories#`) describes what the
[user-stories skill](../stories.md) tells about a system: stories, the personas they are told for, the part of a
scenario each covers, acceptance criteria and the code behind them, the screens seen at a step and their views, and,
only when asked for, readers' notes on those screens. Its graphs use the architecture graph's base, so the two load
together. Every term is in the [user stories term reference](c4-stories.md); graphs are checked with
[`c4-stories-shapes.ttl`](c4-stories-shapes.ttl); the mapping, the IRIs and tested queries are in
[The stories as an RDF graph](../reference/stories-graph.md).

---

!!! info "Source"
    This page is [`ontology/README.md`](https://github.com/caviri/c4-model-agentic-plugin/blob/main/ontology/README.md) in the repository. Every term is documented in the [core term reference](c4.md), the [data term reference](c4-data.md), the [view term reference](c4-view.md), the [history term reference](c4-history.md) and the [user stories term reference](c4-stories.md), generated from the Turtle files. [Schemas and data](../data.md) shows the data module at work in the explorer.
