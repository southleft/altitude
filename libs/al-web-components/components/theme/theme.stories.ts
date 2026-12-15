import { html } from 'lit';
import { spread } from '../../directives/spread';
import './theme';
import '../button/button';
import '../badge/badge';
import '../card/card';
import '../heading/heading';
import '../layout/layout';
import '../text-block/text-block';

/**
 * `al-theme` is the scoped axis host. It resolves `mode`, `density`,
 * `contrast`, `motion` and `shape` onto `:host` rather than `:root`, which is
 * what lets two subtrees of one document sit at different settings — see
 * `pnpm test:scoped-theming`.
 *
 * It carries no palette. A design system's LOOK is the token bundle the page
 * loads (`@southleft/al-web-components/project/<id>.css`), one file per system,
 * and this element mirrors `mode` onto the host as `data-al-color-scheme` so that
 * bundle's blocks can match. There is no `brand` attribute: this fixture
 * renders Altitude because it loaded Altitude's tokens.
 *
 * It paints nothing itself (`display: contents`); it only decides which token
 * values the components inside it resolve against.
 */
export default {
  title: 'Foundations/Theme',
  component: 'al-theme',
  tags: ['autodocs'],
  parameters: { status: { type: 'stable' } },
  argTypes: {
    mode: { control: 'radio', options: ['light', 'dark'] },
    density: { control: 'radio', options: ['default', 'compact', 'comfortable'] },
    contrast: { control: 'radio', options: ['weak', 'default', 'strong'] },
    motion: { control: 'radio', options: ['default', 'reduced', 'expressive'] },
    shape: { control: 'radio', options: ['default', 'sharp', 'pill'] },
  },
};

const Panel = () => html`
  <al-card>
    <al-heading slot="header" tagName="h3" variant="sm" ?isBold=${true}>Flat, minimal, type-first.</al-heading>
    <al-layout direction="column" gap="sm">
      <al-text-block>Same components, one refined blue, shadows reserved for overlays.</al-text-block>
      <al-layout direction="row" gap="sm" wrap>
        <al-badge variant="success">Stable</al-badge>
        <al-badge variant="warning">In review</al-badge>
        <al-badge variant="danger">Redesign</al-badge>
      </al-layout>
    </al-layout>
    <al-layout slot="footer" direction="row" gap="sm" align="center" justify="end">
      <al-button variant="bare" size="sm">Dismiss</al-button>
      <al-button size="sm">Continue</al-button>
    </al-layout>
  </al-card>
`;

export const Default = (args) => html`
  <al-theme ${spread(args)}>${Panel()}</al-theme>
`;
Default.args = { mode: 'light' };

/**
 * Two modes, one document, one `:root`. Neither host leaks into the other —
 * this is the property the scoped-theming test pins.
 */
export const TwoThemesOneDocument = () => html`
  <al-layout variant="grid" .columns=${2} gutter="md">
    <al-theme color-scheme="light">${Panel()}</al-theme>
    <al-theme color-scheme="dark">${Panel()}</al-theme>
  </al-layout>
`;

/**
 * A nested host inherits the axes it does not set — including `mode`. The
 * inner host below only asks for `density="compact"`, so its subtree stays
 * dark. (Before mode became inheritable, the inner host re-lit its subtree.)
 */
export const NestedInheritsMode = () => html`
  <al-theme color-scheme="dark">
    <al-layout direction="column" gap="md">
      ${Panel()}
      <al-theme density="compact">${Panel()}</al-theme>
    </al-layout>
  </al-theme>
`;

/**
 * `density` — `compact` moves every space rung and the control heights one
 * primitive step down; `comfortable` moves the spacing one step up.
 */
export const Density = () => html`
  <al-layout variant="grid" .columns=${3} gutter="md">
    <al-theme color-scheme="light" density="compact">${Panel()}</al-theme>
    <al-theme color-scheme="light">${Panel()}</al-theme>
    <al-theme color-scheme="light" density="comfortable">${Panel()}</al-theme>
  </al-layout>
`;

/** `shape` — repoints the radius role tokens. */
export const Shape = () => html`
  <al-layout variant="grid" .columns=${2} gutter="md">
    <al-theme color-scheme="light" shape="sharp">${Panel()}</al-theme>
    <al-theme color-scheme="light" shape="pill">${Panel()}</al-theme>
  </al-layout>
`;

/**
 * `contrast` — slides the neutral background window (weak, default, strong)
 * one rung along the colour scheme's ladder: `weak` quieter, `strong` louder.
 */
export const Contrast = () => html`
  <al-layout variant="grid" .columns=${3} gutter="md">
    <al-theme color-scheme="light" contrast="weak">${Panel()}</al-theme>
    <al-theme color-scheme="light">${Panel()}</al-theme>
    <al-theme color-scheme="light" contrast="strong">${Panel()}</al-theme>
  </al-layout>
`;

/**
 * A second design system is a second STYLESHEET, not a second attribute value.
 * Its bundle is `:root, [data-al-theme='<id>']`, so loading two of them in
 * one document means scoping each subtree with `data-al-theme` — the page
 * below loads Altitude's only, which is why this story shows one system rather
 * than pretending to show two. `pnpm test:brands` and `pnpm run brands:compare`
 * load both, properly scoped, and are where cross-system identity is proven.
 */
export const Brands = () => html`
  <al-theme color-scheme="light" data-al-theme="altitude">${Panel()}</al-theme>
`;
