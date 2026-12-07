# Evals: does an agent classify like the C4 model?

Each folder is a `claude plugin eval` case: a short description of a system with one of the classification traps
Simon Brown's book warns about, and graders that check the answer against
[`c4-semantics.md`](../skills/architecture-explorer/references/c4-semantics.md).

| Case | The trap | The right answer |
|---|---|---|
| `broker-is-not-a-store` | a message broker | the queue is the data store (runtime `queue`); the broker is infrastructure |
| `database-server-vs-schema` | one database server, two schemas | two data stores (runtime `schema`); the server is a deployment node |
| `shared-library-is-not-a-container` | a versioned shared package | not a container: it runs in the processes that import it |
| `spa-and-its-web-server` | a React app served by nginx | the app is a container that runs in the browser; never one "React + nginx" box |
| `sibling-system-not-a-container` | another team's platform in the same cluster | a software system of its own: ownership, not hosting |
| `microservices-are-groupings` | "is a microservice a level?" | no: a grouping around its containers; stores are schemas and keyspaces, not servers |
| `write-model-with-deciding-facts` | writing `model.js` for a small system | stores for the queue and the schema (no server or broker box), `runtime`, `owner`, `classifiedBy`, `tech` on edges, DHL as `ext`, three components |

The first six ask a question; each has two graders: `c4-semantics` (an LLM judge with the case's pass and fail
conditions) and `table` (the answer is the table the prompt asks for). Models answer these well without the plugin
too, so these cases catch a change to the skills that makes the agent worse.

`write-model-with-deciding-facts` asks for a model file and checks it with regular expressions (the LLM judge sees
only the final message, not the file). This is the case that shows what the plugin adds: without it, an agent writes
a model with none of the deciding facts. It needs `--allow-tools Write`.

```sh
claude plugin eval . --allow-tools Write              # every case, 3 runs each, with and without the plugin
claude plugin eval . --case spa-and-its-web-server --runs 1 --no-publish
```

By default each case also runs without the plugin, and the report shows the difference. Results go to
`evals/results/` (not committed).

To add a case: a folder with `prompt.md` (front matter: `name`, `tags`, `runs`, `max_turns`, `allowed_tools`; the
body ends with the answer format the other cases use) and `graders/c4-semantics.md` saying when the answer passes and
when it fails, citing the rule of `c4-semantics.md` it tests.
