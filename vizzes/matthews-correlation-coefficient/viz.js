import { viz } from 'viz';

const keys = ['tp', 'fn', 'fp', 'tn'];
const el = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));

viz.subscribe(values => {
  const [tp, fn, fp, tn] = keys.map(key => Number(values[key]));
  const total = tp + fn + fp + tn;
  keys.forEach((key, index) => {
    const count = [tp, fn, fp, tn][index];
    el(key).textContent = String(count);
    const tint = /** @type {HTMLElement} */ (el(key).previousElementSibling);
    tint.style.height = `${total ? 100 * count / total : 0}%`;
  });
  const accuracy = total ? (tp + tn) / total : undefined;
  el('accuracy').textContent = accuracy === undefined ? '–' : `${(100 * accuracy).toFixed(0)}%`;
  el('accuracy-marker').hidden = accuracy === undefined;
  if (accuracy !== undefined) el('accuracy-marker').style.left = `${100 * accuracy}%`;
  // MCC is undefined when a whole row or column of the matrix is empty.
  const denominator = Math.sqrt((tp + fp) * (tp + fn) * (tn + fp) * (tn + fn));
  const mcc = denominator > 0 ? (tp * tn - fp * fn) / denominator : undefined;
  el('mcc').textContent = mcc === undefined ? 'undefined' : mcc.toFixed(2).replace('-', '−');
  el('mcc-marker').hidden = mcc === undefined;
  if (mcc !== undefined) el('mcc-marker').style.left = `${50 * (mcc + 1)}%`;
});

requestAnimationFrame(() => document.body.classList.add('drawn'));
