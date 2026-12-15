// Behavioural fixture for scripts/verify-contrast-axis.mjs.
//
// Each probe is a region that paints five swatches, one per rung of the
// neutral background ladder (weaker, weak, @, strong, stronger), so the
// verifier reads what the browser actually painted for each rung under that
// region's contrast. Regions:
//
//   <scheme>-default / -weak / -strong   an <al-theme mode> host with that
//                                        contrast (the default sets none)
//   attr-strong        a plain <div data-al-contrast="strong" data-al-color-scheme="light">,
//                      no component: the axis is a stylesheet rule
//   nest-inherit       a bare <al-theme> inside contrast="strong": inherits
//   nest-reset         contrast="default" inside contrast="strong": resets
//   nest-mode          a data-al-color-scheme="dark" region inside a light
//                      contrast="weak" host: keeps the window, in dark values
//
// The other axes (#117) get measure probes: one element per region whose
// padding, radius or transition reads an axis token, as a host prop, as a
// bare `data-al-*` attribute, nested-and-inheriting, and reset by `default`.
//
// `bundle.js` pulls in <al-theme>, so `contrast` is mirrored to
// `data-al-contrast` exactly as on a real page.

import '../../../libs/al-web-components/dist/components/bundle/bundle.js';

const root = document.getElementById('probes');
const RUNGS = ['weaker', 'weak', '@', 'strong', 'stronger'];
const tokenOf = (rung) => (rung === '@' ? '--al-semantic-color-background' : `--al-semantic-color-background-${rung}`);

const swatches = (id) =>
  `<div data-probe="${id}">${RUNGS.map((r) => `<span data-rung="${r}" style="background-color: var(${tokenOf(r)})"></span>`).join('')}</div>`;

const theme = (attrs, inner) => `<al-theme ${attrs}>${inner}</al-theme>`;

const MEASURE = {
  density: 'padding-left: var(--al-semantic-space)',
  shape: 'border-top-left-radius: var(--al-semantic-border-radius-action, 1px)',
  motion: 'transition: opacity var(--al-semantic-animation-duration-long)',
};
const measure = (id, axis) => `<span data-measure="${id}" data-axis="${axis}" style="display: block; ${MEASURE[axis]}"></span>`;
const attr = (attrs, inner) => `<div ${attrs}>${inner}</div>`;

root.innerHTML = [
  ...['light', 'dark'].flatMap((scheme) => [
    theme(`mode="${scheme}"`, swatches(`${scheme}-default`)),
    theme(`mode="${scheme}" contrast="weak"`, swatches(`${scheme}-weak`)),
    theme(`mode="${scheme}" contrast="strong"`, swatches(`${scheme}-strong`)),
  ]),
  `<div data-al-color-scheme="light" data-al-contrast="strong">${swatches('attr-strong')}</div>`,
  theme('mode="light" contrast="strong"', theme('', swatches('nest-inherit'))),
  theme('mode="light" contrast="strong"', theme('contrast="default"', swatches('nest-reset'))),
  theme('mode="light" contrast="weak"', `<div data-al-color-scheme="dark">${swatches('nest-mode')}</div>`),

  theme('mode="light"', measure('density-base', 'density')),
  theme('mode="light" density="compact"', measure('density-host', 'density')),
  attr('data-al-density="compact"', measure('density-attr', 'density')),
  theme('density="compact"', theme('', measure('density-inherit', 'density'))),
  theme('density="compact"', theme('density="default"', measure('density-reset', 'density'))),
  theme('mode="light"', measure('shape-base', 'shape')),
  attr('data-al-shape="pill"', measure('shape-attr', 'shape')),
  attr('data-al-shape="pill"', attr('data-al-shape="default"', measure('shape-reset', 'shape'))),
  theme('mode="light"', measure('motion-base', 'motion')),
  attr('data-al-motion="reduced"', measure('motion-attr', 'motion')),
  attr('data-al-motion="reduced"', theme('motion="full"', measure('motion-full', 'motion'))),
].join('\n');

await customElements.whenDefined('al-theme');
await Promise.all([...document.querySelectorAll('al-theme')].map((el) => el.updateComplete));
document.documentElement.dataset.ready = 'true';
