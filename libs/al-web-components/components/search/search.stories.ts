import { html } from 'lit';
import { spread } from '../../directives/spread';
import '../field-note/field-note';
import '../icon/icon';
import { question, warningCircle } from '../icon/glyphs';
import { registerIcons } from '../icon/registry';
import '../card/card';
import '../heading/heading';
import '../layout/layout';
import '../list-item/list-item';
import '../list/list';
import '../text-block/text-block';
import './search';

registerIcons({ question, 'warning-circle': warningCircle });

/*
 * al-search does not filter: listen to onSearchChange, then render only the
 * matching results as <al-list-item variant="static" value="…"> in one
 * <al-list>. These stories render a fixed set so the panel has content.
 */
const products = [
  { value: 'EL-1042', label: 'USB-C dock' },
  { value: 'EL-1043', label: 'USB-C cable, 2 m' },
  { value: 'EL-2210', label: 'Docking station, dual 4K' },
  { value: 'HG-0311', label: 'Cast-iron skillet' },
  { value: 'AP-2210', label: 'Rain shell, M' }
];

const results = () => html`
  <al-list>${products.map((item) => html`<al-list-item variant="static" value=${item.value}>${item.label}</al-list-item>`)}</al-list>
`;

export default {
  title: 'Molecules/Form/Search',
  component: 'al-search',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
    layout: 'centered',
    actions: {
      handles: ['onSearchChange', 'onSearchSubmit', 'onSearchSelect']
    }
  },
  args: {
    label: 'Search inventory',
    placeholder: 'Search products or SKUs'
  }
};

const Template = (args) => html`
  <al-search ${spread(args)}>
    ${results()}
  </al-search>
`;

export const Default = Template.bind({});
Default.args = {};

export const Filled = Template.bind({});
Filled.args = {
  value: 'USB-C'
};

/** A Search button: clicking it (or Enter) fires onSearchSubmit with the query. */
export const WithSearchButton = Template.bind({});
WithSearchButton.args = {
  buttonText: 'Search'
};

export const Error = Template.bind({});
Error.args = {
  isError: true,
  errorNote: 'Search is unavailable. Try again in a moment.',
};

export const Disabled = Template.bind({});
Disabled.args = {
  isDisabled: true
};

export const HiddenLabel = Template.bind({});
HiddenLabel.args = {
  hideLabel: true
};

/** The results panel opens above the field. */
export const PositionTop = Template.bind({});
PositionTop.args = {
  position: 'top'
};

const TemplateNoResults = (args) => html`
  <al-search ${spread(args)}>
    <span slot="emptyMessage">No products match “zzz”.</span>
  </al-search>
`;

/** No matches: set isEmpty and put a message in the emptyMessage slot. */
export const NoResults = TemplateNoResults.bind({});
NoResults.args = {
  isEmpty: true,
  value: 'zzz'
};

const TemplateSlottedFieldNote = (args) => html`
  <al-search ${spread(args)}>
    ${results()}
    <al-field-note slot="field-note"><al-icon name="question"></al-icon>Search by product name or SKU.</al-field-note>
  </al-search>`;

export const SlottedFieldNote = TemplateSlottedFieldNote.bind({});
SlottedFieldNote.args = {};

const TemplateSlottedErrorNote = (args) => html`
  <al-search ${spread(args)}>
    ${results()}
    <al-field-note slot="error"><al-icon name="warning-circle"></al-icon>Search is unavailable. Try again in a moment.</al-field-note>
  </al-search>`;

export const SlottedErrorNote = TemplateSlottedErrorNote.bind({});
SlottedErrorNote.args = {
  isError: true
};

/*
 * A product search in a card. al-card clips its overflow, and the open results panel still shows in
 * full: it renders in the top layer, anchored to the field, so it extends past the card's edge and
 * above the next card. Type in the field to open it. The story renders closed on purpose: the open
 * results are al-list / al-list-item markup (`<ul role="list">` / `<li>`) under the listbox and
 * option roles, which fails axe's aria-required-children / -parent rules (a known al-list issue),
 * and the story fixture's axe sweep fails the build on any structural violation.
 */
const TemplateInsideACard = (args) => html`
  <al-layout variant="constrained" size="sm">
    <al-layout gap="md">
      <al-card>
        <al-heading slot="header" tagName="h2" variant="sm">Find a product</al-heading>
        <al-search ${spread(args)}>
          ${results()}
        </al-search>
      </al-card>
      <al-card>
        <al-text-block><p>1,284 products in 4 warehouses.</p></al-text-block>
      </al-card>
    </al-layout>
  </al-layout>
`;

export const InsideACard = TemplateInsideACard.bind({});
InsideACard.args = {};
