import { html } from 'lit';
import { spread } from '../../directives/spread';
import '../icon/icon';
import { caretRight, arrowSquareOut } from '../icon/glyphs';
import { registerIcons } from '../icon/registry';
import './link';

registerIcons({ 'caret-right': caretRight, 'arrow-square-out': arrowSquareOut });

export default {
  title: 'Atoms/Text/Link',
  component: 'al-link',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
    layout: 'centered',
    actions: {
      handles: ['click']
    },
  },
  argTypes: {
    variant: {
      control: { type: 'radio' },
      options: ['xs', 'sm', 'lg'],
      description: 'Text size. Unset renders body-md.'
    },
    target: {
      control: { type: 'radio' },
      options: ['_blank', '_self', '_parent', '_top']
    },
    label: {
      control: 'text'
    },
    ariaLabelledBy: {
      control: 'text'
    },
    linkTitle: {
      control: 'text'
    },
    isDisabled: {
      control: 'boolean'
    },
    styleModifier: {
      control: 'text'
    }
  },
  args: {
    href: '/orders',
  },
};

const Template = (args) => html`<al-link ${spread(args)}>View all orders<al-icon slot="after" name="caret-right"></al-icon></al-link>`;

/** Navigation with a trailing chevron in the `after` slot. */
export const Default = Template.bind({});
Default.args = {};

export const TextOnly = (args) => html`<al-link ${spread(args)}>View all orders</al-link>`;
TextOnly.args = {};

export const XSmall = Template.bind({});
XSmall.args = {
  variant: 'xs',
};

export const Small = Template.bind({});
Small.args = {
  variant: 'sm',
};

export const Large = Template.bind({});
Large.args = {
  variant: 'lg',
};

/** A new tab gets `rel="noopener"` automatically; say so in `linkTitle` or the text. */
export const WithTargetBlank = (args) => html`
  <al-link ${spread(args)}>Read the changelog<al-icon slot="after" name="arrow-square-out"></al-icon></al-link>
`;
WithTargetBlank.args = {
  target: '_blank',
  href: 'https://example.com/changelog',
  linkTitle: 'Opens in a new tab'
};

/** Without `href` the link renders a `button type="button"` for an in-page action. */
export const WithoutHref = (args) => html`<al-link ${spread(args)}>Show details</al-link>`;
WithoutHref.args = {
  href: null
};

/** Disabled: no `href` is rendered, the link is not focusable, and clicks are swallowed. */
export const Disabled = Template.bind({});
Disabled.args = {
  isDisabled: true
};
