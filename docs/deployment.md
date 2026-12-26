# Deployment requirements

- Install the lockfile with npm ci, run [verification](testing.md) and deploy the tested revision. Runtime needs the local Swagger distribution and the browser assets under src. Do not expose the source tree as a static directory.
- Set NODE_ENV=production, use a secret store, configure HTTPS, exact origins, a verified mail sender and a fixed proxy chain. See [environment](environment.md). Forward /account/, /api-docs/, /health/ and API paths. Production business requests need an allowed Origin except same-origin browser GETs. Preserve credentials and X-CSRF-Token.
- Prepare a transaction-capable [database](database.md), required indexes and an eligible ADMIN. Review [maintenance reports](catalog-integrity.md). The documentation and probes need no document migration.
- Run npm start. Check GET /health/live for process status and GET /health/ready for a writable database before routing traffic. Both use the normal envelope. On 503 remove the instance from traffic, not necessarily from service. Startup rejects invalid settings before binding.
- Verify account links and a public list. Limit access to documentation at the proxy if required. Probes do not test mail delivery or every database permission. On regression restore the previous application revision and settings; data rollback is a separate reviewed operation.

CI and final release checks remain [Phase 10](stabilization/phase-10.md) work. A passing probe alone is not release approval.
