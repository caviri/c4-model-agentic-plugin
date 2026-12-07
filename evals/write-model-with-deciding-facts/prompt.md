---
name: write-model-with-deciding-facts
tags: [model, deciding-facts]
runs: 3
max_turns: 30
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Skill, Write]
---

Write the C4 architecture explorer model for this system to `communications/architecture-explorer/model.js` (only the model file; do not build the page).

The Order Platform is built by the orders team. Customers use a React single-page application in their browser, which calls the Orders API (Spring Boot) over JSON/HTTPS. The Orders API stores orders in the `orders` schema of a PostgreSQL server and publishes `OrderPlaced` events to the RabbitMQ queue `order-events`; the Shipping Worker (a Python process) consumes that queue and calls the carrier DHL's REST API. The RabbitMQ cluster and the PostgreSQL server are run by the platform team for the whole company. Inside the Orders API, an `OrderController` (REST endpoints under `/api/orders`) uses an `OrderService`, which uses an `OrderRepository` (JPA).
