import { viz } from 'viz';
import { kspace, phantom } from '../../lib/mri/index.mjs';
import { kspacePair } from '../../lib/mri/pair.mjs';

const N = 128, C = N / 2;
const kCanvas = /** @type {HTMLCanvasElement} */ (document.getElementById('kspace'));
const full = kspace(phantom(N), N);
const centre = full.re[C * N + C];
const pair = kspacePair(kCanvas, /** @type {HTMLCanvasElement} */ (document.getElementById('image')), N, Math.abs(centre));
const kre = new Float64Array(N * N), kim = new Float64Array(N * N);

viz.subscribe(({ kx, ky, strength }) => {
  kre.set(full.re);
  kim.set(full.im);
  const x = C + Number(kx), y = C - Number(ky);
  kre[y * N + x] += Number(strength) * centre;
  pair.show(kre, kim, {
    brightness: 'fixed',
    overlay(ctx, unit) {
      if (!Number(strength)) return;
      ctx.strokeStyle = '#7fd3ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc((x + 0.5) * unit, (y + 0.5) * unit, 7, 0, 2 * Math.PI);
      ctx.stroke();
    },
  });
});

/** @param {PointerEvent} event */
function move(event) {
  const { x, y } = pair.pointAt(event);
  viz.set({ kx: x - C, ky: C - y });
}
let dragging = false;
kCanvas.addEventListener('pointerdown', event => {
  if (event.button !== 0) return;
  dragging = true;
  kCanvas.setPointerCapture(event.pointerId);
  move(event);
});
kCanvas.addEventListener('pointermove', event => { if (dragging) move(event); });
kCanvas.addEventListener('lostpointercapture', () => { dragging = false; });
kCanvas.addEventListener('keydown', event => {
  const steps = /** @type {Record<string, [number, number]>} */ ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] });
  const step = steps[event.key];
  if (!step) return;
  event.preventDefault();
  viz.set({ kx: Number(viz.values.kx) + step[0], ky: Number(viz.values.ky) + step[1] });
});
