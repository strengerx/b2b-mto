# Database index inventory

Use this inventory with the [database requirements](database.md) before promotion and after restore. Production disables automatic Mongoose indexing. [Startup](../server.js) explicitly prepares account-action indexes. The readiness probe checks transaction support and connectivity. It cannot certify that every definition below exists.

## Model declarations

The tables omit MongoDB's default _id index. Each comma-separated field in the single-field column represents a separate ascending index. A leading minus sign means descending. Parentheses group an ordered compound key. The first four collections also declare separate [isActive](../src/shared/db/baseSchema.js) and [deletedAt](../src/shared/db/plugins/softDelete.plugin.js) indexes.

Collection | Unique keys | Other single-field indexes
--- | --- | ---
[users](../src/module/users/users.model.js) | email | Shared fields only
[products](../src/module/products/products.model.js) | sku | categoryId, brandId
[categories](../src/module/categories/categories.model.js) | slug and (name, parentId) | parentId, level, isFeatured, showInMenu, status.isActive
[brands](../src/module/brands/brands.model.js) | slug | name, order, isFeatured, showInHomepage, metrics.productCount, metrics.popularityScore, status.isActive, status.isVerified, -createdAt, -metrics.productCount, -metrics.popularityScore
[refreshtokens](../src/module/auth/tokens/rft.model.js) | jti | userId, revokedAt, expiresAt
[account_actions](../src/module/auth/account.actions.js) | digest | userId, expiresAt with TTL of 0 seconds

Additional definitions | Ordered keys or options
--- | ---
Category children | (parentId, order)
Brand listing | (deletedAt, status.isActive, order, _id)
Brand country | (country, isFeatured)
Brand search | One text index across name, description and labels
Refresh sessions | (userId, revokedAt)

Refresh-token expiry uses an ordinary index. Account actions have a TTL index and enforce expiry during use. [Phase 14](roadmap.md#phase-14) proposes a separate session retention decision. Both directions of the brand metric indexes are declared. Review redundancy against query plans before changing them.

## Read-only inspection

Connect mongosh to the intended database. Confirm its name before reviewing keys. This script reports absent collections separately.

```js
print(db.getName())
const existing = new Set(db.getCollectionNames())
for (const name of ['users', 'products', 'categories', 'brands', 'refreshtokens', 'account_actions']) {
  print(name)
  if (existing.has(name)) printjson(db.getCollection(name).getIndexes())
  else print('Collection absent')
}
```

Compare key order, direction, unique flags, TTL, partial filters, collation and text weights. Preserve the report with the candidate SHA. Distinguish first-run empty collections from unexpected omissions. Investigate duplicate values including soft-deleted records before building unique indexes. Resolve missing constraints and required text search before promotion.

## Provisioning

Review differences against the candidate models. Rehearse changes on a restored copy, check backup and disk capacity, and schedule approved builds with the database operator. The following command creates the non-unique brand listing index.

```js
db.brands.createIndex({ deletedAt: 1, "status.isActive": 1, order: 1, _id: 1 })
```

Apply only reviewed missing definitions. Stop on conflicting options or duplicate keys. Avoid automatic index drops or record deletion. Repeat inspection and verify brand search, list ordering and uniqueness in isolated tests. [Phase 12](roadmap.md#phase-12) proposes automated comparison. Current checks are manual.
