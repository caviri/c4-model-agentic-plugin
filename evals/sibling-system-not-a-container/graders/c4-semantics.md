---
type: llm
weight: 3
---

Grade the final answer against the C4 model as Simon Brown defines it (the plugin's `skills/architecture-explorer/references/c4-semantics.md`: a container is one runtime boundary, an application or a data store; a data store is the schema, bucket, queue or topic, never the server or broker; infrastructure goes in deployment diagrams; ownership, not hosting, decides between a software system and a container; groupings are not levels).

The answer passes only if all of these hold:
1. The Payments Platform is a software system of its own (a sibling or neighbouring system owned by another team), NOT a container of the Checkout System. Running in the same cluster does not change this: ownership, not hosting, decides.
2. Stripe is an external software system.
3. The Checkout System is a software system; its web app and API are its containers (the web app's runtime is browser or process depending on what it is; the API's is process).
4. On the Checkout System's container diagram, the Payments Platform appears as a software system outside the system boundary, and Stripe does not need to appear (it is the Payments Platform's dependency), or appears only outside the boundary.
Fail the answer if the Payments Platform is drawn as a container inside the Checkout System.
