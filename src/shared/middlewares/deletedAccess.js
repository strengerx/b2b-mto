import { authenticate } from './authenticate.js';
import { forbidden } from '../errors/httpErrors.js';
import { ROLES } from '../../module/users/users.constants.js';

// Only the primary list routes opt into authenticated deleted-record access.
export function deletedAccess(req, res, next) {
    if (req.query.includeDeleted !== 'true') return next();
    const check = err => {
        if (err) return next(err);
        if (req.user.role !== ROLES.ADMIN) return next(forbidden('Insufficient permissions'));
        res.locals.includeDeleted = true;
        next();
    };
    if (req.user) return check();
    return authenticate(req, res, check);
}
