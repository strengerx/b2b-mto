# Verification

For the [CI gate](../.github/workflows/ci.yml), run npm ci then npm run verify. The suite includes real startup and shutdown, recovery, route contracts and concurrency. To run checks separately use npm ci, npm run lint, npm test and npm run test:coverage. For a focused contract run:

```sh
npm test -- tests/e2e/workflows.test.js tests/environment.test.js tests/contracts/maintenance.test.js
```

The suite compares mounted paths and methods in both directions, validates the served OpenAPI document and examples, exercises real workflows against response schemas and checks CLI repair/rollback in a disposable replica set. It also imports the server in a fresh Node process to catch browser-storage warnings.

For a manual smoke test, start a clean checkout using [installation](installation.md). Open Swagger, expand Check readiness, select Try it out and Execute. Expect HTTP 200 and data.status ready. Check the browser network panel for failed script or specification loads.

Run npm run test:performance separately. See [test guide](../tests/README.md) for isolation, thresholds and benchmark limits.


## Follow-up regression plan

These are proposed checks. Track implementation and results against the [phase acceptance criteria](roadmap.md). Use disposable data and a fake mail provider.

Phase | Evidence to retain
--- | ---
11 | Read-back assertions for partial SEO and social edits, including competing updates
12 | Index comparisons before and after checks, duplicate fixtures and conflict reports
13 | Registration and email-change failure injection, retry limits, restart and expired-link results
14 | Retention boundary fixtures and active-session survival
15 | Dataset sizes, query plans, p95 latency, memory, lock retries and page consistency
16 | Redacted telemetry samples and response-contract results
17 | Candidate SHA, CI run, staging smoke tests, restore timing and rollback outcome

Run `npm run verify` and separately `npm run test:performance` on comparable hardware with the same seed. Record Node and MongoDB versions and distinguish skipped tests from passes. Use [the existing benchmark](stabilization/phase-08.md#performance-and-indexes) as historical evidence only.
