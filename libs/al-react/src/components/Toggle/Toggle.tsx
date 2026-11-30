'use client';

import { createComponent, type EventName } from '@lit/react';
import { ALToggle as ALWebToggle } from '@southleft/al-web-components/components/toggle';
import register from '@southleft/al-web-components/directives/register';
import React from 'react';
import PackageJson from '../../../package.json' with { type: 'json' };

/** `onToggleChange` — fired when the user flips the switch, with its new state. */
export type ToggleChangeEvent = CustomEvent<{ checked: boolean }>;

const elementMap = register({
  elements: [ALWebToggle.el, ALWebToggle],
  suffix: PackageJson.version
});

export const ALToggle = createComponent({
  react: React,
  tagName: elementMap.get(ALWebToggle.el),
  elementClass: ALWebToggle,
  events: {
    onToggleChange: 'onToggleChange' as EventName<ToggleChangeEvent>
  }
});
