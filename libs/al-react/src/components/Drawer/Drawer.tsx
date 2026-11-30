'use client';

import React from 'react';
import { createComponent, type EventName } from '@lit/react';
import { ALDrawer as ALWebDrawer } from '@southleft/al-web-components/components/drawer';
import register from '@southleft/al-web-components/directives/register';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebDrawer.el, ALWebDrawer],
  suffix: PackageJson.version
});

/** `onDrawerOpen` / `onDrawerClose` / `onDrawerCloseButton`: the drawer's new open state. */
export type ALDrawerToggleEvent = CustomEvent<{ active: boolean }>;

export const ALDrawer = createComponent({
  react: React,
  tagName: elementMap.get(ALWebDrawer.el),
  elementClass: ALWebDrawer,
  events: {
    onDrawerClose: 'onDrawerClose' as EventName<ALDrawerToggleEvent>,
    onDrawerCloseButton: 'onDrawerCloseButton' as EventName<ALDrawerToggleEvent>,
    onDrawerOpen: 'onDrawerOpen' as EventName<ALDrawerToggleEvent>
  }
});
