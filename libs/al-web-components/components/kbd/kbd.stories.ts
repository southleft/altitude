import { html } from 'lit';
import { spread } from '../../directives/spread';
import './kbd';
import '../text/text';

// CSF3 object stories (AGENTS.md "Story format"). What reads this file: the
// title's first segment is the docs tier and `parameters.status.type` the
// lifecycle (apps/docs/src/lib/registry.mjs); the stories feed the docs
// playground, the story fixture's accessibility sweep and, from `Default`,
// the VRT baseline.
const meta = {
  title: 'Atoms/Text/Kbd',
  component: 'al-kbd',
  parameters: { status: { type: 'beta' } },
  argTypes: {
    size: { control: 'select', options: ['xs', 'sm'] }
  },
  render: (args) => html`<al-kbd ${spread(args)} data-testid="kbd">Enter</al-kbd>`
};
export default meta;

export const Default = { args: {} };

/** A shortcut in a sentence: one key cap per key, the separator as text. */
export const Shortcut = {
  render: () => html`<al-text size="sm">Press <al-kbd>Ctrl</al-kbd>+<al-kbd>Alt</al-kbd>+<al-kbd>Space</al-kbd> to open the results.</al-text>`
};
