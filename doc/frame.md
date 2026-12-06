# Viz frames

Every viz is built into one self-contained HTML file, `frames/<id>.html` (`scripts/build-vizzes.mjs`). The host embeds it as `<iframe sandbox="allow-scripts">`, so the frame has an opaque origin and cannot reach the host, its storage or the network (a Content Security Policy blocks all requests). Hand-written and generated vizzes are treated alike: the host trusts nothing a frame sends beyond the messages below.

## Writing a viz

doc/contract.md describes the files, the `viz` module (`subscribe`, `set`, `values`, `params`), the imports a viz may use and the classes in `frame/frame.css`.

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
