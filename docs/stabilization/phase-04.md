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

- [x] Integrity endpoint is functional.
- [x] No unsupported service method calls remain.
- [x] Moving categories rebuilds every affected descendant.
- [x] Renaming categories updates descendant breadcrumbs.
- [x] Subtree depth validation is correct.
- [x] Circular relationships are prevented.
- [x] Category deletion respects product associations.
- [x] Failed writes leave the tree unchanged.
- [x] Tree retrieval avoids per-node database queries.
- [x] Incorrect Mongoose middleware is corrected.
- [x] Existing data can be inspected and safely repaired.
- [x] All category regression tests pass.

---

## Verification record

**Complete** on fix/phase-04-categories, implementation 7e75564. All twelve acceptance checks verified. See [API migration and operator instructions](../../README.md#category-hierarchy-and-maintenance-phase-4).

### Decisions and scope

- Create, move, rename, archive, delete and maintenance writes share a revision document in the same MongoDB transaction. An overlapping writer must retry against fresh state. Existing transaction sessions are reused. The service is the boundary for structural writes; direct database edits do not participate in this protocol.
- Parent links determine paths and subtree membership, even with stale metadata. Category saves and single-record parent updates derive paths from bounded ancestor walks. Moves validate the deepest resulting path before writes. Structural updates assemble the hierarchy in memory and batch descendants; the public tree retains its one-query implementation. This targets moderate catalogs; measure large catalogs in Phase 8.
- Leaf deletion needs no cascade. Branch deletion requires moveUp or archive. Both promote direct children and rebuild descendants; archive also disables all surviving descendants. Any non-deleted product assignment in the branch blocks either operation regardless of cached counts. This preserves hidden assignments too. A parent cannot be disabled while its descendants are active.
- The read-only checker covers live categories, historical parent references and non-deleted product assignments. Repair only changes unambiguous derived fields; it never guesses new parents or deletes rows. Dry-run, execute, transactional backup, guarded rollback and recheck are documented in the operator instructions. No project database was modified. No schema migration is required.

### Regression evidence

- Before implementation, eight of nine initial [integrity tests](../../tests/categories.integrity.test.js) failed; the pre-existing single-query tree passed.
- CAT-01 through CAT-11: root and child paths, unavailable parents, self and descendant cycles with stale ancestry, root moves, renames and slug changes, exact-limit success and too-deep rejection. These close CAT-002, CAT-003 and CAT-004.
- CAT-12 through CAT-15: injected descendant write failure, [sibling collision rollback](../../tests/categories.hierarchy.test.js), actual product assignment checks, archive, promotion, explicit HTTP cascade policy and [managed field validation](../../tests/access.test.js). The [shared transaction regression](../../tests/shared.contracts.test.js) removes the restored product before promotion and still verifies outer rollback.
- CAT-16 through CAT-19: healthy admin endpoint (CAT-001), corrupted and ambiguous fixtures, opposing concurrent moves with exactly one winner, and 100 nodes assembled with one category find.
- CAT-20 through CAT-22: unchanged dry-run snapshots, repeat execution with no changes, exact rollback, refusal after a newer edit, invalid CLI modes, safe integer counters and underflow prevention. The CLI ran as separate Node processes against the disposable replica set.
- Final npm run lint: clean. Final npm test: **306/306 passed in 13 files**. Separate npm test -- --config tests/phase-00.config.js: three passed, including both category probes. Only BRD-001 remains red, assigned to Phase 5. DOC-003 remains a non-failing warning.

Next: [Phase 5](phase-05.md).
