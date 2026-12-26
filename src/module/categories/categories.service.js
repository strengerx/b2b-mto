import { activeCatalogRecord, visibleCategories } from "./categories.visibility.js";
import { CATEGORY_FIELDS, MAX_CATEGORY_DEPTH } from "./categories.constants.js";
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

    async buildAncestorPath(parentId, { session = null } = {}) {
        if (!parentId) return [];

        const parent = await this.model.findOne({
            _id: parentId,
            deletedAt: null
        }).select("_id slug name ancestors level").session(session);

        if (!parent) throw new AppError("Parent category does not exist", 400);

        if (parent.level >= MAX_CATEGORY_DEPTH || parent.ancestors.length >= MAX_CATEGORY_DEPTH)
            throw new AppError(`Max depth ${MAX_CATEGORY_DEPTH} exceeded`, 400);

        return [...parent.ancestors,
        {
            _id: parent._id,
            slug: parent.slug,
            name: parent.name
        }];
    }

    async validateNoCircularReference(id, newParentId, { session = null } = {}) {
        if (!newParentId) return;
        if (id.toString() === newParentId.toString())
            throw new AppError("Category cannot be its own parent", 400);

        const descendants = await this.model.find({ "ancestors._id": id, deletedAt: null }).session(session);

        if (descendants.some(d => d._id.toString() === newParentId.toString())) {
            throw new AppError("Circular reference detected", 400);
        }

    }


    /* ============================================================
        CREATE ✅
    ============================================================ */

    async create(data, options = {}) {
        const ancestors = await this.buildAncestorPath(data.parentId, options);
        const level = ancestors.length;
        return super.create({ ...data, ancestors, level }, options);
    }

    /* ============================================================
        UPDATE ✅
    ============================================================ */

    async updateById(id, data, options = {}) {
        if (data.parentId !== undefined) {
            await this.validateNoCircularReference(id, data.parentId, options);
            const ancestors = await this.buildAncestorPath(data.parentId, options);
            data = { ...data, ancestors, level: ancestors.length };
        }

        return super.updateById(id, data, options);
    }

    /* ============================================================
        TREE
    ============================================================ */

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
        return this.success(await this.updateAtomic(id, { "metrics.productCount": count }, options));
    }

    async incrementProductCount(id, amount = 1, options) {
        return this.success(await this.updateAtomic(id, { $inc: { "metrics.productCount": amount } }, options));
    }

    decrementProductCount(id, amount = 1, options) {
        return this.incrementProductCount(id, -amount, options);
    }

    /* ============================================================
        DELETE CASCADE
    ============================================================ */

    async deleteWithCascade(id, strategy = "moveUp", options) {
        if (!["moveUp", "archive"].includes(strategy)) {
            throw new AppError("Invalid cascade strategy", 400);
        }

        return this.inTransaction(options, async session => {
            const category = await this.transition(id, true, { session });
            if (!category) throw new AppError("Category not found", 404);

            if (strategy === "archive") {
                await this.model.updateMany(
                    { parentId: category._id, deletedAt: null }, { "status.isActive": false }, { session, runValidators: true }
                );
            } else {
                // Follow parent links rather than relying on potentially stale ancestor lists.
                let parents = new Map([[String(category._id), category.ancestors.toObject()]]);
                const visited = new Set([String(category._id)]);
                while (parents.size) {
                    const children = await this.model.find({ deletedAt: null, parentId: { $in: [...parents.keys()] } })
                        .select("_id parentId name slug").session(session).lean();
                    const next = new Map();
                    const updates = children.map(child => {
                        const key = String(child._id);
                        if (visited.has(key)) throw new AppError("Circular category hierarchy", 409);
                        visited.add(key);
                        const ancestors = parents.get(String(child.parentId));
                        if (ancestors.length > MAX_CATEGORY_DEPTH) throw new AppError("Category too deep", 422);
                        const fields = { ancestors, level: ancestors.length };
                        if (child.parentId.equals(category._id)) fields.parentId = category.parentId;
                        next.set(key, [...ancestors, { _id: child._id, name: child.name, slug: child.slug }]);
                        return { updateOne: { filter: { _id: child._id, deletedAt: null }, update: { $set: fields } } };
                    });
                    if (updates.length) await this.model.bulkWrite(updates, { session });
                    parents = next;
                }
            }
            return this.success(category);
        });
    }

    /* ============================================================
        ROOT / CHILDREN
    ============================================================ */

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