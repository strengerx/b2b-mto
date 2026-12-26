import { authenticate } from './authenticate.js';
import { forbidden } from '../errors/httpErrors.js';
import { ROLES } from '../../module/users/users.constants.js';

// Run after query validation. A preview always requires a live admin account.
export function deletedAccess(req, res, next) {
    if (!req.validated.query.includeDeleted) return next();
    const check = err => {
        if (err) return next(err);
        if (req.user.role !== ROLES.ADMIN) return next(forbidden('Insufficient permissions'));
        res.locals.includeDeleted = true;
        next();
    };
    if (req.user) return check();
    return authenticate(req, res, check);
}
