# Parity scoreboard: Altitude Design System

**Readiness 69.2/100** · measured 88% of the weight · on measured metrics alone 79.1 · 20 PASS · 18 OPEN · 6 NOT MEASURED (of 44)

Not measured scores 0 and is never a pass; a target met on partial input stays OPEN. Detail per metric: the JSON twin.

| Metric | Value | Target | Status |
|---|---|---|---|
| **A. Parity engine (computeParity)** (w12) | score 53 | | 1/4 pass |
| parity.in-sync | 4/71 (5.6%) | ≥ 100% | OPEN |
| parity.drift | 55 (code 28, figma 6, conflict 21) | ≤ 0 | OPEN |
| parity.missing | 12 (in figma 12, in code 0) | ≤ 0 | OPEN |
| parity.observed | 59/59 observed, refreshed 2026-12-01 | ≥ 100% | PASS |
| **B. Contract diff, code vs canvas** (w12) | score 61 | | 0/3 pass |
| contracts.canvas-coverage | 59/62 | ≥ 100% | OPEN |
| contracts.clean-pairs | 11/59 | ≥ 100% | OPEN |
| contracts.disagreements | 266 over 886 compared facts | ≤ 0 | OPEN |
| **C. Library parity (figma_check_library_parity)** (w10) | score 85 | | 0/4 pass |
| library.paired | 59/73 | ≥ 100% | OPEN |
| library.code-only | 13 | ≤ 0 | OPEN |
| library.figma-only | 1 | ≤ 0 | OPEN |
| library.property-drift | 12 (drift 12, unchecked 0) of 59 | ≤ 0 | OPEN |
| **D. Design-system health (figma_audit_design_system_report)** (w10) | score 99 | | 5/7 pass |
| ds-report.overall | 95/100 | ≥ 97 | OPEN |
| ds-report.category.naming-semantics | 100/100 | ≥ 90 | PASS |
| ds-report.category.token-architecture | 100/100 | ≥ 90 | PASS |
| ds-report.category.component-metadata | 83/100 | ≥ 90 | OPEN |
| ds-report.category.accessibility | 93/100 | ≥ 90 | PASS |
| ds-report.category.consistency | 99/100 | ≥ 90 | PASS |
| ds-report.category.coverage | 94/100 | ≥ 90 | PASS |
| **E. Set accessibility and lint** (w10) | score 38 | | 0/4 pass |
| a11y.coverage | 25/59 | ≥ 100% | OPEN |
| a11y.score | 15/25 ≥ 90 (mean 88.7) (partial) | ≥ 100% | OPEN |
| a11y.focus-indicator | 7 of 11 interactive (partial) | ≤ 0 | OPEN |
| lint.critical | 54 critical on 4/25 linted sets (681 warnings) (partial) | ≤ 0 | OPEN |
| **F. Code Connect** (w10) | score 75 | | 2/4 pass |
| code-connect.parse | 118/118 docs parsed, 0 unreadable, exit 0 | ≥ 100% | PASS |
| code-connect.mapped | 59/60 (Web Components) | ≥ 100% | OPEN |
| code-connect.audit-errors | 0 errors, 52 warnings over 118 indexed docs (tool status: pass) | ≤ 0 | PASS |
| code-connect.published | — input code-connect-publish.json absent (a real figma_publish_code_connect result) | ≥ 100% | not measured |
| **G. Variables vs tokens** (w8) | score 100 | | 4/4 pass |
| variables.code-syntax | 452/452 (expectation: .altitude/token-sync/variable-sync-plan.json; 2 without WEB on purpose) | ≥ 100% | PASS |
| variables.code-syntax-correct | 452/452 (0 with no code token) | ≥ 100% | PASS |
| variables.descriptions | 452/452 | ≥ 100% | PASS |
| tokens.drift | 0 (value 0, renames 0, missing in figma 0, in code 0) | ≤ 0 | PASS |
| **H. Set metadata (description, docs, annotations, dev resources)** (w8) | score 75 | | 3/4 pass |
| sets.description | 59/59 | ≥ 100% | PASS |
| sets.docs-link | 59/59 | ≥ 100% | PASS |
| sets.annotations | 59/59 (needs Accessibility + Development) | ≥ 100% | PASS |
| sets.dev-resources | — input dev-resources.json absent (figma_manage_dev_resources list) | ≥ 100% | not measured |
| **I. Code library (CEM, guidance, React, gates)** (w12) | score 99 | | 5/6 pass |
| cem.descriptions | 76/76 | ≥ 100% | PASS |
| cem.member-docs | 1039/1039 (0 undocumented or placeholder) | ≥ 100% | PASS |
| guidance.coverage | 76/76 | ≥ 100% | PASS |
| react.wrappers | 76/76 | ≥ 100% | PASS |
| react.events | 76/76 | ≥ 100% | PASS |
| gates.pass | 35/38 (tier fast) | ≥ 100% | OPEN |
| **J. Compositions (dashboards, both sides)** (w8) | score 0 | | 0/4 pass |
| adherence.figma.inventory | — input adherence/inventory.json absent (figma_audit_adherence on the composition frame) | ≥ 100 | not measured |
| adherence.code.inventory | — input code-adherence/inventory.json absent (figma_audit_code_adherence on the pattern code) | ≥ 90 | not measured |
| adherence.figma.trader | — input adherence/trader.json absent (figma_audit_adherence on the composition frame) | ≥ 100 | not measured |
| adherence.code.trader | — input code-adherence/trader.json absent (figma_audit_code_adherence on the pattern code) | ≥ 90 | not measured |

**Inputs** (.altitude/figma-sync/scoreboard-inputs): 10/17 present.
- library-parity: ok, 1 file(s), 2026-12-01T01:12:00Z, figma_check_library_parity (bridge (repo shim :9401)), file verified
- ds-report: ok, 1 file(s), 2026-12-01T01:12:00Z, figma_audit_design_system_report (bridge (repo shim :9401)), file verified
- component-a11y: ok, 25 file(s), 2026-12-01T01:12:00Z, figma_audit_component_accessibility (bridge (repo shim :9401)), file verified
- lint: ok, 25 file(s), 2026-12-01T01:12:00Z, figma_lint_design (bridge (repo shim :9401)), file verified
- code-connect-audit: ok, 1 file(s), 2026-12-01T01:12:00Z, figma_audit_code_connect (bridge (repo shim :9401)), file verified
- code-connect-dry-run: ok, 1 file(s), 2026-12-01T01:12:00Z, pnpm run code-connect:parse (CLI @2.1.1)
- variables: ok, 1 file(s), 2026-11-30T14:14:43Z, figma_execute .altitude/token-sync/out/inventory.descriptions.js (bridge (repo shim :9401)), file verified
- tokens-export: ok, 1 file(s), 2026-11-30T14:14:43Z, figma_export_tokens (bridge (repo shim :9401)), file verified
- set-metadata: ok, 1 file(s), 2026-12-01T01:12:00Z, figma_execute scripts/ai-readiness/snippets/collect-set-metadata.mjs (bridge (repo shim :9401)), file verified
- gates-run: ok, 1 file(s), 2026-12-01T01:13:30Z, node scripts/run-gates.mjs --tier fast --json
- absent: code-connect-publish, annotations, dev-resources, adherence:inventory, code-adherence:inventory, adherence:trader, code-adherence:trader

**Accepted (named, see config):** figmaOnly 5 · codeConnectOutOfScope 5

