import { nonEmpty } from "../../shared/middlewares/validate.js";
import { listQuery, booleanParam } from "../../shared/services/listQuery.js";
import { z } from "zod";
import {
    BRAND_CONSTRAINTS,
} from "./brands.constants.js";

// Reusable HTTP(S) URL validator
const urlValidator = z.url({ protocol: /^https?$/ }).max(255).optional();

// Social links schema
const socialLinksSchema = nonEmpty(z.strictObject({
    facebook: urlValidator,
    instagram: urlValidator,
    twitter: urlValidator,
    linkedin: urlValidator,
    youtube: urlValidator
})).optional();

// SEO schema
const seoSchema = nonEmpty(z.strictObject({
    title: z.string().max(150).optional(),
    description: z.string().max(300).optional(),
    keywords: z.array(z.string().min(1)).max(10).optional()
})).optional();

// Status schema  
const statusSchema = z.strictObject({ isActive: z.boolean() }).optional();

/**
 * Create Brand Schema
 * Validation for POST /brands endpoint
 */
export const createBrandSchema = {
    body: z.strictObject({
        // Required fields
        name: z
            .string()
            .trim()
            .min(
                BRAND_CONSTRAINTS.MIN_NAME_LENGTH,
                `Name must be at least ${BRAND_CONSTRAINTS.MIN_NAME_LENGTH} characters`
            )
            .max(
                BRAND_CONSTRAINTS.MAX_NAME_LENGTH,
                `Name must not exceed ${BRAND_CONSTRAINTS.MAX_NAME_LENGTH} characters`
            ),

        slug: z
            .string()
            .trim()
            .min(2)
            .max(150)
            .regex(/^[a-z0-9-]+$/, "Slug must be lowercase with hyphens and numbers"),

        // Optional fields
        description: z
            .string()
            .trim()
            .min(
                BRAND_CONSTRAINTS.MIN_DESCRIPTION_LENGTH,
                `Description must be at least ${BRAND_CONSTRAINTS.MIN_DESCRIPTION_LENGTH} characters`
            )
            .max(
                BRAND_CONSTRAINTS.MAX_DESCRIPTION_LENGTH,
                `Description must not exceed ${BRAND_CONSTRAINTS.MAX_DESCRIPTION_LENGTH} characters`
            )
            .optional(),

        website: urlValidator,

        country: z
            .string()
            .trim()
            .min(2)
            .max(3)
            .optional(),

        foundedYear: z
            .number()
            .int()
            .min(BRAND_CONSTRAINTS.MIN_FOUNDED_YEAR, `Founded year cannot be before ${BRAND_CONSTRAINTS.MIN_FOUNDED_YEAR}`)
            .max(BRAND_CONSTRAINTS.MAX_FOUNDED_YEAR, `Founded year cannot be after ${BRAND_CONSTRAINTS.MAX_FOUNDED_YEAR}`)
            .optional(),

        // Branding Assets
        logo: z.string().trim().min(1).max(500).optional(),
        banner: z.string().trim().min(1).max(500).optional(),
        icon: z.string().trim().min(1).max(500).optional(),

        // Labels/Tags
        labels: z
            .array(z.string().trim().min(1).max(50))
            .max(BRAND_CONSTRAINTS.MAX_LABELS, `Maximum ${BRAND_CONSTRAINTS.MAX_LABELS} labels allowed`)
            .optional(),

        // Social & External Links
        socialLinks: socialLinksSchema,

        // Display Controls
        order: z.number().int().min(0).optional(),
        isFeatured: z.boolean().optional(),
        showInHomepage: z.boolean().optional(),

        // SEO
        seo: seoSchema,

        // Status (admin only in create)
        status: statusSchema
    })
};

/**
 * Update Brand Schema
 * Validation for PATCH /brands/:id endpoint
 */
export const updateBrandSchema = {
    body: nonEmpty(createBrandSchema.body.partial())
};

/**
 * Brand Filter & Search Schema
 * Validation for query parameters
 */
export const brandFilterSchema = {
    query: listQuery(["name", "slug", "order", "createdAt", "updatedAt", "metrics.productCount", "metrics.popularityScore"], {
        country: z.string().trim().min(1).max(80).optional(),
        isFeatured: booleanParam.optional(),
        isVerified: booleanParam.optional(),
        showInHomepage: booleanParam.optional()
    })
};

export const brandSearch = {
    query: listQuery(["name"], { q: z.string().trim().max(150).optional() })
};
export const brandCountry = {
    ...brandFilterSchema, params: z.strictObject({ country: z.string().trim().min(1).max(80) })
};
export const brandPopularity = { body: z.strictObject({ score: z.number().nonnegative() }) };
