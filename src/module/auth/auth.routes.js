import { Router } from "express";
import * as authController from "./auth.controller.js"
import { validate } from "../../shared/middlewares/validate.js";
import { loginSchema } from "./auth.schema.js";
import { createRateLimiter } from "../../shared/middlewares/rateLimiter.js";
import { RATE_LIMITS } from "../../shared/constants/rateLimits.js";

import csrfProtection from "../../shared/middlewares/csrfProtection.js";

const router = Router();

router
    .post("/login", createRateLimiter(RATE_LIMITS.LOGIN), validate(loginSchema), authController.login)
    .post("/refresh", csrfProtection, validate(), createRateLimiter(RATE_LIMITS.REFRESH), authController.refresh)
    .post("/logout", csrfProtection, validate(), authController.logout);

export default { basePath: "/auth", routes: router };