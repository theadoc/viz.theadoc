import { viz } from 'viz';

// A chat request carries the system prompt and every earlier message, then
// the new one. With your messages at ~40 tokens and answers at ~250, what is
// sent per message grows step by step, and the total grows like n².
const SYSTEM = 120, YOU = 40, MODEL = 250, MAX = 10, svg = 'http://www.w3.org/2000/svg';
const request = /** @type {SVGGElement} */ (document.querySelector('#request'));
const chart = /** @type {SVGGElement} */ (document.querySelector('#chart'));
const now = /** @type {HTMLOutputElement} */ (document.querySelector('#now'));
const all = /** @type {HTMLOutputElement} */ (document.querySelector('#all'));

const sent = (/** @type {number} */ turn) => SYSTEM + turn * YOU + (turn - 1) * MODEL;

/** @param {SVGGElement} parent @param {string} name @param {Record<string, string | number>} attributes */
function add(parent, name, attributes) {
  const element = document.createElementNS(svg, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  parent.append(element);
  return element;
}

viz.subscribe(values => {
  const turns = Number(values.turns);
  request.replaceChildren();
  chart.replaceChildren();
  // The request: one block per message, height by tokens, scaled to fit the tallest request.
  const scale = (290 - 6 * MAX) / sent(MAX);
  /** @type {[string, number][]} */
  const messages = [['system', SYSTEM]];
  for (let t = 1; t <= turns; t++) {
    messages.push(['you', YOU]);
    if (t < turns) messages.push(['model', MODEL]);
  }
  let y = 0;
  messages.forEach(([role, tokens], i) => {
    const last = i === messages.length - 1;
    const height = Math.max(6, tokens * scale);
    add(request, 'rect', { class: `${role}${last ? ' new' : ''}`, x: 0, y, width: 260, height: height - 2, rx: 2 });
    y += height;
  });
  // Tokens sent with each message so far.
  const step = 260 / MAX, top = sent(MAX);
  for (let t = 1; t <= MAX; t++) {
    const h = sent(t) / top * 270;
    add(chart, 'rect', { class: t === turns ? 'bar current' : 'bar', x: (t - 1) * step, y: 280 - h, width: step - 4, height: h, opacity: t > turns ? 0.35 : 1 });
    add(chart, 'text', { class: 'tick', x: (t - 1) * step + step / 2 - 2, y: 296, 'text-anchor': 'middle' }).textContent = String(t);
  }
  let total = 0;
  for (let t = 1; t <= turns; t++) total += sent(t);
  now.value = sent(turns).toLocaleString('en');
  all.value = total.toLocaleString('en');
});
