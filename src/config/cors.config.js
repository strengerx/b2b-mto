import { NODE_ENV, CORS_ALLOWED_ORIGINS, PUBLIC_ORIGIN } from "./env.js";

const DEV_ORIGINS = [/^http:\/\/.*\.localhost:\d+$/,
    "http://localhost:5500",
    "http://127.0.0.1:5500"
];

const PROD_ORIGINS = [/^https:\/\/strengerx\.github\.io$/, /^https:\/\/.*\.strengerx\.com$/];

const allowedOrigins = CORS_ALLOWED_ORIGINS ??
    (NODE_ENV === "production" ? PROD_ORIGINS : DEV_ORIGINS);

const isOriginAllowed = (origin) =>
    allowedOrigins.some((pattern) =>
        pattern instanceof RegExp
            ? pattern.test(origin)
            : pattern === origin
    );

export const corsOptions = {
    origin(origin, callback) {
        if (!origin) {
            if (NODE_ENV === "production") {
                return callback(new Error("CORS: Missing origin"), false);
            }
            return callback(null, true);
        }

        if (origin === PUBLIC_ORIGIN || isOriginAllowed(origin)) {
            return callback(null, true);
        }

        console.warn(`🚨 CORS BLOCKED: ${origin}`);
        return callback(new Error(`CORS blocked for origin: ${origin}`), false);
    },

    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With", "X-CSRF-Token"],
    maxAge: 86400,
};
