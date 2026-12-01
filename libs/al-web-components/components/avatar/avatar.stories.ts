import { html } from 'lit';
import { spread } from '../../directives/spread';
import '../icon/icon';
import { registerIcons } from '../icon/registry';
import { user } from '../icon/glyphs';
import './avatar';
import { placeholderImages } from '../../fixtures';

registerIcons({ user });

export default {
  title: 'Atoms/Avatar',
  component: 'al-avatar',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
    layout: 'centered'
  },
  argTypes: {
    // Omit variant for the default 40px avatar; 'sm' is the only value.
    variant: {
      control: { type: 'radio' },
      options: ['sm']
    },
    hasBadge: {
      control: 'boolean',
    },
    // Omit badgeVariant for the neutral dot.
    badgeVariant: {
      control: 'radio',
      options: ['success', 'warning', 'danger'],
    },
  },
};

const Template = (args) => html`<al-avatar ${spread(args)}>TC</al-avatar>`;

const TemplateWithIcon = (args) => html`
  <al-avatar ${spread(args)}>
    <al-icon name="user"></al-icon>
  </al-avatar>
`;

const TemplateWithImage = (args) => html`
  <al-avatar ${spread(args)}>
    <img src=${placeholderImages.avatar} alt="Taylor Chen" />
  </al-avatar>
`;

export const Default = Template.bind({});
Default.args = {};

export const WithIcon = TemplateWithIcon.bind({});
WithIcon.args = {};

export const WithImage = TemplateWithImage.bind({});
WithImage.args = {};

export const Small = Template.bind({});
Small.args = {
  variant: 'sm',
};

export const SmallWithIcon = TemplateWithIcon.bind({});
SmallWithIcon.args = {
  ...Small.args,
};

export const SmallWithImage = TemplateWithImage.bind({});
SmallWithImage.args = {
  ...Small.args,
};

export const HasBadge = Template.bind({});
HasBadge.args = {
  hasBadge: true,
  badgeVariant: 'success'
};

export const HasBadgeWithIcon = TemplateWithIcon.bind({});
HasBadgeWithIcon.args = {
  ...HasBadge.args,
};

export const HasBadgeWithImage = TemplateWithImage.bind({});
HasBadgeWithImage.args = {
  ...HasBadge.args,
};

export const HasBadgeSmall = Template.bind({});
HasBadgeSmall.args = {
  ...HasBadge.args,
  ...Small.args,
};

export const HasBadgeSmallWithIcon = TemplateWithIcon.bind({});
HasBadgeSmallWithIcon.args = {
  ...HasBadge.args,
  ...Small.args,
};

export const HasBadgeSmallWithImage = TemplateWithImage.bind({});
HasBadgeSmallWithImage.args = {
  ...HasBadge.args,
  ...Small.args,
};

export const HasBadgeWarning = Template.bind({});
HasBadgeWarning.args = {
  hasBadge: true,
  badgeVariant: 'warning'
};

export const HasBadgeDanger = Template.bind({});
HasBadgeDanger.args = {
  hasBadge: true,
  badgeVariant: 'danger'
};