# Phase 9 — OpenAPI documentation and developer experience
**Priority:** P1
**Objective:** Make the API understandable and usable by another developer.

## 9.1 Complete Swagger documentation
The supplied audit reports only three documented authentication endpoints.

Document every registered route across:

- Authentication.
- Users.
- Categories.
- Brands.
- Products.
- Catalog maintenance.
- Health and readiness.
Each operation must include:

- Summary.
- Description.
- Authentication requirements.
- Authorization requirements.
- Path parameters.
- Query parameters.
- Request body.
- Successful response.
- Error responses.
- Example payloads.
- Relevant business restrictions.

## 9.2 API versioning
Recommended convention for a new or pre-release API:

```
/api/v1/auth
/api/v1/users
/api/v1/categories
/api/v1/brands
/api/v1/products
```

If existing clients consume unversioned endpoints, introduce compatibility routes or a documented migration period.

## 9.3 Create project documentation
Suggested documentation structure:

```
docs/
  architecture.md
  installation.md
  environment.md
  database.md
  authentication.md
  authorization.md
  api-conventions.md
  category-hierarchy.md
  product-lifecycle.md
  catalog-integrity.md
  testing.md
  deployment.md
  troubleshooting.md
```

## 9.4 Document important business decisions
Create Architecture Decision Records for:

ADR | Decision
--- | ---
ADR-001 | Shared service responsibilities
ADR-002 | Category hierarchy representation
ADR-003 | Soft deletion and restoration
ADR-004 | Catalog association rules
ADR-005 | Product count semantics
ADR-006 | Transaction boundaries
ADR-007 | Authentication session lifecycle
ADR-008 | API response contracts
ADR-009 | Authorization and visibility
ADR-010 | API versioning

## 9.5 Improve README
Include:

- Project purpose.
- Technology stack.
- Implemented features.
- Project structure.
- Prerequisites.
- Installation instructions.
- MongoDB replica-set setup.
- Environment configuration.
- Running the application.
- Running tests.
- API documentation URL.
- Maintenance commands.
- Production deployment requirements.
- Known limitations.
- Future roadmap.

## Regression tests

Test ID | Scenario | Expected result
--- | --- | ---
DOC-01 | Validate OpenAPI document | Valid specification
DOC-02 | Compare documented and registered routes | No missing operations
DOC-03 | Compare response examples with actual responses | Compatible structures
DOC-04 | Follow installation instructions | Successful startup
DOC-05 | Verify environment example | All required variables documented
DOC-06 | Validate documented maintenance commands | Commands work

## Acceptance criteria

- [x] Every registered endpoint appears in OpenAPI.
- [x] Swagger UI loads correctly.
- [x] Request and response examples are valid.
- [x] Authentication integration is documented.
- [x] Catalog lifecycle rules are documented.
- [x] A developer can start the application from a clean checkout.
- [x] API versioning and compatibility are documented.
- [x] Maintenance commands are documented.

---

## Verification record

**Complete** on docs/phase-09-openapi. Implementation: c951284. [Developer guide](../../README.md#developer-guide) / [ADR-001 through ADR-010](../adr/README.md) / [operation inventory](routes.md).

### Scope and compatibility

The previous specification contained three of 53 JSON operations. The new document covers those 53 plus two working probes: 55 operations across 42 path templates. GET /health/live requires no database. GET /health/ready verifies the live connection and transaction-capable writable topology after startup validation, returning 503 without internal diagnostics when unavailable. The probes use data.status in the existing envelope. They do not certify mail delivery or every database permission. Phase 10 still owns CI and release readiness.

The existing /api/v1 mounts, root and protected compatibility routes remain in place. No data migration or new environment variables. Swagger UI serves local assets with the existing Helmet script policy. Same-origin browser GETs without Origin can use Try it out; supplied origins still go through the configured policy. Account pages, Swagger resources, the contract itself, automatic HEAD/OPTIONS and CLI-only maintenance are not additional business operations.

### Evidence

ID | Result
--- | ---
DOC-01 | [HTTP contract tests](../../tests/e2e/workflows.test.js) fetched /api-docs/openapi.json, checked it against the generated object and passed Swagger Parser validation for OpenAPI 3.1.0.
DOC-02 | Exact mounted method/path equality in both directions; all 55 operations and their security requirements matched. No missing or extra business operations.
DOC-03 | Ajv 2020 validated request and response examples and actual workflow successes and validation errors. Zod parsed the body examples and path and query defaults. The browser rendered 55 operation panels and executed GET /health/ready with HTTP 200 and data.status ready. Fresh Node import and full runs showed no localStorage warning.
DOC-04 | Detached clean checkout of c951284 on Windows, Node 26.14.0: npm ci, template with generated secrets and isolated URI/port, disposable single-member WiredTiger replica set, node server.js (the start script). Both probes, the products list and contract returned 200. The test server, replica and checkout were removed. npm reported skipped dependency install hooks; no override was required.
DOC-05 | [Environment tests](../../tests/environment.test.js) compared the example keys to the parser and exercised development and production profiles using test secrets. Incompatible and failed database checks returned 503 while liveness stayed 200.
DOC-06 | Both npm check commands returned valid reports in the clean checkout. [CLI regression](../../tests/contracts/maintenance.test.js) seeded incorrect counts and levels, verified findings, dry runs, execution, rechecks and rollback including expected exit 2 after restoring the original defect.

### Final checks

- npm test and clean-checkout npm run test:coverage: 361/361 tests in 22 files each. Statements 91.56%, branches 86.35%, functions 96.56%, lines 93.61%. Separate Phase 0 probes: 4/4.
- npm run lint passed. npm audit --audit-level=low reported zero vulnerabilities. No deployment, external mail or production database changes.
- [Installation](../installation.md), [session integration](../authentication.md), [permissions](../authorization.md), [versioning](../api-conventions.md), [catalog maintenance](../catalog-integrity.md) and [deployment](../deployment.md) are linked from the project guide.

Next: [Phase 10 - CI and production readiness](phase-10.md).
