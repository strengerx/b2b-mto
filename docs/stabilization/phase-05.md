# Phase 5 — Brand module completion
**Priority:** P0
**Objective:** Restore complete brand functionality and consistent query behavior.

## 5.1 Implement popularity management
Fix the missing method:

```
brandsService.updatePopularityScore()
```
First, define the meaning of popularity.

Possible implementations:

Strategy | Description
--- | ---
Manual | Administrator controls the score
Automatic | Application calculates score from existing metrics
Hybrid | Automatic score with administrative adjustment

**Recommended initial approach:** Manual administrative scoring using validated numeric bounds until reliable engagement and sales metrics exist.

Implementation requirements:

- Validate the brand ID.
- Validate the permitted score range.
- Check brand eligibility.
- Update the score.
- Return the updated brand.
- Record administrative modification metadata if supported.

## 5.2 Implement advanced filtering
Support all filters accepted by the validation schema.

Examples:

```
GET /brands?country=India

GET /brands?isFeatured=true

GET /brands?isVerified=true

GET /brands?showOnHomepage=true

GET /brands?country=India&isFeatured=true
```

Map public query names to the actual database schema paths.

Ensure boolean `false` is correctly handled.

## 5.3 Fix sorting
Standardize:

```
GET /brands?sortBy=name&sortOrder=asc
```

Supported sorting fields should match the actual brand model.

Examples:

- Name.
- Creation date.
- Display order.
- Popularity score.
- Product count.
Translate the shared API contract into internal Mongoose sorting options.

## 5.4 Correct specialized endpoints
Review all specialized endpoints:

- Featured brands.
- Verified brands.
- Trending brands.
- Top brands.
- Country-based brands.
- Brand search.
- Brand retrieval.
- Brand verification.
- Brand restoration.
Ensure they consistently apply their required filters and visibility rules.

## 5.5 Integrate view counting
Define a view as a successful public brand detail retrieval.

Recommended behavior:

- Increment on eligible brand detail retrieval.
- Exclude list and search requests.
- Exclude unsuccessful requests.
- Exclude administrative previews.
- Use atomic increments.
- Document that the metric represents views unless unique visitor tracking is explicitly implemented.

## 5.6 Enforce brand deletion policy
Prevent deletion when active products still reference the brand, unless an explicit reassignment operation completes successfully.

## Regression tests

Test ID | Scenario | Expected result
--- | --- | ---
BRD-01 | Update popularity | Score persisted
BRD-02 | Invalid popularity score | Rejected
BRD-03 | Missing brand popularity update | 404
BRD-04 | Country filter | Matching records only
BRD-05 | Featured filter | Featured records only
BRD-06 | Verified filter | Verified records only
BRD-07 | Homepage filter | Correct records
BRD-08 | Boolean false filter | False-valued records returned
BRD-09 | Multiple filters | Correct intersection
BRD-10 | Ascending name sorting | Correct order
BRD-11 | Descending popularity sorting | Correct order
BRD-12 | Unsupported sorting | Validation error
BRD-13 | Retrieve brand details | View count increments once
BRD-14 | Retrieve brand list | View count unchanged
BRD-15 | Concurrent view increments | No lost increments
BRD-16 | Delete associated brand | Rejected
BRD-17 | Restore deleted brand | Correct state
BRD-18 | Featured endpoint with inactive brand | Inactive brand excluded

## Acceptance criteria

- [ ] Popularity endpoint is operational.
- [ ] Every accepted filter changes query behavior correctly.
- [ ] Combined filters work.
- [ ] Sorting follows the shared contract.
- [ ] Specialized endpoints enforce their required conditions.
- [ ] Brand views are counted consistently.
- [ ] Brand deletion respects product associations.
- [ ] All brand regression tests pass.

---
