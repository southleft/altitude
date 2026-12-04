// Behavioural fixture for scripts/verify-contrast-axis.mjs.
//
// Each probe is a region that paints five swatches, one per rung of the
// neutral background ladder (weaker, weak, @, strong, stronger), so the
// verifier reads what the browser actually painted for each rung under that
// region's contrast. Regions:
//
//   <scheme>-default / -weak / -strong   an <al-theme mode> host with that
//                                        contrast (the default sets none)
//   attr-strong        a plain <div data-al-contrast="strong" data-al-mode="light">,
//                      no component: the axis is a stylesheet rule
//   nest-inherit       a bare <al-theme> inside contrast="strong": inherits
//   nest-reset         contrast="default" inside contrast="strong": resets
//   nest-mode          a data-al-mode="dark" region inside a light
//                      contrast="weak" host: keeps the window, in dark values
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

root.innerHTML = [
  ...['light', 'dark'].flatMap((scheme) => [
    theme(`mode="${scheme}"`, swatches(`${scheme}-default`)),
    theme(`mode="${scheme}" contrast="weak"`, swatches(`${scheme}-weak`)),
    theme(`mode="${scheme}" contrast="strong"`, swatches(`${scheme}-strong`)),
  ]),
  `<div data-al-mode="light" data-al-contrast="strong">${swatches('attr-strong')}</div>`,
  theme('mode="light" contrast="strong"', theme('', swatches('nest-inherit'))),
  theme('mode="light" contrast="strong"', theme('contrast="default"', swatches('nest-reset'))),
  theme('mode="light" contrast="weak"', `<div data-al-mode="dark">${swatches('nest-mode')}</div>`),
].join('\n');

await customElements.whenDefined('al-theme');
await Promise.all([...document.querySelectorAll('al-theme')].map((el) => el.updateComplete));
document.documentElement.dataset.ready = 'true';
