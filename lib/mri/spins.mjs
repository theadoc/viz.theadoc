// A slice as 16 × 16 spinning arrows, for the vizzes about how gradients
// turn spins and what the coil hears. A twist (k) turns each arrow by an angle
// that grows across the slice.
import { fitCanvas, phantom } from './index.mjs';

/** Arrows per side. */
export const N = 16;
export const H = N / 2;
const TAU = 2 * Math.PI;

/** @typedef {{ x: number, y: number }} Twist */

/** Tissue per arrow: a 64-pixel phantom averaged in 4 × 4 blocks. */
export const tissue = (() => {
  const fine = phantom(64);
  const out = new Float64Array(N * N);
  for (let i = 0; i < 64 * 64; i++) out[Math.floor(i / 64 / 4) * N + Math.floor((i % 64) / 4)] += fine[i] / 16;
  return out;
})();
export const TOTAL = tissue.reduce((a, b) => a + b, 0);
export const MOST = Math.max(...tissue);

/** The angle arrow `i` has turned to under twist `t`, counterclockwise. @param {Twist} t @param {number} i */
export const angle = (t, i) => -TAU * (t.x * (i % N) + t.y * Math.floor(i / N)) / N;

/** What the coil picks up: every arrow added up. @param {Twist} t */
export function sum(t) {
  let re = 0, im = 0;
  for (let i = 0; i < N * N; i++) {
    const a = angle(t, i);
    re += tissue[i] * Math.cos(a);
    im += tissue[i] * Math.sin(a);
  }
  return { re, im };
}

/** @param {number} a */
export const hue = a => `hsl(${((a / TAU) * 360 % 360 + 360) % 360} 70% 42%)`;

/** @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} length @param {number} a @param {number} width */
export function arrow(ctx, x, y, length, a, width) {
  const ex = x + length * Math.cos(a), ey = y - length * Math.sin(a);
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(ex, ey);
  ctx.stroke();
  const head = Math.min(length * 0.45, width * 3.2);
  if (head < 1.5) return;
  ctx.beginPath();
  ctx.moveTo(ex, ey);
  ctx.lineTo(ex - head * Math.cos(a - 0.5), ey + head * Math.sin(a - 0.5));
  ctx.lineTo(ex - head * Math.cos(a + 0.5), ey + head * Math.sin(a + 0.5));
  ctx.closePath();
  ctx.fill();
}

/**
 * The slice: grey for tissue, one arrow per patch, and optionally the twist
 * as light and dark bands.
 * @param {HTMLCanvasElement} canvas @param {Twist} k @param {{ stripes?: boolean }} [options]
 */
export function drawSpins(canvas, k, { stripes = true } = {}) {
  const { ctx, width } = fitCanvas(canvas);
  const s = width / N;
  ctx.clearRect(0, 0, width, width);
  for (let i = 0; i < N * N; i++) {
    const g = Math.round(255 - 70 * tissue[i] / MOST);
    ctx.fillStyle = `rgb(${g} ${g} ${Math.min(255, g + 8)})`;
    ctx.fillRect((i % N) * s, Math.floor(i / N) * s, s + 0.5, s + 0.5);
  }
  if (stripes && (k.x || k.y)) {
    const step = 3;
    for (let py = 0; py < width; py += step) {
      for (let px = 0; px < width; px += step) {
        const c = Math.cos(-TAU * (k.x * (px / s - 0.5) + k.y * (py / s - 0.5)) / N);
        ctx.fillStyle = c > 0 ? `rgba(231 111 38 / ${0.2 * c})` : `rgba(44 90 200 / ${-0.2 * c})`;
        ctx.fillRect(px, py, step, step);
      }
    }
  }
  for (let i = 0; i < N * N; i++) {
    const cx = ((i % N) + 0.5) * s, cy = (Math.floor(i / N) + 0.5) * s;
    const a = angle(k, i), share = tissue[i] / MOST;
    ctx.strokeStyle = ctx.fillStyle = hue(a);
    arrow(ctx, cx - 0.42 * s * Math.cos(a) * share, cy + 0.42 * s * Math.sin(a) * share, 0.84 * s * share, a, Math.max(1.2, s / 14));
  }
}

/**
 * The coil: every arrow added tip to tail, and the sum. A chain that curls up
 * is zoomed in; returns the zoom.
 * @param {HTMLCanvasElement} canvas @param {Twist} k
 */
export function drawCoil(canvas, k) {
  const { ctx, width, height } = fitCanvas(canvas);
  ctx.clearRect(0, 0, width, height);
  const ox = width / 2, oy = height / 2;
  /** @type {number[][]} */
  const chain = [[0, 0, 0]];
  let x = 0, y = 0, reach = 0;
  for (let i = 0; i < N * N; i++) {
    if (tissue[i] < 1e-3) continue;
    const a = angle(k, i);
    x += tissue[i] * Math.cos(a);
    y += tissue[i] * Math.sin(a);
    chain.push([x, y, a]);
    reach = Math.max(reach, Math.abs(x) / (width / 2), Math.abs(y) / (height / 2));
  }
  const base = 0.46 * Math.min(width, height) / TOTAL;
  const zoom = Math.max(1, Math.min(40, 0.9 / (reach * base)));
  const scale = base * zoom;
  ctx.strokeStyle = '#d5dad0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, oy); ctx.lineTo(width, oy); ctx.moveTo(ox, 0); ctx.lineTo(ox, height);
  ctx.stroke();
  ctx.lineWidth = 1.4;
  for (let j = 1; j < chain.length; j++) {
    ctx.strokeStyle = hue(chain[j][2]);
    ctx.beginPath();
    ctx.moveTo(ox + scale * chain[j - 1][0], oy - scale * chain[j - 1][1]);
    ctx.lineTo(ox + scale * chain[j][0], oy - scale * chain[j][1]);
    ctx.stroke();
  }
  ctx.strokeStyle = ctx.fillStyle = '#22271f';
  arrow(ctx, ox, oy, scale * Math.hypot(x, y), Math.atan2(y, x), 3);
  ctx.beginPath();
  ctx.arc(ox, oy, 3.5, 0, TAU);
  ctx.fill();
  return zoom;
}
