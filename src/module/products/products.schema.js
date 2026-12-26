import { listQuery } from "../../shared/services/listQuery.js";
import { z } from "zod";
import { PRODUCT_UNITS, FULFILLMENT_MODES } from "./products.constants.js";

import { objectId } from "../../shared/middlewares/validate.js";
const shortText = max => z.string().trim().min(1).max(max);
const fields = z.strictObject({
    sku: shortText(64).toUpperCase(),
    name: shortText(150),
    description: z.string().trim().max(2000).optional(),
    categoryId: objectId,
    brandId: objectId.nullable().optional(),
    unit: z.enum(PRODUCT_UNITS).optional(),
    minimumOrderQuantity: z.number().int().positive().optional(),
    fulfillment: z.enum(FULFILLMENT_MODES).optional(),
    leadTimeDays: z.number().int().nonnegative().optional(),
    price: z.strictObject({
        amountMinor: z.number().int().nonnegative(),
        currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/)
    }).nullable().optional(),
    specifications: z.array(z.strictObject({ name: shortText(80), value: shortText(300) })).max(50).optional(),
    images: z.array(z.url({ protocol: /^https?$/ }).max(2048)).max(12).optional()
});

export const createProduct = { body: fields };
export const updateProduct = {
    body: fields.partial().refine(body => Object.keys(body).length > 0, "Provide at least one product field")
};
export const restoreProduct = {
    body: fields.pick({ categoryId: true, brandId: true }).partial().optional()
};
export const listProducts = {
    query: listQuery(["name", "sku", "createdAt"], {
        categoryId: objectId.optional(),
        brandId: objectId.optional(),
        fulfillment: z.enum(FULFILLMENT_MODES).optional()
    })
};
