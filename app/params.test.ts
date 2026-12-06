import { describe, expect, test } from 'vitest';
import { apply, coerce, defaults, fromQuery, problems, snap, toQuery, type NumberParam, type Params } from './params.ts';

const slope: NumberParam = { type: 'number', label: 'Slope', min: -1.5, max: 1.5, step: 0.05, default: 0 };
const params: Params = {
  slope,
  kind: { type: 'choice', label: 'Kind', options: [{ value: 'para', label: 'Para' }, { value: 'dia', label: 'Dia' }], default: 'para' },
  sum: { type: 'toggle', label: 'Sum', default: true },
};

describe('snap', () => {
  test('rounds to the step grid without float noise', () => {
    expect(snap(slope, 0.1 + 0.2)).toBe(0.3);
    expect(snap(slope, 0.374)).toBe(0.35);
  });
  test('clamps to the range', () => {
    expect(snap(slope, 9)).toBe(1.5);
    expect(snap(slope, -9)).toBe(-1.5);
  });
  test('stays on the grid when max is off it', () => {
    expect(snap({ ...slope, min: 0, max: 1, step: 0.3 }, 1)).toBe(0.9);
  });
});

describe('coerce', () => {
  test('accepts numbers and numeric strings', () => {
    expect(coerce(slope, '0.42')).toBe(0.4);
    expect(coerce(slope, 'x')).toBeUndefined();
    expect(coerce(slope, '')).toBeUndefined();
    expect(coerce(slope, NaN)).toBeUndefined();
  });
  test('accepts only listed choices', () => {
    expect(coerce(params.kind, 'dia')).toBe('dia');
    expect(coerce(params.kind, 'other')).toBeUndefined();
  });
  test('reads toggles from booleans and addresses', () => {
    expect(coerce(params.sum, 'false')).toBe(false);
    expect(coerce(params.sum, '1')).toBe(true);
    expect(coerce(params.sum, 'yes')).toBeUndefined();
  });
});

test('apply keeps valid entries and drops the rest', () => {
  expect(apply(params, defaults(params), { slope: 2, kind: 'nope', unknown: 1, sum: false }))
    .toEqual({ slope: 1.5, kind: 'para', sum: false });
});

test('a query keeps only changed values and round-trips', () => {
  const values = { slope: 0.4, kind: 'para', sum: false };
  expect(toQuery(params, values)).toBe('slope=0.4&sum=false');
  expect(fromQuery(params, 'slope=0.4&sum=false')).toEqual(values);
});

test('problems finds bad defaults and presets', () => {
  expect(problems(params)).toEqual([]);
  expect(problems({ slope: { ...slope, default: 0.33 } })).toHaveLength(1);
  expect(problems(params, [{ label: 'X', values: { slope: 9, other: 1 } }])).toHaveLength(2);
});
