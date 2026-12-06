import { viz } from 'viz';
import { TOTAL, drawCoil, drawSpins, sum } from '../../lib/mri/spins.mjs';

const spins = /** @type {HTMLCanvasElement} */ (document.getElementById('spins'));
const coil = /** @type {HTMLCanvasElement} */ (document.getElementById('coil'));
const zoom = /** @type {HTMLElement} */ (document.getElementById('zoom'));
const share = /** @type {HTMLElement} */ (document.getElementById('share'));

function draw() {
  const { kx, ky, stripes } = viz.values;
  const k = { x: Number(kx), y: Number(ky) };
  drawSpins(spins, k, { stripes: Boolean(stripes) });
  const z = drawCoil(coil, k);
  zoom.textContent = z > 1.05 ? `(×${z < 10 ? z.toFixed(1) : Math.round(z)})` : '';
  const s = sum(k), part = Math.hypot(s.re, s.im) / TOTAL;
  share.textContent = `${part >= 0.01 ? Math.round(100 * part) : (100 * part).toFixed(1)}%`;
}

new ResizeObserver(draw).observe(spins);
viz.subscribe(draw);
