import { html } from 'lit';
import { spread } from '../../directives/spread';
import '../link/link';
import './text-block';

export default {
  title: 'Atoms/Text/Text Block',
  component: 'al-text-block',
  tags: [ 'autodocs' ],
  parameters: { status: { type: 'beta' } },
  argTypes: {
    maxWidth: {
      control: 'radio',
      // `sm` is the only value; leave the attribute off for full width.
      options: ['sm'],
    },
  },
};

/**
 * Release notes — the shape of copy a CMS hands to this component. Every
 * element is a DIRECT child, because `::slotted()` styles direct children
 * only; the link inside the last paragraph is an `<al-link>` for that reason.
 */
const Template = (args) => html`
  <al-text-block ${spread(args)}>
    <h2>Inventory sync, version 2.4</h2>
    <p>
      Stock levels now sync from every warehouse every five minutes instead of once an hour. A product that falls below its
      reorder point is flagged on the dashboard as soon as the next sync lands.
    </p>
    <h3>What changed</h3>
    <ul>
      <li>Low-stock alerts fire per warehouse, not per region.</li>
      <li>Reorder points can be set for each SKU.</li>
      <li>CSV exports include the time of the last sync.</li>
    </ul>
    <h3>Before you upgrade</h3>
    <ol>
      <li>Export your current reorder rules.</li>
      <li>Confirm that each warehouse has an API key.</li>
      <li>Schedule the upgrade outside peak hours.</li>
    </ol>
    <blockquote>
      <p>Sync runs in the background, so nobody has to keep the page open.</p>
    </blockquote>
    <p>Questions about the upgrade? <al-link href="/docs/inventory-sync">Read the migration guide</al-link>.</p>
  </al-text-block>
`;

export const Default = Template.bind({});
Default.args = {};

export const MaxWidthSm = Template.bind({});
MaxWidthSm.args = {
  maxWidth: 'sm',
};

/**
 * Lead copy through the `--al-text-block-font` hook: a font shorthand built
 * from the body-lg type role, never literal sizes.
 */
export const LeadParagraph = () => html`
  <al-text-block style="--al-text-block-font: var(--al-semantic-typography-font-weight-regular) var(--al-semantic-typography-body-lg-font-size)/var(--al-semantic-typography-body-lg-line-height) var(--al-semantic-typography-body-lg-font-family)">
    <p>Every warehouse, every SKU, one view of what is in stock and what needs reordering today.</p>
  </al-text-block>
`;

/**
 * Rendered Markdown with `isRich`: list items, inline code, a code block, a
 * table and a rule nested in the markup, all on the system.
 */
export const Rich = {
  render: () => html`
    <al-text-block isRich>
      <h2>Upgrading to v3</h2>
      <p>Rename <code>data-al-mode</code> to <code>data-al-color-scheme</code>, then <a href="#">rebuild the tokens</a>.</p>
      <ul>
        <li>Load <code>css/main.css</code> first, then the project bundle.</li>
        <li><strong>One design system per page</strong>: the later bundle wins.</li>
      </ul>
      <pre><code>pnpm add @southleft/al-web-components</code></pre>
      <table>
        <thead><tr><th>Old</th><th>New</th></tr></thead>
        <tbody><tr><td><code>mode</code></td><td><code>color-scheme</code></td></tr></tbody>
      </table>
      <hr />
      <blockquote>The old names work until v4.</blockquote>
    </al-text-block>
  `
};
