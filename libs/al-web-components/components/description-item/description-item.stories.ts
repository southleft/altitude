import { html } from 'lit';
import { spread } from '../../directives/spread';
import './description-item';
import '../description-list/description-list';

// CSF3 object stories (AGENTS.md "Story format"). What reads this file: the
// title's first segment is the docs tier and `parameters.status.type` the
// lifecycle (apps/docs/src/lib/registry.mjs); the stories feed the docs
// playground, the story fixture's accessibility sweep and, from `Default`,
// the VRT baseline.
const meta = {
  title: 'Atoms/Description Item',
  component: 'al-description-item',
  parameters: { status: { type: 'beta' } },
  argTypes: {
    term: { control: 'text' }
  },
  render: (args) => html`<al-description-list><al-description-item term="Owner" ${spread(args)} data-testid="description-item">T. Chen</al-description-item></al-description-list>`
};
export default meta;

export const Default = { args: {} };
