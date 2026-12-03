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
