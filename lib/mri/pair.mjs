// Measured k-space beside the image it gives, for the MRI vizzes. The viz
// owns the markup: two canvases, each in a <figure>.
import { fitCanvas, paintGray, paintKSpace, reconstruct } from './index.mjs';

/** @typedef {(ctx: CanvasRenderingContext2D, unit: number) => void} Overlay */

/**
 * @param {HTMLCanvasElement} kCanvas
 * @param {HTMLCanvasElement} imageCanvas
 * @param {number} n points per side
 * @param {number} peak the k-space value painted brightest, usually the full scan's centre
 */
export function kspacePair(kCanvas, imageCanvas, n, peak) {
  const kOff = document.createElement('canvas');
  const imageOff = document.createElement('canvas');
  /** @type {Overlay | undefined} */
  let overlay;
  let painted = false;

  /** @param {HTMLCanvasElement} target @param {HTMLCanvasElement} source */
  function blit(target, source) {
    const { ctx, width, height } = fitCanvas(target);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(source, 0, 0, width, height);
    return { ctx, width };
  }

  function draw() {
    if (!painted) return;
    blit(imageCanvas, imageOff);
    const { ctx, width } = blit(kCanvas, kOff);
    const unit = width / n, c = n / 2 + 0.5;
    ctx.strokeStyle = '#ffffff40';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(c * unit, 0); ctx.lineTo(c * unit, width);
    ctx.moveTo(0, c * unit); ctx.lineTo(width, c * unit);
    ctx.stroke();
    overlay?.(ctx, unit);
  }

  /**
   * Paints k-space and reconstructs the image. Brightness `auto` keeps the full
   * scan's scale but shows a faint image brighter, `fixed` keeps the full scan's
   * scale, `peak` scales the brightest pixel to white. Returns the gain against
   * the full scan's scale.
   * @param {Float64Array} kre @param {Float64Array} kim
   * @param {{ mask?: Uint8Array, overlay?: Overlay, brightness?: 'auto' | 'fixed' | 'peak' }} [options]
   */
  function show(kre, kim, options = {}) {
    const { re, im } = reconstruct(kre, kim, n);
    const magnitude = new Float64Array(n * n);
    let top = 0;
    for (let i = 0; i < n * n; i++) { magnitude[i] = Math.hypot(re[i], im[i]); top = Math.max(top, magnitude[i]); }
    const brightness = options.brightness ?? 'auto';
    const hi = brightness === 'peak' || (brightness === 'auto' && top < 0.6) ? Math.max(top, 1e-6) : 1;
    paintGray(imageOff, magnitude, n, 0, hi);
    paintKSpace(kOff, kre, kim, n, { mask: options.mask, range: 4.5, peak });
    overlay = options.overlay;
    painted = true;
    draw();
    return { gain: 1 / hi, magnitude };
  }

  /**
   * The k-space point under a pointer, in array coordinates.
   * @param {PointerEvent} event
   */
  function pointAt(event) {
    const rect = kCanvas.getBoundingClientRect();
    const x = Math.floor(((event.clientX - rect.left) / rect.width) * n);
    const y = Math.floor(((event.clientY - rect.top) / rect.height) * n);
    return { x: Math.max(0, Math.min(n - 1, x)), y: Math.max(0, Math.min(n - 1, y)) };
  }

  new ResizeObserver(draw).observe(kCanvas);
  return { show, pointAt };
}

