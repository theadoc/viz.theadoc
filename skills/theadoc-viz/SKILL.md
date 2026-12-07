---
name: theadoc-viz
description: Create or repair an offline interactive viz for viz.theadoc from a title, an insight, or a revision request. Return importable viz source and optionally preview the interaction in Copilot.
---

# Create a viz for viz.theadoc

Make a small interactive picture that demonstrates one insight. Use the user's title, insight and notes, or derive a title and one insight from their brief. Pick the closest example below. Keep the picture readable at about 420 × 270 px and at full screen.

## Source contract

- Return required files `viz.yml` and `viz.js`, and include `viz.html` and `viz.css` when needed. Use one triple-backtick block per file with its exact filename as the fence info string. Put no prose between the blocks. For a revision, return the complete revised set so it can be imported on its own.
- In `viz.yml` use a title of at most 60 characters, a one-sentence insight of at most 160 characters ending in a period, and tags ordered broad to specific. Declare host controls under `params`. A number has `type: number`, `label`, `min`, `max`, `step`, `default`, and optional `unit`. The default must land on `min + k × step`. A toggle has `type: toggle`, `label`, and boolean `default`. A choice has `type: choice`, `label`, `default`, and `options` as a list of `{ value, label }` entries. Use `presets` as a list of `{ label, values }` entries for useful named states.
- Every declared parameter must visibly change the picture. The host supplies the form and presets. Use `viz.set({ key: value })` for direct manipulation that updates host parameters. Keep purely local interaction state in the viz. Where random sampling is needed, declare a numeric `sample` parameter and use `random(seed)` from `../../lib/random/index.mjs`.
- Import `{ viz }` from `'viz'`. `viz.subscribe(values => …)` runs immediately and after each parameter change. Use plain JavaScript with strict TypeScript checkJs. Convert values with `Number()` or `String()` and use JSDoc for DOM types.
- Use the host's .fill and .readout classes and its color variables (--ink, --muted, --line, --paper, --accent, --tint, --warm, --cool, --error). Use SVG with a viewBox or resize a canvas with ResizeObserver. Draw immediately and keep the initial picture still. Start any motion or sound only after user interaction.
- Use at most 40 visible words inside the frame. Use axis labels, legends, short control labels and numeric readouts. Keep exposition, quizzes, scores and feedback out of the picture.
- Keep source offline and sandbox-compatible. Use no external URLs, network calls, storage or remote assets. Declare `three` or `katex` in `libraries` when importing them. Use only repo helper paths known from this skill or supplied by the user. Omit graph links unless the user supplies valid IDs. A link `{ to: known-id }` means this viz leads to that node (it builds on this one); `{ to: known-id, direction: back }` means this viz builds on that node.

## Optional interactive preview

If the user asks for an interactive preview and Copilot provides a runnable Page or equivalent, use it to render the same drawing logic. In the preview, adapt the `viz` import with a small local object that initializes from YAML defaults, calls subscribers immediately and after updates, and connects preview controls and presets to `set`. Keep that adapter and its controls in the preview. Exercise the default state, control extremes, and presets when tools allow. If the preview cannot load a needed dependency or cannot run, describe that limitation briefly outside the source blocks. Report checks you actually ran.

Always provide the finished repo source blocks in the chat. If downloadable file output is available and requested, also write those same blocks to `reply.md`. A local import can then run the real host, browser, and type checks.

## 2D example · Mean squared error

Use this pattern for responsive SVG and direct manipulation. The existing `verticalDrag` helper accepts the plot, an ordered collection of handles, and an object with `units` (SVG pixels per data unit), `value(index)`, and `move(index, value)`.

```viz.yml
title: Mean squared error
insight: Mean squared error averages the squared misses, so one big miss outweighs several small ones.
tags: [statistics, squared error]
params:
  a: { type: number, label: A, min: 0, max: 10, step: 1, default: 8 }
  b: { type: number, label: B, min: 0, max: 10, step: 1, default: 3 }
  c: { type: number, label: C, min: 0, max: 10, step: 1, default: 6 }
presets:
  - { label: Three small misses, values: { a: 7, b: 3, c: 7 } }
  - { label: One big miss, values: { a: 5, b: 5, c: 0 } }
```
```viz.html
<svg id="plot" class="fill" viewBox="0 0 480 244" role="group" aria-label="Three observed values and a prediction of 5">
  <g aria-hidden="true">
    <path class="grid" d="M48 38H456 M48 198H456"/>
    <path class="prediction" d="M48 118H456"/>
    <text class="tick" x="38" y="38">10</text>
    <text class="tick" x="38" y="118">5</text>
    <text class="tick" x="38" y="198">0</text>
    <text class="prediction-label" x="52" y="108">prediction</text>
    <line class="error" x1="114" x2="114" y2="118"/>
    <line class="error" x1="252" x2="252" y2="118"/>
    <line class="error" x1="390" x2="390" y2="118"/>
    <text class="point-label" x="114" y="235">A</text>
    <text class="point-label" x="252" y="235">B</text>
    <text class="point-label" x="390" y="235">C</text>
  </g>
  <g class="handle" data-x="114" tabindex="0" role="slider" aria-label="Observed value A" aria-orientation="vertical" aria-valuemin="0" aria-valuemax="10"><circle r="17"/><text aria-hidden="true"></text></g>
  <g class="handle" data-x="252" tabindex="0" role="slider" aria-label="Observed value B" aria-orientation="vertical" aria-valuemin="0" aria-valuemax="10"><circle r="17"/><text aria-hidden="true"></text></g>
  <g class="handle" data-x="390" tabindex="0" role="slider" aria-label="Observed value C" aria-orientation="vertical" aria-valuemin="0" aria-valuemax="10"><circle r="17"/><text aria-hidden="true"></text></g>
</svg>
<p class="readout"><span><b>MSE</b> = <output id="calculation"></output></span></p>
```
```viz.css
#plot { font-size: 18px; font-variant-numeric: tabular-nums; }
.grid, .prediction, .error { fill: none; vector-effect: non-scaling-stroke; }
.grid { stroke: var(--line); }
.prediction { stroke: var(--cool); stroke-width: 2; }
.prediction-label { fill: var(--cool); font-size: 14px; }
.tick, .point-label { fill: var(--muted); }
.tick { text-anchor: end; dominant-baseline: central; }
.point-label { text-anchor: middle; }
.error { stroke: var(--warm); stroke-width: 2; stroke-dasharray: 4 3; }
```
```viz.js
import { viz } from 'viz';
import { verticalDrag } from '../../lib/drag/index.mjs';

const keys = ['a', 'b', 'c'];
const prediction = 5;
const baseline = 198;
const units = 16;
const plot = /** @type {SVGSVGElement} */ (document.querySelector('#plot'));
const handles = /** @type {NodeListOf<SVGGElement>} */ (plot.querySelectorAll('.handle'));
const errors = Array.from(plot.querySelectorAll('.error'));
const calculation = /** @type {HTMLOutputElement} */ (document.querySelector('#calculation'));

verticalDrag(plot, handles, {
  units,
  value: index => Number(viz.values[keys[index]]),
  move: (index, value) => viz.set({ [keys[index]]: value }),
});

viz.subscribe(values => {
  const squares = keys.map((key, index) => {
    const value = Number(values[key]);
    const y = baseline - value * units;
    const handle = handles[index];
    handle.setAttribute('transform', `translate(${handle.dataset.x} ${y})`);
    handle.setAttribute('aria-valuenow', String(value));
    const label = handle.querySelector('text');
    if (label) label.textContent = String(value);
    errors[index].setAttribute('y1', String(y));
    return (value - prediction) ** 2;
  });
  const mean = squares.reduce((sum, square) => sum + square, 0) / squares.length;
  calculation.value = `(${squares.join(' + ')}) ÷ ${squares.length} ${Number.isInteger(mean) ? `= ${mean}` : `≈ ${mean.toFixed(2)}`}`;
});
```

## LaTeX example · Internal resistance

Use this pattern for a short KaTeX equation alongside a picture and numeric results.

```viz.yml
title: Internal resistance
insight: A battery's voltage sags as current flows, by the current times its internal resistance.
tags: [physics, electricity, circuits, batteries]
libraries: [katex]
params:
  resistance: { type: number, label: Internal resistance, min: 0, max: 2, step: 0.1, default: 1, unit: Ω }
  current: { type: number, label: Current, min: 0, max: 3, step: 0.1, default: 2, unit: A }
```
```viz.html
<div id="formula"></div>
<svg class="fill" viewBox="0 0 440 224" role="img" aria-label="Terminal voltage against current: a line falling from 6 V, with the chosen current marked">
  <path class="grid" d="M56 24H416 M56 74H416 M56 124H416 M176 24V174 M296 24V174 M416 24V174"/>
  <path class="axes" d="M56 17V174H422"/>
  <g text-anchor="end" dominant-baseline="middle"><text x="46" y="24">6</text><text x="46" y="74">4</text><text x="46" y="124">2</text><text x="46" y="174">0</text></g>
  <g text-anchor="middle">
    <text x="56" y="194">0</text><text x="176" y="194">1</text><text x="296" y="194">2</text><text x="416" y="194">3</text>
    <text x="236" y="217">Current I (A)</text>
    <text transform="translate(18 99) rotate(-90)">Terminal voltage V (V)</text>
  </g>
  <path id="drop" class="drop"/>
  <path id="guides" class="guides"/>
  <path id="voltage-line" class="voltage-line"/>
  <circle id="operating-point" r="5"/>
</svg>
<p class="readout"><span>drop <b id="drop-value"></b></span><span>terminal <b id="terminal"></b></span></p>
```
```viz.css
#formula { text-align: center; font-size: 15px; }
svg { font-size: 13px; fill: var(--muted); font-variant-numeric: tabular-nums; }
svg path { fill: none; }
.grid { stroke: var(--line); }
.axes, .guides { stroke: #647391; }
.guides { stroke-dasharray: 4 4; }
.drop { stroke: var(--warm); stroke-width: 3; }
.voltage-line { stroke: var(--cool); stroke-width: 2.5; }
#operating-point { fill: var(--cool); stroke: white; stroke-width: 1.5; }
#terminal { color: var(--cool); }
#drop-value { color: var(--warm); }
```
```viz.js
import katex from 'katex';
import { viz } from 'viz';

const emf = 6;
const maxCurrent = 3;
const [left, bottom, width, height] = [56, 174, 360, 150];
const el = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const plotY = (/** @type {number} */ voltage) => bottom - voltage / emf * height;

katex.render(String.raw`V = \varepsilon - I r`, el('formula'));

viz.subscribe(values => {
  const r = Number(values.resistance);
  const amps = Number(values.current);
  const drop = amps * r;
  const terminal = emf - drop;
  const x = left + amps / maxCurrent * width;
  const y = plotY(terminal);
  el('voltage-line').setAttribute('d', `M${left} ${plotY(emf)}L${left + width} ${plotY(emf - maxCurrent * r)}`);
  el('guides').setAttribute('d', `M${left} ${y}H${x}V${bottom}`);
  // The voltage lost inside the battery, from ε down to the terminal voltage.
  el('drop').setAttribute('d', `M${x} ${plotY(emf)}V${y}`);
  el('operating-point').setAttribute('cx', String(x));
  el('operating-point').setAttribute('cy', String(y));
  el('drop-value').textContent = `${drop.toFixed(2)} V`;
  el('terminal').textContent = `${terminal.toFixed(2)} V`;
});
```

## 3D example · Plane slope

Use this pattern for a compact Three.js scene. The fixed camera and grid make it possible to compare slopes directly.

```viz.yml
title: Plane slope
insight: Increasing one coefficient tilts the plane along its corresponding axis.
tags: [mathematics, geometry]
libraries: [three]
params:
  slope: { type: number, label: Slope along x, min: -1, max: 1, step: 0.1, default: 0.5 }
presets:
  - { label: Flat, values: { slope: 0 } }
```
```viz.html
<div id="plot" class="fill"></div>
```
```viz.css
#plot { display: block; min-height: 0; overflow: hidden; }
#plot canvas { display: block; width: 100%; height: 100%; }
```
```viz.js
import { viz } from 'viz';
import {
  DoubleSide, GridHelper, Mesh, MeshBasicMaterial, PerspectiveCamera,
  PlaneGeometry, Scene, WebGLRenderer,
} from 'three';

const plot = /** @type {HTMLDivElement} */ (document.querySelector('#plot'));
const renderer = new WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
plot.append(renderer.domElement);
const scene = new Scene();
const camera = new PerspectiveCamera(38, 1, 0.1, 50);
camera.position.set(6, 4, 7);
camera.lookAt(0, 0, 0);
scene.add(new GridHelper(6, 6, 0x9ca3af, 0xcbd5e1));

const geometry = new PlaneGeometry(4, 4);
geometry.rotateX(-Math.PI / 2);
const plane = new Mesh(geometry, new MeshBasicMaterial({
  color: 0x2563eb, side: DoubleSide, transparent: true, opacity: 0.65,
}));
scene.add(plane);
const positions = geometry.getAttribute('position');

function draw() {
  const { clientWidth: width, clientHeight: height } = plot;
  if (!width || !height) return;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
}

viz.subscribe(values => {
  const slope = Number(values.slope);
  for (let i = 0; i < positions.count; i++) {
    positions.setY(i, 0.02 + slope * positions.getX(i));
  }
  positions.needsUpdate = true;
  geometry.computeBoundingSphere();
  draw();
});
new ResizeObserver(draw).observe(plot);
```
