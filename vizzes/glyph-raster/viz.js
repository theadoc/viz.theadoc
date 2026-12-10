import { viz } from 'viz';

// Each letter is closed contours of quadratic Bézier curves on a 100 × 100 em
// square: [x, y] points alternating on-curve and control, the way TrueType
// stores them. Pixels are shaded by how much of each the shape covers
// (4 × 4 samples, even-odd rule), or filled when their centre is inside.

/** @typedef {[number, number]} Point */
/** @type {Record<string, Point[][]>} on, control, on, control, … closing on the first */
const letters = {
  o: [ring(50, 52, 34, 38), ring(50, 52, 20, 25)],
  D: [
    [[18, 12], [18, 52], [18, 92], [40, 92], [44, 92], [86, 92], [86, 52], [86, 12], [44, 12], [40, 12]],
    [[32, 25], [32, 52], [32, 79], [40, 79], [44, 79], [71, 79], [71, 52], [71, 25], [44, 25], [40, 25]],
  ],
  C: [[
    [84, 30], [72, 10], [50, 10], [16, 10], [16, 52], [16, 94], [50, 94], [72, 94], [84, 74], [79, 71],
    [72, 68], [64, 80], [50, 80], [30, 80], [30, 52], [30, 24], [50, 24], [64, 24], [72, 36], [79, 33],
  ]],
};

/** An ellipse from four quadratic arcs. @returns {Point[]} */
function ring(/** @type {number} */ cx, /** @type {number} */ cy, /** @type {number} */ rx, /** @type {number} */ ry) {
  return [[cx + rx, cy], [cx + rx, cy + ry], [cx, cy + ry], [cx - rx, cy + ry], [cx - rx, cy], [cx - rx, cy - ry], [cx, cy - ry], [cx + rx, cy - ry]];
}

/** The learner's dragged copies of the letters. */
const shapes = structuredClone(letters);

/** A contour flattened to a polygon. @param {Point[]} contour */
function flatten(contour) {
  /** @type {Point[]} */
  const out = [];
  for (let i = 0; i < contour.length; i += 2) {
    const [a, c, b] = [contour[i], contour[(i + 1) % contour.length], contour[(i + 2) % contour.length]];
    for (let s = 0; s < 12; s++) {
      const t = s / 12, u = 1 - t;
      out.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]);
    }
  }
  return out;
}

/** Even-odd: inside when a ray crosses the outline an odd number of times. @param {Point[][]} polygons */
function inside(polygons, /** @type {number} */ x, /** @type {number} */ y) {
  let crossings = 0;
  for (const polygon of polygons) {
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const [xi, yi] = polygon[i], [xj, yj] = polygon[j];
      if ((yi > y) !== (yj > y) && x < xj + (y - yj) / (yi - yj) * (xi - xj)) crossings++;
    }
  }
  return crossings % 2 === 1;
}

const canvas = /** @type {HTMLCanvasElement} */ (document.querySelector('#glyph'));
const context = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
const size = /** @type {HTMLOutputElement} */ (document.querySelector('#size'));
let scale = 1, left = 0, top = 0;

function draw() {
  const contours = shapes[String(viz.values.glyph)];
  const n = Number(viz.values.pixels), smooth = Boolean(viz.values.smooth);
  size.value = `${n} × ${n}`;
  const ratio = devicePixelRatio, width = canvas.clientWidth, height = canvas.clientHeight;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  scale = Math.min(width, height) / 108;
  left = (width - 100 * scale) / 2;
  top = (height - 100 * scale) / 2;

  const polygons = contours.map(flatten);
  const cell = 100 / n, samples = smooth ? 4 : 1;
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      let hits = 0;
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          if (inside(polygons, (col + (sx + 0.5) / samples) * cell, (row + (sy + 0.5) / samples) * cell)) hits++;
        }
      }
      const shade = Math.round(255 * (1 - hits / samples ** 2));
      context.fillStyle = `rgb(${shade} ${shade} ${shade})`;
      context.fillRect(left + col * cell * scale, top + row * cell * scale, cell * scale + 0.5, cell * scale + 0.5);
    }
  }
  context.strokeStyle = 'rgba(128, 128, 128, 0.35)';
  context.lineWidth = 1;
  context.beginPath();
  for (let k = 0; k <= n; k++) {
    const at = k * cell * scale;
    context.moveTo(left + at, top); context.lineTo(left + at, top + 100 * scale);
    context.moveTo(left, top + at); context.lineTo(left + 100 * scale, top + at);
  }
  context.stroke();

  const accent = getComputedStyle(document.body).getPropertyValue('--warm') || '#c05621';
  const at = (/** @type {Point} */ [x, y]) => /** @type {Point} */ ([left + x * scale, top + y * scale]);
  context.strokeStyle = accent;
  context.lineWidth = 2;
  context.beginPath();
  for (const contour of contours) {
    context.moveTo(...at(contour[0]));
    for (let i = 0; i < contour.length; i += 2) context.quadraticCurveTo(...at(contour[i + 1]), ...at(contour[(i + 2) % contour.length]));
    context.closePath();
  }
  context.stroke();
  context.setLineDash([3, 3]);
  context.lineWidth = 1;
  context.beginPath();
  for (const contour of contours) {
    contour.forEach((point, i) => { if (i % 2) { context.moveTo(...at(contour[i - 1])); context.lineTo(...at(point)); context.lineTo(...at(contour[(i + 1) % contour.length])); } });
  }
  context.stroke();
  context.setLineDash([]);
  for (const contour of contours) {
    contour.forEach((point, i) => {
      context.beginPath();
      context.arc(...at(point), i % 2 ? 5 : 3, 0, 2 * Math.PI);
      context.fillStyle = i % 2 ? 'white' : accent;
      context.fill();
      if (i % 2) context.stroke();
    });
  }
}

/** @type {{ contour: number, index: number } | undefined} */
let drag;
const toGlyph = (/** @type {PointerEvent} */ event) => {
  const box = canvas.getBoundingClientRect();
  return [(event.clientX - box.left - left) / scale, (event.clientY - box.top - top) / scale];
};
canvas.addEventListener('pointerdown', event => {
  const [x, y] = toGlyph(event);
  const contours = shapes[String(viz.values.glyph)];
  let best = 12 / scale;
  contours.forEach((contour, c) => contour.forEach(([px, py], index) => {
    const d = Math.hypot(px - x, py - y);
    if (index % 2 && d < best) { best = d; drag = { contour: c, index }; }
  }));
  if (drag) canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', event => {
  if (!drag) return;
  const [x, y] = toGlyph(event);
  shapes[String(viz.values.glyph)][drag.contour][drag.index] = [Math.max(-4, Math.min(104, x)), Math.max(-4, Math.min(104, y))];
  draw();
});
canvas.addEventListener('pointerup', () => { drag = undefined; });

new ResizeObserver(draw).observe(canvas);
viz.subscribe(draw);
