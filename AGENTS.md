# viz.theadoc

## Core idea

Gain visual intuition for just about anything. A static site that shows a graph of questions ("How does fMRI work?") and visualizations. Each viz shows one insight, a single sentence such as "Paramagnetic particles pull field lines in, diamagnetic ones push them out." Weighted links connect any two nodes: an arrow one way, both ways, or a plain line. An arrow A → B reads "understanding A helps with B".

## Structure

- `vizzes/<id>/`: `viz.yml` (title, insight, declared parameters, presets, links), `viz.js`, optional `viz.html` and `viz.css`. Each is built into one sandboxed frame. See doc/frame.md.
- `questions/<id>.yml`: a question and its links. See doc/graph.md.
- Declared parameters are pure data; the host renders them as a form on the node. See doc/params.md.
- `app/`: the React Flow host. `app/params.ts` and `app/graph.ts` hold the logic shared with the build and the frame, so they stay free of DOM and Node APIs.
- `lib/`: code that several vizzes share. Add a module only once two vizzes need it.

## Rules for a viz

- One insight. Show it; do not explain it. The viz shows only axis and tick labels, legends, short control labels and numeric readouts. The smoke test fails above 40 words.
- No practice: no questions, scores, goals or feedback messages. This site is for seeing, not drilling.
- Still until touched: draw one static picture on load. Start motion, sound or render loops only after the learner does something. The smoke test fails if a viz changes in its first second.
- Fill the frame. The same viz shows in a small node box and enlarged to the whole screen.
- A setting the learner might want to change, or that a link or question might want to set, is a declared parameter. Read it with `viz.subscribe`; change it from direct manipulation with `viz.set`. State nobody outside needs (dragged control points, placed particles) stays inside the viz.
- Randomness comes from a `sample` parameter and `lib/random`, so a state can be linked.

## Checks

- `npm run check`: content schemas, parameter declarations and links; TypeScript.
- `npm test`: the shared logic in app/.
- `npm run build && npm run smoke`: every viz in headless Chrome (`CHROME_PATH` to override), then the host.

## Access

- Other theadoc repos are checked out as sibling projects. Feel free to read them, ask for access if lacking. Do not guess at their contents.

## Misc

- Always commit cleanly to main.
