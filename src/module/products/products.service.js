import { Types } from "mongoose";
import { visibleCategories, activeCatalogRecord } from "../categories/categories.visibility.js";
import { createProduct, updateProduct, listProducts, restoreProduct } from "./products.schema.js";
import { BaseService } from "../../shared/services/BaseService.js";
import { conflict } from "../../shared/errors/httpErrors.js";
import { adjustCounts, validateAssociations } from "../catalog/catalog.associations.js";
import Brand from "../brands/brands.model.js";
import { Product } from "./products.model.js";

// Internal callers may pass persisted ObjectIds rather than HTTP strings.
function parseFields(schema, fields) {
    if (!fields) return schema.parse(fields);
    const input = { ...fields };
    for (const field of ["categoryId", "brandId"]) {
        if (input[field] instanceof Types.ObjectId) input[field] = String(input[field]);
    }
    return schema.parse(input);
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
            const product = new Product(parseFields(createProduct.body, fields));
            await validateAssociations(product, session);
            await product.save({ session });
            await adjustCounts(null, product, session);
            return this.success(product);
        });
    }

    updateById(id, fields, options) {
        return this.inTransaction(options, async session => {
            const product = await Product.findOne({ _id: id, deletedAt: null }).session(session);
            if (!product) return this.success(null);
            const previous = { categoryId: product.categoryId, brandId: product.brandId };
            product.set(parseFields(updateProduct.body, fields));
            await validateAssociations(product, session);
            await product.save({ session });
            await adjustCounts(previous, product, session);
            return this.success(product);
        });
    }

    deleteById(id, options) {
        return this.inTransaction(options, async session => {
            const product = await this.transition(id, true, { session });
            if (product) await adjustCounts(product, null, session);
            return this.success(product);
        });
    }

    restoreById(id, options = {}) {
        return this.inTransaction(options, async session => {
            const product = await Product.findById(id).session(session);
            if (!product) return this.success(null);
            if (!product.deletedAt) throw conflict("Record already active");
            const replacements = parseFields(restoreProduct.body, options.associations);
            if (replacements) product.set(replacements);
            await validateAssociations(product, session);
            // Keep the state predicate on the save as well as the snapshot read.
            product.$where = { deletedAt: { $ne: null } };
            product.deletedAt = null;
            await product.save({ session });
            await adjustCounts(null, product, session);
            return this.success(product);
        });
    }
}

export const productsService = new ProductService(Product, {
    querySchema: listProducts.query,
    searchFields: ["sku", "name", "description"],
    softDelete: true,
    defaultSort: "-_id"
});
