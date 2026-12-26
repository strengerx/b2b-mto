# Phase 10 — CI and production readiness
**Priority:** P0 release requirement
**Objective:** Establish a repeatable verification and deployment process.

A basic CI workflow should be introduced during Phase 1 and expanded throughout development. This phase finalizes the release requirements.

## 10.1 Implement GitHub Actions
Suggested workflows:

```
.github/
  workflows/
    ci.yml
    dependencies.yml
    release-check.yml
```

### CI pipeline
Push or PR → clean install → lint → dependencies → unit and integration tests → OpenAPI → concurrency → coverage → release checks → eligible for approval.

CI should verify:

- Clean dependency installation.
- Linting.
- Unit tests.
- Integration tests.
- Concurrency tests.
- Code coverage.
- Production dependency findings.
- OpenAPI validity.
- Application startup.
Keep production deployment separate and approval-controlled.

## 10.2 Health and readiness endpoints
Proposed endpoints:

```
GET /health/live
GET /health/ready
```

### Liveness
Indicates whether the application process is operational.

```
{
  "status": "ok"
}
```

### Readiness
Indicates whether the application can serve its required workload.

```
{
  "status": "ready"
}
```
Check:

- Database connectivity.
- Required configuration.
- Required database capabilities.
- Critical initialization tasks.
Return `503` when required dependencies prevent normal operation. Keep internal diagnostics in protected logs.

## 10.3 Structured logging
Implement consistent logs containing:

- Timestamp.
- Request ID.
- HTTP method.
- Route.
- Response status.
- Execution duration.
- Application error code.
- Relevant operational context.
Exclude credentials, tokens, passwords, reset links and sensitive personal data.

## 10.4 Graceful shutdown
Implement:

- Shutdown signal handling.
- Stopping new requests.
- Completing or safely terminating in-flight operations.
- Closing database connections.
- Closing outstanding server resources.
- Bounded shutdown timeout.

## 10.5 Deployment preparation
Document and verify:

- Supported Node.js runtime.
- Production environment configuration.
- MongoDB replica-set availability.
- Database indexes.
- Database migrations.
- TLS termination.
- Reverse proxy configuration.
- Process supervision.
- Log retention.
- Dependency monitoring.
- Backup and restoration.
- Rollback procedure.
Docker can be introduced here if it fits your intended hosting environment.

## 10.6 Backup and recovery
Before production release:

- Create a database backup.
- Restore it into an isolated environment.
- Verify record counts.
- Run category integrity checks.
- Run catalog reconciliation in dry-run mode.
- Verify account and product retrieval.
- Document actual restoration time.

## Regression tests

Test ID | Scenario | Expected result
--- | --- | ---
OPS-01 | Clean CI execution | All required checks pass
OPS-02 | Introduce failing test in test branch | CI blocks release
OPS-03 | Lint failure | CI blocks release
OPS-04 | Missing required configuration | Startup fails clearly
OPS-05 | Healthy application | Liveness 200
OPS-06 | Database unavailable | Readiness 503
OPS-07 | Database restored | Readiness recovers
OPS-08 | Graceful shutdown | Resources close correctly
OPS-09 | Unexpected application error | Structured log generated
OPS-10 | Backup restoration | Expected data recovered
OPS-11 | Restored database integrity | No unexpected discrepancies
OPS-12 | Release rollback rehearsal | Previous application version recoverable

## Acceptance criteria

- [x] CI passes on a clean checkout.
- [x] Failed required checks prevent release.
- [x] Dependency checks are automated.
- [x] Health and readiness endpoints are functional.
- [x] Structured logging is operational.
- [x] Request IDs support troubleshooting.
- [x] Graceful shutdown works.
- [x] Production configuration is documented.
- [x] Backup restoration has been tested.
- [x] Rollback has been rehearsed.
- [x] No production deployment occurs without approval.

---

## Verification record

**Complete for repository stabilization.** Branch ci/phase-10-production, implementation 9e20d0f and fd3bb06. [CI workflow](../../.github/workflows/ci.yml) / [deployment, backup and rollback](../deployment.md). No production deployment, access to live data or changes to repository protection settings.

### Release checks

Case | Evidence
--- | ---
OPS-01 | [GitHub Actions on fd3bb06](https://github.com/strengerx/b2b-mto/actions/runs/51936907551) passed verify and release-check on Ubuntu with Node 24. A separate clean Windows worktree ran npm ci and npm run verify. All 367 tests in 24 files passed. Statements 91.66%, branches 86.20%, functions 96.94%, lines 93.72%. Lint passed; the production audit reported zero vulnerabilities.
OPS-02 | The [first branch run](https://github.com/strengerx/b2b-mto/actions/runs/51936602081) failed a real shared error-handler regression (366 passed, one failed). GitHub skipped release-check. Corrected standalone logging without exposing exception details; all 24 shared contracts passed, then both full gates passed.
OPS-03 | An isolated untracked file calling an undefined variable produced no-undef and nonzero npm run verify before coverage. Removed the fixture and reran successfully. No intentional failure was committed.
OPS-04 | Running node server.js in test mode with required configuration missing exited nonzero before listening. The diagnostic named the missing URI and secret keys, not their values.
OPS-05 to OPS-07 | [Probe tests](../../tests/operations.test.js) verified liveness and readiness on a real child server, simulated an unavailable database and confirmed 503 followed by 200 on the next healthy check. [Environment tests](../../tests/environment.test.js) also reject incompatible topology. Listening starts only after connection and account index creation.
OPS-08 | A pending request completed before disconnect; repeated shutdown signals shared one drain. A stalled drain forced connection closure and failure exit. The child server exited 0 on SIGTERM (actual signal on Linux, IPC-triggered signal handler on Windows).
OPS-09 | An injected unexpected exception returned 500 and emitted a sanitized JSON request event with matching request ID and error code. A denied origin returns 403 rather than leaking the origin into logs. Static route templates replace identifiers. The standalone handler has a separate safe fallback.
OPS-10 and OPS-11 | [Recovery drill](../../tests/recovery.test.js) wrote six synthetic collections to disk as BSON, dropped the source and restored to a fresh database on the isolated replica set. Measured **2,667 ms** for restore including index creation and verification in the targeted Windows run. Collection counts matched, category integrity passed, reconciliation dry run found no orphans or mismatches, and authenticated account and product reads succeeded.
OPS-12 | Ran fd3bb06, rolled back to df560fc with its own clean dependency install, then restarted fd3bb06 on the same disposable replica set and port. All three boots returned 200 from readiness and the product list with the expected HAMMER SKU.

### Release boundary

CI checks pushes, pull requests, manual runs and weekly dependency drift. The downstream job cannot run after verification failure. It does not deploy or enforce repository branch protection. The [runbook](../deployment.md) describes TLS, proxy trust, process supervision, log handling, index preparation, backups and rollback. No database migration is required. Rehearsal times are not a production RTO. Production-specific backup validation, host configuration, monitoring and approval remain deployment responsibilities.

All eleven stabilization phases are recorded. Future commerce capabilities are outside this stabilization scope.
