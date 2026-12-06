# Declared parameters

A viz declares the state a learner can set as data in `viz.yml`. The host renders it as a form on the node, a link can set it in the address, and the viz reads it. The formal definition is `schema/viz.schema.json`; `app/params.ts` holds the logic, shared by host, frame and build.

```yaml
params:
  slope:  { type: number, label: Slope, min: -1.5, max: 1.5, step: 0.05, default: 0 }
  kind:   { type: choice, label: Particle, default: para,
            options: [{ value: para, label: Paramagnetic }, { value: dia, label: Diamagnetic }] }
  sum:    { type: toggle, label: Show the sum, default: true }
  a1:     { type: number, label: Amplitude, min: 0, max: 1.5, step: 0.05, default: 1, group: Wave 1 }
presets:
  - { label: One big miss, values: { a: 5, b: 5, c: 0 } }
```

| Type | Fields | Form |
|---|---|---|
| `number` | `min`, `max`, `step`, `default`, optional `unit` | slider with value |
| `choice` | `options` (`value`, `label`), `default` | segmented buttons, or a list above four options |
| `toggle` | `default` (boolean) | checkbox |

Every parameter has a `label` and an optional `group`; parameters of one group share a fieldset. Presets are named states shown as chips; a preset may set some parameters and leave the rest.

Values are always valid. A number snaps to the nearest `min + k × step` within range, a choice must be one of its values, a toggle is a boolean. Invalid input from a form, a frame or an address is snapped or dropped, never stored. `npm run check` rejects defaults off the grid and presets with unknown or invalid values.

In an address, only values that differ from the default appear: `#/n/linear-regression?slope=0.6`.

## Later

Constraints between parameters and conditional visibility (`when:`) would need expressions. CEL is the likely choice then; nothing needs it yet.
