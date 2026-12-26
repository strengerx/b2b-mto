import { ACCESS_TTL_SECONDS, REFRESH_TTL_SECONDS, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET } from "./env.js"

export const jwtConfig = {
    accessToken: {
        secret: JWT_ACCESS_SECRET,
        expiresIn: ACCESS_TTL_SECONDS,
        algorithm: "HS256"
    },

    refreshToken: {
        secret: JWT_REFRESH_SECRET,
        expiresIn: REFRESH_TTL_SECONDS,
        algorithm: "HS256"
    },

    issuer: "b2b-mto-api",
    audience: "b2b-mto-client"
}
