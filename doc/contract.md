# Writing a viz

A viz is a small interactive picture that shows one insight: one sentence such as "Mean squared error averages the squared misses, so one big miss outweighs several small ones." It lives in `vizzes/<id>/`, where the id is lower-case words joined by hyphens, and runs offline in a sandboxed frame. This file is the whole contract, for people and for models; `vizzes/INDEX.md` lists what exists, and `vizzes/mse/` is a small complete example.

## Rules

- One insight. Show it; do not explain it. The viz shows only axis and tick labels, legends, short control labels and numeric readouts: at most 40 words in all.
- No practice: no questions, scores, goals or feedback messages. This is for seeing, not drilling.
- Still until touched: draw one static picture on load. Start motion, sound or render loops only after the learner does something. Nothing may change in the first second.
- Fill the frame. The same viz shows in a small box (about 420 × 270 px) and on the whole screen, so size drawings to their element: an SVG `viewBox` with the `.fill` class, or a canvas redrawn from a `ResizeObserver`.
- A setting the learner might want to change, or a link might want to set, is a declared parameter (below). State nobody outside needs, such as dragged points, stays inside the viz.
- Each parameter must visibly change the picture.
- Randomness comes from a `sample` parameter (a number) and `random(seed)` from `lib/random/index.mjs`, so a state can be linked.
- No network, no URLs, no external resources, no `localStorage`.

## Files

- `viz.yml`: what the viz is and which parameters it has (below).
- `viz.js`: the code, an ES module. Plain JavaScript, checked by TypeScript with strict `checkJs`: no TypeScript syntax; use JSDoc casts such as `/** @type {SVGSVGElement} */ (document.querySelector('#plot'))` for DOM lookups, and `Number(values.a)`, `String(values.kind)` when reading values.
- `viz.html` (optional): the body markup, usually one `<svg class="fill" viewBox="…">` or `<canvas class="fill">`, then `<p class="readout">`.
- `viz.css` (optional): styles that come after the shared `frame/frame.css`.

## The `viz` module

```js
import { viz } from 'viz';

viz.subscribe(values => draw(values));     // at once with the current values, then on every change
handle.addEventListener('pointermove', () => viz.set({ slope: 0.4 }));  // from direct manipulation
```

`viz.values` holds the current values and `viz.params` the declaration. `viz.set` snaps and stores a change, tells the host and calls the subscribers. Draw everything from the subscriber, so a value set by the form, a link or a drag all draw the same way.

A viz may import `viz`, files in its own folder, modules under `lib/` (as `../../lib/drag/index.mjs`; see the lib/ table in vizzes/INDEX.md), and the libraries it declares in `libraries:` (`three`, `katex`). Nothing else.

`frame/frame.css` gives the body a column layout and provides:
- `.fill`, which takes the free space;
- `.readout`, a centred line of numbers, with `<b>` for names;
- `.handle`, a draggable SVG `<g>` holding a `<circle>` and an optional `<text>`;
- `.muted`;
- colour variables: `--ink`, `--muted`, `--line`, `--paper`, `--accent`, `--tint`, `--warm`, `--cool`, `--error`.

## viz.yml

```yaml
title: Mean squared error                 # at most 60 characters
insight: Mean squared error averages the squared misses, so one big miss outweighs several small ones.
tags: [statistics, squared error]         # broad to specific
params:
  slope: { type: number, label: Slope, min: -1.5, max: 1.5, step: 0.05, default: 0 }   # optional unit
  kind:  { type: choice, label: Particle, default: para,
           options: [{ value: para, label: Paramagnetic }, { value: dia, label: Diamagnetic }] }
  sum:   { type: toggle, label: Show the sum, default: true }
presets:                                  # named states; may set some parameters
  - { label: One big miss, values: { slope: 1 } }
links:                                    # "this viz leads to <to>"; ids from vizzes/INDEX.md
  - { to: linear-regression }
  - { to: squared-errors, direction: back } # "squared-errors leads to this viz"
```

- `insight` is one sentence that ends in a full stop: at most 160 characters.
- A number's default must lie on the grid `min + k × step`.
- A parameter may have a `group`; parameters in one group share a fieldset.
- `libraries` lists the libraries the viz imports, if any.
- A link may have a `direction`: `forward` (the default), `back`, `both`, or `none` for a plain line. A viz declares what it builds on with `back`, or in that viz's own file.

## Checks

`npm run check` checks viz.yml, the links, TypeScript and the catalog. `npm run build && npm run smoke -- <id>` runs the viz in headless Chrome. It checks that the viz starts with no errors, stays still for its first second and stays within 40 words. It also checks that it survives every parameter extreme and preset, and that each parameter changes the picture.

## Reply format for generated vizzes

Reply with one fenced block per file, with the file name as the block's info string and nothing else between the blocks:

````
```viz.yml
…
```
```viz.html
…
```
```viz.css
…
```
```viz.js
…
```
````

When fixing a draft, reply with only the files you change.
