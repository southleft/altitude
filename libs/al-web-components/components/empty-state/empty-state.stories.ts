import { html } from 'lit';
import { spread } from '../../directives/spread';
import './empty-state';
import '../button/button';
import { placeholderImage } from '../../fixtures';
import '../icon/icon';
import { magnifyingGlass, tray, packageIcon } from '../icon/glyphs';
import { registerIcons } from '../icon/registry';

registerIcons({ 'magnifying-glass': magnifyingGlass, tray, package: packageIcon });

export default {
  title: 'Molecules/Empty State',
  component: 'al-empty-state',
  tags: ['autodocs'],
  parameters: {
    status: { type: 'beta' }
  }
};

/**
 * The zero-data state of a filtered table: a decorative icon, what happened,
 * what to do next, and the one action that fixes it.
 */
export const Default = (args) => html`
  <al-empty-state ${spread(args)}>
    <al-icon slot="icon" name="magnifying-glass"></al-icon>
    <al-button slot="actions" variant="secondary">Clear filters</al-button>
  </al-empty-state>
`;
Default.args = {
  heading: 'No products match these filters',
  description: 'Clear a filter or search for a different SKU.'
};

/** Heading and description only, for a small panel with no action to offer. */
export const TextOnly = (args) => html`<al-empty-state ${spread(args)}></al-empty-state>`;
TextOnly.args = {
  heading: 'No activity yet',
  description: 'Orders placed today will show up here.'
};

export const WithIcon = (args) => html`
  <al-empty-state ${spread(args)}>
    <al-icon slot="icon" name="package"></al-icon>
  </al-empty-state>
`;
WithIcon.args = {
  heading: 'No low-stock items',
  description: 'Every product is above its reorder point.'
};

/** An illustration in the icon slot is decorative, so it carries an empty `alt`. */
export const WithIllustration = (args) => html`
  <al-empty-state ${spread(args)}>
    <img slot="icon" src=${placeholderImage(96, 96)} alt="" width="96" height="96" />
    <al-button slot="actions">Import data</al-button>
  </al-empty-state>
`;
WithIllustration.args = {
  heading: 'Nothing to show yet',
  description: 'Import a CSV of your catalogue to get started.'
};

/** A first-run state: the primary action creates the first record. */
export const WithActions = (args) => html`
  <al-empty-state ${spread(args)}>
    <al-icon slot="icon" name="tray"></al-icon>
    <al-button slot="actions">Create your first project</al-button>
    <al-button slot="actions" variant="tertiary">Import</al-button>
  </al-empty-state>
`;
WithActions.args = {
  heading: 'No projects yet',
  description: 'Projects you create will show up here.'
};
