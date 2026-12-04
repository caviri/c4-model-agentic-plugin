---
title: Home
description: A Claude Code plugin that explores any codebase and writes an interactive C4 architecture map, a slide deck that explains it, and a user stories page to collect feedback on.
---

<!-- The published home page is the hand-made landing page in docs/landing/; docs/hooks.py puts it in place of
     this page's output. This text only feeds the site search and the "Home" entry of the navigation. -->

# c4-model-agentic-plugin

A Claude Code plugin that explores any repository and writes self-contained HTML pages: an interactive C4
architecture map you can open from the system context down to the code, a reveal.js deck that explains the
project, and a page of user stories with the screens people see. Every box points to a file.

The map draws runtime flows in colour, state machines and pictures of what users see, edits its own model in the
browser, and gives any view as Mermaid text for a README ([Architecture explorer](explorer-guide.md)). Its Data view draws the schemas (SQL tables, JSON Schemas, ontologies,
JSON-LD contexts, object stores, queues) joined field to field and linked to the flow steps that use them
([Schemas and data](data.md)). The architecture is also an RDF graph in a published
[C4 ontology](ontology/index.md) ([RDF export](rdf.md)); its git history becomes versions you can compare
([History and diffs](history.md)); and an MCP server brings the explorer to ChatGPT and Claude
([ChatGPT and Claude](mcp.md)). On the user stories page readers draw and talk over the screens, send stories to
each other as single files, and the feedback becomes Markdown, JSON, audio and drawings for development
([User stories and feedback](stories.md)).

Start with [Getting started](getting-started.md), see [How it works](how-it-works.md), or open the
[live example](example/index.md).
