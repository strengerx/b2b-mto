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

- [ ] All modules use the agreed response contract.
- [ ] No unresolved promises appear in response data.
- [ ] Pagination behaves consistently.
- [ ] Sorting uses validated fields.
- [ ] Module-specific filters reach database query construction.
- [ ] Delete and restore enforce defined transitions.
- [ ] Transaction sessions propagate correctly.
- [ ] Atomic updates respect applicable validation.
- [ ] Existing supported endpoints remain functional.

---
