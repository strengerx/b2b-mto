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

- [x] Popularity endpoint is operational.
- [x] Every accepted filter changes query behavior correctly.
- [x] Combined filters work.
- [x] Sorting follows the shared contract.
- [x] Specialized endpoints enforce their required conditions.
- [x] Brand views are counted consistently.
- [x] Brand deletion respects product associations.
- [x] All brand regression tests pass.

---

## Verification record

**Complete** on fix/phase-05-brands, implementation 31287ee. All eight acceptance checks verified. See [client changes](../../README.md#brand-operations-phase-5). No database migration required.

### Decisions

- Popularity is a manual admin score from 0 to 100 inclusive, including fractions. A single conditional update checks availability, sets the score and records the acting administrator. It returns the public brand projection. Popularity is independent of views and product count.
- Filters intersect with endpoint predicates. Both homepage query spellings are supported individually. Dotted and short metric sort names map to stored paths. Text relevance, top product count and seven-day trending have fixed rankings. Unsupported sort overrides and ambiguous aliases now return 422 instead of silently dropping inputs.
- A successful public detail GET atomically returns the post-increment view count. Views count requests, not unique visitors. Viewing does not edit the trending timestamp. HEAD, failed requests, searches, lists and preview reads are excluded.
- Brand deletion checks actual non-deleted assignments, not cached counts. Assignment and deletion write the same brand inside transactions, preventing both from committing against stale eligibility. Restore clears deletion without changing activity or verification. Full product lifecycle and counter reconciliation remain Phase 6 work.

### Regression evidence

- Before implementation, five of six initial [integration groups](../../tests/brands.integration.test.js) failed: missing popularity method (500), country-name rejection, HEAD counting, deletion despite a live reference, and unsupported specialty filters.
- BRD-01 through BRD-03 close BRD-001: score boundaries, fractional values, invalid IDs and bodies, unavailable records, actor persistence and projection. [Permission coverage](../../tests/access.test.js) checks anonymous and non-admin requests.
- BRD-04 through BRD-12 cover individual and combined flags, explicit false, exact countries, sort directions, stable pagination, aliases and invalid sorting alongside [shared contracts](../../tests/shared.contracts.test.js).
- BRD-13 through BRD-15 close BRD-004: 12 simultaneous public requests returned distinct counts 1 through 12 and stored 12. Non-counting routes, missing counters, safe integer limits and unchanged edit timestamps were checked.
- BRD-16 through BRD-18 cover cached-count drift, reassignment, competing creation and deletion, soft-deleted references, repeat restoration, inactive and deleted visibility, verification changes and fixed rankings.
- Final npm run lint: clean. Final npm test: **316/316 passed across 14 files**. The separate npm test -- --config tests/phase-00.config.js run passed **4/4**, including the last previously failing baseline probe. The Node 26 warning remains tracked as DOC-003.

Next: [Phase 6](phase-06.md).
