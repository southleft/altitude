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
import './select';

registerIcons({ question, 'warning-circle': warningCircle });

/*
 * Each option is <al-list-item value="…">Text</al-list-item>. The select's
 * `value` is the chosen option's value ("aus"); the field shows its text
 * ("Austin"), which is also `selectedLabel`.
 */
const warehouses = [
  { value: 'all', label: 'All warehouses' },
  { value: 'aus', label: 'Austin' },
  { value: 'rno', label: 'Reno' },
  { value: 'cmh', label: 'Columbus' },
  { value: 'phl', label: 'Philadelphia' },
  { value: 'sea', label: 'Seattle' }
];

const suppliers = [
  'Acme Supply', 'Northwind Traders', 'Globex', 'Initech', 'Umbrella Logistics', 'Stark Components',
  'Wayne Freight', 'Cyberdyne Parts', 'Soylent Foods', 'Hooli Hardware', 'Vandelay Industries', 'Wonka Packaging'
].map((label) => ({ value: label.toLowerCase().replace(/\s+/g, '-'), label }));

export default {
  title: 'Atoms/Form/Select',
  component: 'al-select',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
    layout: 'centered',
    actions: {
      handles: ['onSelectChange', 'onSelectOpen', 'onSelectClose']
    }
  },
  args: {
    label: 'Warehouse',
    fieldNote: 'Stock levels are shown for this warehouse.',
    placeholder: 'Choose a warehouse'
  }
};

const Template = (args) => html`
  <al-select ${spread(args)}>
    <al-list>${warehouses.map((item) => html`<al-list-item value=${item.value}>${item.label}</al-list-item>`)}</al-list>
  </al-select>
`;

export const Default = Template.bind({});
Default.args = {};

/** `value` is the option's value, not its text. */
export const Filled = Template.bind({});
Filled.args = {
  value: 'aus'
};

export const Error = Template.bind({});
Error.args = {
  isError: true,
  errorNote: 'Choose a warehouse to continue.',
};

export const Disabled = Template.bind({});
Disabled.args = {
  isDisabled: true
};

export const Required = Template.bind({});
Required.args = {
  isRequired: true
};

export const RequiredHiddenLabel = Template.bind({});
RequiredHiddenLabel.args = {
  hideLabel: true,
  isRequired: true
};

export const Optional = Template.bind({});
Optional.args = {
  isOptional: true
};

export const HiddenLabel = Template.bind({});
HiddenLabel.args = {
  hideLabel: true
};

const TemplateSlottedFieldNote = (args) => html`
  <al-select ${spread(args)}>
    <al-list>${warehouses.map((item) => html`<al-list-item value=${item.value}>${item.label}</al-list-item>`)}</al-list>
    <al-field-note slot="field-note"><al-icon name="question"></al-icon>Stock levels are shown for this warehouse.</al-field-note>
  </al-select>`;

export const SlottedFieldNote = TemplateSlottedFieldNote.bind({});
SlottedFieldNote.args = {};

const TemplateSlottedErrorNote = (args) => html`
  <al-select ${spread(args)}>
    <al-list>${warehouses.map((item) => html`<al-list-item value=${item.value}>${item.label}</al-list-item>`)}</al-list>
    <al-field-note slot="error"><al-icon name="warning-circle"></al-icon>Choose a warehouse to continue.</al-field-note>
  </al-select>`;

export const SlottedErrorNote = TemplateSlottedErrorNote.bind({});
SlottedErrorNote.args = {
  isError: true,
  fieldNote: false,
};

const TemplateAlignment = (args) => html`
  <div style="display: flex; height: 90vh; max-height: 600px; align-items: flex-end;">
    <al-select ${spread(args)}>
      <al-list>${warehouses.map((item) => html`<al-list-item value=${item.value}>${item.label}</al-list-item>`)}</al-list>
    </al-select>
  </div>
`;

export const WithAlignTop = TemplateAlignment.bind({});
WithAlignTop.args = {
  align: 'top'
};

export const WithAlignAuto = TemplateAlignment.bind({});
WithAlignAuto.args = {};

const TemplateWithSearch = (args) => html`
  <al-select ${spread(args)}>
    <al-list>${suppliers.map((item) => html`<al-list-item value=${item.value}>${item.label}</al-list-item>`)}</al-list>
  </al-select>
`;

/** A long list with a filter box: typing hides the options that do not match. */
export const WithSearch = TemplateWithSearch.bind({});
WithSearch.args = {
  label: 'Supplier',
  placeholder: 'Any supplier',
  fieldNote: 'Type in the panel to filter the list.',
  hasSearch: true,
};

/*
 * An order ticket: a select inside an al-card, which clips its overflow. The open panel renders in
 * the top layer, anchored to the field, so it shows in full past the card's edge and above the
 * next card. (In a browser without the Popover API it falls back to the clipped panel.)
 */
const TemplateInsideACard = (args) => html`
  <al-layout variant="constrained" size="sm">
    <al-layout gap="md">
      <al-card>
        <al-heading slot="header" tagName="h2" variant="sm">Trade AAPL</al-heading>
        <al-select ${spread(args)}>
          <al-list>
            <al-list-item value="market">Market</al-list-item>
            <al-list-item value="limit">Limit</al-list-item>
            <al-list-item value="stop">Stop</al-list-item>
            <al-list-item value="stop-limit">Stop limit</al-list-item>
          </al-list>
        </al-select>
      </al-card>
      <al-card>
        <al-text-block><p>Buying power: $24,180.00</p></al-text-block>
      </al-card>
    </al-layout>
  </al-layout>
`;

export const InsideACard = TemplateInsideACard.bind({});
InsideACard.args = {
  label: 'Order type',
  value: 'limit',
  fieldNote: false,
  isActiveDropdown: true
};
