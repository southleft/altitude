'use client';

import { createComponent, type EventName } from '@lit/react';
import { ALToggleButtonGroup as ALWebToggleButtonGroup } from '@southleft/al-web-components/components/toggle-button-group';
import type { ALToggleButton } from '@southleft/al-web-components/components/toggle-button';
import register from '@southleft/al-web-components/directives/register';
import React from 'react';
import PackageJson from '../../../package.json' with { type: 'json' };

/** `onToggleButtonGroupChange` — `value` is the selected button's value (its text when it has none), `item` the button. */
export type ToggleButtonGroupChangeEvent = CustomEvent<{ value: string; item: ALToggleButton }>;

const elementMap = register({
  elements: [ALWebToggleButtonGroup.el, ALWebToggleButtonGroup],
  suffix: PackageJson.version
});

export const ALToggleButtonGroup = createComponent({
  react: React,
  tagName: elementMap.get(ALWebToggleButtonGroup.el),
  elementClass: ALWebToggleButtonGroup,
  events: {
    onToggleButtonGroupChange: 'onToggleButtonGroupChange' as EventName<ToggleButtonGroupChangeEvent>
  }
});
