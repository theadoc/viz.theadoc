import { viz } from 'viz';
import { random } from '../../lib/random/index.mjs';

// Eight numbered packets leave one after another. Each is lost with the given
// chance; the server acknowledges each one that arrives, and the sender sends
// a packet again when no acknowledgement came within a timeout.
const COUNT = 8, GAP = 15, svg = 'http://www.w3.org/2000/svg';
const arrows = /** @type {SVGGElement} */ (document.querySelector('#arrows'));
const received = /** @type {SVGGElement} */ (document.querySelector('#received'));
const sent = /** @type {HTMLOutputElement} */ (document.querySelector('#sent'));
const done = /** @type {HTMLOutputElement} */ (document.querySelector('#done'));

/** @param {number} loss @param {number} latency @param {number} seed */
function simulate(loss, latency, seed) {
  const next = random(seed), timeout = 2 * latency + 20;
  /** @type {{ packet: number, at: number, lost: boolean }[]} */
  const sends = [];
  for (let packet = 0; packet < COUNT; packet++) {
    for (let at = packet * GAP, tries = 0; ; at += timeout, tries++) {
      const lost = tries < 6 && next() < loss;
      sends.push({ packet, at, lost });
      if (!lost) break;
    }
  }
  return sends;
}

/** @param {string} name @param {Record<string, string | number>} attributes */
function add(parent = arrows, name, attributes) {
  const element = document.createElementNS(svg, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  parent.append(element);
  return element;
}

viz.subscribe(values => {
  const latency = Number(values.latency);
  const sends = simulate(Number(values.loss) / 100, latency, Number(values.sample));
  const end = Math.max(...sends.filter(send => !send.lost).map(send => send.at + 2 * latency));
  const y = (/** @type {number} */ t) => 34 + t * 330 / Math.max(end, 400);
  arrows.replaceChildren();
  received.replaceChildren();
  for (const { packet, at, lost } of sends) {
    if (lost) {
      const [x, ty] = [320, y(at + latency / 2)];
      add(arrows, 'line', { class: 'packet lost', x1: 120, y1: y(at), x2: x, y2: ty });
      add(arrows, 'path', { class: 'cross', d: `M ${x - 6} ${ty - 6} l 12 12 m 0 -12 l -12 12` });
    } else {
      add(arrows, 'line', { class: 'packet', x1: 120, y1: y(at), x2: 520, y2: y(at + latency) });
      add(arrows, 'line', { class: 'ack', x1: 520, y1: y(at + latency), x2: 120, y2: y(at + 2 * latency) });
    }
    add(arrows, 'text', { class: 'number', x: 104, y: y(at) + 4, 'text-anchor': 'end' }).textContent = String(packet + 1);
  }
  // What the server holds: every packet, in order, whatever the losses.
  for (let packet = 0; packet < COUNT; packet++) {
    add(received, 'rect', { class: 'slot filled', x: 548 + (packet % 4) * 21, y: 34 + Math.floor(packet / 4) * 21, width: 18, height: 18, rx: 3 });
    add(received, 'text', { class: 'slot-number', x: 557 + (packet % 4) * 21, y: 47 + Math.floor(packet / 4) * 21, 'text-anchor': 'middle' }).textContent = String(packet + 1);
  }
  sent.value = `${sends.length} / ${COUNT}`;
  done.value = String(Math.round(end));
});
