---
description: A small theoretical project and the explorer, deck and brief the plugin produced for it.
---

# Example: Image Annotation Tool

[`examples/image-annotation-tool/`](https://github.com/caviri/c4-model-agentic-plugin/tree/main/examples/image-annotation-tool)
is a small theoretical project, written to test the plugin. People draw labelled bounding boxes on images, a
reviewer approves or rejects every task, and approved annotations are exported as COCO JSON. It has a React web app
behind nginx, a FastAPI service, an RQ worker, PostgreSQL, Redis and MinIO, all in Docker Compose. It is not meant
to be run.

The plugin was run on it with `/c4-model-agentic-plugin:explain-project`, and the brief, the deck and the explorer
below are its output. The explorer's model was later extended to show newer features: use cases on two scenarios,
then three wireframes and a flow colour, then a data layer, then icons. So it has five committed versions; the published explorer
embeds that real history. The wireframes are drawn from the page components' code and labelled illustrative: the
project was never run, so there are no screenshots of it. For the data layer the project gained a `schemas/` folder
(a JSON Schema of its COCO export file, a small OWL vocabulary of its domain and a JSON-LD context for its task JSON)
next to its SQL migration. No service loads them; they give the Data view a JSON Schema, an ontology and a JSON-LD
context to draw.

<div class="grid cards" markdown>

-   :material-sitemap-outline: **[Architecture explorer](explorer.md)**

    ---

    ![Explorer at container level](../img/explorer-map.png)

    Open boxes from the system context down to code, step through four scenarios, paint them on the map, draw one
    inside a container, follow the task lifecycle, browse the data model, look at the wireframes, edit the model,
    compare its versions, download it as RDF.

-   :material-presentation: **[Project deck](deck.md)**

    ---

    ![Deck title slide](../img/deck-title.png)

    A reveal.js deck for a new developer: what the tool is for, its containers, the upload, annotate, review and
    export flows, and the code that implements them.

-   :material-file-document-outline: **[Project brief](brief.md)**

    ---

    The intermediate step: actors, containers, components, relationships, the task state machine and four flows,
    each with the file it came from.

-   :material-code-braces: **[Source on GitHub](https://github.com/caviri/c4-model-agentic-plugin/tree/main/examples/image-annotation-tool)**

    ---

    The example code (with `db/migrations/` and `schemas/` for the data), and its `communications/` folder holding
    the generated files: `model.js` and `img/` for the explorer, `src/` for the deck, `architecture-history/` for the
    model's versions.

</div>

## Things to try in the explorer

- Press ++2++ for the containers, then double-click **API service** to open it.
- In the open box, click **⇅ sequence**: the upload scenario is drawn inside the container, with its components as
  lifelines. Press **▶ play**, or click a message to see the code behind it.
- Open **Task lifecycle** inside the API service to see the statuses a task moves through, drawn as a state machine.
- Press ++d++ for the Dynamic tab, then **☰ all scenarios** to pick one of the four flows with a description of each.
  **Annotate + submit** and **Export approved tasks** also show their use case.
- Press ++w++ on the map and tick two flows: their steps are painted on the arrows, each in its colour.
- Press ++3++ and open the picture badge on **AnnotatePage** in the web app: an illustrative wireframe in the viewer.
- Press ++a++ for the [Data view](../data.md): seven schemas, from the PostgreSQL tables to the COCO export file and
  the domain ontology. Click the table **images** and scroll its panel to **Used in**; click the row
  **storage_key** to follow the object key into MinIO; press ++w++ and tick a flow to see what its steps read and
  write.
- Use the history bar along the bottom: **▴ History** (++h++) lists the five versions with their changes, and
  **⇄ compare** (++c++) draws what changed between two of them (in the Data view, the vocabulary, the JSON-LD context and the COCO JSON Schema arriving in
  the last one; the three earlier versions got their data layer regenerated from the code at each commit).
- Press **✎ edit**, drag a type from the sidebar's Add section onto the map, then undo it.
- Use **export** to download the diagram on screen, or the architecture as JSON-LD, Turtle or a `.rete` graph, in
  the terms of the [ontology](../ontology/index.md).
- Press ++g++ on the map for the [Mermaid panel](../explorer-guide.md#mermaid): the view on screen as Mermaid text with a
  live preview. Rename a box in the text, then **Apply to the model…**.

## Regenerate it

```sh
cd examples/image-annotation-tool
claude --plugin-dir ../..
> /c4-model-agentic-plugin:explain-project
```

The documentation copies the generated `index.html` files when it is built, so a regenerated example shows up here
on the next publish.
