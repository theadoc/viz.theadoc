import { viz } from 'viz';
import { verticalDrag } from '../../lib/drag/index.mjs';

const keys = ['a', 'b', 'c'];
const baseline = 198;
const units = 16;
const plot = /** @type {SVGSVGElement} */ (document.querySelector('#plot'));
const handles = /** @type {NodeListOf<SVGGElement>} */ (plot.querySelectorAll('.handle'));
const squares = Array.from(plot.querySelectorAll('.square'));
const errors = Array.from(plot.querySelectorAll('.error'));
const results = Array.from(document.querySelectorAll('output'));

verticalDrag(plot, handles, {
  units,
  value: index => Number(viz.values[keys[index]]),
  move: (index, value) => viz.set({ [keys[index]]: value }),
});

viz.subscribe(values => {
  handles.forEach((handle, index) => {
    const value = Number(values[keys[index]]);
    const truth = Number(handle.dataset.truth);
    const y = baseline - value * units;
    const truthY = baseline - truth * units;
    const side = Math.abs(y - truthY);
    handle.setAttribute('transform', `translate(${handle.dataset.x} ${y})`);
    handle.setAttribute('aria-valuenow', String(value));
    handle.setAttribute('aria-valuetext', `${value}, truth ${truth}`);
    const label = handle.querySelector('text');
    if (label) label.textContent = String(value);
    errors[index].setAttribute('y1', String(y));
    errors[index].setAttribute('y2', String(truthY));
    squares[index].setAttribute('y', String(Math.min(y, truthY)));
    squares[index].setAttribute('width', String(side));
    squares[index].setAttribute('height', String(side));
    const distance = Math.abs(value - truth);
    results[index].value = `${distance}² = ${distance ** 2}`;
  });
});
