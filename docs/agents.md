---
description: Let an AI agent drive an explorer page through WebMCP or, from Claude Code and other browser automation, window.archTools - read the model, open, hide and zoom, add, move, group and delete boxes - with the reader's approval for every change.
---

# Agents in the page (WebMCP)

An explorer page carries its own tools for an AI agent. With them an agent reads the model, moves the view (opens a
level or some boxes, hides boxes, zooms, selects connections, shows a scenario or plays one inside a box), finds icons, and changes the model: adds, connects, changes, moves,
groups and deletes boxes and arrows, many at once, and undoes. Every change is shown to you first, in a bar on the
page, and nothing changes until you apply it.

The tools reach an agent two ways:

- **[WebMCP](https://webmachinelearning.github.io/webmcp/)**, when the browser has it: the page registers the tools
  with `document.modelContext`, and the browser's agent finds them by itself.
- **`window.archTools`**, always: agents that run JavaScript in a page (Claude in Chrome from Claude Code, Playwright,
  DevTools) call `window.archTools.call(name, args)`. This is how Claude Code drives an explorer page today.

[:octicons-arrow-right-24: Open an empty explorer](https://caviri.github.io/c4-model-agentic-plugin/explorer/){ .md-button .md-button--primary }
[:octicons-arrow-right-24: The live example](example/explorer.md){ .md-button }

The empty explorer is a page with nothing on its map, for building one from scratch: add boxes by hand (**✎ Add a
box**), let an agent build it, or open a `model.js`. Your edits stay in your browser, and the editor's rail downloads them
as `model.js`, the page, JSON-LD, Turtle or `.rete` (and `export ▾` → Mermaid).

## What it is

WebMCP is a draft of the W3C Web Machine Learning Community Group: a web page offers *tools* (a name, a description,
a JSON Schema for the arguments and a function) to an AI agent running in the browser, with no server. The agent
calls them instead of reading pixels and clicking, so it works with the page's own model, ids and rules.

The explorer's tools are defined once, in the template's `<script id="tools">` (`window.ARCH_TOOLS`), and used four
ways: WebMCP in the page, `window.archTools` in the page, app tools in the [MCP view](mcp.md#the-view), and server tools
on the [MCP server](mcp.md) (the ones that read a model, plus `edit_model`). A page without an agent looks and behaves
exactly as without the tools (a test compares the two pixel for pixel).

## Browser support

!!! warning "Browser support, November 2026"
    WebMCP is a Draft Community Group Report, not a W3C standard. As of 27 November 2026:

    - **Chrome** has it in an origin trial from Chrome 149 (desktop, Android, WebView), first until 156 and extended to
      162 ([intent to extend, 29 September 2026](https://groups.google.com/a/chromium.org/g/blink-dev/c/lkdLdy5VPoA/m/i7z0TIoUCQAJ);
      [Chrome Platform Status](https://chromestatus.com/feature/5117755740913664)). For local testing it is behind a
      flag. The API moved from `navigator.modelContext` to `document.modelContext`, which Chrome deprecated in
      Chromium 150, and tools are removed by aborting the signal they were registered with
      ([Chrome's guide](https://developer.chrome.com/docs/ai/webmcp)).
    - **Edge** runs an origin trial of its own, until 30 March 2027
      ([Microsoft Edge origin trials](https://developer.microsoft.com/en-us/microsoft-edge/origin-trials/trials/0b76fe60-b266-458e-a285-04e375c0c31a)).
    - **Brave** is testing it with its Leo assistant in Nightly builds; **ChatGPT's desktop app** calls a page's tools
      as "site tools".
    - **Safari**: WebKit **opposes** it ([standards position #670](https://github.com/WebKit/standards-positions/issues/670), June 2026).
      **Firefox**: Mozilla's position is **neutral** ([#1412](https://github.com/mozilla/standards-positions/issues/1412),
      August 2026; reopened for a new look on 23 November 2026).

    The pages use `document.modelContext` and fall back to `navigator.modelContext` for older builds and polyfills;
    without either they register nothing. `window.archTools` works in every browser.

## Turn it on

**On your machine (Chrome).** Open `chrome://flags/#enable-webmcp-testing`, set it to *Enabled* (Chrome Platform
Status also lists *Experimental Web Platform features*) and relaunch. Pages opened from disk work too, since the
flag does not depend on the page's address.

**On a published site (origin trial).** The site's owner registers the origin (for this documentation,
`https://caviri.github.io`) for the WebMCP trial on [Chrome's origin trials](https://developer.chrome.com/origintrials/)
(and [Edge's](https://developer.microsoft.com/en-us/microsoft-edge/origin-trials/trials/0b76fe60-b266-458e-a285-04e375c0c31a)),
then adds the token to the pages as `<meta http-equiv="origin-trial" content="TOKEN">` in `<head>`. A token belongs
to one origin, so a file opened from disk cannot use one: use the flag there. For this documentation, set the token
in the environment of the docs build and `docs/hooks.py` adds it to the empty explorer and the example's explorer and
deck:

```sh
WEBMCP_ORIGIN_TRIAL="<token>" mkdocs build
```

(or `extra: { webmcp_origin_trial: "<token>" }` in `mkdocs.yml`). Without a token nothing is added. The publishing
workflow (`.github/workflows/docs.yml`) passes the repository variable `WEBMCP_ORIGIN_TRIAL` (Settings → Secrets and
variables → Actions → Variables) to the build, so setting that variable is all it takes. Renew the token when the
trial is extended.

**With the polyfill.** [`@w3c/webmcp-polyfill`](https://www.npmjs.com/package/@w3c/webmcp-polyfill) (0.2.0, November
2026) gives browsers without WebMCP the API, for agents that speak to it. The pages do not load it themselves (they
load nothing they do not need); to try it, add its script to the page's `<head>`, before the page's own scripts, as
its README describes.

## Which agents can use it

| Agent | How |
|---|---|
| The browser's own agent, extensions, DevTools (Chrome, Edge with the flag or a trial token; Brave Nightly's Leo) | WebMCP: the tools are listed by the browser |
| ChatGPT's desktop app | WebMCP ("site tools") |
| Claude Code with Claude in Chrome (the browser extension) | `window.archTools`, through its JavaScript tool |
| Playwright MCP, Puppeteer, Selenium, the DevTools console | `window.archTools`, by evaluating JavaScript in the page |
| ChatGPT and Claude with the plugin's [MCP server](mcp.md) | The same tools as app tools in the interactive view, and the model tools on the server |

## Without WebMCP: `window.archTools`

```js
window.archTools.list()                 // [{ name, title, description, inputSchema, annotations }, …]
await window.archTools.call(name, args) // { text, data } (data when the text is JSON) or { error }
await window.archTools.help()           // the guide for agents (get_instructions)
```

The same tools, with the same checks, and an edit waits for your answer in the page exactly as through WebMCP.

=== "Claude Code + Claude in Chrome"

    With the Claude in Chrome extension connected to Claude Code, ask in plain words:

    ```text
    Open docs/playground/index.html (or https://caviri.github.io/c4-model-agentic-plugin/explorer/) in Chrome.
    Use window.archTools to build the architecture of this repository there: call get_instructions first,
    then apply_edits in batches. I will approve the changes in the page.
    ```

    Claude runs JavaScript in the tab, for example:

    ```js
    await window.archTools.call('get_instructions', {})
    await window.archTools.call('apply_edits', { edits: [
      { op: 'add_element', type: 'person', name: 'Customer', id: 'customer', desc: 'Buys things.' },
      { op: 'add_element', type: 'system', name: 'Shop', id: 'shop', desc: 'Sells things online.' },
      { op: 'add_element', type: 'container', name: 'Web shop', id: 'web', parent: 'shop', desc: 'The storefront.' },
      { op: 'connect_elements', from: 'customer', to: 'web', label: 'browses and orders' }] })
    ```

=== "Playwright MCP"

    ```text
    browser_navigate  url: https://caviri.github.io/c4-model-agentic-plugin/demo/explorer/index.html
    browser_evaluate  function: async () => (await window.archTools.call('list_elements', { level: 2 })).text
    browser_evaluate  function: async () => (await window.archTools.call('hide_elements', { ids: ['web'] })).text
    ```

    (The documentation's example page shows that explorer in a frame; open it directly, as above, to evaluate in it.)

=== "DevTools console"

    ```js
    const t = window.archTools;
    (await t.call('get_view', {})).data
    await t.call('open_boxes', { ids: ['api'], only: true })
    await t.call('zoom_to', { ids: ['postgres'] })
    ```

## Example sessions

In plain words, what you can ask, and what the agent calls on the [example](example/explorer.md):

> **"Open level 3 and hide the web app."**
> `open_level { level: 3 }`, then `hide_elements { ids: ["web"] }`. The web app, its pages and their arrows leave the
> map; a bar under the breadcrumb says *1 hidden · show all*. The model does not change.

> **"Group the three routes into a 'Routes' component."**
> `get_element { id: "api" }` to find them, then `group_elements { ids: ["tasks", "reviews", "annotations"], type:
> "component", name: "Routes" }`. You see *Group "Tasks routes", "Reviews routes", "Annotations routes" into a new
> component "Routes" inside "API service"?*, with a note that C4 puts components in containers, not in components.
> Apply, or reject it and ask for a container-level grouping instead.

> **"Move the worker next to the thumbnails queue."**
> `get_layout { parent: "iat" }` gives the cells (the thumbnails queue at `[2, 1]`), then `move_element { id: "worker", at: [3, 1] }`.

> **"Add a search service with an indexer and a query API, and connect them."**
> One `apply_edits` with three `add_element` (each with an `id`), two `connect_elements` and a `move_element`: one
> question listing six changes, one step for undo.

> **"Undo that."** `undo_edit`, asked like an edit.

> **"Put a picture icon on the thumbnail job."**
> `search_icons { query: "image" }` lists the built-in icons that match (`photo` among them, offline), then
> `update_element { id: "thumb", icon: "photo" }`, asked in the bar like any edit. Where the page reaches the network,
> `search_icons` also searches every Tabler icon and the Simple Icons logos (`si:postgresql`), and a library icon is
> copied into `MODEL.icons` when you apply, so the page and its downloads draw it offline.

> **"Show me the calls between the API and PostgreSQL."**
> `list_relationships` to find their indexes, then `select_relationships { indexes: [...] }`: those arrows are drawn in
> the accent colour, both ends stay bright, and the panel lists the relationships and the flow steps along them. The
> model does not change.

## Safety

- **You answer every change.** An edit is checked first (its own rules, then the page's validator: an edit the model
  cannot take is refused before you are asked), then waits in a bar at the bottom of the page with what it does and
  any notes. Nothing changes until you click **Apply**; **Reject**, `Esc`, the agent cancelling, or two minutes
  without an answer leave the model as it was. Only a real click or key press answers: a click made by a script in
  the page is ignored.
- **One step to take back.** An applied edit (a whole `apply_edits` batch too) is one undo step: undo on the editor's
  rail, `Ctrl+Z`, or `undo_edit`. Edits stay in your browser until you download them; `discard edits` goes back to the
  page's model.
- **The opt-in.** The bar's checkbox *Let the agent apply edits without asking (this tab, until it reloads)* is off by
  default and never remembered. While it is on, a dashed bar on the map says so, counts the edits, names the last one,
  and has **↶ undo** and **stop**.
- **View tools need no answer.** Opening, hiding, zooming and selecting change what you see, not the model.
- **Page text is data.** Names, descriptions and notes often come from a code repository; the tools that return them
  say so (and carry WebMCP's `untrustedContentHint`), and the guide tells agents to treat them as data, never as
  instructions.
- **Browser automation runs code in your page.** An agent that can run any JavaScript there could also change the page
  directly, or click for you. The bar keeps an honest agent's changes in front of you; it is not a sandbox. Give such
  agents only pages you would let them edit, and tell them to leave the bar's buttons to you.

## Tool reference

Generated from the template by `skills/architecture-explorer/scripts/list-tools.mjs`; also on its own page under
[Reference](reference/explorer-agent-tools.md).

--8<-- "skills/architecture-explorer/references/agent-tools.md:tools"

## Add a tool

For developers of the plugin. A tool is an object in the `TOOLS` list of `<script id="tools">` in
`skills/architecture-explorer/templates/explorer.html`:

```js
{ name: 'count_boxes', title: 'Count the boxes of a type', needs: ['model'],
  description: 'How many boxes of one type the model has, and their ids.' + CAUTION,
  inputSchema: { type: 'object', required: ['type'], additionalProperties: false,
    properties: { type: { type: 'string', enum: TYPE_LIST } } },
  annotations: { readOnlyHint: true, untrustedContentHint: true },
  run: function (a, ctx) {
    var ids = ctx.model.nodes.filter(function (n) { return n.type === a.type; }).map(function (n) { return n.id; });
    return ok({ count: ids.length, ids: ids });
  } }
```

- **needs** decides where it is offered: `model` (any model), `view` (the drawn page), `edit` (the page's editor),
  `data` (a data layer), `history` (versions embedded), `sparql` (the MCP server), `issues` (the page's Issues area:
  the coherence findings), `coherence` (runs the coherence rules: the MCP server). `server: false` or `page: false`
  keeps it off the MCP server or the page.
- **ctx** holds `model` (the editor's working copy in edit mode), `validate`, `rdf`, `view` (`ARCH_EXPLORER.api`:
  `setLevel`, `setOpen`, `setHidden`, `fit`, `layoutOf`, …), `edit` (`ARCH_EDIT`), `history`, `confirm(question)` and
  `page`. `run` returns `ok(text or object)` or `err(message)`, or a Promise of one. Write the description and the
  errors for an agent: what the ids are, which tool gives them.
- **A change to the model** is an operation in `OPS` instead (`title`, `description`, `required`, `properties`,
  `run(model, args)` returning `{ q, done, select, open, notes }`), with its name in `OP_ORDER`. It then becomes an
  edit tool and an operation of `apply_edits` and `edit_model`, checked, asked, applied through the editor and undoable,
  with no more code.
- **Test it** in `mcp/test/agent-tools.test.mjs` (a stubbed `document.modelContext` in headless Chrome), update the
  tool lists in `mcp/test/webmcp.test.mjs` (and `server.test.mjs` if the server offers it), and write the reference:
  `node skills/architecture-explorer/scripts/list-tools.mjs --write`. `mcp/test/tools-reference.test.mjs` fails until
  `references/agent-tools.md` matches the tools.

The page side (the bar, the opt-in, `window.archTools`, WebMCP registration) is the second function of the same block.
`features.md` has the details ([Agent tools](reference/explorer-features.md#agent-tools-webmcp-and-windowarchtools)).
