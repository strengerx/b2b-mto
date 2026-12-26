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
OPS-001 | Missing CI and readiness checks | P0 | Open - probes verified in Phase 9 (c951284); CI and release checks remain Phase 10
OPS-002 | Missing lint script | P1 | Closed Phase 1 - 04f3074; see [verification](phase-01.md#verification-record)
OPS-003 | Five existing ESLint errors | P1 | Closed Phase 1 - 04f3074; see [verification](phase-01.md#verification-record)
DOC-002 | Local replica set setup example missing | P1 | Closed Phase 1 - 04f3074; see [verification](phase-01.md#verification-record)
DOC-003 | Node 26 experimental localStorage warning in Swagger UI bundle | P2 | Closed Phase 9 - c951284; [fresh import and browser checks](phase-09.md#verification-record)
TEST-002 | Fixture teardown closed unrelated connections | P1 | Closed Phase 8 - c357cea; [cleanup regression](../../tests/contracts/cleanup.test.js)
PERF-001 | Public brand page scanned 200 documents for 20 records | P2 | Closed Phase 8 - c357cea; [query-plan regression](../../tests/performance/catalog.benchmarks.js)
