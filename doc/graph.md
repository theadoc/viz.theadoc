# The graph

Nodes are vizzes (`vizzes/<id>/viz.yml`) and questions (`questions/<id>.yml`). The id is the folder or file name, in lower-case words joined by hyphens.

```yaml
# questions/how-does-fmri-work.yml
title: How does fMRI work?
links:
  - { to: averaging-scans }
  - { to: field-distortion, weight: 0.6 }
```

Any node may link to any node, with `links` in the same shape in both kinds of file. A link is a weighted line, usually an arrow. An arrow A → B always means the same thing: **A builds on B**. A question points to the vizzes that answer it; a viz points to the vizzes it builds on. Followed from a question, the arrows lead to everything that helps answer it.

- `direction`:
  - `forward` (the default): this node → `to`;
  - `back`: `to` → this node, so an arrow can be declared from the file of the node it points at;
  - `both`: arrows at both ends;
  - `none`: a plain line, for nodes that belong together without one leading to the other.
- `weight`: how strong the link is, in (0, 1], default 1. The host draws stronger links thicker and can hide weak ones.

Two nodes have at most one edge. Links between the same pair, from either file, merge: opposite arrows become `both`, an arrow beats a plain line, and the larger weight wins. Cycles are allowed.

`npm run check` rejects links to unknown nodes, links to self and a node linking to the same node twice. `app/graph.ts` turns links into edges; the build writes all nodes and edges to `graph.json`.

## Site

Astro builds one static page per address from `graph.json` (`src/pages/`, `src/content.ts`). Each page carries its content as plain HTML, so search engines read it without running anything; the live parts are React islands from `app/`.

- `/`: every question, with a picture of its graph. `scripts/previews.mjs` takes these in headless Chrome from `/q/<id>/?preview` once the pages are built, and takes one again only when the page or one of its frames changed. The same picture is the page's `og:image`.
- `/q/<id>/`: a question's graph, filling the window, with one button back to `/`. The graph holds what the question reaches by following arrows (`reachable` in `app/graph.ts`): its answers and everything they build on.
- `/v/<id>/?…`: one viz with its form, its values in the query, and links to what it answers, builds on and is needed by.
- `/map/#/n/<id>?…`: every node on one canvas, centred on a node, with its values. Old `#/n/` and `#/v/` addresses on `/` lead here and to `/v/<id>/`.

A graph lays nodes out in layers along one-way arrows, each node to the left of what it builds on (`app/layout.ts`, elkjs, which breaks cycles itself; replaceable). Two-way arrows and plain lines do not affect the layout. Selecting a node dims everything outside its neighbourhood. The toolbar hides plain lines and edges below a weight.
