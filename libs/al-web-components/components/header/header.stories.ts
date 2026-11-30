import { html } from 'lit';
import { spread } from '../../directives/spread';
import './header';
import '../avatar/avatar';
import { placeholderImages } from '../../fixtures';
import '../../components/button/button';
import '../../components/layout/layout';
import '../../components/logo/logo';
import '../../components/link/link';
import '../icon/icon';
import { list } from '../icon/glyphs';
import { registerIcons } from '../icon/registry';

registerIcons({ list });

export default {
  title: 'Organisms/Header',
  component: 'al-header',
  parameters: { status: { type: 'beta' }, layout: 'fullscreen' },
  tags: ['autodocs'],
  argTypes: {
    sticky: { control: 'boolean' },
    elevated: { control: 'boolean' }
  }
};

/**
 * The header owns the `<header>` landmark and the bar chrome — surface, minimum
 * height, and the opt-in `sticky` / `elevated` behaviour. It takes NO position on
 * what sits where: nest an `<al-layout>` and arrange there.
 *
 * This composition holds from 1440px down to 350px with no breakpoints. The
 * brand mark and the primary `<nav>` share one wrapping cluster, and the
 * account avatar sits beside it: on a wide bar everything is one row; on a
 * phone the nav drops onto a second line under the logo while the avatar
 * stays at the top right. The bar grows because its height is a minimum.
 *
 * The brand mark is the base library's default `<al-logo>` (the Altitude
 * wordmark); a product puts its own mark here. The `<nav>` carries the
 * landmark and its accessible name; the header does not add either.
 */
export const Default = ({ sticky, elevated, ...args }) => html`
  <al-header ${spread(args)} ?sticky=${sticky} ?elevated=${elevated}>
    <al-layout direction="row" align="center" justify="between" gap="md">
      <al-layout direction="row" align="center" gap="xl" wrap>
        <al-logo></al-logo>
        <nav aria-label="Primary">
          <al-layout direction="row" align="center" gap="md" wrap>
            <al-link href="#">Components</al-link>
            <al-link href="#">Tokens</al-link>
            <al-link href="#">Patterns</al-link>
          </al-layout>
        </nav>
      </al-layout>
      <al-avatar variant="sm">MK</al-avatar>
    </al-layout>
  </al-header>
`;
Default.args = { elevated: true };

/**
 * A wordmark, a longer nav, and an action cluster. The same wrapping cluster as
 * the default keeps it usable when the bar narrows.
 */
export const BrandNavActions = ({ sticky, elevated, ...args }) => html`
  <al-header ${spread(args)} ?sticky=${sticky} ?elevated=${elevated}>
    <al-layout direction="row" align="center" justify="between" gap="lg">
      <al-layout direction="row" align="center" gap="xl" wrap>
        <al-logo></al-logo>
        <nav aria-label="Primary">
          <al-layout direction="row" align="center" gap="md" wrap>
            <al-link href="#">Product</al-link>
            <al-link href="#">Solutions</al-link>
            <al-link href="#">Developers</al-link>
            <al-link href="#">Pricing</al-link>
            <al-link href="#">Docs</al-link>
            <al-link href="#">Company</al-link>
          </al-layout>
        </nav>
      </al-layout>
      <al-layout direction="row" align="center" gap="sm">
        <al-button variant="tertiary">Sign in</al-button>
        <al-button>Get started</al-button>
      </al-layout>
    </al-layout>
  </al-header>
`;
BrandNavActions.args = { sticky: true, elevated: true };

/**
 * Nothing says the content must be a single row. A two-row header is just two
 * stacked `<al-layout>`s — the bar grows because its height is a MINIMUM, not a
 * fixed value.
 */
export const TwoRow = ({ sticky, elevated, ...args }) => html`
  <al-header ${spread(args)} ?sticky=${sticky} ?elevated=${elevated}>
    <al-layout direction="column" gap="sm">
      <al-layout direction="row" align="center" justify="between">
        <al-logo></al-logo>
        <al-avatar variant="sm">MK</al-avatar>
      </al-layout>
      <nav aria-label="Account">
        <al-layout direction="row" align="center" gap="md" wrap>
          <al-link href="#">Overview</al-link>
          <al-link href="#">Activity</al-link>
          <al-link href="#">Settings</al-link>
        </al-layout>
      </nav>
    </al-layout>
  </al-header>
`;
TwoRow.args = { elevated: true };

/**
 * A brand mark is sized by the page, not the header — nothing here constrains it.
 */
export const WithImageLogo = ({ sticky, elevated, ...args }) => html`
  <al-header ${spread(args)} ?sticky=${sticky} ?elevated=${elevated}>
    <al-layout direction="row" align="center" justify="between">
      <img src=${placeholderImages.logo} alt="Acme" width="160" height="40" />
      <al-button variant="tertiary">
        <al-icon slot="before" name="list"></al-icon>
        Menu
      </al-button>
    </al-layout>
  </al-header>
`;
WithImageLogo.args = {};

/**
 * Plain by default. Without `sticky` and `elevated` the header is an in-flow
 * landmark, suitable for an embedded or in-page header.
 */
export const Plain = ({ sticky, elevated, ...args }) => html`
  <al-header ${spread(args)} ?sticky=${sticky} ?elevated=${elevated}>
    <al-layout direction="row" align="center" justify="between">
      <al-logo></al-logo>
      <al-button variant="tertiary">Sign in</al-button>
    </al-layout>
  </al-header>
`;
Plain.args = {};
