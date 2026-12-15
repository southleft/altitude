import { html } from 'lit';
import { spread } from '../../directives/spread';
import './callout';

// CSF3 object stories (AGENTS.md "Story format"). What reads this file: the
// title's first segment is the docs tier and `parameters.status.type` the
// lifecycle (apps/docs/src/lib/registry.mjs); the stories feed the docs
// playground, the story fixture's accessibility sweep and, from `Default`,
// the VRT baseline.
const meta = {
  title: 'Atoms/Text/Callout',
  component: 'al-callout',
  parameters: { status: { type: 'beta' } },
  argTypes: {
    size: { control: 'select', options: ['sm', 'xs'] },
    emphasis: { control: 'select', options: ['neutral', 'primary'] }
  },
  render: (args) => html`<al-callout ${spread(args)} data-testid="callout">Registration is only half of a working page: the page must also load the stylesheets.</al-callout>`
};
export default meta;

export const Default = { args: {} };

export const Primary = { args: { emphasis: 'primary' } };

export const ExtraSmall = { args: { size: 'xs' } };
