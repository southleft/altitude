'use client';

import React from 'react';
import { createComponent } from '@lit/react';
import { ALSparkline as ALWebSparkline } from '@southleft/al-web-components/components/sparkline';
import register from '@southleft/al-web-components/directives/register';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebSparkline.el, ALWebSparkline],
  suffix: PackageJson.version
});

// No `events` map: <al-sparkline> is display-only and dispatches no events.
export const ALSparkline = createComponent({
  react: React,
  tagName: elementMap.get(ALWebSparkline.el),
  elementClass: ALWebSparkline
});
