import { viz } from 'viz';

const element = (/** @type {string} */ id) => /** @type {Element} */ (document.getElementById(id));
const radians = Math.PI / 180;

viz.subscribe(values => {
  const t = Number(values.stretch) / 100;
  const direction = Number(values.angle);
  const long = 1 + .65 * t;
  const short = 1 - .5 * t;
  // Resolve the arrow along the sheet's two principal directions, at 30° and 120°.
  const relative = (direction - 30) * radians;
  const u = long * Math.cos(relative);
  const v = short * Math.sin(relative);
  const heading = 30 + Math.atan2(v, u) / radians;
  const length = 72 * Math.hypot(u, v);
  element('sheet').setAttribute('transform', `rotate(30) scale(${long} ${short}) rotate(-30)`);
  element('before').setAttribute('transform', `rotate(${direction})`);
  element('after').setAttribute('transform', `rotate(${heading})`);
  element('shaft').setAttribute('x2', String(length - 6));
  element('tip').setAttribute('transform', `translate(${length} 0)`);
  const turn = heading - direction;
  element('after').classList.toggle('eigen', Math.abs(turn) < .05);
  element('turn').textContent = `${Math.abs(turn).toFixed(1)}°`;
  element('length').textContent = `${(length / 72).toFixed(2)}×`;
  element('diagram-state').textContent = `Arrow at ${direction}° ends at ${heading.toFixed(1)}°, ${(length / 72).toFixed(2)} times as long.`;
});
