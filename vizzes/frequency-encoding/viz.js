import { viz } from 'viz';
import { fft, fitCanvas } from '../../lib/mri/index.mjs';

/** @typedef {{ x: number, h: number }} Patch */

/** Pitch in the middle, and how far the gradient at full strength moves the ends of the line. */
const F0 = 600;
const SPAN = 400;
/** The plots show positions from −XR to XR, so the ends of the line have some room. */
const XR = 1.12;
const COLORS = ['#d9480f', '#1c7ed6', '#2b8a3e', '#ae3ec9', '#e67700', '#0b7285'];
const PAD = 28;
/** Sampling for the spectrum: 4096 samples a second for a quarter second. */
const RATE = 4096, LENGTH = 1024;

const tissueCanvas = /** @type {HTMLCanvasElement} */ (document.querySelector('#tissue'));
const signalCanvas = /** @type {HTMLCanvasElement} */ (document.querySelector('#signal'));
const spectrumCanvas = /** @type {HTMLCanvasElement} */ (document.querySelector('#spectrum'));
const listen = /** @type {HTMLButtonElement} */ (document.querySelector('#listen'));

/** @type {Patch[]} */
const patches = [{ x: -0.7, h: 0.55 }, { x: -0.15, h: 0.9 }, { x: 0.3, h: 0.4 }, { x: 0.75, h: 0.7 }];
let selected = 1;

/** @param {number} x */
const pitch = x => F0 + SPAN * Number(viz.values.gradient) * x;

/** @param {number} width @param {number} x position on the line */
const sx = (width, x) => PAD + (x + XR) / (2 * XR) * (width - 2 * PAD);

/** @param {number} t seconds */
function signalAt(t) {
  let s = 0;
  for (const p of patches) s += p.h * Math.cos(2 * Math.PI * pitch(p.x) * t);
  return s;
}

/** Hann-windowed magnitude spectrum, scaled so a patch of height h makes a peak of about h. */
function spectrum() {
  const re = new Float64Array(LENGTH), im = new Float64Array(LENGTH);
  for (let i = 0; i < LENGTH; i++) re[i] = signalAt(i / RATE) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / LENGTH));
  fft(re, im);
  return Float64Array.from({ length: LENGTH / 2 }, (_, k) => Math.hypot(re[k], im[k]) / (LENGTH / 4));
}

// ---- drawing -------------------------------------------------------------

/** @param {CanvasRenderingContext2D} ctx @param {string} text @param {number} x @param {number} y @param {CanvasTextAlign} [align] */
function label(ctx, text, x, y, align = 'center') {
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
}

function drawTissue() {
  const { ctx, width, height } = fitCanvas(tissueCanvas);
  ctx.clearRect(0, 0, width, height);
  const base = height - 26, top = 22;
  ctx.strokeStyle = '#3b4a63';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sx(width, -1), base); ctx.lineTo(sx(width, 1), base);
  ctx.stroke();
  ctx.font = '500 12px system-ui, sans-serif';
  ctx.fillStyle = '#52606d';
  for (const x of [-1, -0.5, 0, 0.5, 1]) {
    ctx.beginPath(); ctx.moveTo(sx(width, x), base); ctx.lineTo(sx(width, x), base + 5); ctx.stroke();
    label(ctx, `${Math.round(pitch(x))} Hz`, sx(width, x), base + 18);
  }
  patches.forEach((p, i) => {
    const x = sx(width, p.x), h = p.h * (base - top);
    ctx.fillStyle = COLORS[i % COLORS.length];
    ctx.globalAlpha = i === selected ? 1 : 0.82;
    ctx.beginPath();
    ctx.roundRect(x - 9, base - h, 18, h, [5, 5, 0, 0]);
    ctx.fill();
    ctx.globalAlpha = 1;
    if (i === selected && document.activeElement === tissueCanvas) {
      ctx.strokeStyle = '#a04c00'; ctx.lineWidth = 2.5;
      ctx.strokeRect(x - 12, base - h - 3, 24, h + 3);
    }
    ctx.fillStyle = '#1f2933';
    ctx.font = '600 12px system-ui, sans-serif';
    label(ctx, `${Math.round(pitch(p.x))} Hz`, x, base - h - 8);
  });
}

function drawSignal() {
  const { ctx, width, height } = fitCanvas(signalCanvas);
  ctx.clearRect(0, 0, width, height);
  const total = patches.reduce((a, p) => a + p.h, 0) || 1;
  const mid = height / 2, amp = (height / 2 - 8) / total;
  ctx.strokeStyle = '#c9d3e6';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(PAD, mid); ctx.lineTo(width - PAD, mid); ctx.stroke();
  ctx.strokeStyle = '#17253c';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  const steps = Math.round(width * 2);
  for (let i = 0; i <= steps; i++) {
    const t = 0.06 * i / steps;
    const x = PAD + (width - 2 * PAD) * i / steps, y = mid - amp * signalAt(t);
    if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
  }
  ctx.stroke();
}

function drawSpectrum() {
  const { ctx, width, height } = fitCanvas(spectrumCanvas);
  ctx.clearRect(0, 0, width, height);
  const power = spectrum();
  const base = height - 26, top = 12;
  const peak = Math.max(1, ...power);
  /** @param {number} f */
  const fx = f => sx(width, (f - F0) / SPAN);
  ctx.strokeStyle = '#3b4a63';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(fx(F0 - SPAN), base); ctx.lineTo(fx(F0 + SPAN), base); ctx.stroke();
  ctx.font = '500 12px system-ui, sans-serif';
  ctx.fillStyle = '#52606d';
  for (const f of [F0 - SPAN, F0 - SPAN / 2, F0, F0 + SPAN / 2, F0 + SPAN]) label(ctx, `${f} Hz`, fx(f), base + 18);
  ctx.save();
  ctx.beginPath();
  ctx.rect(PAD - 6, 0, width - 2 * PAD + 12, height);
  ctx.clip();
  ctx.fillStyle = '#c5cfe6';
  ctx.strokeStyle = '#17253c';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(fx(0), base);
  for (let k = 0; k < power.length; k++) ctx.lineTo(fx(k * RATE / LENGTH), base - (base - top) * power[k] / peak);
  ctx.lineTo(fx(RATE / 2), base);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  patches.forEach((p, i) => {
    ctx.fillStyle = COLORS[i % COLORS.length];
    ctx.beginPath();
    ctx.arc(fx(pitch(p.x)), base, 5, 0, 2 * Math.PI);
    ctx.fill();
  });
}

function draw() {
  drawTissue();
  drawSignal();
  drawSpectrum();
}

// ---- interaction ---------------------------------------------------------

/** @param {PointerEvent} event */
function toPatch(event) {
  const rect = tissueCanvas.getBoundingClientRect();
  const width = rect.width, base = rect.height - 26, top = 22;
  const x = ((event.clientX - rect.left - PAD) / (width - 2 * PAD)) * 2 * XR - XR;
  const h = (base - (event.clientY - rect.top)) / (base - top);
  return { x: Math.max(-1, Math.min(1, x)), h: Math.max(0.08, Math.min(1, h)) };
}

let dragging = false;
tissueCanvas.addEventListener('pointerdown', event => {
  if (event.button !== 0 || !patches.length) return;
  event.preventDefault();
  const { x } = toPatch(event);
  let best = 0;
  patches.forEach((p, i) => { if (Math.abs(p.x - x) < Math.abs(patches[best].x - x)) best = i; });
  selected = best;
  dragging = true;
  tissueCanvas.setPointerCapture(event.pointerId);
  patches[selected] = toPatch(event);
  draw();
});
tissueCanvas.addEventListener('pointermove', event => {
  if (!dragging) return;
  patches[selected] = toPatch(event);
  draw();
});
tissueCanvas.addEventListener('lostpointercapture', () => {
  if (!dragging) return;
  dragging = false;
});

tissueCanvas.tabIndex = 0;
tissueCanvas.setAttribute('aria-label', 'Patches of tissue along a line. Tab here, then use Page Up and Page Down to choose a patch, Left and Right to move it, Up and Down to change its height.');
tissueCanvas.addEventListener('focus', drawTissue);
tissueCanvas.addEventListener('blur', drawTissue);
tissueCanvas.addEventListener('keydown', event => {
  const p = patches[selected];
  if (!p) return;
  const moves = /** @type {Partial<Record<string, () => void>>} */ ({
    ArrowLeft: () => { p.x = Math.max(-1, p.x - 0.05); },
    ArrowRight: () => { p.x = Math.min(1, p.x + 0.05); },
    ArrowUp: () => { p.h = Math.min(1, p.h + 0.05); },
    ArrowDown: () => { p.h = Math.max(0.08, p.h - 0.05); },
    PageUp: () => { selected = (selected + 1) % patches.length; },
    PageDown: () => { selected = (selected + patches.length - 1) % patches.length; },
  });
  const move = moves[event.key];
  if (!move) return;
  event.preventDefault();
  move();
  draw();
});

/** @type {AudioContext | undefined} */
let audio;
/** @type {AudioBufferSourceNode | undefined} */
let playing;
listen.addEventListener('click', () => {
  audio ??= new AudioContext();
  playing?.stop();
  const seconds = 1.6;
  const buffer = audio.createBuffer(1, Math.round(audio.sampleRate * seconds), audio.sampleRate);
  const data = buffer.getChannelData(0);
  const total = patches.reduce((a, p) => a + p.h, 0) || 1;
  for (let i = 0; i < data.length; i++) {
    const t = i / audio.sampleRate;
    const fade = Math.min(1, t / 0.03, (seconds - t) / 0.08);
    data[i] = 0.3 * fade * signalAt(t) / total;
  }
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.connect(audio.destination);
  source.start();
  playing = source;
});

new ResizeObserver(() => draw()).observe(tissueCanvas);
viz.subscribe(() => draw());
