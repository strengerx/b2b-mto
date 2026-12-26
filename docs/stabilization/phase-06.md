# Phase 6 — Product lifecycle and catalog consistency
**Priority:** P0
**Objective:** Guarantee consistency between products, categories and brands.

This phase builds on your existing uncommitted product implementation.

## 6.1 Review existing product functionality
Preserve and verify the existing implementation of:

- Product creation.
- SKU uniqueness.
- Product pricing.
- Product retrieval.
- Product updates.
- Soft deletion.
- Restoration.
- Category associations.
- Brand associations.
- Transaction handling.
- Product count management.

## 6.2 Establish product invariants
Proposed rules:

1. Every active product must reference valid required associations.
2. SKU uniqueness must be enforced by the database.
3. Prices must satisfy the approved pricing model.
4. Product creation must update relevant counters exactly once.
5. Product deletion must decrement relevant counters exactly once.
6. Product restoration must validate current associations.
7. Product reassignment must update old and new counters.
8. Failed product operations must leave counters unchanged.
9. Counters must never become negative.
10. Every stored count must match the defined product population.
For monetary values, use a consistent representation such as integer paise or an appropriate decimal type.

## 6.3 Define product counter semantics
Recommended initial definition:

> `productCount` represents the number of non-deleted products directly assigned to a category or brand.
Keep published-product counts and descendant-inclusive counts separate if the application requires them.

This distinction prevents ambiguous category metrics.

### Counter transition matrix

Operation | Old category | New category | Old brand | New brand
--- | --- | --- | --- | ---
Create product | — | +1 | — | +1
Update name | 0 | 0 | 0 | 0
Change category | -1 | +1 | 0 | 0
Change brand | 0 | 0 | -1 | +1
Change both | -1 | +1 | -1 | +1
Soft delete | -1 | — | -1 | —
Restore | — | +1 | — | +1
Failed operation | 0 | 0 | 0 | 0
Repeated deletion | 0 | 0 | 0 | 0

Optional brand associations should only affect counters when a brand is actually assigned.

## 6.4 Implement transactional product creation
Controller → product service → start transaction → validate active associations → create product → increment category and applicable brand counts → commit and return product. Abort on failure and return a domain error.

Ensure association validation and counter updates participate in the same transaction.

## 6.5 Implement transactional reassignment
Example:

A product currently belongs to:

- Category A.
- Brand X.
It is moved to:

- Category B.
- Brand Y.
Required operations:

1. Load the existing product.
2. Determine which associations changed.
3. Validate new associations.
4. Decrement Category A.
5. Increment Category B.
6. Decrement Brand X.
7. Increment Brand Y.
8. Update the product.
9. Commit.
If an association is unchanged, skip its counter modifications.

## 6.6 Implement safe deletion and restoration

### Deletion

- Confirm the product is currently active.
- Perform a conditional state transition.
- Decrement relevant counters.
- Commit all changes together.

### Restoration

- Confirm the product is deleted.
- Confirm the SKU satisfies the approved uniqueness policy.
- Verify required categories and brands remain available.
- Restore the product.
- Increment counters.
- Commit.

### Restoration with missing associations
Recommended behavior:

```
{
  "success": false,
  "error": {
    "code": "PRODUCT_ASSOCIATION_UNAVAILABLE",
    "message": "The product requires a valid category before restoration"
  }
}
```
Provide an administrative reassignment workflow for affected products.

## 6.7 Implement counter reconciliation
Create a catalog maintenance service.

```
src/
  module/
    catalog/
      catalog.integrity.service.js
      catalog.reconciliation.service.js
```

Responsibilities:

- Aggregate actual product counts.
- Compare actual counts with stored metrics.
- Identify orphaned associations.
- Report discrepancies.
- Repair counters through an explicit operation.
- Verify the repair result.

### Proposed reconciliation report

```
{
  "success": true,
  "data": {
    "categoriesChecked": 50,
    "brandsChecked": 20,
    "productsChecked": 1200,
    "mismatches": 2,
    "details": [
      {
        "entity": "category",
        "id": "category-id",
        "storedCount": 15,
        "actualCount": 18,
        "difference": 3
      }
    ]
  }
}
```
Provide:

```
npm run catalog:check
npm run catalog:reconcile -- --dry-run
```
Coordinate reconciliation with concurrent product writes so a repair cannot overwrite a newer legitimate count.

## 6.8 Establish concurrency testing
This is particularly relevant to your RaceLab project and advanced backend learning.

Simulate concurrent operations against the same records.

Scenario | Expected invariant
--- | ---
20 products created in one category | Counter increases by 20
Two attempts to create the same SKU | One product created
Two deletion requests for one product | Counter decremented once
Two restoration requests | Counter incremented once
Product creation during category deletion | No active orphaned product
Product reassignment during brand deletion | Valid final associations
Failed product transaction | Original counts preserved

MongoDB transaction retries must not duplicate external side effects or produce incorrect counters.

## Regression tests

Test ID | Scenario | Expected result
--- | --- | ---
PRD-01 | Create valid product | Product and counters created
PRD-02 | Duplicate SKU | Conflict
PRD-03 | Invalid category | Rejected
PRD-04 | Deleted category | Rejected
PRD-05 | Deleted brand | Rejected
PRD-06 | Negative price | Rejected
PRD-07 | Invalid discount | Rejected
PRD-08 | Change category | Both category counts correct
PRD-09 | Change brand | Both brand counts correct
PRD-10 | Update unrelated field | Counters unchanged
PRD-11 | Delete product | Counters decremented
PRD-12 | Delete product twice | Single decrement
PRD-13 | Restore product | Counters incremented
PRD-14 | Restore product twice | Single increment
PRD-15 | Restore with deleted association | Rejected
PRD-16 | Failure after product insertion | Transaction rolled back
PRD-17 | Failure during counter update | Transaction rolled back
PRD-18 | Concurrent creation | Accurate counters
PRD-19 | Concurrent deletion | Accurate counters
PRD-20 | Concurrent duplicate SKU | One successful insertion
PRD-21 | Counter discrepancy | Detected
PRD-22 | Counter reconciliation | Corrected
PRD-23 | Repeated reconciliation | No further changes
PRD-24 | Reconciliation dry run | No database changes
PRD-25 | Association deletion competing with creation | No invalid references

## Acceptance criteria

- [x] Product implementation is committed and recoverable.
- [x] Product lifecycle follows documented rules.
- [x] SKU uniqueness is enforced at database level.
- [x] Association changes are transactional.
- [x] Counter changes occur exactly once.
- [x] No negative counters are possible through supported operations.
- [x] Active products cannot reference deleted required associations.
- [x] Reconciliation detects and corrects discrepancies.
- [x] Concurrent operations preserve business invariants.
- [x] All product regression tests pass.

---

## Verification record

**Complete** on fix/phase-06-products. The original product implementation was preserved at d3699ad; Phase 6 changes are in e7b50a3. All ten acceptance checks verified. See [client and maintenance instructions](../../README.md#product-lifecycle-and-catalog-maintenance-phase-6).

### Decisions

- Create, update and restore validate the complete resulting category path and optional brand inside the transaction. Invalid associations return 400 with PRODUCT_ASSOCIATION_UNAVAILABLE. Admin restoration accepts only optional categoryId and brandId overrides, including null to clear a brand. Invalid replacements leave deletion and links intact. No new privilege or separate public endpoint was introduced.
- A unique database index reserves normalized SKUs even after deletion. Prices are non-negative safe integers in currency minor units or null for quotes. Discounts are not part of this contract and are rejected rather than interpreted.
- A non-deleted product counts exactly once at its assigned category and, if present, its brand. This includes hidden products, not parent rollups. Only changed assignments receive a delta. Guarded updates prevent underflow; missing or invalid counters fall back to a scoped recount in the same session. Use reconciliation for pre-existing drift.
- [Inspection](../../src/module/catalog/catalog.integrity.service.js) groups actual assignments and reports mismatches and orphan groups, including an example product ID. [Reconciliation](../../src/module/catalog/catalog.reconciliation.service.js) writes only on explicit execution, verifies the result in the same snapshot transaction and leaves orphaned products untouched. A concurrent write to a target invalidates the repair snapshot and the transaction retries from inspection.
- No migration required. Checks and repair tests ran on disposable replica-set databases only, not the project database.

### Regression evidence

- Before implementation, four of nine initial lifecycle groups failed (ancestor eligibility, direct price validation, restoration error contract and insertion ordering). All five maintenance groups failed because the services and CLI were absent.
- PRD-01 through PRD-10: [HTTP product tests](../../tests/products.integration.test.js) and [lifecycle tests](../../tests/products.lifecycle.test.js) cover normalized SKU conflicts, invalid pricing, unavailable associations, individual and joint moves, optional brand removal and unchanged assignments. These address PRD-001.
- PRD-11 through PRD-17: repeated deletion/restoration, successful and rejected replacement links, injected failure after insertion, mid-reassignment failure and rollback of earlier counters. The existing outer-session [rollback test](../../tests/shared.contracts.test.js) remains green.
- PRD-18 through PRD-20 and PRD-25: twenty concurrent inserts yielded twenty products and both counts at twenty. Duplicate SKU, delete and restore races had one winner each. Category deletion competed with creation; brand deletion competed with reassignment. Final links and counts agreed. This closes PRD-003.
- PRD-21 through PRD-24: [maintenance tests](../../tests/catalog.reconciliation.test.js) cover unchanged dry-run snapshots, exact corrections, repeated execution, explicit CLI modes, orphan detection, atomic abort on brand failure and a product commit forced between inspection and repair. This closes PRD-002.
- Final npm run lint: clean. Final npm test: **333/333 passed in 16 files**. Separate npm test -- --config tests/phase-00.config.js: **4/4 passed**. Existing Node 26 warning remains tracked as DOC-003.

Next: [Phase 7](phase-07.md).
