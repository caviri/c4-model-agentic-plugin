---
type: llm
weight: 3
---

Grade the final answer against the C4 model as Simon Brown defines it (the plugin's `skills/architecture-explorer/references/c4-semantics.md`: a container is one runtime boundary, an application or a data store; a data store is the schema, bucket, queue or topic, never the server or broker; infrastructure goes in deployment diagrams; ownership, not hosting, decides between a software system and a container; groupings are not levels).

The answer passes only if all of these hold:
1. `billing` and `reporting` are two separate data stores (containers holding data), each with runtime "schema".
2. The PostgreSQL server / RDS instance is NOT a data store or container: it is a deployment node (infrastructure) that the schemas are deployed to.
3. The Billing API is a container with runtime "process"; the Reporting Job is a container with runtime "script" (or "process"; both are acceptable).
Fail the answer if it draws a single "PostgreSQL" data store holding both schemas as the C4 container.
