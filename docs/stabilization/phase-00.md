# Phase 0 — Baseline and project preservation
**Priority:** P0
**Objective:** Establish a reproducible starting point and preserve the product implementation.

## 0.1 Preserve existing work
The audited branch contains product functionality that is absent from GitHub `main`.

Before refactoring:

- Identify the exact audited branch and commit.
- Review tracked, modified and untracked files.
- Preserve the uncommitted product implementation in a dedicated commit.
- Exclude credentials, local databases, logs and generated files.
- Record the baseline commit SHA.
- Create the stabilization branch from the preserved snapshot.

## 0.2 Establish baseline measurements
Record the current results of:

```
node --version
npm --version
npm ci
npm run lint
npm test
npm audit --omit=dev
```
Capture both standard and serial test execution results.

### Known audit baseline

Measurement | Reported result
--- | ---
Existing test files | 9
Existing tests | 212
Default execution | 211/212
Serial execution | 212/212
ESLint errors | 5
Critical dependency findings | 5
High dependency findings | 8
Moderate dependency findings | 3
Low dependency findings | 2
Missing service methods | 2

These are the supplied audit results. Phase 0 establishes whether they are still reproducible.

## 0.3 Create a defect register
Assign permanent identifiers to each finding.

See the [permanent defect register](defects.md).

Additional findings should receive new identifiers during implementation.

## Regression tests

- Confirm existing supported endpoints remain reachable.
- Capture current successful response structures.
- Record the two missing service methods through failing tests.
- Reproduce discarded brand filters.
- Reproduce stale category breadcrumbs.
- Record the existing product creation and transaction behavior.

## Acceptance criteria

- [x] Audited implementation is preserved in Git.
- [x] Product functionality is recoverable from the baseline commit.
- [x] Clean installation is reproducible.
- [x] Existing test and lint results are recorded.
- [x] Confirmed defects have tracking identifiers.
- [x] No existing source changes have been lost.

---

## Verification record

**Complete - 2026-12-26.** This is a preservation and measurement phase, not a production release. No application behavior, database schema or dependencies changed after the snapshot.

### Recovery point

- Audited branch: `feature/products-module`, originally `7a5d90a251ebce3079173dfad1fec08bf1220947` (84 tracked files).
- Preserved snapshot: `d3699add18aa0b1ae744faa0566aa95e4a3da8ca` (86 tracked files). The six modified files were README and the product controller, model, routes, schema and service. The two new files were product constants and the product integration test. Only those eight paths were committed; no credentials, database files, logs or generated artifacts were added.
- Created `stabilization/b2b-mto` at that snapshot. The dedicated regression suite is commit `d206af7c012a7d62b27f061a08bf98306900a967`. Main was not changed.
- To inspect the original product implementation without disturbing current work, run `git worktree add --detach ../b2b-mto-baseline d3699add18aa0b1ae744faa0566aa95e4a3da8ca` from the repository root. Run the installation and baseline commands there. Use the stabilization branch for the additional probes.

### Clean baseline measurements

Windows, Node v26.14.0, npm 12.2.3. Commands below use npm; on Windows PowerShell the executable was npm.cmd.

Command | Result
--- | ---
`npm ci --no-fund --no-audit` | Passed, 479 packages, lockfile unchanged. Audit ran separately. npm blocked install scripts for @scarf/scarf, bcrypt, esbuild and mongodb-memory-server. Tests worked here; a cold machine may need MongoDB binary access.
`npm run lint` | Missing script (OPS-002).
`npx --no-install eslint src server.js` | Five existing unused-variable errors (OPS-003): auth.controller.js lines 27, 33, 52; errorHandler.js line 6; requestLogger.js line 12. Local ESLint also passed both new probe files.
`npm test -- --run` | 9 files, 212/212 passed, 16.51 s. Earlier product timeout and MongoDB startup failures did not recur; TEST-001 remains open.
`npm test -- --run --no-file-parallelism --testTimeout=30000` | 9 files, 212/212 passed, 40.40 s.
`npm audit --omit=dev` | Nonzero exit; 18 affected packages: 5 critical, 8 high, 3 moderate, 2 low (DEP-001). Matches the earlier audit; not a reachability assessment.

### Regression evidence

Run `npm test -- --run --config tests/phase-00.config.js` from the stabilization checkout. The [six baseline checks](../../tests/phase-00.probe.js) run against a disposable replica set. **One passed, five failed as expected.** This separate command returns nonzero on the snapshot; it does not replace the normal suite. No tests were skipped. Move the corresponding assertions into normal coverage as each fix lands.

- Passed: root, CSRF token and public brand, category and product list routes returned 200. Lists returned status=success, string message, null code and errors, array data, and meta with timestamp, total and page.
- CAT-001 and BRD-001: both service methods were undefined rather than functions.
- BRD-002: filtering by IN returned both US and IN fixtures. BRD-003: sorting by name returned Beta before Alpha.
- CAT-003: after the parent changed to Renamed, the child breadcrumb still said Original.
- [Product integration](../../tests/products.integration.test.js) passed in both normal runs: creation returned 201 with normalized SKU and currency; duplicate SKU returned 409 without duplicate counts. An invalid reassignment left both category counters unchanged. Successful reassignment, deletion and restoration updated counts; deleted products disappeared from public reads and repeat restoration returned 404.
- [Session tests](../../tests/auth.sessions.test.js) and existing user suites passed. These measurements establish tested behavior, not exhaustive endpoint correctness.

The [register](defects.md) preserves all 27 supplied identifiers plus three additional findings. Next: [Phase 1](phase-01.md).
