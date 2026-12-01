'use client';

import { createComponent, type EventName } from '@lit/react';
import { ALAlert as ALWebAlert } from '@southleft/al-web-components/components/alert';
import register from '@southleft/al-web-components/directives/register';
import React from 'react';
import PackageJson from '../../../package.json' with { type: 'json' };

/** `detail` of the alert's unprefixed `open` / `close` events (alert.ts @fires). */
export interface ALAlertToggleDetail {
  /** The alert's new visibility: true after open, false after close. */
  active: boolean;
}

const elementMap = register({
  elements: [ALWebAlert.el, ALWebAlert],
  suffix: PackageJson.version
});

export const ALAlert = createComponent({
  react: React,
  tagName: elementMap.get(ALWebAlert.el),
  elementClass: ALWebAlert,
  events: {
    onClose: 'close' as EventName<CustomEvent<ALAlertToggleDetail>>,
    onOpen: 'open' as EventName<CustomEvent<ALAlertToggleDetail>>
  }
});
