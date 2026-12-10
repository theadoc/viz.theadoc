import { viz } from 'viz';
import { chances, draw } from '../../lib/llm/index.mjs';
import { random } from '../../lib/random/index.mjs';

// A small hand-made tree of continuations after "The cat sat on the", with
// scores a model might give. At each step one token is drawn at the given
// temperature, and the next column only follows from it. Clicking another
// candidate chooses it and draws the rest again.

/** @typedef {{ [word: string]: [number, Tree] }} Tree a word's score and what may follow it */
/** @type {Tree} */
const tree = {
  mat: [5, {
    and: [3, { purred: [3, {}], slept: [2.6, {}], stared: [1.8, {}] }],
    '.': [3.4, { It: [3, {}], Then: [2.4, {}], The: [2.2, {}] }],
    all: [1.6, { day: [3.2, {}], night: [2.4, {}], morning: [1.5, {}] }],
  }],
  floor: [3.6, {
    '.': [3.2, { It: [3, {}], Then: [2.2, {}], The: [2.4, {}] }],
    by: [2.4, { the: [3.4, {}], my: [2.2, {}], a: [1.6, {}] }],
    and: [2.2, { yawned: [2.4, {}], slept: [2.6, {}], waited: [2, {}] }],
  }],
  roof: [2.4, {
    ',': [2.6, { watching: [3, {}], waiting: [2.6, {}], ignoring: [2, {}] }],
    of: [3, { the: [3.4, {}], a: [2.2, {}], our: [1.8, {}] }],
    and: [2, { howled: [2.6, {}], slept: [2, {}], waited: [2.2, {}] }],
  }],
};
const COLUMN = 145, LEFT = 190, ROW = 46, svg = 'http://www.w3.org/2000/svg';
const group = /** @type {SVGGElement} */ (document.querySelector('#tree'));
const chance = /** @type {HTMLOutputElement} */ (document.querySelector('#chance'));
/** Choices the learner clicked, by depth; deeper choices are drawn again. @type {string[]} */
let chosen = [];

/** @param {string} name @param {Record<string, string | number>} attributes */
function add(name, attributes) {
  const element = document.createElementNS(svg, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  group.append(element);
  return element;
}

function render() {
  const next = random(Number(viz.values.sample)), temperature = Number(viz.values.temperature);
  group.replaceChildren();
  let level = tree, depth = 0, pathChance = 1, fromY = 150;
  while (Object.keys(level).length) {
    const words = Object.keys(level);
    const p = chances(words.map(word => level[word][0]), temperature);
    const r = next();
    const pick = chosen[depth] && words.includes(chosen[depth]) ? words.indexOf(chosen[depth]) : draw(p, r);
    const x = LEFT + depth * COLUMN, top = 150 - (words.length - 1) * ROW / 2;
    const atDepth = depth;
    words.forEach((word, i) => {
      const y = top + i * ROW, on = i === pick;
      add('rect', { class: `chance${on ? ' chosen' : ''}`, x: x + 6, y: y - 16, width: Math.max(2, p[i] * (COLUMN - 34)), height: 24, rx: 3 });
      add('text', { class: `word${on ? ' chosen' : ''}`, x: x + 12, y: y + 1 }).textContent = word;
      const hit = add('rect', { class: 'pick', x: x + 4, y: y - 18, width: COLUMN - 30, height: 28 });
      hit.addEventListener('click', () => { chosen = [...chosen.slice(0, atDepth), word]; render(); });
    });
    const y = top + pick * ROW;
    add('path', { class: 'link', d: `M ${x - (depth ? 30 : 34)} ${fromY - 5} C ${x - 10} ${fromY - 5}, ${x - 10} ${y - 5}, ${x + 4} ${y - 5}` });
    pathChance *= p[pick];
    fromY = y;
    level = level[words[pick]][1];
    depth++;
  }
  chance.value = `${(pathChance * 100).toFixed(pathChance < 0.1 ? 1 : 0)}%`;
}

viz.subscribe(() => { chosen = []; render(); });
