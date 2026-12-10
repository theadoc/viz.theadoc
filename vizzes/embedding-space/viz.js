import { viz } from 'viz';

// A hand-made 2D picture of an embedding. Real models use thousands of
// dimensions learned from text; here groups of related words sit together,
// and some relations are the same step everywhere: man → woman is the step
// king → queen, and a capital → its country is one step too.
/** @type {Record<string, [number, number]>} */
const points = {
  cat: [1.5, 7.5], kitten: [1.0, 7.0], dog: [2.2, 8.0], puppy: [1.8, 8.6], horse: [2.8, 7.2], mouse: [0.8, 8.2],
  pizza: [7.5, 8.2], pasta: [8.2, 7.6], bread: [7.0, 7.4], cheese: [8.0, 8.8], soup: [8.8, 8.2],
  man: [1.8, 2.2], woman: [3.2, 2.2], king: [1.8, 3.6], queen: [3.2, 3.6], boy: [1.8, 0.8], girl: [3.2, 0.8],
  Paris: [8.6, 3.4], France: [7.2, 4.0], Rome: [8.6, 2.2], Italy: [7.2, 2.8], Berlin: [8.6, 1.0], Germany: [7.2, 1.6],
  run: [4.8, 5.4], walk: [5.3, 5.9], jump: [4.4, 6.0], swim: [5.6, 5.2],
};
/** @type {Record<string, [string, string][]>} */
const steps = {
  none: [],
  gender: [['man', 'woman'], ['king', 'queen'], ['boy', 'girl']],
  capital: [['Paris', 'France'], ['Rome', 'Italy'], ['Berlin', 'Germany']],
};
const canvas = /** @type {HTMLCanvasElement} */ (document.querySelector('#space'));
const context = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
const nearestOut = /** @type {HTMLOutputElement} */ (document.querySelector('#nearest'));
const style = getComputedStyle(document.body);
const colour = (/** @type {string} */ name, /** @type {string} */ fallback) => style.getPropertyValue(name).trim() || fallback;
/** A word clicked in the picture, until the form chooses one. @type {string | undefined} */
let clicked;
/** @type {(point: [number, number]) => [number, number]} */
let toPixel = point => point;

const distance = (/** @type {string} */ a, /** @type {string} */ b) => Math.hypot(points[a][0] - points[b][0], points[a][1] - points[b][1]);

function draw() {
  const word = clicked ?? String(viz.values.word);
  const near = Object.keys(points).filter(w => w !== word).sort((a, b) => distance(word, a) - distance(word, b)).slice(0, 3);
  nearestOut.value = near.join(', ');
  const ratio = devicePixelRatio, width = canvas.clientWidth, height = canvas.clientHeight;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  const scale = Math.min((width - 40) / 10, (height - 30) / 9.4);
  const left = (width - 10 * scale) / 2, top = (height - 9.4 * scale) / 2;
  toPixel = ([x, y]) => [left + x * scale, top + (9.2 - y) * scale];

  context.lineWidth = 1.5;
  context.strokeStyle = colour('--warm', '#c05621');
  for (const other of near) {
    context.beginPath();
    context.moveTo(...toPixel(points[word]));
    context.lineTo(...toPixel(points[other]));
    context.stroke();
  }
  context.strokeStyle = colour('--cool', '#2b6cb0');
  context.fillStyle = colour('--cool', '#2b6cb0');
  context.lineWidth = 2;
  for (const [from, to] of steps[String(viz.values.offsets)]) {
    const [x1, y1] = toPixel(points[from]), [x2, y2] = toPixel(points[to]);
    const angle = Math.atan2(y2 - y1, x2 - x1), back = 6;
    const [ex, ey] = [x2 - Math.cos(angle) * back, y2 - Math.sin(angle) * back];
    context.beginPath(); context.moveTo(x1, y1); context.lineTo(ex, ey); context.stroke();
    context.beginPath();
    context.moveTo(ex, ey);
    context.lineTo(ex - 9 * Math.cos(angle - 0.4), ey - 9 * Math.sin(angle - 0.4));
    context.lineTo(ex - 9 * Math.cos(angle + 0.4), ey - 9 * Math.sin(angle + 0.4));
    context.fill();
  }
  for (const [name, point] of Object.entries(points)) {
    const [x, y] = toPixel(point), on = name === word, close = near.includes(name);
    context.fillStyle = on ? colour('--warm', '#c05621') : close ? colour('--ink', '#222') : colour('--muted', '#888');
    context.beginPath(); context.arc(x, y, on ? 5 : 3.5, 0, 2 * Math.PI); context.fill();
    context.font = `${on ? '600 ' : ''}${Math.round(Math.max(11, scale * 0.3))}px system-ui, sans-serif`;
    context.fillText(name, x + 7, y - 5);
  }
}

canvas.addEventListener('click', event => {
  const box = canvas.getBoundingClientRect();
  const [x, y] = [event.clientX - box.left, event.clientY - box.top];
  const hit = Object.keys(points).find(name => {
    const [px, py] = toPixel(points[name]);
    return Math.hypot(px - x, py - y) < 14;
  });
  if (hit) { clicked = hit; draw(); }
});
new ResizeObserver(draw).observe(canvas);
viz.subscribe(() => { clicked = undefined; draw(); });
