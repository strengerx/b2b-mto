import { listQuery, booleanParam } from "../../shared/services/listQuery.js";
import { objectId, nonEmpty } from "../../shared/middlewares/validate.js";
import { z } from "zod";
import {
    MIN_CATEGORY_NAME_LENGTH,
    MAX_CATEGORY_NAME_LENGTH
} from "./categories.constants.js";

/* --------------------------------------------------
   Base Category Body (Sync validation only)
   Note: Async parent validation happens in service layer
--------------------------------------------------- */
const categoryBodyBase = z.strictObject({
    // 🏷️ Basic Info
    name: z
        .string()
        .trim()
        .min(
            MIN_CATEGORY_NAME_LENGTH,
            `Name must be at least ${MIN_CATEGORY_NAME_LENGTH} characters`
        )
        .max(
            MAX_CATEGORY_NAME_LENGTH,
            `Name must not exceed ${MAX_CATEGORY_NAME_LENGTH} characters`
        ),

    slug: z
        .string()
        .trim()
        .min(2)
        .max(150)
        .regex(/^[a-z0-9-]+$/, "Slug must be lowercase and hyphenated"),

    description: z.string().max(1000).trim().optional(),

    // 🏷️ Labels
    labels: z.array(z.string().trim().min(1).max(100)).optional(),

    // 🌳 Tree Structure
    parentId: objectId.nullable().optional(),

    // 🎨 UI & Display
    icon: z.string().max(200).optional(),
    image: z.string().max(500).optional(),
    order: z.number().int().min(0).optional(),

    isFeatured: z.boolean().optional(),
    showInMenu: z.boolean().optional(),

    // 🔍 SEO
    seo: nonEmpty(z.strictObject({
            title: z.string().max(150).optional(),
            description: z.string().max(300).optional(),
            keywords: z.array(z.string().min(1)).optional()
        })).optional(),

    // ✅ Status
    status: z
        .strictObject({
            isActive: z.boolean()
        })
        .optional()
});

/* --------------------------------------------------
   Create Category Schema (for POST /categories)
   Note: Async validation (parent exists, no circular refs)
         happens in service.create() and service.updateById()
--------------------------------------------------- */
export const categorySchema = {
    body: categoryBodyBase
};

/* --------------------------------------------------
   Update Category Schema (for PATCH /categories/:id)
   Note: All updates validated in service layer
         to support async checks and ancestor rebuilding
--------------------------------------------------- */
export const updateCategorySchema = {
    body: nonEmpty(categoryBodyBase.partial())
};
export const listCategories = {
    query: listQuery(["name", "slug", "order", "level", "createdAt", "updatedAt"], {
        parentId: objectId.optional(),
        isFeatured: booleanParam.optional(),
        showInMenu: booleanParam.optional()
    })
};
export const deleteCategory = {
    query: z.strictObject({ cascade: z.enum(["moveUp", "archive"]).default("moveUp") })
};
