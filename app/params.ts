// Declared viz state as pure data: which values a learner can set, and how.
// Shared by the host, the frame bootstrap and the build checks, so it must stay
// free of DOM and Node APIs. See doc/params.md.

export type NumberParam = {
  type: 'number'; label: string; min: number; max: number; step: number; default: number;
  unit?: string; group?: string;
};
export type ChoiceParam = {
  type: 'choice'; label: string; options: { value: string; label: string }[]; default: string;
  group?: string;
};
export type ToggleParam = { type: 'toggle'; label: string; default: boolean; group?: string };
export type Param = NumberParam | ChoiceParam | ToggleParam;
export type Params = Record<string, Param>;
export type Value = number | string | boolean;
export type Values = Record<string, Value>;
export type Preset = { label: string; values: Values };

/** Decimal places that a step grid needs, so 0.1 + 0.2 shows as 0.3. */
function places(param: NumberParam) {
  return Math.max(...[param.step, param.min].map(n => (String(n).split('.')[1] ?? '').length));
}

/** The nearest value on the grid min + k × step that lies within [min, max]. */
export function snap(param: NumberParam, x: number) {
  const top = Math.floor((param.max - param.min) / param.step + 1e-9);
  const k = Math.min(top, Math.max(0, Math.round((x - param.min) / param.step)));
  return Number((param.min + k * param.step).toFixed(places(param)));
}

/** A valid value for `param` from anything (a form, a message, a URL), or undefined. */
export function coerce(param: Param, raw: unknown): Value | undefined {
  switch (param.type) {
    case 'number': {
      const x = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : raw;
      return typeof x === 'number' && Number.isFinite(x) ? snap(param, x) : undefined;
    }
    case 'choice':
      return param.options.some(option => option.value === raw) ? raw as string : undefined;
    case 'toggle':
      if (typeof raw === 'boolean') return raw;
      if (raw === 'true' || raw === '1') return true;
      if (raw === 'false' || raw === '0') return false;
      return undefined;
  }
}

export function defaults(params: Params): Values {
  return Object.fromEntries(Object.entries(params).map(([key, param]) => [key, param.default]));
}

/** `values` with every valid entry of `patch` applied. Unknown keys and invalid values are dropped. */
export function apply(params: Params, values: Values, patch: Record<string, unknown>): Values {
  const next = { ...values };
  for (const [key, raw] of Object.entries(patch)) {
    const param = params[key];
    const value = param && coerce(param, raw);
    if (value !== undefined) next[key] = value;
  }
  return next;
}

export function same(a: Values, b: Values) {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key => a[key] === b[key]);
}

/** A query string with the values that differ from the defaults, e.g. `slope=0.4&kind=dia`. */
export function toQuery(params: Params, values: Values) {
  const query = new URLSearchParams();
  for (const [key, param] of Object.entries(params)) {
    if (key in values && values[key] !== param.default) query.set(key, String(values[key]));
  }
  return query.toString();
}

export function fromQuery(params: Params, query: string): Values {
  return apply(params, defaults(params), Object.fromEntries(new URLSearchParams(query)));
}

/** What is wrong with a declaration beyond its JSON Schema, as readable sentences. */
export function problems(params: Params, presets: Preset[] = []): string[] {
  const found: string[] = [];
  for (const [key, param] of Object.entries(params)) {
    if (param.type === 'number') {
      if (!(param.max > param.min)) found.push(`${key}: max must be greater than min.`);
      if (!(param.step > 0)) found.push(`${key}: step must be positive.`);
      else if (snap(param, param.default) !== param.default) {
        found.push(`${key}: default ${param.default} is outside ${param.min}…${param.max} or off the step grid.`);
      }
    }
    if (param.type === 'choice') {
      const values = param.options.map(option => option.value);
      if (new Set(values).size !== values.length) found.push(`${key}: option values repeat.`);
      if (!values.includes(param.default)) found.push(`${key}: default "${param.default}" is not an option.`);
    }
  }
  for (const preset of presets) {
    for (const [key, raw] of Object.entries(preset.values)) {
      const param = params[key];
      if (!param) found.push(`Preset "${preset.label}" sets unknown parameter ${key}.`);
      else if (coerce(param, raw) !== raw) found.push(`Preset "${preset.label}" sets ${key} to invalid ${JSON.stringify(raw)}.`);
    }
  }
  return found;
}
