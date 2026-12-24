// The two page stylesheets, in this order: the project's tokens win over main's. Imported rather than
// linked, so a static build carries them.
import '../../libs/al-web-components/styles/main.scss';
import '../../libs/al-web-components/styles/dist/css/project/altitude.css';
import { html } from 'lit';
import { ALTheme } from '../../libs/al-web-components/components/theme/theme';

// Mirrors story-fixture/src/main.ts: define <al-theme> unconditionally.
if (customElements.get(ALTheme.el) === undefined) customElements.define(ALTheme.el, ALTheme);

/** @type {import('@storybook/web-components-vite').Preview} */
export default {
  globalTypes: {
    alMode: {
      description: 'data-al-mode on <html> (and <al-theme mode>)',
      toolbar: {
        title: 'Mode',
        icon: 'mirror',
        items: [
          { value: 'light', title: 'Light', icon: 'sun' },
          { value: 'dark', title: 'Dark', icon: 'moon' },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { alMode: 'dark' },
  parameters: {
    controls: { expanded: true },
    options: {
      storySort: { order: ['Welcome', 'Live demos', 'Patterns', '*'] },
    },
  },
  decorators: [
    (story, context) => {
      const mode = context.globals.alMode === 'light' ? 'light' : 'dark';
      // A real page sets the mode on <html>: <al-theme> is display: contents and paints no box.
      document.documentElement.setAttribute('data-al-mode', mode);
      return html`<al-theme mode=${mode}>${story()}</al-theme>`;
    },
  ],
};
