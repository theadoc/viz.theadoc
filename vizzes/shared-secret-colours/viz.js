import { viz } from 'viz';

// Diffie–Hellman with paint. The public colour P is known to all. You mix P
// with your secret a and send P+a; the server sends P+b. Each adds its own
// secret to what it got: P+a+b on both sides. The spy has P+a and P+b but
// mixing those gives 2P+a+b, too much of P, and paint cannot be unmixed.
/** @type {Record<string, number[]>} */
const colours = {
  base: [240, 210, 60],
  red: [210, 40, 50], blue: [40, 70, 200], green: [40, 160, 70],
  teal: [20, 150, 150], purple: [130, 50, 160], orange: [240, 120, 20],
};
/** Equal parts of each paint. @param {number[][]} paints */
const mix = (...paints) => paints[0].map((_, c) => paints.reduce((sum, p) => sum + p[c], 0) / paints.length);
const css = (/** @type {number[]} */ [r, g, b]) => `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})`;
const fill = (/** @type {string} */ id, /** @type {number[]} */ colour) =>
  /** @type {SVGCircleElement} */ (document.querySelector(`#${id}`)).setAttribute('fill', css(colour));

viz.subscribe(values => {
  const P = colours.base, a = colours[String(values.yours)], b = colours[String(values.theirs)];
  fill('base', P);
  fill('your-secret', a);
  fill('their-secret', b);
  fill('your-mix', mix(P, a));
  fill('their-mix', mix(P, b));
  fill('seen-yours', mix(P, a));
  fill('seen-theirs', mix(P, b));
  fill('your-shared', mix(P, a, b));
  fill('their-shared', mix(P, b, a));
  fill('spy-guess', mix(P, a, P, b));
});
