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

- [ ] Product implementation is committed and recoverable.
- [ ] Product lifecycle follows documented rules.
- [ ] SKU uniqueness is enforced at database level.
- [ ] Association changes are transactional.
- [ ] Counter changes occur exactly once.
- [ ] No negative counters are possible through supported operations.
- [ ] Active products cannot reference deleted required associations.
- [ ] Reconciliation detects and corrects discrepancies.
- [ ] Concurrent operations preserve business invariants.
- [ ] All product regression tests pass.

---
