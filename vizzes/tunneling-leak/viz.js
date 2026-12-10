import { viz } from 'viz';

// An electron of 1 eV meets a rectangular barrier `height` eV above it. The
// chance it comes out the other side is the textbook transmission
// T = 1 / (1 + V² sinh²(κa) / (4E(V − E))), κ = √(2m(V − E)) / ħ.
// Inside the barrier the wave decays exponentially; beyond it, it carries on
// with amplitude √T.
const E = 1, KAPPA = 5.123; // κ in nm⁻¹ for 1 eV above the electron's energy
const svg = 'http://www.w3.org/2000/svg';
const superscript = (/** @type {string} */ digits) => digits.split('').map(d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]).join('');
const $ = (/** @type {string} */ id) => /** @type {SVGElement} */ (document.querySelector(`#${id}`));
const odds = /** @type {HTMLOutputElement} */ (document.querySelector('#odds'));

/** @param {number} width nm @param {number} height eV above the electron */
function transmission(width, height) {
  const kappa = KAPPA * Math.sqrt(height), V = E + height;
  return 1 / (1 + V * V * Math.sinh(kappa * width) ** 2 / (4 * E * height));
}

const PX = 60, MID = 115, LEFT = 230; // px per nm, wave axis, barrier start
// The chart's scales: width 0.3…4 nm across, log₁₀ T from 0 to −40 down.
const cx = (/** @type {number} */ w) => (w - 0.3) / 3.7 * 520;
const cy = (/** @type {number} */ t) => Math.min(100, -Math.log10(t) * 2.5);

const ticks = $('ticks');
for (const w of [0.5, 1, 2, 3, 4]) {
  const text = document.createElementNS(svg, 'text');
  Object.entries({ class: 'tick', x: cx(w), y: 114, 'text-anchor': 'middle' }).forEach(([k, v]) => text.setAttribute(k, String(v)));
  text.textContent = String(w);
  ticks.append(text);
}
for (const p of [0, 20, 40]) {
  const text = document.createElementNS(svg, 'text');
  Object.entries({ class: 'tick', x: -6, y: p * 2.5 + 4, 'text-anchor': 'end' }).forEach(([k, v]) => text.setAttribute(k, String(v)));
  text.textContent = p ? `10⁻${superscript(String(p))}` : '1';
  ticks.append(text);
}

viz.subscribe(values => {
  const width = Number(values.width), height = Number(values.height);
  const T = transmission(width, height), kappa = KAPPA * Math.sqrt(height);
  const right = LEFT + width * PX, out = Math.sqrt(T);
  $('barrier').setAttribute('x', String(LEFT));
  $('barrier').setAttribute('width', String(width * PX));

  // The wave: steady on the left, decaying inside, √T beyond.
  const points = [];
  for (let x = 20; x <= 620; x += 2) {
    let y;
    if (x < LEFT) y = Math.cos((x - LEFT) * 0.12);
    else if (x <= right) y = Math.exp(-kappa * (x - LEFT) / PX) * (1 - (x - LEFT) / (right - LEFT)) + out * (x - LEFT) / (right - LEFT);
    else y = out * Math.cos((x - right) * 0.12);
    points.push(`${x} ${MID - 80 * y}`);
  }
  $('wave').setAttribute('d', `M ${points.join(' L ')}`);

  const curve = [];
  for (let w = 0.3; w <= 4.0001; w += 0.05) curve.push(`${cx(w)} ${cy(transmission(w, height))}`);
  $('curve').setAttribute('d', `M ${curve.join(' L ')}`);
  $('dot').setAttribute('cx', String(cx(width)));
  $('dot').setAttribute('cy', String(cy(T)));
  odds.value = (1 / T).toPrecision(2).replace(/e\+(\d+)/, (_, p) => ` × 10${superscript(p)}`);
});
