import { viz } from 'viz';

// A 70-billion-parameter model in 16-bit numbers is 140 GB of weights. Each
// step writes one token for every user in the batch, and must read all the
// weights once (140 GB at 3.5 TB/s: 40 ms) and do 140 GFLOP per user (at
// 1000 TFLOP/s: 0.14 ms each). The step takes whichever is longer.
const READ = 0.040, COMPUTE = 0.00014, svg = 'http://www.w3.org/2000/svg';
const $ = (/** @type {string} */ id) => /** @type {SVGElement} */ (document.querySelector(`#${id}`));
const eachValue = /** @type {HTMLOutputElement} */ (document.querySelector('#each-value'));
const totalValue = /** @type {HTMLOutputElement} */ (document.querySelector('#total-value'));

const step = (/** @type {number} */ b) => Math.max(READ, b * COMPUTE);
const each = (/** @type {number} */ b) => 1 / step(b);
const total = (/** @type {number} */ b) => b / step(b);
// Log scales: 1 … 512 users across, 1 … 10 000 tokens/s up.
const x = (/** @type {number} */ b) => Math.log2(b) / 9 * 450;
const y = (/** @type {number} */ t) => 260 - Math.log10(t) / 4 * 260;

/** @param {(b: number) => number} f */
const path = f => 'M ' + Array.from({ length: 91 }, (_, k) => 2 ** (k / 10)).map(b => `${x(b)} ${y(f(b))}`).join(' L ');
$('total').setAttribute('d', path(total));
$('each').setAttribute('d', path(each));
$('total-name').setAttribute('y', String(y(total(512)) + 4));
$('each-name').setAttribute('y', String(y(each(512)) + 4));
const ticks = $('ticks');
/** @param {Record<string, string | number>} attributes @param {string} text */
const tick = (attributes, text) => {
  const element = document.createElementNS(svg, 'text');
  Object.entries({ class: 'tick', ...attributes }).forEach(([k, v]) => element.setAttribute(k, String(v)));
  element.textContent = text;
  ticks.append(element);
};
for (const b of [1, 8, 64, 512]) tick({ x: x(b), y: 276, 'text-anchor': 'middle' }, String(b));
for (const t of [1, 10, 100, 1000, 10000]) tick({ x: -8, y: y(t) + 4, 'text-anchor': 'end' }, String(t));

viz.subscribe(values => {
  const b = Number(values.batch);
  $('now').setAttribute('x1', String(x(b)));
  $('now').setAttribute('x2', String(x(b)));
  $('total-dot').setAttribute('cx', String(x(b)));
  $('total-dot').setAttribute('cy', String(y(total(b))));
  $('each-dot').setAttribute('cx', String(x(b)));
  $('each-dot').setAttribute('cy', String(y(each(b))));
  eachValue.value = String(Math.round(each(b)));
  totalValue.value = String(Math.round(total(b)));
});
