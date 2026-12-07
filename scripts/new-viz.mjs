// Writes a new viz that already passes the checks, to start from:
// `npm run new -- <id> "<Title>" "<Insight sentence.>"`. See doc/contract.md.
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { stringify } from 'yaml';
import { idPattern, root } from './content.mjs';

const [id, title, insight] = process.argv.slice(2);
if (!id || !title || !insight) {
  console.error('Usage: npm run new -- <id> "<Title>" "<Insight sentence.>"');
  process.exit(1);
}
if (!idPattern.test(id)) {
  console.error(`"${id}" is not an id: use lower-case words joined by hyphens.`);
  process.exit(1);
}
const folder = new URL(`vizzes/${id}/`, root);
if (existsSync(folder)) {
  console.error(`vizzes/${id}/ exists already.`);
  process.exit(1);
}

const scalar = (/** @type {string} */ text) => stringify(text).trim();
const yml = `title: ${scalar(title)}
insight: ${scalar(insight)}
tags: []
params:
  value: { type: number, label: Value, min: 0, max: 10, step: 1, default: 4 }
presets:
  - { label: Full, values: { value: 10 } }
links: []
`;

const html = `<svg id="plot" class="fill" viewBox="0 0 240 200" role="group" aria-label="A bar of height value">
  <path class="axis" d="M40 180H220" aria-hidden="true"/>
  <rect id="bar" x="100" width="40"/>
  <g class="handle" tabindex="0" role="slider" aria-label="Value" aria-valuemin="0" aria-valuemax="10"><circle r="12"/><text aria-hidden="true"></text></g>
</svg>
<p class="readout"><span><b>value</b> = <output id="value"></output></span></p>
`;

const css = `.axis { stroke: var(--line); vector-effect: non-scaling-stroke; }
#bar { fill: var(--tint); stroke: var(--accent); vector-effect: non-scaling-stroke; }
.handle text { font-size: 11px; }
`;

const js = `import { viz } from 'viz';
import { verticalDrag } from '../../lib/drag/index.mjs';

const baseline = 180;
const units = 15;
const plot = /** @type {SVGSVGElement} */ (document.querySelector('#plot'));
const bar = /** @type {SVGRectElement} */ (document.querySelector('#bar'));
const handle = /** @type {SVGGElement} */ (plot.querySelector('.handle'));
const readout = /** @type {HTMLOutputElement} */ (document.querySelector('#value'));

verticalDrag(plot, [handle], {
  units,
  value: () => Number(viz.values.value),
  move: (_, value) => viz.set({ value }),
});

viz.subscribe(values => {
  const value = Number(values.value);
  const top = baseline - value * units;
  bar.setAttribute('y', String(top));
  bar.setAttribute('height', String(baseline - top));
  handle.setAttribute('transform', \`translate(120 \${top})\`);
  handle.setAttribute('aria-valuenow', String(value));
  const label = handle.querySelector('text');
  if (label) label.textContent = String(value);
  readout.value = String(value);
});
`;

await mkdir(folder, { recursive: true });
await Promise.all([
  writeFile(new URL('viz.yml', folder), yml),
  writeFile(new URL('viz.html', folder), html),
  writeFile(new URL('viz.css', folder), css),
  writeFile(new URL('viz.js', folder), js),
]);
console.log(`Wrote vizzes/${id}/: a bar set by one parameter, value. Next:
- make it show the insight (doc/contract.md), with vizzes/INDEX.md for examples and lib/;
- npm run check && npm run build && npm run smoke -- ${id};
- link it from the questions it answers and the vizzes it builds on, then npm run catalog.`);
