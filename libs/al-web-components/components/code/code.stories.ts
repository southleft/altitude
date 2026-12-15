import { html } from 'lit';
import { spread } from '../../directives/spread';
import './code';
import '../text/text';

// CSF3 object stories (AGENTS.md "Story format"). What reads this file: the
// title's first segment is the docs tier and `parameters.status.type` the
// lifecycle (apps/docs/src/lib/registry.mjs); the stories feed the docs
// playground, the story fixture's accessibility sweep and, from `Default`,
// the VRT baseline.
const meta = {
  title: 'Atoms/Text/Code',
  component: 'al-code',
  parameters: { status: { type: 'beta' } },
  argTypes: {
    size: { control: 'select', options: ['xs', 'sm'] },
    hasBackground: { control: 'boolean' }
  },
  render: (args) => html`<al-code ${spread(args)} data-testid="code">--al-semantic-color-content</al-code>`
};
export default meta;

export const Default = { args: {} };

export const WithBackground = { args: { hasBackground: true } };

export const Small = { args: { size: 'sm' } };

/** The code's job: one literal inside a line of prose. */
export const InProse = {
  render: () => html`
    <al-text emphasis="secondary">
      Set <al-code hasBackground>data-al-color-scheme</al-code> on <al-code hasBackground>&lt;html&gt;</al-code> to pick the
      scheme.
    </al-text>
  `
};
