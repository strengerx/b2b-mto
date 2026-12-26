# Maintenance runbook

Confirm the target MONGO_URI and take an independent backup. HTTP GET /api/v1/categories/admin/integrity-check is read-only and ADMIN-only; HTTP 200 means the check completed. Inspect data.valid and details.

Run from the project root. Start with read-only commands:

```sh
npm run categories:check
npm run categories:repair -- --dry-run
npm run catalog:check
npm run catalog:reconcile -- --dry-run
```

Resolve cycles, unavailable parents, invalid depth and orphaned product links manually through reviewed domain changes. Check reports again before execution. Neither command chooses replacement associations.

```sh
npm run categories:repair -- --execute
npm run categories:check
npm run catalog:reconcile -- --execute
npm run catalog:check
```

Category repair corrects derived ancestors, levels and counts and stores before/after images. Keep its backupId. If reversal is necessary, substitute that ID in `npm run categories:repair -- --rollback BACKUP_ID`. Changed revisions, documents or assignment counts may prevent rollback. Recheck both reports. Catalog reconciliation only corrects direct counts; it has no automatic undo. Do not use category rollback as a database backup.

Exit 0 means clean, 2 means findings remain (also possible after intentional rollback), 1 means usage or execution failure. [CLI regression](../tests/contracts/maintenance.test.js) demonstrates all modes without touching a development database.
