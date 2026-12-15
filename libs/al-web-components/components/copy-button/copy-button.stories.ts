import { html } from 'lit';
import { spread } from '../../directives/spread';
import './copy-button';
import '../code/code';

// CSF3 object stories (AGENTS.md "Story format"). What reads this file: the
// title's first segment is the docs tier and `parameters.status.type` the
// lifecycle (apps/docs/src/lib/registry.mjs); the stories feed the docs
// playground, the story fixture's accessibility sweep and, from `Default`,
// the VRT baseline.
const meta = {
  title: 'Atoms/Actions/Copy Button',
  component: 'al-copy-button',
  parameters: { status: { type: 'beta' } },
  argTypes: {
    emphasis: { control: 'select', options: ['tertiary', 'bare'] },
    size: { control: 'select', options: ['sm', 'md'] }
  },
  render: (args) => html`<al-copy-button value="pnpm add @southleft/al-web-components" ${spread(args)} data-testid="copy-button"></al-copy-button>`
};
export default meta;

export const Default = { args: {} };

/** The slotted content is the button: a token name that copies itself. */
export const Bare = {
  render: () => html`<al-copy-button emphasis="bare" value="--al-semantic-color-content"><al-code>--al-semantic-color-content</al-code></al-copy-button>`
};
