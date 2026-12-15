import { html } from 'lit';
import { spread } from '../../directives/spread';
import './kicker';
import '../heading/heading';
import '../layout/layout';

// CSF3 object stories (AGENTS.md "Story format"). What reads this file: the
// title's first segment is the docs tier and `parameters.status.type` the
// lifecycle (apps/docs/src/lib/registry.mjs); the stories feed the docs
// playground, the story fixture's accessibility sweep and, from `Default`,
// the VRT baseline.
const meta = {
  title: 'Atoms/Text/Kicker',
  component: 'al-kicker',
  parameters: { status: { type: 'beta' } },
  argTypes: {
    size: { control: 'select', options: ['sm', 'xs'] },
    emphasis: { control: 'select', options: ['neutral', 'primary'] },
    decoration: { control: 'select', options: [undefined, 'brackets', 'slashes'] },
    isBold: { control: 'boolean' }
  },
  render: (args) => html`<al-kicker ${spread(args)} data-testid="kicker">Getting started</al-kicker>`
};
export default meta;

export const Default = { args: {} };

export const Bold = { args: { isBold: true } };

export const ExtraSmall = { args: { size: 'xs' } };

export const Brackets = { args: { decoration: 'brackets' } };

export const Slashes = { args: { decoration: 'slashes' } };

export const Primary = { args: { emphasis: 'primary' } };

/** The kicker's job: an eyebrow over the title it labels. */
export const OverAHeading = {
  render: () => html`
    <al-layout direction="column" gap="xs">
      <al-kicker>Atomic by design</al-kicker>
      <al-heading tagName="h2" variant="lg" isBold>Foundations make atoms</al-heading>
    </al-layout>
  `
};
