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

- [ ] CI passes on a clean checkout.
- [ ] Failed required checks prevent release.
- [ ] Dependency checks are automated.
- [ ] Health and readiness endpoints are functional.
- [ ] Structured logging is operational.
- [ ] Request IDs support troubleshooting.
- [ ] Graceful shutdown works.
- [ ] Production configuration is documented.
- [ ] Backup restoration has been tested.
- [ ] Rollback has been rehearsed.
- [ ] No production deployment occurs without approval.

---
