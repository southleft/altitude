'use client';

import { createComponent, type EventName } from '@lit/react';
import type { ALMenuItemSelectEvent } from '../MenuItem/MenuItem';
import { ALMenu as ALWebMenu } from '@southleft/al-web-components/components/menu';
import register from '@southleft/al-web-components/directives/register';
import React from 'react';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebMenu.el, ALWebMenu],
  suffix: PackageJson.version
});

/** `onMenuItemSelect` is bubbled from the selected `<al-menu-item>` (its type comes from the MenuItem wrapper). */
export const ALMenu = createComponent({
  react: React,
  tagName: elementMap.get(ALWebMenu.el),
  elementClass: ALWebMenu,
  events: {
    onMenuItemSelect: 'onMenuItemSelect' as EventName<ALMenuItemSelectEvent>
  }
});
