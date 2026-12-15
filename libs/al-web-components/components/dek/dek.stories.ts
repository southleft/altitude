import { html } from 'lit';
import { spread } from '../../directives/spread';
import './dek';
import '../heading/heading';
import '../kicker/kicker';
import '../layout/layout';

// CSF3 object stories (AGENTS.md "Story format"). What reads this file: the
// title's first segment is the docs tier and `parameters.status.type` the
// lifecycle (apps/docs/src/lib/registry.mjs); the stories feed the docs
// playground, the story fixture's accessibility sweep and, from `Default`,
// the VRT baseline.
const meta = {
  title: 'Atoms/Text/Dek',
  component: 'al-dek',
  parameters: { status: { type: 'beta' } },
  argTypes: {
    size: { control: 'select', options: ['md', 'lg'] }
  },
  render: (args) =>
    html`<al-dek ${spread(args)} data-testid="dek"
      >Three tiers of design tokens, light and dark themes, and the components built on them.</al-dek
    >`
};
export default meta;

export const Default = { args: {} };

export const Large = { args: { size: 'lg' } };

/** The dek's job: the lede under the title, with the kicker above it. */
export const UnderAHeading = {
  render: () => html`
    <al-layout direction="column" gap="sm">
      <al-kicker emphasis="primary">Foundations</al-kicker>
      <al-heading tagName="h2" variant="lg" isBold>Design tokens</al-heading>
      <al-dek>Every colour, size and duration the components use, named for its intent and built for both themes.</al-dek>
    </al-layout>
  `
};
