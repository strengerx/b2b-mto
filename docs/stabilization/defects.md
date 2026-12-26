# Defect register

IDs are permanent. Add new IDs rather than renumbering. Record the resolving phase, test and commit when closing a finding. Open means reported, not necessarily reproduced.

ID | Finding | Priority | Status
--- | --- | --- | ---
CAT-001 | Missing integrity checker | P0 | Closed Phase 4 - 7e75564; see [verification](phase-04.md#verification-record)
CAT-002 | Descendant hierarchy corruption | P0 | Closed Phase 4 - 7e75564; see [verification](phase-04.md#verification-record)
CAT-003 | Stale breadcrumbs | P0 | Closed Phase 4 - 7e75564; see [verification](phase-04.md#verification-record)
CAT-004 | Subtree depth violation | P0 | Closed Phase 4 - 7e75564; see [verification](phase-04.md#verification-record)
CAT-005 | Incorrect product count helpers | P1 | Closed Phase 2 - 6e1767d; see [verification](phase-02.md#verification-record)
CAT-006 | Client-controlled metrics | P1 | Closed Phase 3 - 81d3c55; see [verification](phase-03.md#verification-record)
CAT-007 | Repeated tree queries | P2 | Closed Phase 3 - 81d3c55; see [verification](phase-03.md#verification-record)
CAT-008 | Incorrect Mongoose middleware | P1 | Closed Phase 1 - 04f3074; see [verification](phase-01.md#verification-record)
BRD-001 | Missing popularity method | P0 | Closed Phase 5 - 31287ee; see [verification](phase-05.md#verification-record)
BRD-002 | Ignored filters | P1 | Closed Phase 2 - 6e1767d; see [verification](phase-02.md#verification-record)
BRD-003 | Sorting mismatch | P1 | Closed Phase 2 - 6e1767d; see [verification](phase-02.md#verification-record)
BRD-004 | View counting inconsistency | P2 | Closed Phase 5 - 31287ee; see [verification](phase-05.md#verification-record)
PRD-001 | Association lifecycle | P0 | Closed Phase 6 - e7b50a3; see [verification](phase-06.md#verification-record)
PRD-002 | Counter reconciliation | P1 | Closed Phase 6 - e7b50a3; see [verification](phase-06.md#verification-record)
PRD-003 | Catalog integration coverage | P1 | Closed Phase 6 - e7b50a3; see [verification](phase-06.md#verification-record)
USR-001 | Missing update validation | P0 | Closed Phase 3 - 81d3c55; see [verification](phase-03.md#verification-record)
USR-002 | Missing account endpoints | P1 | Closed Phase 7 - fe31a2f; see [verification](phase-07.md#verification-record)
USR-003 | Invalid role reference | P0 | Closed Phase 3 - 81d3c55; see [verification](phase-03.md#verification-record)
AUTH-001 | Account recovery | P1 | Closed Phase 7 - fe31a2f; see [verification](phase-07.md#verification-record)
AUTH-002 | Email verification | P1 | Closed Phase 7 - fe31a2f; see [verification](phase-07.md#verification-record)
BASE-001 | Delete and restore consistency | P0 | Closed Phase 2 - 6e1767d; see [verification](phase-02.md#verification-record)
BASE-002 | Update validation | P0 | Closed Phase 2 - 6e1767d; see [verification](phase-02.md#verification-record)
BASE-003 | Response and query contracts | P1 | Closed Phase 2 - 6e1767d; see [verification](phase-02.md#verification-record)
DEP-001 | Dependency advisories | P0 | Closed Phase 1 - 04f3074, 8440e42; see [verification](phase-01.md#verification-record)
TEST-001 | Test instability | P0 | Closed Phase 1 - 04f3074, 8440e42; see [verification](phase-01.md#verification-record)
DOC-001 | Incomplete OpenAPI | P1 | Closed Phase 9 - c951284; [55 operations](routes.md)
OPS-001 | Missing CI and readiness checks | P0 | Closed Phase 10 - c951284, 9e20d0f, fd3bb06; [release checks](phase-10.md#verification-record)
OPS-002 | Missing lint script | P1 | Closed Phase 1 - 04f3074; see [verification](phase-01.md#verification-record)
OPS-003 | Five existing ESLint errors | P1 | Closed Phase 1 - 04f3074; see [verification](phase-01.md#verification-record)
DOC-002 | Local replica set setup example missing | P1 | Closed Phase 1 - 04f3074; see [verification](phase-01.md#verification-record)
DOC-003 | Node 26 experimental localStorage warning in Swagger UI bundle | P2 | Closed Phase 9 - c951284; [fresh import and browser checks](phase-09.md#verification-record)
TEST-002 | Fixture teardown closed unrelated connections | P1 | Closed Phase 8 - c357cea; [cleanup regression](../../tests/contracts/cleanup.test.js)
PERF-001 | Public brand page scanned 200 documents for 20 records | P2 | Closed Phase 8 - c357cea; [query-plan regression](../../tests/performance/catalog.benchmarks.js)


## Follow-up review

[Evidence and scope](../known-issues.md) · [Acceptance criteria](../roadmap.md). Preserve original closure records above. Record a decision and rationale for proposals. Close a defect with a regression test and resolving commit.

ID | Finding | Priority | Status | Target
--- | --- | --- | --- | ---
B2B-01 | Nested PATCH can discard sibling fields | P1 | Open | [Phase 11](../roadmap.md#phase-11)
B2B-02 | Readiness omits required indexes | P1 | Open | [Phase 12](../roadmap.md#phase-12)
B2B-03 | Account writes and verification creation can diverge | P1 | Open | [Phase 13](../roadmap.md#phase-13)
B2B-04 | Product reads build catalog-wide visibility filters | P2 | Open | [Phase 15](../roadmap.md#phase-15)
B2B-05 | Mail delivery lacks durable retries | P2 | Open | [Phase 13](../roadmap.md#phase-13)
B2B-06 | Refresh-session retention is undefined | P2 | Open | [Phase 14](../roadmap.md#phase-14)
B2B-07 | Hierarchy edits can serialize unrelated work | P2 | Open | [Phase 15](../roadmap.md#phase-15)
B2B-08 | Page rows and totals can reflect different instants | P2 | Open | [Phase 15](../roadmap.md#phase-15)
B2B-09 | Review duplicated visibility rules | P3 | Proposed | [Phase 15](../roadmap.md#phase-15)
B2B-10 | Track performance regressions automatically | P3 | Proposed | [Phase 15](../roadmap.md#phase-15)
B2B-11 | Add structured API performance metrics | P3 | Proposed | [Phase 16](../roadmap.md#phase-16)
B2B-12 | Review service return conventions | P3 | Proposed | [Phase 16](../roadmap.md#phase-16)
B2B-13 | Simplify decorative source comments | P3 | Proposed | [Phase 16](../roadmap.md#phase-16)
B2B-14 | Evaluate cursor pagination for deep lists | P3 | Proposed | [Phase 15](../roadmap.md#phase-15)
B2B-15 | Evaluate JSDoc or incremental typing | P3 | Proposed | [Phase 16](../roadmap.md#phase-16)
