# C4 semantics: the definitions and the rules a model conforms to

The single source of truth, in this plugin, for what the C4 model's abstractions and diagrams mean, and the rules a model must satisfy to be a C4 model in Simon Brown's sense. Every other guide (`modelling.md`, the chat method `mcp/lib/method.md`, the deck's `diagrams.md`) applies what is here; where one of them seems to disagree, this file wins and the other is a bug.

Sources: Simon Brown, *The C4 Model: Visualizing Software Architecture* (O'Reilly, 2026), cited as **[book ch. N]**, and [c4model.com](https://c4model.com). The definitions are paraphrased, not quoted. The worked example is the book's Internet Banking System, adapted in `examples/internet-banking-system/` (its `model.js` names the rule each part illustrates).

Each rule has an id (**S** structure, **R** relationships, **N** notation, **V** views and diagrams, **D** deployment), a severity, and where it is checked:

| Severity | Meaning | Where |
|---|---|---|
| **must** | Breaking it means the model is not C4: a level or a containment is wrong | SHACL `sh:Violation` in `ontology/c4-shapes.ttl`, or a validator error |
| **should** | The book's recommendation; break it only with a reason in `desc` or `notes` | SHACL `sh:Warning`, a validator warning or a `check-model.mjs` hint |
| **judgement** | Needs knowledge of the system that no graph holds | The agent's own review against the tests below |

## 1. The idea in one paragraph

C4 is a small, fixed set of **hierarchical abstractions** (a shared vocabulary), and a set of **diagrams** at different zoom levels drawn from them. The abstractions matter more than the notation: C4 is notation-independent, as long as every diagram has a key [book ch. 2, 10]. People use software systems; a software system is made of containers (applications and data stores); a container holds components; a component is implemented by code elements [book ch. 2]. The model is a directed graph of elements and relationships; each diagram is a view of part of it [book ch. 12]. That is exactly what the explorer is: one `MODEL`, many views.

## 2. The abstractions

### 2.1 Person

A human user of a software system: an actor, a role, a persona, or a named individual. The book models users by the role they play [book ch. 3]; this plugin does too (`Reviewer`, not `Alice`).

- Include people who use the system for a business goal. Administrators and operators only when part of the system is built for them (an admin UI), not because they read logs [book ch. 3].
- **Not a person:** an automated client (a cron job, CI, a partner's server). Something non-human that uses the system is a software system [book ch. 2: a software system delivers value to its users, "whether they are human or not"].

### 2.2 Software system

The highest level: something that delivers value to its users. In practice, **what one team builds, owns, is responsible for, and can see inside**. Often one repository; often deployed together [book ch. 2].

- Includes the system being described *and* the systems it depends on or that depend on it.
- **Not a software system:** a product domain, a DDD bounded context, a business capability, a feature team or squad [book ch. 2, 11]. These are *groupings* (§6).
- **Ownership, not hosting, decides** [book ch. 4]. Amazon SES, a service the bank only calls, is a software system. The S3 bucket the bank creates and whose contents it decides is a *container* of the bank's system, although AWS runs it.
- In this plugin, a software system is one of three types: `system` (in scope), `ext` (someone else's: you do not decide how it behaves) and `sibling` (your organisation's, another team's). In C4 all three are software systems; the split only records whose it is.
- **A microservice** is a group of containers inside the system when one team owns all the services, and a software system of its own once a separate team owns it [book ch. 11].
- **Hardware** (a camera, a robot) can be drawn as a software system, or as a hardware-system abstraction you add and define [book ch. 11]. This plugin draws it as `ext` or `sibling`, with `tag: 'HARDWARE SYSTEM'`.

### 2.3 Container

An **application or a data store**: something that must be running for the system to work. A runtime boundary around executing code or stored data. Each container can be deployed or run separately, so talking from one container to another usually means a call across a process or network boundary [book ch. 2]. Not a Docker container: if the clash bothers you, say "C4 container".

- Applications: a server-side web app, a single-page app in the browser, a desktop app, a mobile app, a console app, a serverless function, a shell script [book ch. 2].
- Data stores: a **database schema** (not the server), a document collection, a graph, a blob store or bucket, a file system or one directory of it [book ch. 2, 11]. Two schemas on one server are two containers.
- **A message queue or topic is a data store, so a container; the broker or bus is not** [book ch. 11]. Model each queue or topic the system owns, not "RabbitMQ" or "Kafka". With a simple point-to-point queue, you may instead leave the queue out and put its name on the arrow [book ch. 11].
- **The same-process test** [book ch. 11]: *can the technologies of this box run in one operating-system process?* "Java and MySQL" cannot: those are two containers. A box tagged `REACT + NGINX` fails the same test: the single-page app runs in the browser, nginx on a server.
- **The files a single-page app is loaded from** are a container of their own: a data store such as "Static Content [Directory]". The server that hands them out (nginx, a CDN, an S3 website) varies by environment and goes in the deployment [book ch. 4, 8].

### 2.4 Component

A **grouping of related functionality behind a well-defined interface, running inside a container**. Not separately deployable: every component of a container runs in its process and calls the others in-process [book ch. 2]. How components are packaged (JARs, DLLs, modules) is an orthogonal concern [book ch. 2, 11].

- Depending on the language: a set of classes and interfaces, a directory of files, a module of functions [book ch. 2].
- Components reflect the code's real architectural style: layers when the code is layered, ports and adapters when it is hexagonal [book ch. 5]. A layer itself is a *grouping* of components, not an extra level [book ch. 11].
- A data store gets no component diagram; its contents go in an entity-relationship or data view [book ch. 5]. Here, that is the Data tab.

### 2.5 Code element

What a component is implemented with, in the terms of the language: classes, interfaces, enums, functions, objects [book ch. 2]. Rarely worth drawing, because the code or the IDE already shows it: only for the most important or complex components, to show a pattern [book ch. 6]. Its value is traceability, from the system down to the code [book ch. 11].

### 2.6 Relationship

A directed dependency or interaction from an **active (initiating) element to a passive (receiving) one**. One arrow stands for a request and its response [book ch. 10]. Each relationship has:

- **a description**: specific (not "uses"), readable as a sentence from source to target, best ending with a preposition: "makes API calls *to*", "reads from", "validates token *using*" [book ch. 10];
- **a technology** wherever it crosses a process boundary: the protocol between containers and between systems (JSON/HTTPS, gRPC, JDBC). Not needed for in-process calls between components, and left out on a system context diagram, which stays non-technical [book ch. 3–5];
- optionally, **synchronous or asynchronous**, shown by line style [book ch. 4, 10].

Two arrows between the same pair of elements are right when they differ in intent, technology or synchronicity (a synchronous API call one way, events published the other way) [book ch. 10].

## 2.7 The deciding facts, as data

Each definition above turns on one or two facts. A model states them, so a reader (or a check) can see why a box has its type instead of guessing from its name:

| Element | Field (MODEL → RDF) | What it records | Checked |
|---|---|---|---|
| Software system | `owner` → `c4:owner` | the team that owns and builds it (ownership, not hosting) | one value |
| Container | `runtime` → `c4:runtimeBoundary` | what it runs as (`c4:AppRuntime`) or what it is (`c4:DataBoundary`): exactly one | S7, S8 |
| Component | `interface` → `c4:interface` | the entry point it sits behind | one value |
| Relationship | `tech` → `c4:technology` | the protocol across a process boundary | R5 |
| Any element | `classifiedBy` → `c4:classifiedBy`, `evidence` → `c4:classificationEvidence` | the test of section 4 that decided the type, and what shows it holds | S10 |

In OWL, `c4:Container` is exactly the union of `c4:Application` and `c4:DataStore` (disjoint); an application's runtime is an `c4:AppRuntime` and a data store's a `c4:DataBoundary` (also disjoint); containment is stated as universal restrictions (a container is only part of software systems, and so on); and people, software systems, containers, components, code elements and states are pairwise disjoint.

## 3. The rules

### Structure (S)

| Id | Rule | Severity | Checked by |
|---|---|---|---|
| S1 | A person and a software system (`system`, `ext`, `sibling`) are top-level: part of the model, inside nothing | must | SHACL `c4s:TopLevelShape` |
| S2 | A container (or data store) is part of a software system | must | SHACL `c4s:ContainerShape` |
| S3 | A component is part of a container | must | SHACL `c4s:ComponentShape` |
| S4 | A code element is part of a component | must | SHACL `c4s:CodeElementShape`; hint "Code elements" |
| S5 | A person, an external and a neighbouring system have no parts: someone else's system is an opaque box [book ch. 8, 11] | must | SHACL `c4s:OpaqueElementShape`; hint |
| S6 | An element's level matches its type: person and software system 1, container 2, component 3, code 4 (a state is one below its owner) | must | SHACL `c4s:PersonLevelShape`, `ContainerLevelShape`, `ComponentLevelShape`, `CodeLevelShape` (the explorer derives the level, so these catch hand-written graphs) |
| S7 | A container has exactly one runtime boundary, of its kind: an application runs as a process, a browser, a function, an installed app or a script; a data store is a schema, a bucket, a directory, a queue, a topic, a keyspace or an index. This is the same-process test as a cardinality: "React + nginx" would need two | must (kind, one value); should (present) | MODEL `runtime` (validator error on the wrong kind); SHACL `c4s:ApplicationRuntimeShape`, `c4s:DataStoreRuntimeShape` (warning when missing); hint |
| S8 | A data store is a schema, bucket, directory, queue or topic, not a server or a broker | must (the value); judgement (that the box really is that) | the `runtime` values offer no "server" or "broker"; hint on infrastructure names |
| S9 | Bounded contexts, layers, subsystems, modules, departments and microservice boundaries are groupings, never extra levels or element types | judgement | §6; `c4:Grouping` is disjoint with `c4:Element` |
| S10 | When a model says which test decided an element's type (`classifiedBy`), the test agrees with the type | must | validator error; SHACL `c4s:*TestShape` |

### Relationships (R)

| Id | Rule | Severity | Checked by |
|---|---|---|---|
| R1 | No relationship between an element and its own ancestor or descendant | must | validator warning ("never drawn"); not in SHACL Core, which cannot compare a value with a transitive path |
| R2 | No relationship from an element to itself, except a state's transition to itself | must | validator (a warning on edges, an error on scenario steps) |
| R3 | Every relationship has a description | must | SHACL `c4s:RelationshipShape` |
| R4 | The description is specific (not `uses`, `calls`, `connects to`) and reads correctly from source to target | should | hint "Relationships" |
| R5 | A relationship that crosses a process boundary (between containers, or to a system) names its technology (protocol) | should | MODEL edge `tech` → `c4:technology`; hint when missing across a boundary (SHACL Core cannot work out the boundary) |
| R6 | Arrows point from the initiator. A store answers and does not call; a reply is not a second arrow | should | hints; coherence `flow.step-against-arrow` |
| R7 | Each relationship is declared once, between the most specific elements known; views lift it | should | hint "Relationships" |

### Notation (N), from the book's review checklist [book appendix, ch. 10]

| Id | Rule | Severity | Checked by |
|---|---|---|---|
| N1 | Every element has a name and a short description of what it does | should | SHACL `c4s:DescribedElementShape`; validator |
| N2 | Every container names its technology; a component too, when it says something (a framework, a library) | should | SHACL `c4s:ContainerTechnologyShape` (warning) for containers; review for components, since any SHACL result, even `sh:Info`, makes a report not conform |
| N3 | Every element says its type explicitly (`[Container: Java and Spring Boot]`) | should | `tag` defaults by type |
| N4 | Acronyms and code names are explained (in the description or a glossary) | judgement | review |
| N5 | Every diagram has a title that names its type and scope ("Container view: Internet Banking System") and a key for every colour, shape, line style and icon | should | the explorer draws a key; titles come from the level and the open box |

### Views and diagrams (V)

| Id | Diagram | Scope | May show | Must not show |
|---|---|---|---|---|
| V1 | System context [book ch. 3] | one software system | that system, the people and systems with a direct relationship to it | containers, technologies, protocols |
| V2 | Container [book ch. 4] | one software system | its containers inside a boundary, plus the people and systems of V1 (repeated, for continuity) | deployment: servers, clusters, Docker, load balancers |
| V3 | Component [book ch. 5] | one container | its components inside a boundary, plus the neighbouring containers, people and systems | the insides of other containers; components of a data store |
| V4 | Code [book ch. 6] | one component | its code elements | the whole application |
| V5 | Dynamic [book ch. 7] | one feature, at one level as far as possible | a subset of the static elements, in order | components of containers in *other* software systems |
| V6 | Deployment [book ch. 8] | one software system in one environment | deployment nodes (nested), infrastructure nodes, container and software system instances | more than one environment |
| V7 | System landscape [book ch. 9] | your choice: an organisation, a department, a domain | people and software systems (a context diagram with no system in focus) | containers |

The explorer meets V1–V4 by construction: opening a box zooms in, and relationships are lifted to the boxes you see. V5: every step must follow a relationship of the static model (coherence `flow.step-without-arrow`). V7 is not a separate view yet (§7).

### Deployment (D)

| Id | Rule | Severity | Checked by |
|---|---|---|---|
| D1 | A container instance runs exactly one container or data store; a software system instance exactly one software system | must | SHACL |
| D2 | Deployment nodes nest; infrastructure nodes (DNS, load balancers, firewalls) sit in a deployment node | must | SHACL |
| D3 | One deployment diagram per environment, and every environment comes from a real source | should | validator; `modelling.md` |

## 4. Tests to classify an element

Each test has an id, the value of `classifiedBy` on a node (`c4:classifiedBy` in the graph), so a model can record which test decided each box and, in `evidence`, what shows it holds.

Ask these in order; the first "yes" decides. This is the book's vocabulary put as questions.

1. `human-role`: is it a human, or a role humans play? → **person**
2. `ownership`: is it something one team owns, builds and can see inside, which delivers value to its users? → **software system**: `system` when it is the one you are describing, `sibling` when another team of your organisation owns it, `ext` when it is someone else's
3. `runs-separately` / `holds-data`: must it run, or hold data, for the system to work, as a unit that can be deployed or run on its own (its own process, the browser, a function, a schema, a bucket, a queue)? → **container** (`store` if it holds data). Then apply the same-process test: name its one `runtime`.
4. `behind-interface`: is it a group of related code behind one interface, inside one container, running in its process? → **component**
5. `named-code`: is it a class, interface, function or similar that a reader will look for? → **code**
6. Otherwise it is either **infrastructure** (a server, a cluster, a broker, a load balancer → deployment) or a **grouping** (a layer, a bounded context, a library, a team → §6), or it is not part of the model.

## 5. The worked example

`examples/internet-banking-system/communications/architecture-explorer/model.js`, after the book's chapters 3 to 8:

- **L1**: Personal Banking Customer; the Internet Banking System; the Core Banking System (`sibling`: the bank's own, run by another team, opaque to this one); Amazon SES (`ext`).
- **L2**: a single-page application (JavaScript, Angular), the static content it is loaded from (a directory), the backend (Java, Spring Boot), a MySQL schema for credentials, an S3 bucket caching PDF statements. SES is a software system and S3 a container: ownership, not hosting.
- **L3**: the backend's seven components: three API controllers, security, e-mail, statements, the Core Banking System adapter.
- **L4**: only the adapter's code: its public interface, the package-private implementation, the connection, and one request/response pair that shows the pattern.
- **Dynamic**: sign-in (the book's chapter 7), view accounts, and download a statement (a cache miss).
- **Deployment**: development (a laptop in the bank's network: a local JVM, nginx, MySQL, MinIO and a mock SES in Docker, a development Core Banking System) and live (the browser, Cloudflare, AWS eu-west-1 with S3, an ALB, Fargate, RDS and SES, and the bank's data centre over Direct Connect).

## 6. Groupings: organisational constructs, not levels

The book's answer to "C4 needs more levels" is that the extra concepts usually group elements; they are not abstractions of their own [book ch. 11]. Draw them as a boundary around elements of one level:

| Grouping | Groups |
|---|---|
| Organisation, department, team | software systems (a landscape) |
| DDD bounded context | systems, containers or components, depending on how it maps |
| Microservice (owned by the same team as its neighbours) | the containers that make it up (an API and its schema) |
| Architectural layer, subsystem, module or library | components |

Adding a real level (for example a hardware system) is allowed, but only with a precise definition: an imprecise extra level brings back the ambiguity C4 removes [book ch. 11].

## 7. Where this plugin goes beyond or falls short of C4

**Extensions, marked as such** (`skos:scopeNote` in `c4.ttl`):

- `state`: lifecycle states drawn inside their owner. The book points to UML state charts for this [book ch. 2]; here they are elements one level below their owner.
- Use-case fields on scenarios (`actor`, `goal`, `trigger`, `preconditions`, `outcome`).
- The data layer (schemas, entities, fields): the book points to entity-relationship diagrams [book ch. 2, 5]; here it is the Data tab.
- `ext` / `sibling` as types: in C4 both are plain software systems, distinguished only by the notation.
- `store` as a type: in C4 a data store is a container drawn with a different shape.

**Known gaps** (candidates for the next changes):

- **V7**: no system landscape view. Groupings (§6) exist in the ontology (`c4:Grouping`, `c4:groups`) but the explorer does not draw them yet.
- **R5** is a hint, not a SHACL check: whether a relationship crosses a process boundary depends on the containers around both ends, which SHACL Core cannot compare.
- **R1, R2** are checked by the validator only, not in SHACL: SHACL Core cannot compare a value with a transitive path.
- The Image Annotation Tool example has a `web` container tagged `REACT + NGINX`, which fails the same-process test (S7), and a Redis broker drawn as one store, where C4 wants one store per queue (S8). Both are documented simplifications, to be revisited.
