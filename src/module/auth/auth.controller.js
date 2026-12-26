import { requestAction, completeAction } from "./account.actions.js";
import { resetCsrfSession } from "../../shared/middlewares/csrfProtection.js";
import { refreshTokenCookie, clearRefreshTokenCookie } from "../../config/cookie.config.js";
import { success } from "../../shared/responses/apiResponse.js";
import catchAsync from "../../shared/utils/catchAsync.js";
import * as authService from "./auth.service.js";
import { generateTokens, verifyRefreshToken } from "../../shared/security/jwt.js";
import { storeRefreshToken, revokeRefreshToken, rotateRefreshToken } from "./tokens/rft.service.js";
import { unauthorized } from "../../shared/errors/httpErrors.js";

export const login = catchAsync(async (req, res) => {
    const credentials = { identifier: req.validated.body.email, password: req.validated.body.password };
    const user = await authService.verifyCredentials(credentials);

    const { accessToken, refreshToken, refreshTokenMeta } = generateTokens(user);

    await storeRefreshToken({
        userId: user._id,
        jti: refreshTokenMeta.jti,
        expiresAt: new Date(Date.now() + refreshTokenCookie.maxAge),
        ip: req.ip,
        userAgent: req.headers["user-agent"]
    });

    resetCsrfSession(req, res);
    res.cookie(refreshTokenCookie.name, refreshToken, { ...refreshTokenCookie });
    return success(res, { accessToken }, "Authentication successful");
});

export const logout = catchAsync(async (req, res) => {
    const refreshJwt = req.cookies?.[refreshTokenCookie.name];

    if (refreshJwt) await revokeRefreshToken(refreshJwt);

    res.clearCookie(refreshTokenCookie.name, { ...clearRefreshTokenCookie });

    return success(res, null, "Logout successful");
});

export const refresh = catchAsync(async (req, res, next) => {
    const refreshJwt = req.cookies?.[refreshTokenCookie.name];

    if (!refreshJwt) return next(unauthorized("Authentication required"));

    // Verify token structure and get subject
    let payload;
    try {
        payload = verifyRefreshToken(refreshJwt);
    } catch {
        return next(unauthorized("Invalid or expired refresh token"));
    }

    if (payload.type !== "refresh") return next(unauthorized("Invalid token type"));

    const user = await authService.findEligibleAccount({ _id: payload.sub });
    if (!user || user.isBlocked || (payload.ver ?? 0) !== (user.sessionVersion ?? 0)) return next(unauthorized("Invalid token subject"));

    // Generate new tokens
    const { accessToken, refreshToken, refreshTokenMeta } = generateTokens(user);

    // Rotate tokens in DB (revoke old, store new)
    await rotateRefreshToken({
        oldJti: payload.jti,
        newJti: refreshTokenMeta.jti,
        userId: user._id,
        expiresAt: new Date(Date.now() + refreshTokenCookie.maxAge),
        ip: req.ip,
        userAgent: req.headers["user-agent"]
    });

    // Set new cookie
    res.cookie(refreshTokenCookie.name, refreshToken, { ...refreshTokenCookie });

    return success(res, { accessToken }, "Token refreshed");
});
export const requestLink = purpose => catchAsync(async (req, res) => {
    await requestAction(req.validated.body.email, purpose);
    return success(res, null, "If the account is eligible, an email will be sent.");
});

export const completeLink = purpose => catchAsync(async (req, res) => {
    const { token, newPassword } = req.validated.body;
    await completeAction(purpose, token, newPassword);
    return success(res, null, purpose === "verify" ? "Email verified." : "Password reset. Sign in again.");
});
