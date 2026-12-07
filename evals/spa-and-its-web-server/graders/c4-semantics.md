---
type: llm
weight: 3
---

Grade the final answer against the C4 model as Simon Brown defines it (the plugin's `skills/architecture-explorer/references/c4-semantics.md`: a container is one runtime boundary, an application or a data store; a data store is the schema, bucket, queue or topic, never the server or broker; infrastructure goes in deployment diagrams; ownership, not hosting, decides between a software system and a container; groupings are not levels).

The answer passes only if all of these hold:
1. The React single-page application is a container with runtime "browser" (it runs in the browser, not in nginx).
2. The React app and the code that serves it are NOT one box: an answer with a single container named like "React + nginx" or "Web frontend (React/nginx)" fails.
3. nginx is a web server: infrastructure (deployment node, or the technology of a "static content" / web application container that serves the files). Either is acceptable as long as point 1 and 2 hold.
4. The Portal API is a container with runtime "process".
Treat the static files as acceptable either as a data store with runtime "directory", as part of a serving container, or as not modelled.
