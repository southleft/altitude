'use client';

import React from 'react';
import { createComponent, type EventName } from '@lit/react';
import { ALCopyButton as ALWebCopyButton } from '@southleft/al-web-components/components/copy-button';
import register from '@southleft/al-web-components/directives/register';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebCopyButton.el, ALWebCopyButton],
  suffix: PackageJson.version
});

/** `onCopyButtonCopy`: the value was written to the clipboard. */
export type ALCopyButtonCopyEvent = CustomEvent<{ value: string }>;

/** `onCopyButtonError`: the clipboard write was refused or unavailable. */
export type ALCopyButtonCopyErrorEvent = CustomEvent<{ value: string; error: unknown }>;

export const ALCopyButton = createComponent({
  react: React,
  tagName: elementMap.get(ALWebCopyButton.el),
  elementClass: ALWebCopyButton,
  events: {
    onCopyButtonCopy: 'onCopyButtonCopy' as EventName<ALCopyButtonCopyEvent>,
    onCopyButtonError: 'onCopyButtonError' as EventName<ALCopyButtonCopyErrorEvent>
  }
});
