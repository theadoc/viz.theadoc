import { viz } from 'viz';

// A textbook MOSFET. Below the threshold voltage the current falls tenfold
// for every ~90 mV less on the gate (subthreshold swing), so "off" still
// leaks a little; above it, current grows with the square of the overdrive.
const VTH = 0.4, SWING = 0.09, ON = 1e-4, svg = 'http://www.w3.org/2000/svg';
const $ = (/** @type {string} */ id) => /** @type {SVGElement} */ (document.querySelector(`#${id}`));
const current = /** @type {HTMLOutputElement} */ (document.querySelector('#current'));

/** Drain current in amperes. @param {number} v */
function drain(v) {
  const atThreshold = ON * 0.02;
  return v < VTH ? atThreshold * 10 ** ((v - VTH) / SWING) : atThreshold + ON * ((v - VTH) / (1 - VTH)) ** 2;
}

const cx = (/** @type {number} */ v) => v * 150;
const cy = (/** @type {number} */ i) => 220 - (Math.log10(i) + 12) / 8 * 220; // 1 pA … 10 mA
$('threshold').setAttribute('x1', String(cx(VTH)));
$('threshold').setAttribute('x2', String(cx(VTH)));
const curve = [];
for (let v = 0; v <= 1.0001; v += 0.01) curve.push(`${cx(v)} ${cy(drain(v))}`);
$('curve').setAttribute('d', `M ${curve.join(' L ')}`);

/** @param {number} amps */
function format(amps) {
  const units = [['mA', 1e-3], ['µA', 1e-6], ['nA', 1e-9], ['pA', 1e-12]];
  const [unit, size] = /** @type {[string, number]} */ (units.find(([, size]) => amps >= Number(size)) ?? units[3]);
  return `${(amps / size).toPrecision(2)} ${unit}`;
}

viz.subscribe(values => {
  const v = Number(values.gate), i = drain(v);
  $('gate').classList.toggle('on', v >= VTH);
  // Electrons under the gate: about one per factor of ten in current, more once the channel forms.
  const count = Math.max(0, Math.round((Math.log10(i) + 12) * (v >= VTH ? 4 : 1.2)));
  const electrons = $('electrons');
  electrons.replaceChildren();
  for (let k = 0; k < Math.min(count, 60); k++) {
    const dot = document.createElementNS(svg, 'circle');
    const x = 146 + ((k * 0.618034) % 1) * 148, y = 125 + ((k * 0.414214) % 1) * 12;
    Object.entries({ class: 'electron', cx: x, cy: y, r: 2.8 }).forEach(([key, value]) => dot.setAttribute(key, String(value)));
    electrons.append(dot);
  }
  $('dot').setAttribute('cx', String(cx(v)));
  $('dot').setAttribute('cy', String(cy(i)));
  current.value = format(i);
});
