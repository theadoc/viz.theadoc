import { Box3, Vector3 } from 'three';
import { viz } from 'viz';

const canvas = /** @type {HTMLCanvasElement} */ (document.querySelector('canvas'));
const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
const play = /** @type {HTMLButtonElement} */ (document.getElementById('play'));
const motion = /** @type {HTMLElement} */ (document.getElementById('motion'));

// The field points up (+Z); the particle starts in the X–Z plane at `angle` to it.
const field = new Vector3(0, 0, 1);
let parallel = new Vector3(), transverse = new Vector3(), bend = new Vector3();
let charge = 1, duration = 1, time = 0;
/** @type {Vector3[]} */
let path = [];
const center = new Vector3();
let scale = 1, width = 0, height = 0;
let yaw = .36, pitch = -.55;
let playing = false;

// With |q|B/m = 1, the perpendicular velocity rotates one radian per time unit.
/** @param {number} t */
const position = t => parallel.clone().multiplyScalar(t)
  .addScaledVector(transverse, Math.sin(t)).addScaledVector(bend, 1 - Math.cos(t));

/** @param {import('../../app/params.ts').Values} values */
function configure(values) {
  const angle = Number(values.angle) * Math.PI / 180;
  charge = values.charge === 'negative' ? -1 : 1;
  const launch = new Vector3(Math.sin(angle), 0, Math.cos(angle));
  parallel = field.clone().multiplyScalar(launch.dot(field));
  transverse = launch.clone().sub(parallel);
  bend = transverse.clone().cross(field).multiplyScalar(charge);
  const straight = transverse.lengthSq() < 1e-10;
  const circle = parallel.lengthSq() < 1e-10;
  duration = straight ? 4 : circle ? 2 * Math.PI : Math.min(3.6 * Math.PI, 4 / parallel.length());
  path = Array.from({ length: 241 }, (_, i) => position(duration * i / 240));
  new Box3().setFromPoints(path).getCenter(center);
  motion.textContent = straight ? 'straight line' : circle ? 'circle' : 'helix';
  time = 0;
  draw();
}

/** @param {Vector3} v @returns {[number, number]} */
function project(v) {
  const horizontal = Math.cos(yaw) * v.x - Math.sin(yaw) * v.y;
  const depth = Math.sin(yaw) * v.x + Math.cos(yaw) * v.y;
  return [width / 2 + scale * horizontal, height / 2 + 6 - scale * (Math.cos(pitch) * v.z - Math.sin(pitch) * depth)];
}
/** @param {number[][]} points @param {string} color @param {number} weight */
function line(points, color, weight) {
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.strokeStyle = color;
  ctx.lineWidth = weight;
  ctx.stroke();
}
/** @param {Vector3} start @param {Vector3} delta @param {string} color @param {number} weight @param {number} head */
function arrow(start, delta, color, weight, head) {
  const a = project(start), b = project(start.clone().add(delta));
  const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy);
  if (length < 1) return;
  const ux = dx / length, uy = dy / length, h = Math.min(head, length * .45);
  line([a, b], color, weight);
  line([[b[0] - h * ux - h * .5 * uy, b[1] - h * uy + h * .5 * ux], b, [b[0] - h * ux + h * .5 * uy, b[1] - h * uy - h * .5 * ux]], color, weight);
}

function draw() {
  if (!width || !path.length) return;
  ctx.clearRect(0, 0, width, height);
  scale = Math.min(width * .82, Math.max(80, height - 50)) / 5.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const lateral = new Vector3(1, 0, 0), across = new Vector3(0, 1, 0);
  for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) {
    const base = lateral.clone().multiplyScalar(i * 1.35).addScaledVector(across, j * 1.35);
    for (const k of [-1.9, -.6, .7]) arrow(base.clone().addScaledVector(field, k), field.clone().multiplyScalar(1.05), '#487784', 1.25, 5);
  }
  const route = path.map(p => project(p.clone().sub(center)));
  line(route, '#91b6ab', 1.8);
  const particle = position(time).sub(center), point = project(particle);
  line([...route.slice(0, Math.floor(time / duration * 240) + 1), point], '#c0f7df', 3);
  const velocity = parallel.clone().addScaledVector(transverse, Math.cos(time)).addScaledVector(bend, Math.sin(time));
  const force = velocity.clone().cross(field).multiplyScalar(charge);
  arrow(particle, velocity.multiplyScalar(.82), '#ffc96a', 3, 8);
  arrow(particle, force.multiplyScalar(.82), '#ff91a4', 3, 8);
  ctx.fillStyle = '#d9ffec';
  ctx.beginPath(); ctx.arc(point[0], point[1], 8, 0, 2 * Math.PI); ctx.fill();
  ctx.fillStyle = '#173c37';
  ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(charge > 0 ? '+' : '−', point[0], point[1]);
}

/** @param {number} dx @param {number} dy */
function orbit(dx, dy) {
  yaw += dx;
  pitch = Math.max(-1.54, Math.min(1.54, pitch + dy));
  draw();
}
/** @type {{ id: number, x: number, y: number } | undefined} */
let drag;
canvas.addEventListener('pointerdown', e => {
  if (drag || e.button !== 0) return;
  canvas.setPointerCapture(e.pointerId);
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
});
canvas.addEventListener('pointermove', e => {
  if (drag?.id !== e.pointerId) return;
  orbit((drag.x - e.clientX) * .009, (drag.y - e.clientY) * .009);
  drag.x = e.clientX; drag.y = e.clientY;
});
canvas.addEventListener('lostpointercapture', () => { drag = undefined; });
canvas.addEventListener('keydown', e => {
  /** @type {Record<string, number[]>} */
  const turns = { ArrowLeft: [-.12, 0], ArrowRight: [.12, 0], ArrowUp: [0, .12], ArrowDown: [0, -.12] };
  if (!turns[e.key]) return;
  e.preventDefault();
  orbit(turns[e.key][0], turns[e.key][1]);
});

new ResizeObserver(() => {
  width = canvas.clientWidth; height = canvas.clientHeight;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  draw();
}).observe(canvas);

// Still until touched: the particle moves only once the learner presses play.
let previous = 0;
/** @param {number} now */
function animate(now) {
  if (!playing) return;
  if (previous) time = (time + Math.min(now - previous, 80) * .0015) % duration;
  previous = now;
  draw();
  requestAnimationFrame(animate);
}
play.addEventListener('click', () => {
  playing = !playing;
  play.textContent = playing ? '❚❚' : '▶';
  play.setAttribute('aria-label', playing ? 'Pause' : 'Play');
  previous = 0;
  if (playing) requestAnimationFrame(animate);
});

viz.subscribe(configure);
