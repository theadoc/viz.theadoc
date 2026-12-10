import { viz } from 'viz';

// Light in fibre goes 200 000 km/s, and routes run about 1.5 × the straight
// distance. Connecting (TCP) and agreeing keys (TLS 1.3) take one round trip
// each, the request half of one. Then the request waits its turn, the model
// reads the prompt and writes ~40 tokens per second, and the last token needs
// half a round trip back.
const svg = 'http://www.w3.org/2000/svg';
const parts = [
  { name: 'connect', colour: '#6a9bd1', network: true },
  { name: 'keys', colour: '#4f7fb8', network: true },
  { name: 'request', colour: '#3b6aa0', network: true },
  { name: 'queue', colour: '#d8cfb8', network: false },
  { name: 'read prompt', colour: '#e3a76b', network: false },
  { name: 'write answer', colour: '#c96a2b', network: false },
  { name: 'last word back', colour: '#2d5584', network: true },
];
const bar = /** @type {SVGGElement} */ (document.querySelector('#bar'));
const legend = /** @type {SVGGElement} */ (document.querySelector('#legend'));
const $ = (/** @type {string} */ id) => /** @type {SVGElement} */ (document.querySelector(`#${id}`));
const firstValue = /** @type {HTMLOutputElement} */ (document.querySelector('#first-value'));
const whole = /** @type {HTMLOutputElement} */ (document.querySelector('#whole'));

/** @param {SVGGElement} parent @param {string} name @param {Record<string, string | number>} attributes */
function add(parent, name, attributes) {
  const element = document.createElementNS(svg, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  parent.append(element);
  return element;
}

parts.forEach(({ name, colour }, i) => {
  add(legend, 'rect', { x: (i % 4) * 150, y: Math.floor(i / 4) * 24, width: 14, height: 14, fill: colour, rx: 2 });
  add(legend, 'text', { class: 'key', x: (i % 4) * 150 + 20, y: Math.floor(i / 4) * 24 + 12 }).textContent = name;
});

viz.subscribe(values => {
  const rtt = 2 * Number(values.distance) * 1.5 / 200000;
  const seconds = [rtt, rtt, rtt / 2, 0.05, 0.25, Number(values.answer) / 40, rtt / 2];
  const total = seconds.reduce((a, b) => a + b, 0);
  const firstWord = seconds.slice(0, 5).reduce((a, b) => a + b, 0) + 1 / 40 + rtt / 2;
  const scale = 600 / total;
  bar.replaceChildren();
  let x = 0;
  seconds.forEach((s, i) => {
    add(bar, 'rect', { x, y: 0, width: Math.max(1, s * scale), height: 70, fill: parts[i].colour });
    x += s * scale;
  });
  const at = 20 + firstWord * scale;
  $('first').setAttribute('x1', String(at));
  $('first').setAttribute('x2', String(at));
  $('first-label').setAttribute('x', String(Math.min(580, Math.max(50, at))));
  firstValue.value = firstWord.toFixed(2);
  whole.value = total.toFixed(1);
});
