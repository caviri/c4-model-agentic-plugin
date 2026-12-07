---
type: llm
weight: 3
---

Grade the final answer against the C4 model as Simon Brown defines it (the plugin's `skills/architecture-explorer/references/c4-semantics.md`: a container is one runtime boundary, an application or a data store; a data store is the schema, bucket, queue or topic, never the server or broker; infrastructure goes in deployment diagrams; ownership, not hosting, decides between a software system and a container; groupings are not levels).

The answer passes only if all of these hold:
1. It says no: C4 has no extra level for microservices. Because one team owns them all, the bookshop is one software system and each microservice is a grouping (a dashed boundary or a tag) around its containers. (An answer that says each microservice would become a software system only if different teams owned them is a plus, not required.)
2. Each service's API is a container with runtime "process"; each database is its own data store: `catalogue` (runtime keyspace or schema or similar for MongoDB), `baskets` (runtime keyspace), `orders` (runtime schema).
3. The React app is a container with runtime "browser".
4. No MongoDB, Redis or PostgreSQL server appears as a container: the stores are the database / keyspace / schema, not the server.
Fail the answer if microservices are introduced as a fourth C4 level or as containers that contain containers.
