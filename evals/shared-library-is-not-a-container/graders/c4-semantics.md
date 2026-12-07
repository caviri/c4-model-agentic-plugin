---
type: llm
weight: 3
---

Grade the final answer against the C4 model as Simon Brown defines it (the plugin's `skills/architecture-explorer/references/c4-semantics.md`: a container is one runtime boundary, an application or a data store; a data store is the schema, bucket, queue or topic, never the server or broker; infrastructure goes in deployment diagrams; ownership, not hosting, decides between a software system and a container; groupings are not levels).

The answer passes only if all of these hold:
1. The three services are containers with runtime "process".
2. `common-auth` is NOT a container and NOT a software system: a library runs inside the process that imports it. Acceptable answers: a component inside each container that uses it, code, a grouping, or not modelled. Having its own version, repository or pipeline does not make it a container.
3. It does not draw arrows from the services to `common-auth` as if it were a separately running unit.
Fail the answer if `common-auth` is classified as a container.
