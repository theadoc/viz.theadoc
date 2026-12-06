import { viz } from 'viz';
import { classOf, extra, minimum } from '../../lib/regression/model.mjs';
import { createRings } from '../../lib/regression/rings.mjs';

const svg = /** @type {SVGSVGElement} */ (/** @type {unknown} */ (document.getElementById('rings')));
const rings = createRings(svg, { onPick: (b1, b2) => viz.set({ b1, b2 }) });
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
    rings.setFit(current.fit, { axes: true });
  }
  rings.setHandle(Number(b1), Number(b2));
  const above = extra(current.fit, Number(b1), Number(b2));
  sse.textContent = (minimum(current) + above).toFixed(1);
  gap.textContent = above < 0.05 ? 'best' : `+${above.toFixed(1)} above best`;
});
