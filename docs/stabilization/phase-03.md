# Phase 3 — Validation, authorization and visibility
**Priority:** P0
**Objective:** Establish consistent request validation and record access across all modules.

## 3.1 Standardize Zod schemas
Each module should define schemas for its applicable operations.

```
brands/
  brands.routes.js
  brands.controller.js
  brands.service.js
  brands.model.js
  brands.constants.js
  brands.schema.js
```

Required schema categories:

- Create.
- Update.
- Resource ID parameters.
- Listing queries.
- Search.
- Specialized operations.
- Administrative operations.
Validate `params`, `query` and `body` independently.

## 3.2 Separate validation responsibilities

Layer | Responsibility
--- | ---
Zod | Request shape, required fields and types
Controller | Extract validated request data
Domain service | Business constraints
Mongoose | Persistence-level validation
MongoDB | Unique indexes and database constraints

Example for creating a category:

- Zod validates the parent identifier's format.
- Category service verifies that the parent exists.
- Category service verifies maximum allowed depth.
- Database constraints enforce applicable uniqueness rules.

## 3.3 Establish field ownership
Prevent ordinary create and update requests from controlling server-maintained fields.

Field | Ownership
--- | ---
`createdAt` | System
`updatedAt` | System
`deletedAt` | System
`ancestors` | Category service
`level` | Category service
`productCount` | Catalog service
`passwordHash` | Authentication service
`role` | Authorized account management
`isVerified` | Authorized verification operation

## 3.4 Establish authorization matrix
The following is a proposed baseline using the current ordinary-user and administrator distinction. Map these permissions to the actual role constants.

Operation | Public | User | Admin
--- | --- | --- | ---
Browse active catalog | ✅ | ✅ | ✅
View active products | ✅ | ✅ | ✅
View own profile | ❌ | ✅ | ✅
Update own profile | ❌ | ✅ | ✅
Manage other accounts | ❌ | ❌ | ✅
Create catalog records | ❌ | ❌ | ✅
Update catalog records | ❌ | ❌ | ✅
Delete catalog records | ❌ | ❌ | ✅
Restore catalog records | ❌ | ❌ | ✅
View deleted records | ❌ | ❌ | ✅
Run integrity checks | ❌ | ❌ | ✅
Reconcile counters | ❌ | ❌ | ✅

## 3.5 Define visibility rules
Public catalog endpoints should consistently apply the approved visibility conditions.

Explicitly decide and document:

- Inactive products.
- Soft-deleted products.
- Inactive categories.
- Products belonging to inactive categories.
- Products belonging to inactive brands.
- Administrative previews.
- Deleted record retrieval.
My recommended default is to exclude unavailable catalog records and products with unavailable required associations from public results.

## Regression tests

Test ID | Scenario | Expected result
--- | --- | ---
VAL-01 | Invalid resource identifier | Validation error
VAL-02 | Empty update payload | Rejected
VAL-03 | Invalid nested object | Field-level error
VAL-04 | Unexpected server-managed field | Rejected
VAL-05 | Invalid boolean query | Rejected
VAL-06 | Boolean query set to `false` | Correctly preserved
VAL-07 | Valid partial update | Accepted
PERM-01 | Anonymous administrative request | 401
PERM-02 | Ordinary user administrative request | 403
PERM-03 | Authorized administrative request | Accepted
PERM-04 | Public deleted record request | Excluded
PERM-05 | Ordinary user profile update | Only permitted fields updated
PERM-06 | Inactive account operation | Rejected under account policy

## Acceptance criteria

- [ ] Every write endpoint validates its request.
- [ ] All parameterized endpoints validate identifiers.
- [ ] Listing endpoints validate query parameters.
- [ ] Authorization policy is documented.
- [ ] Server-managed fields cannot be modified through ordinary requests.
- [ ] Public and administrative visibility rules are consistent.
- [ ] Every privileged operation has permission regression tests.

---
