/**
 * Reduced-motion detection, scoped to the element being animated.
 *
 * Altitude has TWO authorities for reduced motion:
 *
 *   a. the motion axis — the rules generated from
 *      `styles/tokens-dtcg/tier-02-semantic/motion/motion.*.json` (`.altitude/AXES.md`),
 *      which zero the duration tokens for `data-al-motion="reduced"` and, under
 *      `@media (prefers-reduced-motion: reduce)`, on the document root and every
 *      element that sets a motion mode (Mortar's rule: the OS setting wins over
 *      every mode);
 *   b. the OS `prefers-reduced-motion` query itself.
 *
 * Either one reducing is enough. The token read catches an explicit
 * `motion="reduced"` on a machine with no OS preference; the OS query catches
 * content whose resolved tokens the axis never zeroed.
 */

import { resolveValue, toMs, type TokenCache } from './resolve.js';

/**
 * The role token whose resolved value encodes the axis decision. Its fallback
 * chain mirrors what a wired component stylesheet writes — see
 * `accordion-panel.scss:39`.
 */
const ROLE_BASE = 'var(--al-semantic-animation-duration-base, var(--al-semantic-animation-duration))';

function prefersReducedOS(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * Should this element animate without motion? True when its resolved duration
 * token is zero (the motion axis reduced it) or the OS asks for reduced motion.
 */
export function isReducedMotion(scope: Element, cache: TokenCache): boolean {
  const themed = resolveValue(ROLE_BASE, scope, cache);
  if (themed && toMs(themed) === 0) return true;
  return prefersReducedOS();
}
