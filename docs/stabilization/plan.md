# B2B-MTO — Backend Stabilization & Implementation Plan
**Project:** B2B Made-to-Order API
**Current status:** 🔴 Not production-ready
**Target:** Production-ready catalog and account management backend
**Approach:** Incremental stabilization with regression testing and phase-level acceptance criteria.

This plan covers the supplied branch audit, including the uncommitted product implementation. It preserves your existing technology stack and avoids introducing a framework migration during stabilization.

---

# 1. Implementation overview

## Existing technology stack

Area | Technology
--- | ---
Runtime | Node.js
Framework | Express.js 5
Database | MongoDB
ODM | Mongoose
Validation | Zod
Authentication | JWT
Testing | Vitest + Supertest
Test database | MongoDB Memory Server
Documentation | Swagger / OpenAPI
Code quality | ESLint
CI/CD | GitHub Actions — proposed

## Implementation dependencies
Follow phases 0 through 10 in order. Complete categories and brands before product integration.

---

# 2. Global implementation rules
Every phase should follow the same development workflow.

## 2.1 Branch strategy
Preserve the audited branch before making structural changes.

Suggested branch names:

```
main
stabilization/b2b-mto

fix/phase-01-dependencies
refactor/phase-02-base-service
fix/phase-03-validation
fix/phase-04-categories
fix/phase-05-brands
fix/phase-06-products
fix/phase-07-users-auth
test/phase-08-integration
docs/phase-09-openapi
ci/phase-10-production
```

Merge completed phase branches into `stabilization/b2b-mto`. Merge the stabilization branch into `main` after the final release checks.

## 2.2 Development workflow
For every confirmed defect:

1. Reproduce the incorrect behavior.
2. Write a regression test demonstrating the failure.
3. Confirm the test fails for the expected reason.
4. Implement the correction.
5. Confirm the regression test passes.
6. Run the complete existing test suite.
7. Check backward compatibility.
8. Update relevant documentation.
9. Commit the completed change.

## 2.3 Global definition of done
Every phase must satisfy the applicable checks.

- All phase-specific acceptance criteria pass.
- Every corrected defect has regression coverage.
- Existing supported functionality continues to work.
- No newly introduced lint errors.
- No unexplained test failures.
- No disabled tests used to conceal defects.
- Database migrations are documented where necessary.
- Breaking API changes are documented.
- Error responses follow the agreed API contract.
- Relevant documentation is updated.
- Changes are committed and reviewable.

---

# 3. Proposed final project architecture
The exact structure should be adapted incrementally to the existing repository.

```
b2b-mto/
│
├── .github/
│   └── workflows/
│
├── docs/
│
├── scripts/
│   ├── check-categories.js
│   ├── repair-categories.js
│   ├── check-catalog.js
│   └── reconcile-counters.js
│
├── src/
│   ├── config/
│   │   ├── env.js
│   │   ├── database.js
│   │   ├── auth.js
│   │   └── logger.js
│   │
│   ├── module/
│   │   ├── auth/
│   │   ├── users/
│   │   ├── categories/
│   │   ├── brands/
│   │   ├── products/
│   │   ├── catalog/
│   │   └── health/
│   │
│   ├── shared/
│   │   ├── constants/
│   │   ├── errors/
│   │   ├── middlewares/
│   │   ├── responses/
│   │   ├── services/
│   │   ├── validators/
│   │   └── utils/
│   │
│   ├── app.js
│   └── routes.js
│
├── tests/
│   ├── setup/
│   ├── fixtures/
│   ├── unit/
│   ├── integration/
│   ├── concurrency/
│   ├── contracts/
│   └── e2e/
│
├── .env.example
├── package.json
├── package-lock.json
├── server.js
└── README.md
```

## Recommended catalog dependency structure
Avoid circular service dependencies as the product module grows.

Product controller → product service → catalog association service → category, brand and product data access. Coordinate category, brand and reconciliation services through shared data operations.

This allows product operations to coordinate associations without requiring categories, brands and products to import one another's complete business services.

---

# 4. Regression testing targets
The following are planning targets for additional test scenarios. Existing overlapping tests should be reused where they provide sufficient coverage.

Area | Proposed additional scenarios
--- | ---
Environment and dependencies | 12
Shared services | 15
Validation and authorization | 13
Categories | 22
Brands | 18
Products | 25
Users and authentication | 24
Cross-module integration | 15
Documentation contracts | 6
Production readiness | 12
**Total proposed scenarios** | **162**

Measurement | Current audit | Proposed target
--- | --- | ---
Existing tests | 212 | Preserve applicable coverage
Additional scenarios | — | 162
Potential total | 212 | Approximately 374
Known broken endpoints | 2 | 0
ESLint errors | 5 | 0
Critical dependency findings | 5 | 0
High dependency findings | 8 | 0
OpenAPI coverage | 3 reported endpoints | 100%
Confirmed defect regression coverage | Incomplete | 100%

The final test count may differ because some scenarios require multiple parameterized tests while others overlap existing coverage.

---

# 6. Final production release checklist

## Functional correctness

- All registered endpoints are implemented.
- No placeholder product responses remain.
- All CRUD operations follow approved business rules.
- Category integrity checker reports no unresolved issues.
- Product reconciliation reports zero unexplained mismatches.
- All account lifecycle operations work.

## Data consistency

- No orphaned active products.
- No circular category relationships.
- No stale category breadcrumbs.
- No incorrect category levels.
- No negative counters.
- No duplicate SKUs under the approved uniqueness policy.
- All required transactional operations support rollback.

## Security and access control

- No unresolved critical or high production dependency findings.
- Authentication lifecycle is verified.
- Administrative permissions are tested.
- Request validation is consistent.
- Sensitive configuration is excluded from source control.
- Logging excludes sensitive information.
- Production cookie, origin and CSRF configuration has been reviewed.

## Quality

- Zero ESLint errors.
- All automated tests pass.
- No unexplained intermittent failures.
- All confirmed defects have regression tests.
- Every endpoint has integration coverage.
- OpenAPI matches the application.

## Operations

- CI is operational.
- Health and readiness checks work.
- Database indexes are verified.
- Monitoring and logging are operational.
- Backup restoration is verified.
- Rollback procedure is verified.
- Production release is approved.

---

# 7. What should remain outside this stabilization project?
The following belong to a subsequent B2B commerce development roadmap.

Future phase | Feature
--- | ---
11 | Customer organizations and company accounts
12 | Product variants and customization
13 | Customer-specific and bulk pricing
14 | Request for quotation — RFQ
15 | Quotations and negotiation
16 | Purchase orders
17 | Manufacturing and production tracking
18 | Inventory and material management
19 | Invoices and payments
20 | Notifications and business audit history
21 | Reporting and business analytics

The current audit establishes the need to stabilize the catalog and account foundation. These future features should receive their own requirements and architecture review.

---

# 8. My recommended starting point
Start with **Phase 0 → Phase 1 → Phase 2**, in that order.

I would resist the temptation to immediately implement the two missing service methods. They are visible defects, but the shared service inconsistencies affect multiple modules and can cause repeated rework.

For your own backend engineering development, I would pay particular attention to these three phases:

Phase | Engineering concepts you will learn
--- | ---
Phase 2 | Abstraction boundaries, contracts, state transitions
Phase 4 | Tree algorithms, denormalization, recursive relationships
Phase 6 | Transactions, concurrency, race conditions, atomicity and reconciliation

**Phase 6 is especially valuable for you.** It gives you a real application where you can apply the database concurrency concepts you're exploring through RaceLab.

My recommendation is to complete this stabilization in Express and MongoDB, then evaluate NestJS and PostgreSQL before building the commercial B2B workflow. That gives you a working reference implementation and a much clearer understanding of which architectural problems a migration would actually solve.
