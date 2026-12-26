import { deletedAccess } from "../../shared/middlewares/deletedAccess.js";
import { Router } from "express";
import * as brandsController from "./brands.controller.js";
import { validate, resource, preview } from "../../shared/middlewares/validate.js";
import {
    createBrandSchema,
    updateBrandSchema,
    brandFilterSchema, publicBrands, rankedBrands, brandSearch, brandCountry, brandPopularity,
} from "./brands.schema.js";
import { authenticate } from "../../shared/middlewares/authenticate.js";
import authorize from "../../shared/middlewares/authorize.js";
import { createRateLimiter } from "../../shared/middlewares/rateLimiter.js";
import { ROLES } from "../users/users.constants.js";

// Rate limiters
const brandCreateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 50,
});

const brandUpdateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 100,
});

const router = Router();

/**
 * ============================================================================
 * PUBLIC ROUTES (No Auth Required)
 * ============================================================================
 */

// List all brands with filtering
router.get("/", validate(brandFilterSchema), deletedAccess, brandsController.index);

// Search brands
router.get("/search", validate(brandSearch), brandsController.search);

// Get featured brands
router.get("/featured", validate(publicBrands), brandsController.getFeatured);

// Get verified brands
router.get("/verified", validate(publicBrands), brandsController.getVerified);

// Get trending brands
router.get("/trending", validate(rankedBrands), brandsController.getTrending);

// Get top brands by product count
router.get("/top", validate(rankedBrands), brandsController.getTop);

// Get brands by country
router.get("/country/:country", validate(brandCountry), brandsController.getByCountry);

/**
 * ============================================================================
 * ID-BASED PUBLIC ROUTE (Must come after specific routes)
 * ============================================================================
 */

// Get brand details
router.get("/:id", validate(preview), deletedAccess, brandsController.show);

/**
 * ============================================================================
 * ADMIN WRITE OPERATIONS (Create, Update, Delete)
 * ============================================================================
 */

// Create new brand
router.post(
    "/",
    authenticate,
    authorize([ROLES.ADMIN]),
    brandCreateLimiter,
    validate(createBrandSchema),
    brandsController.store,
);

// Update brand
router.patch(
    "/:id",
    authenticate,
    authorize([ROLES.ADMIN]),
    brandUpdateLimiter,
    validate({ ...resource, ...updateBrandSchema }),
    brandsController.update,
);

// Delete brand
router.delete(
    "/:id",
    authenticate,
    authorize([ROLES.ADMIN]),
    brandUpdateLimiter,
    validate(resource),
    brandsController.destroy,
);

// Restore deleted brand
router.post(
    "/:id/restore",
    authenticate,
    authorize([ROLES.ADMIN]),
    validate(resource),
    brandsController.restore,
);

/**
 * ============================================================================
 * ADMIN ACTIONS
 * ============================================================================
 */

// Verify brand
router.post(
    "/:id/verify",
    authenticate,
    authorize([ROLES.ADMIN]),
    validate(resource),
    brandsController.verifyBrand,
);

// Unverify brand
router.post(
    "/:id/unverify",
    authenticate,
    authorize([ROLES.ADMIN]),
    validate(resource),
    brandsController.unverifyBrand,
);

// Update popularity score
router.patch(
    "/:id/popularity",
    authenticate,
    authorize([ROLES.ADMIN]),
    validate({ ...resource, ...brandPopularity }),
    brandsController.updatePopularity,
);

export default { basePath: "/brands", routes: router };
