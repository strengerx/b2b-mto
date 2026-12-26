# Deployment requirements

- Install the lockfile with npm ci, run [verification](testing.md) and deploy the tested revision. Runtime needs the local Swagger distribution and the browser assets under src. Do not expose the source tree as a static directory.
- Set NODE_ENV=production, use a secret store, configure HTTPS, exact origins, a verified mail sender and a fixed proxy chain. See [environment](environment.md). Forward /account/, /api-docs/, /health/ and API paths. Production business requests need an allowed Origin except same-origin browser GETs. Preserve credentials and X-CSRF-Token.
- Prepare a transaction-capable [database](database.md), required indexes and an eligible ADMIN. Review [maintenance reports](catalog-integrity.md). The documentation and probes need no document migration.
- Run npm start. Check GET /health/live for process status and GET /health/ready for a writable database before routing traffic. Both use the normal envelope. On 503 remove the instance from traffic, not necessarily from service. Startup rejects invalid settings before binding.
- Verify account links and a public list. Limit access to documentation at the proxy if required. Probes do not test mail delivery or every database permission. On regression restore the previous application revision and settings; data rollback is a separate reviewed operation.

## Release gate and supervision

Use Node 24 as in [CI](../.github/workflows/ci.yml). The clean install and npm run verify run on pushes, PRs, manual dispatch and weekly. The latter runs lint, the production dependency audit (high and critical findings block), then all tests with coverage. The release-check job depends on verify. Monitor failures and dependency alerts; review lower severity findings too. Configure required checks in the repository ruleset if enforcing merge protection. Workflow dependencies gate release eligibility, not administrator pushes.

There are no deployment credentials or deployment steps in this workflow. Before promoting a specific SHA require recorded operator approval, green jobs on that revision, a tested backup of the target data, reviewed index and migration changes and a retained previous artifact. This release does not require a schema migration. Do not copy a live production database into developer workspaces.

Terminate TLS at a trusted proxy, redirect HTTP at the edge and restrict direct backend access. Overwrite untrusted forwarding headers. Set TRUST_PROXY_HOPS to the actual fixed hop count. Use a process supervisor with restart backoff for failures. Remove the instance from the load balancer, send SIGTERM and allow more than 10 seconds before a forced kill. The server drains HTTP, disconnects Mongoose and exits 0 on normal shutdown; fatal errors or timeout exit 1. SIGINT follows the same drain path.

## Logs and alerts

Collect stdout and stderr as JSON lines. At info level HTTP completion events carry timestamp, requestId, method, route template (or unmatched), status, durationMs and code. Use X-Request-ID for support. A 499 indicates an interrupted response. Warn and error levels omit successful requests. Never add raw headers, paths, query strings, payloads, exception messages or email links. The proxy must redact those independently. Restrict log access, rotate daily and expire after the approved retention window; configure an explicit retention period before rollout. Alert on repeated readiness failures, rising 5xx rates, shutdown timeouts and sustained latency regressions.

## Backup and restoration

1. Record the deployed SHA, database version, indexes, collection counts and recovery point. Take an encrypted provider snapshot or consistent database-tools backup. Quiesce writes if the backup cannot guarantee a consistent point in time. Keep a separate access-controlled copy with tested retention.
2. Restore into a fresh isolated replica set with outbound email disabled. Never overwrite a live database for rehearsal. Time from restore start through index verification. Compare counts, unique constraints and index definitions. Keep restored credentials and user data inside the restricted environment.
3. Point an isolated process at the restored database. Run npm run categories:check, npm run catalog:check and npm run catalog:reconcile -- --dry-run. Investigate any nonzero result. Verify an authorized account read, a known product and readiness. Record results and remove the rehearsal environment securely.
4. The [automated recovery test](../tests/recovery.test.js) uses a small quiescent synthetic BSON fixture. It is not a production backup tool or recovery-time estimate.

## Rollback

Stop promotion, drain the candidate and preserve failure evidence. Start the previous immutable artifact with its matching dependencies and settings against a compatible database. Check readiness, account access and product reads before shifting traffic. If a future migration is incompatible, stop writes and obtain a separate recovery decision; do not silently roll back data or discard intervening writes. Reconcile the catalog and monitor error rates after restoring traffic. See the [rehearsal](stabilization/phase-10.md#verification-record).


## Release acceptance

Copy this checklist into the release record for each candidate. These boxes describe outstanding evidence for that environment. The CI release-check job does not collect it.

- [ ] Identify the immutable SHA, artifact, target, operator and successful CI run. Review [open findings](stabilization/defects.md#follow-up-review) and document disposition, owner and residual risk.
- [ ] Compare [actual indexes](database-indexes.md) with the candidate models. Resolve absent critical constraints, test brand search and confirm an eligible administrator.
- [ ] Verify TLS, allowed origins, proxy settings, protected cookies and provider delivery to a controlled inbox. Exercise verification, recovery, refresh and logout.
- [ ] In staging, test partial nested edits, category moves, product restore, counter checks and ADMIN versus CLIENT access.
- [ ] Record performance results, monitoring coverage, database failure behavior and graceful shutdown. Confirm the previous artifact is available.
- [ ] Record backup identity, isolated restore result, measured recovery time and rollback rehearsal. Investigate unexpected data differences.
- [ ] Record a go or hold decision, approving operator and timestamp for this SHA. Keep traffic on the existing revision while required evidence or approval is missing.
