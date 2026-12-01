'use client';

import { createComponent, type EventName } from '@lit/react';
import { ALChip as ALWebChip } from '@southleft/al-web-components/components/chip';
import register from '@southleft/al-web-components/directives/register';
import React from 'react';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebChip.el, ALWebChip],
  suffix: PackageJson.version
});

/** `onChipClose`: the chip was dismissed. The detail is empty; read the chip from `event.target`. */
export type ALChipCloseEvent = CustomEvent<Record<string, never>>;

export const ALChip = createComponent({
  react: React,
  tagName: elementMap.get(ALWebChip.el),
  elementClass: ALWebChip,
  events: {
    onChipClose: 'onChipClose' as EventName<ALChipCloseEvent>
  }
});
