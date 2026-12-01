'use client';

import { createComponent, type EventName } from '@lit/react';
import { ALToggleButton as ALWebToggleButton } from '@southleft/al-web-components/components/toggle-button';
import register from '@southleft/al-web-components/directives/register';
import React from 'react';
import PackageJson from '../../../package.json' with { type: 'json' };

/** `onToggleButtonSelect` — `item` is the toggle-button element that became (or stayed) selected. */
export type ToggleButtonSelectEvent = CustomEvent<{ item: ALWebToggleButton; selected: true }>;
/** `onToggleButtonDeselect` — `item` is the toggle-button element that was deselected. */
export type ToggleButtonDeselectEvent = CustomEvent<{ item: ALWebToggleButton; selected: false }>;

const elementMap = register({
  elements: [ALWebToggleButton.el, ALWebToggleButton],
  suffix: PackageJson.version
});

export const ALToggleButton = createComponent({
  react: React,
  tagName: elementMap.get(ALWebToggleButton.el),
  elementClass: ALWebToggleButton,
  events: {
    onToggleButtonDeselect: 'onToggleButtonDeselect' as EventName<ToggleButtonDeselectEvent>,
    onToggleButtonSelect: 'onToggleButtonSelect' as EventName<ToggleButtonSelectEvent>
  }
});
