'use client';

import { createComponent } from '@lit/react';
import { ALDelta as ALWebDelta } from '@southleft/al-web-components/components/delta';
import register from '@southleft/al-web-components/directives/register';
import React from 'react';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebDelta.el, ALWebDelta],
  suffix: PackageJson.version
});

// No `events` map: <al-delta> is display-only and dispatches no events.
export const ALDelta = createComponent({
  react: React,
  tagName: elementMap.get(ALWebDelta.el),
  elementClass: ALWebDelta
});
