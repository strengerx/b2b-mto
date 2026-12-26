import { logger } from '../../config/logger.js';
import { ZodError } from 'zod';
import { sendResponse } from '../utils/response.js';
import { mapDbError } from './dbErrorMap.js';
import AppError from './AppError.js';

function normalize(err) {
    if (err?.code === 'EBADCSRFTOKEN')
        return new AppError('Invalid CSRF token', 403, null, { code: 'EBADCSRFTOKEN' });
    if (err instanceof ZodError) {
        const details = Object.create(null);
        for (const issue of err.issues) details[issue.path.join('.') || 'request'] ??= issue.message;
        return new AppError('Validation error', 422, details);
    }
    if (err?.type === 'entity.parse.failed') return new AppError('Malformed JSON', 400);
    if (err?.type === 'entity.too.large') return new AppError('Request body too large', 413);
    if (['MongoServerSelectionError', 'MongooseServerSelectionError', 'MongoNetworkError'].includes(err?.name))
        return new AppError('Database unavailable', 503);
    const mapped = mapDbError(err);
    if (mapped instanceof AppError && mapped.statusCode < 500) return mapped;
    if (mapped instanceof AppError && mapped.statusCode === 503) return mapped;
    return new AppError('Something went wrong. Please try again later.', 500);
}

export default function errorHandler(err, req, res, next) {
    if (res.headersSent) return next(err);
    const error = normalize(err);
    const result = sendResponse({
        res, statusCode: error.statusCode, status: error.status, message: error.message,
        errors: error.details, code: error.code,
        meta: { path: req.originalUrl, method: req.method }
    });
    // Embedded routers may use this handler without the application request logger.
    if (error.statusCode >= 500 && !res.locals.requestId)
        logger.error('http.error', { requestId: res.get('X-Request-ID'), status: error.statusCode, code: res.locals.errorCode });
    return result;
}
