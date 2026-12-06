import { viz } from 'viz';
import { kspace, phantom } from '../../lib/mri/index.mjs';
import { kspacePair } from '../../lib/mri/pair.mjs';

const N = 128, C = N / 2;
const time = /** @type {HTMLElement} */ (document.getElementById('time'));
const full = kspace(phantom(N), N);
const pair = kspacePair(
  /** @type {HTMLCanvasElement} */ (document.getElementById('kspace')),
  /** @type {HTMLCanvasElement} */ (document.getElementById('image')),
  N, Math.hypot(full.re[C * N + C], full.im[C * N + C]));
const mask = new Uint8Array(N * N);
const kre = new Float64Array(N * N), kim = new Float64Array(N * N);

viz.subscribe(({ every }) => {
  const n = Number(every);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x;
    mask[i] = (y - C) % n === 0 ? 1 : 0;
    kre[i] = mask[i] ? full.re[i] : 0;
    kim[i] = mask[i] ? full.im[i] : 0;
  }
  // The folded copies add up where they overlap, so scale the brightest pixel to white.
  pair.show(kre, kim, { mask, brightness: 'peak' });
  time.textContent = `${Math.round(100 / n)}%`;
});
