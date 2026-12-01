'use client';

import { createComponent, type EventName } from '@lit/react';
import { ALMenuItem as ALWebMenuItem } from '@southleft/al-web-components/components/menu-item';
import register from '@southleft/al-web-components/directives/register';
import React from 'react';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebMenuItem.el, ALWebMenuItem],
  suffix: PackageJson.version
});

export type ALMenuItemSelectEvent = CustomEvent<{ value: string; selected: boolean; item: HTMLElement }>;
export type ALMenuItemExpandEvent = CustomEvent<{ expanded: boolean; item: HTMLElement }>;

export const ALMenuItem = createComponent({
  react: React,
  tagName: elementMap.get(ALWebMenuItem.el),
  elementClass: ALWebMenuItem,
  events: {
    onMenuItemExpand: 'onMenuItemExpand' as EventName<ALMenuItemExpandEvent>,
    onMenuItemSelect: 'onMenuItemSelect' as EventName<ALMenuItemSelectEvent>
  }
});
