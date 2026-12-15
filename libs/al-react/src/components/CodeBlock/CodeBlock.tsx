'use client';

import React from 'react';
import { createComponent, type EventName } from '@lit/react';
import { ALCodeBlock as ALWebCodeBlock } from '@southleft/al-web-components/components/code-block';
import register from '@southleft/al-web-components/directives/register';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebCodeBlock.el, ALWebCodeBlock],
  suffix: PackageJson.version
});

/** `onCopyButtonCopy`: the value was written to the clipboard. */
export type ALCodeBlockCopyEvent = CustomEvent<{ value: string }>;

/** `onCopyButtonError`: the clipboard write was refused or unavailable. */
export type ALCodeBlockCopyErrorEvent = CustomEvent<{ value: string; error: unknown }>;

export const ALCodeBlock = createComponent({
  react: React,
  tagName: elementMap.get(ALWebCodeBlock.el),
  elementClass: ALWebCodeBlock,
  events: {
    onCopyButtonCopy: 'onCopyButtonCopy' as EventName<ALCodeBlockCopyEvent>,
    onCopyButtonError: 'onCopyButtonError' as EventName<ALCodeBlockCopyErrorEvent>
  }
});
