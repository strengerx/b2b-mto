import { randomUUID } from 'node:crypto';

const codes = {
    400: 'ERR_BAD_REQUEST', 401: 'ERR_UNAUTHORIZED', 403: 'ERR_FORBIDDEN',
    404: 'ERR_NOT_FOUND', 409: 'ERR_CONFLICT', 422: 'ERR_VALIDATION',
    429: 'ERR_TOO_MANY_REQUESTS', 500: 'ERR_INTERNAL', 503: 'ERR_UNAVAILABLE'
};

function assertResolved(value) {
    if (!value || typeof value !== 'object') return;
    if (typeof value.then === 'function') throw new TypeError('Unresolved response data');
    // Only inspect JSON containers, not Mongoose document internals.
    if (Array.isArray(value) || [Object.prototype, null].includes(Object.getPrototypeOf(value))) {
        for (const item of Object.values(value)) assertResolved(item);
    }
}

export function sendResponse({
    res, statusCode = 200, status = 'success', message = 'Success',
    data = null, errors = null, code = null, meta = {}, aliases = {}
}) {
    assertResolved(data);
    assertResolved(meta);
    const requestId = res.locals?.requestId ?? randomUUID();
    res.set?.('X-Request-ID', requestId);
    const success = statusCode < 400;
    if (!success) code ??= codes[statusCode] ?? 'ERR_REQUEST';
    if (res.locals) res.locals.errorCode = code;
    return res.status(statusCode).json({
        success, status, message, code, data, errors,
        ...(!success && { error: { code, message, requestId } }),
        meta: { ...meta, requestId, timestamp: new Date().toISOString() },
        ...aliases
    });
}
