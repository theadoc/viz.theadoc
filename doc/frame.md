# Viz frames

Every viz is built into one self-contained HTML file, `frames/<id>.html` (`scripts/build-vizzes.mjs`). The host embeds it as `<iframe sandbox="allow-scripts">`, so the frame has an opaque origin and cannot reach the host, its storage or the network (a Content Security Policy blocks all requests). Hand-written and generated vizzes are treated alike: the host trusts nothing a frame sends beyond the messages below.

## Writing a viz

```js
import { viz } from 'viz';

viz.subscribe(values => draw(values));      // at once with the current values, then on every change
handle.addEventListener('pointermove', () => viz.set({ slope: 0.4 }));  // from direct manipulation
```

`viz.params` holds the declaration, `viz.values` the current values. `viz.set` applies the change at once (snapped and checked as in doc/params.md) and tells the host, which stores it and updates the form. A viz may import `viz`, files in its own folder, modules under `lib/`, and the libraries it declares (`three`, `katex`). `viz.html` is the body markup; `viz.css` comes after the shared `frame/frame.css`, whose `.fill`, `.readout` and `.handle` cover the common layout.

The frame's initial values come from its address (`v/mse.html#a=4`), so it draws the right state from the start and works when opened on its own.

## Still until touched

A viz draws one static picture on load and starts motion only after the learner does something. A graph shows many live frames at once; this rule keeps them cheap and calm. In addition, the bootstrap holds `requestAnimationFrame` callbacks while the host reports the frame off screen.

## Messages

| Direction | Message | Meaning |
|---|---|---|
| host → frame | `viz:state { values }` | the full current values; sent on ready and on every change |
| host → frame | `viz:visible { visible }` | whether the frame is on screen |
| frame → host | `viz:ready` | the viz has run its first part |
| frame → host | `viz:set { values }` | a patch from direct manipulation |
| frame → host | `viz:failed { message }` | an uncaught error; the frame shows a notice |

## Enlarging

⤢ puts the node itself in fullscreen, so the frame keeps its inner state. Where element fullscreen is missing (iPhone Safari), an overlay shows a new frame with the same declared values; inner state such as dragged points is lost there.
