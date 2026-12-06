import { viz } from 'viz';
import { ACTIVATION, fitCanvas, kspace, paintGray, paintSigned, phantom, random, reconstruct } from '../../lib/mri/index.mjs';

const N = 64, SCANS = 60, BLOCK = 10;
/** Brightness of grey matter, against which change and noise are given in percent. */
const GREY = 0.65;
const scanCanvas = /** @type {HTMLCanvasElement} */ (document.getElementById('scan'));
const differenceCanvas = /** @type {HTMLCanvasElement} */ (document.getElementById('difference'));
const timeline = /** @type {HTMLCanvasElement} */ (document.getElementById('timeline'));
const play = /** @type {HTMLButtonElement} */ (document.getElementById('play'));
const numberOut = /** @type {HTMLElement} */ (document.getElementById('number'));
const phaseOut = /** @type {HTMLElement} */ (document.getElementById('phase'));
const scanOff = document.createElement('canvas'), differenceOff = document.createElement('canvas');

/** @param {number} t scan index from 0 */
const isTask = t => Math.floor(t / BLOCK) % 2 === 1;
/** The same noise every time, so the parameters scale it rather than redraw it. */
const normals = (() => {
  const { normal } = random(7);
  return Array.from({ length: SCANS }, () => Float32Array.from({ length: 2 * N * N }, normal));
})();
/** Picked voxel: internal state, starting in the active patch. */
let voxel = Math.floor((ACTIVATION.cy + 1) / 2 * N) * N + Math.floor((ACTIVATION.cx + 1) / 2 * N);

/** @type {Float64Array[]} reconstructed images, one per scan */
let images = [];
let simulated = '';
/** @param {number} change @param {number} noise both as fractions of grey matter */
function simulate(change, noise) {
  const key = `${change},${noise}`;
  if (key === simulated) return;
  simulated = key;
  const rest = kspace(phantom(N), N);
  const task = kspace(phantom(N, { activation: change * GREY / ACTIVATION.value }), N);
  // Complex noise of this size per k-space point gives image noise of σ per pixel.
  const s = noise * GREY * N;
  images = normals.map((z, t) => {
    const clean = isTask(t) ? task : rest;
    const kre = Float64Array.from(clean.re, (v, i) => v + s * z[2 * i]);
    const kim = Float64Array.from(clean.im, (v, i) => v + s * z[2 * i + 1]);
    return reconstruct(kre, kim, N).re;
  });
}

/** @param {HTMLCanvasElement} target @param {HTMLCanvasElement} source */
function blit(target, source) {
  const { ctx, width } = fitCanvas(target);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, 0, 0, width, width);
  const unit = width / N, x = (voxel % N + 0.5) * unit, y = (Math.floor(voxel / N) + 0.5) * unit;
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#ff8a4c';
  ctx.strokeRect(x - unit * 1.2, y - unit * 1.2, unit * 2.4, unit * 2.4);
}

function drawTimeline(/** @type {number} */ count, /** @type {number} */ base) {
  const { ctx, width, height } = fitCanvas(timeline);
  ctx.clearRect(0, 0, width, height);
  const left = 64, right = 6, top = 2, bottom = 14;
  const values = images.map(image => 100 * (image[voxel] / base - 1));
  const range = Math.max(2, ...values.map(Math.abs)) * 1.1;
  const x = (/** @type {number} */ t) => left + (width - left - right) * (t + 0.5) / SCANS;
  const y = (/** @type {number} */ v) => top + (height - top - bottom) * (0.5 - v / (2 * range));
  ctx.fillStyle = '#f7e3d6';
  for (let t = BLOCK; t < SCANS; t += 2 * BLOCK) ctx.fillRect(x(t - 0.5), top, x(t + BLOCK - 0.5) - x(t - 0.5), height - top - bottom);
  ctx.strokeStyle = '#d5dad0';
  ctx.beginPath(); ctx.moveTo(left, y(0)); ctx.lineTo(width - right, y(0)); ctx.stroke();
  ctx.font = '10px system-ui, sans-serif';
  ctx.fillStyle = '#5a6155';
  ctx.textAlign = 'right';
  ctx.fillText('0%', left - 4, y(0) + 3);
  ctx.textAlign = 'center';
  for (let t = 0; t <= SCANS; t += 20) ctx.fillText(`${t * 2} s`, x(t - 0.5), height - 2);
  ctx.strokeStyle = '#d9480f';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let t = 0; t < count; t++) t ? ctx.lineTo(x(t), y(values[t])) : ctx.moveTo(x(t), y(values[t]));
  ctx.stroke();
}

function draw() {
  const count = Number(viz.values.scans);
  simulate(Number(viz.values.change) / 100, Number(viz.values.noise) / 100);
  const task = new Float64Array(N * N), rest = new Float64Array(N * N);
  let tasks = 0, rests = 0;
  for (let t = 0; t < count; t++) {
    const into = isTask(t) ? task : rest;
    for (let i = 0; i < N * N; i++) into[i] += images[t][i];
    if (isTask(t)) tasks++; else rests++;
  }
  const difference = new Float64Array(N * N);
  if (tasks && rests) for (let i = 0; i < N * N; i++) difference[i] = task[i] / tasks - rest[i] / rests;
  paintGray(scanOff, images[count - 1], N, 0, 1);
  paintSigned(differenceOff, difference, N, Math.max(0.012, 1.3 * Number(viz.values.change) / 100 * GREY));
  blit(scanCanvas, scanOff);
  blit(differenceCanvas, differenceOff);
  numberOut.textContent = String(count);
  phaseOut.textContent = isTask(count - 1) ? 'task' : 'rest';
  phaseOut.classList.toggle('task', isTask(count - 1));
  drawTimeline(count, rests ? rest[voxel] / rests : images[0][voxel] || 1e-9);
}

for (const canvas of [scanCanvas, differenceCanvas]) {
  canvas.addEventListener('click', event => {
    const rect = canvas.getBoundingClientRect();
    const x = Math.min(N - 1, Math.max(0, Math.floor((event.clientX - rect.left) / rect.width * N)));
    const y = Math.min(N - 1, Math.max(0, Math.floor((event.clientY - rect.top) / rect.height * N)));
    voxel = y * N + x;
    draw();
  });
}

// Plays the scans in, four a second, once the learner presses play.
/** @type {number | undefined} */
let timer;
function stop() {
  clearInterval(timer);
  timer = undefined;
  play.textContent = '▶';
  play.setAttribute('aria-label', 'Play');
}
play.addEventListener('click', () => {
  if (timer !== undefined) return stop();
  if (Number(viz.values.scans) >= SCANS) viz.set({ scans: 1 });
  play.textContent = '❚❚';
  play.setAttribute('aria-label', 'Pause');
  timer = window.setInterval(() => {
    const next = Number(viz.values.scans) + 1;
    viz.set({ scans: next });
    if (next >= SCANS) stop();
  }, 250);
});

new ResizeObserver(() => draw()).observe(timeline);
viz.subscribe(() => draw());
