# The graph

Nodes are vizzes (`vizzes/<id>/viz.yml`) and questions (`questions/<id>.yml`). The id is the folder or file name, in lower-case words joined by hyphens.

```yaml
# questions/how-does-fmri-work.yml
title: How does fMRI work?
links:
  - { to: averaging-scans }
  - { to: field-distortion }
```

Any node may link to any node, with `links` in the same shape in both kinds of file. A link is a line, usually an arrow. An arrow A → B always means the same thing: **A leads to B**. A question points to the vizzes that answer it and to its follow-up questions; a viz points to the vizzes that build on it; a question or viz that helps before a question points to that question. Arrows run from what you understand first to what it lets you understand next.

- `direction`:
  - `forward` (the default): this node → `to`;
  - `back`: `to` → this node, so an arrow can be declared from the file of the node it points at;
  - `both`: arrows at both ends;
  - `none`: a plain line, for nodes that belong together without one leading to the other.

Two nodes have at most one edge. Links between the same pair, from either file, merge: opposite arrows become `both`, and an arrow beats a plain line. Cycles are allowed.

`npm run check` rejects links to unknown nodes, links to self and a node linking to the same node twice. `app/graph.ts` turns links into edges; the build writes all nodes and edges to `graph.json`.

## Steps

A question can be told in order, for a journey whose vizzes belong together only through it ("What happens when you ask ChatGPT a question?", from the browser through the network and the GPU down to the physics and back):

```yaml
steps:
  - viz: text-to-tokens
    say: Before anything leaves your browser, your text is cut into tokens.
  - viz: next-token-softmax
    params: { temperature: 0 }
```

Each step shows a viz, with `say` (one or two sentences of Markdown) before it and `params` to start it from. The same viz may come twice. The order is the question's own and makes no edges: globally each step is only a link from the question to its viz, so its page lists the question under what it answers. A viz in `steps` is not also named in `links`; `links` hold the rest, such as follow-up questions. `npm run check` rejects steps to unknown nodes or questions, and parameters a viz doesn't declare or values it doesn't accept.

## Site

Astro builds one static page per address from `graph.json` (`src/pages/`, `src/content.ts`). Each page carries its content as plain HTML, so search engines read it without running anything; the live parts are React islands from `app/`.

- `/`: every question, with a picture of its graph. `scripts/previews.mjs` takes these in headless Chrome from `/q/<id>/?preview` once the pages are built, and takes one again only when the page or one of its frames changed. The same picture is the page's `og:image`.
- `/q/<id>/`: a question's page, filling the window. A question with steps shows them in order in place of the graph (below) (`questionView` and `questionScene` in `app/graph.ts`). From top to bottom: a row of the questions and vizzes that lead to it, if any; the question with a button back to `/`; its graph; a row of its follow-up questions, if any. The graph shows the question's answers in full, and the nodes one edge from any of them at half size and faint. A click on a faint node opens it in full, with its own neighbours faint around it; − shrinks it again. The toolbar hides the faint nodes and resets the view.
- `/v/<id>/?…`: one viz with its form, its values in the query, and links to the questions it answers, what it builds on and what it leads to.
- `/map/#/n/<id>?…`: every node on one canvas, centred on a node, with its values. Old `#/n/` and `#/v/` addresses on `/` lead here and to `/v/<id>/`.

A graph lays nodes out in layers along one-way arrows, each node to the left of what it leads to (`app/layout.ts`, elkjs, which breaks cycles itself; replaceable). Two-way arrows and plain lines do not affect the layout. On the map, selecting a node dims everything outside its neighbourhood, and the toolbar hides plain lines.
