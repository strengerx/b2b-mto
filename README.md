# B2B MTO API

> A modular Node.js / Express backend for a business-to-business product catalog and management workflow.

B2B MTO is an API-oriented backend organized around independent modules for **authentication, users, categories, products, and brands**. It includes security middleware, request validation, API documentation, database persistence, centralized error handling, and automated testing infrastructure.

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
- Morgan/request logging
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

A health-style root endpoint is available at `/`. Swagger UI is exposed at `/api-docs`, and a CSRF token endpoint is available at `/api/v1/csrf-token`.

### Cookie sessions

After login, keep the refresh cookie and request `GET /api/v1/csrf-token`. Keep the cookie from that response too, and send the returned `csrfToken` as the `X-CSRF-Token` header on both `POST /api/v1/auth/refresh` and `POST /api/v1/auth/logout`. Cross-origin browser clients must use `credentials: "include"` on these requests and on login. A missing or invalid CSRF token returns `403`.

Refresh rotates the token atomically. Send only one refresh request at a time per session: reusing a refresh token revokes the account's refresh sessions. Soft-deleted and inactive users cannot log in or refresh; previously issued access tokens remain valid until expiry.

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

Admin writes: create, patch, soft-delete, and `POST /api/v1/products/:id/restore`. SKUs are uppercase and remain reserved after deletion. Set `brandId` to null to remove a brand. Category and brand product counts track live products directly assigned to each record.

Brand and category creation and updates use the parsed request body. Admins can change a user's role through `PATCH /api/v1/users/:id`; profile updates through `PATCH /api/v1/users/me` cannot change roles.

`DELETE /api/v1/categories/:id` defaults to `cascade=moveUp`: it promotes direct children and rebuilds descendant breadcrumbs and levels. The alternative, `cascade=archive`, marks direct children inactive. Unknown strategies return `400` without changing the tree.

## Tech stack

- **Node.js** / ES Modules
- **Express 5**
- **MongoDB / Mongoose**
- **JWT** / jsonwebtoken
- **Zod**
- **Helmet**
- **CORS**
- **express-rate-limit**
- **Swagger UI + swagger-jsdoc**
- **Vitest / Supertest**

## Getting started

### Prerequisites

- Node.js
- MongoDB. Product writes and category cascade deletion use multi-document transactions and require a replica set or sharded cluster.

### Install

```bash
npm install
```

Copy `.env.example` to your local environment configuration and provide the required database, authentication, server, and security settings.

### Development

```bash
npm run dev
```

### Production

```bash
npm start
```

## Testing

Run the Vitest suite once:

```bash
npm test -- --run
```

Supertest and MongoDB Memory Server are available for API/integration testing without depending on a long-lived external test database.

## API documentation

Run the application and open:

```text
http://localhost:<PORT>/api-docs
```

Swagger is generated from the project's API documentation configuration.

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

## Roadmap / recommended improvements

- Add a single, documented API versioning strategy
- Standardize response and error schemas across every module
- Add request correlation IDs and structured logging
- Expand integration and authorization tests
- Add CI for linting, tests, dependency/security checks, and builds
- Add Docker/production deployment documentation
- Add database indexes and query-performance guidance
- Add pagination, filtering, sorting, and search contracts for catalog endpoints
- Document authentication/session lifecycle and token storage strategy
- Add OpenAPI examples for every public endpoint
- Separate test configuration and test database lifecycle from development configuration
- Add health/readiness endpoints for production orchestration

## Development philosophy

The codebase is intentionally modular: domain-specific functionality lives under `src/module`, while reusable infrastructure belongs in `src/shared`. This keeps feature modules independently understandable while avoiding duplication of cross-cutting concerns.

## Status

**Active development.** API contracts and implementation details may evolve.

## License

ISC
