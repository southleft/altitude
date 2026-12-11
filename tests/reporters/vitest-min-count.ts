/**
 * Minimum-test-count guard for the Vitest unit runner.
 *
 * Same reasoning as `tests/reporters/min-count-reporter.ts` (Playwright) and
 * the retired Storybook test runner's floor: a runner whose `include` glob
 * matches nothing exits 0 and looks green, and on Windows a backslash in a glob
 * is the classic way to get there.
 *
 * It also catches a test FILE that fails to import, which collects 0 tests
 * from that file, and says so by name: that is the usual cause in practice
 * (2026-11-29: one unresolvable import emptied the whole react wrapper suite),
 * and "the include glob stopped matching" sent the reader the wrong way.
 *
 * The floor applies only to projects the run actually STARTED (recorded in
 * onInit), so `--project wc` does not trip the react floor — while a project
 * that started and then collected nothing still fails, which is the case worth
 * catching. `AL_MIN_VITEST_TESTS=0` disables it for a deliberately narrowed run
 * such as `vitest run components/button`.
 */
import type { Reporter, TestModule, Vitest } from 'vitest/node';

const FLOORS: Record<string, number> = { wc: 80, react: 110 };
const OVERRIDE = process.env.AL_MIN_VITEST_TESTS;

/** Project names arrive as `wc (chromium)` in browser mode. */
const baseName = (name: string) => name.split(' (')[0].trim();

/**
 * Vitest 4 API. The v3 version of this reporter implemented `onFinished(files)`,
 * which Vitest 4 removed WITHOUT an error: the hook simply stopped being called,
 * so the guard went silent and a run where 72 of 81 files failed to import
 * printed no [min-count] line at all (measured during the 3 -> 4 upgrade,
 * 2026-12-11). `onTestRunEnd` is its replacement. If a future major renames it
 * again, the missing "[min-count] PASS" line in a green run is the symptom.
 */
export default class MinCountReporter implements Reporter {
  private started = new Set<string>();

  onInit(vitest: Vitest) {
    for (const project of vitest.projects ?? []) {
      if (project?.name) this.started.add(baseName(project.name));
    }
  }

  onTestRunEnd(testModules: ReadonlyArray<TestModule>) {
    if (OVERRIDE === '0') return;

    const counted: Record<string, number> = {};
    /** Files that collected nothing because they failed (in practice: to import). */
    const unloaded: Record<string, string[]> = {};
    for (const mod of testModules) {
      const project = baseName(mod.project.name || 'default');
      const tests = [...mod.children.allTests()].length;
      counted[project] = (counted[project] ?? 0) + tests;
      if (tests === 0 && mod.state() === 'failed') {
        (unloaded[project] ??= []).push(mod.moduleId);
      }
    }

    const applicable = Object.keys(FLOORS).filter((name) => this.started.size === 0 || this.started.has(name));
    const floorFor = (name: string) => (OVERRIDE ? Number(OVERRIDE) : FLOORS[name]);
    const short = applicable.filter((name) => (counted[name] ?? 0) < floorFor(name));

    if (short.length) {
      for (const name of short) {
        const why = unloaded[name]?.length
          ? `${unloaded[name].length} test file(s) failed before collecting a test: ${unloaded[name].join(', ')} ` +
            '(see "Failed to import test file" above; an unresolvable import is the usual cause). '
          : 'Either the include glob stopped matching or tests were deleted. ';
        console.error(
          `\n[min-count] FAIL — project '${name}' collected ${counted[name] ?? 0} tests, floor is ${floorFor(name)}. ` +
            why +
            'Set AL_MIN_VITEST_TESTS=0 for a deliberately narrowed run.'
        );
      }
      process.exitCode = 1;
    } else {
      console.log(`[min-count] PASS — ${applicable.map((n) => `${n}: ${counted[n] ?? 0}/${floorFor(n)}`).join(', ')}`);
    }
  }
}
