import { viz } from 'viz';
import { chances } from '../../lib/llm/index.mjs';

// One attention head scores the chosen token against itself and every earlier
// token, and softmax turns the scores into weights that add up to 1. The
// scores here are made by hand to look like three kinds of head found in real
// models: one that follows meaning, one that looks one token back, and one
// that rests on the first token when nothing else matters.
const tokens = ['The', 'animal', "didn't", 'cross', 'the', 'street', 'because', 'it', 'was', 'too', 'tired'];
/** @type {Record<string, Record<string, number>>} hand-made scores of the meaning head */
const meaning = {
  it: { animal: 4, street: 2.2, it: 1 },
  tired: { animal: 3.2, it: 3, was: 1.4, too: 1.6 },
  cross: { animal: 3, "didn't": 2.6 },
  street: { cross: 3, the: 2, street: 1 },
};
const svg = 'http://www.w3.org/2000/svg';
const arcs = /** @type {SVGGElement} */ (document.querySelector('#arcs'));
const words = /** @type {SVGGElement} */ (document.querySelector('#words'));
const most = /** @type {HTMLOutputElement} */ (document.querySelector('#most'));
const options = /** @type {{ value: string }[]} */ (/** @type {any} */ (viz.params.token).options).map(option => option.value);

// Lay the sentence out once, measuring each word.
const BASE = 230;
/** @type {{ x: number, element: SVGTextElement }[]} */
const placed = [];
let x = 14;
for (const [i, token] of tokens.entries()) {
  const element = document.createElementNS(svg, 'text');
  element.setAttribute('x', String(x));
  element.setAttribute('y', String(BASE));
  element.textContent = token;
  words.append(element);
  const width = element.getComputedTextLength() || token.length * 8;
  placed.push({ x: x + width / 2, element });
  element.addEventListener('click', () => { if (options.includes(token)) viz.set({ token }); });
  x += width + 12;
  if (i === tokens.length - 1) words.setAttribute('transform', `translate(${(626 - x) / 2} 0)`);
}
const shift = (626 - x) / 2;

viz.subscribe(values => {
  const token = String(values.token), head = String(values.head);
  const at = tokens.indexOf(token);
  const scores = tokens.slice(0, at + 1).map((word, j) => {
    if (head === 'previous') return j === at - 1 ? 4 : j === at ? 1 : 0;
    if (head === 'first') return j === 0 ? 3 : j === at ? 1 : 0;
    return meaning[token][word] ?? 0;
  });
  const weights = chances(scores, 1);
  arcs.replaceChildren();
  placed.forEach(({ element }, j) => element.setAttribute('class', `word${j === at ? ' chosen' : j < at ? ' earlier' : ''}`));
  weights.forEach((weight, j) => {
    const from = placed[at].x + shift, to = placed[j].x + shift;
    const lift = 30 + Math.abs(from - to) * 0.35;
    const path = document.createElementNS(svg, 'path');
    path.setAttribute('class', 'arc');
    path.setAttribute('d', j === at
      ? `M ${from - 8} ${BASE - 20} a 10 14 0 1 1 16 0`
      : `M ${from} ${BASE - 20} C ${from} ${BASE - 20 - lift}, ${to} ${BASE - 20 - lift}, ${to} ${BASE - 20}`);
    path.setAttribute('stroke-width', String(0.5 + weight * 14));
    path.setAttribute('opacity', String(0.25 + weight * 0.75));
    arcs.append(path);
    const bar = document.createElementNS(svg, 'rect');
    Object.entries({ class: 'weight', x: to - 12, y: BASE + 12, width: 24, height: Math.max(1, weight * 50) }).forEach(([k, v]) => bar.setAttribute(k, String(v)));
    arcs.append(bar);
  });
  const best = weights.indexOf(Math.max(...weights));
  most.value = `${tokens[best]} (${Math.round(weights[best] * 100)}%)`;
});
