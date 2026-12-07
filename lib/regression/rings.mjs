// The coefficient plane: b₁ per hour across, b₂ per cup up, with rings of equal
// squared error around the best fit, and beside it the class those rings come
// from: each student's hours studied against cups of coffee. Styles: rings.css beside this file,
// copied into each viz's viz.css.
import { COLORS, LOW, SPAN, TRUE_B1 } from './model.mjs';

/** The plot is a square from (PX, PY) of side SIDE, in a 400 × 250 viewBox. */
const PX = 34, PY = 8, SIDE = 210;
/** The class is a square from (CX, CY) of side CSIDE, hours and cups from −CR to CR. */
const CX = 272, CY = 58, CSIDE = 120, CR = 4.5;
/** @param {number} v */
const hx = v => CX + ((v + CR) / (2 * CR)) * CSIDE;
/** @param {number} v */
const cy = v => CY + CSIDE - ((v + CR) / (2 * CR)) * CSIDE;
const K = SIDE / SPAN;
/** Rings of equal extra squared error, and the one whose axes the coloured lines mark. */
const LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => 2 * k * k);
const AXIS_LEVEL = 32;
/** @param {number} b */
const sx = b => PX + (b - LOW) * K;
/** @param {number} b */
const sy = b => PY + SIDE - (b - LOW) * K;
/** @param {number} v */
const minus = v => `${v < 0 ? '−' : ''}${Math.abs(v)}`;
/** Half a ring's axis, capped so an endless valley still draws. @param {number} level @param {number} eigenvalue */
const radius = (level, eigenvalue) => Math.min(5000, Math.sqrt(level / Math.max(eigenvalue, 1e-12)) * K);

/**
 * @param {SVGSVGElement} svg
 * @param {{ onPick?: (b1: number, b2: number) => void }} [options] onPick makes a draggable handle
 */
export function createRings(svg, { onPick } = {}) {
  svg.setAttribute('viewBox', '0 0 400 250');
  svg.innerHTML = `<defs><clipPath id="rings-clip"><rect x="${PX}" y="${PY}" width="${SIDE}" height="${SIDE}"/></clipPath></defs>
<g class="axes">${[-1, 0, 1, 2].map(t =>
    `<path class="${t === 0 ? 'zero' : ''}" d="M${sx(t)} ${PY}v${SIDE}M${PX} ${sy(t)}h${SIDE}"/>` +
    `<text x="${sx(t)}" y="${PY + SIDE + 13}" text-anchor="middle">${minus(t)}</text>` +
    `<text x="${PX - 6}" y="${sy(t) + 4}" text-anchor="end">${minus(t)}</text>`).join('')}
<path d="M${PX} ${PY}h${SIDE}v${SIDE}h${-SIDE}z"/></g>
<g clip-path="url(#rings-clip)"><g class="contours"></g><g class="valleys"></g><g class="spread-axes"></g><g class="repeats"></g></g>
<text class="name" x="${PX + SIDE}" y="${PY + SIDE + 27}" text-anchor="end">b₁: score per hour</text>
<text class="name halo" x="${PX + 5}" y="${PY + 15}">b₂: score per cup</text>
<g class="truth" hidden transform="translate(${sx(TRUE_B1)} ${sy(0)})"><path d="M-5 -5L5 5M-5 5L5 -5"/><text x="7" y="-6">truth</text></g>
<circle class="best" r="4"/>
<g class="class"><text class="caption" x="${CX + CSIDE / 2}" y="${CY - 26}" text-anchor="middle">one class, a dot per student</text>
<path class="frame" d="M${CX} ${CY}h${CSIDE}v${CSIDE}h${-CSIDE}z"/><path class="zero" d="M${hx(0)} ${CY}v${CSIDE}M${CX} ${cy(0)}h${CSIDE}"/>
<g class="students"></g>
<text class="name" x="${CX}" y="${CY - 6}">↑ cups of coffee</text>
<text class="name" x="${CX + CSIDE}" y="${CY + CSIDE + 16}" text-anchor="end">hours studied →</text></g>
${onPick ? '<circle class="handle-dot" r="8" tabindex="0" role="slider" aria-label="Coefficients b₁ and b₂: arrow keys move them"/>' : ''}`;
  const part = (/** @type {string} */ name) => /** @type {SVGElement} */ (svg.querySelector(`.${name}`));
  const handle = onPick ? part('handle-dot') : undefined;
  let chosen = [0, 0];

  if (onPick && handle) {
    const clamp = (/** @type {number} */ v) => Math.min(LOW + SPAN, Math.max(LOW, v));
    /** @param {PointerEvent} event */
    const pick = event => {
      const matrix = svg.getScreenCTM();
      if (!matrix) return;
      const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
      onPick(clamp(LOW + (point.x - PX) / K), clamp(LOW + (PY + SIDE - point.y) / K));
    };
    svg.addEventListener('pointerdown', event => { svg.setPointerCapture(event.pointerId); handle.focus(); pick(event); });
    svg.addEventListener('pointermove', event => { if (svg.hasPointerCapture(event.pointerId)) pick(event); });
    handle.addEventListener('keydown', event => {
      const step = event.shiftKey ? 0.25 : 0.05;
      const moves = /** @type {Record<string, [number, number]>} */ ({ ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] });
      const move = moves[event.key];
      if (!move) return;
      event.preventDefault();
      onPick(chosen[0] + move[0], chosen[1] + move[1]);
    });
  }

  return {
    /** @param {import('./model.mjs').Class} one @param {{ axes?: boolean }} [options] coloured ring axes along the eigenvectors */
    setClass({ data, x2, fit }, { axes = false } = {}) {
      const clip = (/** @type {number} */ v) => Math.min(CR, Math.max(-CR, v));
      part('students').innerHTML = data.x1.map((h, i) => `<circle cx="${hx(clip(h))}" cy="${cy(clip(x2[i]))}" r="2.6"/>`).join('');
      const [b1, b2] = fit.best;
      const degrees = (-Math.atan2(fit.axes[0][1], fit.axes[0][0]) * 180) / Math.PI;
      const place = `translate(${sx(b1)} ${sy(b2)}) rotate(${degrees})`;
      part('contours').innerHTML = LEVELS.slice().reverse().map(level =>
        `<ellipse rx="${radius(level, fit.eigen[0])}" ry="${radius(level, fit.eigen[1])}" transform="${place}"/>`).join('');
      part('spread-axes').innerHTML = axes ? fit.eigen.map((eigenvalue, i) => {
        const r = radius(AXIS_LEVEL, eigenvalue);
        return `<line x1="${i ? 0 : -r}" y1="${i ? -r : 0}" x2="${i ? 0 : r}" y2="${i ? r : 0}" stroke="${COLORS[i]}" transform="${place}"/>`;
      }).join('') : '';
      part('best').setAttribute('cx', String(sx(b1)));
      part('best').setAttribute('cy', String(sy(b2)));
    },
    /** @param {number} b1 @param {number} b2 */
    setHandle(b1, b2) {
      chosen = [b1, b2];
      if (!handle) return;
      handle.setAttribute('cx', String(sx(b1)));
      handle.setAttribute('cy', String(sy(b2)));
      handle.setAttribute('aria-valuetext', `b₁ ${b1.toFixed(2)}, b₂ ${b2.toFixed(2)}`);
    },
    /** Best fits of many classes: dots, or each class's whole valley when it is flat. @param {import('./model.mjs').Fit[]} fits */
    setRepeats(fits) {
      part('truth').toggleAttribute('hidden', !fits.length);
      part('repeats').innerHTML = '';
      part('valleys').innerHTML = '';
      if (fits[0]?.flat) {
        part('valleys').innerHTML = fits.map(({ best, axes }) => {
          const [u, v] = axes[1];
          return `<line x1="${sx(best[0] - 9 * u)}" y1="${sy(best[1] - 9 * v)}" x2="${sx(best[0] + 9 * u)}" y2="${sy(best[1] + 9 * v)}"/>`;
        }).join('');
      } else {
        part('repeats').innerHTML = fits.map(({ best }) => `<circle cx="${sx(best[0])}" cy="${sy(best[1])}" r="2"/>`).join('');
      }
    },
  };
}
