# Troubleshooting

Symptom | What to check
--- | ---
Startup rejects settings | Check the named keys against [environment](environment.md). Use three different secrets. Do not paste secret values in logs.
Transactions unavailable or readiness 503 | Verify replica set name, writable primary, logical sessions and connectivity. Check the URI from the application host.
Swagger is empty | Fetch /api-docs/openapi.json, /api-docs/init.js and /api-docs/swagger-ui-bundle.js from the same origin. Preserve the trailing slash and allow same-origin scripts.
Missing verification mail | Check .local-mail/ in local development, sender verification in production and PUBLIC_ORIGIN. Request a fresh link.
401 after account change | Sign in again after verification or activation. Restoring an account does not activate it.
403 on refresh/logout | Keep cookies, obtain a fresh CSRF value after login and check host, scheme, SameSite and credentials mode.
422 on list | Remove unknown fields, mixed sort formats or unsupported preview flags. Use lowercase true or false.
409 on delete | Check non-deleted products, including hidden products, and the required cascade strategy for category branches.
Unexpectedly empty list | Verify the complete category path and brand visibility. Compare with an explicit ADMIN preview.
Test database startup fails | Allow the MongoDB binary download or set MONGOMS_SYSTEM_BINARY to a compatible local executable.

For support, record method, sanitized path, HTTP status and X-Request-ID. Never share cookies, bearer tokens, reset links or raw environment files.
