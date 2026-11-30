'use client';

import { createComponent, type EventName } from '@lit/react';
import { ALAccordionPanel as ALWebAccordionPanel } from '@southleft/al-web-components/components/accordion-panel';
import register from '@southleft/al-web-components/directives/register';
import React from 'react';
import PackageJson from '../../../package.json' with { type: 'json' };

/** `detail` of onAccordionPanelOpen / onAccordionPanelClose (accordion-panel.ts @fires). */
export interface ALAccordionPanelToggleDetail {
  /** The panel's position in its accordion (0 when standalone). */
  index: number;
  /** The panel's new state: true after open, false after close. */
  expanded: boolean;
}

const elementMap = register({
  elements: [ALWebAccordionPanel.el, ALWebAccordionPanel],
  suffix: PackageJson.version
});

export const ALAccordionPanel = createComponent({
  react: React,
  tagName: elementMap.get(ALWebAccordionPanel.el),
  elementClass: ALWebAccordionPanel,
  events: {
    onAccordionPanelClose: 'onAccordionPanelClose' as EventName<CustomEvent<ALAccordionPanelToggleDetail>>,
    onAccordionPanelOpen: 'onAccordionPanelOpen' as EventName<CustomEvent<ALAccordionPanelToggleDetail>>
  }
});