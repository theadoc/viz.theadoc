# viz.theadoc

A graph of questions and visualizations, each showing one insight. Static site built with Astro, one page per question and viz; React Flow for the graphs; every viz runs in its own sandboxed frame.

```sh
npm ci
npm run dev      # build the vizzes, serve with live reload
npm run build    # check, then build the static site into dist/
npm run preview  # serve dist/
npm run smoke    # check every viz and the host in headless Chrome (after build)
```

See AGENTS.md for the rules, doc/ for the formats.
