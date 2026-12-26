# Database requirements

Use a writable replica set or sharded cluster with logical sessions. A standalone server cannot run cross-collection transactions. [Startup and readiness](../src/config/mongoose.js) check the hello response for topology, session timeout, wire version and writable primary. This does not prove every application permission.

Use one database per environment. Development enables automatic indexes. Production requires provisioning model indexes, including the unique product SKU and user email constraints, brand text search and the [compound listing index](database-indexes.md#model-declarations). Review existing duplicates before building unique indexes. Startup explicitly prepares account-action indexes even in production. Never drop indexes just to synchronize a deployment.

Back up before maintenance. A hierarchy revision serializes overlapping tree writes. Product assignments and direct counters commit together. [Check the catalog](catalog-integrity.md) after importing data and before enabling writes. [Query plans and performance evidence](stabilization/phase-08.md#performance-and-indexes) describe the measured dataset, not a capacity guarantee.


Follow the [read-only inventory check](database-indexes.md#read-only-inspection) on each target and after restoration. Record any absent collections or mismatched options before approving writes. A green readiness response alone cannot establish uniqueness or text-search support.
