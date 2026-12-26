# Phase 4 — Category hierarchy and data integrity
**Priority:** P0
**Objective:** Guarantee consistent category relationships during creation, movement, renaming and deletion.

This is one of the most important implementation phases.

## 4.1 Define category invariants
The following conditions must always hold:

1. A category cannot be its own parent.
2. A category cannot be moved under its descendant.
3. A parent must exist and be eligible.
4. A category's `level` must equal its ancestor count.
5. Ancestors must be ordered from root to direct parent.
6. Descendant breadcrumbs must reflect current ancestor names and slugs.
7. No category may exceed the configured maximum depth.
8. A category cannot have duplicate ancestors.
9. Ordinary category updates cannot directly modify product metrics.
10. A failed hierarchy operation must leave the original tree unchanged.

## 4.2 Implement category integrity checking
Fix the missing method:

```
categoryService.checkIntegrity()
```
The checker should identify:

- Missing parents.
- Circular relationships.
- Incorrect ancestor references.
- Incorrect levels.
- Incorrect ancestor ordering.
- Stale ancestor names.
- Stale ancestor slugs.
- Excessive depth.
- Invalid active/deleted relationships.
- Product counter discrepancies where applicable.

### Proposed response

```
{
  "success": true,
  "data": {
    "checked": 125,
    "issues": 2,
    "valid": false,
    "details": [
      {
        "categoryId": "category-id",
        "code": "ANCESTOR_MISMATCH",
        "message": "Stored ancestors differ from parent hierarchy"
      },
      {
        "categoryId": "another-id",
        "code": "INVALID_LEVEL",
        "expected": 3,
        "actual": 2
      }
    ]
  }
}
```
The integrity checker should be read-only. Data repair should be a separate, explicitly invoked operation.

## 4.3 Rebuild descendants during category movement

### Original hierarchy
Electronics → Computers → Laptops → Gaming Laptops; Office Equipment is a separate root.

Move `Computers` under `Office Equipment`.

### Expected hierarchy
Office Equipment → Computers → Laptops → Gaming Laptops; Electronics remains a root.

Every affected descendant must receive an updated ancestor path and level.

### Implementation sequence

1. Load the category.
2. Load the proposed parent.
3. Load the affected subtree.
4. Validate the proposed parent relationship.
5. Calculate the subtree's relative height.
6. Validate the resulting maximum depth.
7. Construct updated ancestor paths.
8. Update the selected category.
9. Update every affected descendant.
10. Commit the transaction.
11. Return the updated category.
Coordinate overlapping hierarchy writes so concurrent moves cannot jointly introduce a cycle or stale descendants. A shared hierarchy revision record is one possible approach.

## 4.4 Correct subtree depth validation
Assuming the root has level `0`:

```
New category level = New parent level + 1

Subtree height = Deepest descendant level
                 - Current category level

Resulting deepest level = New category level
                          + Subtree height
```

The movement is permitted when:

\[
\text{NewLevel}+\text{SubtreeHeight}
\leq \text{MaximumAllowedLevel}
\]
### Example

Property | Value
--- | ---
Maximum allowed level | 5
Current category level | 1
Deepest descendant level | 4
Subtree height | 3
Proposed new level | 3
Resulting deepest level | 6

**Expected result:** Reject the move.

Even though the moved category itself fits within the limit, its deepest descendant would exceed it.

## 4.5 Rebuild breadcrumbs during rename
When a category's name or slug changes:

- Update the selected category.
- Locate every descendant containing that category in its ancestors.
- Replace the relevant ancestor metadata.
- Preserve unrelated ancestor information.
- Complete the operation transactionally.

## 4.6 Correct category deletion
Recommended deletion policy:

Condition | Behavior
--- | ---
No children or active products | Allow soft deletion
Active products assigned | Reject until reassigned
Child categories exist | Require explicit cascade or reassignment
Descendant contains active products | Reject cascade
Already deleted | Return conflict
Transaction failure | Roll back entire operation

If the existing cascade behavior must remain supported, validate product associations across the entire affected subtree before deleting anything.

## 4.7 Correct product count helpers

- Await all database operations.
- Remove product-count input from category creation schemas.
- Prevent ordinary updates from changing metrics.
- Remove redundant counter update paths.
- Standardize transaction session handling.
- Ensure counters cannot silently become negative.

## 4.8 Optimize category tree construction
Replace recursive per-node database retrieval with an appropriate tree retrieval strategy.

For reasonably sized catalogs:

1. Retrieve the required category documents.
2. Create a map indexed by category ID.
3. Attach children to their parent nodes.
4. Collect root categories.
5. Sort children consistently.
6. Return the assembled tree.
Use bounded subtree queries or alternative traversal strategies when the catalog becomes too large to retrieve in a single operation.

## 4.9 Repair existing category data
Provide a maintenance command with two modes.

```
npm run categories:check
npm run categories:repair -- --dry-run
```
The repair process must:

- Report proposed modifications.
- Avoid silently deleting corrupted data.
- Flag ambiguous missing-parent and circular relationships.
- Require an explicit execution mode for writes.
- Support backup and rollback.
- Recheck integrity after execution.

## Regression tests

Test ID | Scenario | Expected result
--- | --- | ---
CAT-01 | Create root category | Level 0, empty ancestors
CAT-02 | Create child category | Correct parent and ancestors
CAT-03 | Create with missing parent | Rejected
CAT-04 | Assign self as parent | Rejected
CAT-05 | Move under descendant | Rejected
CAT-06 | Move category with descendants | All paths rebuilt
CAT-07 | Move category to root | Levels recalculated
CAT-08 | Rename parent | Descendant breadcrumbs updated
CAT-09 | Change parent slug | Descendant slug references updated
CAT-10 | Move subtree beyond maximum depth | Rejected
CAT-11 | Move subtree exactly to maximum depth | Accepted
CAT-12 | Failure during subtree update | Full rollback
CAT-13 | Delete category with active products | Rejected
CAT-14 | Delete subtree containing assigned products | Rejected
CAT-15 | Submit product count manually | Rejected
CAT-16 | Run integrity check on healthy tree | Zero issues
CAT-17 | Run integrity check on inconsistent fixture | Correct findings
CAT-18 | Concurrent conflicting category moves | Valid final hierarchy
CAT-19 | Tree with 100 categories | No per-node query growth
CAT-20 | Repair dry run | Database remains unchanged
CAT-21 | Repeat successful repair | No further changes
CAT-22 | Product count helper | Resolved numeric result

## Acceptance criteria

- [ ] Integrity endpoint is functional.
- [ ] No unsupported service method calls remain.
- [ ] Moving categories rebuilds every affected descendant.
- [ ] Renaming categories updates descendant breadcrumbs.
- [ ] Subtree depth validation is correct.
- [ ] Circular relationships are prevented.
- [ ] Category deletion respects product associations.
- [ ] Failed writes leave the tree unchanged.
- [ ] Tree retrieval avoids per-node database queries.
- [ ] Incorrect Mongoose middleware is corrected.
- [ ] Existing data can be inspected and safely repaired.
- [ ] All category regression tests pass.

---
