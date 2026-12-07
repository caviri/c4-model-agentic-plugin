---
name: sibling-system-not-a-container
tags: [classify, system]
runs: 3
max_turns: 15
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill]
---

Our checkout team builds the Checkout System (a web app and an API). At checkout the API calls the Payments Platform's REST API to charge cards. The Payments Platform is built and run by the payments team in our company; it runs in the same Kubernetes cluster as our services and we can read its code, but we cannot change it. It in turn calls Stripe.

Using the C4 model as Simon Brown defines it, classify the Checkout System, its web app, its API, the Payments Platform and Stripe, and say which ones appear on the container diagram of the Checkout System and how.

Answer with one table, a row per element, with these columns: element, C4 type (one of: person, software system, external system, sibling system, container, data store, component, code, deployment node, grouping, not modelled), runtime (for a container or data store: process, browser, function, mobile, desktop, script, schema, bucket, directory, queue, topic, keyspace or index; otherwise "-"), and the one fact that decides the type. Then at most five lines on anything you would ask the team.
