import { NODE_ENV, CORS_ALLOWED_ORIGINS, PUBLIC_ORIGIN } from './env.js';
import { forbidden } from '../shared/errors/httpErrors.js';

function allowed(origin) {
    if (origin === PUBLIC_ORIGIN) return true;
    if (CORS_ALLOWED_ORIGINS) return CORS_ALLOWED_ORIGINS.includes(origin);
    try {
        const url = new URL(origin);
        if (url.origin !== origin) return false;
        if (NODE_ENV === 'production') {
            return url.protocol === 'https:' && !url.port &&
                (url.hostname === 'strengerx.github.io' || url.hostname.endsWith('.strengerx.com'));
        }
        return url.protocol === 'http:' && (
            (url.hostname.endsWith('.localhost') && Boolean(url.port)) ||
            (['localhost', '127.0.0.1'].includes(url.hostname) && url.port === '5500')
        );
    } catch { return false; }
}

export const corsOptions = {
    origin(origin, callback) {
        const accepted = origin ? allowed(origin) : NODE_ENV !== 'production';
        callback(accepted ? null : forbidden('Origin not allowed'), accepted);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-CSRF-Token'],
    maxAge: 86400
};
