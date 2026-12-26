import { visibleCategories, activeCatalogRecord } from "../categories/categories.visibility.js";
import { listProducts } from "./products.schema.js";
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
                {
                    _id: to, ...activeCatalogRecord,
                    $or: [
                        { "metrics.productCount": { $exists: false } },
                        { "metrics.productCount": { $gte: 0, $lt: Number.MAX_SAFE_INTEGER } }
                    ]
                },
                { $inc: { "metrics.productCount": 1 } }, { session, runValidators: true }
            );
            if (!result.matchedCount) throw badRequest("Unknown or inactive " + field);
        }
        if (from) {
            await model.updateOne(
                { _id: from, deletedAt: null, "metrics.productCount": { $gte: 1 } },
                { $inc: { "metrics.productCount": -1 } }, { session, runValidators: true }
            );
        }
    }
}

class ProductService extends BaseService {
    async visibilityFilter(session) {
        const categories = await visibleCategories(session);
        const brands = await Brand.distinct("_id", activeCatalogRecord).session(session);
        return {
            isActive: true,
            categoryId: { $in: categories.ids },
            brandId: { $in: [null, ...brands] }
        };
    }

    domainFilters({ categoryId, brandId, fulfillment }) {
        const filters = {};
        if (categoryId) filters.categoryId = categoryId;
        if (brandId) filters.brandId = brandId;
        if (fulfillment) filters.fulfillment = fulfillment;
        return filters;
    }

    create(fields, options) {
        return this.inTransaction(options, async session => {
            const product = new Product(fields);
            await adjustCounts(null, product, session);
            await product.save({ session });
            return this.success(product);
        });
    }

    updateById(id, fields, options) {
        return this.inTransaction(options, async session => {
            const product = await Product.findOne({ _id: id, deletedAt: null }).session(session);
            if (!product) return this.success(null);
            const previous = { categoryId: product.categoryId, brandId: product.brandId };
            product.set(fields);
            await adjustCounts(previous, product, session);
            await product.save({ session });
            return this.success(product);
        });
    }

    setDeleted(id, deleted, options) {
        return this.inTransaction(options, async session => {
            const product = await this.transition(id, deleted, { session });
            if (!product) return this.success(null);
            if (!deleted && !product.categoryId) throw badRequest("A category is required to restore this product");
            await adjustCounts(deleted ? product : null, deleted ? null : product, session);
            return this.success(product);
        });
    }

    deleteById(id, options) { return this.setDeleted(id, true, options); }
    restoreById(id, options) { return this.setDeleted(id, false, options); }
}

export const productsService = new ProductService(Product, {
    querySchema: listProducts.query,
    searchFields: ["sku", "name", "description"],
    softDelete: true,
    defaultSort: "-_id"
});
