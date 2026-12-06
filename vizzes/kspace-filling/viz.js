import { viz } from 'viz';
import { fitCanvas, inferno, paintGray } from '../../lib/mri/index.mjs';
import { H, MOST, N, TOTAL, angle, drawSpins, sum } from '../../lib/mri/spins.mjs';

const spins = /** @type {HTMLCanvasElement} */ (document.getElementById('spins'));
const pad = /** @type {HTMLCanvasElement} */ (document.getElementById('pad'));
const recon = /** @type {HTMLCanvasElement} */ (document.getElementById('recon'));
const count = /** @type {HTMLElement} */ (document.getElementById('count'));
const reconOff = document.createElement('canvas');

/** The twist shown; it glides between points during a sweep. */
let k = { x: 0, y: 0 };
/** Measured sums by k-space point, keyed `kx,ky`. Internal state: the host only knows the twist. */
const measured = /** @type {Map<string, { re: number, im: number }>} */ (new Map());
/** Bumped to stop a running sweep. */
let run = 0;

/** @param {number} kx @param {number} ky */
const record = (kx, ky) => measured.set(`${kx},${ky}`, sum({ x: kx, y: ky }));

/** The image from the measured points only: each one's stripe pattern, added up. */
function rebuild() {
  const image = new Float64Array(N * N);
  for (const [key, s] of measured) {
    const [kx, ky] = key.split(',').map(Number);
    for (let i = 0; i < N * N; i++) {
      const a = angle({ x: kx, y: ky }, i);
      image[i] += (s.re * Math.cos(a) + s.im * Math.sin(a)) / (N * N);
    }
  }
  return image;
}

function drawPad() {
  const { ctx, width } = fitCanvas(pad);
  const s = width / N;
  ctx.clearRect(0, 0, width, width);
  for (const [key, v] of measured) {
    const [kx, ky] = key.split(',').map(Number);
    const t = Math.max(0, Math.log10(Math.hypot(v.re, v.im) / TOTAL * 1000) / 3);
    const [r, g, b] = inferno(Math.min(1, 0.12 + 0.88 * t));
    ctx.fillStyle = `rgb(${r} ${g} ${b})`;
    ctx.fillRect((kx + H) * s, (H - 1 - ky) * s, s + 0.5, s + 0.5);
  }
  ctx.strokeStyle = '#ffffff80';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo((H + 0.5) * s, 0); ctx.lineTo((H + 0.5) * s, width);
  ctx.moveTo(0, (H - 0.5) * s); ctx.lineTo(width, (H - 0.5) * s);
  ctx.stroke();
  ctx.strokeStyle = '#2f6690';
  ctx.lineWidth = 2.5;
  ctx.strokeRect((k.x + H) * s + 1, (H - 1 - k.y) * s + 1, s - 2, s - 2);
  pad.setAttribute('aria-valuetext', `${Math.round(k.x)} across, ${Math.round(k.y)} up`);
}

function drawImage() {
  paintGray(reconOff, rebuild(), N, 0, MOST);
  const { ctx, width, height } = fitCanvas(recon);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(reconOff, 0, 0, width, height);
  count.textContent = String(measured.size);
}

function draw() {
  drawSpins(spins, k);
  drawPad();
  drawImage();
}

/** Glides the twist to (kx, ky) and records it; resolves false if another move took over. @param {number} kx @param {number} ky @param {number} ms @param {number} token */
function glide(kx, ky, ms, token) {
  const from = { ...k };
  return new Promise(resolve => {
    const start = performance.now();
    const step = (/** @type {number} */ now) => {
      if (token !== run) return resolve(false);
      const t = Math.min(1, (now - start) / ms);
      k = { x: from.x + (kx - from.x) * t, y: from.y + (ky - from.y) * t };
      if (t >= 1) {
        k = { x: kx, y: ky };
        record(kx, ky);
        draw();
        return resolve(true);
      }
      drawSpins(spins, k);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

/** @param {number[]} rows @param {number} ms */
async function sweep(rows, ms) {
  const token = ++run;
  for (const ky of rows) {
    if (!(await glide(-H, ky, ms * 2, token))) return;
    for (let kx = -H + 1; kx < H; kx++) if (!(await glide(kx, ky, ms, token))) return;
  }
  viz.set({ kx: k.x, ky: k.y });
}

/** @param {PointerEvent} event */
function padPoint(event) {
  const rect = pad.getBoundingClientRect();
  return {
    kx: Math.floor(((event.clientX - rect.left) / rect.width) * N) - H,
    ky: H - 1 - Math.floor(((event.clientY - rect.top) / rect.height) * N),
  };
}
let dragging = false;
pad.addEventListener('pointerdown', event => {
  if (event.button !== 0) return;
  event.preventDefault();
  pad.focus();
  pad.setPointerCapture(event.pointerId);
  dragging = true;
  viz.set(padPoint(event));
});
pad.addEventListener('pointermove', event => { if (dragging) viz.set(padPoint(event)); });
pad.addEventListener('lostpointercapture', () => { dragging = false; });
/** @type {Partial<Record<string, [number, number]>>} */
const keySteps = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
pad.addEventListener('keydown', event => {
  const step = keySteps[event.key];
  if (!step) return;
  event.preventDefault();
  viz.set({ kx: Number(viz.values.kx) + step[0], ky: Number(viz.values.ky) + step[1] });
});

/** @type {HTMLButtonElement} */ (document.getElementById('line')).addEventListener('click', () => sweep([Math.round(k.y)], 90));
/** @type {HTMLButtonElement} */ (document.getElementById('all')).addEventListener('click', () => {
  // Centre rows first, as many scans do, so the image shows up early.
  sweep(Array.from({ length: N }, (_, i) => i - H).sort((a, b) => Math.abs(a) - Math.abs(b) || a - b), 14);
});
/** @type {HTMLButtonElement} */ (document.getElementById('clear')).addEventListener('click', () => {
  run++;
  measured.clear();
  record(Math.round(k.x), Math.round(k.y));
  draw();
});

record(0, 0);
viz.subscribe(({ kx, ky }) => {
  run++;
  k = { x: Number(kx), y: Number(ky) };
  record(k.x, k.y);
  draw();
});
new ResizeObserver(draw).observe(spins);
