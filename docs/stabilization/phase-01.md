# Phase 1 — Dependencies and environment stabilization
**Priority:** P0
**Objective:** Establish a reliable development, test and dependency environment.

## 1.1 Dependency remediation
Review the full production dependency tree and separate direct dependencies from transitive dependencies.

For each advisory:

- Identify the affected dependency.
- Identify the parent package.
- Determine the supported upgrade path.
- Check for breaking changes.
- Upgrade in small, reviewable groups.
- Regenerate and commit the lockfile.
- Run relevant tests after each group.
Avoid applying unrestricted forced upgrades across the entire project.

### Proposed dependency release policy

Severity | Release requirement
--- | ---
Critical | Zero unresolved findings
High | Zero unresolved findings
Moderate | Remediate or document reviewed exceptions
Low | Remediate where practical and track remaining items

The original count of 18 must be rechecked against the current lockfile and advisory database.

## 1.2 Replace deprecated CSRF dependency
Review how authentication credentials are transported throughout the application.

The replacement should support the application's existing cookie-based authentication requirements.

Implementation tasks:

- Identify routes requiring CSRF protection.
- Select a maintained implementation compatible with the existing architecture.
- Define CSRF token generation and validation behavior.
- Document frontend integration.
- Preserve existing supported authentication workflows.
- Define consistent CSRF rejection responses.

## 1.3 Standardize environment configuration
Create a centralized, validated configuration module.

Suggested structure:

```
src/
  config/
    env.js
    database.js
    auth.js
    cors.js
    cookies.js
    logger.js
```

Validate configuration during application startup.

The configuration should cover:

- Application environment.
- Application port.
- Database connection.
- JWT configuration.
- Token lifetimes.
- Cookie configuration.
- Trusted frontend origins.
- Logging level.
- Proxy configuration.
- Email provider configuration when introduced.

## 1.4 MongoDB replica-set configuration
The existing product implementation uses transactions.

Update development and test configuration to support them.

- Document a local single-node replica set.
- Update `.env.example`.
- Configure MongoDB Memory Server replica-set support.
- Validate transaction capability during startup or readiness checks.
- Document production database requirements.

## 1.5 Resolve ESLint and Mongoose warnings

- Fix the five reported lint errors.
- Remove unused imports.
- Remove obsolete code where confirmed.
- Replace deprecated Mongoose update options with supported equivalents.
- Correct unsupported middleware registration.
- Prevent warnings from being silently suppressed.

## 1.6 Stabilize test initialization
Investigate the causes of MongoDB startup timeouts.

Implement:

- Predictable test database initialization.
- Explicit database startup and teardown.
- Isolated test databases or collections.
- Controlled test worker concurrency.
- Appropriate startup and individual test timeouts.
- Resource cleanup after failed tests.
Serial execution can be used temporarily while resolving the underlying initialization problems.

## Regression tests

Test ID | Scenario | Expected result
--- | --- | ---
ENV-01 | Missing required environment variable | Startup fails clearly
ENV-02 | Invalid numeric configuration | Configuration validation fails
ENV-03 | Valid environment | Application initializes
ENV-04 | Transaction-capable database | Transaction commits successfully
ENV-05 | Unsupported database topology | Readiness reports the limitation
DEP-01 | Clean dependency installation | Installation succeeds
DEP-02 | Existing authentication flow | Continues working
CSRF-01 | Valid protected request | Accepted
CSRF-02 | Missing required CSRF token | Rejected
CSRF-03 | Invalid CSRF token | Rejected
TEST-01 | Repeated test execution | Consistent results
TEST-02 | Test teardown | No remaining database processes or handles

## Acceptance criteria

- [x] No unresolved critical production dependency findings.
- [x] No unresolved high production dependency findings.
- [x] Remaining advisories have documented decisions.
- [x] Deprecated CSRF dependency has been replaced.
- [x] ESLint reports zero errors.
- [x] MongoDB transactions work in development and testing.
- [x] Existing 212 tests pass or intentional contract changes are documented with equivalent coverage.
- [x] Default test execution succeeds for five consecutive runs.
- [x] No unexplained MongoDB startup timeouts.

---

## Verification record

**Completed 2026-12-26** on `fix/phase-01-dependencies` from stabilization checkpoint `637effa`. No application data migration. The [setup guide](../../README.md#install) covers the configuration change: provision three distinct secrets of at least 32 characters, including the new CSRF_SECRET, and use a writable replica set or sharded cluster. Set production frontend origins explicitly. Development HTTP origins are no longer production defaults.

### Advisory decisions

The original production lockfile reproduced 18 findings (5 critical, 8 high, 3 moderate, 2 low). The first compatible update left four; refreshing the optional AWS chain left two low findings; replacing csurf cleared both. No forced upgrades or audit exclusions.

Parent or direct dependency | Decision
--- | ---
Express | Updated to 5.3.0 with body-parser 2.4.0, proxy-addr 2.0.8, qs 6.17.2 and router's path-to-regexp 8.4.2.
express-rate-limit | Updated to 8.7.6 with ip-address 10.7.8; use the named export and pass the IP string to its helper.
Mongoose | Updated to 9.13.6 with mongodb 7.9.1. Replaced deprecated update options. Corrected query middleware and parent lookup; added valid and circular parent tests.
MongoDB optional AWS providers | Updated credential-providers and core, resolving xml-builder to 3.972.45 and removing its vulnerable fast-xml-parser path.
Morgan, Zod and semver | Updated Morgan to 1.12.1 and Zod to 4.6.7; refreshed transitive semver to 7.8.6. Verified logging, validation and authentication.
swagger-jsdoc | Removed unused generator and its minimatch, brace-expansion and js-yaml production paths. Static Swagger UI remains.
csurf and its cookie dependency | Replaced by [csrf-csrf](https://github.com/Psifi-Solutions/csrf-csrf) 4.1.0. Kept the token endpoint, header and 403 response. Fetch a fresh token after deployment or login.
Development toolchain | A separate full audit identified 23 development findings after production remediation. Upgraded Vitest, its Vite peer, MongoDB Memory Server and Supertest; refreshed compatible transitives. No outstanding advisory exceptions.

### Regression evidence

- ENV-01 through ENV-05: [configuration and transaction tests](../../tests/environment.test.js) cover invalid inputs, production settings, standalone rejection, router support and a real committed write through the startup connector. The configuration and query guard checks failed before implementation. A valid parent update and a rejected descendant assignment are covered in [hierarchy tests](../../tests/categories.hierarchy.test.js).
- DEP-01: clean install with `npm ci --no-audit --no-fund`, followed by separate full and production audits. Node 26.14.0, npm 12.2.3 on Windows. npm blocked unapproved install scripts; no approval bypass was needed. The test binary is downloaded on first use if not already cached.
- DEP-02 and CSRF-01 through CSRF-03: [authentication tests](../../tests/auth.sessions.test.js) passed for login, rotation, logout, missing/invalid headers and a token without its browser binding. Cookie-authenticated refresh and logout use signed double-submit protection. Access-token endpoints continue to use bearer authentication.
- TEST-01 and TEST-02: the former setup launched competing database instances under a 10-second process limit. One shared replica set starts before workers with a 60-second launch budget. Each database suite has a unique database, explicit disconnect and cleanup; global teardown checks the replica stopped. At most two workers run. An intermediate repeat run hit a user-flow timeout during a host slowdown, not MongoDB startup; restored the original 120-second budget for that multi-request scenario. Other tests have 30 seconds. No test retries or skipped assertions.
- The full suite also passed against a separately installed MongoDB 8.0.10 binary using a disposable replica set. No existing database was used.

### Final checks

| Check | Result |
| --- | --- |
| Clean install | 316 packages installed; lockfile unchanged |
| Production and complete npm audits | Both zero findings |
| Repository-wide ESLint | Zero errors and warnings; fixed five source and twelve test errors |
| Five consecutive default `npm test` runs | 231/231 in 10 files each time, including the original 212; 47.70, 26.55, 26.94, 20.01 and 16.66 seconds |
| Cleanup | All five processes exited normally, teardown reported success and no new mongod process remained after each run |
| Development-mode smoke check | A real temporary standalone server was rejected and disconnected. A one-node replica set committed a write visible outside the transaction. Default test binary: MongoDB 8.3.16. |
| Separate Phase 0 defect suite | One passing smoke check and the same five expected failures: CAT-001, CAT-003, BRD-001, BRD-002 and BRD-003. These remain open for phases 4 and 5. |

No Mongoose deprecation warnings or startup timeouts occurred in the final runs. Node 26 still emits an experimental localStorage warning from the Swagger UI browser bundle. Traced with `--trace-warnings`, not suppressed; tracked as DOC-003 for the documentation phase.

Implementation checkpoints: `fd21c19` (production upgrades), `871feeb` (optional AWS tree), `04f3074` (configuration, CSRF, middleware and isolation), `8440e42` (test tooling). Next: [Phase 2](phase-02.md).
