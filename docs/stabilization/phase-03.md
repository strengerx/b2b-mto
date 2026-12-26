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
User means CLIENT, STAFF or MANAGER; Admin means ADMIN. The user directory and all by-ID account operations are admin-only. Reconciliation is reserved for admins when implemented; no route exists yet.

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

- [x] Every write endpoint validates its request.
- [x] All parameterized endpoints validate identifiers.
- [x] Listing endpoints validate query parameters.
- [x] Authorization policy is documented.
- [x] Server-managed fields cannot be modified through ordinary requests.
- [x] Public and administrative visibility rules are consistent.
- [x] Every privileged operation has permission regression tests.

---

## Verification record

**Complete** on fix/phase-03-validation, implementation 81d3c55. No database migration required. See [client changes](../../README.md#access-and-validation-phase-3).

### Decisions

- Strict schemas parse parameters, query and body separately. Controllers consume parsed values. Services handle parent existence, depth and lifecycle constraints; database validation and indexes remain in place.
- Registration cannot assign roles. Profile patches allow name and email only. The admin account patch additionally accepts defined roles. No super-admin role exists. Only dedicated admin operations may verify brands. Timestamps, deletion state, raw password hashes, ancestry, levels and counters are not ordinary write fields.
- Protected operations resolve live account state and role. Missing credentials and unavailable accounts return 401; insufficient privileges return 403. Cookie operations require CSRF before validation.
- Public category reads follow active, non-deleted parent links from roots, excluding detached, cyclic and over-depth branches. Brand reads require active, non-deleted records. Product lists, totals and details require active, non-deleted products with visible categories and either no brand or a visible brand. Admin preview is opt-in on primary lists and by-ID reads only. It bypasses availability filtering, not projections, and does not count brand views.
- Full-tree assembly uses one category query. Visibility currently materializes eligible IDs; measure large-catalog costs in Phase 8. This change does not repair already stored ancestry or reconcile counters.

### Evidence

- Before implementation, 13 of 35 [access regressions](../../tests/access.test.js) failed. A later nested-patch regression also failed before empty nested objects were rejected.
- VAL-01 through VAL-07 cover identifiers, malformed and empty patches, managed fields (CAT-006), nested paths, booleans and partial updates (USR-001). [Cookie session tests](../../tests/auth.sessions.test.js) reject unexpected bodies and queries with valid CSRF.
- PERM-01 through PERM-06 exercise 26 privileged method/path combinations, including admin previews, user deletion (USR-003), live demotion, disabled accounts and profile ownership. Admin requests reach validation or dispatch; successful writes and previews are exercised independently. The integrity and popularity checks verify authorization and input validation, not completion of those services.
- The tree regression verifies one category query (CAT-007), nested output and current parent names. The [separate probe](../../tests/phase-00.probe.js) also reads persisted ancestry so a correct public breadcrumb cannot conceal stale stored data.
- Final npm run lint: clean. Final npm test: **293/293 passed across 12 files**. Node 26 warning remains tracked as DOC-003. Separate npm test -- --config tests/phase-00.config.js: smoke passed; expected failures CAT-001 (integrity), CAT-003 (stored ancestry) and BRD-001 (popularity). No tests disabled.

Next: [Phase 4](phase-04.md).
