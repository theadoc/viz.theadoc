// Trusted start of every viz frame. It runs before the viz, reads the declared
// parameters, and talks to the host. A viz imports `viz` from here (or reads the
// global `viz`). See doc/frame.md.
import { apply, defaults, fromQuery, same } from '../app/params.ts';

/** @typedef {import('../app/params.ts').Values} Values */

const spec = /** @type {{ id: string, params: import('../app/params.ts').Params }} */ (
  JSON.parse(document.getElementById('viz-spec')?.textContent ?? '{"id":"","params":{}}'));
const hosted = window.parent !== window;
/** Messages go to whichever page embeds the frame. They carry no secrets. */
const send = (/** @type {string} */ type, data = {}) => {
  if (hosted) window.parent.postMessage({ type, ...data }, '*');
};

/** @type {Values} */
let values = location.hash.length > 1 ? fromQuery(spec.params, location.hash.slice(1)) : defaults(spec.params);
/** @type {Set<(values: Values) => void>} */
const listeners = new Set();

/** @param {Values} next */
function update(next) {
  if (same(next, values)) return;
  values = next;
  for (const listener of listeners) listener(values);
}

// Hold animation frames while the host shows the frame off screen, so a viz that
// animates after a touch costs nothing out of sight.
let visible = true;
const realFrame = window.requestAnimationFrame.bind(window);
const realCancel = window.cancelAnimationFrame.bind(window);
/** @type {Map<number, FrameRequestCallback>} */
const held = new Map();
let heldId = -1;
window.requestAnimationFrame = callback => {
  if (visible) return realFrame(callback);
  held.set(heldId, callback);
  return heldId--;
};
window.cancelAnimationFrame = id => {
  if (id < 0) held.delete(id);
  else realCancel(id);
};

window.addEventListener('message', event => {
  if (event.source !== window.parent) return;
  const message = event.data;
  if (message?.type === 'viz:state' && message.values && typeof message.values === 'object') {
    update(apply(spec.params, defaults(spec.params), message.values));
  } else if (message?.type === 'viz:visible') {
    visible = message.visible !== false;
    if (visible) {
      const callbacks = [...held.values()];
      held.clear();
      for (const callback of callbacks) realFrame(callback);
    }
  }
});

let failed = false;
/** @param {unknown} reason */
function fail(reason) {
  if (failed) return;
  failed = true;
  const message = String(reason instanceof Error ? reason.message : reason).slice(0, 500);
  send('viz:failed', { message });
  const notice = document.createElement('p');
  notice.className = 'viz-failed';
  notice.textContent = 'This visualization stopped working.';
  document.body.append(notice);
}
window.addEventListener('error', event => fail(event.error ?? event.message));
window.addEventListener('unhandledrejection', event => fail(event.reason));

export const viz = Object.freeze({
  /** The declared parameters, as in viz.yml. */
  params: spec.params,
  /** The current values of the declared parameters. */
  get values() { return values; },
  /**
   * Calls `listener` with the current values at once, then after every change.
   * @param {(values: Values) => void} listener
   * @returns {() => void} unsubscribes
   */
  subscribe(listener) {
    listeners.add(listener);
    listener(values);
    return () => listeners.delete(listener);
  },
  /**
   * Changes declared parameters from inside the viz, for example while dragging.
   * Invalid values are snapped or dropped. The host stores the change and echoes it.
   * @param {Record<string, unknown>} patch
   */
  set(patch) {
    update(apply(spec.params, values, patch));
    send('viz:set', { values: patch });
  },
});
Object.defineProperty(window, 'viz', { value: viz });

// Tell the host once the viz has run its first, synchronous part.
queueMicrotask(() => setTimeout(() => send('viz:ready'), 0));
