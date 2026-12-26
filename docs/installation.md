# First local run

Use Node 22.12+, 24.x or 26.x, npm, MongoDB and mongosh. Run commands from the repository root. Do not point a first run at production.

1. Run `npm ci`. Copy [.env.example](../.env.example) to .env (PowerShell: `Copy-Item .env.example .env`; POSIX: `cp .env.example .env`). Follow [environment setup](environment.md).
2. Start a [local replica set](../README.md#local-mongodb-replica-set). Initialize it once; wait for a writable primary. The sample URI selects database b2b-mto and replica set rs0.
3. Run `npm start` (or `npm run dev` for restart on changes). Leave the process running. Open [readiness](http://localhost:3000/health/ready); expect HTTP 200 and data.status ready.
4. Open [Swagger UI](http://localhost:3000/api-docs/). Execute GET /api/v1/products. An empty array with total zero is a successful first read. To try a protected route, [register and verify](authentication.md).

A blank installation has no administrator. Public signup cannot grant permissions. Use the deployment owner's provisioned ADMIN for management workflows; the automated tests create their own isolated accounts. No production credentials or API keys are needed for local tests.
