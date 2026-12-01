import { html } from 'lit';
import { spread } from '../../directives/spread';
import '../icon/icon';
import { registerIcons } from '../icon/registry';
import { checkCircle, paperPlaneTilt, dotsThreeVertical } from '../icon/glyphs';
import './button';
import '../layout/layout';

// Explicit registration, as production code does it: only these glyphs are bundled.
registerIcons({ 'check-circle': checkCircle, 'paper-plane-tilt': paperPlaneTilt, 'dots-three-vertical': dotsThreeVertical });

export default {
  title: 'Atoms/Button',
  component: 'al-button',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
    layout: 'centered',
    actions: {
      handles: ['click']
    }
  },
  argTypes: {
    type: {
      options: ['button', 'submit', 'reset'],
      control: { type: 'radio' }
    },
    variant: {
      options: ['primary', 'neutral', 'bare', 'secondary', 'tertiary'],
      control: { type: 'radio' }
    },
    size: {
      options: ['sm', 'md', 'lg'],
      control: { type: 'radio' }
    },
    isPill: {
      control: 'boolean'
    },
    target: {
      options: ['_blank', '_self', '_parent', '_top'],
      control: { type: 'radio' }
    },
    href: {
      control: 'text'
    },
    name: {
      control: 'text'
    },
    label: {
      control: 'text'
    },
    value: {
      control: 'text'
    },
    isPressed: {
      options: ['true', 'false', 'mixed'],
      control: { type: 'radio' }
    },
    isDisabled: {
      control: 'boolean'
    },
    isAriaDisabled: {
      control: 'boolean'
    },
    isExpanded: {
      control: 'boolean'
    },
    hideText: {
      control: 'boolean'
    },
    fullWidth: {
      control: 'boolean'
    },
    ariaControls: {
      control: 'text'
    },
    styleModifier: {
      control: 'text'
    }
  }
};

const Template = (args) => html` <al-button ${spread(args)}>Save changes</al-button> `;

const TemplateIconBefore = (args) => html`
  <al-button ${spread(args)}>
    <al-icon name="check-circle" slot="before" data-testid="icon-before"></al-icon>
    Approve
  </al-button>
`;

const TemplateIconAfter = (args) => html`
  <al-button ${spread(args)}>
    Send invite
    <al-icon name="paper-plane-tilt" slot="after" data-testid="icon-after"></al-icon>
  </al-button>
`;

/*
 * The icon-only recipe: hideText + label, the glyph in `before`, and no
 * visible text node. The label is the whole accessible name.
 */
const TemplateIconOnly = (args) => html`
  <al-button ${spread(args)} label="More actions">
    <al-icon name="dots-three-vertical" slot="before" data-testid="icon-before"></al-icon>
  </al-button>
`;

/*
 * `fullWidth` fills its container, so the story gives it a narrow one: a
 * constrained al-layout column rather than a sized wrapper div.
 */
const TemplateFullWidth = (args) => html`
  <al-layout variant="constrained" size="sm">
    <al-button ${spread(args)}>Create account</al-button>
  </al-layout>
`;

export const Default = Template.bind({});
Default.args = {};

/** The defaults spelled out: identical to `Default`, and as valid. */
export const ExplicitDefaults = Template.bind({});
ExplicitDefaults.args = {
  variant: 'primary',
  size: 'md',
  type: 'button'
};

export const DefaultIcon = TemplateIconOnly.bind({});
DefaultIcon.args = {
  hideText: true
};

export const DefaultIconBefore = TemplateIconBefore.bind({});
DefaultIconBefore.args = {};

export const DefaultIconAfter = TemplateIconAfter.bind({});
DefaultIconAfter.args = {};

export const DefaultDisabled = Template.bind({});
DefaultDisabled.args = {
  isDisabled: true
};

export const Secondary = Template.bind({});
Secondary.args = {
  variant: 'secondary'
};

export const SecondaryIcon = TemplateIconOnly.bind({});
SecondaryIcon.args = {
  hideText: true,
  variant: 'secondary'
};

export const SecondaryIconBefore = TemplateIconBefore.bind({});
SecondaryIconBefore.args = {
  variant: 'secondary'
};

export const SecondaryIconAfter = TemplateIconAfter.bind({});
SecondaryIconAfter.args = {
  variant: 'secondary'
};

export const SecondaryDisabled = Template.bind({});
SecondaryDisabled.args = {
  variant: 'secondary',
  isDisabled: true
};

export const Tertiary = Template.bind({});
Tertiary.args = {
  variant: 'tertiary'
};

export const TertiaryIcon = TemplateIconOnly.bind({});
TertiaryIcon.args = {
  hideText: true,
  variant: 'tertiary'
};

export const TertiaryIconBefore = TemplateIconBefore.bind({});
TertiaryIconBefore.args = {
  variant: 'tertiary'
};

export const TertiaryIconAfter = TemplateIconAfter.bind({});
TertiaryIconAfter.args = {
  variant: 'tertiary'
};

export const TertiaryDisabled = Template.bind({});
TertiaryDisabled.args = {
  variant: 'tertiary',
  isDisabled: true
};

export const Bare = Template.bind({});
Bare.args = {
  variant: 'bare'
};

export const BareIcon = TemplateIconOnly.bind({});
BareIcon.args = {
  hideText: true,
  variant: 'bare'
};

export const BareIconBefore = TemplateIconBefore.bind({});
BareIconBefore.args = {
  variant: 'bare'
};

export const BareIconAfter = TemplateIconAfter.bind({});
BareIconAfter.args = {
  variant: 'bare'
};

export const BareDisabled = Template.bind({});
BareDisabled.args = {
  variant: 'bare',
  isDisabled: true
};

export const Neutral = Template.bind({});
Neutral.args = {
  variant: 'neutral'
};

export const NeutralIcon = TemplateIconOnly.bind({});
NeutralIcon.args = {
  hideText: true,
  variant: 'neutral'
};

export const NeutralIconBefore = TemplateIconBefore.bind({});
NeutralIconBefore.args = {
  variant: 'neutral'
};

export const NeutralIconAfter = TemplateIconAfter.bind({});
NeutralIconAfter.args = {
  variant: 'neutral'
};

export const NeutralDisabled = Template.bind({});
NeutralDisabled.args = {
  variant: 'neutral',
  isDisabled: true
};

export const WithFullWidth = TemplateFullWidth.bind({});
WithFullWidth.args = {
  fullWidth: true
};

export const WithHref = () => html`
  <al-button href="https://altitude.pages.dev/docs" target="_blank">Read the docs</al-button>
`;

export const WithSubmit = () =>
  html`<form
    data-testid="form"
    action="#"
    @submit=${(e) => {
      e.preventDefault();
    }}
  >
    <input type="hidden" name="intent" value="publish" />
    <al-layout direction="row" gap="md">
      <al-button data-testid="submit" type="submit">Publish</al-button>
      <al-button data-testid="reset" type="reset" variant="tertiary">Reset</al-button>
    </al-layout>
  </form>`;

/**
 * Toggle buttons as a range picker. Every button keeps the same variant and
 * `isPressed` alone marks the active range: a pressed button renders the
 * selected treatment, so no variant swap is needed. The page owns the state
 * and the `role="group"` wrapper names the set.
 */
export const PressedRange = () => html`
  <div role="group" aria-label="Chart range">
    <al-layout direction="row" gap="xs">
      <al-button size="sm" variant="tertiary" isPressed="true">1D</al-button>
      <al-button size="sm" variant="tertiary" isPressed="false">1W</al-button>
      <al-button size="sm" variant="tertiary" isPressed="false">1M</al-button>
      <al-button size="sm" variant="tertiary" isPressed="false">1Y</al-button>
    </al-layout>
  </div>
`;

/*------------------------------------*\
  #STORYBOOK TESTS
\*------------------------------------*/

export const Small = Template.bind({});
Small.args = {
  size: 'sm',
  variant: 'tertiary'
};

export const Large = Template.bind({});
Large.args = {
  size: 'lg',
  variant: 'tertiary'
};

export const Pill = Template.bind({});
Pill.args = {
  isPill: true
};

export const PillOutline = Template.bind({});
PillOutline.args = {
  isPill: true,
  variant: 'tertiary'
};
