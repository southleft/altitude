'use client';

import React from 'react';
import { createComponent, type EventName } from '@lit/react';
import { ALSideNav as ALWebSideNav } from '@southleft/al-web-components/components/side-nav';
import register from '@southleft/al-web-components/directives/register';
import PackageJson from '../../../package.json' with { type: 'json' };
import type { ALSideNavItemSelectEvent } from '../SideNavItem/SideNavItem.js';

const elementMap = register({
  elements: [ALWebSideNav.el, ALWebSideNav],
  suffix: PackageJson.version
});

/** `onSideNavOpen` / `onSideNavClose`: the off-canvas panel's new open state (below lg). */
export type ALSideNavToggleEvent = CustomEvent<{ active: boolean }>;

/** `onSideNavCollapse` / `onSideNavExpand`: whether the nav is now the icon rail. */
export type ALSideNavCollapseEvent = CustomEvent<{ collapsed: boolean }>;

export const ALSideNav = createComponent({
  react: React,
  tagName: elementMap.get(ALWebSideNav.el),
  elementClass: ALWebSideNav,
  events: {
    onSideNavClose: 'onSideNavClose' as EventName<ALSideNavToggleEvent>,
    onSideNavCollapse: 'onSideNavCollapse' as EventName<ALSideNavCollapseEvent>,
    onSideNavExpand: 'onSideNavExpand' as EventName<ALSideNavCollapseEvent>,
    // Bubbled from the items, so one handler on the nav routes every destination.
    onSideNavItemSelect: 'onSideNavItemSelect' as EventName<ALSideNavItemSelectEvent>,
    onSideNavOpen: 'onSideNavOpen' as EventName<ALSideNavToggleEvent>
  }
});
