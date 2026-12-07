import { viz } from 'viz';
import { classOf } from '../../lib/regression/model.mjs';
import { createRings } from '../../lib/regression/rings.mjs';

const CLASSES = 200;
const svg = /** @type {SVGSVGElement} */ (/** @type {unknown} */ (document.getElementById('rings')));
const rings = createRings(svg);
const low = /** @type {HTMLElement} */ (document.getElementById('low'));
const high = /** @type {HTMLElement} */ (document.getElementById('high'));
/** @param {number} v */
const signed = v => `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`;

viz.subscribe(({ independence, survey }) => {
  const u = Number(independence) / 100;
  const classes = Array.from({ length: CLASSES }, (_, i) => classOf(Number(survey) * 1000 + i, u));
  const fits = classes.map(c => c.fit);
  rings.setClass(classes[0]);
  rings.setRepeats(fits);
  if (fits[0].flat) {
    low.textContent = '−∞';
    high.textContent = '∞';
    return;
  }
  const b2 = fits.map(fit => fit.best[1]).sort((a, b) => a - b);
  // The middle 95%, so one wild class does not set the range.
  low.textContent = signed(b2[Math.floor(CLASSES * 0.025)]);
  high.textContent = signed(b2[Math.ceil(CLASSES * 0.975) - 1]);
});
