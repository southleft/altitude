'use client';

import React from 'react';
import { createComponent } from '@lit/react';
import { ALKicker as ALWebKicker } from '@southleft/al-web-components/components/kicker';
import register from '@southleft/al-web-components/directives/register';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebKicker.el, ALWebKicker],
  suffix: PackageJson.version
});

export const ALKicker = createComponent({
  react: React,
  tagName: elementMap.get(ALWebKicker.el),
  elementClass: ALWebKicker,
  events: {}
});
