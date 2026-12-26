import { randomUUID } from 'node:crypto';
import { logger } from '../../config/logger.js';

export default function requestLogger(req, res, next) {
    const start = performance.now();
    const requestId = randomUUID();
    res.locals.requestId = requestId;
    res.set('X-Request-ID', requestId);
    res.once('close', () => {
        const status = res.writableFinished ? res.statusCode : 499;
        const level = status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info';
        // Never serialize raw URLs, parameters, headers, bodies or exception text.
        const route = req.route ? (res.locals.mount ?? '') + req.route.path : 'unmatched';
        logger[level]('http.request', {
            requestId, method: req.method, route, status,
            durationMs: Math.round((performance.now() - start) * 100) / 100,
            code: res.locals.errorCode ?? null
        });
    });
    next();
}
