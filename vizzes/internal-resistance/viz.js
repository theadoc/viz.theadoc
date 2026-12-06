import katex from 'katex';
import { viz } from 'viz';

const emf = 6;
const maxCurrent = 3;
const [left, bottom, width, height] = [56, 174, 360, 150];
const el = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const plotY = (/** @type {number} */ voltage) => bottom - voltage / emf * height;

katex.render(String.raw`V = \varepsilon - I r`, el('formula'));

viz.subscribe(values => {
  const r = Number(values.resistance);
  const amps = Number(values.current);
  const drop = amps * r;
  const terminal = emf - drop;
  const x = left + amps / maxCurrent * width;
  const y = plotY(terminal);
  el('voltage-line').setAttribute('d', `M${left} ${plotY(emf)}L${left + width} ${plotY(emf - maxCurrent * r)}`);
  el('guides').setAttribute('d', `M${left} ${y}H${x}V${bottom}`);
  // The voltage lost inside the battery, from ε down to the terminal voltage.
  el('drop').setAttribute('d', `M${x} ${plotY(emf)}V${y}`);
  el('operating-point').setAttribute('cx', String(x));
  el('operating-point').setAttribute('cy', String(y));
  el('drop-value').textContent = `${drop.toFixed(2)} V`;
  el('terminal').textContent = `${terminal.toFixed(2)} V`;
});
