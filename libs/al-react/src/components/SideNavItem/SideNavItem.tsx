'use client';

import React from 'react';
import { createComponent, type EventName } from '@lit/react';
import { ALSideNavItem as ALWebSideNavItem } from '@southleft/al-web-components/components/side-nav-item';
import register from '@southleft/al-web-components/directives/register';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebSideNavItem.el, ALWebSideNavItem],
  suffix: PackageJson.version
});

/**
 * `onSideNavItemSelect`: the activated item. `originalEvent` is the click, so a client-side router
 * can call `e.detail.originalEvent.preventDefault()` on a link item and route instead.
 */
export type ALSideNavItemSelectEvent = CustomEvent<{
  value: string;
  href: string;
  item: HTMLElement;
  originalEvent: MouseEvent;
}>;

export const ALSideNavItem = createComponent({
  react: React,
  tagName: elementMap.get(ALWebSideNavItem.el),
  elementClass: ALWebSideNavItem,
  events: {
    onSideNavItemSelect: 'onSideNavItemSelect' as EventName<ALSideNavItemSelectEvent>
  }
});
