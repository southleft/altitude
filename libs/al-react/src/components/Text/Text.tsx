'use client';

import React from 'react';
import { createComponent } from '@lit/react';
import { ALText as ALWebText } from '@southleft/al-web-components/components/text';
import register from '@southleft/al-web-components/directives/register';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebText.el, ALWebText],
  suffix: PackageJson.version
});

export const ALText = createComponent({
  react: React,
  tagName: elementMap.get(ALWebText.el),
  elementClass: ALWebText,
  events: {}
});
