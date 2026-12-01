'use client';

import { createComponent, type EventName } from '@lit/react';
import { ALTooltip as ALWebTooltip } from '@southleft/al-web-components/components/tooltip';
import register from '@southleft/al-web-components/directives/register';
import React from 'react';
import PackageJson from '../../../package.json' with { type: 'json' };

/** `onTooltipOpen` — fired each time the tooltip is shown. */
export type TooltipOpenEvent = CustomEvent<{ active: true }>;
/** `onTooltipClose` — fired each time the tooltip is hidden. */
export type TooltipCloseEvent = CustomEvent<{ active: false }>;

const elementMap = register({
  elements: [ALWebTooltip.el, ALWebTooltip],
  suffix: PackageJson.version
});

export const ALTooltip = createComponent({
  react: React,
  tagName: elementMap.get(ALWebTooltip.el),
  elementClass: ALWebTooltip,
  events: {
    onTooltipClose: 'onTooltipClose' as EventName<TooltipCloseEvent>,
    onTooltipOpen: 'onTooltipOpen' as EventName<TooltipOpenEvent>
  }
});
