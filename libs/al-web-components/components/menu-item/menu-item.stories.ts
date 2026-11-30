import { html } from 'lit';
import { spread } from '../../directives/spread';
import { registerIcons } from '../icon/registry';
import pencilSimple from '../icon/phosphor/pencil-simple';
import package_ from '../icon/phosphor/package';
import '../icon/icon';
import '../menu/menu';
import './menu-item';

// Explicit registration, the production pattern for <al-icon name="…">.
registerIcons({ 'pencil-simple': pencilSimple, package: package_ });

export default {
  title: 'Atoms/Navigation/Menu Item',
  component: 'al-menu-item',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
    layout: 'centered',
    actions: {
      handles: ['onMenuItemSelect', 'onMenuItemExpand'],
    },
    controls: {
      exclude: ['isFocused', 'idx', 'ariaControls', 'menuItemLink', 'menuItemControl', 'menuItemLinkEl', 'menuItemControlEl']
    },
  },
  argTypes: {
    href: {
      control: 'text'
    },
    target: {
      control: { type: 'radio' },
      options: ['_blank', '_self', '_parent', '_top']
    },
    linkTitle: {
      control: 'text'
    },
    isHeader: {
      control: 'boolean'
    },
    isExpanded: {
      control: 'boolean'
    },
    isSelected: {
      control: 'boolean'
    },
    isDisabled: {
      control: 'boolean'
    },
    label: {
      control: 'text'
    },
    groupId: {
      control: 'text'
    },
  },
};

/*
 * Items live in an <al-menu>, which owns keyboard navigation, the tab stop and selection. The
 * story's args apply to the first item.
 */
const Template = (args) => html`
  <al-menu label="Order actions" width="240">
    <al-menu-item value="edit" ${spread(args)}>Edit order</al-menu-item>
    <al-menu-item value="duplicate">Duplicate</al-menu-item>
    <al-menu-item value="cancel">Cancel order</al-menu-item>
  </al-menu>
`;

const TemplateWithIcon = (args) => html`
  <al-menu label="Order actions" width="240">
    <al-menu-item value="edit" ${spread(args)}>
      <al-icon name="pencil-simple" slot="before"></al-icon>
      Edit order
    </al-menu-item>
    <al-menu-item value="duplicate">Duplicate</al-menu-item>
    <al-menu-item value="cancel">Cancel order</al-menu-item>
  </al-menu>
`;

/* A header with a `groupId` collapses the items after it; without one it is only a heading. */
const TemplateHeader = (args) => html`
  <al-menu label="Inventory" width="240">
    <al-menu-item ${spread(args)}>Inventory</al-menu-item>
    <al-menu-item value="all-products">All products</al-menu-item>
    <al-menu-item value="low-stock">Low stock</al-menu-item>
  </al-menu>
`;

const TemplateHeaderWithIcon = (args) => html`
  <al-menu label="Inventory" width="240">
    <al-menu-item ${spread(args)}>
      <al-icon name="package" slot="before"></al-icon>
      Inventory
    </al-menu-item>
    <al-menu-item value="all-products">All products</al-menu-item>
    <al-menu-item value="low-stock">Low stock</al-menu-item>
  </al-menu>
`;

export const Default = Template.bind({});
Default.args = {};

export const DefaultSelected = Template.bind({});
DefaultSelected.args = {
  isSelected: true
};

export const DefaultDisabled = Template.bind({});
DefaultDisabled.args = {
  isDisabled: true
};

export const DefaultWithIcon = TemplateWithIcon.bind({});
DefaultWithIcon.args = {};

export const DefaultWithIconSelected = TemplateWithIcon.bind({});
DefaultWithIconSelected.args = {
  isSelected: true
};

export const DefaultWithIconDisabled = TemplateWithIcon.bind({});
DefaultWithIconDisabled.args = {
  isDisabled: true
};

export const Header = TemplateHeader.bind({});
Header.args = {
  isHeader: true
};

export const HeaderSelected = TemplateHeader.bind({});
HeaderSelected.args = {
  ...Header.args,
  isSelected: true
};

export const HeaderDisabled = TemplateHeader.bind({});
HeaderDisabled.args = {
  ...Header.args,
  isDisabled: true
};

export const HeaderWithIcon = TemplateHeaderWithIcon.bind({});
HeaderWithIcon.args = {
  ...Header.args
};

export const HeaderWithIconSelected = TemplateHeaderWithIcon.bind({});
HeaderWithIconSelected.args = {
  ...Header.args,
  isSelected: true
};

export const HeaderWithIconDisabled = TemplateHeaderWithIcon.bind({});
HeaderWithIconDisabled.args = {
  ...Header.args,
  isDisabled: true
};

/* A collapsed group: only the header shows, with its expand control. */
export const HeaderGroup = TemplateHeader.bind({});
HeaderGroup.args = {
  ...Header.args,
  groupId: 'inventory'
};

export const HeaderGroupExpanded = TemplateHeader.bind({});
HeaderGroupExpanded.args = {
  ...HeaderGroup.args,
  isExpanded: true
};

export const HeaderGroupSelected = TemplateHeader.bind({});
HeaderGroupSelected.args = {
  ...HeaderGroup.args,
  isSelected: true
};

export const HeaderGroupDisabled = TemplateHeader.bind({});
HeaderGroupDisabled.args = {
  ...HeaderGroup.args,
  isDisabled: true
};

export const HeaderGroupWithIcon = TemplateHeaderWithIcon.bind({});
HeaderGroupWithIcon.args = {
  ...HeaderGroup.args
};

export const HeaderGroupWithIconSelected = TemplateHeaderWithIcon.bind({});
HeaderGroupWithIconSelected.args = {
  ...HeaderGroup.args,
  isSelected: true
};

export const HeaderGroupWithIconDisabled = TemplateHeaderWithIcon.bind({});
HeaderGroupWithIconDisabled.args = {
  ...HeaderGroup.args,
  isDisabled: true
};
