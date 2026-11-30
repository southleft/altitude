'use client';

import { createComponent } from '@lit/react';
import { ALMeter as ALWebMeter } from '@southleft/al-web-components/components/meter';
import register from '@southleft/al-web-components/directives/register';
import React from 'react';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebMeter.el, ALWebMeter],
  suffix: PackageJson.version
});

// No `events` map: <al-meter> is display-only and dispatches no events.
export const ALMeter = createComponent({
  react: React,
  tagName: elementMap.get(ALWebMeter.el),
  elementClass: ALWebMeter
});
