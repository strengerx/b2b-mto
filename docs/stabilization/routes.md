# Route inventory

Executable contract for [the system workflows](../../tests/e2e/workflows.test.js). Each test name corresponds to the workflow column. Methods and paths are compared against the mounted Express routers. The last column identifies the matching OpenAPI operation by method and path; all business and probe operations are documented. Express :id and :country correspond to {id} and {country}.

Public means no credential. Bearer means an eligible account; Admin additionally requires ADMIN. Preview means a public route whose includeDeleted=true mode requires Admin. Cookie means a refresh session with CSRF (logout is idempotent). Link means a purpose-bound single-use token. All routes reject malformed request sections with 422; additional representative failures are listed below. Admin implies 401/403 and Bearer implies 401. Rate-limited operations may return 429. Empty means no input fields.

Method | Path | Access | Validation | Success | Other failures | Workflow | OpenAPI
--- | --- | --- | --- | --- | --- | --- | ---
GET | /health/live | Public | empty | 200:health | 422 | Account | present
GET | /health/ready | Public | empty | 200:health | 503 | Account | present
GET | / | Public | empty | 200:health | 422 | Account | present
GET | /api/v1/csrf-token | Public | empty | 200:csrfToken | 422 | Account | present
GET | /protected | Bearer | empty | 200:user | 401 | Account | present
POST | /api/v1/auth/login | Public | loginSchema | 200:accessToken | 401,429 | Account | present
POST | /api/v1/auth/refresh | Cookie | empty | 200:accessToken | 401,403 | Account | present
POST | /api/v1/auth/logout | Cookie | empty | 200:null | 403,503 | Account | present
POST | /api/v1/auth/forgot-password | Public | requestEmail | 200:null | 429 | Account | present
POST | /api/v1/auth/reset-password | Link | resetPassword | 200:null | 400,429 | Account | present
POST | /api/v1/auth/verify-email | Link | verifyEmail | 200:null | 400,429 | Account | present
POST | /api/v1/auth/resend-verification | Public | requestEmail | 200:null | 429 | Account | present
GET | /api/v1/users | Admin | listUsers | 200:page | 422 | Account | present
POST | /api/v1/users | Public | userSchema | 201:user | 409,429 | Account | present
GET | /api/v1/users/me | Bearer | empty | 200:user | 404 | Account | present
PATCH | /api/v1/users/me | Bearer | profileUpdate | 200:user | 409 | Account | present
PATCH | /api/v1/users/me/password | Bearer | passwordChange | 200:null | 401,429 | Account | present
GET | /api/v1/users/:id | Admin | preview | 200:user | 404 | Account | present
PATCH | /api/v1/users/:id | Admin | resource+adminUpdate | 200:user | 403,404,409 | Account | present
PATCH | /api/v1/users/:id/activate | Admin | resource | 200:user | 404,409 | Account | present
PATCH | /api/v1/users/:id/deactivate | Admin | resource | 200:user | 404,409 | Account | present
DELETE | /api/v1/users/:id | Admin | resource | 200:null | 404,409 | Account | present
POST | /api/v1/users/:id/restore | Admin | resource | 200:user | 404,409 | Account | present
GET | /api/v1/categories | Preview | listCategories | 200:page | 401,403 | Catalog | present
POST | /api/v1/categories | Admin | categorySchema | 201:category | 400,409 | Catalog | present
GET | /api/v1/categories/tree/full | Public | empty | 200:array | 422 | Catalog | present
GET | /api/v1/categories/admin/integrity-check | Admin | empty | 200:report | 422 | Catalog | present
GET | /api/v1/categories/:id | Preview | preview | 200:category | 404 | Catalog | present
PATCH | /api/v1/categories/:id | Admin | resource+updateCategorySchema | 200:category | 400,404,409 | Catalog | present
DELETE | /api/v1/categories/:id | Admin | resource+deleteCategory | 200:null | 404,409 | Catalog | present
GET | /api/v1/categories/:id/breadcrumb | Public | resource | 200:array | 404 | Catalog | present
GET | /api/v1/categories/:id/children | Public | resource | 200:array | 404 | Catalog | present
GET | /api/v1/categories/:id/descendants | Public | resource | 200:array | 404 | Catalog | present
GET | /api/v1/categories/:id/tree | Public | resource | 200:category | 404 | Catalog | present
GET | /api/v1/brands | Preview | brandFilterSchema | 200:page | 401,403 | Catalog | present
POST | /api/v1/brands | Admin | createBrandSchema | 201:brand | 409 | Catalog | present
GET | /api/v1/brands/search | Public | brandSearch | 200:page | 422 | Catalog | present
GET | /api/v1/brands/verified | Public | publicBrands | 200:page | 422 | Catalog | present
GET | /api/v1/brands/featured | Public | publicBrands | 200:page | 422 | Catalog | present
GET | /api/v1/brands/top | Public | rankedBrands | 200:page | 422 | Catalog | present
GET | /api/v1/brands/trending | Public | rankedBrands | 200:page | 422 | Catalog | present
GET | /api/v1/brands/country/:country | Public | brandCountry | 200:page | 422 | Catalog | present
GET | /api/v1/brands/:id | Preview | preview | 200:brand | 404,409 | Catalog | present
PATCH | /api/v1/brands/:id | Admin | resource+updateBrandSchema | 200:brand | 404,409 | Catalog | present
DELETE | /api/v1/brands/:id | Admin | resource | 200:null | 404,409 | Catalog | present
POST | /api/v1/brands/:id/restore | Admin | resource | 200:brand | 404,409 | Catalog | present
POST | /api/v1/brands/:id/verify | Admin | resource | 200:brand | 404 | Catalog | present
POST | /api/v1/brands/:id/unverify | Admin | resource | 200:brand | 404 | Catalog | present
PATCH | /api/v1/brands/:id/popularity | Admin | resource+brandPopularity | 200:brand | 404 | Catalog | present
GET | /api/v1/products | Preview | listProducts | 200:page | 401,403 | Catalog | present
POST | /api/v1/products | Admin | createProduct | 201:product | 400,409 | Catalog | present
GET | /api/v1/products/:id | Preview | preview | 200:product | 404 | Catalog | present
PATCH | /api/v1/products/:id | Admin | resource+updateProduct | 200:product | 400,404,409 | Catalog | present
DELETE | /api/v1/products/:id | Admin | resource | 200:null | 404,409 | Catalog | present
POST | /api/v1/products/:id/restore | Admin | resource+restoreProduct | 200:product | 400,404,409 | Catalog | present

Documentation and browser assets (excluded from the business/probe inventory): GET /api-docs/openapi.json serves the contract; public GET /api-docs/ serves Swagger UI and GET /account/ serves the confirmation form and local script/style assets. Their smoke test is in the same suite. Express-generated HEAD/OPTIONS and the catch-all 404 are not additional business operations.
