---
type: llm
weight: 3
---

Grade the final answer against the C4 model as Simon Brown defines it (the plugin's `skills/architecture-explorer/references/c4-semantics.md`: a container is one runtime boundary, an application or a data store; a data store is the schema, bucket, queue or topic, never the server or broker; infrastructure goes in deployment diagrams; ownership, not hosting, decides between a software system and a container; groupings are not levels).

The answer passes only if all of these hold:
1. The queue `order-events` is a data store (a container that holds data) with runtime "queue". The exchange may be folded into it or noted alongside it, but it is not modelled as an application.
2. RabbitMQ itself (the broker, the cluster) is NOT a container or data store on the container diagram: it is infrastructure, a deployment node (or not modelled on the container diagram).
3. The Orders API and the Shipping Worker are containers with runtime "process".
4. No arrow-carrying element is called "RabbitMQ container" or "message broker container".
Fail the answer if it makes RabbitMQ (the broker) a container or a software system of its own.
