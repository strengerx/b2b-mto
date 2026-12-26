# Product and brand lifecycle

Start with a visible category; add an active brand if needed. POST /api/v1/products as ADMIN using the [sample payload](api-reference.md#catalog-and-user-updates). SKU is normalized to uppercase and remains reserved after deletion. Price is per unit in integer minor units; null means quote-only.

1. Read the product and verify it appears on the public list. A hidden ancestor or linked brand hides the product without deleting it.
2. PATCH categoryId or brandId to transfer direct counts. Use brandId null to unassign a brand. Even hidden non-deleted products count; ancestors do not inherit totals.
3. DELETE the product to decrement its counts. Repeating the transition returns 409. A brand cannot be deleted while any non-deleted product points to it.
4. POST /api/v1/products/:id/restore to reuse available links, or pass replacement categoryId and/or brandId. Failed validation leaves the product deleted. Restoring a brand preserves its prior active and verification flags.

Brand verification and popularity are separate admin actions. Views count successful public detail GETs, not unique visitors. See [ranking and filtering](api-reference.md#brand-operations-phase-5) and [counter diagnostics](catalog-integrity.md).
