'use client';

import React from 'react';
import { createComponent } from '@lit/react';
import { ALCallout as ALWebCallout } from '@southleft/al-web-components/components/callout';
import register from '@southleft/al-web-components/directives/register';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebCallout.el, ALWebCallout],
  suffix: PackageJson.version
});

export const ALCallout = createComponent({
  react: React,
  tagName: elementMap.get(ALWebCallout.el),
  elementClass: ALWebCallout,
  events: {}
});
