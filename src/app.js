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
import swaggerUi from "swagger-ui-express";
import swaggerSpec from "./config/swagger.js";

import { corsOptions } from "./config/cors.config.js";
import errorHandler from "./shared/errors/errorHandler.js";
import { notFound } from "./shared/errors/httpErrors.js";
import apiRoutes from "./routes.js";
import { authenticate } from "./shared/middlewares/authenticate.js";

const app = express();

app.use(helmet())
app.set("trust proxy", TRUST_PROXY_HOPS);
// Fragment credentials stay in the browser; no action is consumed on GET.
app.use("/account", express.static(fileURLToPath(new URL("./account/", import.meta.url)), {
    setHeaders: res => res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" })
}));

app.use(cors(corsOptions));
app.use(express.json({ limit: "15kb" }));
app.use(cookieParser());
app.use(requestLogger);

app.get("/", validate(), (req, res) => {
    return success(res, null, "It's working 😎");
});

// CSRF token endpoint - will set CSRF cookie
app.get('/api/v1/csrf-token', validate(), issueCsrfToken);

// Mount Swagger UI
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

app.use("/api/v1", apiRoutes);

app.get("/protected", authenticate, validate(), (req, res) => {
    return success(res, { user: req.user }, "Protected route accessed");
});

app.use((req, res, next) => { next(notFound(`Cannot ${req.method} ${req.originalUrl}`)); });

app.use(errorHandler);

export default app;
