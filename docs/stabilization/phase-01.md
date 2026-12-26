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

- [ ] No unresolved critical production dependency findings.
- [ ] No unresolved high production dependency findings.
- [ ] Remaining advisories have documented decisions.
- [ ] Deprecated CSRF dependency has been replaced.
- [ ] ESLint reports zero errors.
- [ ] MongoDB transactions work in development and testing.
- [ ] Existing 212 tests pass or intentional contract changes are documented with equivalent coverage.
- [ ] Default test execution succeeds for five consecutive runs.
- [ ] No unexplained MongoDB startup timeouts.

---
