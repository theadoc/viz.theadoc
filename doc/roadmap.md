# Roadmap: generated vizzes

The next big step is agentic generation: a learner or an agent asks for a viz, and it joins the graph, reached over MCP as schule.theadoc is. This note keeps what theadoc's view generation learned, what is built here, and what to set up.

Sources, as of 2026-12-06: `../theadoc/doc/internal/view-generation.md` and `view-generation-next.md`, and the runner in `../theadoc/scripts/view-generation*.mjs`. Some of these were measured there; others are planned experiments. Each point below says which.

## What viz.theadoc already has

- **A sandbox.** A viz runs in `<iframe sandbox="allow-scripts">` with an opaque origin and a CSP that loads nothing. Imports are limited to `viz`, `lib/`, the viz's own folder and the libraries it declares (doc/frame.md). Generated code needs no more trust than hand-written code.
- **A contract that is data.** `viz.yml` is checked against `schema/viz.schema.json` and the parameter rules (doc/params.md). An agent writes the same file a person does, and `npm run check` judges both.
- **Mechanical gates.** For each viz, `npm run smoke` checks that it:
  - starts;
  - reports no failure and no console errors;
  - stays still in its first second;
  - stays within 40 words;
  - survives every parameter extreme, choice and preset.

  These are the tiers' lower rungs.

## Built here, as of 2026-12-06

- **One contract.** doc/contract.md is the brief for people, Claude, Codex and local models. vizzes/INDEX.md is the generated catalog of what exists, and `npm run check` fails when it is stale. `npm run new` writes a viz that passes every check.
- **Parameter probe.** `scripts/viz-check.mjs`, shared by `npm run smoke` and the generator, fails a parameter that changes nothing in the picture.
- **A runner.** `npm run generate` (README.md):
  - one shot, then repairs that return only the files they change;
  - fenced blocks named by file;
  - examples retrieved by word overlap;
  - tiers broken, starts, passes and typed;
  - one line per attempt in `drafts/runs.jsonl`.
- **A benchmark.** `npm run bench`: each existing viz's title and insight as a brief, with the viz left out of its own examples.
- **A viewer.** `/drafts/` in dev (doc/drafts.md) shows each draft as the site would, beside its original for a bench, with a review whose notes stay with the run, and promotion into vizzes/.
- **A tool loop over MCP, as of 2026-12-08.** `scripts/mcp/` serves the working tree to web chats (ChatGPT, Gemini, claude.ai) through a quick tunnel:
  - `write_draft` checks each write and returns a screenshot, so the chat model repairs from text diagnostics and from the picture;
  - `show` runs vizzes inline (MCP Apps);
  - tools resolve rough names and topics.

  It is single-user: the store is `drafts/`, access is a secret token in the path, and the browser is local. A deployed version would keep the tools, and swap three things:
  - the store for per-learner storage;
  - the token for OAuth (`../schule.theadoc/src/oauth.rs`);
  - the local browser for a server-side one.

Not built: the typing codemod, embeddings in retrieval, arms to compare in one run, time budgets, interaction actions (click, drag) in `preview`, and the rest of "Planned there" below.

## Learnings from theadoc

Measured or built there:

- **Reply format.** theadoc made fenced blocks the default, one per file, and kept code escaped inside JSON only as an option to compare. Here, those blocks would be `viz.yml`, `viz.html`, `viz.css` and `viz.js`.
- **Contract length.** Keep the contract short: small models read all of it on every call. For a contract file, condense AGENTS.md's rules for a viz and the author API in doc/frame.md.
- **Typing codemod.** It rescues drafts without changing what they do: JSDoc casts on DOM lookups (from the tag in the markup), `String(...)` and `Number(...)` conversions, inferred JSDoc on parameters, and stripped TypeScript syntax. The model's original is kept beside the result. Strict `checkJs` comes after it, as `tsc` does here.
- **Tiers.** theadoc uses publishable, working, starts and broken. A custom brief tops out at "starts" because nothing checks its interactions. Here, the smoke gates plus a parameter probe (below) can play the role of fixture checks.
- **Examples in the prompt.** Retrieval combines term overlap with local embeddings by reciprocal-rank fusion. A fixed example is the control, and the fixture's own example is never retrieved. Here, title, insight and tags make good retrieval text.
- **Libraries.** A model may ask for a library instead of writing a draft. The runner answers with that library's tested example, or ends the sample with a dependency result. It never installs a package because model output asked for one.
- **Experiments.** A run tests one hypothesis with up to four arms (model, examples, repair, format, time budget). The arm order is shuffled per fixture, and humans and agents write notes on the same runs, through a dashboard and an MCP endpoint over the same data. Compare arms at the same time budget, not the same number of calls, and record tokens per second.
- **Benchmark scope.** Fixtures and examples stay within the site's own scope. theadoc's fixtures are now practice loops; here they would be briefs for vizzes.

Planned there, not yet measured:

- **Interaction probes.** Click and change each control, snapshot the elements that have an id, and report "clicking #next changed nothing". The parameter version is built here (above); probing direct manipulation such as drags is not.
- **Screenshots in repairs.** A vision model may fix faults that text diagnostics never name: overlapping labels, an empty canvas, a plot off screen.
- **A tool loop instead of one shot plus repairs.** The model gets `write_file`, `read_file`, `check` and `preview(actions)`, as in `../schule.theadoc/src/mcp.rs`, with a contract that teaches testing (`../schule.theadoc/web/contract.md`).
- **Repairs per block.** A repair returns only the failing block, so it cannot break one that worked.
- **A usefulness rubric.** Drafts that load and type-check can still be useless (`../schule.theadoc/explore/RUBRIC.md`). Here, the open question is whether the viz shows its insight. The viewer's review form asks a person; a vision model could answer the same question.

## Setup on the development machine

theadoc's runner uses this setup:

- **Ollama** runs locally at `http://localhost:11434` (`VIZINT_OLLAMA_URL` overrides it).
- **Models:**
  - `qwen3.5:4b` is the default and fits 8 GB of VRAM.
  - `qwen3.5:9b` is slower and stronger.
  - `qwen4-q3` is the default here: about 25 tok/s with thinking off (`~/SCRIPTS/158_qwen4/README.md`). It needs a budget of about 600 s. Run it alone, since switching models reloads it.
  - `qwen4:35b-a3b` has vision but is very slow on that machine.
  - The recipe is in `~/SCRIPTS/158_qwen4/README.md`.
- **Context length.** Keep `num_ctx` constant: Ollama reloads a model whenever it changes. The runner here uses 16384 and raises it only for a prompt that needs more.
- **Embeddings.** An embedding model such as `embeddinggemma` or `qwen3-embedding` enables semantic retrieval (`VIZINT_EMBED_MODEL`). `qwen3-embedding:0.6b` is installed; the runner here does not use it yet.
- **Browser.** Local Chrome, or `CHROME_PATH`. This repo's smoke test needs it too, with SwiftShader for WebGL.

## Open questions for viz.theadoc

- **Storage.** Where does a generated viz live: in this repository, through a reviewed commit, or per learner, outside it? That decides what the MCP write path is.
- **Provenance.** Should `viz.yml` record who or what made a viz (person, agent, model), and should the graph show it?
- **Links.** A generated viz proposes its links. `npm run check` already rejects unknown targets. Should they stay hidden until someone confirms them?
- **Splitting.** A brief that holds several ideas should become several vizzes, each with one insight, as the ported multi-step views were split.
