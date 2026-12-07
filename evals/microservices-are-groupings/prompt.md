---
name: microservices-are-groupings
tags: [classify, grouping]
runs: 3
max_turns: 15
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill]
---

One product team builds an online bookshop as three microservices: Catalogue (a Kotlin service with its own MongoDB database `catalogue`), Basket (a Node.js service with a Redis keyspace `baskets`) and Orders (a Java service with a PostgreSQL schema `orders`). A React app in the browser calls the three services. The team asks: "Is each microservice a C4 level between the system and the containers?"

Using the C4 model as Simon Brown defines it, answer the team's question and classify every element.

Answer with one table, a row per element, with these columns: element, C4 type (one of: person, software system, external system, sibling system, container, data store, component, code, deployment node, grouping, not modelled), runtime (for a container or data store: process, browser, function, mobile, desktop, script, schema, bucket, directory, queue, topic, keyspace or index; otherwise "-"), and the one fact that decides the type. Then at most five lines on anything you would ask the team.
