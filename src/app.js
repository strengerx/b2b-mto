import { fileURLToPath } from "node:url";
import { validate } from "./shared/middlewares/validate.js";
import { success } from "./shared/responses/apiResponse.js";
import express from "express";
import { TRUST_PROXY_HOPS } from "./config/env.js";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { issueCsrfToken } from "./shared/middlewares/csrfProtection.js";
import requestLogger from "./shared/middlewares/requestLogger.js";
import mongoose from "mongoose";
import { assertTransactionSupport } from "./config/mongoose.js";
import { sendResponse } from "./shared/utils/response.js";
import swaggerSpec from "./config/swagger.js";

import { corsOptions } from "./config/cors.config.js";
import errorHandler from "./shared/errors/errorHandler.js";
import { notFound } from "./shared/errors/httpErrors.js";
import apiRoutes from "./routes.js";
import { authenticate } from "./shared/middlewares/authenticate.js";

const app = express();

app.use(requestLogger);
app.use(helmet())
app.set("trust proxy", TRUST_PROXY_HOPS);
// Fragment credentials stay in the browser; no action is consumed on GET.
app.use("/account", express.static(fileURLToPath(new URL("./account/", import.meta.url)), {
    setHeaders: res => res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" })
}));

// Same-origin documentation and orchestration probes do not require an Origin.
app.use('/api-docs', express.static(fileURLToPath(new URL('./docs/', import.meta.url))));
for (const asset of ['swagger-ui.css', 'swagger-ui-bundle.js']) {
    const path = fileURLToPath(import.meta.resolve('swagger-ui-dist/' + asset));
    app.get('/api-docs/' + asset, (req, res) => res.sendFile(path));
}
app.get('/api-docs/openapi.json', (req, res) => res.json(swaggerSpec));
app.get('/health/live', validate(), (req, res) => success(res, { status: 'ok' }));
app.get('/health/ready', validate(), async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
        if (req.socket.server?.draining || mongoose.connection.readyState !== 1) throw new Error('Disconnected');
        const hello = await mongoose.connection.db.admin().command({ hello: 1 }, { timeoutMS: 2000 });
        assertTransactionSupport(hello);
        return success(res, { status: 'ready' });
    } catch {
        return sendResponse({ res, statusCode: 503, status: 'error', message: 'Not ready' });
    }
});

// Same-origin browser reads (including Swagger Try it out) omit Origin.
app.use(cors((req, done) => done(null,
    req.method === 'GET' && !req.headers.origin && req.headers['sec-fetch-site'] === 'same-origin'
        ? { origin: false } : corsOptions)));
app.use(express.json({ limit: "15kb" }));
app.use(cookieParser());

app.get("/", validate(), (req, res) => {
    return success(res, null, "It's working 😎");
});

// CSRF token endpoint - will set CSRF cookie
app.get('/api/v1/csrf-token', validate(), issueCsrfToken);

app.use("/api/v1", apiRoutes);

app.get("/protected", authenticate, validate(), (req, res) => {
    return success(res, { user: req.user }, "Protected route accessed");
});

app.use((req, res, next) => { next(notFound(`Cannot ${req.method} ${req.originalUrl}`)); });

app.use(errorHandler);

export default app;
