# Roadmap for Phases 11–17

All seven phases are **proposed**. The [completed stabilization history](stabilization/README.md) remains the baseline. Estimates assume one engineer and exclude external approvals. They are planning ranges with no committed dates.

Phase | Outcome | Estimate
--- | --- | ---
[11](#phase-11) | Preserve nested PATCH fields | 0.5–1 day
[12](#phase-12) | Verify production indexes | 1–2 days
[13](#phase-13) | Make account verification and mail reliable | 2–3 days
[14](#phase-14) | Define session retention | 0.5–1 day
[15](#phase-15) | Measure catalog performance and consistency | 2–4 days
[16](#phase-16) | Improve diagnostics and service consistency | 1–2 days
[17](#phase-17) | Verify staging and decide on release | 1–2 days

Start with P1 items. Index verification informs the retention migration. Use the mail workflow to define monitoring needs. Bring all unresolved decisions to Phase 17. Track status in the [register](stabilization/defects.md#follow-up-review) and retain the [audit evidence](known-issues.md).

## Phase 11

**Preserve nested PATCH fields** · B2B-01

Define merge and clearing semantics for brand social links and brand/category SEO. Apply validated leaf updates and document array replacement. Keep managed fields protected.

**Regression checks** — Seed a title, description and keywords. PATCH only the title and read back all three. Repeat with two social links. Test an empty patch, unknown keys, explicit clearing and concurrent edits of different leaves.

**Acceptance** — Persisted siblings survive both sequential and concurrent edits. Invalid input leaves the original unchanged. Swagger examples agree with the tests.

## Phase 12

**Verify production indexes** · B2B-02

Use the [inventory](database-indexes.md) to design a read-only comparison and a separately authorized provisioning step. Include ordered keys, uniqueness, text weights and TTL settings.

**Regression checks** — Compare a complete database, a missing unique index, an incorrect TTL, missing text search and duplicate data. Run the checker twice and compare database state.

**Acceptance** — Missing critical definitions block promotion. Checks write nothing. Provisioning reports conflicts without dropping indexes or deleting records. Repeated application is safe.

## Phase 13

**Make account verification and mail reliable** · B2B-03, B2B-05

Persist account changes, action records and pending delivery together. Design a durable outbox with bounded retry, deduplication, expiry and protected payloads. Preserve generic recovery responses.

**Regression checks** — Interrupt registration and email change during action creation. Simulate provider rejection, timeout, worker restart after delivery and an expired or superseded link.

**Acceptance** — Failed transactions leave no partial account changes. Committed jobs survive restart. Retries stop at the configured limit. Duplicate processing never grants another use of an action. Logs contain no credentials or links.

## Phase 14

**Define session retention** · B2B-06

Agree on retention for expired and revoked sessions, then choose a TTL migration or scheduled cleanup. Review any existing external job and estimate the initial backlog.

**Regression checks** — Seed active, recently revoked and expired sessions on both sides of the cutoff. Check expiration before cleanup, repeated runs and refresh rotation during cleanup.

**Acceptance** — Expired credentials remain unusable before physical deletion. Active records survive. Only eligible records are removed. Document retention, monitoring and how to stop future cleanup.

## Phase 15

**Measure catalog performance and consistency** · B2B-04, B2B-07, B2B-08, B2B-09, B2B-10, B2B-14

Benchmark product details, filtered lists, deep pages and simultaneous tree changes. Compare bounded lookups, shared visibility rules and cursor pagination against the baseline. Specify where snapshot consistency is needed.

**Regression checks** — Run the separate performance suite on identical datasets. Record data size, query plans, p95 latency, memory and retries. Exercise hidden ancestors, concurrent inserts, moves, deletes and paging.

**Acceptance** — Record a repeatable baseline and regression budget before optimizing. Automate comparisons or document a deferral. Preserve visibility, counters and hierarchy invariants. Document paging guarantees and the cursor decision.

## Phase 16

**Improve diagnostics and service consistency** · B2B-11, B2B-12, B2B-13, B2B-15

Measure request latency, error rates, database failures and mail backlog with bounded labels. Review service return shapes, comments and incremental typing separately from behavior changes.

**Regression checks** — Exercise success, validation failure, provider failure and database outage. Inspect redacted telemetry. Run contract tests for any changed service and compare response envelopes.

**Acceptance** — Operators can identify the affected operation without sensitive payloads or user identifiers. Existing API contracts pass. Record a decision for each optional refactor.

## Phase 17

**Verify staging and decide on release** · All open findings

Select an exact candidate SHA. Review [deployment acceptance](deployment.md#release-acceptance), unresolved findings, backups, recovery and rollback in an isolated environment.

**Regression checks** — Run verification and performance checks. Exercise registration through recovery, admin permissions, catalog writes and restoration, readiness during failure and graceful shutdown. Rehearse rollback.

**Acceptance** — Attach test results, index report, recovery timing, outstanding risks and a go or hold decision to the revision. Record explicit operator approval separately before production deployment.

## Completion record

For each phase, add a dated record under [stabilization](stabilization/README.md) with the reviewed SHA, commands, environment, results, residual risks and links to changed contracts. Keep unverified criteria open. Record the owner and due date when assigned.
