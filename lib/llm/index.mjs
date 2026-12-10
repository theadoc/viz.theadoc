/**
 * Next-token sampling for the language-model vizzes: softmax at a temperature,
 * and a draw from the chances it gives.
 */

/**
 * Chances from scores (logits): p ∝ exp(score / temperature). At temperature 0
 * the top score takes everything.
 * @param {number[]} scores
 * @param {number} temperature
 * @returns {number[]}
 */
export function chances(scores, temperature) {
  const top = Math.max(...scores);
  if (temperature === 0) {
    const first = scores.indexOf(top);
    return scores.map((_, i) => (i === first ? 1 : 0));
  }
  const weights = scores.map(score => Math.exp((score - top) / temperature));
  const total = weights.reduce((a, b) => a + b, 0);
  return weights.map(w => w / total);
}

/**
 * The index a uniform number in [0, 1) lands on.
 * @param {number[]} p chances that add up to 1
 * @param {number} r
 */
export function draw(p, r) {
  let i = 0;
  while (i < p.length - 1 && r >= p[i]) r -= p[i++];
  return i;
}
