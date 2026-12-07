// JSON Schemas of the tools' inputs. The MODEL schema mirrors references/data-model.md; its enums (node types,
// kinds, tones, themes) are read from the template's validator at startup, and objects stay open
// (additionalProperties: true) so a field the template adds later reaches the validator, which has the last word.
import { template } from './template.mjs';

export const LIMITS = {
  modelChars: 1_500_000,        // JSON size of a model accepted by any tool
  inlineModelChars: 100_000,    // show_explorer puts the model in structuredContent up to this size (Claude passes ~150 K inline)
  rdfTextChars: 4_000_000,      // model_from_rdf input
  schemaTextChars: 3_000_000,   // import_schema input, all sources together
  nodes: 1500, edges: 4000, scenarios: 60, steps: 300,
  schemas: 60, entities: 2000, relations: 4000, fields: 500, sources: 40,
};
// the data layer's names when the template's validator does not spell them out (it has the last word)
const DATA_DEFAULTS = {
  schemaKinds: ['relational', 'document', 'json-schema', 'ontology', 'object-store', 'queue', 'api', 'other'],
  entityKinds: ['table', 'view', 'class', 'object', 'enum', 'collection', 'document', 'bucket', 'message', 'type'],
  relationKinds: ['ref', 'contains', 'extends', 'maps', 'assoc'], cards: ['1', '0..1', '0..*', '1..*', '*'],
  onDelete: ['cascade', 'set null', 'restrict', 'no action', 'set default'],
};
export const IMPORT_FORMATS = ['auto', 'sql', 'json-schema', 'openapi', 'turtle', 'ntriples', 'jsonld', 'jsonld-context'];

const str = (description, max = 2000, extra = {}) => ({ type: 'string', maxLength: max, description, ...extra });
const strList = (description, maxItems = 200, max = 500) => ({ type: 'array', maxItems, items: { type: 'string', maxLength: max }, description });
const strOrList = (description) => ({ anyOf: [{ type: 'string', maxLength: 2000 }, { type: 'array', maxItems: 50, items: { type: 'string', maxLength: 2000 } }], description });
const enumOr = (values, description) => (values ? { type: 'string', enum: values, description } : { type: 'string', description });
// images on a node, an edge, a scenario or a step (the explorer's validator has the exact rules)
const images = { type: 'array', maxItems: 20, description: 'Optional pictures: screenshots of what a user sees, diagrams, photos. In this chat\'s view only data:image/… URIs are drawn (keep them under ~300 KB); an https URL shows as a card with an "open" link. Never pass off a mock-up as a screenshot: set illustrative: true and say so in the caption.',
  items: { type: 'object', required: ['src', 'alt'], additionalProperties: true, properties: {
    src: str('data:image/png|jpeg|gif|webp|svg+xml|avif URI, an https URL, or a path next to model.js (img/screen.png; not available in a chat).', 1_000_000, { minLength: 1 }),
    alt: str('Required: what the image shows, for readers who cannot see it (under ~250 characters).', 400, { minLength: 1 }),
    caption: str('Shown under the image.', 1000), credit: str('Who made it, or where it comes from.', 300),
    kind: { type: 'string', enum: ['screenshot', 'diagram', 'photo', 'illustration'] },
    illustrative: { type: 'boolean', description: 'true for a mock-up or wireframe, not a capture of the real thing; the page labels it.' } } } };
const rdfHook = { type: 'object', description: 'Extension terms for the RDF graph: { "prefix:name": value } in a namespace declared in rdf.prefixes (never c4: or c4v:). Values: literal, { "@id": "prefix:x" }, { "@value", "@type" | "@language" }, or a list.', additionalProperties: true };
const bool = (description) => ({ type: 'boolean', description });
const dataRefs = (what) => strList(what + ': "<entity id>" (whole rows / objects) or "<entity id>.<field name>" (split at the first ".").', 100, 400);
// icons on a node, an edge, a scenario, a schema or an entity (references/data-model.md, "Icons"; the validator has the exact rules)
const iconProps = (E) => ({
  icon: str('Optional icon: a built-in name ("user", "server", "database", "bucket", "stack-push"; search_icons lists them), "tabler:<name>" (any Tabler icon, MIT), "si:<slug>" (a Simple Icons brand logo such as "si:postgresql", CC0; the logo stays a trademark of its owner), a key of icons, a path next to model.js, an https URL or a data:image/svg+xml URI. Library icons that are not built in draw where build-explorer.mjs built the page (it fetches them), or when their SVG is in icons; elsewhere they show a placeholder.', 100_000, { minLength: 1 }),
  iconColor: enumOr(E.tones ? ['brand'].concat(E.tones) : null, '"brand" (a logo in its own colours) or a tone; omit it and the icon takes the colour of its box\'s text.'),
});
// the deployment (references/data-model.md, "Deployment"): environments of nested deployment nodes, the instances of
// containers and software systems they run, infrastructure nodes, and relationships the model's edges do not give.
// Nested nodes are open objects here (no recursion in a tool's schema); the validator checks every level.
const dSrc = { path: str('Where it is declared, relative to the repository root (docker-compose.yml, k8s/api.yaml, main.tf).', 500), line: { type: 'integer', minimum: 1, description: 'Line in that file.' } };
const dInst = (what) => ({ type: 'object', required: ['of'], additionalProperties: true, properties: {
  of: str('The id of the ' + what + ' of the model this instance runs.', 120, { minLength: 1 }),
  id: str('Its id in the environment: needed only when the same box runs in several places of one environment.', 120),
  instances: { type: 'integer', minimum: 1, description: 'How many copies run here (×N); omit for one.' },
  tech: str('How it runs here: the image, the runtime, the port ("python:3.12-slim · uvicorn · port 8000").', 300), ...dSrc } });
const dNode = { type: 'object', required: ['id', 'name'], additionalProperties: true, properties: {
  id: str('Unique in the environment (with infrastructure nodes and instances).', 120, { minLength: 1 }), name: str('What it is: "Docker host", "eu-west-1", "Web server".', 200, { minLength: 1 }),
  tech: str('Its technology: "Docker Engine", "Kubernetes · AWS EKS", "Ubuntu 22.04", "PostgreSQL server".', 300), desc: str('One sentence.', 1000),
  instances: { type: 'integer', minimum: 1, description: 'How many such nodes (×N); omit for one.' }, icon: str('Optional icon (as on a box).', 200), ...dSrc,
  nodes: { type: 'array', maxItems: 100, items: { type: 'object', additionalProperties: true }, description: 'Deployment nodes nested in this one, with the same fields.' },
  containers: { type: 'array', maxItems: 200, items: dInst('container or data store'), description: 'Instances of the model\'s containers and data stores running here.' },
  systems: { type: 'array', maxItems: 100, items: dInst('software system (often ext or sibling)'), description: 'Instances of software systems running here.' },
  infra: { type: 'array', maxItems: 100, description: 'Infrastructure nodes here: load balancer, DNS, firewall, CDN.', items: { type: 'object', required: ['id', 'name'], additionalProperties: true, properties: {
    id: str('Unique in the environment.', 120, { minLength: 1 }), name: str('"Load balancer", "DNS".', 200, { minLength: 1 }), tech: str('Its technology.', 300), desc: str('One sentence.', 1000), icon: str('Optional icon.', 200), ...dSrc } } } } };
const deployment = { type: 'object', required: ['environments'], additionalProperties: true,
  description: 'Optional: where the containers run (C4 deployment diagrams), only from deployment files of the repository (docker-compose, Kubernetes manifests, Helm charts, Terraform, platform configs). Never invent environments or infrastructure. The explorer gets a Deployment view.',
  properties: { environments: { type: 'array', minItems: 1, maxItems: 20, items: { type: 'object', required: ['id', 'name', 'nodes'], additionalProperties: true, properties: {
    id: str('Environment id.', 120, { minLength: 1 }), name: str('"Production", "Staging", "Local (Docker Compose)".', 200, { minLength: 1 }), desc: str('One or two sentences.', 2000),
    nodes: { type: 'array', minItems: 1, maxItems: 100, items: dNode, description: 'Top-level deployment nodes.' },
    relationships: { type: 'array', maxItems: 500, description: 'Only what the model\'s own edges do not give (they are drawn between the instances already): a load balancer → an API, a database replicating.',
      items: { type: 'object', required: ['from', 'to'], additionalProperties: true, properties: { from: str('An id of this environment.', 120, { minLength: 1 }), to: str('An id of this environment.', 120, { minLength: 1 }),
        label: str('What travels.', 300), tech: str('Protocol.', 200), dashed: bool('Asynchronous or optional.') } } } } } } } };
const iconDefs = { type: 'object', maxProperties: 300, propertyNames: { pattern: '^[A-Za-z0-9][\\w.:-]{0,79}$' },
  description: 'Optional custom icons by key ("gpu", or "si:redis" for a library icon kept with the model so it draws offline), named by an element\'s icon. The page draws only shapes from the SVG (svg, g, path, circle, ellipse, rect, line, polyline, polygon).',
  additionalProperties: { type: 'object', required: ['svg'], additionalProperties: true, properties: {
    svg: str('The SVG markup, starting with <svg (at most 64 KB; icons are drawn at 11 to 22 px).', 65_536, { minLength: 1 }),
    title: str('What it shows.', 200), source: str('Where it comes from (a URL).', 1000), license: str('Its licence ("MIT", "CC0-1.0", "drawn for this project").', 300) } } };

// the data layer: schemas[] that live in a node, entities[] with fields, relations[] (references/data-model.md)
function dataSchemas(E) {
  const D = { ...DATA_DEFAULTS, ...Object.fromEntries(Object.entries(E).filter(([k]) => k in DATA_DEFAULTS)) };
  const source = {
    path: str('Repository-relative file of its definition (the CREATE TABLE file, the .ttl, the .schema.json).', 1000),
    line: { type: 'integer', minimum: 1, description: 'Line in path (the CREATE TABLE line, the class declaration).' },
    url: str('Explicit http(s) link instead of path.', 2000),
  };
  const field = {
    type: 'object', required: ['name'], additionalProperties: true,
    properties: {
      name: str('Column, property or key segment as written; unique in its entity; may contain "." (a JSON path) but not start with it.', 300, { minLength: 1 }),
      type: str('As written: INTEGER, TIMESTAMPTZ, string, number[], xsd:dateTime, iat:Label (a row shows about 37 characters of name + type).', 300),
      pk: bool('Part of the primary key / the identifier of the entity (a table PK, @id, an object key). Implies required.'),
      required: bool('NOT NULL, in JSON Schema required, sh:minCount 1.'), unique: bool('UNIQUE.'),
      many: bool('Holds a list: a JSON array, sh:maxCount > 1, a to-many property.'),
      default: { type: ['string', 'number', 'boolean'], description: 'Default as written in the source: now(), \'pending\'.' },
      values: strList('Allowed values: CHECK … IN, a JSON enum, sh:in.', 300, 300),
      ref: str('"<entity id>" or "<entity id>.<field name>": this field holds that entity\'s identifier (or that field\'s value); drawn as a line between the rows.', 400),
      refLabel: str('Label on that line (22 characters fit).', 100),
      soft: bool('The store does not enforce the reference (an object key into another store, an id copied into a file, a job argument): dashed. A ref across schemas is soft unless soft: false.'),
      onDelete: enumOr(D.onDelete, 'The foreign key\'s ON DELETE action.'),
      states: str('Node id of the box that owns the state nodes this field\'s values are (tasks.status → the lifecycle box).', 120),
      iri: str('The property IRI (ontology property, JSON-LD term).', 1000),
      desc: str('What it holds, in a sentence.', 2000),
      line: { type: 'integer', minimum: 1, description: 'Its line in the entity\'s path.' },
    },
  };
  const schema = {
    type: 'object', required: ['id', 'name', 'kind'], additionalProperties: true,
    properties: {
      id: str('Unique among schemas, no ".".', 120, { minLength: 1 }), name: str('"PostgreSQL schema", "COCO export file", "Annotation vocabulary".', 200, { minLength: 1 }),
      kind: enumOr(D.schemaKinds, 'Decides the colour and the wording (table, class, object).'),
      in: str('Node id of where it lives: a store (postgres, minio, redis), or a container / component for an API payload or an in-process format.', 120),
      desc: str('One to three sentences.', 2000),
      format: str('What the source is written in: sql, json-schema, openapi, owl, rdfs, shacl, jsonld-context, prisma, graphql, protobuf, avro, orm, other.', 60),
      ...source, tech: strOrList('Technology chips ("PostgreSQL 16").'), namespace: str('Ontologies / JSON-LD: the namespace IRI of its terms.', 1000),
      color: enumOr(E.tones, 'A tone instead of the kind\'s colour.'), notes: strList('Bullet points.', 50, 2000), images, rdf: rdfHook, ...iconProps(E),
    },
  };
  const entity = {
    type: 'object', required: ['id', 'schema', 'name'], additionalProperties: true,
    properties: {
      id: str('Unique among entities (its own namespace: it may equal a node id), no ".". The real name when unique (tasks), else prefixed (coco-image).', 120, { minLength: 1 }),
      schema: str('A schema id.', 120, { minLength: 1 }),
      name: str('The real name as written: tasks, iat:Annotation, CocoImage, images/<batch>/<uuid>-<name>.', 300, { minLength: 1 }),
      kind: enumOr(D.entityKinds, 'Default from the schema kind: relational → table, ontology → class, json-schema / api / document → object, object-store → bucket, queue → message, other → type.'),
      desc: str('1–3 sentences.', 4000),
      fields: { type: 'array', maxItems: LIMITS.fields, items: field, description: 'In order, one per column / property / key segment.' },
      values: strList('kind enum: the allowed values, in order.', 300, 300),
      indexes: { type: 'array', maxItems: 100, items: { type: 'object', required: ['fields'], additionalProperties: true, properties: { name: str('Index name.', 200), fields: strList('Field names of this entity.', 50, 300), unique: bool('A unique index.') } } },
      code: strOrList('Node id(s) of the code elements that define or map it (ORM class, Pydantic model, the job that writes the file).'),
      iri: str('The term it is (an ontology class, a JSON-LD type) or a JSON Schema $id.', 1000),
      ...source,
      at: { type: 'array', minItems: 2, maxItems: 2, items: { type: 'number' }, description: '[column, row] in its schema\'s cluster; every entity of the schema or none.' },
      dashed: bool('Optional or planned.'), notes: strList('Bullet points.', 50, 2000), images, rdf: rdfHook, ...iconProps(E),
    },
  };
  const relation = {
    type: 'object', required: ['from', 'to'], additionalProperties: true,
    properties: {
      from: str('"<entity id>" or "<entity id>.<field name>".', 400, { minLength: 1 }), to: str('"<entity id>" or "<entity id>.<field name>".', 400, { minLength: 1 }),
      kind: enumOr(D.relationKinds, 'ref (default: a reference declared here, e.g. composite or many-to-many) · contains (nesting) · extends (subclass, allOf) · maps (the same thing in another schema: a table and its ontology class; dotted) · assoc (a named association).'),
      label: str('Verb or property name (22 characters fit).', 200), desc: str('A sentence.', 2000),
      card: { type: 'array', minItems: 2, maxItems: 2, items: { type: 'string', enum: D.cards }, description: '[from side, to side] multiplicities.' },
      soft: bool('Not enforced by the store (default across schemas).'), rdf: rdfHook,
    },
  };
  return { schema, entity, relation };
}

export function modelSchema() {
  const E = template().enums;
  const DL = dataSchemas(E);
  const node = {
    type: 'object', required: ['id', 'type', 'name'], additionalProperties: true,
    properties: {
      id: str('Unique, short and stable: "api", "orders-db". Referenced by parent, edges, steps and pins.', 120, { minLength: 1 }),
      type: enumOr(E.types, 'person, system, ext (external system), sibling (separate system you own): level 1 · container, store (database, queue, bucket): level 2 · component: level 3 · code: level 4 · state: one state of a lifecycle, inside the box that owns it.'),
      name: str('Label on the box (about 19–30 characters fit, by type; longer text is cut on the box).', 300, { minLength: 1 }),
      parent: str('id of the containing box. Required below level 1; omit for top-level boxes.', 120),
      desc: str('1–3 sentences for the details panel. Strongly recommended.', 4000),
      sub: str('Second line on the box: a five-word summary ("REST · business rules").', 300),
      tag: str('Small caps line above the name: technology or code construct ("CONTAINER · FASTAPI", "GET /orders/{id}").', 300),
      notes: strList('Bullet points under desc: constraints, gotchas, config flags.', 50, 2000),
      tech: strOrList('Technology chips ("FastAPI", "PostgreSQL 16").'),
      path: str('Repository-relative path of the source ("api/app/main.py"); trailing "/" for a directory; "" for the repository root.', 1000),
      line: { type: 'integer', minimum: 1, description: 'Line number in path where the symbol is (only for files).' },
      url: str('Explicit http(s) link, e.g. external docs. Wins over path.', 2000),
      kind: enumOr(E.nodeKinds, 'Colour override: highlight (the 2–3 boxes a reader must not miss), plain, another type\'s look, or a tone.'),
      initial: { type: 'boolean', description: 'type state: the start state of the lifecycle.' },
      final: { type: 'boolean', description: 'type state: an end state.' },
      dashed: { type: 'boolean', description: 'Dashed border: optional, planned or conditional.' },
      variants: strList('Variant ids this element exists in; omit for all.', 20, 120),
      at: { type: 'array', minItems: 2, maxItems: 2, items: { type: 'integer', minimum: 0, maximum: 200 }, description: '[column, row] inside the parent. Give it to every sibling of a group or to none; start without it.' },
      images, rdf: rdfHook, ...iconProps(E),
    },
  };
  const edge = {
    type: 'object', required: ['from', 'to', 'label'], additionalProperties: true,
    properties: {
      from: str('Node id of the caller / user / sender.', 120), to: str('Node id of the callee / used / receiver.', 120),
      label: str('Verb phrase: "reads orders", "POST /orders" (16 characters fit on one line, two lines of 20 at most).', 200, { minLength: 1 }),
      summary: str('Label shown instead when the arrow is drawn between closed ancestors of its ends.', 200),
      kind: enumOr(E.edgeKinds, 'ink (default), accent (entry points), or a tone.'),
      dashed: { type: 'boolean', description: 'Asynchronous, optional or indirect.' },
      variants: strList('Variant ids in which the relationship exists.', 20, 120),
      reads: dataRefs('Data read along it in general'), writes: dataRefs('Data written (insert, update, delete) along it in general'),
      images, rdf: rdfHook, ...iconProps(E),
    },
  };
  const step = {
    type: 'object', required: ['from', 'to', 'label'], additionalProperties: true,
    properties: {
      from: str('Node id sending the message (as specific as possible).', 120), to: str('Node id receiving it; must differ from from.', 120),
      label: str('What happens: "validate basket", "201 · order id".', 200, { minLength: 1 }),
      reply: { type: 'boolean', description: 'A response message (written callee → caller).' },
      variants: strList('Variant ids in which this step happens.', 20, 120),
      reads: dataRefs('Data this step reads'), writes: dataRefs('Data this step writes (insert, update, delete)'),
      images: { ...images, description: 'What the user sees at this step (a screenshot, or a wireframe marked illustrative). ' + images.description },
    },
  };
  const scenario = {
    type: 'object', required: ['id', 'name', 'steps'], additionalProperties: true,
    properties: {
      id: str('Unique scenario id.', 120, { minLength: 1 }), name: str('Shown in the scenario picker.', 200, { minLength: 1 }),
      desc: str('One or two sentences of context.', 2000),
      actor: str('Use case: id of the person node whose goal this serves.', 120),
      goal: str('Use case: what that person wants, in one sentence.', 1000),
      trigger: str('Use case: the event that starts it.', 1000),
      preconditions: strOrList('Use case: what must hold before it starts.'),
      outcome: str('Use case: what holds when it has succeeded.', 1000),
      steps: { type: 'array', minItems: 1, maxItems: LIMITS.steps, items: step, description: 'In execution order, in the direction messages travel.' },
      color: enumOr(E.tones, 'Its flow colour on the map and in the Dynamic view; omit it: each scenario gets a distinct tone by order.'),
      images, rdf: rdfHook, ...iconProps(E),
    },
  };
  return {
    type: 'object', required: ['project', 'nodes'], additionalProperties: true,
    description: 'The architecture MODEL (the explorer\'s window.MODEL), as JSON. Schema: get_method → schema, or the resource c4-explorer://reference/data-model.md.',
    properties: {
      project: { type: 'object', required: ['name'], additionalProperties: true, properties: {
        name: str('Project name.', 200, { minLength: 1 }), subtitle: str('Small line above the title, typically "org/repo".', 200),
        title: str('Big toolbar title (default "Architecture map").', 200), intro: str('1–2 sentences shown first: what the system is and where to start.', 2000),
        id: str('Stable key for remembered pins (defaults to name).', 120) } },
      nodes: { type: 'array', minItems: 1, maxItems: LIMITS.nodes, items: node, description: 'Every box at every level; hierarchy through parent.' },
      edges: { type: 'array', maxItems: LIMITS.edges, items: edge, description: 'Relationships, each declared once between the most specific elements known.' },
      scenarios: { type: 'array', maxItems: LIMITS.scenarios, items: scenario, description: 'Dynamic diagrams / use cases: 2–4 key flows.' },
      schemas: { type: 'array', maxItems: LIMITS.schemas, items: DL.schema, description: 'Optional data layer: each data model (SQL schema, JSON Schema, ontology, JSON-LD context, bucket layout, queue messages) and the node it lives in. import_schema writes schemas, entities and relations from the source files.' },
      entities: { type: 'array', maxItems: LIMITS.entities, items: DL.entity, description: 'Tables, views, classes, objects, enums, buckets, messages, with their fields. With entities the explorer has a Data tab.' },
      relations: { type: 'array', maxItems: LIMITS.relations, items: DL.relation, description: 'Links between entities that are not a field\'s ref: contains, extends, maps, assoc.' },
      deployment,
      variants: { type: 'object', additionalProperties: true, description: 'Optional filter dimension (editions, runtime modes). Omit when there is none.', properties: {
        label: str('Name of the dimension.', 100),
        items: { type: 'array', maxItems: 10, items: { type: 'object', required: ['id'], additionalProperties: true, properties: { id: str('Variant id.', 120), name: str('Display name.', 100), short: str('Shorter name.', 40), tone: enumOr(E.tones, 'Colour tone.') } } } } },
      source: { type: 'object', additionalProperties: true, description: 'Links from path/line to the code.', properties: {
        repoUrl: str('Repository web URL, e.g. https://github.com/owner/repo.', 500), branch: str('Default "main".', 200),
        host: { type: 'string', enum: ['github', 'gitlab', 'bitbucket'] }, fileTemplate: str('URL template', 500), dirTemplate: str('URL template', 500), lineTemplate: str('URL template', 200), linkLabel: str('Link text', 100) } },
      view: { type: 'object', additionalProperties: true, properties: {
        startLevel: { type: 'integer', minimum: 1, maximum: 4, description: 'Open everything above this level (default 2).' },
        open: strList('Node ids to open instead (ancestors open too).', 100, 120),
        edges: { type: 'string', enum: ['orthogonal', 'straight'], description: 'Arrow style.' },
        theme: enumOr(E.themes, 'Default colour theme.'),
        icons: { type: 'string', enum: ['mono', 'brand'], description: 'How icons are coloured by default: mono (the colour of their box\'s text, the default) or brand (logos in their brand colours). The reader can switch.' },
        showIcons: { type: 'boolean', description: 'false: the page opens with icons hidden (default true).' } } },
      defaultPins: strList('5–10 node ids across levels for the Pinned board.', 50, 120),
      levelNames: { type: 'array', minItems: 4, maxItems: 4, items: { type: 'string', maxLength: 60 }, description: 'Rename the four levels.' },
      legend: { type: 'object', additionalProperties: { type: 'string', maxLength: 200 }, description: 'Legend label per kind or tone.' },
      icons: iconDefs,
      rdf: { type: 'object', additionalProperties: true, description: 'RDF export settings: base (IRI prefix of elements), prefixes (extension namespaces). Do not set vocab.', properties: {
        base: str('IRI prefix of every element.', 500), vocab: str('Replaces the c4: namespace. Leave it out.', 500),
        prefixes: { type: 'object', additionalProperties: { type: 'string', maxLength: 500 } } } },
    },
  };
}

const repoArgs = {
  repo: str('Public GitHub repository: "owner/name" or https://github.com/owner/name.', 300, { minLength: 3 }),
  ref: str('Branch, tag or commit sha. Default: the repository\'s default branch.', 200),
};

// the versions of a model, as the architecture-history skill writes them (arch-history.mjs timeline → history.json)
const history = { type: 'object', required: ['format', 'versions'], additionalProperties: true,
  description: 'Optional: the model\'s history.json from the architecture-history skill (format "c4-architecture-history"). Adds the timeline bar and compare mode. Omit it when you do not have one; never write one by hand.',
  properties: { format: { type: 'string', const: 'c4-architecture-history' }, versions: { type: 'array', minItems: 1, maxItems: 2000, items: { type: 'object' } } } };

export function toolSchemas() {
  const model = modelSchema();
  const E = template().enums;
  return {
    get_method: { type: 'object', additionalProperties: false, properties: {
      part: { type: 'string', enum: ['all', 'method', 'semantics', 'schema', 'ontology'], default: 'all', description: 'method: how to explore a repository and build the model · semantics: what C4 means by each element and diagram, and the rules a model conforms to (c4-semantics.md; read it before planning a model, not part of all) · schema: the MODEL fields (data-model.md) · ontology: the C4 ontology terms · all: everything (~40 KB).' } } },
    github_tree: { type: 'object', additionalProperties: false, required: ['repo'], properties: {
      ...repoArgs,
      path: str('Directory to list (repository-relative). Default: the root.', 1000),
      depth: { type: 'integer', minimum: 1, maximum: 20, default: 3, description: 'Levels below path to show.' },
      max_entries: { type: 'integer', minimum: 1, maximum: 2000, default: 400 },
      include_noise: { type: 'boolean', default: false, description: 'Also list inside vendored/generated directories (node_modules, dist, vendor, …).' } } },
    github_read_file: { type: 'object', additionalProperties: false, required: ['repo', 'path'], properties: {
      ...repoArgs,
      path: str('File path, repository-relative ("api/app/main.py").', 1000, { minLength: 1 }),
      start_line: { type: 'integer', minimum: 1, description: 'First line (1-based). Default 1.' },
      end_line: { type: 'integer', minimum: 1, description: 'Last line, inclusive. At most 1000 lines per call.' } } },
    github_search: { type: 'object', additionalProperties: false, required: ['repo', 'query'], properties: {
      ...repoArgs,
      query: str('Text to find (case-insensitive substring), or a JavaScript regular expression with regex: true.', 300, { minLength: 1 }),
      regex: { type: 'boolean', default: false }, case_sensitive: { type: 'boolean', default: false },
      path: str('Only under this directory.', 1000), glob: str('Only files matching this glob: "*.py", "src/**/*.ts", "*.{yml,yaml}".', 200),
      max_results: { type: 'integer', minimum: 1, maximum: 200, default: 50 },
      max_files: { type: 'integer', minimum: 1, maximum: 200, default: 80, description: 'Files to scan (small, shallow source files first).' } } },
    validate_model: { type: 'object', additionalProperties: false, required: ['model'], properties: {
      model,
      repo: str('Optional public GitHub repository ("owner/name") to check every node path and line against.', 300),
      ref: str('Branch, tag or sha for the path check. Default: model.source.branch, else the default branch.', 200),
      root: str('Directory the model\'s paths are relative to, when the project is a subdirectory of the repository.', 1000),
      shacl: { type: 'boolean', default: true, description: 'Validate the RDF graph against the ontology\'s SHACL shapes.' },
      layout: { type: 'boolean', default: true, description: 'Run the page\'s layout and report arrows that pass behind boxes or cross.' } } },
    export_rdf: { type: 'object', additionalProperties: false, required: ['model', 'format'], properties: {
      model, format: { type: 'string', enum: ['ttl', 'jsonld', 'nt', 'rete'], description: 'ttl Turtle · jsonld JSON-LD · nt N-Triples · rete a binary .rete file (returned as an embedded blob resource).' } } },
    model_from_rdf: { type: 'object', additionalProperties: false, required: ['text', 'format'], properties: {
      text: str('The graph: Turtle, JSON-LD or N-Triples text; for format rete, the file as base64.', LIMITS.rdfTextChars, { minLength: 1 }),
      format: { type: 'string', enum: ['nt', 'ttl', 'jsonld', 'rete'] } } },
    show_explorer: { type: 'object', additionalProperties: false, required: ['model'], properties: {
      model,
      view: { type: 'object', additionalProperties: false, description: 'Optional starting view.', properties: {
        level: { type: 'integer', minimum: 1, maximum: 4, description: 'Open the map to this level.' },
        open: strList('Node ids to open (their ancestors open too).', 50, 120),
        select: str('Node id to select (its details panel opens).', 120),
        tab: { type: 'string', enum: ['map', 'pins', 'dynamic', 'data'], description: 'map, Pinned board, Dynamic diagrams, or Data (the schemas, entities and fields; only with entities).' },
        entity: str('Data view: an entity id, or "<entity id>.<field name>", to select (opens the Data tab).', 400),
        scenario: str('Scenario id to show in the Dynamic tab.', 120),
        style: { type: 'string', enum: ['collab', 'seq', 'list'], description: 'Dynamic diagram style: collaboration, sequence, step list.' },
        theme: enumOr(E.themes, 'Colour theme for this view.'),
        flows: strList('Scenario ids to paint on the map, each in its colour (the flows overlay).', 20, 120) } },
      history } },
    build_explorer_page: { type: 'object', additionalProperties: false, required: ['model'], properties: { model, history } },
    import_schema: importSchemaArgs(model),
  };
}

// import_schema: schema sources (as text, e.g. read with github_read_file) → schemas, entities, relations
function importSchemaArgs(model) {
  const format = { type: 'string', enum: IMPORT_FORMATS, default: 'auto', description: 'sql (PostgreSQL, MySQL, SQLite DDL) · json-schema · openapi (OpenAPI 3 / Swagger 2 as JSON) · turtle / ntriples / jsonld (OWL, RDFS, SHACL, SKOS) · jsonld-context (a file with only "@context") · auto: from path and content.' };
  const path = str('Repository-relative path of the file, as read ("db/migrations/001_init.sql"): fills path and line in the result and helps tell the format. Without it the result has no path or line.', 1000);
  const perSchema = (description) => ({ anyOf: [{ type: 'string', maxLength: 300 }, { type: 'object', additionalProperties: { type: 'string', maxLength: 300 } }],
    description: description + ' A string for all schemas, or { "<kind | format | file name | schema id>": value } when the call makes several (e.g. { "sql": "postgres", "ttl": "api" }).' });
  return { type: 'object', additionalProperties: false, properties: {
    text: str('One schema file: SQL DDL (CREATE TABLE / TYPE / INDEX / VIEW, ALTER TABLE), a JSON Schema, an OpenAPI document in JSON, an OWL / RDFS / SHACL ontology in Turtle, N-Triples or JSON-LD, or a JSON-LD context. YAML is not read here: convert it to JSON first. Use sources for several files.', LIMITS.schemaTextChars, { minLength: 1 }),
    format, path,
    sources: { type: 'array', minItems: 1, maxItems: LIMITS.sources, description: 'Several files in one call, instead of text: SQL migrations in order (applied one after another), an ontology with its SHACL shapes, a JSON-LD context with the ontology whose terms it uses, JSON Schemas that $ref each other. Links between the files are found (maps relations, refs).',
      items: { type: 'object', required: ['text'], additionalProperties: false, properties: { text: str('The file\'s text.', LIMITS.schemaTextChars, { minLength: 1 }), format, path } } },
    schema: perSchema('Schema id (default: db for SQL, the ontology\'s prefix, the API title, the file name).'),
    name: perSchema('Schema name (default: "PostgreSQL schema", the ontology or API title).'),
    in: perSchema('Node id of the model where the schema lives: the store (postgres), or the container / component for an API payload or an in-process format.'),
    desc: perSchema('Schema description (default: the file\'s leading comment, or the ontology / API description).'),
    id_prefix: perSchema('Prefix for the entity ids of a schema (ids that clash across schemas get "<schema>-" anyway).'),
    match_names: { type: 'boolean', default: false, description: 'Also link tables and JSON objects to ontology classes (and columns to properties) whose names match (users ↔ iat:User, task_id ↔ iat:task). Off: only links by IRI and "maps: <term>" markers in SQL comments.' },
    guess_refs: { type: 'boolean', default: true, description: 'Inside a JSON Schema / OpenAPI, image_id holds the id of the object named Image (a soft ref).' },
    model: { ...model, description: 'Optional: the current MODEL. The answer then also lists the drift between the source and the entities the model has for that schema, and validates the model with the imported data layer merged in.' },
  } };
}
