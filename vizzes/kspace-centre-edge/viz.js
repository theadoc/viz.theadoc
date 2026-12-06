import { viz } from 'viz';
import { kspace, phantom } from '../../lib/mri/index.mjs';
import { kspacePair } from '../../lib/mri/pair.mjs';

const N = 128, C = N / 2;
const kCanvas = /** @type {HTMLCanvasElement} */ (document.getElementById('kspace'));
const imageCanvas = /** @type {HTMLCanvasElement} */ (document.getElementById('image'));
const gain = /** @type {HTMLElement} */ (document.getElementById('gain'));

const full = kspace(phantom(N), N);
const pair = kspacePair(kCanvas, imageCanvas, N, Math.hypot(full.re[C * N + C], full.im[C * N + C]));
const mask = new Uint8Array(N * N);
const kre = new Float64Array(N * N), kim = new Float64Array(N * N);

/** @param {import('../../app/params.ts').Values} values */
function update({ keep, radius }) {
  const r = Number(radius);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, centre = Math.hypot(x - C, y - C) <= r;
    mask[i] = keep === 'all' || (keep === 'centre') === centre ? 1 : 0;
    kre[i] = mask[i] ? full.re[i] : 0;
    kim[i] = mask[i] ? full.im[i] : 0;
  }
  const { gain: g } = pair.show(kre, kim, {
    mask,
    overlay(ctx, unit) {
      if (keep === 'all') return;
      ctx.strokeStyle = '#7fd3ff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc((C + 0.5) * unit, (C + 0.5) * unit, r * unit, 0, 2 * Math.PI);
      ctx.stroke();
    },
  });
  gain.textContent = g > 1.05 ? `×${g < 10 ? g.toFixed(1) : Math.round(g)} brighter` : '';
}

/** @param {PointerEvent} event */
function setRadius(event) {
  const { x, y } = pair.pointAt(event);
  const patch = { radius: Math.round(Math.hypot(x - C, y - C)) };
  viz.set(viz.values.keep === 'all' ? { ...patch, keep: 'centre' } : patch);
}
let dragging = false;
kCanvas.addEventListener('pointerdown', event => {
  if (event.button !== 0) return;
  dragging = true;
  kCanvas.setPointerCapture(event.pointerId);
  setRadius(event);
});
kCanvas.addEventListener('pointermove', event => { if (dragging) setRadius(event); });
kCanvas.addEventListener('lostpointercapture', () => { dragging = false; });
kCanvas.addEventListener('keydown', event => {
  const step = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[event.key];
  if (!step) return;
  event.preventDefault();
  viz.set({ radius: Number(viz.values.radius) + step });
});

viz.subscribe(update);
