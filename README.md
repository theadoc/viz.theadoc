# viz.theadoc

A graph of questions and visualizations, each showing one insight. Static site built with Astro, one page per question and viz; React Flow for the graphs; every viz runs in its own sandboxed frame.

```sh
npm ci
npm run dev      # build the vizzes, serve with live reload
npm run build    # check, then build the static site into dist/
npm run preview  # serve dist/
npm run smoke    # check every viz and the host in headless Chrome (after build)
npm run new -- <id> "<Title>" "<Insight sentence.>"   # a working viz to start from
npm run catalog  # rewrite vizzes/INDEX.md after adding or changing a viz
```

See AGENTS.md for the workflow, doc/contract.md for how to write a viz, doc/ for the formats.

## Deploying

```sh
mise run deploy   # build and publish to viz.theadoc.de (DEPLOY_TARGET overrides root@theadoc.de)
```

`deploy/deploy.sh` builds `dist/`, uploads it as a new release to `/srv/viz/releases/` on the host prepared by theadoc-infra, and `deploy/install.sh` switches `/srv/viz/current` to it and writes the Caddy site.

## Generating vizzes with a local model

```sh
mise run draft "Sine wave" "Raising the frequency squeezes more cycles into the same span."
mise run drafts   # the drafts viewer at http://localhost:4321/drafts/: review, compare, promote
mise run bench -- mse bezier   # existing vizzes as briefs, each compared with its original
```

A model in Ollama (`qwen4-q3` by default) writes the viz. Each draft is checked as `npm run check` and `npm run smoke` check a viz and repaired from the problems found. Drafts stay in `drafts/`, which is not committed, until you promote one from the viewer. See doc/drafts.md.
