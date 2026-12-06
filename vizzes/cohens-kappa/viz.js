import { viz } from 'viz';

const keys = ['yy', 'yn', 'ny', 'nn'];
const el = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const percent = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 0 });

/** @param {string} id @param {number[]} shares both yes and both no, as shares of all items */
function agreement(id, shares) {
  el(id).textContent = shares.length ? percent.format(shares[0] + shares[1]) : '–';
  el(`${id}-bar`).querySelectorAll('span').forEach((segment, index) => {
    /** @type {HTMLElement} */ (segment).style.width = `${(shares[index] ?? 0) * 100}%`;
  });
}

viz.subscribe(values => {
  const counts = keys.map(key => Number(values[key]));
  const [yy, yn, ny, nn] = counts;
  const total = yy + yn + ny + nn;
  keys.forEach((key, index) => {
    el(key).textContent = String(counts[index]);
    /** @type {HTMLElement} */ (el(key).previousElementSibling).style.height = `${total ? 100 * counts[index] / total : 0}%`;
  });
  if (!total) {
    agreement('observed', []);
    agreement('expected', []);
    el('kappa').textContent = 'undefined';
    return;
  }
  // Chance agreement: both say yes, or both say no, if each rated independently at their own rates.
  const expectedYes = (yy + yn) * (yy + ny);
  const expectedNo = (ny + nn) * (yn + nn);
  const pairs = total ** 2;
  agreement('observed', [yy / total, nn / total]);
  agreement('expected', [expectedYes / pairs, expectedNo / pairs]);
  const expected = expectedYes + expectedNo;
  el('kappa').textContent = expected === pairs
    ? 'undefined'
    : (((yy + nn) * total - expected) / (pairs - expected)).toFixed(2).replace('-', '−');
});

requestAnimationFrame(() => document.body.classList.add('drawn'));
