import { RefreshToken } from "./rft.model.js";
import { verifyRefreshToken } from "../../../shared/security/jwt.js";
import AppError from "../../../shared/errors/AppError.js";

export const storeRefreshToken = async ({
    userId,
    jti,
    expiresAt,
    ip,
    userAgent,
    device
}) => {
    if (!userId || !jti || !expiresAt) {
        throw new AppError("Invalid refresh token payload", 500);
    }

    return RefreshToken.create({
        userId,
        jti,
        expiresAt,
        ip,
        userAgent,
        device
    });
};

export const revokeRefreshToken = async (refreshTokenJwt) => {
    if (!refreshTokenJwt) return;

    let payload;
    try {
        payload = verifyRefreshToken(refreshTokenJwt);
    } catch {
        return; // Invalid or expired cookies can simply be cleared.
    }

    if (!payload?.jti) return;

    await RefreshToken.findOneAndUpdate(
        { jti: payload.jti, revokedAt: null },
        { revokedAt: new Date() },
        { runValidators: true }
    );
};

export const revokeAllRefreshTokens = async (userId, session = null) => {
    if (!userId) return;

    await RefreshToken.updateMany(
        { userId, revokedAt: null },
        { revokedAt: new Date() },
        { runValidators: true, session }
    );
};

export const rotateRefreshToken = async ({
    oldJti,
    newJti,
    userId,
    expiresAt,
    ip,
    userAgent
}) => {
    if (!oldJti) throw new AppError("Invalid refresh token", 401);

    // Replace the current token only while this session still owns the old JTI.
    const rotated = await RefreshToken.findOneAndUpdate(
        { userId, jti: oldJti, revokedAt: null, expiresAt: { $gt: new Date() } },
        { $set: { jti: newJti, expiresAt, ip, userAgent } },
        { returnDocument: 'after', runValidators: true }
    );

    if (!rotated) {
        await revokeAllRefreshTokens(userId);
        throw new AppError("Refresh token reuse detected", 401);
    }

    return rotated;
};
