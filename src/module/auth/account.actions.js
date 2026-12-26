import { createHash, randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { PUBLIC_ORIGIN } from '../../config/env.js';
import { badRequest } from '../../shared/errors/httpErrors.js';
import { User } from '../users/users.model.js';
import { revokeAllRefreshTokens } from './tokens/rft.service.js';
import { deliver } from './mail.js';

const actionSchema = new mongoose.Schema({
    digest: { type: String, required: true, unique: true },
    userId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    purpose: { type: String, enum: ['verify', 'reset'], required: true },
    version: { type: Number, required: true },
    expiresAt: { type: Date, expires: 0, required: true }
}, { versionKey: false, collection: 'account_actions' });
const Action = mongoose.model('AccountAction', actionSchema);
// Production disables automatic model indexing. Expiry is also enforced on read.
export const ensureAccountIndexes = () => Action.createIndexes();
const digest = token => createHash('sha256').update(token).digest('hex');

export async function requestAction(email, purpose) {
    const verify = purpose === 'verify';
    const user = await User.findOne({ email, deletedAt: null, isActive: { $ne: false },
        emailVerified: verify ? false : { $ne: false } });
    if (!user) return;
    const token = randomBytes(32).toString('hex');
    const minutes = verify ? 1440 : 30;
    await Action.create({ digest: digest(token), userId: user._id, purpose,
        version: user.sessionVersion, expiresAt: new Date(Date.now() + minutes * 60000) });
    const subject = verify ? 'Verify your email' : 'Reset your password';
    const url = PUBLIC_ORIGIN + '/account/?action=' + purpose + '#' + token;
    deliver({ to: user.email, subject, text: subject + ' within ' + minutes + ' minutes: ' + url });
}

export async function invalidateSessions(user, session) {
    user.sessionVersion = (user.sessionVersion ?? 0) + 1;
    await revokeAllRefreshTokens(user._id, session);
    await Action.deleteMany({ userId: user._id }, { session });
}

export function notifyPasswordChange(email) {
    deliver({ to: email, subject: 'Your password changed',
        text: 'Your password was changed and existing sessions ended. If this was not you, contact support immediately.' });
}

export async function completeAction(purpose, token, newPassword) {
    const invalid = () => badRequest('Invalid or expired account link');
    const email = await User.db.transaction(async session => {
        const action = await Action.findOneAndDelete({
            digest: digest(token), purpose, expiresAt: { $gt: new Date() }
        }, { session });
        if (!action) throw invalid();
        const user = await User.findOne({ _id: action.userId, deletedAt: null,
            isActive: { $ne: false }, emailVerified: purpose === 'verify' ? false : { $ne: false }
        }).session(session);
        if (!user || user.sessionVersion !== action.version) throw invalid();
        if (purpose === 'verify') user.emailVerified = true;
        else user.password = newPassword;
        await invalidateSessions(user, session);
        await user.save({ session });
        return user.email;
    });
    if (purpose === 'reset') notifyPasswordChange(email);
}
