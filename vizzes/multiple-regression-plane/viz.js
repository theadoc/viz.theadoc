import { viz } from 'viz';
import { classOf, extra, intercept, minimum } from '../../lib/regression/model.mjs';
import { createPlaneScene } from '../../lib/regression/scene.mjs';

const scene = createPlaneScene(/** @type {HTMLElement} */ (document.getElementById('stage')));
const sse = /** @type {HTMLElement} */ (document.getElementById('sse'));
const gap = /** @type {HTMLElement} */ (document.getElementById('gap'));
let key = '';
/** @type {import('../../lib/regression/model.mjs').Class} */
let current;

viz.subscribe(({ b1, b2, independence, sample }) => {
  const next = `${sample},${independence}`;
  if (next !== key) {
    key = next;
    current = classOf(Number(sample), Number(independence) / 100);
    scene.setClass(current);
  }
  const [c1, c2] = [Number(b1), Number(b2)];
  scene.setPlane(intercept(current.fit, c1, c2), c1, c2);
  const above = extra(current.fit, c1, c2);
  sse.textContent = (minimum(current) + above).toFixed(1);
  gap.textContent = above < 0.05 ? 'best' : `+${above.toFixed(1)} above best`;
});

/** @type {HTMLButtonElement} */ (document.getElementById('best')).addEventListener('click', () => {
  viz.set({ b1: current.fit.best[0], b2: current.fit.best[1] });
});
