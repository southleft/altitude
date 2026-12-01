import { html } from 'lit';
import { spread } from '../../directives/spread';
import '../icon/icon';
import { registerIcons } from '../icon/registry';
import { fileText } from '../icon/glyphs';
import './breadcrumbs-item';

registerIcons({ 'file-text': fileText });

export default {
  title: 'Atoms/Navigation/Breadcrumbs Item',
  component: 'al-breadcrumbs-item',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
    actions: {
      handles: ['click']
    },
    controls: {
      exclude: ['isTruncated']
    },
  },
  argTypes: {
    href: {
      control: 'text'
    },
    target: {
      control: 'radio',
      options: ['_blank' , '_self' , '_parent' , '_top']
    },
    isCurrent: {
      control: 'boolean'
    },
    hasSeparator: {
      control: 'boolean'
    }
  }
};

/*
 * Standalone items, outside an al-breadcrumbs trail, so isCurrent and
 * hasSeparator are set by hand here; inside al-breadcrumbs the parent sets them.
 */
const Template = (args) => html`
  <al-breadcrumbs-item ${spread(args)}>
    <al-icon name="file-text"></al-icon>Release notes
  </al-breadcrumbs-item>
`;
export const Default = Template.bind({});
Default.args = {
  href: '/docs/release-notes'
};

export const Current = Template.bind({});
Current.args = {
  isCurrent: true
};

export const HasSeparator = Template.bind({});
HasSeparator.args = {
  href: '/docs/release-notes',
  hasSeparator: true
};

export const WithHref = Template.bind({});
WithHref.args = {
  href: 'https://altitude.pages.dev/docs',
  target: '_blank'
};

export const WithTargetSelf = Template.bind({});
WithTargetSelf.args = {
  href: '/docs/release-notes',
  target: '_self'
};
