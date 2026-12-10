import { viz } from 'viz';

// The roofline model: a GPU computes at most PEAK operations per second, and
// at most bandwidth × intensity, where intensity is the operations it does per
// byte it reads. Writing a token for one user reads every weight (2 bytes) to
// do 2 operations with it: about 1 operation per byte. Batching reuses each
// weight across users; reading a prompt reuses it across its tokens.
const PEAK = 1000, svg = 'http://www.w3.org/2000/svg';
/** @type {Record<string, number>} operations per byte */
const intensity = { one: 1, batch: 64, prompt: 2000 };
const $ = (/** @type {string} */ id) => /** @type {SVGElement} */ (document.querySelector(`#${id}`));
const speed = /** @type {HTMLOutputElement} */ (document.querySelector('#speed'));

// Log scales: 0.5 … 5000 operations per byte across, 1 … 2000 TFLOP/s up.
const x = (/** @type {number} */ i) => (Math.log10(i) + 0.3) / 4 * 540;
const y = (/** @type {number} */ f) => 280 - Math.log10(f) / Math.log10(2000) * 280;

const ticks = $('ticks');
/** @param {Record<string, string | number>} attributes @param {string} text */
const tick = (attributes, text) => {
  const element = document.createElementNS(svg, 'text');
  Object.entries({ class: 'tick', ...attributes }).forEach(([k, v]) => element.setAttribute(k, String(v)));
  element.textContent = text;
  ticks.append(element);
};
for (const i of [1, 10, 100, 1000]) tick({ x: x(i), y: 296, 'text-anchor': 'middle' }, String(i));
for (const f of [1, 10, 100, 1000]) tick({ x: -8, y: y(f) + 4, 'text-anchor': 'end' }, String(f));

viz.subscribe(values => {
  const bandwidth = Number(values.bandwidth), work = intensity[String(values.work)];
  const ridge = PEAK / bandwidth;
  const attained = Math.min(PEAK, bandwidth * work);
  $('roof').setAttribute('d', `M ${x(0.5)} ${y(bandwidth * 0.5)} L ${x(ridge)} ${y(PEAK)} L ${x(5000)} ${y(PEAK)}`);
  $('memory-side').setAttribute('width', String(x(ridge)));
  $('memory-label').setAttribute('x', String(Math.max(8, x(ridge) / 2 - 55)));
  $('compute-label').setAttribute('x', String(x(ridge) + 12));
  $('dot').setAttribute('cx', String(x(work)));
  $('dot').setAttribute('cy', String(y(attained)));
  $('drop').setAttribute('x1', String(x(work)));
  $('drop').setAttribute('x2', String(x(work)));
  $('drop').setAttribute('y1', String(y(attained)));
  $('drop').setAttribute('y2', '280');
  speed.value = attained < 10 ? attained.toFixed(1) : String(Math.round(attained));
});
