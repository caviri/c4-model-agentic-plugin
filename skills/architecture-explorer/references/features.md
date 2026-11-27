# Explorer features, layout, extension, and diagram guidance

The explorer is one HTML file made of five main script blocks: `model` (the data), `validator`, `core` (layout, edge lifting and routing, and the Data view's layout and lines, no DOM), `rdf` (RDF mapping, no DOM) and `engine` (rendering and interaction, SVG), plus `icons` (the built-in icon set and the icon helpers, no DOM), `icon-data` (library icons the build resolved), `mermaid` (the map as Mermaid text and back, no DOM), `editor`, `history` and `tools`. No build step, no libraries. It runs from `file://`. The scripts in `scripts/` run the `validator`, `core`, `rdf` and `mermaid` blocks of a page in Node, so command-line checks see exactly what the browser computes.

## What the page does

### Map view (default)

- **Nested boxes.** The map starts at `view.startLevel`. A box with children shows a `+ N inside` badge; clicking the badge or double-clicking the box opens it in place, and its children appear inside a dashed boundary. `− close` collapses it and everything opened below it. Layout and camera animate (skipped under `prefers-reduced-motion`).
- **Level buttons** `L1`–`L4` (keys `1`–`4`) open every box above that level and fit the result. Only levels that exist in the model are shown. The highlighted button follows what is actually open.
- **Edge lifting.** Each edge is declared once, between specific elements. It is drawn between the nearest visible ancestors of its ends, so closed boxes carry the relationships of their contents. Edges that land on the same pair merge into one arrow, labelled with the edges' `summary` if one is given, else `first label +N`. An edge that ends up inside a single box is hidden.
- **Arrow style.** `edges` in the toolbar (`E`) switches between right-angled arrows that run in the gutters on separate lanes (default) and straight ones. See "Arrow styles".
- **Arrow routing (straight style).** An arrow is a straight line between box centres unless a closed box lies on it; then it bends around the corners of the boxes in the way, with rounded bends. See "How layout is decided".
- **Lifecycles.** Boxes of type `state` are drawn as pills (dot = initial, double border = final), their transitions as arrows, a self-transition as a loop.
- **Images.** A box with `images` carries a picture badge with the count (bottom left; on a state, on its bottom edge; on an open box, in its header). A click opens the first image in the lightbox. See "Images".
- **Icons.** A box, an arrow, a schema, an entity or a scenario with an `icon` shows it: before the tag of a closed box, before the title of an open one, at the start of an arrow's label (a small round badge at its middle when labels are off), next to the label on IN / OUT rows. See "Icons".
- **Flows.** `flows ▾` in the toolbar (`W`) paints scenarios on the map, each in its colour. See "Flows on the map".
- **Selection.** Clicking a box selects it and the panel shows its details. Clicking empty canvas or `Esc` clears it.
  - **Several boxes.** Ctrl + click (⌘ + click on macOS, where Ctrl + click opens the context menu; Shift + click works everywhere) adds a box to the selection or takes it out; a plain click selects only that box again. From the keyboard: Ctrl / ⌘ / Shift + `Enter` on a focused box. Works on the Map and the Pinned board; the Dynamic view keeps a single selection. The panel then lists the selected boxes (click one to centre it, `×` to take it out), the relationships between them, and what they use and are used by together; `P` or "Pin all" pins every selected box (or unpins them all when all are pinned).
  - **Connections.** A click on an IN or OUT row (labels in the boxes), or Ctrl / ⌘ / Shift + click on an arrow, selects connections rather than boxes. See "Selecting connections".
  - **What stays bright.** The selected boxes, everything inside them, and every box at the other end of one of their visible (possibly merged) arrows keep full strength, with the union taken for several selected boxes. Their arrows are drawn thicker and their labels in full (a folded label is revealed). Every other box, arrow and label fades. An open box around a bright box fades only a little, so its frame and title still give context. Fading is opacity only, so it reads the same in light and dark themes; a theme can tune it with `--dim-node` (default .3), `--dim-frame` (.85) and `--dim-edge` (.16).
- **Pan and zoom.** Drag to pan, wheel or pinch to zoom at the pointer, `+` / `−` / fit buttons, `F` to fit. Below 34% zoom, sub-lines, arrow labels and variant dots hide to keep the overview legible.
- **Hiding boxes.** "Hide on the map" in a box's panel (or "Hide all on the map" with several selected), or `X`, leaves the selected boxes out of the map: a view filter, the model does not change. A hidden box is not drawn, nor anything inside it, and every relationship with an end in it is left out (it is not moved onto the open box around it, which would claim that box has it; the panel's Uses / Used by lists still name it). The rest is laid out again without it, and a fitted map is fitted again. A bar under the breadcrumb says `N hidden ▾ · show all`: `▾` lists them, each with **show**; **show all** or `Shift+X` brings them all back. Anything that shows a box (search, a link in the panel, `focus_element`, `zoom_to`, going to a change) shows it again. The minimap and the Mermaid text follow (the text's `%% c4-explorer:` line says `hidden=…`, so an edited text reads back without taking the hidden boxes for removed ones); the Pinned board, the Dynamic view and the Data view do not. In the URL as `hide=web,minio`; for scripts `ARCH_EXPLORER.api.hidden()` and `setHidden(ids, hide)`.
- **Minimap** (bottom left, hidden on phones) shows all visible boxes and the viewport (a tinted frame). Press anywhere on it to move the view there, then drag to move it along; grabbed inside the frame, the frame keeps the spot where it was grabbed (mouse, touch and pen). The Data view's minimap works the same. The `–` button in its corner (or `O`) minimizes it to a small `▣ minimap` chip that brings it back; the hint line then moves left. Remembered per browser and written to the URL (`mm=min`).
- **Breadcrumb** (top left) lists what is open, or what is selected.
- **Arrow labels**: the `labels` button or `L` cycles between labels on the arrows (the default), labels in the boxes (the button reads `labels: in boxes`; see "Labels in the boxes") and no labels. On the arrows, a label is one line up to 16 characters, else two lines of up to 20, and is slid along its arrow to avoid boxes, the header (title strip and buttons) of open boxes, and other labels.
  - **Placement order.** Labels of the selected box's arrows are placed first and are always drawn in full. The others follow, the most constrained first (fewest spots clear of boxes), so long arrows with many possible spots give way to short ones.
  - **Decluttering.** A label that would still overlap another label, a box or an open box's header is not drawn in full. Its arrow carries a small `···` marker instead (in the arrow's colour, on a free spot of the arrow). The full label appears there, above everything else, while the pointer is on the arrow or the marker; clicking or tapping either keeps it shown until the next click elsewhere; selecting either end box shows it in full. A label is never hidden without a marker. Markers follow the `labels` toggle and the low-zoom rule.
  - Busy gutters are widened before anything is folded (see "How layout is decided", step 3), so markers are the exception. `check-model.mjs` counts them per group.

### Details panel

Right column on desktop, bottom sheet under 820 px. **Folding it away**: the handle on the right edge of the views (`›`, or `I`) hides the panel, so the map, the Pinned board, the Dynamic view and the history bar get the whole width; the map keeps what it showed (re-fitted if it was fitted, else the same centre and zoom, animated unless the reader asks for reduced motion). Folded, the handle reads `‹ details` and carries a dot while something is selected. The panel does **not** reopen by itself when a box is selected: the reader folded it to make room and selects boxes all the time, so it stays folded until the handle or `I` brings it back. Under 820 px the same state folds the bottom sheet to one line (`details ▴`); a click anywhere on that line unfolds it. Remembered per browser and written to the URL (`panel=closed`). For the selected box: ancestor breadcrumb (clickable), level and tag, name, `sub`, `desc`, `notes`, action buttons (open/close, show on map, pin), technology chips, variant chips, source path and link, children, and **Uses / Used by** lists (**Transitions to / Reached from** for a state). Those lists include the relationships of everything inside the box and say which inner element each comes from; every entry navigates to the other end.

A box with images shows them as a gallery (see "Images"); so does a relationship with images, in the panel of either end box.

With several boxes selected: the selected boxes (each entry centres its box, `×` takes it out), **Pin all / Unpin all**, **Show all on map**, **Clear selection**, **Between them** (relationships from inside one selected box to inside another), and **Together they use / Together they are used by** (relationships with one end inside the selection and the other outside it, naming the inner element).

With nothing selected the panel shows `project.intro`, node counts per level, the key reference, a legend built from the kinds actually used, and an explanation of the variant filter.

### Images

Pictures on a box, an arrow, a scenario or a step (`images` in data-model.md): screenshots of what a user sees, diagrams, photos, or mock-ups marked `illustrative`.

- **Gallery.** In the details panel: each picture with its caption, its credit, its kind and, for a mock-up, an orange **illustrative** label. A picture that cannot be shown here (a missing file, a dead link) becomes a card with its alt text and why.
- **Lightbox.** A click on a picture, or on a box's picture badge, shows it large with its caption, credit and alt text: `←` `→` (or the ‹ › buttons) move through the list, `Esc`, ✕ or a click outside closes it and the focus goes back to what opened it. While it is open, `Tab` stays inside it and no page shortcut fires. It is a layer of the page, not a browser dialog, so nothing blocks scripts.
- **Dynamic view.** A scenario's images are in the panel under its use case; a step's images (what the user sees there) appear while that step is current, and in the panel of the sequence inside a box.
- **Files and policies.** Relative paths load from next to the page (the build copies them there); `https` URLs load from the web; data URIs are in the page. `window.ARCH_IMAGE_POLICY = 'embedded'` (the plugin's MCP view sets it) draws data URIs only: a web image is a card with an **open ↗** link, a file a card saying it is not available there. Themes do not recolour images; the gallery and lightbox frame them on `--code-bg`.
- For scripts and the editor: `window.archImages` (`KINDS`, `TYPES`, `MAX_EMBED` 400 KB, `srcKind(src)`, `check(image)` → `{ errors, warnings }`, `fromFile(file, max)` → a Promise of `{ src: data URI, bytes, type, name }`), `window.validateArchImage(image)`, and `ARCH_EXPLORER.api.openImages(ref, i)` / `closeImages()` with `ref` = `n:<node id>`, `e:<edge index>`, `s:<scenario index>` or `st:<scenario index>:<step index>`.

### Search

`/` focuses the search box. It matches name, tag, path, sub-line and tech, and with a data layer entities (name, id, kind, IRI) and fields (name, type, IRI, or `entity.field`), lists up to 16 hits with their level and ancestry (an entity or field with its schema and where it lives; the Data view lists them first), supports arrow keys and Enter, and reveals the hit: opens its ancestors, selects it, centres the camera.

### Variant filter

Present only when `MODEL.variants` exists. Each box carries one dot per variant (filled when the element exists in it). Choosing a variant in the toolbar fades boxes and arrows that do not belong to it, dims the matching entries in the panel lists, and removes the other steps from dynamic diagrams. Arrows that exist only in some variants are dashed and take that variant's tone.

### Pinned board

A second view (`B`). Pin any box with `P` or the panel button. The board draws one lane per level with only the pinned boxes and the relationships between them, each edge lifted to its nearest pinned ancestor. This lets a reader compose a cross-level diagram, for example two externals, one container and three functions. Cards have `▲` (replace by parent), `▼` (replace by children) and `× unpin`. Pins persist in `localStorage` per project; `default pins` restores `MODEL.defaultPins`, `clear` empties the board.

### Dynamic diagrams

A third view (`D`), present only when `MODEL.scenarios` is non-empty. For the chosen scenario:

- **Its flow colour.** Every scenario has a colour (data-model.md, "Flow colours"): its arrows, step numbers, current step and the highlighted participants are drawn in it, and a swatch next to the picker shows it. The ☰ list gives each scenario its swatch; a step only in some variants keeps its variant's tone.

- **Scenario** from the drop-down, or **☰ all scenarios** (`S`): a modal listing every scenario with its `desc`, the elements it passes through at the container level, and its length. Write a `desc` for every scenario; the modal is where readers choose by it.
- **Draw at** `L1`–`L4`, `map` (whatever is open on the map) or `pins` (your pinned boxes). Steps are lifted to that granularity; steps internal to one box are folded and counted; consecutive steps between the same pair merge.
- **As** a collaboration diagram (boxes in columns by call depth, numbered arrows), a sequence diagram (sticky participant header and sticky step list), or a step table. Collaboration is the default at L1 and L2; from L3 on, and for `map` and `pins`, the sequence diagram is the default until the reader picks a style.
- Collaboration columns follow message flow: the first sender is column 0 and each receiver sits one column right of whoever first sent to it. A participant that first appears as a sender (a worker picking up a job) is placed one column left of what it sends to. This only reads well if steps are written in the direction messages travel.
- **Step through** with `◀ ▶`, arrow keys, clicking any step, or `play` / space (1.5 s per step). The panel shows the current step, its variants and the underlying raw interactions with source paths; each links back to the map.
- **Zoom** with the map's `+` `−` `⤢` buttons (bottom right), the keys `+` `−` `F` and `0` (100 %), and a pinch on touch. Fit (`F`, `⤢`) is the view before any zoom: the collaboration diagram fitted in the view, the sequence fitted to its width (or centred). The **collaboration** diagram zooms like the map: the wheel zooms at the pointer (sideways it pans), a drag pans when zoomed, from half the fit to 250 % of its own size. The **sequence** diagram keeps the wheel for scrolling its steps; Ctrl + wheel (a trackpad pinch) zooms at the pointer, a mouse drag scrolls it when zoomed. It scales as a whole, so the sticky participant header and step column stay aligned with their lanes; from 50 % (smaller, the names are no longer readable) to 250 %, or less where the step column would take more than half the view. The **step table** has the same buttons for its text size (70 % to 200 %; Ctrl + wheel, pinch), since the table always fills the width and only the text needs to change. The zoom is kept while stepping and playing: when zoomed in, the current step (its arrow, label and both boxes; its row and message) is brought into view as it changes. A new scenario, level or style fits again. In the URL as `dynzoom=2` (× the fit); `ARCH_EXPLORER.api.dynZoom()` and `setDynZoom(s)`, and `show_scenario`'s `zoom`. `export ▾` → **This view** still saves the whole diagram, whatever the zoom.

### Flows on the map

`flows ▾` in the toolbar (or `W`) lists every scenario with its colour; tick one or several (or **all** / **none**) and their steps are painted on the map.

- **What is painted.** Each flow's steps are lifted to the boxes the map shows, exactly as the Dynamic view does at `map`: a step that stays inside one box folds away, consecutive steps between the same two boxes merge, and the numbering is the Dynamic view's at `map`. Each step paints the arrow it travels along, in either direction, with a band in the flow's colour **under** the arrow; the arrow keeps its own colour on top (so compare mode's added, removed and changed arrows still read). A step between two boxes that no arrow joins is a dotted line in the flow's colour.
- **Step numbers.** Each flow puts a chip on the arrow, near where the arrow starts, with its step numbers there (`2·6`; `↩3` when the step runs against the arrow, such as a reply; `1·4…11` when there are many). Chips are hidden below 34 % zoom, like labels.
- **Shared arrows: stripes.** When several flows use one arrow, its band is divided into stripes, each flow taking every n-th 14 px dash, and their chips sit side by side. Stripes keep the arrow at its own width and in its own lane: right-angled arrows run 9 px apart in the gutters, so parallel offset lanes would spill onto the neighbouring arrows and read as arrows of their own. The chips keep the flows apart where colours are hard to tell (and for readers who do not see the colours).
- **Legend.** A box at the top right of the map (bottom left under 820 px) lists the flows on, with their step counts at this level, **Dynamic ›** (the same scenario in the Dynamic view drawn at `map`, so the numbers match) and **×** to take one off; **clear** turns them all off. Its **–** button folds it to a one-line chip (the flows' colours and `FLOWS · 3 +`; a click unfolds it). Folded or not is remembered per browser and written to the URL (`legend=min`; `legend=full` unfolds it); until the reader or the URL chooses, it follows the width: folded under 820 px, where unfolded it would take much of the map.
- **Room for the legend.** Fitting the map (`F`, the fit button, a level, the first view) and centring it on a box keep the boxes clear of what lies on top of the map: the legend, the minimap or its chip, the zoom buttons and the breadcrumb. Each is kept clear either beside or above / below the boxes, whichever leaves them largest; where nothing covers the boxes, the fit is the plain centred one, and on a map too small for the usual margin the margin shrinks first. A fitted map is fitted again when the legend appears, goes, folds or unfolds, and when the map changes size (the window, the panel, the history bar); a map you panned or zoomed stays as you left it.
- **Fading.** With nothing selected, the boxes the flows pass through and their arrows stay bright and the rest fades, as with a selection; their labels are placed first and in full. With a selection, the selection decides, and the bands and chips on arrows it fades fade too. Opening or closing boxes, the variant filter and the level buttons recompute the steps.
- **Off.** **none**, **clear** or the last × removes every band, chip and fade. The state is `#flows=annotate,review` in the URL (so `screenshot.mjs` can draw it), the tool `show_flows`, and `ARCH_EXPLORER.api.setFlows(ids)`; the legend's fold is `ARCH_EXPLORER.api.setFlowLegend(folded)` and `flowLegendFolded()`.

### Sequence inside a box (map)

Present only when `MODEL.scenarios` is non-empty; no model fields are needed. An open box that some scenario passes through gets a `⇅ sequence` button in its header. It replaces the children drawn as boxes with a sequence diagram of one scenario, in place on the map, so the reader sees what happens inside a container without leaving it.

- **Lifelines** are the box's children that take part in the scenario, plus the outside elements it talks to, as dashed grey cards: callers on the left, callees on the right. Outside elements are named as the map currently shows them (a closed container stands for everything in it).
- **Messages** are the scenario steps that cross the box's border or run between two of its children, lifted to those lifelines, drawn in the scenario's flow colour. Steps that stay inside one child are folded and counted in the scenario bar; consecutive steps between the same two lifelines merge.
- **Scenario bar** `‹ ›` cycles through the scenarios that pass through this box. The details panel lists them too ("Sequence inside").
- **Click a message** to pick it: the panel shows the step, its underlying interactions with source paths, `◀ ▶` and **Open in Dynamic** (the same scenario on the Dynamic tab, one level below the box, on that step). `←` `→` step, `Esc` clears.
- **▶ play** in the scenario bar (or space once a message is picked) walks through the messages, one every 1.5 s, panning the map to keep the current one in view. Any other action stops it.
- **Click a lifeline card** to select that element. A selected element keeps its own messages bright and fades the rest. Its panel offers `⇅ Sequence inside` again, which drills down: the child shows its own sequence and the parent goes back to boxes.
- `▦ boxes` goes back to the children as boxes, `− close` or a double-click closes the box, `S` toggles the selected box, and a level button (`1`–`4`) resets every box to boxes.
- For layout and arrows a box showing its sequence counts as closed: map arrows attach to its border and route around it.

### Labels in the boxes (IN and OUT)

The second setting of the `labels` button (`L`), `#labels=box`. Instead of a label on each arrow, every drawn box with arrows lists them under its body, and the arrows run to those lines.

- **Two sections.** Under the body (a closed box's; an open box's frame and children; the sequence inside a box) a tray holds **IN · n** (the arrows that arrive) and **OUT · n** (the arrows that leave). A section with no arrow is left out; a box with no arrow keeps its size. A click on a header (`▸` folded, `▾` unfolded) folds or unfolds that section of that box. By default OUT is unfolded and IN folded, so each label shows once, at the box that makes the call (labels are written from the caller's side); unfolding IN shows each label at both ends.
- **Every box at once.** In this mode the toolbar has `▸ IN` / `▾ OUT` next to the button: each folds or unfolds that section in every box (and drops the choices made for single boxes). The default for every box is in the URL (`io=in,out`, `io=in`, `io=none`; `io=out` is the default and not written); a single box's choice lasts for the visit.
- **Rows.** An OUT row reads `label → target`, an IN row `label ← source`, in the arrow's colour; a self-transition of a state is an OUT row `label ↻` (its loop stays drawn on the box). An arrow that merges several relationships is one row with its first label and `+N` (an edge's `summary` speaks for it, as on the arrow). Text that does not fit is cut with "…", the target's name first (down to 10 characters), then the label; the tooltip has it whole, with every label of a merged arrow. Past 6 rows a section shows 5 and a `+K more` row; its arrows meet there, and a click on it lists them all. Rows are sorted by where their other end is (top to bottom, then left to right), so the arrows leaving one side of a box cross little.
- **A click on a row** selects that connection: the arrow behind the row, with every relationship of a merged (`+N`) row. Ctrl / ⌘ / Shift + click adds rows or takes them out, Ctrl / ⌘ / Shift + click on a header (`IN · n`, `OUT · n`) or on `+K more` selects all of them; a plain click on a header still folds it. See "Selecting connections".
- **An arrow's icon** stands before the row's label (the row keeps room for it, so its text is cut a little sooner).
- **Where arrows attach.** An arrow leaves its OUT row and arrives at its IN row, on the side of the row that faces the other end; when the two boxes stand above each other both ends are on the same side, so a line never loops around its own box (the Data view's rule for its row-to-row lines). The arrows of a folded section meet at its header (`IN · 5` still shows five lines arriving there), those of a `+K more` row at that row. Right-angled arrows keep the map's router, gutters and lanes: only the ports change (from the rows instead of spread along a side), short arrows are routed first, a path pays for each line it would cross, and the stretches beside a box are put on lanes so that lines from rows one above the other nest. Straight arrows run from row to row.
- **Layout.** A box is taller by its sections (a header 19 px, a row 17 px, at the default label size; the "Labels and arrows" size scales them), so rows and columns of the grid, the gutters, open boxes, the minimap, fit and zoom all follow. Switching to or from this mode, or folding a section, lays the map out again with the usual animation: a fitted map is fitted again; else the selection is centred at the same zoom; else the box nearest the middle of the view stays where it is (folding keeps the box clicked in place).
- **The rest of the map.** Selection lights the rows of the arrows it lights and fades the others; the pointer on a row (or a header that gathers arrows) lights its arrows and the rows at their other ends, the pointer on an arrow its rows. With flows on, a row of an arrow a flow travels along gets the flow's colour and the chips with its step numbers (shortened to the first number, `2…`, when they would crowd the text; an arrow with no row of its own keeps its chips on the arrow). In compare mode the rows of added, removed and changed arrows take those colours (a removed one struck through), and a header that gathers changed arrows too. Hidden boxes take their arrows and rows with them. The variant filter fades rows like arrows. Below 34 % zoom the row text hides, like arrow labels. **This view** exports draw the rows.
- **Not affected.** The Pinned board (it has its own drawing, with labels on its arrows), the Dynamic view, the Data view (its line labels show unless labels are off) and the Mermaid export, which keeps labels on the arrows: Mermaid cannot attach an arrow to a line of text in a node.
- For scripts and agents: `ARCH_EXPLORER.api.labels()` (`{ mode, in, out }`) and `setLabels(mode, { in, out })`; the tool `set_labels`; the core's `setLabelMode`, `ioDefault`, `setIoDefault`, `setIoBox`. `check-model.mjs` reports the same groups in this mode on one LAYOUT line (crossings, lines lying on another, rows cut).

### Selecting connections

What a reader points at is often a connection, not a box: "this call, and that one". Connections are selected by the relationships they carry (indexes of `MODEL.edges`), so a selection survives opening and closing boxes: an arrow is selected while it carries a selected relationship, and an arrow that splits when its box opens keeps every part selected.

- **With the labels in the boxes** (`L`, `#labels=box`): a plain click on an IN or OUT row selects that connection and nothing else; Ctrl / ⌘ / Shift + click on another row adds it (on a selected one, takes it out); Ctrl / ⌘ / Shift + click on a section's header (`IN · n`, `OUT · n`) selects all of that box's inputs or outputs (again, when they all are selected, takes them out), on `+K more` the arrows it gathers. A plain click on a header still folds or unfolds it, on `+K more` still lists every row.
- **On the arrows:** Ctrl / ⌘ / Shift + click on an arrow or on its label adds that connection or takes it out. A plain click still keeps the label shown (touch has no hover), as before.
- **What is marked:** the selected arrows are drawn thicker in the accent colour (their labels outlined), and their rows are marked at both ends (a folded section's header, or a `+K more` row, when it gathers one). Both ends of every selected connection stay bright; every other box, arrow and row fades, as with a selected box.
- **Mixed with boxes:** Ctrl / ⌘ / Shift + click adds a box or a connection to whatever is selected, of either kind; a plain click on a box, a row, a search hit or a link in the panel starts again with only that. Bright is the union: the selected boxes with what is inside them and the other ends of their arrows, plus both ends of every selected connection. `P` and `X` act on the selected boxes. `Esc`, a click on the empty canvas or **Clear selection** clears both kinds.
- **The panel** lists, for each selected arrow: its label (with its icon), its two ends (buttons that go to them), the relationships behind it (label, ends, where each end lives in the source, its index, compare mode's word on it: added, removed, changed; a click selects only that relationship, `×` takes it out), the flows whose steps travel along it, in either direction, numbered as the flows on the map number them (a click opens the Dynamic view on that step), and their images. Actions: **Show on map** (fits the ends), **Select the ends** (the boxes instead), **Clear selection**. Selected relationships the map does not draw now (an end hidden, or both ends in one closed box) are listed apart, each with a button that shows it. With boxes selected too, they are listed first.
- **Keyboard:** rows are in the tab order after their box, with names for screen readers (`Out: POST /orders, to API service`); `Enter` or `Space` does what a click does, Ctrl / ⌘ / Shift + `Enter` adds; on a header, `Enter` folds and Ctrl + `Enter` selects them all. The focus stays on the row when the box is drawn again.
- **URL and agents:** `#rel=3,7` (relationship indexes, written while the Map is shown); the tool `select_relationships` (by index, `add` to keep what is selected); `get_view` returns `relationships`; for scripts `ARCH_EXPLORER.api.selectRelationships(indexes, keepBoxes)`, `selectedRelationships()` and `connections()` (the arrows drawn for them: ends, label, relationships, which are selected).

### Icons

An `icon` on a box (node), an arrow (edge), a schema, an entity or a scenario, with an optional `iconColor` (data-model.md, "Icons"). Icons are open source and travel with the page:

- **The built-in set:** 91 infrastructure glyphs from [Tabler Icons](https://tabler.io/icons) (outline, MIT; the notice is in the `icons` block), in the page, so they work offline, in the plugin's MCP view and in the editor: `user`, `users`, `server`, `database`, `stack` (a cache), `stack-push` and `list-details` (queues), `bucket`, `cloud`, `lambda`, `container`, `api`, `browser`, `lock`, `key`, `shield`, `mail`, `clock` (a scheduler), `broadcast` (events), `load-balancer`, `robot`, `brain` and more (`ARCH_ICONS.names()`). `database` and `tabler:database` are the same icon.
- **Libraries:** any Tabler icon (`tabler:<name>`, about 5,000, MIT) and any [Simple Icons](https://simpleicons.org) brand logo (`si:<slug>`, about 3,500, such as `si:postgresql`; the SVG data is CC0, the logos remain trademarks of their owners and are shown to identify the technology), at pinned versions (Tabler Icons 3.51.0, Simple Icons 16.37.0 on jsDelivr). `build-explorer.mjs` writes the ones a model names into the page's `icon-data` block (`window.ARCH_ICON_DATA`), so the built page needs no network. Vendor cloud icon sets (AWS, Azure, GCP) are not open source: they are neither bundled nor fetched; point `icon` at your own file instead.
- **Your own:** a key of `MODEL.icons` (`{ svg, title?, source?, license? }`), a file next to `model.js`, an https URL or a `data:image/svg+xml` URI.
- **Lookup:** `MODEL.icons[ref]`, then `ARCH_ICON_DATA[ref]`, then the built-in set; an icon that cannot be found is drawn as a dashed `?` whose tooltip names it, and the console says so once. Files and URLs follow the images' policy (`ARCH_IMAGE_POLICY = 'embedded'` draws data URIs only).
- **Safe SVG:** every SVG is cut down before it is drawn: only `svg`, `g`, `path`, `circle`, `ellipse`, `rect`, `line`, `polyline` and `polygon`, with their geometry and their fill, stroke and other presentation attributes (a `style` keeps only those properties). Scripts, event handlers, links and references (`href`, `url(…)`), images, text, `foreignObject`, `defs` and styles go, with what is inside them. The drawing is written anew from what was kept, never copied through. The validator warns about what an icon of `MODEL.icons` loses.
- **Where they show:** closed boxes (before the tag, 16 px; 20 px on people and systems), open boxes (before the title, 22 px), arrow labels (at their start; the label is wider by it and placed as such), a round badge at an arrow's middle when labels are off, IN / OUT rows (before the label), the details panel's title, the Pinned board's cards, the Dynamic view's participants (collaboration boxes and sequence headers) and its scenario list and panel, the cards of the sequence inside a box, the Data view (a schema's frame title shows the schema's icon, else the icon of the box it lives in; an entity card shows the entity's), the search hits, and the connection panel. Exports (SVG, PNG, HTML) carry them as drawn. A merged arrow shows an icon when the relationships it carries that have one all name the same one.
- **Colour:** `iconColor` decides for that icon: a tone (`teal` …) or `brand`. Without it, the page's setting decides: **mono** (the default) draws an icon in the colour of the text beside it (the box's ink; on a person's filled box its light text colour; on arrows and rows the label's colour); **brand** draws a logo in its brand colour (Simple Icons' hex, or a custom SVG's own colours), but only where every one of those colours keeps a contrast of at least 3:1 with what the icon stands on in the current theme (the box's fill, the label's pill, the row's section, the panel); otherwise mono. A theme change decides again. The setting: `view.icons` (`'mono'` or `'brand'`) and `view.showIcons: false` (none) in the model; the reader's **Icons** row in `size ▾` (mono · brand · off, shown when the model has icons); `#icons=brand` (or `mono`, `off`) in the URL when it differs from the model's; `ARCH_EXPLORER.api.icons()` and `setIcons(mode)`; `get_view` returns it.
- **Pages without icons** look exactly as before: no room is kept, nothing is drawn, the Icons row is not offered.
- **For scripts:** `window.ARCH_ICONS` (the `icons` block, DOM-free; the build and check scripts run it with `vm`): `icons` (name → inner SVG), `words`, `names()`, `has(name)`, `parse(ref)`, `sanitize(svg)` → `{ viewBox, root, body, colors, removed }` or null, `markup(S, 'mono' | 'own')`, `resolve(ref, MODEL.icons, ARCH_ICON_DATA, policy)`, `search(q)`, `searchIndex(lib, index, q)`, `suggest(node, siIndex)` (the same rules as `suggest-icons.mjs`: whole technology names only), `contrast(a, b)`, `LIB` (the pinned URLs), and, in the page with the network, `fetchIndex(lib)` and `fetchIcon(ref, hex)`.

### Data view

A fourth tab, **Data** (`A`), present only when `MODEL.entities` is non-empty (`schemas`, `entities`, `relations` and the `reads` / `writes` of steps and edges: data-model.md, "Data"). It draws the data layer DB-diagram style:

- **Schemas** are frames in the schema's colour (its `color`, else by kind: relational blue, ontology violet, JSON Schema and queue gold, document and API teal, object store brown, other neutral), titled with the kind, the format, the count (`RELATIONAL · SQL · 6 TABLES`), the name and **where it lives** (`in PostgreSQL`: the name of its `in` node).
- **Entities** are cards: the kind (`TABLE`, `CLASS`, `OBJECT`, `BUCKET`, `MESSAGE`, `ENUM`…) and the name, then one row per field in declaration order: badges (`PK` identifier, `FK` reference, dashed when soft, `UQ` unique), the name, and the type in monospace (`[]` added for `many`, `{5}` when the field lists allowed values). An enum lists its values. A name or type too long for the card (340 px at most) is cut with "…"; the tooltip and the panel show it whole, and the validator warns.
- **Lines** join rows: a field's `ref` runs from its row to the row it identifies (the target's identifier when only the entity is named, the header when the entity has none), a `relations[]` entry between the rows or headers it names. Ends: crow's foot for many, bar for one, circle for zero (cardinality of a `ref`: `0..*`, or `0..1` when unique, at the field; `1` when required, else `0..1`, at the target; `card` on a relation sets both), a hollow triangle at the class a subclass `extends`, a filled diamond at what `contains`, an open arrow for an `assoc`. Dashed: soft (not enforced by the store; a ref between two schemas is soft unless it says `soft: false`); dotted: `maps` (the same thing in another schema). Labels (`refLabel`, `label`) sit on the line, up to 22 characters.
- **Layout** (the `core` script's `archData`, so `check-model.mjs` computes the same): inside a schema, cards stand in columns ranked by what they point at, a referenced table left of the tables that reference it (a part right of what contains it, a subclass right of its class), ordered to cross little, rows lined up with the rows they join; columns taller than about the frame's square side wrap; entities joined to nothing in their schema stack to the right. `at: [column, row]` on every entity of a schema places them by hand (some but not all: a warning, and automatic layout). Frames go in centred rows, the first declared first, then each time the schema with the most lines to those already placed, at the row width that lets the whole drawing fit largest in the view. Lines are right-angled, in the gutters, never across a card or a frame's title, on lanes of their own where they run side by side (lines that end at the same row may share one). Laying out 30 entities takes about 10 ms in a browser, 150 about 60 ms.
- **Pan, zoom, fit, minimap** as on the map: drag, wheel or pinch, `+` `−` `F` and the buttons, a minimap (it folds with the map's, `O`). The first view fits everything, or zooms to what the URL selects, or to `dzoom=`.
- **Selection**, the map's way: a click on a card keeps it, the cards it joins and the lines between them bright, with the rows those lines end at marked, and fades the rest; Ctrl / ⌘ / Shift + click (or + `Enter` on a focused card) adds a card or takes it out; a double-click zooms to a card and what it joins. A click on a **field row** keeps that field and the fields it references or that reference it. A click on a line selects the line (both ends bright), on a frame's title the schema. `Esc` or a click on empty canvas clears it.
- **The panel.** An entity: its schema, kind, description and notes; **Location** (the schema, where it lives as buttons that open the map on that box, **Defined in**: its `code` boxes, its IRI); Source link; values; **Fields** (each with its badges, type, default, allowed values, reference and lifecycle; a click selects it); indexes; **Points at** and **Pointed at by** (every line, with its kind, label and cardinality); **Used in**: per scenario, in its flow colour, the steps that read or write it (step number as written in the model, label, `reads` / `writes` and which fields, from → to; a click opens the Dynamic view on that step) and the edges that do. A field: the same for one row, plus its **Lifecycle** when it has `states` (the state box and each state, as buttons to the map). A schema: its location, namespace, format, technology, source, its entities, and the schemas it is joined to with their lines. A line: its ends, kind, cardinality in words, soft or not. Nothing selected: the schemas, the notation, the keys.
- **Lines drawn always or on demand** (the `lines` buttons, `J`, `#lines=`): `refs` (references and associations), `contains · extends` and `maps`. A kind that is pressed is drawn always; the others only where one of their ends is selected (or its schema, or the line itself), under the pointer, or read or written by a flow on. By default references, contains and extends are drawn always and `maps` lines on demand, which keeps the overview readable when many tables have a class or a JSON-LD term of their own. `J` draws every line, and again goes back to the default. The cards never move when this changes: the lines drawn always get their lanes and labels first, so the others take the outer lanes and leave no gap while hidden. Only lanes and labels are given out again (no new route search), so a toggle costs a few milliseconds.
- **Keys only** (`K`, the `keys only` button): the cards keep identifiers, references, unique fields and every field a line ends at, and say how many others they hide; for large schemas.
- **Flows** (`W`, the `flows ▾` menu, `#flows=`): the scenarios on are painted over the data: a ring in the flow's colour around a card a step reads or writes whole, a tint and a bar on a field's row, and chips with the step numbers (`3W` step 3 writes it, `5R` reads it; several flows side by side) at the right end of the row, the type moved left of them and shortened when there is not room for both (the tooltip and the panel keep it whole). With nothing selected what they touch stays bright. The Data view has its own legend (steps with data per flow, `Dynamic ›`, `×`, folding like the map's).
- **Elsewhere on the page.** A box that a schema lives `in` carries a small data badge with a table glyph and the number of entities, in the schema's colour (a click opens the Data view on that schema); its panel has a **Data** section with its schemas and their entities, and a box whose code defines entities lists them under **Defines or maps**. A Dynamic step that reads or writes data lists it as chips (`W images.thumbnail_key`) in the panel, the sequence-inside panel and a **Data** column of the step table; a chip opens the Data view on that field. Search (`/`) finds entities (name, id, kind, IRI) and fields (name, type, IRI, or `entity.field`); in the Data view they are listed first. `export ▾` → **This view** saves the Data view whole as SVG, PNG or HTML.
- **Compare mode** (with a history): the history script gives entities, fields, relations and schemas the classes it gives boxes and arrows (`h-add`, `h-del`, `h-chg`): added cards and rows green, changed amber, removed ones as red dashed ghosts (merged into the model by the history script), struck through.
- For scripts: `ARCH_EXPLORER.api.goTo({ entity, field })`, `goTo({ schema })`, `goTo({ relation: i })` (the i-th entry of `MODEL.relations`); `dataSelection()`, `setKeysOnly(on)`, `dataLayout()` (`{ schemas, entities, fields, lines, behind, crossings, ms }`), `dataCam()`; `counts.schemas` and `counts.entities`.

### Keyboard

| Key | Action |
|---|---|
| `1`–`4` | Open the map to that level |
| `/` | Search |
| `F`, `+`, `−` | Fit, zoom in, zoom out (the map, or the Data view or the Dynamic view when it is shown; for the step table, its text size) |
| `0` | 100 % (Dynamic view) |
| `M`, `B`, `D`, `A` | Map, Pinned board, Dynamic, Data (only with entities) |
| `K` | Keys only (Data view): cards keep identifiers, references, unique and referenced fields |
| `J` | Every line in the Data view, or back to the default (maps lines on demand) |
| `P` | Pin or unpin the selected box (every selected box) |
| `X`, `Shift+X` | Hide the selected boxes on the map (a view filter); show every hidden box again |
| Ctrl / ⌘ / Shift + click, or + `Enter` on a focused box | Add the box to the selection, or take it out |
| Click, or `Enter`, on an IN / OUT row | Select that connection (see "Selecting connections"); with Ctrl / ⌘ / Shift, add it or take it out |
| Ctrl / ⌘ / Shift + click on an arrow, a row header or `+K more` | Add that connection, or all of that box's inputs or outputs, to the selection (or take them out) |
| `S` | Sequence inside the selected box, or its boxes again (Map) · all scenarios (Dynamic) |
| `L`, `E`, `T` | Arrow labels (on the arrows, in the boxes, off), arrow style (right-angled / straight), next colour theme (the `theme ▾` menu lists them all) |
| `W` | The flows menu (Map and Data view): paint scenarios on the map, or what their steps read and write on the data |
| `I` | Hide or show the details panel (fold or unfold the bottom sheet under 820 px) |
| `O` | Minimize or restore the minimap |
| `G` | The Mermaid panel (Map): the map as Mermaid text, open or closed |
| Delete, Ctrl+Z, Ctrl+Y | In edit mode: delete the selected box, undo, redo. Alt+drag connects two boxes. `I` folds the editor sidebar; its outline has its own keys (see "Edit mode") |
| `Esc` | Clear the selection (boxes and connections); with the version list open, close it first; with the lightbox open, close it |
| `←` `→` `space` | Previous step, next step, play (Dynamic) |
| `[` `]`, `C`, `H` | With a history embedded: previous / next version, compare mode on or off, the version list (drawer) open or closed |
| `↑` `↓` `Home` `End` | In the version list and in a list of changes: move between the entries (`Enter` / `Space` activates) |
| `Tab`, `Enter`, `Space` on a box | Focus, select, open or close |

### Colour themes

The `theme ▾` menu offers `auto` (light, or dark when the operating system is in dark mode) and six fixed themes:

| Theme | Look |
|---|---|
| `light` | Cool grey canvas, navy accent. What `auto` shows by default. |
| `dark` | Deep navy, soft colours. What `auto` shows when the OS is dark. |
| `contrast` | High contrast, black on white. Every text pair is at least 5.8:1 (WCAG AA), arrows at least 8.7:1, box borders at least 5:1. |
| `paper` | Warm cream with sepia ink; light enough to print. |
| `blueprint` | Deep blue with pale line work and a visible grid. |
| `graphite` | Neutral charcoal with a slate accent and muted tones. |

A theme colours the whole page: map, minimap, pinned board, Dynamic tab, sequence inside a box, details panel, menus, scenario picker and the model-error screen.

**Choosing.** The menu shows a swatch for each theme drawn in that theme's own colours; inside it `↑` `↓` `Home` `End` move, `Enter` picks, `Esc` closes. `T` steps to the next theme in the same order without opening the menu.

**Which theme the page opens in.** The first of these that is set wins:

1. `#theme=<name>` in the URL. Applies to this visit and is not saved.
2. The reader's last pick from the menu or `T`, remembered per browser in `localStorage`. Without storage (private mode, blocked site data) the page still works; the pick then lasts for the visit.
3. The model's `view.theme` (data-model.md).
4. `auto`.

A pick is written to the URL as `theme=<name>` whenever it differs from the model's default (`view.theme`, else `auto`), so a copied link opens in the theme its sender saw.

**Tokens.** Each theme is one CSS block near the top of `<style>` that sets every colour token below; all other rules take their colours from these tokens only.

| Token | Used for |
|---|---|
| `--bg` | Canvas, arrow-label backgrounds, and the text colour on accent and tone fills (people, badges, pressed buttons) |
| `--surface` | Toolbar, panel, closed boxes, menus, dialog |
| `--ink` | Main text |
| `--muted` | Secondary text, tags, sub-lines, arrow labels, ordinary arrows |
| `--line` | Borders, rules, lifelines, component and code box borders |
| `--accent`, `--accent-soft` | People, system and container borders, selection, entry-point arrows, badges, links; system and `highlight` fill |
| `--ext`, `--code-bg` | Border and fill of external systems and stores; source path background |
| `--b1`, `--b2`, `--b3` | Fill of open boxes by nesting depth |
| `--teal`, `--orange`, `--green`, `--violet`, `--rose`, `--blue`, `--gold`, `--brown` and each `-soft` | The eight tones: `kind` colours (stroke and text, and fill), variant colours, and the flow colours of scenarios (`.flow-<tone>` sets `--flow` / `--flow-soft` from them). Compare mode takes `--green`, `--rose` and `--orange` (as `--h-add`, `--h-del`, `--h-chg` and their `-soft`). In every theme each tone is at least 4.4:1 on the canvas and the surfaces (the contrast theme at least 6.9:1), and `--bg` text on it at least 4.7:1 |
| `--grid`, `--shadow`, `--backdrop` | Canvas dots, box and menu shadows, the scenario dialog's backdrop |
| `--dim-node`, `--dim-frame`, `--dim-edge` | Not colours: the opacity a selection gives unconnected boxes, the open boxes around connected ones, and unrelated arrows (`contrast` fades less) |
| `--arrow-w`, `--arrow-w-hot`, `--arrow-hit` | Not colours: arrow width, width when highlighted or hovered, and the invisible hover target (`contrast` draws thicker arrows) |

**Adding a theme** takes two edits:

1. In `<style>`, copy a `[data-theme="…"]` block (`paper` for a light theme, `blueprint` for a dark one), rename it `[data-theme="mytheme"]` and change the values. Set every token in the table plus `color-scheme: light` or `dark`. Keep `--bg` readable on `--accent` and on each tone (it is the text drawn on those fills), and `--muted` and each tone readable on `--bg`, `--surface`, `--code-bg`, `--accent-soft`, `--b1`–`--b3` and the `-soft` fills.
2. In the `validator` script, add `{ id: 'mytheme', note: 'a few words for the menu' }` to `window.ARCH_THEMES`. Its place in the list is its place in the menu and in the `T` cycle.

The menu, `T`, `#theme=`, the stored pick and the validation of `view.theme` all read that list, so nothing else changes. The block selector is `[data-theme="…"]` rather than `:root[…]` so that the swatches in the menu, which carry `data-theme`, draw in the theme's colours.

### URL state

The URL hash mirrors what is on screen and is read at load, so any state can be linked, reloaded or screenshotted from the command line. Parameters are joined with `&`.

| Parameter | Meaning |
|---|---|
| `level=3` | Map opened to that level |
| `open=api,orders` | Exactly these boxes open (their ancestors too). Written instead of `level` when the open set is not a whole level. |
| `sel=place-order` or `sel=a,b,c` | Selected box, or several (the last one listed is the primary); their ancestors are opened |
| `rel=3,7` | Connections selected: relationship indexes of `MODEL.edges` (see "Selecting connections"). Written while the Map is shown |
| `icons=brand` / `icons=mono` / `icons=off` | Icons in brand colours, in the colour of their text, or none. Written when it differs from the model's `view.icons` / `view.showIcons` |
| `variant=cloud` | Variant filter, by variant id |
| `hide=web,minio` | Boxes hidden on the map (with what is inside them and their arrows), by id |
| `edit=1` | Edit mode. Read at load: the editor opens, and edits kept in this browser come back at once (without the "restore" question) |
| `labels=0` / `labels=box` | Arrow labels off, or in the boxes (see "Labels in the boxes"; `labels=off` is read too) |
| `io=in,out` / `io=in` / `io=none` | Labels in the boxes: the sections unfolded in every box. Written when it differs from the default, `io=out` (OUT unfolded, IN folded) |
| `edges=straight` / `edges=orthogonal` | Arrow style, when different from the model's `view.edges` |
| `theme=paper` | Colour theme for this visit: `auto` or a theme name (see "Colour themes"). Written when it differs from the model's `view.theme` (else `auto`); a theme read from the URL is not saved. |
| `view=pins` / `view=dynamic` / `view=data` | The other views (`#pins`, `#dynamic` and `#data` alone also work) |
| `entity=tasks` or `entity=a,b` · `field=tasks.status` · `schema=pg` · `line=f:images.uploaded_by` | Data view: the entities selected (the last listed is the primary), or one field (`<entity id>.<field name>`), or one schema, or one line (`f:<entity>.<field>` for a field's ref, `r:<i>` for `relations[i]`). Written only while the Data view is shown. |
| `keys=1` | Data view: keys only |
| `lines=all`, `lines=refs,maps`, `lines=none` | Data view: the kinds of line drawn always (`refs`, `struct` for contains and extends, `maps`); the others on demand. Written when it differs from the default `refs,struct`. |
| `dzoom=pg` | Read only: the Data view opens zoomed to that schema or entity instead of fitted (without it, to what `entity` / `field` / `schema` / `line` select) |
| `scenario=checkout` `at=3` `style=seq` `step=4` | Dynamic view: scenario id, level (`1`–`4`, `map`, `pins`), style (`collab`, `seq`, `list`), step number from 1 |
| `dynzoom=2` | Dynamic view: the zoom, × the fitted view (the step table: its text size), centred on the current step. Written while the Dynamic view is shown and zoomed; a new scenario, level or style fits again. |
| `seq=api:checkout,worker` | Boxes showing the sequence inside, each with a scenario id (default: the first scenario through that box). Their ancestors open. |
| `seqstep=api:3` | Message picked in that box's sequence, numbered from 1 |
| `zoom=api` | Read only: fit the camera to that box instead of the whole map |
| `pins=a,b,c` | Read only: use these pins for this visit |
| `flows=upload,review` | Map and Data view: those scenarios painted ("Flows on the map", "Data view"), by scenario id |
| `legend=min` | The flows legend folded to one line (`legend=full` unfolds it, overriding the stored choice) |
| `panel=closed` | The details panel folded away (the bottom sheet folded under 820 px). `panel=open` overrides the reader's stored choice. |
| `mm=min` | The minimap minimized to its chip (`mm=full` overrides the stored choice) |
| `mmd=flowchart` / `mmd=flowchart-lr` / `mmd=c4` | The Mermaid panel open on the map, with that syntax (and direction) |
| `ver=4d60afd` / `cmp=a889a40` | Only with a history embedded (see "Versions and compare mode"): the version drawn, and the version it is compared with |
| `hist=open` / `hx=4d60afd,f702ebd` | With a history: the version list (drawer) open, and the entries unfolded in it |

Example: `index.html#open=api&zoom=api&theme=dark`; with a history, `index.html#ver=5ce40d3&cmp=4d60afd&hist=open&hx=5ce40d3`.

### Versions and compare mode

Only when the page was built with `--history <history.json>` (written by the architecture-history skill's
`arch-history.mjs timeline`). A **history bar** runs along the bottom of the views (map, Pinned board, Dynamic), like a
bottom navigation bar, with one dot per version. It has its own row, so it never covers the minimap, the zoom buttons,
the hint line or the panel; with the panel folded it spans the whole width, and under 820 px it sits between the views
and the bottom sheet, with shorter buttons. Clicking a dot, `‹ ›` or `[` `]` runs the page again on that version's
model, keeping the camera and the open boxes; `▶ play` steps through the versions. `⇄ compare` (or `C`) draws the later
version with added boxes and arrows in green, removed ones as red dashed ghosts brought back from the earlier version,
changed ones in amber, each as an outline and a tint; the colours are each theme's `--green`, `--rose` and `--orange`, the very
variables (`--h-add`, `--h-del`, `--h-chg` and their `-soft`) the panel's change list, its legend and the drawer use, so map
and sidebar always match. **Changes roll up**: a box with changes anywhere inside it, at any depth, gets a badge on its top
edge with the counts (`+2 −1 ~3`: boxes, states, and arrows with both ends inside it) and a beaded outline with a light
tint, in the colour of the strongest change inside (removed, else added, else changed), heavier the more there are; so a
change three levels down is visible at L1, and opening the box shows the same marks on its parts. A merged arrow says how
many of the relationships it carries changed (`JSON over HTTPS +4 · Δ +1 ~2`), green or red when all of them were added
or removed, amber when mixed. Selecting a box lists **Changes inside**, grouped by child (plus arrows between its parts
and across its border), each a button that goes to the change. Click a dot to move the later end, Shift + click (or the "from" list) to move the
earlier one (Shift + click also starts a comparison). The details panel lists the changes of the version or the
comparison with the fields that changed and who changed them in which commit; a selected box shows its old and new
text. `✎ edit` is hidden while another version or a comparison is shown, and the bar is disabled while editing.

**The version list.** `▴ History` at the left of the bar (or `H`) opens a drawer upward over the views with every
version, newest first, the one shown highlighted (in compare mode both ends, marked A and B). Each card shows the label
(tag, pull request or short SHA) and the SHA, the kind (commit, merge, tag, pull request, squash, working tree), the
date, the authors, the first line of the commit message, the pull request, whether the model was committed or
regenerated, and what changed since the version before: `+` / `−` / `~` counts of boxes, states, arrows, transitions,
scenarios and settings, the RDF triples added and removed, and **where**: the same counts rolled up to the containers
(`where API service +12 ~1 · Worker ~1`). A changed scenario carries its flow colour as a swatch. Its actions: **show** it, **⇄ compare** it with the
version shown (or, in compare mode, **set A** / **set B**), **copy SHA**, and **commit ↗** / **PR #n ↗** on the forge
when the history knows the repository (else the model's `source.repoUrl`). Unfolding a card (`▶`, or `Enter` on it)
adds the full commit message, the SHA, parents, branches, tags, the pull request's branches and state, where the model
came from, its size, and the list of its changes. The drawer scrolls, closes with `Esc`, `✕` or the button, keeps its
place while the reader moves between versions, and is `#hist=open` (with `#hx=<key>,…` for the unfolded cards) in
the URL. Demonstration histories carry a "Demo data" banner in it and a `demo data` badge on the bar.

**Going to a change.** Every change listed, in the panel (the version's changes, or the comparison's) and in the
drawer, is a button that goes to that element: a box is revealed as search does (its ancestors open, selected,
centred); an arrow opens the boxes around both ends, selects both ends and highlights the arrow that carries it (a
merged, lifted one if the ends are drawn inside closed boxes); a removed box or arrow is its red ghost in compare mode;
a scenario opens the Dynamic view on it, at a level that draws the first changed step, on that step; a variant sets
the filter. A change of another version (from the drawer) first shows that version, or compares it with the one before
it when the page is in compare mode or the change is a removal; a removed scenario opens in the version before. The
selection fades the rest exactly as a click on the box would. The engine's `ARCH_EXPLORER.api.goTo({ box | edge |
scenario, step | variant })` does the navigating.

The code is the `history` script of the template (the history bar and its drawer, the panel sections, going to a
change, the restarts), the comparison code the build embeds with the versions (`history-core.js` of the
architecture-history skill, between the `/* BEGIN HISTORY */` and `/* END HISTORY */` markers), and a few hooks in the
engine (`HU`, `goTo`). Without a history the bar stays hidden and nothing else changes. Scripts can rely on these hooks:
`#histbar [data-hver]` (a version dot), `[data-hgo="play"]`, `[data-hgo="cmp"]`, `[data-hgo="drawer"]`; the drawer's
own buttons use `data-hact` and the change buttons `data-hnav`.

### Sizes

`size ▾` in the toolbar has three rows of − / +, remembered per browser:

- **Interface** (80–120 %) scales the toolbars, the details panel and the map's text overlays, so more of the screen goes to the map.
- **Spacing between boxes** (70–200 %) widens or narrows every gap; boxes keep their size, and the map is laid out again.
- **Labels and arrows** (70–140 %) scales the arrow label font and the arrow widths; labels are placed again for the new size. With the labels in the boxes it scales their rows, and the map is laid out again.
- **Icons** (only when the model has icons): mono (the colour of the text beside them), brand (logos in their brand colours, where they keep enough contrast) or off. Not remembered: the model's `view.icons` decides at load, `#icons=` overrides it. See "Icons".

At 100 % the gaps are a little wider than box size would suggest, the arrow labels are 0.9 × 11 px and the arrows 0.85 × the theme's `--arrow-w`. The Pinned board and the Dynamic diagrams follow the interface and arrow sizes, not the label size.

### Export the diagram on screen

Icons go out as drawn (in their mono or brand colours). `export ▾` → **This view** saves what is on screen as an **SVG** image, a **PNG** picture (twice the screen resolution, smaller for very large maps) or an **HTML** page with the diagram on its own. The map goes out whole, every box that is drawn and not only the part in the window, and so does the Data view (every cluster, card and line); the Pinned board and the Dynamic diagrams (collaboration or sequence) as drawn, whole whatever their zoom. The step table goes out as HTML only. The file carries the page's CSS with the current colour theme fixed and the reader sizes, so it looks like the screen. SVG and HTML load the web font when opened online; PNG uses the system font. On the map the menu also offers **Mermaid**, the map as Mermaid text (next section).

**The whole explorer** → **Standalone HTML** saves the interactive page itself as one file (`<project>-explorer.html`): every view, the history, the editor and the agent tools, with the model in effect written into its MODEL block (the editor's working copy, with your edits, else the model the page was built with) and relative images and icon files (`img/…`) put inside as `data:` URIs, so the file opens anywhere on its own. A page opened from disk cannot read its own folder (the browser refuses), so there those files stay links and the message says so; served over http(s) they go inside.

### Mermaid

The map as a [Mermaid](https://mermaid.js.org/) diagram, to paste into a README, a pull request, an issue or a wiki (GitHub and GitLab draw ```` ```mermaid ```` blocks), and to edit there or in the page. Map view only: `export ▾` → **Mermaid**, or `G`, opens the **Mermaid panel** on the right of the map (a sheet over the lower part of it under 820 px, where the details sheet waits folded until it closes); `G`, `✕` or `Esc` (outside the text) closes it. Its left edge drags to make it wider (or `←` `→` on it), remembered per browser.

- **What it shows.** Exactly what the map draws: the boxes at the current level and the ones opened by hand, each arrow lifted to the boxes drawn and merged as the map merges it (`first label +N`, or the edges' `summary`). With a variant chosen, only that variant's boxes and relationships, merged among themselves (so a count can be lower than the map's, which merges before fading). A box that shows its sequence inside counts as closed. Boxes hidden on the map are left out, with what is inside them and their arrows (`hidden=web,minio` on the `%% c4-explorer:` line, and in `view.hidden` for scripts).
- **Two syntaxes.** `flowchart` (default) renders anywhere Mermaid does: open boxes are nested `subgraph`s, people are rounded boxes, data stores cylinders, states stadiums; each type gets a `classDef` in the light theme's colours (externals grey, separate systems dashed, `kind` colours, `dashed` boxes, final states with a thick border), arrows `-->` or dashed `-.->` with their labels; direction `TB` or `LR`. `C4` uses Mermaid's C4 diagrams, `C4Context`, `C4Container` or `C4Component` after the deepest level drawn: `Person`, `System`, `System_Ext`, `Container`, `ContainerDb` (`ContainerQueue` for a store whose name, tag or technology says queue), `Component` (also for code boxes and states), nested `System_Boundary`, `Container_Boundary` and `Boundary` for open boxes, `Rel` for arrows; technology (`tech`, joined with commas), description (`desc`) and the box's own `tag` (as `$tags`) go along. Mermaid's C4 cannot attach an arrow to a boundary: arrows declared on an open box are left out of the C4 text, as commented-out `Rel` lines with a note (the flowchart draws them), and Mermaid's C4 layout is simple (shapes in rows, arrows may cross labels): the flowchart reads better beyond a dozen boxes.
- **Ids and the view.** Mermaid ids are the box ids with every character other than letters, digits and `_` turned into `_`, and a trailing `_` on Mermaid words such as `end` or `class`. A `%% c4-explorer: level=2 syntax=flowchart direction=TB` line (or `open=iat,api`, `variant=cloud`) records the view and a `%% c4-explorer ids: minio_init=minio-init` line the ids that changed, so the text maps back to the model. Labels are escaped for Mermaid: in a flowchart `"` is `#quot;`, `<` `>` are `#lt;` `#gt;`, a `#` or `&` that would start an entity code is written as one, a newline is `<br>`; in C4 strings, which take no escapes, `"` is written `＂` (U+FF02) and such a `#` `＃` (U+FF03), read back as `"` and `#`.
- **The text.** Monospace, with line numbers; `Tab` indents (the line or the selected lines; `Shift+Tab` outdents), `Esc` then `Tab` leaves it. **Copy**, **download** `.mmd` (the text), `.md` (a Markdown file: the title, one line naming the view, and the diagram in a mermaid block, ready for a README or an issue) and **SVG** (the preview as drawn, in the page's colour theme), and **Reset** (the text made again from the map). Switching the syntax makes the text again (an edited text asks first); switching the direction of an edited flowchart only changes its first line.
- **The preview** is drawn by mermaid.js, fetched from jsDelivr (an exact version, `archMermaid.URL`) the first time the panel opens and redrawn a moment after each keystroke. An error (a line Mermaid cannot read) shows under the text with Mermaid's message; the last good drawing stays, faded, and the text is never touched. It takes the page's colour theme (the text's light-theme colours are swapped for the theme's own for the preview only; C4 boxes keep Mermaid's C4 colours); `fit` / `100%` fits it in the panel or shows it at its own size. Offline, or where the page's security policy blocks the CDN, and always in the plugin's MCP view (`ARCH_IMAGE_POLICY = 'embedded'`, which loads nothing), the preview says why it is missing; the text, Copy and the downloads work.
- **Following the map.** While the panel is open, opening or closing boxes, a level, the variant filter or an edit to the model makes the text again, if the reader has not edited it. If they have, a bar offers **make it again from the map** or **keep my text**; nothing is overwritten without that.
- **Apply to the model…** reads the edited text back and lists what it changes, compared with the text made for the view it was made for (its `%% c4-explorer:` line; the view the panel made it for when that line was deleted), and what it cannot apply, with the reason. Nothing changes until the reader clicks **Apply N changes**; the changes then go through the editor (edit mode opens if needed) as one step that undo (`Ctrl+Z`, `↶ undo`) takes back, and the map and the text are made again from the changed model. It is refused while another version or a comparison is shown (history), and on a page without the editor.
  - Applied: a box renamed (its label); in C4 its description, technology and tag; a new box (its type from its shape or C4 function and the box it sits in: in a software system a container, a cylinder or `ContainerDb` / `ContainerQueue` a data store; in a container a component; in a component code; in code a state; at the top level a software system, a rounded box or `Person` a person, `System_Ext` an external system; a new `subgraph` or boundary is a new box that opens); a box moved into another subgraph or boundary (its `at` dropped, the box re-laid out); a box removed (with what is inside it, its arrows and the scenario steps that name them, as the editor's delete does); a new arrow (no label: `uses`, as the editor does); a 1:1 arrow (one relationship declared between exactly the two boxes drawn) relabelled, dashed or drawn solid, or removed.
  - Not applied, and listed with the reason: relabelling or removing an arrow that stands for several relationships (merged) or for one declared between boxes inside the ones drawn (lifted): change those in the editor, or open the boxes so each arrow is drawn on its own; a box moved or added where C4 does not put its type (a container at the top level); a box's shape or C4 function changed (the type is not changed from the text); a new box whose id is a box the view does not draw (inside a closed box); an arrow to an alias C4 does not declare, from a box to a box inside it, or from a box to itself (only states loop); a dashed arrow that is dashed because its relationship exists only in some variants; and any change the page's validator refuses. Colours (`classDef`, `class`, `style`, `linkStyle`), `title`, layout and style statements only style the diagram and are not read back.
- **For scripts.** `window.archMermaid` (the `mermaid` script, no DOM): `fromView(model, view, opts)` → the text (`view`: `{ level }`, `{ open: [ids] }`, `variant`; `opts`: `syntax`, `direction`, `core`), `build` (the same with its boxes, arrows and notes), `parse(text)` (boxes with labels, parents and fields, arrows, errors, for both syntaxes), `changes(model, view, text)` → `{ changes, skipped, errors, open }`, `apply(model, changes)`, `retheme(text, tokens)`, `URL`. `ARCH_EXPLORER.api.mapView()` (`{ open, variant }`), `api.mermaid({ syntax, direction, view })` and `api.showMermaid(open, syntax, direction)`. The agent tool `get_mermaid` returns the text, and `scripts/model-to-mermaid.mjs` writes it from `model.js`, a page or a graph (`--all`: one Markdown file with a diagram per level); `scripts/check-mermaid.mjs` checks the round trip, the edits and the rendering.

### Edit mode

`✎ edit` in the toolbar turns the page into an editor of its own model. A slim edit bar appears under the toolbar (undo, redo, the downloads, a status line, `discard edits`, `✓ done`), and the details panel's column becomes the **editor sidebar** (`#edside`): the panel is hidden while editing, so the map keeps the width it had. The sidebar folds away exactly like the panel: its header, the handle on the views' right edge (it then reads `editor`) or `I`, written to the URL as `panel=closed`. Its left edge drags to make it wider or narrower (or the arrow keys on it), remembered per browser. Under 820 px it is a bottom sheet like the panel, 42 % of the height by default (its top edge drags), folded to its header line; the map stays visible above it, so dragging from the sheet onto the map works. Entering edit mode unfolds the sidebar if the panel was folded, and `✓ done` folds it again.

The sidebar has three sections, and groups inside them, that fold open and closed (buttons with `aria-expanded`); which ones are open is remembered per browser.

- **Add**: the element types by C4 level, in groups that fold (people and systems: person, software system, external system, separate system; containers: container, data store; components; code and states: code, state). Each card shows the type's box drawn with the map's own rules, so it follows the theme, and one line on what it is for.
  - **Drag a card onto the map**: onto a closed box that may hold it (it goes inside, and the box opens), else into the deepest open box under the pointer, else at the top level, at the cell under the pointer. While dragging, every box the type may go into has a dotted outline, the one it would land in a dashed accent outline, and a box it may not go into a red one; the label under the pointer says where it goes or why it cannot (`✕ goes in a container or a data store`). A drop where it may not go adds nothing and the status line says why. `Esc` cancels a drag.
  - **Drag a card into the outline**: onto a box's row adds it inside that box; onto the outline's empty space adds it at the top level.
  - **Press a card** (click, tap, `Enter` or `Space`): adds one inside the selected box, or the nearest box around it that may hold that type (or the only box in the model that may); people and systems go to the top level. Cards that need a selection first have a dashed border. The new box is selected with its Name field focused.
  - Where a type may go (C4, as the ontology's SHACL shapes have it): people, software systems, externals and separate systems at the top level; containers and data stores inside a software system (or an external or separate one); components inside a container or data store; code inside a component; states inside a container, data store, component or code box. The panel's `Inside` field and dragging a box on the map keep their old freedom (the validator only warns).
  - **Relationship tool**: press it, pick the source box (on the map, or `Enter` on an outline item), then the target; the new connection's label field gets the focus. `Esc` cancels. Alt+drag on the map and `→ pick on the map…` (or the `Add a connection to` list) in a box's Relationships still work.
- **Outline**: the whole model as a tree (`role="tree"`, `treeitem`, `aria-expanded`, `aria-selected`, one tab stop), from people and systems down to code and states, with the type's box as the icon and the number of boxes inside; then **Scenarios**, each with its steps. Siblings are listed in the order the map reads them (row, then column). A filter box narrows it to the matching boxes (with the boxes around them) and steps; `expand all` and `collapse` open and close every branch, and the open branches are remembered per model.
  - Click or `Enter` / `Space` selects the box and shows it on the map (the engine's `reveal`: its ancestors open, centred); Ctrl / ⌘ / Shift adds it to the selection. A selection made on the map is marked in the outline, with the branches above it opened.
  - **Drag a row** (a mouse anywhere on it; a finger or pen by its `⠿` handle, so the outline still scrolls) onto the upper or lower edge of another row to put it before or after that one, or onto its middle to put it inside that box (right under an open box's row: its first place). A line or an outline marks where it goes, in red where it may not (the same rules as Add); resting on a closed branch opens it. Reordering gives the group the new reading order on the map: its boxes keep the cells they occupy and trade places, so the group keeps hand-set `at` positions as after a drag on the map. A box moved into a group laid out automatically stays automatic. Scenarios reorder among scenarios, and steps within their scenario.
  - Keys on an item: arrows, `Home`, `End` move and open or close branches; `F2` renames it in place (also a double-click; `Enter` keeps, `Esc` does not); `Delete` deletes it; `Alt+↑` / `Alt+↓` move it among its siblings, `Alt+←` out of its box, `Alt+→` into the box above it; `Shift+F10`, the context-menu key, a right click or its `⋯` button open its actions: rename, add each type it may hold inside it, duplicate, move, delete (for a scenario also `+ step` and `Show in Dynamic`).
  - **Delete asks first**, in a bar at the top of the sidebar (never a browser dialog): what goes with it (the boxes inside, connections, scenario steps). Cancel has the focus; `Esc` cancels. On the map, Delete / Backspace still deletes the selected boxes at once (undoable).
- **Properties**: the forms for what is selected, in groups that fold.
  - A box: its breadcrumb, `+ … inside` for each type it may hold, `duplicate`, `delete…`; then **Identity** (name, id (renaming updates every reference: parent, connections, scenario steps and actors, pins), type, second line, the box it is inside), **Description and notes**, **Technology and tag**, **Source** (path, line, link), **Style** (colour, dashed border, initial / final for states, variants), **Relationships** (uses and used by: each connection's label, colour, dashed style, direction, delete, the other end; add one from a list or by picking it on the map), **Images** and **RDF** (its IRI and triples). With several boxes selected the form edits the last one and `delete…` removes them all.
  - **Images** (the model's `images` list, see data-model.md): `+ image from a file…` reads a PNG, JPEG, GIF, WebP, SVG or AVIF file with the page's `archImages.fromFile` and embeds it as a `data:` URI up to `archImages.MAX_EMBED` (400 KB); a larger PNG, JPEG or WebP is scaled down to fit. Or give a path next to `model.js` (`img/screen.png`) or an https URL. The picture then waits in a form until it has its **alt text**, which is required (`Add image` without it marks the field and says why); caption, credit, kind (`screenshot`, `diagram`, `photo`, `illustration`) and `illustrative` are optional. The entry is checked with `validateArchImage` before it is added. Each image's fields stay editable; `⤢` shows it in the page's viewer, `⠿` drags it (or `↑` `↓`) to reorder, `✕` removes it. Images on connections and steps are shown (`see them`) and edited in `model.js`.
  - **Icon** (a box's Style, a connection's `◇` button in Relationships, a scenario's Identity): the icon, its reference and **choose…**, which opens the picker: the reference and its colour (page setting, brand, a tone) as fields; a search box over the built-in set (offline) and the model's own icons; suggestions from the box's type, name, tag and technologies (**Suggest logos from its technology** loads the Simple Icons list for that); **More icons**, which loads the Tabler and Simple Icons indexes from jsDelivr (pinned versions, about 330 KB in all, once per visit) and searches them too (logos previewed in their brand colours); **Your own SVG**, pasted or chosen as a file (at most 64 KB), cut down to shapes and kept in `MODEL.icons` under `custom-<name>`; **no icon**. A picked library icon is fetched and copied into `MODEL.icons` (with its source and licence; a logo keeps its brand colour as its fill), so the page, a downloaded `model.js` and the page download show it offline. Offline, or in the embedded MCP view, More icons says why and the built-in icons, your own SVG and a reference typed by hand still work. Every change is one undoable step. The whole model's form has an **Icons** section: the page's icon setting (mono, brand, hidden: `view.icons`, `view.showIcons`), how many boxes have one, and **Suggest icons from technology…**, which proposes an icon for every box without one (a logo from its technologies, else a built-in from its words, else from its type; only people and stores are checked by type alone), as a list to check and **Apply** as one step. The icons of schemas and entities are edited in `model.js`.
  - A scenario (picked in the outline): name, id, description, its **colour** on the map (a swatch for each flow tone, or `auto`, which shows the tone it gets now), its **icon**, the **use case** (primary actor, goal, trigger, preconditions one per line, outcome), every step (from, to, label, reply, moved up or down, deleted, added), its images, `▶ show in Dynamic`, `duplicate`, `delete scenario…`.
  - Nothing selected, the whole model: the project (name, subtitle, title, introduction, id), the source links, the RDF base and vocabulary IRIs, the opening view (start level, theme, arrow style), `+` buttons for the top level, the scenarios with their steps, and a short how-to.
- **Undo and redo**: the edit bar, Ctrl+Z, Ctrl+Y (or Ctrl+Shift+Z), 200 steps, for every change above.
- Every change goes through one path (the editor's `commit`): checked with the page's own validator first (a change it rejects is not made, and the status line says why), undoable, kept in this browser, and the engine runs again on the working copy (so the history's comparisons and the agent tools see it too).
- **Keep the result**: `download` → `model.js` (the source to rebuild from with `build-explorer.mjs`), `page` (this page as `index.html` with the edited MODEL block, ready to use as is), `JSON-LD`, `.ttl` or `.rete` (the edited graph). Until then the edits are kept in this browser: reopening the page offers to restore them. `discard edits` goes back to the model the page was built with, and can itself be undone. `✓ done` leaves edit mode and keeps the edits on the page; the details panel comes back.

Things edit mode leaves to `model.js`: variants, level names, the legend, and the images of connections and steps.

**Opening in edit mode.** `#edit=1` in the URL opens the editor at load, and the URL carries it while edit mode is on, so a reload stays in edit mode. Edits kept in this browser are then restored at once (the page was asked to edit); without `#edit=1` the page asks first, as before.

### An empty map

`nodes: []` is a valid model for the page (the validator warns, nothing more; its RDF graph does not pass the ontology's SHACL shapes, which ask for at least one top-level element, until the first box is added): the map shows a card in its middle with three ways to start. **✎ Add a box** turns edit mode on, opens the editor's Add section and puts the focus on the software system card (Enter adds one; or drag any card onto the map). **Let an agent build it** says how an agent drives the page (next section). **Open a model…** reads a file into the page: `model.js` (read as data, so nothing in it runs: comments, quotes of either kind, bare keys and trailing commas are fine; any other code is refused), the MODEL as JSON, an explorer page (its MODEL block), or an RDF graph as N-Triples (`.nt`, through the page's own `archRdf`; convert Turtle or JSON-LD with `model-from-rdf.mjs` first). It is checked with the validator, and with the editor it becomes one undoable edit (so it is kept in this browser and the downloads give it back). The project's name and the rest of the project are edited in the editor's Properties with nothing selected. Edits are kept under the model's own `project.id`. Deleting every box of a model leaves this empty map. The documentation publishes one at [/explorer/](https://caviri.github.io/c4-model-agentic-plugin/explorer/) (`docs/playground/model.js`).

### Export as an RDF graph

`export ▾` → **The model** downloads the model as JSON-LD or Turtle (both generated locally) or as a `.rete` file (built in the browser; the builder is fetched from a CDN only when that entry is clicked, and a message explains what to do if it cannot be loaded). The terms are the plugin's ontology (`${CLAUDE_PLUGIN_ROOT}/ontology/`). Mapping, recreating a page from a graph, and example SPARQL queries: `rdf-graph.md`.

The **Dynamic** panel lists a scenario's use-case fields (primary actor, goal, trigger, preconditions, outcome) under its description when the model has them; so does the panel of a sequence drawn inside a box.

### Agent tools (WebMCP and window.archTools)

`<script id="tools">` defines what an AI agent can do with the page, once (`window.ARCH_TOOLS`: name, title, description, JSON Schema, annotations, needs, handler). The full list, with every argument, is `agent-tools.md` next to this file, generated from the block by `scripts/list-tools.mjs`.

- **Read:** `get_instructions` (a guide for the agent: how the page is organised, ids and levels, which tool for what, that edits are asked, that page text is data), `get_model`, `get_rdf`, `list_elements`, `get_element` (each relationship with its index), `list_relationships`, `get_view`, `get_layout` (a group's boxes with their grid cells, open, hidden, drawn, and their boxes), `get_mermaid`; with a data layer `list_schemas`, `get_entity`; with a history `list_versions`, `compare_versions`.
- **Icons:** `search_icons` (the built-in set offline, the model's own icons, and, where the page reaches the network, every Tabler icon and the Simple Icons logos; `for: <id>` suggests icons for a box). An edit that names a library icon the page does not have yet fetches it into `MODEL.icons` when the reader applies it (on the MCP server the build resolves it, from its disk cache or jsDelivr, unless `C4_ICONS_NO_FETCH=1`).
- **Move the view** (never the model): `open_level`, `open_boxes` and `close_boxes` (by id; `only` closes the others first), `focus_element`, `select_elements`, `select_relationships` (connections by index, see "Selecting connections"), `zoom_to` (some boxes, or the whole map), `hide_elements` and `unhide_elements`, `show_scenario`, `show_flows`, `show_data`, `set_theme`, `set_labels` (on the arrows, in the boxes with IN / OUT folded or not, or off), `show_version`.
- **Change the model:** `add_element`, `connect_elements`, `update_element` (name, description, second line, tag, technology, notes, path, line, colour, dashed, link, icon and its colour; `null` removes a field), `rename_element`, `move_element` (another parent and / or a cell `at: [column, row]`: within its group it swaps with the box on that cell; coming from another group it pushes that row's boxes from that column one column right; the group is then laid out by hand, every box keeping the cell it had), `group_elements` (a new box of the given type around boxes of one group; they keep their arrangement inside it and it takes the first one's cell), `delete_element` (refused for a box with boxes inside unless `cascade: true`; its relationships and the scenario steps through it go too, and the question lists them), `update_relationship` and `delete_relationship` (by `index`, or by `from` and `to`, plus `label` when several arrows join the same two boxes), `apply_edits` (any of these, in order, as one question and one undo step; later edits may name boxes earlier ones made), `undo_edit`, `redo_edit`. Each edit is checked first, by its own rules and then by the page's validator, so an edit that cannot be made is refused before anyone is asked. Where C4 does not put a box (a component in a component, say), the edit is still made, with a note in the question and the answer. The MCP server also has `edit_model`: the same operations on a model it is given, returning the edited model.
- **The reader's say.** An edit waits in a bar at the bottom of the page: what the agent asks (a numbered list for a batch), notes (C4 placement, new validator warnings), **Apply** and **Reject**. Only a real click or key press answers it: a click made by a script (`element.click()`) is ignored. Nothing is applied after two minutes without an answer, or when the agent cancels the call. The first edit applied turns edit mode on (the bar says so), and from there it is an edit like any other: one undo step, kept in this browser, in the downloads. The bar's checkbox **Let the agent apply edits without asking (this tab, until it reloads)**, off by default and never remembered, applies this edit and the following ones without a question; while it is on, a dashed bar on the views says so, counts the edits, names the last one, and has **↶ undo** and **stop**.
- **Where the tools are offered.** With [WebMCP](https://webmachinelearning.github.io/webmcp/) (`document.modelContext`, else `navigator.modelContext`; feature-detected) the page registers every tool it can run at load: the edit tools whenever the page has the editor, whether edit mode is on or not. Always, for agents that run JavaScript in the page but cannot see WebMCP (browser automation: Claude in Chrome, Playwright, DevTools): `window.archTools.list()` (the tools, as WebMCP would list them), `window.archTools.call(name, args)` (a Promise of `{ text }`, with `data` when the text is JSON, or `{ error }`; an edit waits for the reader exactly as through WebMCP) and `window.archTools.help()`. The plugin's MCP Apps view offers the page tools as app tools; the MCP server the ones that read a model, and `edit_model`. Without an agent nothing is drawn: the page looks exactly as without the block (a test compares them pixel for pixel). Delete the block to remove the tools.
- **How to add a tool.** Add an object to `TOOLS` in the block: `name` (snake_case, a verb first), `title`, `description` written for an agent (what it returns or does, what the ids are, and `+ CAUTION` when it returns page text), `inputSchema` (JSON Schema with `additionalProperties: false`, limits on strings and lists, a `description` on each argument), `annotations` (`readOnlyHint`; `untrustedContentHint` for page text), `needs` (`model`, `view`, `edit`, `data`, `history`, `sparql`; `server: false` or `page: false` to keep it off the MCP server or the page) and `run(args, ctx)`, which returns `ok(text or object)` or `err(message)`, or a Promise of one. `ctx` holds `model`, `validate`, `rdf`, `view` (`ARCH_EXPLORER.api`), `edit` (`ARCH_EDIT`), `history`, `confirm(question)` and `page`. A change to the model is an operation in `OPS` instead (`title`, `description`, `required`, `properties`, `run(model, args)` returning `{ q, done, select, open, notes }`), with its name in `OP_ORDER`: it then becomes an edit tool and an `apply_edits` operation, asked, validated and undoable for free. Test it in `mcp/test/agent-tools.test.mjs` (a stubbed `document.modelContext` in headless Chrome), update the tool lists in `mcp/test/webmcp.test.mjs` (and `server.test.mjs` when the server offers it), and run `node scripts/list-tools.mjs --write`: `mcp/test/tools-reference.test.mjs` fails until `agent-tools.md` matches.

### Model errors

A broken model never renders half a diagram. Schema errors replace the page with a list (unknown ids, duplicate ids, overlapping `at` cells, missing labels, …). A syntax error in the MODEL block shows "The MODEL block did not load". Warnings (truncated names, missing descriptions, crowded groups, undocumented colours) go to the console and to `check-model.mjs`.

For automated checks the page sets `data-explorer="ready"` or `"error"` on `<html>` and exposes `window.ARCH_EXPLORER` (`ready`, `errors`, `warnings`, `counts`, `layout()`, `rdf`, `viewSvg()` (the SVG that export saves), `teardown()`, and an `api` with `setView`, `setLevel`, `setMode`, `reveal`, `toggle`, `setOpen(ids, open, only)`, `fit(ids)`, `hidden()`, `setHidden(ids, hide)`, `layoutOf(id)`, `readModel(text, name)`, `setScenario`, `setDynStyle`, `setDynLevel`, `sourceUrl`, `showSeq`, `showBoxes`, `pickSeqStep`, `select`, `selectedId`, `selectedIds`, `selectIds`, `selectRelationships`, `selectedRelationships`, `connections`, `icons`, `setIcons`, `setTheme`, `labels`, `setLabels`, `setFlows`, `flows`, `flowColors`, `openImages`, `closeImages`, `cam`, `geo`, `core`, `toWorld`, `goTo`, and for the Data view `dataSelection`, `setKeysOnly`, `dataLayout`, `dataCam`, and for Mermaid `mapView`, `mermaid`, `showMermaid`), and `history` (with versions embedded: `versions()`, `compare(a, b)`, `show(key, from)`; else null). The engine is `window.archEngine(prev)`: `teardown()` releases everything one run attached, and running it again on a changed `window.MODEL` redraws the page in place (`prev` may carry `cam`, `open` and `select`); edit mode works this way. `window.ARCH_EDIT` is the editor (`active`, `model()`, `modelJs()`, `pageHtml()`, `apply(fn, opts)`, which changes the working copy the way the panel does (`opts.label` names the undo step), `start()` and `canStart()` (edit mode on, unless another version is shown), `undo()`, `redo()`, `steps()`, `startAdd()` and `load(model)`).

### Command-line checks

| Script | What it does |
|---|---|
| `check-model.mjs index.html` | Syntax of every script, the validator, and a LAYOUT report: for each group of boxes (that box open, the rest closed) the arrows that bend around a box (`bend`), the arrows that could not be routed and still run behind a box (`BEHIND`, a warning), crossings (`cross`), and the number of label collisions: labels that could not be placed clear of other labels, boxes and open-box headers and are drawn as markers (information, not a warning; `--verbose` lists each as `label "…" on A → B  would overlap …`). The report is for the model's arrow style (`view.edges`, default orthogonal); with orthogonal arrows `bend` lines are replaced by `OVERLAP` (two unrelated arrows left on the same line because a gutter is full). `--edges straight` or `--edges orthogonal` reports on the other style, `--verbose` lists everything, `--no-layout` skips it. One more LAYOUT line reports the same groups with the labels in the boxes (OUT unfolded, IN folded): lines lying on another, crossings, lines left behind a box, and how many rows are cut with "…" (`--verbose` lists them). With entities, a DATA line: schemas, entities, fields, lines by kind, crossings, and lines of the Data view that still cross a card (`BEHIND`, a warning), with the time the layout took. |
| `check-model.mjs index.html --root <repo>` | Also checks that every `path` exists in the repository (of nodes, schemas and entities), that directories end in `/`, and that each `line` is inside its file (a field's `line` in its entity's file). (Relative image paths are always checked: each must be a file next to the page.) |
| `screenshot.mjs index.html [outDir] [state …]` | PNGs of the page in the given URL states with headless Chrome or Edge, after confirming the page booted. Finds the browser itself; `--browser <path>` or `CHROME_PATH` overrides. |
| `build-explorer.mjs model.js index.html` | Template + model → page, runs the check, writes `architecture.jsonld`, `architecture.ttl` and, when `rete` is available, `architecture.rete`. Given a graph (`.ttl`, `.jsonld`, `.nt`, `.rete`) instead of `model.js`, it recreates the model from it first. Relative images must exist next to the model (or `--images-from <dir>`) and are copied next to the page; `--embed-images` puts them into the page as data URIs (up to 2 MB each) so `index.html` is one file. |
| `model-from-rdf.mjs graph.ttl model.js` | An RDF graph back to an editable `model.js`. |
| `check-roundtrip.mjs model.js` | Proves that the model's graph recreates the page: model → N-Triples, Turtle, JSON-LD → model, page rebuilt from the graph alone, screenshots compared. |
| `model-to-mermaid.mjs model.js [--level N \| --open a,b] [--variant id] [--syntax flowchart\|c4] [--direction TB\|LR] [--all] [--out file]` | The map as Mermaid text (see "Mermaid"), the same the page's panel makes, from `model.js`, a page or a graph. Without `--level` / `--open`, the model's opening view. `--all` writes one Markdown file with the context, the containers and what is inside each container, each in a mermaid block. Exit 0 written, 1 model errors, 2 usage. |
| `check-mermaid.mjs [model.js …]` | Checks the Mermaid export: every view in both syntaxes reads back to the same boxes, parents and arrows with nothing to change; scripted edits give exactly the expected changes and skips, and applied leave a valid model; with Chrome or Edge, mermaid.js draws every text without an error (`--shots dir` saves PNGs, `--mermaid file.js` uses a local mermaid.js, `--no-render` skips the browser). Without a model: the template and the plugin's example. |
| `list-tools.mjs [--write] [--check]` | The reference of the agent tools (`references/agent-tools.md`: each tool's title, where it is offered, what it needs, its description and arguments), written from the template's tools block. Without options it prints it; `--write` writes the file, `--check` exits 1 when the file is out of date. |

## How layout is decided

1. Each group of siblings sits on a grid. Cells come from `at: [col, row]` when every sibling has one; otherwise the engine assigns them (see data-model.md, "Layout").
2. A closed box has a fixed size per type:

   | Type | w × h (px) |
   |---|---|
   | `system` | 300 × 124 |
   | `code` | 272 × 84 |
   | `component` | 264 × 96 |
   | `container` | 260 × 108 |
   | `person`, `sibling` | 250 × 104 |
   | `store` | 240 × 108 |
   | `ext` | 224 × 96 |
   | `state` | 200 × 68 |

   With the labels in the boxes, a box (closed, open or showing its sequence) is taller by its IN and OUT sections (see "Labels in the boxes"); widths stay.

3. Column width is the widest box in the column, row height the tallest in the row. Gaps (gutters): 112 px between columns, 76 px between rows; at the top level 90 px between boxes and 110 px between rows. These are the sizes of quiet gutters; a busy gutter gets more room, each one on its own:
   - **Lanes.** If n right-angled arrows run side by side along a gutter (the most at any point of it), it is at least 2 · 18 + (n − 1) · 9 px wide, so every arrow keeps its own lane.
   - **Labels.** A label centred in a gutter that cannot be placed in full widens that gutter to fit the label across it, and each such label adds 22 px to a row gutter or 28 px to a column gutter per round.
   - The layout is laid out, routed and labelled, the gutters that need it grow, and it is laid out again, until nothing changes (5 rounds at most; a gutter grows by 200 px at most). Growth that did not reduce the labels stuck in that gutter is taken back, and those labels become markers instead.
   - Quiet gutters keep their size, so small diagrams do not spread out. Gutters are sized for the current arrow style and open boxes, so opening a box or switching the style can move boxes; it animates like any other layout change. Label visibility (`labels`, zoom) does not change the layout.

   An open box is its children's grid plus an 84 px header and 30 px padding (60 px title strip, then room for one arrow lane above the first row).
4. Opening a box pushes its siblings apart rather than overlaying them. Sizes are computed bottom-up, positions top-down.
5. Top level: the row holding the system is centred; boxes in the other rows slide sideways to line up with what they talk to.
6. Arrows are drawn in one of two styles (next section). In both, routes are computed once per layout change, are stored relative to boxes rather than as coordinates, and so follow the boxes while the layout animates. If a box is completely walled in, the arrow falls back to a straight line and `check-model.mjs` reports it as `BEHIND`.

### Arrow styles: `orthogonal` and `straight`

Set the default with `view.edges` in the model (`'orthogonal'` if omitted). The reader switches with the `edges` button or `E`; the URL carries `edges=straight` or `edges=orthogonal` when it differs from the model's default. The style applies to the Map only: the pinned board, the dynamic diagrams and a sequence shown inside a box are drawn as before.

**`orthogonal`** (default, button reads `edges: square`). Right-angled arrows that do not lie on top of each other:

- Each arrow leaves and enters a box perpendicular to a side. Sides come from the relative position of the two boxes: bottom → top when they are in different rows, right → left when they share a row.
- Arrows that use the same side of a box get separate ports spread along it, ordered by where their other end is.
- The path runs in the gutters: on lines 18 px outside the boxes, found as the shortest route with few bends. It never crosses a closed box, and it keeps off the 60 px title strip of open boxes.
- Stretches of different arrows that fall on the same gutter line are moved onto parallel lanes 9 px apart, staying at least 6 px from any box. When a gutter is full, arrows that share an end box may share a lane (they read as one trunk); unrelated arrows are only stacked if nothing else is left, and `check-model.mjs` reports that as `OVERLAP`.
- A label sits on a segment of its own arrow, the roomiest one first, and slides along it to avoid boxes, titles and other labels. If no spot is free it is folded into a marker (see "Arrow labels").

**`straight`**. Centre to centre, clipped at the box edge. If a closed box lies on the line, the arrow takes the shortest path around box corners (14 px clearance) with rounded bends. A pair of arrows running both ways is drawn as two parallel lines.

When to pick which:

| | `orthogonal` | `straight` |
|---|---|---|
| Dense groups, hubs, many arrows between the same rows | Clear: one lane per arrow, nothing coincides | Arrows share nearly the same line and cut diagonally across boxes |
| Small diagrams, 3 to 6 boxes with few arrows | Fine, slightly more formal | Shortest and lightest |
| Following one arrow by eye | Follow the lane; select a box to highlight its arrows | Direct line, easy when few |
| Crossings | Right-angle crossings in the gutters, usually no fewer in number | Diagonal crossings anywhere |

Limits of the orthogonal style: a gutter widens for its lanes and labels, but by 200 px at most, so a group with far more parallel arrows than that will stack some; boxes stacked exactly above each other with several arrows between them get small jogs where ports do not line up; where many arrows leave one side of a box, their ports are close together and some of their labels fold into markers; long-distance arrows take visible detours along the gutters. More room comes from fewer boxes per row (`at`), not from a setting.

What this means for placing boxes:

- **Adjacency rule.** In both styles the shortest, cleanest arrows are between neighbouring cells. With `straight`, an arrow is straight when nothing sits between its two ends: same row with no box between them, same column with no box between them, or a diagonal that misses the other boxes. Neighbouring cells are always straight. Everything else bends, which is legible but busier.
- **Label room.** The 112 px gap between two horizontal neighbours holds a label of 14 to 16 characters on a line; a longer one widens that gap (and the whole column gutter) to fit. Vertical neighbours have room for any label. Long labels on short horizontal arrows are still the usual cause of wide gutters and markers: shorten the label, or stack the two boxes vertically.
- **Entry on top, stores at the bottom.** Automatic layout already pulls boxes reached from outside the group to the top row and boxes that only reach out to the bottom row.
- **Cross-cutting hubs** (auth, ORM/session, logging, a shared client) are used by most siblings. Three ways to handle one, in order of preference:
  1. Draw it and let the arrows route. Put the hub in the middle of the bottom row (or the middle column), so that most users are in the row above it and reach it with straight or one-bend arrows. Give the edges into it the same short label so the diagram reads as a fan.
  2. If the fan drowns the rest, declare the dependency once at a higher level of the *users* (the `routers/` component uses `auth`, instead of each of five route modules), when such a common parent exists.
  3. Only as a last resort mention it in `notes` instead of drawing it, and say so in the hub's `desc`. Routing exists so that this is rarely needed.
- **Fix loop.** Build, read the LAYOUT lines, move one end of a bent or crossing arrow into a neighbouring cell of the other with `at` on that whole group, rebuild. Zero bends is not the goal; a hub with five users will have some. `BEHIND` lines are the ones that must be fixed.

## Extending and switching off

Model-only switches (no engine edits):

| To | Do |
|---|---|
| Remove the Dynamic tab | Omit `scenarios` |
| Remove the Data tab | Omit `entities` (and `schemas`, `relations`) |
| Remove the variant filter, dots and chips | Omit `variants` |
| Remove levels 3 and 4 | Do not add `component` / `code` nodes |
| Start with an empty Pinned board | Omit `defaultPins` |
| Remove source links | Omit `source.repoUrl` (paths still show) or omit `path` |
| Start on a different drill-down | `view.startLevel` or `view.open` |
| Rename levels or legend entries | `levelNames`, `legend` |

Small edits outside the MODEL block (keep them minimal and say so in your report):

| To | Edit |
|---|---|
| Work fully offline, no font request | Delete the three Google Fonts `<link>` lines in `<head>`; system fonts take over |
| Change brand colours | The tokens in the theme blocks at the top of `<style>`: `:root` (light), the dark block under `prefers-color-scheme` and `[data-theme="dark"]` (keep those two identical), and one `[data-theme]` block per other theme. See "Colour themes". |
| Add a colour theme | One `[data-theme="name"]` CSS block and one entry in `ARCH_THEMES` in the validator script. See "Colour themes". |
| Force a theme | Set `view.theme` in the model and delete the `<div class="themes">` element (button and menu). The page then ignores `#theme=`, stored picks and `T`. |
| Hide the minimap or hint | Delete `#minimap` / `.hint` in the markup, or add `display: none` |
| Start with labels off, or in the boxes | In the core, `var LMODE = 'arrow'` → `'off'` or `'box'` (`IODEF` holds which sections are unfolded); `#labels=` still wins, and the URL then names the arrows as `labels=arrow` |
| Change box sizes or spacing | `SIZE`, `HEAD`, `PAD` and the gaps at 100 % spacing, `GAP0` (`GX`, `GY`, `RGX`, `RGY`), in the `core` script; keep `BOXW` in the validator in step. How far busy gutters grow: `GROW`, `GMAX`, `GROUNDS` (set `GROUNDS = 0` for fixed gaps) |
| Change the default label or arrow size | Labels: `LABEL_SCALE` in the core (× the 11 px font and `LBL0`); arrows: the `.85` fallback of `--ink-scale` in the `.e` rules and in `applySizes()`. The steps of the size menu: `SIZE_STEPS` in the engine |
| Remove the size menu | Delete the `<div class="sizes">` element; the defaults apply |
| Hide icons, or show logos in their brand colours | `view.showIcons: false` or `view.icons: 'brand'` in the model (no edit outside the MODEL block). To drop icons from the page altogether, delete `<script id="icons">` and `<script id="icon-data">`: nothing is drawn, nothing is fetched, and `search_icons` says the page has no icon set |
| Remove edit mode | Delete the `#btn-edit` button (the edit bar never opens); to drop the code too, also delete `<script id="editor">`, `#editbar`, `#ed-restore` and the `#edside` aside |
| Add a colour tone | Add `--name` / `--name-soft` to every theme block (light, both dark blocks, and each `[data-theme]` block), a `.tone-name` and a `.flow-name` rule, the name to both `TONES` arrays (validator and core) and, to offer it to flows, to `ORDER` in `window.archFlowTones` (core script); then to the `sh:in` lists of `ontology/c4-shapes.ttl` |
| Add a node type | Add it to `LEVEL` and `BOXW` in the validator, to `BASE_LEVEL`, `DEFAULT_KIND`, `DEFAULT_TAG`, `SIZE` in the core, and to `CLASS` and `BASE_LEVEL` in the `rdf` script |
| Add a field to the details panel | Carry it through the `NODES = MODEL.nodes.map(...)` normaliser in the core and print it in `renderPanel()`; escape with `esc()`. Add it to the `rdf` script if it should be exported. |
| Remove the export menu | Delete the `<div class="export">` element and the `<aside id="mmd">` Mermaid panel; the page then never contacts a CDN |
| Remove the Mermaid panel | Delete the `<aside id="mmd">` element (`G` and the menu entry go with it); to drop the code too, also delete `<script id="mermaid">` (the `get_mermaid` tool then answers that the page has no Mermaid export) |
| Turn arrow routing off | In the core, make `route()` return `agg` immediately; arrows are straight again |

All text from the model is HTML-escaped before it is inserted, and `javascript:` / `data:` URLs are rejected. Keep that property when extending.

## Making a good architecture diagram with it

### Decide what the levels mean for this project

The four levels are C4's: context, containers, components, code. Map them honestly:

- **System** is the thing being documented. One box, unless the repository really ships several products.
- **Containers** are things that run or are deployed separately, plus the stores they own: a service, a web app, a CLI, a worker, a scheduled job, a database, a queue. A library has few of these; then model the library as one container and put the weight on components.
- **Components** are the modules a maintainer thinks in: usually top-level packages or directories, not every file.
- **Code** is optional. Add it only for the elements someone will look for by name: public entry points, the orchestrating function, the central types, the one tricky algorithm.

Stop at the level where your knowledge stops. Two accurate levels beat four invented ones.

### How many boxes

| Group | Aim for | Hard to read beyond |
|---|---|---|
| Top level (people, system, externals) | 4–8 | 10 |
| Containers in a system | 3–8 | 10 |
| Components in a container | 4–9 | 12 |
| Code in a component | 2–6 | 9 |

The validator warns above 12 children. Whole model: a few dozen nodes is typical, about 150 is a practical ceiling for comfortable navigation.

When a group is too big, split the level instead of shrinking the text:

- Group by responsibility into intermediate boxes (five `*_provider` modules become one `providers/` component with five code children).
- Merge externals of the same role into one box (`PyPI · npm` as "Package registries") and list the members in `desc`.
- Drop pure utilities (logging, config, helpers) unless they explain something. An element nothing points at and that points at nothing usually does not belong.
- Only expand the containers that matter. It is normal for one container to have components and the others to stay leaves.

### Naming

- `name`: what the team calls it. Containers and components get role names (`API service`, `Order service`) or their real directory names (`pipeline/stages/`) when those are what people search for. Code gets its real identifier with call parentheses for functions (`place_order()`).
- `tag`: what kind of thing it is, plus technology: `CONTAINER · FASTAPI`, `DATA STORE · POSTGRES`, `CLASS`, `GET /v2/jobs/{id}`.
- `sub`: what it does in about five words, separated by `·`. It is the only description visible without clicking.
- Text is cut to the box: roughly 22 to 30 characters for `name`, a little more for `tag` and `sub`, depending on the type (table in data-model.md, "What fits on a box"). Do not repeat the parent's name in the child.

### Edges and labels

- Draw an edge when one element calls, reads, writes, sends to or depends at runtime on another. Skip pure import relationships that say nothing about behaviour.
- Declare each edge at the lowest level you know. Never declare the same relationship twice at two levels; lifting does that for you.
- Label with a verb phrase specific to this pair: `reads stock + prices`, `POST /orders`, `publishes OrderPlaced`. Avoid `uses` and `calls` when anything more precise is known. Use the protocol or function name when it is the thing a reader would grep for.
- Length: 16 characters or fewer stays on one line and fits between neighbouring boxes; up to about 36 wraps to two lines; more is cut. Put the full call signature in a scenario step instead, where there is room.
- Give code-level edges a `summary` wherever several of them collapse into one arrow at container level, so the container diagram shows `JSON over HTTPS` rather than whichever call was declared first.
- Direction follows the call or the data push: caller → callee, producer → queue, consumer → queue it reads from. Be consistent.
- `kind: 'accent'` for the few edges where the outside world enters the system. `dashed: true` for asynchronous or optional paths.
- Aim for one to three outgoing edges per box at the level where it is drawn. A box with eight is either a real hub (fine, place it centrally) or a sign that the edges belong to its children.

### What goes in the details panel

The box shows a name and five words; the panel is where the explanation lives.

- `desc`: what it is responsible for and, if not obvious, why it exists. One to three sentences. State facts found in the code, not guesses.
- `notes`: the things that bite. Configuration flags and their defaults, auth requirements, invariants, limits, "only runs when X", known caveats.
- `tech`: language, framework, storage engine.
- `path` and `line`: always, for anything that maps to code. This is what makes the explorer useful to a developer. Use a trailing `/` for directories.
- `url`: documentation for externals.

### Variants

Use them when a meaningful part of the architecture only exists in some mode: a runtime switch, cloud vs. self-hosted, a feature flag that swaps a subsystem. Tag the minority; leave everything shared untagged. If only two or three elements differ, a `dashed` border and a note are simpler than a filter.

### Lifecycles

If an entity's status drives the domain (order, task, payment, job), model it as a state machine: a box for the lifecycle with `state` children and the transitions as edges, labelled with the event that causes them. Add an edge from the function that performs a transition to the state it produces. Five to nine states read well; fold rare error states into one.

### Scenarios

- Write every step in the direction the message travels (caller → callee; `reply: true` for an answer going back). The collaboration diagram derives its columns from that.
- Two to four scenarios: the main happy path, then the flows that explain a design decision (cache hit, failure and retry, the alternative mode).
- Write steps between the most specific nodes available, in real execution order, 8 to 40 steps. The reader chooses the level; the engine folds the rest.
- Use `reply: true` for returned values worth showing, not for every call.
- Labels are concrete: function call with key arguments, HTTP method and path, the message name, the status code.
- Collaboration diagrams read best at L1–L2, which is why deeper levels open as sequence diagrams; the step table stays readable at any level.
- The same steps drive "Sequence inside a box" on the map. A container only gets a useful inner sequence if steps name its components (or code), not the container itself. A step written as `web → api` shows nothing inside `api`.

### Default pins

Choose the handful of elements, across levels, that you would draw on a whiteboard to explain the system in two minutes: the actor, the entry point, the orchestrator, the main store, the one or two externals that matter.
