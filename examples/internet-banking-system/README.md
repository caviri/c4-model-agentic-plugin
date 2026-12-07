# Internet Banking System (fictional)

The worked example of the C4 model: the Internet Banking System of a fictional bank, adapted from Simon Brown's
*The C4 Model: Visualizing Software Architecture* (O'Reilly, 2026), chapters 3 to 8, and
[c4model.com](https://c4model.com). It shows what each C4 abstraction means on one system; the rules it illustrates
are in [`skills/architecture-explorer/references/c4-semantics.md`](../../skills/architecture-explorer/references/c4-semantics.md),
and the comments in `model.js` name the rule each part follows.

There is no code: the model is built from the book's description, so no box links to a file. Where the book is
silent (the credentials table's fields), the model says it is illustrative.

| Level | What it shows | What to notice |
|---|---|---|
| L1 · Context | Personal Banking Customer, the Internet Banking System, the Core Banking System, Amazon SES | The Core Banking System is the bank's own (another team runs it, so `sibling`); SES is someone else's (`ext`). Both are opaque |
| L2 · Containers | Single-page app, Static Content, Backend API, Credentials Database, Statement Store | The S3 bucket is a container and SES a software system: ownership, not hosting. The files the app is loaded from are a store; the server that sends them is deployment |
| L3 · Components | The backend's API controllers, security, e-mail, statements, Core Banking adapter | Calls between them are in-process, so their arrows carry no protocol; arrows out of the container do |
| L4 · Code | Only the Core Banking adapter: interface, implementation, connection, one request/response pair | Code is drawn only where it shows a pattern |
| Dynamic | Sign in, view accounts, download a statement (cache miss) | Steps follow the static relationships; replies are marked |
| Deployment | Development (a laptop: JVM, Docker) and live (Cloudflare, AWS eu-west-1, the bank's data centre) | Nginx, MinIO, RDS, Fargate and the load balancer appear only here |

Build and check it from the plugin's root:

```sh
D=examples/internet-banking-system/communications/architecture-explorer
node skills/architecture-explorer/scripts/build-explorer.mjs $D/model.js $D/index.html
node skills/architecture-explorer/scripts/check-coherence.mjs $D/index.html
node skills/architecture-explorer/scripts/check-roundtrip.mjs $D/model.js --no-shots
```

One modelling hint stays on purpose: the customer's browser loads the UI straight from the static content
(a person → data store arrow), which is what happens.
