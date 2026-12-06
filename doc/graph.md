# The graph

Nodes are vizzes (`vizzes/<id>/viz.yml`) and questions (`questions/<id>.yml`). The id is the folder or file name, in lower-case words joined by hyphens.

```yaml
# questions/how-does-fmri-work.yml
title: How does fMRI work?
links:
  - { to: averaging-scans, direction: back }
  - { to: field-distortion, direction: back, weight: 0.6 }
```

Any node may link to any node, with `links` in the same shape in both kinds of file. A link is a weighted line, usually an arrow. An arrow A → B always means the same thing: **understanding A helps with B**.

- `direction`:
  - `forward` (the default): this node → `to`;
  - `back`: `to` → this node, so an arrow can be declared from the file of the node it points at;
  - `both`: arrows at both ends;
  - `none`: a plain line, for nodes that belong together without one leading to the other.
- `weight`: how strong the link is, in (0, 1], default 1. The host draws stronger links thicker and can hide weak ones.

Two nodes have at most one edge. Links between the same pair, from either file, merge: opposite arrows become `both`, an arrow beats a plain line, and the larger weight wins. Cycles are allowed.

`npm run check` rejects links to unknown nodes, links to self and a node linking to the same node twice. `app/graph.ts` turns links into edges; the build writes all nodes and edges to `graph.json`.

## Host

The host lays nodes out in layers along one-way arrows, what helps on the left (`app/layout.ts`, elkjs, which breaks cycles itself; replaceable). Two-way arrows and plain lines do not affect the layout. Selecting a node dims everything outside its neighbourhood. The toolbar hides plain lines and edges below a weight. Addresses are hash routes, so any static host serves the site:

- `#/n/<id>?…`: the graph, centred on a node, with its values.
- `#/v/<id>?…`: one viz on its own page.
