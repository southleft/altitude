import { html } from 'lit';
import { spread } from '../../directives/spread';
import './side-nav-item';
import '../side-nav/side-nav';
import '../badge/badge';
import '../icon/icon';
import { chartBar, packageIcon, squaresFour, truck } from '../icon/glyphs';
import { registerIcons } from '../icon/registry';

// Explicit registration, the production pattern for <al-icon name="…">.
registerIcons({ 'chart-bar': chartBar, package: packageIcon, 'squares-four': squaresFour, truck });

/*
 * Items live in an <al-side-nav>, which supplies the list, the landmark and the rail. The
 * story's args apply to the first item.
 */
const meta = {
  title: 'Atoms/Navigation/Side Nav Item',
  component: 'al-side-nav-item',
  tags: ['autodocs'],
  parameters: {
    status: { type: 'beta' },
    layout: 'fullscreen',
    actions: {
      handles: ['onSideNavItemSelect']
    }
  },
  argTypes: {
    href: { control: 'text' },
    target: {
      control: { type: 'radio' },
      options: ['_blank', '_self', '_parent', '_top']
    },
    value: { control: 'text' },
    isCurrent: { control: 'boolean' }
  },
  args: {
    href: '#products',
    value: 'products'
  },
  render: ({ isCurrent, ...args }) => html`
    <al-side-nav label="Example">
      <al-side-nav-item ${spread(args)} ?isCurrent=${isCurrent}><al-icon slot="before" name="package"></al-icon>Products</al-side-nav-item>
      <al-side-nav-item href="#overview" value="overview"><al-icon slot="before" name="squares-four"></al-icon>Overview</al-side-nav-item>
      <al-side-nav-item href="#reports" value="reports"><al-icon slot="before" name="chart-bar"></al-icon>Reports</al-side-nav-item>
    </al-side-nav>
  `
};
export default meta;

/** A link destination with its icon. */
export const Default = {};

/** The page the user is on: the primary fill, semibold, and `aria-current="page"`. */
export const Current = { args: { isCurrent: true } };

/** Trailing content in the `after` slot: a count of items waiting for the user. */
export const WithCount = {
  args: { href: '#purchase-orders', value: 'purchase-orders' },
  render: ({ isCurrent, ...args }) => html`
    <al-side-nav label="Example">
      <al-side-nav-item ${spread(args)} ?isCurrent=${isCurrent}><al-icon slot="before" name="truck"></al-icon>Purchase orders<al-badge slot="after">4</al-badge></al-side-nav-item>
      <al-side-nav-item href="#overview" value="overview"><al-icon slot="before" name="squares-four"></al-icon>Overview</al-side-nav-item>
    </al-side-nav>
  `
};

/** No `href`: a button, for a destination a client-side router handles on `onSideNavItemSelect`. */
export const Button = { args: { href: '', value: 'products' } };
