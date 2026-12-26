import { BaseService } from "../../shared/services/BaseService.js";
import { badRequest } from "../../shared/errors/httpErrors.js";
import Category from "../categories/categories.model.js";
import Brand from "../brands/brands.model.js";
import { Product } from "./products.model.js";

const associations = [["categoryId", Category], ["brandId", Brand]];

// Each live product contributes one to its direct category and optional brand.
async function adjustCounts(previous, current, session) {
    for (const [field, model] of associations) {
        const from = previous?.[field];
        const to = current?.[field];
        if (String(from) === String(to)) continue;

        if (to) {
            const result = await model.updateOne(
                { _id: to, deletedAt: null, "status.isActive": true },
                { $inc: { "metrics.productCount": 1 } }, { session }
            );
            if (!result.matchedCount) throw badRequest("Unknown or inactive " + field);
        }
        if (from) {
            await model.updateOne(
                { _id: from, "metrics.productCount": { $gt: 0 } },
                { $inc: { "metrics.productCount": -1 } }, { session }
            );
        }
    }
}

class ProductService extends BaseService {
    findAll({ categoryId, brandId, fulfillment, ...query }) {
        const filters = {};
        if (categoryId) filters.categoryId = categoryId;
        if (brandId) filters.brandId = brandId;
        if (fulfillment) filters.fulfillment = fulfillment;
        return super.findAll({ ...query, customFilter: filters });
    }

    create(fields) {
        return Product.db.transaction(async session => {
            const product = new Product(fields);
            await adjustCounts(null, product, session);
            await product.save({ session });
            return this.success(product);
        });
    }

    updateById(id, fields) {
        return Product.db.transaction(async session => {
            const product = await Product.findOne({ _id: id, deletedAt: null }).session(session);
            if (!product) return this.success(null);
            const previous = { categoryId: product.categoryId, brandId: product.brandId };
            product.set(fields);
            await adjustCounts(previous, product, session);
            await product.save({ session });
            return this.success(product);
        });
    }

    setDeleted(id, deleted) {
        return Product.db.transaction(async session => {
            const product = await Product.findOneAndUpdate(
                { _id: id, deletedAt: deleted ? null : { $ne: null } },
                { $set: { deletedAt: deleted ? new Date() : null } }, { returnDocument: 'after', session }
            );
            if (!product) return this.success(null);
            if (!deleted && !product.categoryId) throw badRequest("A category is required to restore this product");
            await adjustCounts(deleted ? product : null, deleted ? null : product, session);
            return this.success(product);
        });
    }

    deleteById(id) { return this.setDeleted(id, true); }
    restoreById(id) { return this.setDeleted(id, false); }
}

export const productsService = new ProductService(Product, {
    searchFields: ["sku", "name", "description"],
    softDelete: true,
    defaultSort: "-_id"
});
