import { html } from 'lit';
import { spread } from '../../directives/spread';
import './description-list';
import '../description-item/description-item';
import '../layout/layout';

// CSF3 object stories (AGENTS.md "Story format"). What reads this file: the
// title's first segment is the docs tier and `parameters.status.type` the
// lifecycle (apps/docs/src/lib/registry.mjs); the stories feed the docs
// playground, the story fixture's accessibility sweep and, from `Default`,
// the VRT baseline.
const meta = {
  title: 'Molecules/Description List',
  component: 'al-description-list',
  parameters: { status: { type: 'beta' } },
  argTypes: {
    orientation: { control: 'select', options: ['vertical', 'horizontal'] },
    hasDividers: { control: 'boolean' }
  },
  render: (args) => html`
    <al-description-list ${spread(args)} data-testid="description-list">
      <al-description-item term="Components">81</al-description-item>
      <al-description-item term="Token tiers">4</al-description-item>
      <al-description-item term="Themes">2</al-description-item>
    </al-description-list>
  `
};
export default meta;

export const Default = { args: {} };

/** Rows: each term beside its value, a divider under each. */
export const Rows = { args: { orientation: 'horizontal', hasDividers: true } };

/** A grid of pairs: the arrangement is an al-layout inside the list. */
export const Grid = {
  render: () => html`
    <al-description-list>
      <al-layout variant="grid" columns="3" gap="md">
        <al-description-item term="Figma set">Button</al-description-item>
        <al-description-item term="Variants">24</al-description-item>
        <al-description-item term="Last synced">2026-12-14</al-description-item>
      </al-layout>
    </al-description-list>
  `
};
