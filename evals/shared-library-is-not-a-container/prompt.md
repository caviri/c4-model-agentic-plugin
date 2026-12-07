---
name: shared-library-is-not-a-container
tags: [classify, grouping]
runs: 3
max_turns: 15
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill]
---

Our monorepo has three deployable services (`accounts-api`, `ledger-api`, `notifications-worker`), each with its own Dockerfile, and a shared Python package `common-auth` (token validation, role checks) that all three import. `common-auth` is published to our private PyPI and has its own version number and CI pipeline.

Using the C4 model as Simon Brown defines it, classify the three services and `common-auth`.

Answer with one table, a row per element, with these columns: element, C4 type (one of: person, software system, external system, sibling system, container, data store, component, code, deployment node, grouping, not modelled), runtime (for a container or data store: process, browser, function, mobile, desktop, script, schema, bucket, directory, queue, topic, keyspace or index; otherwise "-"), and the one fact that decides the type. Then at most five lines on anything you would ask the team.
