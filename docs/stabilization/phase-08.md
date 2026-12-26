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

- [ ] All registered endpoints have functional integration coverage.
- [ ] Every confirmed defect has a regression test.
- [ ] Complete catalog workflow passes.
- [ ] Complete account lifecycle passes.
- [ ] Concurrency tests preserve all defined invariants.
- [ ] Test execution is reproducible.
- [ ] No unexplained intermittent failures remain.
- [ ] Database indexes have documented justification.
- [ ] Performance measurements are recorded.
- [ ] Agreed coverage thresholds are met.

---
