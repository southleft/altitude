import { html } from 'lit';
import { spread } from '../../directives/spread';
import './logo';

export default {
  title: 'Atoms/Logo',
  component: 'al-logo',
  parameters: { status: { type: 'beta' } },
  tags: [ 'autodocs' ],
};

/* The default story is the example agents receive: a home link with a tagline. */
const Template = (args) => html`<al-logo href="/" ${spread(args)}>By Southleft</al-logo>`;

export const Default = Template.bind({});
Default.args = {};

const TemplateSouthleft = (args) => html`<al-logo href="/" ${spread(args)}></al-logo>`;
export const Southleft = TemplateSouthleft.bind({});
Southleft.args = {
  variant: 'southleft'
};
