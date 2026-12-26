# B2B MTO API

[![Verification](https://github.com/strengerx/b2b-mto/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/strengerx/b2b-mto/actions/workflows/ci.yml)

A Node.js API for a business-to-business catalog. Buyers can browse visible products, categories and brands. Administrators can manage accounts, organize the category tree and maintain made-to-order products with unit prices or quote-only pricing.

**Active development.** [Phases 0–10](docs/stabilization/README.md) have recorded completion evidence. [Phases 11–17](docs/roadmap.md) are proposed. CI checks the code. Production rollout requires [separate acceptance and approval](docs/deployment.md).

## Quick start

Use Node.js 24 (the CI version), npm, MongoDB and mongosh. Transactions require a replica set or sharded cluster. Start from the repository root.

1. Run `npm ci`. Copy [.env.example](.env.example) to `.env` using `cp .env.example .env` or PowerShell `Copy-Item .env.example .env`.
2. Generate a separate value for each of `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` and `CSRF_SECRET`. Run `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` three times. Keep the results private. See [environment settings](docs/environment.md).
3. Start the [local replica set](#local-mongodb-replica-set) and use the sample database URI.
4. Run `npm run dev` or `npm start`. Check [readiness](http://localhost:3000/health/ready) for HTTP 200 and `data.status` equal to `ready`.
5. Open [Swagger UI](http://localhost:3000/api-docs/) and execute `GET /api/v1/products`. A fresh database returns an empty list. Use your configured port if it differs from 3000.

See [first run and administrator setup](docs/installation.md) and [troubleshooting](docs/troubleshooting.md). Public registration creates a CLIENT. Local mail goes to `.local-mail/` when provider settings are absent.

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

Use the sample `MONGO_URI`. On later starts, restart `mongod` with the same flags. See [database requirements](docs/database.md) for production topology and permissions.

## Features and API

| Area | What to try |
| --- | --- |
| [Accounts](docs/authentication.md) | Register, verify, sign in, refresh a session and recover an account |
| [Permissions](docs/authorization.md) | Compare public reads, self-service and ADMIN operations |
| [Categories](docs/category-hierarchy.md) | Browse trees, move branches and rebuild breadcrumbs |
| [Products and brands](docs/product-lifecycle.md) | Filter products, manage associations, soft-delete and restore |
| [Catalog maintenance](docs/catalog-integrity.md) | Check direct counts, preview repairs and review rollback safeguards |

Business endpoints use `/api/v1`. See the [OpenAPI JSON](http://localhost:3000/api-docs/openapi.json), [API reference and migration notes](docs/api-reference.md), [request conventions](docs/api-conventions.md) and [route inventory](docs/stabilization/routes.md).

## Architecture

Express 5 handles HTTP, Zod validates input and Mongoose manages MongoDB persistence. Vitest and Supertest exercise the API.

```mermaid
flowchart TD
    A[HTTP request] --> B[Express middleware]
    B --> C[Route guards and validation]
    C --> D[Controller]
    D --> E[Domain service]
    E --> F[Mongoose models]
    F --> G[(MongoDB replica set)]
    B --> H[Health probes and static resources]
    E --> I[Account mail delivery]
```

| Location | Responsibility |
| --- | --- |
| [server.js](server.js), [app.js](src/app.js), [routes.js](src/routes.js) | Bootstrap, middleware and routing |
| [src/module](src/module) | Auth, users, categories, brands, products and shared catalog operations |
| [src/shared](src/shared), [src/config](src/config) | Data access, responses, errors, validation and runtime configuration |
| [scripts](scripts), [tests](tests) | Maintenance commands and verification |

Read the [architecture guide](docs/architecture.md) and [decision records](docs/adr/README.md).

## Testing

```bash
npm run verify
npm run test:performance
```

Verification runs lint, the production dependency audit at the high threshold and the coverage suite. Performance runs separately. Tests need a disposable MongoDB binary. Set `MONGOMS_SYSTEM_BINARY` to an approved local binary if downloads are unavailable. See [verification commands](docs/testing.md) and [test isolation](tests/README.md).

## Known limitations and roadmap

- Partial nested edits can replace sibling fields. See [PATCH guidance](docs/api-conventions.md#nested-updates-and-pagination).
- Production requires [index provisioning](docs/database-indexes.md) and an eligible ADMIN. Readiness does not check every index or mail delivery.
- Mail has no durable retry queue. Rate limits are local to each process. Catalog visibility and counts can involve broad reads.

Review the [audit findings](docs/known-issues.md), [phase plan](docs/roadmap.md), [deployment runbook](docs/deployment.md) and [changelog](CHANGELOG.md).

## Contributing and security

Follow [contribution guidance](CONTRIBUTING.md) and use [private reporting guidance](SECURITY.md) for sensitive issues.

## License

ISC, as declared in [package.json](package.json).
