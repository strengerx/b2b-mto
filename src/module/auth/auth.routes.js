import { Router } from "express";
import * as authController from "./auth.controller.js"
import { validate } from "../../shared/middlewares/validate.js";
import { loginSchema, requestEmail, resetPassword, verifyEmail } from "./auth.schema.js";
import { createRateLimiter } from "../../shared/middlewares/rateLimiter.js";
import { RATE_LIMITS } from "../../shared/constants/rateLimits.js";

import csrfProtection from "../../shared/middlewares/csrfProtection.js";

const router = Router();
const linkLimit = createRateLimiter({ windowMs: 900000, max: 10 });
const completionLimit = createRateLimiter({ windowMs: 900000, max: 20 });

router
    .post("/forgot-password", linkLimit, validate(requestEmail), authController.requestLink("reset"))
    .post("/resend-verification", linkLimit, validate(requestEmail), authController.requestLink("verify"))
    .post("/reset-password", completionLimit, validate(resetPassword), authController.completeLink("reset"))
    .post("/verify-email", completionLimit, validate(verifyEmail), authController.completeLink("verify"))
    .post("/login", createRateLimiter(RATE_LIMITS.LOGIN), validate(loginSchema), authController.login)
    .post("/refresh", csrfProtection, validate(), createRateLimiter(RATE_LIMITS.REFRESH), authController.refresh)
    .post("/logout", csrfProtection, validate(), authController.logout);

export default { basePath: "/auth", routes: router };