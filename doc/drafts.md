# Drafts: vizzes from local models

A local model in Ollama writes a viz from a title and an insight. `scripts/generate.mjs` checks each draft as the site checks a real viz and sends the problems back for repairs. The drafts viewer then shows the result the way the site would.

## Quick start

```sh
mise run dev             # the site, and the viewer at /drafts/ (its address is printed)
mise run draft "Pendulum period" "A longer pendulum swings more slowly, whatever its weight."
```

`mise run draft` takes these options:

| Option | Meaning |
|---|---|
| `-m`, `--model <model>` | Any model Ollama has; `VIZ_MODEL`, or `qwen4-q3` by default. |
| `--notes "<hints>"` | Hints for the model, such as what to draw. |
| `--id <id>` | The viz's id; made from the title by default. |
| `--repairs <n>` | Repairs after the first draft; 2 by default. |

`mise run bench [ids…] [--model m] [--repairs n]` generates each named viz, or every viz, from its own title and insight. The viz itself is left out of the examples, so each draft can be compared with the viz it imitates.

Neither task starts a server: the viewer is part of `mise run dev`, and the tasks print its address when it runs. Generating needs no server of its own, so `dev`, `draft` and `bench` run side by side in any order. A second `mise run dev` joins the running server and follows its log. Ollama must be running (`ollama serve`). `VIZ_OLLAMA_URL` points elsewhere, and `VIZ_DRAFTS_URL` overrides the viewer address that the tasks print. Without mise, use `npm run generate -- --title … --insight …` and `npm run bench -- [ids…]`.

## Draft with a cloud model

`mise run draft-cloud` and `mise run bench-cloud` take the same arguments as `draft` and `bench`, but ask a model behind an OpenAI-compatible API (`/v1/chat/completions`) instead of Ollama. Copy `.env.example` to `.env` and fill in `VIZ_CLOUD_KEY`; `VIZ_CLOUD_URL` is the API's base, ending in `/v1`, and `VIZ_CLOUD_MODEL` the default model, which `--model` overrides. mise loads `.env` for every task, and `.env` is not committed. Without mise, pass `--cloud` to `npm run generate` or `npm run bench` with those variables set.

The generator prints the current attempt, an elapsed-time update every 10 seconds while waiting for Ollama, the files it received, and each check as it starts. Each saved attempt reports its tier, folder, and first diagnostic if a check failed.

## Import a reply from Copilot

Upload [SKILL.md](../skills/theadoc-viz/SKILL.md) as a personal skill where Copilot offers **Upload skill**. Ask it to create a viz from a title and an insight. If your Copilot surface offers runnable previews, you can also ask to try the interaction there.

Copy the fenced source blocks into `reply.md`, or download that file from Copilot if available. Then run:

```sh
npm run generate -- --reply reply.md
```

The importer reads the title and insight from `viz.yml`, runs the local draft checks without Ollama, and prints the draft's viewer link (with `mise run dev` running). Use `--id <id>` to choose a different ID. Paste any diagnostics back into Copilot and import the complete revised reply as a new draft. Review the interaction before promoting it.

## What a run does

1. **Prompt.** The prompt holds:
   - doc/contract.md;
   - the ids and titles of the vizzes a draft may link to;
   - the lib/ table of vizzes/INDEX.md;
   - the two vizzes whose title, insight and tags share the most words with the brief, as examples.
2. **Reply.** The model replies with fenced blocks named `viz.yml`, `viz.html`, `viz.css` and `viz.js`.
3. **Checks.** Each attempt is checked in this order:
   1. viz.yml and its links;
   2. the build;
   3. the browser checks of `npm run smoke`, including the parameter probe;
   4. `tsc`.
4. **Tier.** Each attempt gets a tier:

   | Tier | Meaning |
   |---|---|
   | broken | It does not build or start, or it reports errors. |
   | starts | It runs, but fails a check. |
   | passes | It passes every check but TypeScript. |
   | typed | It passes every check. |

5. **Repairs.** Until a draft is `typed` or the repairs run out, the problems go back to the model. It answers with only the files it changes.

Each attempt is a folder, `drafts/<run>_<id>_<attempt>/`. It holds the viz files, the built `frame.html`, the model's `reply.md` and `result.json`. Each attempt also adds one line to `drafts/runs.jsonl`: the brief, model, examples, tier, problems, tokens, tokens per second and seconds. `drafts/` is not committed.

## The viewer

`/drafts/` exists only under `astro dev`: `astro.config.mjs` adds the route and `scripts/drafts-server.mjs` serves its data. It is never built into the site.

- **The list.** Active drafts (one brief in one run) appear as cards, newest first. A card shows a live thumbnail of its best attempt and a tier badge per attempt. You can filter by model, best tier and review. The list refreshes every 5 s, so drafts appear while a run goes on.
- **A draft, at `/drafts/#<run>_<id>`.**
  - The best attempt shows in the same component as `/v/<id>/`, with its form and presets. Tabs switch to the other attempts.
  - A bench draft sits beside its original.
  - Below it are the checks' problems, the tokens and the files. Files a repair changed are marked, and the model's raw reply is there too.
- **Review.** "Does it show the insight?" takes *shows it*, *partly* or *does not*, and a note. Reviews go to `drafts/reviews.jsonl`, and the latest one per draft counts. The checks cannot judge this; the reviews are the start of the usefulness rubric in doc/roadmap.md.
- **Promote.** Copies the shown attempt's `viz.*` into `vizzes/<id>/` and writes the catalog. The dev server rebuilds it at once, so `/v/<id>/` works. From there it is an ordinary viz: fix what the checks or your review found, link it from its questions, run `npm run check`, and commit. Promoting refuses an id that exists.
- **Archive.** Open a draft and choose **Archive draft** to hide it and all its attempts from the viewer. The archive is recorded in `drafts/archives.jsonl`. Attempt folders, run records, and reviews stay in place for analysis.
