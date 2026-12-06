# The graph

Nodes are vizzes (`vizzes/<id>/viz.yml`) and questions (`questions/<id>.yml`). The id is the folder or file name, in lower-case words joined by hyphens.

```yaml
# questions/how-does-fmri-work.yml
title: How does fMRI work?
links:
  - { to: averaging-scans, type: prerequisite, weight: 1 }
  - { to: field-distortion, type: prerequisite, weight: 0.6 }
```

Any node may link to any node, with `links` in the same shape in both kinds of file:

- `prerequisite`: `to` is a prerequisite of this node. Prerequisites must not form a cycle.
- `see-also`: a symmetric link. Declared from both sides, it counts once, with the larger weight.
- `weight`: how strong the link is, in (0, 1], default 1. The host draws stronger links thicker and can hide weak ones.

`npm run check` rejects links to unknown nodes, links to self, duplicates and cycles. `app/graph.ts` turns links into edges; the build writes all nodes and edges to `graph.json`.

## Host

The host lays nodes out in layers along prerequisite edges, foundations on the left (`app/layout.ts`, elkjs; replaceable). Selecting a node dims everything outside its neighbourhood. The toolbar hides edge types and edges below a weight. Addresses are hash routes, so any static host serves the site:

- `#/n/<id>?…`: the graph, centred on a node, with its values.
- `#/v/<id>?…`: one viz on its own page.
