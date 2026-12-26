import { unauthorized } from '../errors/httpErrors.js';
import { verifyAccessToken } from '../security/jwt.js';
import { findEligibleAccount } from '../../module/auth/auth.service.js';
import { objectId } from './validate.js';

export async function authenticate(req, res, next) {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) return next(unauthorized('Authentication required'));
    const token = header.slice(7);
    if (!token) return next(unauthorized('Authentication token missing'));

    let payload;
    try {
        payload = verifyAccessToken(token);
    } catch {
        return next(unauthorized('Invalid or expired authentication token'));
    }
    if (payload.type !== 'access' || !objectId.safeParse(payload.sub).success)
        return next(unauthorized('Invalid authentication token'));

    // Resolve authorization from current state, not a potentially stale JWT role.
    const user = await findEligibleAccount({ _id: payload.sub });
    if (!user || user.isBlocked || (payload.ver ?? 0) !== (user.sessionVersion ?? 0)) return next(unauthorized('Account unavailable'));
    req.user = { id: payload.sub, role: user.role };
    return next();
}
