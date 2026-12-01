'use client';

import { createComponent, type EventName } from '@lit/react';
import { ALPopover as ALWebPopover } from '@southleft/al-web-components/components/popover';
import register from '@southleft/al-web-components/directives/register';
import React from 'react';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebPopover.el, ALWebPopover],
  suffix: PackageJson.version
});

export type ALPopoverToggleEvent = CustomEvent<{ active: boolean }>;

export const ALPopover = createComponent({
  react: React,
  tagName: elementMap.get(ALWebPopover.el),
  elementClass: ALWebPopover,
  events: {
    onPopoverClose: 'onPopoverClose' as EventName<ALPopoverToggleEvent>,
    onPopoverCloseButton: 'onPopoverCloseButton' as EventName<ALPopoverToggleEvent>,
    onPopoverOpen: 'onPopoverOpen' as EventName<ALPopoverToggleEvent>
  }
});
