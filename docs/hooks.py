"""MkDocs hook: things the site publishes that MkDocs does not build.

- The explorer, the deck and the user stories page that the plugin produced for examples/image-annotation-tool are
  copied into the built site under demo/ (the explorer with its img/ folder; the deck and the stories page are one
  file each, the stories page with its screens inside), and the pages in docs/example/ show them in a frame. The
  example folder stays the single source: rebuild the example and the docs pick it up. Besides the origin-trial token
  (below), the copies change in one way: the example's folders have other names on the site (architecture-explorer/
  is demo/explorer/), so links from one page to another are pointed at the site's names (the stories page links each
  journey to the explorer).
- docs/landing/ is the hand-made landing page. It replaces the index.html MkDocs writes for docs/index.md.
- docs/playground/index.html, the empty explorer (built by build-explorer.mjs from docs/playground/model.js), is
  published at explorer/, full screen, the way the landing page replaces the home page; the explorer guide is
  explorer-guide/. Old links to guide sections (explorer/#mermaid) are sent on to explorer-guide/#mermaid by a small
  script added to that page only, so the explorer's own URL states (explorer/#level=2) keep working.
- WEBMCP_ORIGIN_TRIAL (an environment variable of the docs build) or extra.webmcp_origin_trial in mkdocs.yml: a WebMCP
  origin-trial token for the site's origin, added as <meta http-equiv="origin-trial"> to the pages that offer WebMCP
  tools: the empty explorer and the example's explorer and deck (not the stories page, which has none and would carry
  the token into every story downloaded from it). Without it nothing is added (the pages then need the browser flag).
- The plugin icon (.claude-plugin/) becomes the site's logo and favicon under assets/.
- The ontology's Turtle files (ontology/**/*.ttl) are published as they are under ontology/, so the namespace
  .../ontology/c4# has its file at .../ontology/c4.ttl. The term reference pages (docs/ontology/c4.md, c4-data.md,
  c4-view.md, c4-history.md) are generated from those files at build time: a page holding <!-- terms: ontology/c4.ttl -->
  gets a section per term there, anchored by its local name, so .../ontology/c4#Container lands on it.
"""
import html
import os
import re
import shutil
from pathlib import Path

from mkdocs.structure.files import File

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / "examples" / "image-annotation-tool" / "communications"
LANDING = ROOT / "docs" / "landing"
ONTOLOGY = ROOT / "ontology"
ICONS = {"assets/icon.svg": ROOT / ".claude-plugin" / "icon-source.svg", "assets/icon.png": ROOT / ".claude-plugin" / "icon.png"}
PLAYGROUND = ROOT / "docs" / "playground"

# /explorer/ was the explorer guide: a bare anchor there (#mermaid, #edit-mode) is a guide section, so it goes on to
# explorer-guide/; the explorer's own states (#level=2, #view=data, and #map, #pins, #dynamic, #data alone) stay
GUIDE_ANCHORS = (
    "<script>/* docs: old links to the explorer guide's sections */(function () { var h = location.hash.slice(1); "
    "if (h && h.indexOf('=') < 0 && !/^(map|pins|dynamic|data)$/.test(h)) location.replace('../explorer-guide/#' + h); })();</script>\n"
)


def origin_trial(config):
    """The <meta> that turns WebMCP on for the site's origin, when a token is configured (else nothing)."""
    token = (os.environ.get("WEBMCP_ORIGIN_TRIAL") or (config.get("extra") or {}).get("webmcp_origin_trial") or "").strip()
    return f'<meta http-equiv="origin-trial" content="{html.escape(token, quote=True)}">\n' if token else ""


def into_head(page, extra):
    """extra right after <head>, before the page's own scripts (an origin-trial token must be there when they run)."""
    if not extra:
        return page
    m = re.search(r"<head(\s[^>]*)?>\n?", page, re.I)
    if not m:
        raise ValueError("docs/hooks.py: a published page has no <head>")
    c = re.compile(r"<meta charset[^>]*>\n?", re.I).match(page, m.end())   # after the charset, when it comes first
    at = c.end() if c else m.end()
    return page[:at] + extra + page[at:]

# site path -> (source folder, files and folders to copy; index.html is required)
DEMOS = {
    "demo/explorer": (OUTPUT / "architecture-explorer", ["index.html", "model.js", "architecture.jsonld", "architecture.ttl", "architecture.rete", "img"]),
    "demo/deck": (OUTPUT / "project-deck", ["index.html"]),
    "demo/stories": (OUTPUT / "user-stories", ["index.html", "stories.jsonld", "stories.ttl"]),
}


def relink(page):
    """Links from one example page to another ("../architecture-explorer/index.html" in the stories page's data) point
    where the site publishes that page ("../explorer/index.html")."""
    for target, (source, _) in DEMOS.items():
        page = page.replace(f'"../{source.name}/', f'"../{Path(target).name}/')
    return page


def on_files(files, config, **kwargs):
    # published as files of the site, so pages can link to them (and --strict checks those links)
    for f in sorted(ONTOLOGY.rglob("*.ttl")):
        files.append(File.generated(config, "ontology/" + f.relative_to(ONTOLOGY).as_posix(), abs_src_path=str(f)))
    return files


TERMS_MARK = re.compile(r"<!-- terms: (\S+) -->")


def on_page_markdown(markdown, page, config, files, **kwargs):
    m = TERMS_MARK.search(markdown)
    return markdown if not m else markdown[: m.start()] + term_reference(ROOT / m.group(1)) + markdown[m.end():]


def term_reference(path):
    """Markdown documenting every class and property a Turtle ontology file declares in its own namespace."""
    from rdflib import Graph, URIRef
    from rdflib.namespace import OWL, RDF, RDFS, SKOS, DCTERMS

    VANN = "http://purl.org/vocab/vann/"
    g = Graph()
    g.parse(path, format="turtle")
    onto = next(g.subjects(RDF.type, OWL.Ontology))
    ns = str(g.value(onto, URIRef(VANN + "preferredNamespaceUri")))
    prefix = str(g.value(onto, URIRef(VANN + "preferredNamespacePrefix")))
    known = dict(g.namespaces())
    pages = {}  # other ontology modules that have a term page of their own: namespace -> (prefix, page)
    for f in ONTOLOGY.glob("*.ttl"):
        if f.resolve() != Path(path).resolve() and (ROOT / "docs" / "ontology" / (f.stem + ".md")).is_file():
            o = Graph().parse(f, format="turtle")
            for s in o.subjects(RDF.type, OWL.Ontology):
                u = o.value(s, URIRef(VANN + "preferredNamespaceUri"))
                if u:
                    pages[str(u)] = (str(o.value(s, URIRef(VANN + "preferredNamespacePrefix"))), f.stem + ".md")

    def text(v):
        return " ".join(str(v).split())

    def ref(t):
        s = str(t)
        if s.startswith(ns):
            return f"[`{prefix}:{s[len(ns):]}`](#{s[len(ns):]})"
        for u, (p, page) in pages.items():
            if s.startswith(u):
                return f"[`{p}:{s[len(u):]}`]({page}#{s[len(u):]})"
        for p, u in sorted(known.items(), key=lambda kv: -len(str(kv[1]))):
            if p and s.startswith(str(u)):
                return f"`{p}:{s[len(str(u)):]}`"
        return f"<{s}>"

    def describe(t):
        # owl:unionOf in a domain or range
        if not isinstance(t, URIRef):
            members = g.value(t, OWL.unionOf)
            if members is not None:
                return " or ".join(ref(x) for x in g.items(members))
            return "(anonymous)"
        return ref(t)

    def en(t, p):
        vals = list(g.objects(t, p))
        return text(next((v for v in vals if getattr(v, "language", None) == "en"), vals[0])) if vals else ""

    kinds = [(OWL.Class, "Classes", "class"), (OWL.ObjectProperty, "Object properties", "object property"),
             (OWL.DatatypeProperty, "Datatype properties", "datatype property"),
             (OWL.AnnotationProperty, "Annotation properties", "annotation property"),
             (OWL.NamedIndividual, "Individuals", "individual")]
    out = [f"Namespace `{prefix}:` = `{ns}` · ontology `{onto}` · version {g.value(onto, OWL.versionInfo)} · "
           f"download [{Path(path).name}]({Path(path).name})", ""]
    sections = []
    for kind, title, label in kinds:
        terms = sorted((t for t in g.subjects(RDF.type, kind) if str(t).startswith(ns)), key=lambda t: str(t).lower())
        if not terms:
            continue
        out += [f"| {title} | |", "|---|---|"]
        out += [f"| [`{prefix}:{str(t)[len(ns):]}`](#{str(t)[len(ns):]}) | {en(t, SKOS.definition)} |" for t in terms]
        out.append("")
        for t in terms:
            local = str(t)[len(ns):]
            sec = [f"### {local} {{ #{local} }}", "", f"`{prefix}:{local}` · {label} · {en(t, RDFS.label)}", "", en(t, SKOS.definition), ""]
            facts = []
            for p, name in ((RDFS.subClassOf, "Subclass of"), (OWL.disjointWith, "Disjoint with"), (RDFS.subPropertyOf, "Subproperty of"),
                            (OWL.inverseOf, "Inverse of"), (RDFS.domain, "Domain"), (RDFS.range, "Range")):
                vals = list(g.objects(t, p))
                if vals:
                    facts.append(f"- {name}: " + ", ".join(describe(v) for v in vals))
            subs = sorted(g.subjects(RDFS.subClassOf, t), key=str)
            if subs:
                facts.append("- Subclasses: " + ", ".join(ref(s) for s in subs))
            for p, name in ((RDFS.comment, "Note"), (SKOS.scopeNote, "Scope"), (SKOS.example, "Example")):
                vals = list(g.objects(t, p))
                if vals:
                    facts.append(f"- {name}: " + " · ".join(text(v) if p != SKOS.example else f"`{text(v)}`" for v in vals))
            src = list(g.objects(t, DCTERMS.source))
            if src:
                facts.append("- Source: " + ", ".join(f"<{s}>" for s in src))
            facts.append(f"- IRI: `{t}`")
            sections += sec + facts + [""]
    return "\n".join(out + ["## Terms", ""] + sections)


def on_post_build(config, **kwargs):
    site = Path(config["site_dir"])
    for target, (source, names) in DEMOS.items():
        if not (source / "index.html").is_file():
            raise FileNotFoundError(f"docs/hooks.py: {source / 'index.html'} is missing; build the example first")
        dest = site / target
        dest.mkdir(parents=True, exist_ok=True)
        for name in names:
            if (source / name).is_file():
                shutil.copy2(source / name, dest / name)
            # a folder: the explorer's img/, the pictures it shows from files next to it (build-explorer.mjs copies
            # them there); the stories page has its screens inside, so its img/ (their source) stays behind
            elif (source / name).is_dir():
                shutil.copytree(source / name, dest / name, dirs_exist_ok=True)
        page = dest / "index.html"
        text = relink(page.read_text(encoding="utf-8"))
        # the token only where WebMCP tools are registered (document.modelContext / navigator.modelContext)
        page.write_text(into_head(text, origin_trial(config) if "modelContext" in text else ""), encoding="utf-8")

    # the empty explorer, full screen at explorer/
    if not (PLAYGROUND / "index.html").is_file():
        raise FileNotFoundError("docs/hooks.py: docs/playground/index.html is missing; build it with build-explorer.mjs")
    (site / "explorer").mkdir(parents=True, exist_ok=True)
    page = (PLAYGROUND / "index.html").read_text(encoding="utf-8")
    icon = '<link rel="icon" href="../assets/icon.png">\n'   # the site's icon (the page has none of its own)
    (site / "explorer" / "index.html").write_text(into_head(page, GUIDE_ANCHORS + icon + origin_trial(config)), encoding="utf-8")

    for target, source in ICONS.items():
        (site / target).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, site / target)

    # the landing page replaces the MkDocs home page; its other files sit next to it
    for f in LANDING.iterdir():
        if f.is_file():
            shutil.copy2(f, site / f.name)


def on_serve(server, config, builder, **kwargs):
    # `mkdocs serve` rebuilds when the example output, the landing page or the ontology changes
    server.watch(str(OUTPUT))
    server.watch(str(LANDING))
    server.watch(str(ONTOLOGY))
    server.watch(str(PLAYGROUND))
    return server
