---
name: broker-is-not-a-store
tags: [classify, data-store]
runs: 3
max_turns: 15
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill]
---

We are drawing a C4 container diagram of our order platform. The Orders API (a Spring Boot service) publishes an `OrderPlaced` event to a RabbitMQ exchange `orders`; the exchange routes it to the queue `order-events`, which the Shipping Worker (a Python process) consumes. RabbitMQ runs as a three-node cluster that the platform team operates for every product in the company. One team builds the Orders API and the Shipping Worker.

Using the C4 model as Simon Brown defines it, classify RabbitMQ, the exchange `orders`, the queue `order-events`, the Orders API and the Shipping Worker.

Answer with one table, a row per element, with these columns: element, C4 type (one of: person, software system, external system, sibling system, container, data store, component, code, deployment node, grouping, not modelled), runtime (for a container or data store: process, browser, function, mobile, desktop, script, schema, bucket, directory, queue, topic, keyspace or index; otherwise "-"), and the one fact that decides the type. Then at most five lines on anything you would ask the team.
