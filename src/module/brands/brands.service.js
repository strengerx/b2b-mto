import { Product } from "../products/products.model.js";
import { conflict } from "../../shared/errors/httpErrors.js";
import { objectId } from "../../shared/middlewares/validate.js";
import { brandFilterSchema, popularityScore } from "./brands.schema.js";
import { BaseService } from "../../shared/services/BaseService.js";
import Brand from "./brands.model.js";

export default class BrandsService extends BaseService {

    constructor() {
        super(Brand, {
            querySchema: brandFilterSchema.query,
            searchFields: ["name", "description", "labels"],
            softDelete: true,
            defaultSort: "order",
            defaultFilter: { isActive: { $ne: false }, "status.isActive": true }
        });
    }

    /* =========================
        PUBLIC QUERIES
    ========================= */

    domainFilters({ country, isFeatured, isVerified, showInHomepage }) {
        const filter = {};
        if (country !== undefined) filter.country = country;
        if (isFeatured !== undefined) filter.isFeatured = isFeatured;
        if (isVerified !== undefined) filter["status.isVerified"] = isVerified;
        if (showInHomepage !== undefined) filter.showInHomepage = showInHomepage;
        return filter;
    }

    getFeatured(query) {
        return this.findAll(query, ["name", "slug", "logo", "description", "metrics"],
            { filter: { $and: [{ isFeatured: true }] } });
    }

    getVerified(query) {
        return this.findAll(query, [], { filter: { $and: [{ "status.isVerified": true }] } });
    }

    getByCountry(country, query) {
        return this.findAll(query, [], { filter: { $and: [{ country }] } });
    }

    getTopByProductCount(query) {
        return this.findAll(query, ["name", "slug", "logo", "metrics"],
            { sort: { "metrics.productCount": -1, _id: -1 } });
    }

    getTrending(query, daysBack = 7) {
        const dateFrom = new Date(Date.now() - daysBack * 86400000);
        return this.findAll(query, ["name", "slug", "logo", "updatedAt"], {
            filter: { updatedAt: { $gte: dateFrom } }, sort: { updatedAt: -1, _id: -1 }
        });
    }

    search({ q, search = q, ...query } = {}) {
        const filter = search ? { $text: { $search: search } } : { _id: null };
        return this.findAll(query, ["name", "slug", "logo", "description"], {
            filter,
            sort: search ? { score: { $meta: "textScore" }, _id: 1 } : undefined
        });
    }

    updateById(id, fields, options) {
        // Patch the status flag without replacing the verification subfield.
        const { status, ...patch } = fields;
        if (status) patch["status.isActive"] = status.isActive;
        return super.updateById(id, patch, options);
    }

    verify(id, options) {
        return this.updateById(id, { "status.isVerified": true }, options);
    }

    unverify(id, options) {
        return this.updateById(id, { "status.isVerified": false }, options);
    }

    incrementProductCount(id, value = 1, options) {
        return this.updateAtomic(id, { $inc: { "metrics.productCount": value } }, options);
    }

    async updatePopularityScore(id, score, { updatedBy, session = null } = {}) {
        const patch = { "metrics.popularityScore": popularityScore.parse(score) };
        if (updatedBy) patch.updatedBy = objectId.parse(String(updatedBy));
        const brand = await Brand.findOneAndUpdate(
            { _id: objectId.parse(String(id)), deletedAt: null, ...this.defaultFilter },
            { $set: patch }, { session, runValidators: true, returnDocument: "after" }
        );
        return this.success(brand);
    }

    async incrementViews(id, { session = null } = {}) {
        // Gate the increment and return the resulting document in one operation.
        // A view is not an edit and must not make an old brand trend.
        const eligible = { _id: id, deletedAt: null, ...this.defaultFilter };
        const brand = await Brand.findOneAndUpdate({
            ...eligible,
            $or: [
                { "metrics.totalViews": { $exists: false } },
                { "metrics.totalViews": { $gte: 0, $lt: Number.MAX_SAFE_INTEGER } }
            ]
        }, { $inc: { "metrics.totalViews": 1 } }, { session, timestamps: false, returnDocument: "after" });
        if (!brand && await Brand.exists(eligible).session(session)) throw conflict("Invalid brand view counter");
        return brand;
    }

    deleteById(id, options) {
        return this.inTransaction(options, async session => {
            // Product assignments update this same brand inside their transaction.
            // A concurrent assignment therefore conflicts and retries on fresh data.
            if (await Product.exists({ brandId: id, deletedAt: null }).session(session))
                throw conflict("Reassign products before deleting this brand");
            return super.deleteById(id, { session });
        });
    }
}

export const brandsService = new BrandsService();