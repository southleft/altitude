import { html } from 'lit';
import { spread } from '../../directives/spread';
import './text';
import '../layout/layout';

// CSF3 object stories (AGENTS.md "Story format"). What reads this file: the
// title's first segment is the docs tier and `parameters.status.type` the
// lifecycle (apps/docs/src/lib/registry.mjs); the stories feed the docs
// playground, the story fixture's accessibility sweep and, from `Default`,
// the VRT baseline.
const meta = {
  title: 'Atoms/Text/Text',
  component: 'al-text',
  parameters: { status: { type: 'beta' } },
  argTypes: {
    size: { control: 'select', options: ['xs', 'sm', 'md', 'lg'] },
    weight: { control: 'select', options: ['regular', 'medium', 'semibold', 'bold'] },
    emphasis: { control: 'select', options: ['neutral', 'secondary', 'primary'] },
    tagName: { control: 'select', options: ['p', 'span', 'div'] }
  },
  render: (args) =>
    html`<al-text ${spread(args)} data-testid="text">Tokens name intent; the browser's used values are the ground truth.</al-text>`
};
export default meta;

export const Default = { args: {} };

export const Small = { args: { size: 'sm' } };

export const Secondary = { args: { emphasis: 'secondary' } };

export const Semibold = { args: { weight: 'semibold' } };

/** Every size, top to bottom. */
export const Sizes = {
  render: () => html`
    <al-layout direction="column" gap="sm">
      <al-text size="lg">Large body copy, for a short standalone statement.</al-text>
      <al-text>Medium body copy, the default for reading.</al-text>
      <al-text size="sm">Small body copy, for dense panels.</al-text>
      <al-text size="xs">Extra-small body copy, for notes and captions.</al-text>
    </al-layout>
  `
};

/** A span runs inside a line of other text. */
export const Inline = {
  render: () => html`
    <al-text>Saved <al-text tagName="span" weight="semibold">3 minutes ago</al-text> to the draft.</al-text>
  `
};
