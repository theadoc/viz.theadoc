import { viz } from 'viz';
import { classOf, intercept } from '../../lib/regression/model.mjs';
import { createPlaneScene } from '../../lib/regression/scene.mjs';

/** Largest tilt, and the extra squared error at the top of the charts. */
const TILT = 1.5, TOP = 80;
const scene = createPlaneScene(/** @type {HTMLElement} */ (document.getElementById('stage')), { arrows: true });
let key = '';
/** @type {import('../../lib/regression/model.mjs').Class} */
let current;

/** @param {number} t */
const tx = t => 70 + (t / TILT) * 62;
/** @param {number} e */
const ty = e => 78 - (Math.min(e, TOP) / TOP) * 70;

const tilts = /** @type {const} */ (['wide', 'thin']).map((name, index) => {
  const svg = /** @type {SVGSVGElement} */ (/** @type {unknown} */ (document.getElementById(`tilt-${name}`)));
  const figure = /** @type {HTMLElement} */ (svg.parentElement);
  /** @type {SVGPathElement} */ (svg.querySelector('.base')).setAttribute('d', 'M6 78H134M70 78v-72');
  const curve = /** @type {SVGPathElement} */ (svg.querySelector('.curve'));
  const dot = /** @type {SVGCircleElement} */ (svg.querySelector('circle'));
  const out = /** @type {HTMLElement} */ (figure.querySelector('b'));
  /** @param {PointerEvent} event */
  const pick = event => {
    const matrix = svg.getScreenCTM();
    if (matrix) viz.set({ [name]: ((new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()).x - 70) / 62) * TILT });
  };
  svg.addEventListener('pointerdown', event => { svg.setPointerCapture(event.pointerId); dot.focus(); pick(event); });
  svg.addEventListener('pointermove', event => { if (svg.hasPointerCapture(event.pointerId)) pick(event); });
  dot.addEventListener('keydown', event => {
    const step = { ArrowLeft: -0.05, ArrowDown: -0.05, ArrowRight: 0.05, ArrowUp: 0.05 }[event.key];
    if (step === undefined) return;
    event.preventDefault();
    viz.set({ [name]: Number(viz.values[name]) + step });
  });
  return {
    /** @param {number} eigenvalue @param {number} t */
    draw(eigenvalue, t) {
      const reach = Math.min(TILT, Math.sqrt((TOP * 1.08) / Math.max(eigenvalue, 1e-12)));
      const points = [];
      for (let k = -60; k <= 60; k++) points.push(`${tx((k / 60) * reach).toFixed(1)} ${ty(eigenvalue * ((k / 60) * reach) ** 2).toFixed(1)}`);
      curve.setAttribute('d', `M${points.join('L')}`);
      dot.setAttribute('cx', String(tx(t)));
      dot.setAttribute('cy', String(ty(eigenvalue * t * t)));
      dot.setAttribute('aria-valuetext', t.toFixed(2));
      out.textContent = `+${(eigenvalue * t * t).toFixed(1)}`;
      void index;
    },
  };
});

viz.subscribe(({ wide, thin, independence, sample }) => {
  const next = `${sample},${independence}`;
  if (next !== key) {
    key = next;
    current = classOf(Number(sample), Number(independence) / 100);
    scene.setClass(current);
  }
  const { fit } = current;
  const steps = [Number(wide), Number(thin)];
  const [v, w] = fit.axes;
  const b1 = fit.best[0] + steps[0] * v[0] + steps[1] * w[0];
  const b2 = fit.best[1] + steps[0] * v[1] + steps[1] * w[1];
  scene.setPlane(intercept(fit, b1, b2), b1, b2);
  tilts.forEach((tilt, i) => tilt.draw(fit.eigen[i], steps[i]));
});
