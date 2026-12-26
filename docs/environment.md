# Environment settings

Use the names in [the template](../.env.example). The [parser](../src/config/env.js) rejects invalid configurations before listening. Process settings take precedence over .env. Test mode skips dotenv in the application.

Setting | Local value or constraint
--- | ---
NODE_ENV, PORT | development, test or production; 3000 by default (1-65535)
MONGO_URI, MONGO_POOL_SIZE | Required MongoDB URI with database; pool defaults to 10 (1-10000)
JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, CSRF_SECRET | Required, distinct, at least 32 characters each
ACCESS_TTL_SECONDS, REFRESH_TTL_SECONDS | Defaults 3600 and 604800; 1-31536000
COOKIE_SECURE, COOKIE_SAME_SITE | Local false/lax; production true/none. none requires secure. strict is also supported.
CORS_ALLOWED_ORIGINS | JSON array of exact HTTP(S) origins; no path or trailing slash. Set explicitly in production.
PUBLIC_ORIGIN | Exact API origin for browser confirmation links. Defaults to http://localhost:PORT locally. Required HTTPS in production.
RESEND_API_KEY, MAIL_FROM | Set together; both required in production. Use a verified sender address.
TRUST_PROXY_HOPS, LOG_LEVEL | 0-255 trusted hops (default 0); error, warn, info or debug (default info)

Run this three times and assign one output to each secret. Do not commit generated values or include them in issue reports.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Changing a signing secret invalidates credentials signed with it. Coordinate rotation across all instances. Development without a mail provider writes sensitive messages under .local-mail/; delete local messages after use.
