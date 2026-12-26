# Phase 8 — Integration testing and performance
**Priority:** P1
**Objective:** Verify the complete application across module boundaries.

Regression tests should already have been added during each previous phase. This phase concentrates on system-wide behavior.

## 8.1 Organize the test suite
Suggested structure:

```
tests/
  setup/
    database.js
    environment.js

  fixtures/
    users.js
    categories.js
    brands.js
    products.js

  unit/
    services/
    validators/
    utilities/

  integration/
    auth/
    users/
    categories/
    brands/
    products/
    catalog/

  concurrency/
    categories.test.js
    products.test.js
    counters.test.js

  contracts/
    responses.test.js
    pagination.test.js
    errors.test.js

  e2e/
    account-lifecycle.test.js
    catalog-lifecycle.test.js
    admin-workflow.test.js
```

## 8.2 Testing strategy

Test type | Purpose
--- | ---
Unit | Verify isolated logic
Integration | Verify database and service interactions
API | Verify complete HTTP request processing
Contract | Verify response consistency
Regression | Prevent known defects returning
Concurrency | Verify competing operations
E2E | Verify complete business workflows
Performance | Detect excessive queries and slow operations

## 8.3 Complete catalog lifecycle test
Execute a full workflow:

1. Create an administrator.
2. Authenticate.
3. Create a root category.
4. Create child categories.
5. Create a brand.
6. Create products.
7. Verify category counters.
8. Verify brand counters.
9. Rename the root category.
10. Verify descendant breadcrumbs.
11. Move the child category.
12. Verify product associations.
13. Attempt to delete the assigned brand.
14. Confirm deletion is rejected.
15. Reassign products.
16. Delete the original brand.
17. Delete a product.
18. Restore the product.
19. Run integrity checks.
20. Run counter reconciliation in dry-run mode.
Expected final state:

- Zero invalid category relationships.
- Zero orphaned active products.
- Zero incorrect counters.
- Zero unexpected server errors.

## 8.4 Route completeness testing
Create a route inventory containing:

- HTTP method.
- Path.
- Authentication requirement.
- Authorization requirement.
- Validation schema.
- Expected successful response.
- Expected failure responses.
- Corresponding integration test.
- OpenAPI operation.
This directly addresses the audit finding where 212 tests passed while two administrative endpoints remained broken.

## 8.5 Database index review
Review actual query patterns for indexes covering:

- Category parent lookups.
- Category ancestor lookups.
- Category slug lookup.
- Brand search and listing.
- Product SKU.
- Product category.
- Product brand.
- Product status and deletion filters.
- User email.
- Session expiration.
Use representative test data and database query plans before adding indexes.

## 8.6 Performance validation
Proposed benchmark dataset:

Entity | Records
--- | ---
Users | 1,000
Categories | 500
Brands | 200
Products | 10,000

Initial performance targets should be measured on a documented test environment.

Operation | Proposed target
--- | ---
Product listing | p95 under 300 ms
Brand listing | p95 under 250 ms
Product detail | p95 under 200 ms
Category tree of 500 records | p95 under 500 ms
Product creation | p95 under 750 ms

These are proposed engineering targets. They should be adjusted after establishing a measured baseline on representative hardware.

## 8.7 Coverage policy
Suggested initial targets:

Area | Target
--- | ---
Overall statement coverage | ≥ 85%
Overall branch coverage | ≥ 80%
Critical service logic | ≥ 90%
Confirmed audit defects | 100% regression coverage
Registered endpoints | 100% functional test coverage
Privileged endpoints | 100% permission coverage
Critical state transitions | 100% scenario coverage

Coverage percentages alone should never determine release readiness.

## Regression tests

- Complete account lifecycle.
- Complete catalog lifecycle.
- Administrative workflows.
- Failed transaction recovery.
- Pagination consistency across modules.
- Visibility consistency across modules.
- Concurrent catalog modifications.
- Database cleanup after failed tests.
- Empty database behavior.
- Existing-data migration behavior.
- Every registered route executes its intended service.

## Acceptance criteria

- [x] All registered endpoints have functional integration coverage.
- [x] Every confirmed defect has a regression test.
- [x] Complete catalog workflow passes.
- [x] Complete account lifecycle passes.
- [x] Concurrency tests preserve all defined invariants.
- [x] Test execution is reproducible.
- [x] No unexplained intermittent failures remain.
- [x] Database indexes have documented justification.
- [x] Performance measurements are recorded.
- [x] Agreed coverage thresholds are met.

---

## Verification record

**Complete** on test/phase-08-integration, implementation c357cea. [Test guide](../../tests/README.md) / [route inventory](routes.md). Only disposable MongoDB instances were used. No production database was migrated.

### Cross-module evidence

- [System workflows](../../tests/e2e/workflows.test.js) compare every mounted Express method/path to the inventory, exercise each successful response and reject unknown query keys. All 53 explicit JSON operations ran: 17 public, 4 bearer, 22 admin, 6 public with admin previews, 2 cookie/CSRF and 2 action-link operations. The same inventory drives denial tests for all admin and preview paths, anonymous bearer requests and missing CSRF. The link suites cover invalid, expired and replayed credentials. Static Swagger and account assets have separate smoke checks.
- The catalog journey starts empty, authenticates a real admin, creates a hierarchy, brand and two products, verifies direct counts, renames and moves categories, checks live breadcrumbs and associations, rejects deletion until reassignment, and exercises restoration. Final category report: zero issues. Reconciliation dry-run: two live products, zero mismatches, zero orphan groups, zero writes.
- The account journey covers pending registration, resend, verification, login, profile/password changes, recovery, refresh, logout, staff promotion, deactivation, activation, deletion and inactive restoration. A separate test exercises tied sort values across four paged resources, empty pages and privileged previews.
- Existing suites retain stable paths so earlier phase evidence remains usable. [Cleanup tests](../../tests/contracts/cleanup.test.js) inject setup and body failures and inspect the database list from a separate connection. An initial run showed that global disconnect closed the observer too. Teardown now closes only the fixture connection, with an explicit failure path during setup.
- [Service contracts](../../tests/contracts/services.test.js) exercise rejected credential constraints, invalid refresh writes, unsafe updates, failed reconciliation verification and the brand index. Before adding the index, the new index assertion failed while the other four contracts passed.

### Regression traceability

Register IDs | Regression evidence
--- | ---
BASE-001 through BASE-003 | [Shared API contracts](../../tests/shared.contracts.test.js), [service guards](../../tests/contracts/services.test.js), cross-resource paging
CAT-001 through CAT-008 | [Hierarchy](../../tests/categories.hierarchy.test.js), [integrity, concurrency and rollback](../../tests/categories.integrity.test.js), [permissions](../../tests/access.test.js)
BRD-001 through BRD-004 | [Brand integration](../../tests/brands.integration.test.js) and shared contracts, including competing writes
PRD-001 through PRD-003 | [Transactional lifecycle](../../tests/products.lifecycle.test.js), [counter race and repair](../../tests/catalog.reconciliation.test.js), [HTTP writes](../../tests/products.integration.test.js)
USR-001 through USR-003, AUTH-001 and AUTH-002 | [Accounts and legacy migration](../../tests/accounts.lifecycle.test.js), [sessions](../../tests/auth.sessions.test.js), [mail](../../tests/account.mail.test.js), access matrix
TEST-001, DEP-001, OPS-002, OPS-003 and DOC-002 | Repeated full runs, failed-suite cleanup, lockfile check, dependency audit, lint, [environment and transaction tests](../../tests/environment.test.js), [local setup](../../README.md)

The 53-operation inventory marks only three operations currently in OpenAPI. It checks for drift, not documentation completeness. DOC-001 and the reproduced Node 26 Swagger warning DOC-003 stay assigned to Phase 9. OPS-001 (CI/readiness) stays assigned to Phase 10. These open release tasks are not counted as fixed by passing application tests.

### Performance and indexes

Run npm run test:performance separately. [Benchmark](../../tests/performance/catalog.benchmarks.js): Windows 10.0.26300, Ryzen 3 5300U, 8 logical CPUs, approximately 7 GiB system memory, Node 26.14.0, MongoDB 8.3.16, one local WiredTiger replica member. Seed: 1,000 users, 1,000 sessions, 500 categories (20 roots), 200 brands, 10,000 products. Each operation used five warm-ups then 40 sequential HTTP requests through Supertest including middleware, database and JSON decoding. Nearest-rank p95 is sample 38 after sorting. The 45 creates left 10,045 products and a clean integrity check. These are local warm latency observations, not a production throughput guarantee.

Operation | p50 ms | p95 ms | Maximum ms | p95 gate ms
--- | ---: | ---: | ---: | ---:
Product list | 45.50 | 56.91 | 62.48 | <300
Brand list | 12.96 | 15.22 | 25.58 | <250
Product detail | 19.82 | 29.87 | 37.84 | <200
Category tree | 16.27 | 28.60 | 36.01 | <500
Product create | 22.47 | 36.05 | 36.40 | <750

Winning plans below use executionStats; figures are returned / documents examined / keys examined. Output is recorded locally in catalog-performance.log on each benchmark run.

- Category parent/order: 24/24/24. Unique slug: 1/1/1. A diagnostic ancestors._id lookup scanned 500 rows for 24 results. No application path uses that cached relationship for traversal; the tree follows current parent links in one query, so no speculative multikey index was added.
- Brand text index (name, description, labels): 10/20/10. The old status.isActive plan read 200 documents and keys for a page of 20. A disposable candidate and the final schema both produced 20/20/20 with deletedAt, status.isActive, order, _id. The benchmark now guards examined documents. This is a tenfold reduction in examined rows, not a latency speedup claim. Production auto-indexing is off; see the [manual index command](../../README.md#testing).
- Product SKU: 1/1/1. Direct category and brand references: 20/20/20 and 50/50/50. Public first page via reverse _id: 20/20/20. The unpaginated visibility predicate for the total examined all 10,000 live rows via isActive. A broad count remains linear; benchmark selective and larger workloads before adding another index.
- User email: 1/1/1. Session expiration range: 101/101/101 via expiresAt. This is a lookup index, not a change to refresh-token retention.

### Final checks

- npm test and npm run test:coverage each passed all 357 tests in 21 files. The separate Phase 0 configuration passed 4/4 probes. The performance suite passed 1/1.
- V8 coverage across all source JavaScript, including browser scripts: statements 87.80% to 90.97% (1,381/1,518), branches 81.22% to 84.79% (831/980), lines 93.14%, functions 96.38%. Enforced minimums: 85% statements and 80% branches overall, 90% statements per critical module. Lowest critical result: catalog associations at 90.32%. Authentication rose from 62.5% to 93.75% and refresh-token service coverage from 76% to 96%.
- Lint and the clean-install dry run passed. npm audit reported zero vulnerabilities. The logout 503 is an intentional database failure test.

Next: [Phase 9](phase-09.md).
