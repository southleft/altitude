import { html } from 'lit';
import { spread } from '../../directives/spread';
import './code-block';

// CSF3 object stories (AGENTS.md "Story format"). What reads this file: the
// title's first segment is the docs tier and `parameters.status.type` the
// lifecycle (apps/docs/src/lib/registry.mjs); the stories feed the docs
// playground, the story fixture's accessibility sweep and, from `Default`,
// the VRT baseline.
const meta = {
  title: 'Atoms/Text/Code Block',
  component: 'al-code-block',
  parameters: { status: { type: 'beta' } },
  argTypes: {
    size: { control: 'select', options: ['md', 'sm'] },
    hasCopy: { control: 'boolean' },
    label: { control: 'text' }
  },
  render: (args) => html`<al-code-block ${spread(args)} data-testid="code-block">&lt;al-button variant="primary"&gt;Save&lt;/al-button&gt;</al-code-block>`
};
export default meta;

export const Default = { args: {} };

export const WithLabelAndCopy = { args: { label: 'HTML', hasCopy: true } };

export const Small = { args: { size: 'sm' } };

/** Dark in a light page, through the colour-scheme axis. */
export const Dark = {
  render: () => html`<al-code-block data-al-color-scheme="dark" label="Install" hasCopy>pnpm add @southleft/al-web-components</al-code-block>`
};
