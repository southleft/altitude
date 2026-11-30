'use client';

import React from 'react';
import { createComponent, type EventName } from '@lit/react';
import { ALDialog as ALWebDialog } from '@southleft/al-web-components/components/dialog';
import register from '@southleft/al-web-components/directives/register';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebDialog.el, ALWebDialog],
  suffix: PackageJson.version
});

/** `onDialogOpen` / `onDialogClose`: the dialog opened (`active: true`) or closed (`false`); `item` is the dialog element. */
export type ALDialogToggleEvent = CustomEvent<{ active: boolean; item: HTMLElement }>;
/** `onDialogCloseButton`: the close (×) button was used (after `onDialogClose`). */
export type ALDialogCloseButtonEvent = CustomEvent<{ active: boolean; item: HTMLElement; originalEvent: MouseEvent }>;

export const ALDialog = createComponent({
  react: React,
  tagName: elementMap.get(ALWebDialog.el),
  elementClass: ALWebDialog,
  events: {
    onDialogClose: 'onDialogClose' as EventName<ALDialogToggleEvent>,
    onDialogCloseButton: 'onDialogCloseButton' as EventName<ALDialogCloseButtonEvent>,
    onDialogOpen: 'onDialogOpen' as EventName<ALDialogToggleEvent>
  }
});
