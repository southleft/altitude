import { html } from 'lit';
import { spread } from '../../directives/spread';
import '../icon/icon';
import { creditCard, receipt, shoppingCart, truck } from '../icon/glyphs';
import { registerIcons } from '../icon/registry';
import '../stepper-item/stepper-item';
import './stepper';

registerIcons({ 'credit-card': creditCard, receipt, 'shopping-cart': shoppingCart, truck });

export default {
  title: 'Molecules/Navigation/Stepper',
  component: 'al-stepper',
  tags: [ 'autodocs' ],
  parameters: {
    status: {
      type: 'beta'
    }
  },
  argTypes: {
    // `variant` has one value; leaving it unset is the row layout.
    variant: {
      control: { type: 'select' },
      options: [undefined, 'vertical']
    }
  }
};

/*
 * A checkout in progress: step 1 done, step 2 current, steps 3-4 to come. The
 * stepper numbers the items itself; the page sets isComplete / isActive as the
 * user advances (the stepper is display-only and fires no events).
 */
const Template = (args) => html`
  <al-stepper ${spread(args)}>
    <al-stepper-item ?isComplete=${true}>
      <al-icon slot="icon" name="shopping-cart"></al-icon>Cart
      <span slot="description">3 items</span>
    </al-stepper-item>
    <al-stepper-item ?isActive=${true}>
      <al-icon slot="icon" name="truck"></al-icon>Shipping
      <span slot="description">Address and delivery</span>
    </al-stepper-item>
    <al-stepper-item>
      <al-icon slot="icon" name="credit-card"></al-icon>Payment
      <span slot="description">Card or invoice</span>
    </al-stepper-item>
    <al-stepper-item>
      <al-icon slot="icon" name="receipt"></al-icon>Review
      <span slot="description">Confirm the order</span>
    </al-stepper-item>
  </al-stepper>
`;

export const Default = Template.bind({});
Default.args = {};

export const Vertical = Template.bind({});
Vertical.args = {
  variant: 'vertical'
};
