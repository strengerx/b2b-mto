# API conventions and compatibility

Use /api/v1 for auth, users, categories, brands, products and csrf-token. No unversioned aliases exist for these resources. Keep compatibility GET / and /protected; /health/live and /health/ready are unversioned operational endpoints. /account/ and /api-docs/ are browser resources.

Add optional fields and new operations within v1. Clients should tolerate additional response fields. For an incompatible contract introduce a parallel major prefix, publish migration and retirement guidance and retain v1 until consumers migrate. Do not silently redirect writes or reuse version-scoped cookies. See [ADR-010](adr/010.md).

Send application/json (15 KB limit). Unknown fields are rejected. Use a nonempty PATCH. IDs are 24 hexadecimal characters. Use page and limit (defaults 1 and 20; limit up to 100). Choose sort=-name or sortBy=name&sortOrder=desc, never both. Ranked brand views have fixed order. See [filters and migration notes](api-reference.md#response-and-list-contract-phase-2).

On success read data and meta, not the message. List totals describe the visible result set. On failure use error.code and X-Request-ID for diagnostics. Typical statuses: 400 malformed JSON or invalid reference, 401 missing identity, 403 denied, disallowed origin or invalid CSRF, 404 hidden/missing, 409 state conflict, 413 oversized payload, 422 invalid shape, 429 throttled, 503 unavailable. Do not retry a lifecycle write without checking its state.

[Swagger UI](http://localhost:3000/api-docs/) loads the [OpenAPI 3.1 document](http://localhost:3000/api-docs/openapi.json) from the same server. Examples are illustrative: substitute real IDs, credentials and action tokens. [Operation metadata](../src/config/operations.js) selects the same Zod input schemas as the routers; [responses](../src/config/openapiResponses.js) describe shared and resource fields. Maintenance mutations remain CLI-only.

## Nested updates and pagination

The current brand and category services can send an entire nested object to MongoDB when a client supplies only one field. For example, `{"seo":{"title":"New title"}}` can discard existing keywords and description. Treat SEO and brand social links as replacements until [Phase 11](roadmap.md#phase-11) is verified. Send all intended sibling values and read the result back. Coordinate concurrent edits because a stale full object can overwrite another edit. Do not assume null clears a field unless the schema allows it.

List rows and totals are separate reads. An intervening write can change the total or shift a later page. Refresh before acting on stale results. Use a consistent database snapshot for exact reconciliation. See [audit evidence](known-issues.md).
