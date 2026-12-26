import { sendResponse } from '../utils/response.js';
import { randomUUID } from 'node:crypto';
import { doubleCsrf } from 'csrf-csrf';
import { baseCookieOptions } from '../../config/cookie.config.js';
import { CSRF_SECRET } from '../../config/env.js';

const prefix = baseCookieOptions.secure ? '__Host-' : '';
const binding = prefix + 'csrfSession';
const options = { ...baseCookieOptions, path: '/' };

// The refresh JWT rotates and its path excludes /csrf-token. Bind to a
// separate browser nonce that changes at login but survives rotation.
export function resetCsrfSession(req, res) {
    req.cookies[binding] = randomUUID();
    res.cookie(binding, req.cookies[binding], options);
}

const { doubleCsrfProtection, generateCsrfToken } = doubleCsrf({
    getSecret: () => CSRF_SECRET,
    getSessionIdentifier: req => req.cookies[binding] ?? '',
    cookieName: prefix + 'csrfToken',
    cookieOptions: options
});

export function issueCsrfToken(req, res) {
    if (!req.cookies[binding]) resetCsrfSession(req, res);
    const data = { csrfToken: generateCsrfToken(req, res) };
    res.set('Cache-Control', 'no-store');
    return sendResponse({ res, data, aliases: data, message: 'CSRF token issued' });
}

export default doubleCsrfProtection;
