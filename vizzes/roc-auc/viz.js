import { viz } from 'viz';

const positiveScores = [94, 88, 81, 72, 64, 56, 43, 31];
const negativeScores = [76, 53, 47, 36, 25, 18, 11, 5];
const thresholds = [100, ...new Set([...positiveScores, ...negativeScores])].sort((a, b) => b - a);
const el = (/** @type {string} */ id) => /** @type {Element} */ (document.getElementById(id));

/** @param {number} threshold */
const ratesAt = threshold => ({
  truePositive: positiveScores.filter(score => score >= threshold).length / positiveScores.length,
  falsePositive: negativeScores.filter(score => score >= threshold).length / negativeScores.length,
});

const x = (/** @type {number} */ rate) => 64 + 288 * rate;
const y = (/** @type {number} */ rate) => 276 - 256 * rate;
const points = thresholds.map(ratesAt);
const curve = `M${points.map(point => `${x(point.falsePositive)} ${y(point.truePositive)}`).join('L')}`;
let auc = 0;
for (let index = 1; index < points.length; index++) {
  const [previous, current] = [points[index - 1], points[index]];
  auc += (current.falsePositive - previous.falsePositive) * (current.truePositive + previous.truePositive) / 2;
}
el('roc-area').setAttribute('d', `${curve}L${x(1)} ${y(0)}Z`);
el('roc-curve').setAttribute('d', curve);
el('auc').textContent = auc.toFixed(2);

// Scores on a strip, 100 at the top and 0 at the bottom.
const scoreY = (/** @type {number} */ score) => 300 - 2.6 * score;
el('scores').innerHTML = [
  ...positiveScores.map(score => `<circle class="score positive" data-score="${score}" cx="45" cy="${scoreY(score)}" r="7"/>`),
  ...negativeScores.map(score => `<circle class="score negative" data-score="${score}" cx="115" cy="${scoreY(score)}" r="7"/>`),
].join('');
const scores = [...document.querySelectorAll('.score')];
const percent = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 0 });

viz.subscribe(({ threshold }) => {
  const value = Number(threshold);
  const { truePositive, falsePositive } = ratesAt(value);
  el('tpr').textContent = percent.format(truePositive);
  el('fpr').textContent = percent.format(falsePositive);
  el('operating-point').setAttribute('cx', String(x(falsePositive)));
  el('operating-point').setAttribute('cy', String(y(truePositive)));
  el('threshold').setAttribute('y1', String(scoreY(value)));
  el('threshold').setAttribute('y2', String(scoreY(value)));
  el('threshold-label').setAttribute('y', String(scoreY(value) - 5));
  el('threshold-label').textContent = String(value);
  for (const score of scores) score.classList.toggle('below', Number(/** @type {SVGElement} */ (score).dataset.score) < value);
});
