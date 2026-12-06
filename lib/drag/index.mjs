/**
 * Lets the learner drag SVG handles up and down, or move them with the arrow
 * keys, in whole units from `min` to `max`.
 * @param {SVGSVGElement} plot
 * @param {ArrayLike<SVGGElement>} handles
 * @param {{ units: number, min?: number, max?: number, value: (index: number) => number, move: (index: number, value: number) => void }} options
 *   `units` is SVG pixels per unit; `move` receives the new whole value.
 */
export function verticalDrag(plot, handles, { units, min = 0, max = 10, value, move }) {
  /** @type {Partial<Record<string, number>>} */
  const steps = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 };
  /** @type {{ id: number, startY: number, value: number } | undefined} */
  let drag;
  const to = (/** @type {number} */ index, /** @type {number} */ next) => {
    const clamped = Math.max(min, Math.min(max, Math.round(next)));
    if (clamped !== value(index)) move(index, clamped);
  };
  /** @param {PointerEvent} event */
  const pointerY = (event) => {
    const matrix = plot.getScreenCTM();
    return matrix ? new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()).y : undefined;
  };
  Array.from(handles).forEach((handle, index) => {
    handle.addEventListener('pointerdown', (event) => {
      if (drag || event.button !== 0) return;
      const startY = pointerY(event);
      if (startY === undefined) return;
      handle.setPointerCapture(event.pointerId);
      drag = { id: event.pointerId, startY, value: value(index) };
    });
    handle.addEventListener('pointermove', (event) => {
      if (drag?.id !== event.pointerId) return;
      const y = pointerY(event);
      if (y !== undefined) to(index, drag.value + (drag.startY - y) / units);
    });
    handle.addEventListener('lostpointercapture', (event) => {
      if (drag?.id === event.pointerId) drag = undefined;
    });
    handle.addEventListener('keydown', (event) => {
      const next = event.key === 'Home' ? min : event.key === 'End' ? max : value(index) + (steps[event.key] ?? NaN);
      if (!Number.isFinite(next)) return;
      event.preventDefault();
      to(index, next);
    });
  });
}
