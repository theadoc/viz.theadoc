import { viz } from 'viz';
import { classOf } from '../../lib/regression/model.mjs';
import { createSpread } from './spread.js';

const svg = (/** @type {string} */ id) => /** @type {SVGSVGElement} */ (/** @type {unknown} */ (document.getElementById(id)));
const spread = createSpread({ stage: svg('spread'), chart: svg('spread-chart'), onTurn: angle => viz.set({ angle }) });
let key = '';

viz.subscribe(({ angle, product, independence, sample }) => {
  const next = `${sample},${independence}`;
  if (next !== key) {
    key = next;
    spread.refit(classOf(Number(sample), Number(independence) / 100));
  }
  spread.show(Number(angle), Boolean(product));
});
