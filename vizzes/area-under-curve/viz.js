import { viz } from 'viz';

const el = (/** @type {string} */ id) => /** @type {Element} */ (document.getElementById(id));
const formatArea = new Intl.NumberFormat('en', { maximumFractionDigits: 3 });
const plotX = (/** @type {number} */ x) => 44 + 85 * x;
const plotY = (/** @type {number} */ y) => 244 - 13 * y;
const origin = `${plotX(0)} ${plotY(0)}`;
/** y = x² from 0 to `end` as one quadratic Bézier. @param {number} end */
const curveTo = end => `Q ${plotX(end / 2)} ${plotY(0)} ${plotX(end)} ${plotY(end ** 2)}`;

el('curve').setAttribute('d', `M ${origin} ${curveTo(4)}`);

viz.subscribe(values => {
  const end = Number(values.limit);
  const pieces = Number(values.count);
  const width = end / pieces;
  const rectangles = [];
  let estimate = 0;
  // The first rectangle has height zero because it starts at x = 0.
  for (let index = 1; index < pieces; index++) {
    const left = index * width;
    const height = left ** 2;
    estimate += width * height;
    rectangles.push(`M ${plotX(left)} ${plotY(0)} V ${plotY(height)} H ${plotX((index + 1) * width)} V ${plotY(0)} Z`);
  }
  el('area').setAttribute('d', `M ${origin} ${curveTo(end)} V ${plotY(0)} Z`);
  el('rectangles').setAttribute('d', rectangles.join(' '));
  el('endpoint').setAttribute('cx', String(plotX(end)));
  el('endpoint').setAttribute('cy', String(plotY(end ** 2)));
  el('exact-area').textContent = formatArea.format(end ** 3 / 3);
  el('estimated-area').textContent = formatArea.format(estimate);
});
