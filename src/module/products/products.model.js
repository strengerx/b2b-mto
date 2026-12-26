import { Schema } from "mongoose";
import { createModel } from "../../shared/db/baseModel.js";
import { softDeletePlugin } from "../../shared/db/plugins/softDelete.plugin.js";
import { PRODUCT_UNITS, FULFILLMENT_MODES } from "./products.constants.js";

export const Product = createModel({
    name: "Product",
    schemaDefinition: {
        sku: { type: String, required: true, unique: true, trim: true, uppercase: true, maxlength: 64 },
        name: { type: String, required: true, trim: true, maxlength: 150 },
        description: { type: String, trim: true, maxlength: 2000 },
        categoryId: { type: Schema.Types.ObjectId, ref: "Category", required: true, index: true },
        brandId: { type: Schema.Types.ObjectId, ref: "Brand", default: null, index: true },
        unit: { type: String, enum: PRODUCT_UNITS, default: "piece" },
        minimumOrderQuantity: { type: Number, min: 1, default: 1 },
        fulfillment: { type: String, enum: FULFILLMENT_MODES, default: "made_to_order" },
        leadTimeDays: { type: Number, min: 0 },
        price: {
            type: new Schema({
                amountMinor: { type: Number, min: 0, required: true, validate: Number.isSafeInteger },
                currency: { type: String, match: /^[A-Z]{3}$/, required: true }
            }, { _id: false }),
            default: null
        },
        specifications: [{ _id: false, name: String, value: String }],
        images: [String]
    },
    plugins: [softDeletePlugin]
});
