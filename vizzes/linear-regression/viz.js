import { viz } from 'viz';
import { random } from '../../lib/random/index.mjs';

const el = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const xs = [-4, -3, -2, -1, 0, 1, 2, 3, 4];
const sumXX = xs.reduce((sum, x) => sum + x * x, 0);
const px = (/** @type {number} */ x) => 210 + x * 44;
const py = (/** @type {number} */ y) => 164 - y * 15;

el('grid').innerHTML = xs.map(x =>
  `<path class="${x === 0 ? 'axis' : ''}" d="M${px(x)} 14v300"/><text text-anchor="middle" x="${px(x)}" y="330">${x}</text>`,
).join('') + [-8, -4, 0, 4, 8].map(y =>
  `<path class="${y === 0 ? 'axis' : ''}" d="M25 ${py(y)}h370"/><text x="20" y="${py(y) + 4}" text-anchor="end">${y}</text>`,
).join('') + '<text x="405" y="330">x</text><text x="8" y="17">y</text>';

/**
 * Points around a line on the slider grid, with noise whose mean and slope are
 * removed so that the best line lands exactly on slider steps.
 * @param {number} seed
 */
function points(seed) {
  const next = random(seed);
  const m = (next() < .5 ? -1 : 1) * (8 + Math.floor(next() * 13)) / 20;
  const b = (Math.floor(next() * 61) - 30) / 20;
  const noise = xs.map(() => (next() - .5) * 3);
  const mean = noise.reduce((a, v) => a + v, 0) / xs.length;
  const tilt = noise.reduce((a, v, i) => a + xs[i] * v, 0) / sumXX;
  const residuals = noise.map((v, i) => v - mean - tilt * xs[i]);
  return { ys: xs.map((x, i) => m * x + b + residuals[i]), least: residuals.reduce((s, r) => s + r * r, 0) };
}

let sample = NaN;
let data = points(1);

viz.subscribe(({ slope, intercept, sample: seed }) => {
  const m = Number(slope);
  const b = Number(intercept);
  if (seed !== sample) {
    sample = Number(seed);
    data = points(sample);
    el('points').innerHTML = xs.map((x, i) => `<circle cx="${px(x)}" cy="${py(data.ys[i])}" r="4.5"/>`).join('');
  }
  el('line').setAttribute('d', `M${px(-4.2)} ${py(b - 4.2 * m)} L${px(4.2)} ${py(b + 4.2 * m)}`);
  let total = 0;
  el('squares').innerHTML = xs.map((x, i) => {
    const predicted = m * x + b;
    const residual = data.ys[i] - predicted;
    total += residual * residual;
    const side = Math.abs(py(data.ys[i]) - py(predicted));
    return `<rect x="${px(x) - (x > 0 ? side : 0)}" y="${Math.min(py(data.ys[i]), py(predicted))}" width="${side}" height="${side}"/>`;
  }).join('');
  el('total').textContent = total.toFixed(2);
  el('least').textContent = data.least.toFixed(2);
  el('plot').classList.toggle('best', total - data.least < 1e-8);
});
