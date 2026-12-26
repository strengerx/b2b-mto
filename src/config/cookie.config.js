import { COOKIE_SECURE, COOKIE_SAME_SITE, REFRESH_TTL_SECONDS } from "./env.js";

export const baseCookieOptions = {
    httpOnly: true,
    secure: COOKIE_SECURE,
    sameSite: COOKIE_SAME_SITE
};

export const refreshTokenCookie = {
    ...baseCookieOptions,
    name: "refreshToken",
    // cookie path should cover auth endpoints (refresh + logout)
    path: "/api/v1/auth",
    maxAge: REFRESH_TTL_SECONDS * 1000
};

export const clearRefreshTokenCookie = {
    ...baseCookieOptions,
    name: "refreshToken",
    path: "/api/v1/auth"
};
