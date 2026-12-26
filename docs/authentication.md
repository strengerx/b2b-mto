# Browser authentication

Use the same host throughout. Paths below are relative to /api/v1. Send JSON and keep all HttpOnly cookies in a single browser session.

1. POST /users with name, email and password. Use at least eight characters including uppercase, lowercase and a digit, at most 72 UTF-8 bytes. Open the local or delivered verification link and confirm within 24 hours. Only POST consumes the fragment token; do not put it in query strings.
2. POST /auth/login with email and password. Keep data.accessToken in memory. For bearer routes send Authorization: Bearer followed by a space and the token. In Swagger Authorize enter the token alone.
3. After each login GET /csrf-token. Copy data.csrfToken into the Swagger csrf authorization field. Keep all cookies automatically; do not paste the refresh cookie into JavaScript. The refresh cookie path is /api/v1/auth.
4. POST /auth/refresh with X-CSRF-Token and no body. Replace the access token. Serialize refresh calls: reuse can revoke all refresh sessions. POST /auth/logout with the same CSRF header, then discard the bearer. Logout alone does not invalidate already issued access JWTs.
5. POST /auth/forgot-password or /auth/resend-verification with email. The response intentionally does not reveal membership. Reset within 30 minutes using token, newPassword and confirmPassword. Sign in again.

Example after login, running on the API origin:

```js
const options = { credentials: 'include' };
const { data } = await (await fetch('/api/v1/csrf-token', options)).json();
const refreshed = await fetch('/api/v1/auth/refresh', {
  ...options, method: 'POST', headers: { 'X-CSRF-Token': data.csrfToken }
});
if (!refreshed.ok) throw new Error('Session refresh failed');
const { data: session } = await refreshed.json();
```

Cross-origin clients must include credentials on login too and use a configured origin. See [account transitions](api-reference.md#accounts-and-recovery-phase-7) and [permissions](authorization.md).

## Recovery after interrupted registration

An error after saving a user or changing an email may leave the account pending. Check the intended inbox and use `POST /api/v1/auth/resend-verification` with that email before repeating signup. For a missing reset message, request another reset. The generic response does not confirm delivery. Check local mail configuration or ask the operator to review provider status using a request ID. Never attach a live link to a report.

Mail delivery has no durable retry queue. Account changes can invalidate older links and sessions. Use the most recent valid message and sign in again after completion. [Phase 13](roadmap.md#phase-13) covers transactional delivery work.
