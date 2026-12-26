# Verification

For the [CI gate](../.github/workflows/ci.yml), run npm ci then npm run verify. The suite includes real startup and shutdown, recovery, route contracts and concurrency. To run checks separately use npm ci, npm run lint, npm test and npm run test:coverage. For a focused contract run:

```sh
npm test -- tests/e2e/workflows.test.js tests/environment.test.js tests/contracts/maintenance.test.js
```

The suite compares mounted paths and methods in both directions, validates the served OpenAPI document and examples, exercises real workflows against response schemas and checks CLI repair/rollback in a disposable replica set. It also imports the server in a fresh Node process to catch browser-storage warnings.

For a manual smoke test, start a clean checkout using [installation](installation.md). Open Swagger, expand Check readiness, select Try it out and Execute. Expect HTTP 200 and data.status ready. Check the browser network panel for failed script or specification loads.

Run npm run test:performance separately. See [test guide](../tests/README.md) for isolation, thresholds and benchmark limits.
