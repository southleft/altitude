import { html } from 'lit';
import { spread } from '../../directives/spread';
import './tab-panel';
import { loremParagraphs } from '../../fixtures';
import '../button/button';
import '../tab/tab';
import '../tabs/tabs';
import '../text-block/text-block';

/*
 * <al-tab-panel> belongs inside <al-tabs> with slot="panel"; the parent shows
 * the panel at its activeIndex and hides the rest. The Default story shows
 * that; Standalone forces one panel visible on its own to preview the content
 * area.
 */
export default {
  title: 'Atoms/Tab Panel',
  component: 'al-tab-panel',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' }
  },
  argTypes: {
    isActive: {
      control: 'boolean',
    },
  }
};

export const Default = () => html`
  <al-tabs>
    <al-tab>Summary</al-tab>
    <al-tab>Details</al-tab>
    <al-tab-panel slot="panel">
      <al-text-block>
        ${loremParagraphs(2, 'tab-panel').map((p) => html`<p>${p}</p>`)}
      </al-text-block>
      <al-button>Edit summary</al-button>
    </al-tab-panel>
    <al-tab-panel slot="panel">
      <al-text-block><p>Details for the selected record.</p></al-text-block>
    </al-tab-panel>
  </al-tabs>
`;

const Template = (args) => html`
<al-tab-panel ${spread(args)}>
  <al-text-block>
    ${loremParagraphs(2, 'tab-panel').map((p) => html`<p>${p}</p>`)}
  </al-text-block>
  <al-button>Button</al-button>
</al-tab-panel>
`;

export const Standalone = Template.bind({});
Standalone.args = {
  isActive: true
};
