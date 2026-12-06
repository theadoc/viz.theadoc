import { viz } from 'viz';

const firstItems = [[1, 1, 2], [2, 3, 1], [3, 2, 3], [3, 4, 3], [4, 3, 5], [5, 5, 4]];
/** @type {Record<string, number[]>} */
const fourthItem = {
  aligned: [1, 2, 3, 3, 4, 5],
  mixed: [3, 5, 1, 4, 2, 3],
  opposing: [5, 4, 3, 3, 2, 1],
};
const items = 4;
const el = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const sum = (/** @type {number[]} */ values) => values.reduce((total, value) => total + value, 0);
const variance = (/** @type {number[]} */ values) => {
  const mean = sum(values) / values.length;
  return sum(values.map(value => (value - mean) ** 2)) / (values.length - 1);
};

/** The raw responses; clicking a cell changes them until a parameter changes. */
let responses = firstItems.map((row, person) => [...row, fourthItem.aligned[person]]);
let reverse = false;
const score = (/** @type {number} */ response, /** @type {number} */ item) => reverse && item === 3 ? 6 - response : response;

const rows = responses.map((_, person) => {
  const row = document.createElement('tr');
  row.innerHTML = `<th scope="row">${person + 1}</th>`;
  const buttons = Array.from({ length: items }, (_, item) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', `Person ${person + 1}, item ${'ABCD'[item]}`);
    button.addEventListener('click', () => {
      // Raise the scored response by one, wrapping from 5 to 1.
      const next = score(responses[person][item], item) % 5 + 1;
      responses[person][item] = score(next, item);
      render();
    });
    row.insertCell().append(button);
    return button;
  });
  const total = row.insertCell();
  total.className = 'total';
  total.innerHTML = '<i></i><span></span>';
  el('responses').append(row);
  return { buttons, total };
});

function render() {
  const scored = responses.map(row => row.map(score));
  const totals = scored.map(sum);
  const itemVariance = sum(Array.from({ length: items }, (_, item) => variance(scored.map(row => row[item]))));
  const totalVariance = variance(totals);
  const scale = Math.max(30, Math.ceil(totalVariance / 10) * 10);
  rows.forEach(({ buttons, total }, person) => {
    buttons.forEach((button, item) => {
      button.textContent = String(scored[person][item]);
      button.dataset.score = String(scored[person][item]);
    });
    /** @type {HTMLElement} */ (total.querySelector('span')).textContent = String(totals[person]);
    /** @type {HTMLElement} */ (total.querySelector('i')).style.width = `${totals[person] / (items * 5) * 100}%`;
  });
  el('item-variance').textContent = itemVariance.toFixed(2);
  el('total-variance').textContent = totalVariance.toFixed(2);
  el('item-bar').style.width = `${itemVariance / scale * 100}%`;
  el('total-bar').style.width = `${totalVariance / scale * 100}%`;
  const alpha = totalVariance === 0 ? undefined : items / (items - 1) * (1 - itemVariance / totalVariance);
  el('alpha').textContent = alpha === undefined ? 'undefined' : (Math.abs(alpha) < 0.0005 ? 0 : alpha).toFixed(2).replace('-', '−');
}

viz.subscribe(values => {
  responses = firstItems.map((row, person) => [...row, fourthItem[String(values.itemD)][person]]);
  reverse = values.reverse === true;
  render();
});
