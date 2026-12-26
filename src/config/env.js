import dotenv from 'dotenv';
import { z } from 'zod';

if (process.env.NODE_ENV !== 'test') dotenv.config({ quiet: true });

const integer = (min, max) => z.string().regex(/^\d+$/).transform(Number)
    .pipe(z.int().min(min).max(max));
const flag = z.enum(['true', 'false']).transform(value => value === 'true');
const secret = z.string().trim().min(32);
const origins = z.string().transform((value, ctx) => {
    try { return JSON.parse(value); }
    catch { ctx.addIssue({ code: 'custom', message: 'Expected JSON' }); return z.NEVER; }
}).pipe(z.array(z.string().refine(value => {
    try {
        const url = new URL(value);
        return ['https:', 'http:'].includes(url.protocol) && url.origin === value;
    } catch { return false; }
})));

const schema = z.object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: integer(1, 65535).default(3000),
    MONGO_URI: z.string().regex(/^mongodb(?:\+srv)?:\/\/[^\s/]+/),
    MONGO_POOL_SIZE: integer(1, 10000).default(10),
    JWT_ACCESS_SECRET: secret,
    JWT_REFRESH_SECRET: secret,
    CSRF_SECRET: secret,
    ACCESS_TTL_SECONDS: integer(1, 31536000).default(3600),
    REFRESH_TTL_SECONDS: integer(1, 31536000).default(604800),
    COOKIE_SECURE: flag.optional(),
    COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).optional(),
    CORS_ALLOWED_ORIGINS: origins.optional(),
    PUBLIC_ORIGIN: z.url().optional(),
    RESEND_API_KEY: z.string().trim().min(1).optional(),
    MAIL_FROM: z.email().optional(),
    LOG_LEVEL: z.enum(['error', 'warn', 'info', 'debug']).default('info'),
    TRUST_PROXY_HOPS: integer(0, 255).default(0)
});

export const environmentKeys = Object.freeze(Object.keys(schema.shape));

export function parseEnv(input) {
    const result = schema.safeParse(input);
    if (!result.success) {
        const keys = result.error.issues.map(issue => issue.path.join('.'));
        throw new Error('Missing or invalid environment variables: ' + keys.join(', '));
    }
    const env = result.data;
    if (new Set([env.JWT_ACCESS_SECRET, env.JWT_REFRESH_SECRET, env.CSRF_SECRET]).size !== 3)
        throw new Error('JWT_ACCESS_SECRET, JWT_REFRESH_SECRET and CSRF_SECRET must be distinct');
    const production = env.NODE_ENV === 'production';
    env.COOKIE_SECURE ??= production;
    env.COOKIE_SAME_SITE ??= production ? 'none' : 'lax';
    if (production && !env.COOKIE_SECURE) throw new Error('Production requires COOKIE_SECURE=true');
    if (env.COOKIE_SAME_SITE === 'none' && !env.COOKIE_SECURE)
        throw new Error('COOKIE_SAME_SITE=none requires COOKIE_SECURE=true');
    if (production && (!env.PUBLIC_ORIGIN || !env.RESEND_API_KEY || !env.MAIL_FROM))
        throw new Error('Production requires PUBLIC_ORIGIN, RESEND_API_KEY and MAIL_FROM');
    if (Boolean(env.RESEND_API_KEY) !== Boolean(env.MAIL_FROM))
        throw new Error('Set RESEND_API_KEY and MAIL_FROM together');
    env.PUBLIC_ORIGIN ??= 'http://localhost:' + env.PORT;
    const origin = new URL(env.PUBLIC_ORIGIN);
    if (origin.origin !== env.PUBLIC_ORIGIN || !['http:', 'https:'].includes(origin.protocol)
        || (production && origin.protocol !== 'https:'))
        throw new Error('PUBLIC_ORIGIN must be an exact origin with HTTPS in production');
    return Object.freeze(env);
}

export const {
    NODE_ENV, PORT, MONGO_URI, MONGO_POOL_SIZE, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET,
    CSRF_SECRET, ACCESS_TTL_SECONDS, REFRESH_TTL_SECONDS, COOKIE_SECURE, COOKIE_SAME_SITE,
    CORS_ALLOWED_ORIGINS, LOG_LEVEL, TRUST_PROXY_HOPS, PUBLIC_ORIGIN, RESEND_API_KEY, MAIL_FROM
} = parseEnv(process.env);
