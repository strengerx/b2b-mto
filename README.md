# B2B MTO API

> A modular Node.js / Express backend for a business-to-business product catalog and management workflow.

B2B MTO is an API-oriented backend organized around independent modules for **authentication, users, categories, products, and brands**. It includes security middleware, request validation, API documentation, database persistence, centralized error handling, and automated testing infrastructure.

## Developer guide

- [First local run](docs/installation.md) / [Environment settings](docs/environment.md) / [Troubleshooting](docs/troubleshooting.md)
- [Architecture](docs/architecture.md) / [Database](docs/database.md) / [Architecture decisions](docs/adr/README.md)
- [API conventions and versioning](docs/api-conventions.md) / [Authentication](docs/authentication.md) / [Authorization](docs/authorization.md)
- [Category hierarchy](docs/category-hierarchy.md) / [Product lifecycle](docs/product-lifecycle.md) / [Maintenance](docs/catalog-integrity.md)
- [Verification](docs/testing.md) / [Deployment](docs/deployment.md) / [Phase records](docs/stabilization/README.md)

## Highlights

- Modular Express 5 architecture
- Authentication and user-management modules
- Product, category, and brand modules
- MongoDB persistence with Mongoose
- Zod request validation
- JWT-based authentication
- Helmet security headers
- Configurable CORS
- Cookie parsing and CSRF protection
- Express rate limiting
- Centralized error handling
- Structured JSON request logging with correlation IDs
- Swagger/OpenAPI documentation
- Vitest test tooling with Supertest
- MongoDB Memory Server support for tests

## Architecture

```text
server.js
   │
   ├── Database connection
   │
   └── HTTP server
          │
          ▼
       src/app.js
          │
          ├── Security middleware
          ├── CORS
          ├── JSON parsing
          ├── Cookies
          ├── Request logging
          ├── CSRF protection
          ├── Swagger UI
          │
          ▼
       src/routes.js
          │
          ├── auth
          ├── users
          ├── categories
          ├── products
          └── brands
          │
          ▼
       Controllers / Services / Repositories
          │
          ▼
       MongoDB
```

## API

The API is mounted under `/api/v1`.

| Module | Base responsibility |
|---|---|
| Auth | Authentication and authorization flows |
| Users | User/account management |
| Categories | Product category management |
| Products | Public catalog reads and admin-only product creation, updates, and soft deletion |
| Brands | Brand management |

GET / and /protected remain compatibility endpoints. Use GET /health/live for process liveness and GET /health/ready for database readiness (503 when unavailable). GET /api/v1/csrf-token issues browser CSRF credentials.

### Response and list contract (Phase 2)

JSON responses include `success`, `message`, `data` and `meta`. Errors additionally contain `error: { code, message, requestId }`. Match the ID with the `X-Request-ID` header or `meta.requestId`. Existing `status`, `code`, `errors`, `_id` and `meta.pages` fields remain available. The CSRF endpoint also retains top-level `csrfToken`.

- **Client migration:** schema validation now returns 422 rather than 400. Malformed identifiers return 422. Malformed JSON and invalid domain references remain 400. Repeating a delete or restoring an active record returns 409; a missing record returns 404. Deleted records cannot be updated. Successful deletes return 200 with a JSON body.
- Primary lists use `page` (1 to 1,000,000, default 1), `limit` (1 to 100, default 20) and trimmed literal `search` (up to 150 characters). Invalid values and unknown query keys return 422. Only admins may request `includeDeleted=true` on primary lists.
- Use `sortBy=name&sortOrder=asc`. Explicit sort fields default to descending. Alternatively use `sort=name` or `sort=-name`; do not mix syntaxes. Ties are resolved by `_id`. Without a sort, brands and categories use ascending display order, users newest creation first, products descending ID.
- Paginated results include `meta.page`, `limit`, `total`, `totalPages`, `hasNextPage` and `hasPreviousPage`. Trees, breadcrumbs and direct relationship arrays are not paginated.

| List | Business filters | Sort fields |
|---|---|---|
| Brands | country, isFeatured, isVerified, showInHomepage (alias showOnHomepage) | name, slug, order, createdAt, updatedAt, metrics.productCount, metrics.popularityScore (also productCount, popularityScore) |
| Categories | parentId, isFeatured, showInMenu | name, slug, order, level, createdAt, updatedAt |
| Products | categoryId, brandId, fulfillment | name, sku, createdAt |
| Users | role | name, email, role, createdAt, updatedAt |

Boolean filters accept `true` or `false`.

### Brand operations (Phase 5)

- Administrators set manual popularity with `PATCH /api/v1/brands/:id/popularity` and a JSON body such as `{"score": 72.5}`. Send a number from 0 through 100 inclusive. The response contains the updated brand. The server records the acting account internally. Invalid scores or IDs return 422; missing, inactive or deleted brands return 404. Views do not change popularity.
- Country names and codes are trimmed, exact matches; India and IN are distinct. Use either homepage query spelling, not both. Writes and responses use `showInHomepage`. Featured, verified and country routes intersect their fixed conditions with supplied filters. Conflicting conditions return an empty list.
- Under `/api/v1/brands`, `/search` uses text relevance (pass `q` or `search`, not both), `/top` uses descending product count, and `/trending` uses most recently updated within seven days. These three routes now reject custom sorting with 422 instead of ignoring it. Specialized lists do not support deleted previews.
- Each successful public detail GET increments `metrics.totalViews` atomically and returns the new value without changing `updatedAt`. This counts requests, not unique visitors. HEAD, lists, searches, failed lookups and explicit admin previews do not count.
- Deletion needs a transaction-capable MongoDB deployment. Any non-deleted product referencing the brand blocks deletion with 409, even if hidden. Reassign it, set its `brandId` to null, or soft-delete it first. Restoration preserves the previous active and verification flags. No database migration is required.

### Accounts and recovery (Phase 7)

Paths below are relative to `/api/v1`. Send JSON. Registration and a changed email require verification. An eligible account is active, not deleted and verified. A deleted account restores **inactive**; activation does not bypass verification.

| Request | Who | Body and behavior |
|---|---|---|
| POST /users | Public | name, email, password. Creates a pending CLIENT and sends a verification link. |
| GET or PATCH /users/me | Signed in | PATCH allows name and email only. An email change ends existing sessions. |
| PATCH /users/me/password | Signed in | currentPassword, newPassword, confirmPassword. Sign in again after success. |
| PATCH /users/:id | ADMIN | name, email or role. Roles: CLIENT, STAFF, MANAGER, ADMIN. No self-role changes. |
| PATCH /users/:id/activate or /deactivate | ADMIN | No body. Repeat transitions return 409. Pending users receive a new link when activated. |
| DELETE /users/:id or POST /users/:id/restore | ADMIN | No body. Soft deletion disables access. Restore separately, then activate. |
| POST /auth/forgot-password or /auth/resend-verification | Public | email. Same 200 response for eligible and unknown accounts. Request a fresh link if delivery fails. |
| POST /auth/reset-password | Reset link | token, newPassword, confirmPassword. Reset links expire after 30 minutes. |
| POST /auth/verify-email | Verification link | token. Verification links expire after 24 hours. |

New passwords require at least eight characters, uppercase, lowercase and a digit, with a 72-byte UTF-8 limit for bcrypt. Password changes and resets send a notification. Registration and account links are rate limited. Link requests and verification require no session cookie. Open the emailed link and confirm on the built-in page; simply visiting it does not consume it. Do not put tokens in query parameters.

**Session policy:** Keep the bearer access token in memory. Logout revokes the current refresh session and clears its cookie; discard the access token on the client. An already issued bearer remains usable until its expiry unless the account changes. Password change/reset, email change/verification, role change, activation, deactivation, deletion and restoration advance the account session version and revoke refresh sessions and outstanding links. Older tokens do not regain access on reactivation. Name-only updates preserve sessions. The last eligible ADMIN cannot be demoted, disabled, deleted or made pending.

**Rollout:** Existing users without emailVerified are treated as verified, and missing token/account versions as zero. No bulk migration or mass logout is necessary. New registrations explicitly start unverified. Verify an eligible administrator exists before rollout. The server creates the account_actions digest, user and expiry indexes at startup; allow index creation and transactions. Only token digests are stored in MongoDB. Expiry is enforced even before TTL cleanup.

**Mail configuration:** Production requires PUBLIC_ORIGIN (the exact HTTPS origin serving this API and /account/, no trailing slash), RESEND_API_KEY and MAIL_FROM (a verified sender address). Route /account/ and its static assets to this server. The backend uses the [Resend email API](https://resend.com/docs/api-reference/emails/send-email). The configured origin is allowed for same-origin form submissions. Delivery failures log a generic warning without link data; there is no automatic retry queue. Development without provider settings writes messages to the ignored .local-mail/ directory and defaults to http://localhost:PORT. Treat these files as sensitive and remove them after use. Tests use an in-memory mailbox.

### Cookie sessions

After login, keep the refresh cookie and request `GET /api/v1/csrf-token`. Keep the cookie from that response too, and send the returned `csrfToken` as the `X-CSRF-Token` header on both `POST /api/v1/auth/refresh` and `POST /api/v1/auth/logout`. Cross-origin browser clients must use `credentials: "include"` on these requests and on login. A missing or invalid CSRF token returns `403` with code `EBADCSRFTOKEN`.

The server uses [csrf-csrf](https://github.com/Psifi-Solutions/csrf-csrf) signed double-submit cookies tied to a browser nonce. Keep all HttpOnly cookies in the browser and hold the returned token in memory. Login resets the nonce; request a fresh token after login or after upgrading from csurf. Refresh rotation preserves the binding. Bearer-only endpoints do not require this header.

Refresh rotates the token atomically. Send only one refresh request at a time per session: reusing a refresh token revokes the account's refresh sessions. Soft-deleted and inactive users cannot log in or refresh; protected routes check current account eligibility and role on every request, even for previously issued access tokens.

### Catalog and user updates

`POST /api/v1/products` requires a unique SKU, a name, and an active category ID. An active brand is optional. For example:

```json
{
  "sku": "HINGE-BR-75", "name": "75 mm brass hinge",
  "categoryId": "507f1f77bcf86cd799439011",
  "unit": "pair", "minimumOrderQuantity": 50, "fulfillment": "made_to_order",
  "leadTimeDays": 14, "price": { "amountMinor": 3500, "currency": "INR" },
  "specifications": [{ "name": "Finish", "value": "Brushed" }]
}
```

Use an existing category ID in place of the example. Prices are per selling unit, in integer minor units (3500 INR minor units = ₹35); omit the price or set it to null for a quote-only product. Products default to made-to-order, one piece minimum. Optional fields include description and an array of HTTP(S) image URLs.

Public reads: `GET /api/v1/products/:id` and `GET /api/v1/products`. Lists support `search` (SKU, name, description), exact `categoryId`, `brandId`, and `fulfillment` filters, `page`, `limit` (up to 100), and sorting by name, SKU, or creation time. Set `sort` to `name`, `sku`, or `createdAt`; prefix with `-` for descending order.

Admin writes: create, patch, soft-delete, and `POST /api/v1/products/:id/restore`. SKUs are uppercase and remain reserved after deletion. Set `brandId` to null to remove a brand. Category and brand product counts track non-deleted products directly assigned to each record, including hidden products but excluding descendants. Unbranded products contribute only to their category.

### Product lifecycle and catalog maintenance (Phase 6)

- Create, edit and restore validate the resulting category path and optional brand inside the transaction. Inactive, deleted or missing targets return HTTP 400 with code `PRODUCT_ASSOCIATION_UNAVAILABLE`. Deletion remains available for hidden products. Repeated delete or restore returns 409 without changing counters.
- An admin can restore with no body, or supply **only** replacement associations in the restore request. For example, `POST /api/v1/products/:id/restore` with `{"categoryId":"507f1f77bcf86cd799439011","brandId":null}` replaces the category and removes the brand. Use an existing active category ID. Omitted associations remain unchanged. Failed restoration leaves the original deleted record intact.
- Prices use non-negative safe integers in minor units. No discount field is supported; send the final unit price or null. The unique SKU index covers deleted rows, so restore does not reclaim another product's SKU.

Use the target database's MONGO_URI and a replica set or sharded cluster. Check or preview before applying corrections:

```sh
npm run catalog:check
npm run catalog:reconcile -- --dry-run
npm run catalog:reconcile -- --execute
```

Check and dry-run are read-only. The report compares stored counts with direct assignments, including zero-count targets. Missing or deleted associations appear in `report.orphans` with the affected count and a sample product ID. Only explicit execution writes mismatched counters; the transaction rechecks them before committing. It never changes product links or reactivates records. Reassign or remove orphaned products through admin operations and check again. Exit 0 means clean, 2 means findings remain, and 1 means invalid usage or execution failure. No schema migration is required.

### Access and validation (Phase 3)

- Send only documented parameters and fields. Unknown keys, invalid IDs, invalid booleans, empty patches and attempts to set managed fields return 422. Send no application payload on refresh, logout, delete, brand verification or user/brand restore. Product restore accepts optional association replacements; email verification requires a token. Website and social links must use HTTP(S).
- Registration creates a client. ADMIN alone can browse the user directory, manage accounts by ID, write catalog records and run administrative operations. CLIENT, STAFF and MANAGER can read and change their own name and email. Sending a role in registration or a profile patch now rejects the whole request.
- Public catalog lists and details exclude inactive and deleted records. Categories must have a visible path to a root. Products require a visible category and, if assigned, a visible brand. An unbranded product is allowed. These checks apply before pagination and totals.
- For administrative previews, use `includeDeleted=true` on primary lists or single-record GETs by ID. This includes inactive and deleted catalog records without changing response fields. Normal reads, including those by admins, still use public visibility. Specialized catalog lookups are public views only.

Brand and category creation and updates use the parsed request body. Admins can change a user's role through `PATCH /api/v1/users/:id`; profile updates through `PATCH /api/v1/users/me` cannot change roles.

### Category hierarchy and maintenance (Phase 4)

- Category creation, moves, renames and deletion now require MongoDB transactions (replica set or sharded cluster). Use the category service for structural writes, not direct model updates. Roots have level 0; the maximum level is 3. Deactivate active descendants first.
- **Client migration:** DELETE /api/v1/categories/:id no longer defaults to promotion when children exist. Send ?cascade=moveUp to promote children, or ?cascade=archive to promote them and deactivate the entire surviving subtree. Both rebuild paths. No strategy is required for a leaf. Missing strategy on a branch, repeated deletion or any non-deleted product in the subtree returns 409. Reassign or soft-delete products first. Unknown strategies return 422.
- ADMIN can inspect GET /api/v1/categories/admin/integrity-check. HTTP 200 reports a completed check, not necessarily healthy data: inspect data.valid and data.details. Soft-deleted nodes are historical; references to them from live categories or products are reported.

Run these commands with MONGO_URI pointing to the intended database. Check and dry-run do not modify records. Review proposed fields and unresolved findings before choosing execution.

```sh
npm run categories:check
npm run categories:repair -- --dry-run
npm run categories:repair -- --execute
npm run categories:repair -- --rollback <backup-id>
```

Only explicit execution writes derived ancestry, levels and direct non-deleted product counts. Missing, deleted or circular parents, over-depth paths and active nodes under inactive parents need manual review. No categories are deleted or automatically reparented. Changes and before/after images in category_repair_backups commit together; retain the printed backupId. Rollback restores the exact originals and refuses changed hierarchy revisions, changed records or changed assignment counts. Retain a separate database backup for disaster recovery. Both operations recheck integrity. Exit 0 means clean, 2 means findings remain (including expected findings after rollback), 1 means usage or execution error. No schema migration is needed; check existing catalogs before use.

## Tech stack

- **Node.js** / ES Modules
- **Express 5**
- **MongoDB / Mongoose**
- **JWT** / jsonwebtoken
- **Zod**
- **Helmet**
- **CORS**
- **express-rate-limit**
- **Swagger UI + OpenAPI 3.1 generated from operation metadata and Zod**
- **Vitest / Supertest**

## Getting started

### Prerequisites

- Node.js 22.12+, 24.x or 26+ for the test toolchain (verified with Node 26.14.0).
- MongoDB. Product writes, brand deletion and category hierarchy changes use multi-document transactions and require a replica set or sharded cluster.

### Install

```bash
npm ci
```

Copy [.env.example](.env.example) to .env. Generate **three distinct secrets**, one each for JWT_ACCESS_SECRET, JWT_REFRESH_SECRET and CSRF_SECRET. Run this command separately for each and store the results outside version control:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Startup rejects missing, duplicate or short secrets (minimum 32 characters). Set token lifetimes in seconds (defaults: 3600 access, 604800 refresh). Refresh cookie and database expiry follow the refresh lifetime. LOG_LEVEL accepts error, warn, info or debug. TRUST_PROXY_HOPS defaults to zero; only set a positive count for a known, fixed trusted proxy chain. CORS_ALLOWED_ORIGINS is a JSON array of exact HTTP(S) origins with no trailing slash. Configure it explicitly in production; localhost is no longer a production default. Production requires secure cookies. SameSite defaults to none in production and lax otherwise; none requires HTTPS.

### Local MongoDB replica set

Use an empty data directory and a free port. In the first terminal:

```bash
mkdir .local-mongo
mongod --dbpath .local-mongo --replSet rs0 --bind_ip 127.0.0.1 --port 27017
```

In another terminal, initialize the replica set **once** and wait for the second command to return true:

```bash
mongosh "mongodb://127.0.0.1:27017" --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"localhost:27017"}]})'
mongosh "mongodb://127.0.0.1:27017" --eval 'db.hello().isWritablePrimary'
```

Use the sample MONGO_URI. On later starts only restart mongod with the same flags. Production needs a transaction-capable replica set or sharded cluster with writable primary, sessions and transaction permissions. Startup checks the MongoDB hello response before listening; standalone servers are rejected. No data migration is required.

### Development

```bash
npm run dev
```

### Production

Configure the [account mail and origin settings](#accounts-and-recovery-phase-7) before starting.

```bash
npm start
```

## Testing

Run the Vitest suite once:

```bash
npm run verify        # lint, production audit and coverage suite
npm run lint
npm test
npm run test:coverage   # full suite with V8 coverage thresholds
npm run test:performance # separate seeded HTTP benchmark and MongoDB plans
npm run test:watch  # optional interactive mode
```

See the [test guide](tests/README.md), [route inventory](docs/stabilization/routes.md) and [benchmark record](docs/stabilization/phase-08.md#verification-record). Production disables automatic Mongoose index creation. For the brand listing optimization, provision this non-unique index on the intended database during deployment (no document migration):

```js
db.brands.createIndex({ deletedAt: 1, "status.isActive": 1, order: 1, _id: 1 })
```

Tests use a disposable one-node WiredTiger replica set, two workers at most, and an isolated database per integration suite. The first run needs access to the MongoDB binary download or an approved local binary via MONGOMS_SYSTEM_BINARY. Test configuration does not read the development .env. See the [phase records](docs/stabilization/README.md) for verification commands.

## API documentation

Open [Swagger UI](http://localhost:3000/api-docs/) or download the [OpenAPI 3.1 JSON](http://localhost:3000/api-docs/openapi.json). Substitute your configured port. The UI and scripts are served locally; no remote validator receives the contract.

The [route inventory](docs/stabilization/routes.md) covers 55 business and probe operations. Use **Try it out** on GET /health/ready first. Replace sample IDs and credentials before submitting requests. Follow the [session walkthrough](docs/authentication.md) for bearer, refresh cookie and CSRF handling. Maintenance writes are [CLI operations](docs/catalog-integrity.md), not HTTP routes.

## Project structure

```text
src/
├── app.js
├── routes.js
├── config/          # Environment, database, CORS and Swagger configuration
├── module/
│   ├── auth/        # Authentication
│   ├── users/       # Users
│   ├── categories/  # Categories
│   ├── products/    # Products
│   └── brands/      # Brands
└── shared/          # Cross-cutting middleware, errors and utilities

tests/               # Automated tests
server.js            # Application bootstrap
.env.example         # Environment variable template
```

## Security

Security is treated as a cross-cutting concern rather than being limited to authentication. The application currently wires Helmet, CORS configuration, request-size limits, cookie parsing, CSRF protection, rate limiting, authentication middleware, validation, and centralized error handling.

Before deploying to production, review all security configuration for your deployment model, especially trusted origins, cookies, CSRF strategy, JWT secrets/keys, rate limits, database credentials, logging, and proxy configuration.

## Known limitations and roadmap

- No standalone MongoDB support or automatic first-admin signup. Production requires index provisioning and an eligible administrator.
- Development mail is local; delivery failures have no background retry queue. In-process rate limits are not a distributed quota.
- Public product totals can still scan all eligible records. The [local performance measurements](docs/stabilization/phase-08.md#performance-and-indexes) are not a production throughput guarantee.
- [CI and recovery checks](docs/stabilization/phase-10.md) do not deploy. Follow the [production runbook](docs/deployment.md) for approval, backups and rollback. Health probes do not verify outbound mail or all database permissions.

## Development philosophy

The codebase is intentionally modular: domain-specific functionality lives under `src/module`, while reusable infrastructure belongs in `src/shared`. This keeps feature modules independently understandable while avoiding duplication of cross-cutting concerns.

## Status

**Active development.** API contracts and implementation details may evolve.

## License

ISC
