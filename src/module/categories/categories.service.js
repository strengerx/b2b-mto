import { hierarchy, key, active, descendantWrites, lockHierarchy } from "./categories.hierarchy.js";
import { inspect, repair, rollback } from "./categories.maintenance.js";
import { Product } from "../products/products.model.js";
import { conflict, notFound } from "../../shared/errors/httpErrors.js";
import { activeCatalogRecord, visibleCategories } from "./categories.visibility.js";
import { CATEGORY_FIELDS } from "./categories.constants.js";
import { listCategories } from "./categories.schema.js";
import { BaseService } from "../../shared/services/BaseService.js";
import Category from "./categories.model.js";
import { AppError } from "../../shared/errors/AppError.js";

export default class CategoryService extends BaseService {
    constructor() {
        super(Category, {
            querySchema: listCategories.query,
            searchFields: ["name", "description"],
            defaultSort: "order",
            softDelete: true
        });
    }

    /* ============================================================
        ANCESTOR BUILDING
    ============================================================ */

    async visibilityFilter(session) {
        const { ids } = await visibleCategories(session);
        return { ...activeCatalogRecord, _id: { $in: ids } };
    }

    domainFilters({ parentId, isFeatured, showInMenu }) {
        const filters = {};
        if (parentId) filters.parentId = parentId;
        if (isFeatured !== undefined) filters.isFeatured = isFeatured;
        if (showInMenu !== undefined) filters.showInMenu = showInMenu;
        return filters;
    }

    async writeHierarchy(options, work) {
        return this.inTransaction(options, async session => {
            await lockHierarchy(session);
            const rows = await Category.find().select("parentId name slug deletedAt status isActive").session(session).lean();
            return work(session, hierarchy(rows));
        });
    }

    async create(data, options) {
        if (Object.keys(data).some(field => !CATEGORY_FIELDS.create.includes(field)))
            throw new AppError("Unsupported category field", 422);
        return this.inTransaction(options, async session => {
            await lockHierarchy(session);
            // The document hook derives ancestry with a bounded parent walk.
            return super.create(data, { session });
        });
    }

    async updateById(id, data, options) {
        if (Object.keys(data).some(field => !CATEGORY_FIELDS.update.includes(field)))
            throw new AppError("Unsupported category field", 422);
        if (!["parentId", "name", "slug", "status"].some(field => field in data))
            return super.updateById(id, data, options);
        return this.writeHierarchy(options, async (session, graph) => {
            const row = graph.byId.get(key(id));
            if (!row || row.deletedAt) return this.success(null);
            const updated = { ...row, ...data };
            if (data.name !== undefined) updated.name = data.name.trim();
            if (data.slug !== undefined) updated.slug = data.slug.toLowerCase();
            const nodes = graph.subtree(updated);
            const ancestors = graph.path(updated.parentId, id, active(updated) || data.parentId != null);
            if (!active(updated) && nodes.slice(1).some(active))
                throw conflict("Deactivate active descendants first");
            const writes = descendantWrites(nodes, ancestors);
            const result = await super.updateById(id, { ...data, ancestors, level: ancestors.length }, { session });
            if (writes.length) await Category.bulkWrite(writes, { session });
            return result;
        });
    }

    checkIntegrity() {
        return this.inTransaction({}, async session => (await inspect(session)).report);
    }

    repair(options) { return repair(options); }
    rollbackRepair(backupId) { return rollback(backupId); }

    async getFullTree() {
        const { roots } = await visibleCategories(null, "name slug icon order");
        return this.success(roots);
    }

    async buildCategoryTree(id) {
        const { get } = await visibleCategories(null, "name slug icon order");
        return get(id);
    }

    async getBreadcrumb(id) {
        const { get } = await visibleCategories(null, "name slug");
        const path = [];
        let current = get(id);
        while (current) {
            const { _id, name, slug, parentId } = current;
            path.unshift({ _id, name, slug });
            current = parentId ? get(parentId) : null;
        }
        return this.success(path);
    }

    async getAllDescendants(id) {
        const { get } = await visibleCategories(null, CATEGORY_FIELDS.public.join(" "));
        const collect = node => node.children.flatMap(child => [child, ...collect(child)]);
        return this.success(collect(get(id)));
    }

    async syncProductCount(id, count, options) {
        if (!Number.isSafeInteger(count) || count < 0) throw new AppError("Invalid product count", 422);
        return this.success(await this.updateAtomic(id, { "metrics.productCount": count }, options));
    }

    async incrementProductCount(id, amount = 1, options) {
        return this.success(await this.updateAtomic(id, { $inc: { "metrics.productCount": amount } }, options));
    }

    async decrementProductCount(id, amount = 1, options) {
        if (!Number.isSafeInteger(amount) || amount < 0) throw new AppError("Invalid decrement", 422);
        return this.incrementProductCount(id, -amount, options);
    }

    /* ============================================================
        DELETE CASCADE
    ============================================================ */

    deleteById(id, options) {
        return this.deleteWithCascade(id, undefined, options);
    }

    async deleteWithCascade(id, strategy, options) {
        if (strategy !== undefined && !["moveUp", "archive"].includes(strategy))
            throw new AppError("Invalid cascade strategy", 400);

        return this.writeHierarchy(options, async (session, graph) => {
            const row = graph.byId.get(key(id));
            if (!row) throw notFound("Category not found");
            if (row.deletedAt) throw conflict("Record already deleted");
            const nodes = graph.subtree(row);
            if (nodes.length > 1 && !strategy) throw conflict("Choose moveUp or archive for child categories");
            const assigned = await Product.exists({
                categoryId: { $in: nodes.map(node => node._id) }, deletedAt: null
            }).session(session);
            if (assigned) throw conflict("Reassign products before deleting this category");
            const path = graph.path(row.parentId, id, strategy === "moveUp" && nodes.slice(1).some(active));
            const writes = descendantWrites(nodes, path, strategy);
            const category = await this.transition(id, true, { session });
            if (writes.length) await Category.bulkWrite(writes, { session });
            return this.success(category);
        });
    }

    async getRootCategories() {
        const { roots } = await visibleCategories(null, CATEGORY_FIELDS.public.join(" "));
        return this.success(roots);
    }

    async getChildren(parentId) {
        const { get } = await visibleCategories(null, CATEGORY_FIELDS.public.join(" "));
        return this.success(get(parentId).children);
    }
}

export const categoryService = new CategoryService();