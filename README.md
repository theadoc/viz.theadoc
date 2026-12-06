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

## Generating vizzes with a local model

`npm run generate` asks a model in Ollama for a viz and checks each draft as `npm run check` and `npm run smoke` would. It then sends the problems back for up to two repairs. The prompt is doc/contract.md, the ids and titles of the vizzes, the lib/ table of vizzes/INDEX.md, and the two vizzes whose title, insight and tags share the most words with the brief.

```sh
npm run generate -- --title "Sine wave" --insight "Raising the frequency squeezes more cycles into the same span."
npm run bench -- mse bezier   # existing vizzes as briefs, each left out of its own examples
```

- **Options:**
  - `--model` (or `VIZ_MODEL`; default `qwen4-q3`)
  - `--id`
  - `--notes "<hints>"`
  - `--examples 2`
  - `--repairs 2`
  - `--temperature 0.7`
  - `--timeout 900` (seconds per call)
  - `VIZ_OLLAMA_URL` (default `http://localhost:11434`)
- **Tiers:**
  - `broken`: it does not build or start, or it reports errors.
  - `starts`: it runs, but fails a check.
  - `passes`: it passes every check but TypeScript.
  - `typed`: it passes every check.
- **Output:** drafts go to `drafts/` (ignored by git), one folder per attempt, holding the files, the raw reply and `result.json`. Every attempt adds a line to `drafts/runs.jsonl` with the model, tier, problems, tokens and tokens per second.
- **Promoting a draft:** review it, copy its `viz.*` into `vizzes/<id>/`, then run `npm run catalog`.
