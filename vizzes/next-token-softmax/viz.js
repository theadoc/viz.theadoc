import { viz } from 'viz';
import { random } from '../../lib/random/index.mjs';

// Scores (logits) a model might give the next word. Softmax at temperature τ
// turns them into chances p ∝ exp(score / τ); at τ = 0 the top word always
// wins. Fifty draws at these chances show up as dots on the bars.
const words = [['mat', 5.0], ['floor', 3.6], ['sofa', 3.3], ['bed', 2.9], ['roof', 2.4], ['keyboard', 2.2], ['table', 2.0], ['moon', 0.5]];
const DRAWS = 50, ROW = 36, WIDTH = 440, svg = 'http://www.w3.org/2000/svg';
const bars = /** @type {SVGGElement} */ (document.querySelector('#bars'));
const top = /** @type {HTMLOutputElement} */ (document.querySelector('#top'));

/** @param {number} temperature */
function chances(temperature) {
  if (temperature === 0) return words.map((_, i) => (i === 0 ? 1 : 0));
  const weights = words.map(([, score]) => Math.exp((Number(score) - 5) / temperature));
  const total = weights.reduce((a, b) => a + b, 0);
  return weights.map(w => w / total);
}

/** @param {string} name @param {Record<string, string | number>} attributes */
function add(name, attributes) {
  const element = document.createElementNS(svg, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  bars.append(element);
  return element;
}

viz.subscribe(values => {
  const p = chances(Number(values.temperature));
  const next = random(Number(values.sample));
  const counts = words.map(() => 0);
  for (let d = 0; d < DRAWS; d++) {
    let r = next(), i = 0;
    while (i < p.length - 1 && r >= p[i]) r -= p[i++];
    counts[i]++;
  }
  bars.replaceChildren();
  words.forEach(([word], i) => {
    const y = i * ROW;
    add('text', { class: 'word', x: -10, y: y + 18, 'text-anchor': 'end' }).textContent = String(word);
    add('rect', { class: 'bar', x: 0, y: y + 4, width: Math.max(1, p[i] * WIDTH), height: ROW - 10, rx: 3 });
    add('text', { class: 'percent', x: Math.max(1, p[i] * WIDTH) + 6, y: y + 18 }).textContent = `${Math.round(p[i] * 100)}%`;
    for (let d = 0; d < counts[i]; d++) add('circle', { class: 'draw', cx: 4 + (d % 50) * 8.6, cy: y + ROW - 3, r: 2.6 });
  });
  top.value = `${Math.round(p[0] * 100)}%`;
});
