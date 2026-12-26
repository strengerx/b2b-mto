# Architecture and developer map

Start with [installation](installation.md) and [environment](environment.md). For a running system see [deployment](deployment.md) and [troubleshooting](troubleshooting.md).

1. [Bootstrap](../server.js) validates settings, opens MongoDB, checks transaction support, prepares account action indexes and then listens. Import [the app](../src/app.js) instead of bootstrap in HTTP tests.
2. Express serves static browser assets and probes separately. Business requests pass through CORS, JSON parsing, cookie handling and request logging. [The v1 router](../src/routes.js) mounts modules; the app also owns CSRF, root and identity routes.
3. Route middleware enforces [authentication](authentication.md), [authorization](authorization.md) and strict Zod sections. Controllers consume validated input. Services own business decisions, transactions and repository calls. The shared responder supplies the envelope and correlation ID. See [API conventions](api-conventions.md).
4. [Database](database.md) invariants span [category paths](category-hierarchy.md), [product state](product-lifecycle.md) and [catalog reconciliation](catalog-integrity.md). A single model update cannot safely replace a lifecycle operation.

For a new route, change its router, validation and service together. Add an operation and examples, update the [route inventory](stabilization/routes.md), then cover success and denial in the [HTTP journeys](../tests/e2e/workflows.test.js). Run [verification](testing.md). Record policy changes in the [decision log](adr/README.md).
