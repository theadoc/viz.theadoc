import { viz } from 'viz';

// C = A × B for 16 × 16 matrices. A tile of C needs a strip of A's rows and
// B's columns; they pass through fast on-chip memory a tile at a time, so each
// number is fetched once per tile it serves: N / T times instead of N times.
// Fast memory holds only so much, so tiles cannot grow without end.
const N = 16, CELL = 9, ROOM = 256, svg = 'http://www.w3.org/2000/svg';
const at = { a: [60, 200], b: [230, 30], c: [230, 200] };
const groups = Object.fromEntries(['a', 'b', 'c', 'memory'].map(id => [id, /** @type {SVGGElement} */ (document.querySelector(`#${id}`))]));
const fetches = /** @type {HTMLOutputElement} */ (document.querySelector('#fetches'));
const each = /** @type {HTMLOutputElement} */ (document.querySelector('#each'));
let picked = [0, 0];

/** @param {SVGGElement} parent @param {string} name @param {Record<string, string | number>} attributes */
function add(parent, name, attributes) {
  const element = document.createElementNS(svg, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  parent.append(element);
  return element;
}

function draw() {
  const T = Number(viz.values.tile), times = N / T;
  for (const id of ['a', 'b', 'c', 'memory']) groups[id].replaceChildren();
  const [pr, pc] = picked.map(k => Math.floor(k / T) * T);
  for (const id of /** @type {const} */ (['a', 'b', 'c'])) {
    const [x0, y0] = at[id];
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        // A and B: darker the more often a number is fetched. C: the picked tile.
        const shade = id === 'c'
          ? (r >= pr && r < pr + T && c >= pc && c < pc + T ? 'var(--warm)' : 'var(--tint)')
          : `color-mix(in srgb, var(--cool) ${Math.round(100 * times / N)}%, white)`;
        const cell = add(groups[id], 'rect', { class: `cell${id === 'c' ? ' pick' : ''}`, x: x0 + c * CELL, y: y0 + r * CELL, width: CELL, height: CELL, fill: shade });
        if (id === 'c') cell.addEventListener('click', () => { picked = [r, c]; draw(); });
      }
    }
  }
  // The strips of A and B the picked tile reads.
  add(groups.a, 'rect', { class: 'strip', x: at.a[0], y: at.a[1] + pr * CELL, width: N * CELL, height: T * CELL });
  add(groups.b, 'rect', { class: 'strip', x: at.b[0] + pc * CELL, y: at.b[1], width: T * CELL, height: N * CELL });

  // Fast memory: room for 256 numbers; a tile step needs a T × T piece of A and of B.
  const need = 2 * T * T, x0 = 440, y0 = 200, w = 150, h = 144;
  add(groups.memory, 'rect', { class: `need${need > ROOM ? ' over' : ''}`, x: x0, y: y0 + h - Math.min(need / ROOM, 2) * h / 2, width: w, height: Math.min(need / ROOM, 2) * h / 2 });
  add(groups.memory, 'rect', { class: 'room', x: x0, y: y0 + h / 2, width: w, height: h / 2 });
  add(groups.memory, 'text', { class: 'label', x: x0 + w / 2, y: y0 + h + 18, 'text-anchor': 'middle' }).textContent = `fast memory ${need} / ${ROOM}`;

  fetches.value = String(2 * N * N * times);
  each.value = String(times);
}

viz.subscribe(draw);
