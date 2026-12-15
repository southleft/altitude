#!/usr/bin/env bash
# Self-test for the P0 gate scripts.
#
# Builds a synthetic git history with three commits — clean, deliberately-bad,
# migration-only — and asserts the two gates produce the expected exit codes.
#
# Runs in a throwaway worktree so it doesn't disturb the host repo state.

set -euo pipefail
cd "$(dirname "$0")/../.."

WORKTREE="$(mktemp -d)/altitude-gate-test"
BASE_REF="$(git rev-parse HEAD)"
SELF_TEST_BRANCH="_self-test-$$"
TRAP_TARGETS=()

# `git worktree remove` deletes the working directory but NOT the branch that
# `worktree add -b` created. Every run therefore left a `_self-test-<pid>`
# branch behind: 30 of the repo's 38 branches were this leak. Delete the branch
# explicitly, after the worktree is gone (a branch checked out in a live
# worktree cannot be deleted).
cleanup() {
  for d in "${TRAP_TARGETS[@]:-}"; do
    git worktree remove --force "$d" >/dev/null 2>&1 || true
    rm -rf "$d"
  done
  git branch -D "$SELF_TEST_BRANCH" >/dev/null 2>&1 || true
}
trap cleanup EXIT

git worktree add -b "$SELF_TEST_BRANCH" "$WORKTREE" "$BASE_REF" >/dev/null
TRAP_TARGETS+=("$WORKTREE")

run_in_worktree() (
  cd "$WORKTREE"
  "$@"
)

step() { echo; echo "==> $*"; }

PASS=0
FAIL=0

assert_exit() {
  local desc="$1" expected="$2" actual="$3"
  if [[ "$expected" == "$actual" ]]; then
    echo "  ✓ $desc (exit=$actual)"
    PASS=$((PASS + 1))
  else
    echo "  ✗ $desc (expected exit=$expected, got exit=$actual)"
    FAIL=$((FAIL + 1))
  fi
}

step "1. Clean PR (no changes) — both gates should pass"
set +e
run_in_worktree node scripts/check-migration-gate.js --base="$BASE_REF" >/dev/null 2>&1
assert_exit "migration-gate (clean)" 0 $?
run_in_worktree node scripts/check-baselines-gate.js --base="$BASE_REF" >/dev/null 2>&1
assert_exit "baselines-gate (clean)" 0 $?
set -e

step "2. Deliberately-bad PR — modify a legacy component, no manifest flip"
# After T6.1 every real component is scoped-complete. To exercise the gate
# we synthesize a 'legacy' state in BOTH the base ref and HEAD by amending
# the worktree's base commit first.
( cd "$WORKTREE"
  node -e "
    const fs = require('fs');
    const m = JSON.parse(fs.readFileSync('.altitude/migration.json','utf8'));
    m.components.button = { state: 'legacy', react19: false, headless: false, ssr: false };
    fs.writeFileSync('.altitude/migration.json', JSON.stringify(m, null, 2) + '\n');
  "
  git add -A
  git -c user.email=test@test -c user.name=test commit --amend --no-edit >/dev/null
)
SYNTHETIC_BASE="$(git -C "$WORKTREE" rev-parse HEAD)"
( cd "$WORKTREE"
  echo "// touch" >> libs/al-web-components/components/button/button.ts
  git add -A
  git -c user.email=test@test -c user.name=test commit -m "bad: touch legacy button" >/dev/null
)
set +e
run_in_worktree node scripts/check-migration-gate.js --base="$SYNTHETIC_BASE" >/dev/null 2>&1
assert_exit "migration-gate (bad PR — touches legacy)" 1 $?
set -e

step "3. Migration-only PR — flip button to dual and touch it"
( cd "$WORKTREE"
  # Reset to the SYNTHETIC base (button = legacy there), not the real one.
  # Diffing a legacy->dual flip against the real base, where every component is
  # scoped-complete, is a scoped-complete->dual move — a state REGRESSION, which
  # the gate now refuses. The scenario under test is "a migration PR advances a
  # legacy component", so the base for it has to be the ref where the component
  # is actually legacy.
  git reset --hard "$SYNTHETIC_BASE" >/dev/null
  echo "// touch" >> libs/al-web-components/components/button/button.ts
  node -e "
    const fs = require('fs');
    const m = JSON.parse(fs.readFileSync('.altitude/migration.json','utf8'));
    m.components.button = { state: 'dual', react19: false, headless: false, ssr: false, expiry: '2.1.0' };
    fs.writeFileSync('.altitude/migration.json', JSON.stringify(m, null, 2) + '\n');
  "
  git add -A
  git -c user.email=test@test -c user.name=test commit -m "migrate button to dual" >/dev/null
)
set +e
run_in_worktree node scripts/check-migration-gate.js --base="$SYNTHETIC_BASE" >/dev/null 2>&1
assert_exit "migration-gate (migration-only PR — flips legacy→dual)" 0 $?
set -e

step "4. Build-config change without baselines update — baselines gate fails"
( cd "$WORKTREE"
  git reset --hard "$BASE_REF" >/dev/null
  # vite.config.mjs is a file that EXISTS and is genuinely watched by G8.
  # This used to append to webpack.config.js, which the Vite migration deleted
  # in T2.2 — so the redirect CREATED the file and the gate fired on a path the
  # repo does not have. The self-test passed while the real watch was dead.
  echo "// touch" >> libs/al-web-components/vite.config.mjs
  git add -A
  git -c user.email=test@test -c user.name=test commit -m "edit vite config" >/dev/null
)
set +e
run_in_worktree node scripts/check-baselines-gate.js --base="$BASE_REF" >/dev/null 2>&1
assert_exit "baselines-gate (build change, no baseline update)" 1 $?
set -e

step "5. Build-config change WITH baselines update — baselines gate passes"
( cd "$WORKTREE"
  git reset --hard "$BASE_REF" >/dev/null
  # vite.config.mjs is a file that EXISTS and is genuinely watched by G8.
  # This used to append to webpack.config.js, which the Vite migration deleted
  # in T2.2 — so the redirect CREATED the file and the gate fired on a path the
  # repo does not have. The self-test passed while the real watch was dead.
  echo "// touch" >> libs/al-web-components/vite.config.mjs
  mkdir -p .altitude/baselines
  echo "{}" > .altitude/baselines/bundle-size.json
  git add -A
  git -c user.email=test@test -c user.name=test commit -m "edit vite config + baseline" >/dev/null
)
set +e
run_in_worktree node scripts/check-baselines-gate.js --base="$BASE_REF" >/dev/null 2>&1
assert_exit "baselines-gate (build change + baseline update)" 0 $?
set -e

step "6. Token build-config change without baselines update — baselines gate fails"
# Guards the G8 anchor for `styles/tokens/token-build.mjs`. Adding a brand to its
# `brands` array changes the emitted token set without touching
# `styles/tokens/**`, so this anchor is the only thing that catches it.
( cd "$WORKTREE"
  git reset --hard "$BASE_REF" >/dev/null
  echo "// touch" >> libs/al-web-components/styles/tokens/token-build.mjs
  git add -A
  git -c user.email=test@test -c user.name=test commit -m "edit token config" >/dev/null
)
set +e
run_in_worktree node scripts/check-baselines-gate.js --base="$BASE_REF" >/dev/null 2>&1
assert_exit "baselines-gate (token config change, no baseline update)" 1 $?
set -e

step "7. Token build-config change WITH baselines update — baselines gate passes"
( cd "$WORKTREE"
  git reset --hard "$BASE_REF" >/dev/null
  echo "// touch" >> libs/al-web-components/styles/tokens/token-build.mjs
  mkdir -p .altitude/baselines/tokens
  echo "{}" > .altitude/baselines/tokens/snapshot.json
  git add -A
  git -c user.email=test@test -c user.name=test commit -m "edit token config + baseline" >/dev/null
)
set +e
run_in_worktree node scripts/check-baselines-gate.js --base="$BASE_REF" >/dev/null 2>&1
assert_exit "baselines-gate (token config change + baseline update)" 0 $?
set -e

step "8. Migration state moved BACKWARD — migration gate fails"
# The end-state invariant. With every component scoped-complete, the legacy rule
# in steps 2-3 can only fire against a synthesized base, so this is the case that
# guards the repo as it actually stands: a merge or a hand-edit that drops a
# component back down the state machine.
( cd "$WORKTREE"
  git reset --hard "$BASE_REF" >/dev/null
  node -e "
    const fs = require('fs');
    const m = JSON.parse(fs.readFileSync('.altitude/migration.json','utf8'));
    const tag = Object.keys(m.components)[0];
    m.components[tag] = { ...m.components[tag], state: 'dual', expiry: '2.1.0' };
    fs.writeFileSync('.altitude/migration.json', JSON.stringify(m, null, 2) + '\n');
  "
  git add -A
  git -c user.email=test@test -c user.name=test commit -m "regress a component to dual" >/dev/null
)
set +e
run_in_worktree node scripts/check-migration-gate.js --base="$BASE_REF" >/dev/null 2>&1
assert_exit "migration-gate (state regression scoped-complete→dual)" 1 $?
set -e

echo
echo "Self-test: $PASS passed, $FAIL failed"
git worktree remove --force "$WORKTREE" >/dev/null 2>&1 || true
TRAP_TARGETS=()
[[ "$FAIL" -eq 0 ]]
