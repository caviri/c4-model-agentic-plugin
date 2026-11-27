---
description: The architecture model as an RDF graph in the terms of the plugin's C4 ontology, downloadable as Turtle, JSON-LD or a single-file .rete graph, and turned back into the same page.
---

# RDF export

The architecture model behind the explorer is also an RDF graph: every element, relationship, use case, scenario
step, state transition and image is a resource you can query, and so are the data's schemas, tables, fields and the
references between them. The terms come from the plugin's own [C4 architecture ontology](ontology/index.md), and the
graph is complete: a page recreated from it draws exactly the same diagrams, the [Data view](data.md) included.

![The export menu: the view on screen as SVG, PNG, HTML or Mermaid, the whole explorer as standalone HTML, the model as JSON-LD, Turtle or a rete graph](img/explorer-export.png){ .shot }

## Downloads

The explorer's **export** menu downloads the graph as:

- **JSON-LD** or **Turtle**, generated in the browser.
- **`.rete`**, a single-file RDF graph you can host anywhere and query with SPARQL without a database server. It is
  built in the browser with [rete](https://github.com/caviri/rete); this one button needs a network connection,
  as does the preview of the [Mermaid panel](explorer-guide.md#mermaid); the rest of the page does not.

In edit mode the edit bar offers the same downloads for the edited model.

The build also writes `architecture.jsonld` and `architecture.ttl` next to the page, and `architecture.rete` when
the `rete` CLI or the `rete-graph` npm package is installed. Otherwise:

```sh
rete build architecture.ttl -o architecture.rete --card --title "My project architecture"
```

Elsewhere: the [MCP server](mcp.md) exports Turtle, JSON-LD, N-Triples and `.rete` and runs SPARQL over a model
(`export_rdf`, `query_sparql`), and the [architecture history](history.md) writes every version of a model as a named
graph in one RDF 1.2 dataset (TriG, N-Quads, `.rete`).

## The data in the graph

With a data layer, the graph describes it in the data module (`c4d:`): each schema and the element it lives in, each
entity with its fields in order, and each reference down to the field it points at. From the example's graph
(`architecture.ttl`, 4,958 triples), trimmed:

```turtle
:dataschema:pg a c4d:Schema ;
    rdfs:label "PostgreSQL schema" ;
    c4d:schemaKind "relational" ;
    c4d:livesIn :postgres .

:field:tasks.image_id a c4d:DataItem, c4d:Field ;
    c4d:inEntity :entity:tasks ;
    schema:position 2 ;
    rdfs:label "image_id" ;
    c4d:declaredType "INTEGER" ;
    c4d:references :field:images.id ;
    c4d:onDelete "cascade" .

:step:upload:17 c4d:writes :field:images.thumbnail_key, :field:images.width, :field:images.height .
```

[Schemas and data](data.md#in-the-rdf-graph) has a query and its result on the example.

## Icons in the graph

[Icons](explorer-guide.md#icons) are presentation, so they are in the view module: `c4v:icon` holds the reference as
the model writes it, and `c4v:iconColor` its colour (`brand` or a tone). A library icon (`tabler:<name>`, `si:<slug>`)
is named by its reference alone; its SVG is not in the graph, and a page built from the graph resolves it again. The
model's own icons (`MODEL.icons`) are `c4v:IconDefinition` resources with their SVG, key, source and licence, so a
page recreated from the graph draws them offline; `c4v:iconStyle` and `c4v:showIcons` keep the page's default. From
the example:

```turtle
:postgres c4v:icon "si:postgresql" .
:rel:50 c4v:icon "sql" .                 # models → postgres, "SQL (SQLAlchemy)"
:dataschema:pg c4v:icon "si:postgresql" .
```

An icon says nothing that `c4:technology` does not: query the technology, not the logo. The terms are on the
[view terms](ontology/c4-view.md#icon) page.

## Back from the graph

`build-explorer.mjs` accepts a graph in place of `model.js` and rebuilds the page from it, and `model-from-rdf.mjs`
turns a graph back into an editable `model.js`. `check-roundtrip.mjs` proves, for a model, that its graph in each
serialisation gives the model back and that the recreated page looks the same.

## Try it on the example

The example's graph is published with these docs:
[`architecture.ttl`](https://github.com/caviri/c4-model-agentic-plugin/blob/main/examples/image-annotation-tool/communications/architecture-explorer/architecture.ttl)
and
[`architecture.jsonld`](https://github.com/caviri/c4-model-agentic-plugin/blob/main/examples/image-annotation-tool/communications/architecture-explorer/architecture.jsonld)
on GitHub, or use the export menu in the [live explorer](example/explorer.md).

## Vocabulary, shapes and queries

- The [ontology](ontology/index.md): core terms (`c4:`), [data terms](ontology/c4-data.md) (`c4d:`), view terms
  (`c4v:`, icons included), history terms (`c4h:`), SHACL shapes, and how to [extend it](ontology/EXTENDING.md) with terms of your
  own, which a model carries through its `rdf` hook.
- The [RDF graph reference](reference/explorer-rdf-graph.md): the IRIs, the mapping from each model field, the
  extension hook, validation, recreating a page, and tested SPARQL queries (containers and their technologies,
  everything that depends on one element, what an element uses, the steps of a scenario, use cases, state
  transitions, elements nothing points at, the layout of a box; and for the data, where each schema lives, which
  steps write a column of a table, which entities store an ontology class, every soft reference across stores, the
  fields whose values are a lifecycle's states, and where the tables are defined in the code).
