'use client';

import React from 'react';
import { createComponent } from '@lit/react';
import { ALCode as ALWebCode } from '@southleft/al-web-components/components/code';
import register from '@southleft/al-web-components/directives/register';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebCode.el, ALWebCode],
  suffix: PackageJson.version
});

export const ALCode = createComponent({
  react: React,
  tagName: elementMap.get(ALWebCode.el),
  elementClass: ALWebCode,
  events: {}
});
