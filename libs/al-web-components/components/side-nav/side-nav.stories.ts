import { html } from 'lit';
import { spread } from '../../directives/spread';
import './side-nav';
import '../side-nav-item/side-nav-item';
import '../badge/badge';
import '../button/button';
import '../header/header';
import '../heading/heading';
import '../icon/icon';
import '../layout/layout';
import '../logo/logo';
import '../stat/stat';
import {
  bellRinging,
  chartBar,
  chartLineUp,
  gear,
  list,
  listBullets,
  packageIcon,
  question,
  squaresFour,
  truck,
  wallet,
  warehouse
} from '../icon/glyphs';
import { registerIcons } from '../icon/registry';

// Explicit registration, the production pattern for <al-icon name="…">.
registerIcons({
  'bell-ringing': bellRinging,
  'chart-bar': chartBar,
  'chart-line-up': chartLineUp,
  gear,
  list,
  'list-bullets': listBullets,
  package: packageIcon,
  question,
  'squares-four': squaresFour,
  truck,
  wallet,
  warehouse
});

const meta = {
  title: 'Organisms/Side Nav',
  component: 'al-side-nav',
  tags: ['autodocs'],
  parameters: {
    status: { type: 'beta' },
    layout: 'fullscreen',
    actions: {
      handles: ['onSideNavOpen', 'onSideNavClose', 'onSideNavCollapse', 'onSideNavExpand', 'onSideNavItemSelect']
    }
  },
  // Booleans are bound with `?attr=` rather than through `spread`, which sets them as
  // properties: the docs site renders these stories as static markup and cannot carry one.
  argTypes: {
    label: { control: 'text' },
    isCollapsed: { control: 'boolean' },
    hasCollapseButton: { control: 'boolean' },
    isActive: { control: 'boolean' }
  },
  args: {
    hasCollapseButton: true
  },
  /**
   * An inventory app's shell. The grid's first track is `auto`, so it is exactly as wide as the
   * nav (256px, or the 64px rail); the second is `minmax(0, 1fr)`, so wide content scrolls inside
   * the main column instead of widening it. Below 768px the grid is one column and the nav's menu
   * button sits above the content; between 768px and lg it is a narrow column holding the button.
   * The brand row and the header bar are the same height, so they line up.
   */
  render: ({ isCollapsed, hasCollapseButton, isActive, ...args }) => html`
    <al-layout variant="grid" gap="none" style="--al-layout-template: auto minmax(0, 1fr)">
      <al-side-nav ${spread(args)} ?isCollapsed=${isCollapsed} ?hasCollapseButton=${hasCollapseButton} ?isActive=${isActive}>
        <al-logo slot="header" href="#overview" label="Stockroom home"></al-logo>
        <al-side-nav-item href="#overview" value="overview"><al-icon slot="before" name="squares-four"></al-icon>Overview</al-side-nav-item>
        <al-side-nav-item href="#products" value="products" isCurrent><al-icon slot="before" name="package"></al-icon>Products</al-side-nav-item>
        <al-side-nav-item href="#warehouses" value="warehouses"><al-icon slot="before" name="warehouse"></al-icon>Warehouses</al-side-nav-item>
        <al-side-nav-item href="#purchase-orders" value="purchase-orders"><al-icon slot="before" name="truck"></al-icon>Purchase orders<al-badge slot="after">4</al-badge></al-side-nav-item>
        <al-side-nav-item href="#reports" value="reports"><al-icon slot="before" name="chart-bar"></al-icon>Reports</al-side-nav-item>
        <al-side-nav-item slot="footer" href="#settings" value="settings"><al-icon slot="before" name="gear"></al-icon>Settings</al-side-nav-item>
        <al-side-nav-item slot="footer" href="#help" value="help"><al-icon slot="before" name="question"></al-icon>Help</al-side-nav-item>
      </al-side-nav>
      <main>
        <al-layout gap="lg">
          <al-header>
            <al-layout direction="row" align="center" justify="between">
              <al-heading tagName="h1" variant="sm">Products</al-heading>
            </al-layout>
          </al-header>
          <al-layout variant="constrained" size="full" gutter="md">
            <al-layout variant="grid" columns="12" gap="md">
              <al-stat class="al-u-grid__item col:12 col:6@md col:3@xl" label="Inventory value" value="$2.48M" trend="up" delta="+4.1% vs last month"></al-stat>
              <al-stat class="al-u-grid__item col:12 col:6@md col:3@xl" label="Units on hand" value="18,240"></al-stat>
              <al-stat class="al-u-grid__item col:12 col:6@md col:3@xl" label="Low-stock items" value="42" trend="up" delta="+6 since Monday" invertPolarity></al-stat>
              <al-stat class="al-u-grid__item col:12 col:6@md col:3@xl" label="Open purchase orders" value="4"></al-stat>
            </al-layout>
          </al-layout>
        </al-layout>
      </main>
    </al-layout>
  `
};
export default meta;

/** The full nav: brand, five destinations (one current, one with a count), two pinned to the foot, and the collapse button. */
export const Default = {};

/**
 * The icon rail (lg and up). Each item shows its icon; hover or keyboard focus shows its label in
 * a chip, and the label stays the accessible name. The brand is hidden; the collapse button,
 * now "Expand navigation", brings the full nav back.
 */
export const Collapsed = { args: { isCollapsed: true } };

/**
 * The minimum: a label and the destinations. With no `header` the brand row is dropped; with no
 * `footer` and no collapse button there is no footer either.
 */
export const Minimal = {
  args: { hasCollapseButton: false },
  render: ({ isCollapsed, hasCollapseButton, isActive, ...args }) => html`
    <al-layout variant="grid" gap="none" style="--al-layout-template: auto minmax(0, 1fr)">
      <al-side-nav ${spread(args)} label="Workspace" ?isCollapsed=${isCollapsed} ?hasCollapseButton=${hasCollapseButton} ?isActive=${isActive}>
        <al-side-nav-item href="#overview" isCurrent><al-icon slot="before" name="squares-four"></al-icon>Overview</al-side-nav-item>
        <al-side-nav-item href="#products"><al-icon slot="before" name="package"></al-icon>Products</al-side-nav-item>
        <al-side-nav-item href="#reports"><al-icon slot="before" name="chart-bar"></al-icon>Reports</al-side-nav-item>
      </al-side-nav>
      <main>
        <al-header>
          <al-layout direction="row" align="center" justify="between">
            <al-heading tagName="h1" variant="sm">Overview</al-heading>
          </al-layout>
        </al-header>
      </main>
    </al-layout>
  `
};

/**
 * A trading app. Items without `href` are buttons: a client-side router listens for
 * `onSideNavItemSelect` on the nav and reads `e.detail.value`, then moves `isCurrent`.
 */
export const RouterButtons = {
  args: { label: 'Trading', hasCollapseButton: false },
  render: ({ isCollapsed, hasCollapseButton, isActive, ...args }) => html`
    <al-layout variant="grid" gap="none" style="--al-layout-template: auto minmax(0, 1fr)">
      <al-side-nav ${spread(args)} ?isCollapsed=${isCollapsed} ?hasCollapseButton=${hasCollapseButton} ?isActive=${isActive}>
        <al-logo slot="header" href="#dashboard" label="Meridian Trade home"></al-logo>
        <al-side-nav-item value="dashboard" isCurrent><al-icon slot="before" name="squares-four"></al-icon>Dashboard</al-side-nav-item>
        <al-side-nav-item value="portfolio"><al-icon slot="before" name="wallet"></al-icon>Portfolio</al-side-nav-item>
        <al-side-nav-item value="markets"><al-icon slot="before" name="chart-line-up"></al-icon>Markets</al-side-nav-item>
        <al-side-nav-item value="orders"><al-icon slot="before" name="list-bullets"></al-icon>Orders</al-side-nav-item>
        <al-side-nav-item value="alerts"><al-icon slot="before" name="bell-ringing"></al-icon>Alerts<al-badge slot="after" variant="danger">3</al-badge></al-side-nav-item>
      </al-side-nav>
      <main>
        <al-header>
          <al-layout direction="row" align="center" justify="between">
            <al-heading tagName="h1" variant="sm">Dashboard</al-heading>
          </al-layout>
        </al-header>
      </main>
    </al-layout>
  `
};

/**
 * A custom menu button below lg: an `al-button` with a visible label replaces the built-in
 * icon-only one, and receives `isExpanded` while the panel is open.
 */
export const CustomTrigger = {
  args: { hasCollapseButton: false },
  render: ({ isCollapsed, hasCollapseButton, isActive, ...args }) => html`
    <al-layout variant="grid" gap="none" style="--al-layout-template: auto minmax(0, 1fr)">
      <al-side-nav ${spread(args)} ?isCollapsed=${isCollapsed} ?hasCollapseButton=${hasCollapseButton} ?isActive=${isActive}>
        <al-button slot="trigger" variant="tertiary"><al-icon slot="before" name="list"></al-icon>Menu</al-button>
        <al-logo slot="header" href="#overview" label="Stockroom home"></al-logo>
        <al-side-nav-item href="#overview" isCurrent><al-icon slot="before" name="squares-four"></al-icon>Overview</al-side-nav-item>
        <al-side-nav-item href="#products"><al-icon slot="before" name="package"></al-icon>Products</al-side-nav-item>
        <al-side-nav-item href="#warehouses"><al-icon slot="before" name="warehouse"></al-icon>Warehouses</al-side-nav-item>
      </al-side-nav>
      <main>
        <al-header>
          <al-layout direction="row" align="center" justify="between">
            <al-heading tagName="h1" variant="sm">Overview</al-heading>
          </al-layout>
        </al-header>
      </main>
    </al-layout>
  `
};

/**
 * `isActive` opens the off-canvas panel. It only applies below lg: at lg and up the nav is
 * always shown, so the flag is reset to false and this story renders the docked nav.
 */
export const OpenBelowLg = { args: { isActive: true, hasCollapseButton: false } };
