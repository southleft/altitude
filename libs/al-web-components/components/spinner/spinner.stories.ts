import { html } from 'lit';
import { spread } from '../../directives/spread';
import './spinner';

/*
 * The spinner is an overlay: it centres on its nearest positioned ancestor and
 * takes no space itself, so these stories render it at zero height on their
 * own. In a page, place it inside the region that is loading (give that region
 * position: relative) and set aria-busy="true" on the region while it loads.
 */
export default {
  title: 'Atoms/Spinner',
  component: 'al-spinner',
  tags: [ 'autodocs' ],
  parameters: { status: { type: 'beta' } }
};

export const Default = (args) => html` <al-spinner label="Loading orders" ${spread(args)}></al-spinner> `;

export const Small = () => html` <al-spinner ?small="${true}" label="Loading orders"></al-spinner> `;

export const Inverted = () => html`<al-spinner ?inverted="${true}" label="Loading orders"></al-spinner>`;
Inverted.parameters = {
  backgrounds: { default: 'dark' }
};
