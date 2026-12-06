import { viz } from 'viz';
import { verticalDrag } from '../../lib/drag/index.mjs';

const keys = ['a', 'b', 'c'];
const prediction = 5;
const baseline = 198;
const units = 16;
const plot = /** @type {SVGSVGElement} */ (document.querySelector('#plot'));
const handles = /** @type {NodeListOf<SVGGElement>} */ (plot.querySelectorAll('.handle'));
const errors = Array.from(plot.querySelectorAll('.error'));
const calculation = /** @type {HTMLOutputElement} */ (document.querySelector('#calculation'));

verticalDrag(plot, handles, {
  units,
  value: index => Number(viz.values[keys[index]]),
  move: (index, value) => viz.set({ [keys[index]]: value }),
});

viz.subscribe(values => {
  const squares = keys.map((key, index) => {
    const value = Number(values[key]);
    const y = baseline - value * units;
    const handle = handles[index];
    handle.setAttribute('transform', `translate(${handle.dataset.x} ${y})`);
    handle.setAttribute('aria-valuenow', String(value));
    const label = handle.querySelector('text');
    if (label) label.textContent = String(value);
    errors[index].setAttribute('y1', String(y));
    return (value - prediction) ** 2;
  });
  const mean = squares.reduce((sum, square) => sum + square, 0) / squares.length;
  calculation.value = `(${squares.join(' + ')}) ÷ ${squares.length} ${Number.isInteger(mean) ? `= ${mean}` : `≈ ${mean.toFixed(2)}`}`;
});
