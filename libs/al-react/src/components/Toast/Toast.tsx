'use client';

import { createComponent, type EventName } from '@lit/react';
import { ALToast as ALWebToast } from '@southleft/al-web-components/components/toast';
import register from '@southleft/al-web-components/directives/register';
import React from 'react';
import PackageJson from '../../../package.json' with { type: 'json' };

/** `onToastOpen` — fired by `open()`. */
export type ToastOpenEvent = CustomEvent<{ active: true }>;
/** `onToastClose` — fired by `close()`: close button, Escape, auto-close or a direct call. */
export type ToastCloseEvent = CustomEvent<{ active: false }>;

const elementMap = register({
  elements: [ALWebToast.el, ALWebToast],
  suffix: PackageJson.version
});

export const ALToast = createComponent({
  react: React,
  tagName: elementMap.get(ALWebToast.el),
  elementClass: ALWebToast,
  events: {
    onToastClose: 'onToastClose' as EventName<ToastCloseEvent>,
    onToastOpen: 'onToastOpen' as EventName<ToastOpenEvent>
  }
});
