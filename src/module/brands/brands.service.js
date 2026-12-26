import { brandFilterSchema } from "./brands.schema.js";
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
            { filter: { isFeatured: true } });
    }

    getVerified(query) {
        return this.findAll(query, [], { filter: { "status.isVerified": true } });
    }

    getByCountry(country, query) {
        return this.findAll({ ...query, country });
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

    search({ q, ...query } = {}) {
        const { search } = this.querySchema.parse({ search: q });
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

    incrementViews(id, options) {
        return this.updateAtomic(id, { $inc: { "metrics.totalViews": 1 } }, options);
    }
}

export const brandsService = new BrandsService();