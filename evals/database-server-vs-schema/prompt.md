---
name: database-server-vs-schema
tags: [classify, data-store]
runs: 3
max_turns: 15
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill]
---

One PostgreSQL 16 server (an AWS RDS instance) hosts two schemas: `billing`, which only the Billing API reads and writes, and `reporting`, which only the nightly Reporting Job writes and the BI dashboard reads. The Billing API is a Go service; the Reporting Job is a Python script started by cron. The same team builds all of it.

Using the C4 model as Simon Brown defines it, classify the PostgreSQL server, the RDS instance, the `billing` schema, the `reporting` schema, the Billing API and the Reporting Job.

Answer with one table, a row per element, with these columns: element, C4 type (one of: person, software system, external system, sibling system, container, data store, component, code, deployment node, grouping, not modelled), runtime (for a container or data store: process, browser, function, mobile, desktop, script, schema, bucket, directory, queue, topic, keyspace or index; otherwise "-"), and the one fact that decides the type. Then at most five lines on anything you would ask the team.
