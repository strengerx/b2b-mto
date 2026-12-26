import { nonEmpty } from "../../shared/middlewares/validate.js";
import { listQuery, booleanParam } from "../../shared/services/listQuery.js";
import { z } from "zod";
import {
    BRAND_CONSTRAINTS, BRAND_SORT_ALIASES,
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
            .max(80)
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
const country = z.string().trim().min(1).max(80);
const sorts = ["name", "slug", "order", "createdAt", "updatedAt",
    ...Object.keys(BRAND_SORT_ALIASES), ...Object.values(BRAND_SORT_ALIASES)];

function brandQuery({ ranked = false, text = false, preview = false } = {}) {
    return listQuery(sorts, {
        country: country.optional(),
        isFeatured: booleanParam.optional(),
        isVerified: booleanParam.optional(),
        showInHomepage: booleanParam.optional(),
        showOnHomepage: booleanParam.optional(),
        ...(text && { q: z.string().trim().max(150).optional() })
    }).refine(q => q.showInHomepage === undefined || q.showOnHomepage === undefined, {
        path: ["showOnHomepage"], message: "Use only one homepage filter"
    }).refine(q => !ranked || !(q.sort || q.sortBy || q.sortOrder), {
        path: ["sort"], message: "This endpoint has a fixed ranking"
    }).refine(q => preview || !q.includeDeleted, {
        path: ["includeDeleted"], message: "Previews require the primary list"
    }).refine(q => !text || q.q === undefined || q.search === undefined, {
        path: ["q"], message: "Use q or search, not both"
    }).transform(({ showOnHomepage, ...query }) => {
        if (showOnHomepage !== undefined) query.showInHomepage = showOnHomepage;
        if (query.sortBy) query.sortBy = BRAND_SORT_ALIASES[query.sortBy] ?? query.sortBy;
        if (query.sort) {
            const field = query.sort.replace(/^-/, "");
            if (BRAND_SORT_ALIASES[field]) query.sort = query.sort.replace(field, BRAND_SORT_ALIASES[field]);
        }
        return query;
    });
}

export const brandFilterSchema = { query: brandQuery({ preview: true }) };
export const publicBrands = { query: brandQuery() };
export const rankedBrands = { query: brandQuery({ ranked: true }) };
export const brandSearch = { query: brandQuery({ ranked: true, text: true }) };
export const brandCountry = { ...publicBrands, params: z.strictObject({ country }) };
export const popularityScore = z.number().min(0).max(BRAND_CONSTRAINTS.MAX_POPULARITY);
export const brandPopularity = { body: z.strictObject({ score: popularityScore }) };
