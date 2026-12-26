# Permissions and visibility

Action | Required access
--- | ---
Register, request links, sign in, read visible catalog | Public; login still checks credentials
Complete reset or verification | Correct unexpired single-use token
Refresh / logout | Browser CSRF binding and header; refresh requires a valid refresh cookie
Read identity, change own password or edit own name/email | Eligible signed-in account
Manage accounts by ID, list users, change catalog, check integrity | ADMIN only
Preview inactive and deleted records | ADMIN with includeDeleted=true on primary lists or details

CLIENT, STAFF and MANAGER do not inherit ADMIN privileges. Authenticated requests check database eligibility and role, not just JWT claims. Self-role changes and losing the final eligible ADMIN are forbidden. Account restoration does not activate or verify it.

Ordinary reads apply visibility even for admins. Inactive or deleted items, disconnected category paths and products with hidden associations are excluded before totals. A hidden detail returns 404. Public specialized lists cannot opt into previews. See the [operation matrix](stabilization/routes.md).
