import { viz } from 'viz';
import { ACTIVATION, fitCanvas, inside, kspace, paintGray, paintKSpace, paintSigned, phantom } from '../../lib/mri/index.mjs';

const N = 64, C = N / 2;
/** Brightness of grey matter, against which the change is given in percent. */
const GREY = 0.65;
const imageCanvas = /** @type {HTMLCanvasElement} */ (document.getElementById('image'));
const kCanvas = /** @type {HTMLCanvasElement} */ (document.getElementById('kspace'));
const patchOut = /** @type {HTMLElement} */ (document.getElementById('patch'));
const largestOut = /** @type {HTMLElement} */ (document.getElementById('largest'));
const imageOff = document.createElement('canvas'), kOff = document.createElement('canvas');
const headOff = document.createElement('canvas');

const head = phantom(N);
paintGray(headOff, head, N, -0.6, 1);
const rest = kspace(head, N);
const centre = Math.hypot(rest.re[C * N + C], rest.im[C * N + C]);

/** The activated patch alone, grown by `size`, at `value`. @param {number} size @param {number} value */
function patch(size, value) {
  const shape = { ...ACTIVATION, a: ACTIVATION.a * size, b: ACTIVATION.b * size };
  const out = new Float64Array(N * N), sub = 3;
  for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
    let hits = 0;
    for (let sy = 0; sy < sub; sy++) for (let sx = 0; sx < sub; sx++) {
      if (inside(shape, ((px + (sx + 0.5) / sub) / N) * 2 - 1, ((py + (sy + 0.5) / sub) / N) * 2 - 1)) hits++;
    }
    out[py * N + px] = value * hits / (sub * sub);
  }
  return out;
}

/** @param {HTMLCanvasElement} target @param {HTMLCanvasElement[]} sources multiplied on top of each other */
function blit(target, ...sources) {
  const { ctx, width, height } = fitCanvas(target);
  ctx.imageSmoothingEnabled = false;
  sources.forEach((source, index) => {
    ctx.globalCompositeOperation = index ? 'multiply' : 'source-over';
    ctx.drawImage(source, 0, 0, width, height);
  });
  ctx.globalCompositeOperation = 'source-over';
}

function draw() {
  const size = Number(viz.values.size), change = Number(viz.values.change) / 100;
  const value = change * GREY;
  const difference = patch(size, value);
  paintSigned(imageOff, difference, N, value * 1.1);
  const k = kspace(difference, N);
  let largest = 0;
  for (let i = 0; i < N * N; i++) largest = Math.max(largest, Math.hypot(k.re[i], k.im[i]));
  // On its own scale, so its shape shows; the readout says how faint it is.
  paintKSpace(kOff, k.re, k.im, N, { range: 3, peak: largest });
  blit(imageCanvas, headOff, imageOff);
  blit(kCanvas, kOff);
  patchOut.textContent = `+${(100 * change).toFixed(1)}%`;
  const share = 100 * largest / centre;
  largestOut.textContent = `+${share < 0.1 ? share.toFixed(3) : share.toFixed(2)}%`;
}

new ResizeObserver(draw).observe(imageCanvas);
viz.subscribe(draw);
