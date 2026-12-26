# Phase 2 — Shared services and application contracts
**Priority:** P0
**Objective:** Fix inconsistent behavior inherited by all business modules.

This phase should be completed before large changes to categories, brands and products.

## 2.1 Establish service responsibilities
Recommended architecture:

HTTP request → middleware → validation → controller → domain service → shared operations → Mongoose → MongoDB. Route domain errors through the central error handler and response formatter.

### BaseService should handle

- Basic record retrieval.
- Generic pagination.
- Shared sorting utilities.
- Common persistence operations.
- Soft-delete query conditions.
- Session propagation.

### Domain services should handle

- Category hierarchy rules.
- Product pricing.
- Brand-specific filtering.
- Account lifecycle.
- Cross-module relationships.
- Business-specific transactions.
- Counter maintenance.
Avoid expanding BaseService into a generic implementation of every business rule.

## 2.2 Standardize response contracts
Adopt a single HTTP response structure.

### Single resource

```
{
  "success": true,
  "message": "Category retrieved successfully",
  "data": {
    "id": "category-id",
    "name": "Electronics"
  }
}
```

### Collection response

```
{
  "success": true,
  "data": [],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 100,
    "totalPages": 5,
    "hasNextPage": true,
    "hasPreviousPage": false
  }
}
```

### Error response

```
{
  "success": false,
  "error": {
    "code": "CATEGORY_NOT_FOUND",
    "message": "Category does not exist",
    "requestId": "request-id"
  }
}
```
Services should return domain data or structured results. Controllers and centralized response utilities should construct HTTP responses.

## 2.3 Standardize HTTP status codes

Operation | HTTP status
--- | ---
Successful retrieval | 200
Successful creation | 201
Successful update | 200
Successful deletion with response body | 200
Successful deletion without response body | 204
Malformed request | 400
Missing or invalid authentication | 401
Insufficient permission | 403
Missing resource | 404
Duplicate or invalid state transition | 409
Request validation failure | 422
Rate limit exceeded | 429
Unexpected server error | 500
Required service unavailable | 503

Existing clients should be reviewed before changing established response behavior.

## 2.4 Standardize pagination, filtering and sorting
Proposed public query contract:

```
GET /api/v1/brands?page=1&limit=20&sortBy=name&sortOrder=asc
```

Parameter | Default | Rules
--- | --- | ---
`page` | 1 | Positive integer
`limit` | 20 | Integer between 1 and 100
`sortBy` | Module-defined | Allowed fields only
`sortOrder` | `desc` | `asc` or `desc`
`search` | Empty | Trimmed bounded string
`includeDeleted` | `false` | Authorized administrative usage

Translate validated public query parameters into internal database options.

Each module should explicitly define its supported business filters.

Add a deterministic secondary sorting field such as `_id` where required.

## 2.5 Correct delete and restore transitions
Recommended lifecycle:

Active → delete → deleted → restore → active. Only active records can be updated.

Current state | Requested operation | Expected behavior
--- | --- | ---
Active | Delete | Success
Deleted | Delete | 409 Conflict
Deleted | Restore | Success
Active | Restore | 409 Conflict
Deleted | Ordinary update | Rejected
Missing | Any operation | 404 Not Found

State transitions should use conditional database writes to prevent concurrent requests from applying the same state change twice.

## 2.6 Standardize update validation
Review all existing update paths:

- Document-based updates.
- `findOneAndUpdate`.
- `findByIdAndUpdate`.
- `updateOne`.
- Bulk updates.
- Atomic updates.
Implement appropriate validation for each path.

Mongoose update validators alone cannot establish every cross-field or business invariant. Domain services must enforce those rules independently.

## 2.7 Transaction session support
Shared write operations must accept an optional database session.

```
await categoryService.updateById(
    categoryId,
    payload,
    { session }
)
```
Ensure that every participating database operation receives the same session when part of a larger transaction.

## Regression tests

Test ID | Scenario | Expected result
--- | --- | ---
BASE-01 | Retrieve active record | Correct record
BASE-02 | Retrieve deleted record publicly | Excluded
BASE-03 | Delete active record | Successful transition
BASE-04 | Delete deleted record | 409
BASE-05 | Restore deleted record | Successful transition
BASE-06 | Restore active record | 409
BASE-07 | Concurrent delete requests | One transition succeeds
BASE-08 | Invalid atomic update | Rejected
BASE-09 | Invalid pagination | Validation error
BASE-10 | Unsupported sort field | Rejected
BASE-11 | Empty collection | Valid pagination metadata
BASE-12 | Transaction rollback | All participating changes reverted
BASE-13 | Module-specific filter | Correctly applied
BASE-14 | Promise returned inside response | Test fails until resolved correctly
BASE-15 | Duplicate unique value | Consistent conflict response

## Acceptance criteria

- [x] All modules use the agreed response contract.
- [x] No unresolved promises appear in response data.
- [x] Pagination behaves consistently.
- [x] Sorting uses validated fields.
- [x] Module-specific filters reach database query construction.
- [x] Delete and restore enforce defined transitions.
- [x] Transaction sessions propagate correctly.
- [x] Atomic updates respect applicable validation.
- [x] Existing supported endpoints remain functional.

---

## Verification record

**Completed 2026-12-26** on `refactor/phase-02-base-service`, based on `f57a2ce`. Implementation and tests: `6e1767d`. No data migration required. See the [client migration notes](../../README.md#response-and-list-contract-phase-2).

### Decisions

- The shared service owns validated paging, sorting, projections, common persistence and conditional transitions. Each module defines its own field allowlist and business filters. Trusted filters, transaction sessions and permission to include deleted records are passed separately from public query input.
- The shared HTTP formatter preserves legacy fields alongside the new success flag, error object and request ID. Schema failures are 422. Missing records remain 404; invalid repeated lifecycle writes are 409. Signed legacy sorts remain supported. Explicit sortBy without sortOrder means descending, so ascending clients must specify asc.
- Conditional writes include the previous deletion state in the database predicate. Only a failed match needs a follow-up existence check. Product counters are only adjusted on successful transitions. The unused document soft-delete shortcut was removed so it cannot bypass the service.
- Shared update paths validate assignments, reject protected fields and constrain numerical increments in the database predicate. Product counter changes use eligibility and range checks. Category cascade writes validate calculated depth before bulk updates; parent validators and hooks use the transaction session. Document saves retain model validation. Shared transaction helpers join an active session instead of nesting transactions.
- These changes close BASE-001, BASE-002, BASE-003, CAT-005, BRD-002 and BRD-003. BRD-004 remains for Phase 5: the original audit incorrectly described view counting as unwired. Brand detail already increments views, but formats the pre-increment document.

### Evidence

- Before implementation: all 16 initial cases in the [shared contract suite](../../tests/shared.contracts.test.js) failed. They reproduced missing response metadata, ignored filters, invalid pagination, duplicate transitions, unresolved counters and writes that survived rollback.
- BASE-01 through BASE-07: active/deleted reads, admin access, repeated and missing transitions, concurrent delete and restore, and category cascade conflicts.
- BASE-08 through BASE-11: atomic assignment and counter bounds, protected fields, invalid paging/sorting, empty results and deterministic ties.
- BASE-12: one caller transaction created parent, child, brand and product, updated/read records, deleted/restored products and brands, changed counters and promoted a child. An intentional abort left none of the created records.
- BASE-13 through BASE-15: persisted module filters, explicit false values, text search, promise rejection before JSON serialization, duplicate-key 409 and malformed JSON 400. Additional checks cover error redaction, 503, authentication and CSRF compatibility.
- Final `npm run lint`: clean. Final `npm test`: 255/255 passed across 11 files (231 existing plus 24 new). The existing Node 26 Swagger warning is tracked as DOC-003.
- Separate `npm test -- --config tests/phase-00.config.js`: one passing smoke check, three expected failures (CAT-001, CAT-003 and BRD-001). The two brand query probes now have passing default-suite coverage. Remaining probes concern the Phase 4 integrity checker and breadcrumbs, and the Phase 5 popularity method.

Next: [Phase 3](phase-03.md).
