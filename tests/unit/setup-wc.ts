/**
 * Setup for the `wc` unit project.
 *
 * 1. `alAutoRegistry`. Every component module ends with
 *    `if (globalThis.alAutoRegistry === true && !customElements.get(el)) define(...)`
 *    (components/button/button.ts:216). The flag is read at MODULE EVAL time,
 *    so it has to be set before the first component import - which a setupFile
 *    guarantees and an in-test assignment would not.
 *
 * 2. The global token bundle. Component styles ship inside each shadow root via
 *    `unsafeCSS`, but every one of them reads `var(--al-*)` values that only
 *    exist on `:root`. Without it components lay out at collapsed sizes and a
 *    real pointer click has no hit target to land on.
 *
 * 3. The default design system's stylesheet, loaded after main.scss as a page
 *    loads it. It carries the `[data-al-*]` axis rules (density, contrast,
 *    motion, shape) since #117, so `<al-theme motion="reduced">` in a test
 *    behaves as it does on a page. Built by `build:tokens` (CI's unit job runs
 *    `pnpm run build` first).
 */
import { afterEach } from 'vitest';
import '../../libs/al-web-components/styles/main.scss';
import '../../libs/al-web-components/styles/dist-v5/css/project/altitude.css';
import { fixtureCleanup } from '@open-wc/testing-helpers';

(globalThis as any).alAutoRegistry = true;

afterEach(() => {
  fixtureCleanup();
});
