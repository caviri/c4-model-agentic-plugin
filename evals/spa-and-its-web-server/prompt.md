---
name: spa-and-its-web-server
tags: [classify, container]
runs: 3
max_turns: 15
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, Skill]
---

The customer portal is a React single-page application. `npm run build` produces static files that an nginx container serves; once loaded, the app runs in the customer's browser and calls the Portal API (Node.js, Express) over JSON/HTTPS. The deployment has two Kubernetes deployments: `portal-web` (nginx with the built files baked in) and `portal-api`.

Using the C4 model as Simon Brown defines it, classify the React app, nginx, the static files, and the Portal API.

Answer with one table, a row per element, with these columns: element, C4 type (one of: person, software system, external system, sibling system, container, data store, component, code, deployment node, grouping, not modelled), runtime (for a container or data store: process, browser, function, mobile, desktop, script, schema, bucket, directory, queue, topic, keyspace or index; otherwise "-"), and the one fact that decides the type. Then at most five lines on anything you would ask the team.
