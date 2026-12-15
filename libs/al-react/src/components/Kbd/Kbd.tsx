'use client';

import React from 'react';
import { createComponent } from '@lit/react';
import { ALKbd as ALWebKbd } from '@southleft/al-web-components/components/kbd';
import register from '@southleft/al-web-components/directives/register';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebKbd.el, ALWebKbd],
  suffix: PackageJson.version
});

export const ALKbd = createComponent({
  react: React,
  tagName: elementMap.get(ALWebKbd.el),
  elementClass: ALWebKbd,
  events: {}
});
