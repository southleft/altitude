import { html } from 'lit';
import { spread } from '../../directives/spread';
import './focus-trap';
import '../button/button';
import '../input/input';
import '../layout/layout';
import '../dialog/dialog';
import '../tab/tab';
import '../tabs/tabs';
import '../tab-panel/tab-panel';
import '../text-block/text-block';

export default {
  title: 'Atoms/Focus Trap',
  component: 'al-focus-trap',
  parameters: { status: { type: 'beta' } },
  // `'!autodocs'` hid this meta from the retired Storybook's sidebar. Nothing
  // reads the tag any more; it stays as a marker that this is an internal
  // primitive of dialog, drawer, popover and command palette. The component is
  // still exported from `bundle.ts`.
  tags: [ '!autodocs' ]
};

const Template = (args) => html`
  <al-dialog ${spread(args)} ?isActive=${true} ?disableClickOutside=${true} heading="Edit product">
    <al-tabs variant="stretch">
      <al-tab>Details</al-tab>
      <al-tab>Pricing</al-tab>
      <al-tab>Stock</al-tab>
      <al-tab-panel slot="panel">
        <al-layout gap="md">
          <al-input label="Product name" value="Trail runner 2"></al-input>
          <al-input label="SKU" value="TR-2-BLK-42"></al-input>
        </al-layout>
      </al-tab-panel>
      <al-tab-panel slot="panel">
        <al-input label="Unit price" type="number" value="129"></al-input>
      </al-tab-panel>
      <al-tab-panel slot="panel">
        <al-text-block>Stock levels are synced from the warehouse every 15 minutes.</al-text-block>
      </al-tab-panel>
    </al-tabs>
    <al-layout slot="footer" direction="row" justify="end" gap="sm" grow>
      <al-button variant="tertiary">Cancel</al-button>
      <al-button>Save changes</al-button>
    </al-layout>
  </al-dialog>
`;

/**
 * The trap on its own. Every other story here puts it inside a dialog, which is
 * its usual home — but that meant the documented default never rendered an
 * `<al-focus-trap>` at all, so the generated docs page had no example to show.
 *
 * Tab through the buttons: focus cycles inside the trap rather than escaping to
 * the page behind it. Releasing the trap (removing `isActive`) does not move
 * focus; a surface you build on it must restore focus and handle Escape itself.
 */
export const Default = (args) => html`
  <al-focus-trap ${spread(args)} ?isActive=${true}>
    <al-layout direction="row" gap="sm" align="center">
      <al-button variant="tertiary">Cancel</al-button>
      <al-button>Continue</al-button>
    </al-layout>
  </al-focus-trap>
`;
Default.args = {};

/** The trap inside `al-dialog`, which adds the role, Escape handling and focus restore. */
export const InsideDialog = Template.bind({});
InsideDialog.args = {};
