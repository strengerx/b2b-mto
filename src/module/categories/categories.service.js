import { z } from "zod";
import { listQuery, booleanParam } from "../../shared/services/listQuery.js";
import { BaseService } from "../../shared/services/BaseService.js";
import Category from "./categories.model.js";
import { AppError } from "../../shared/errors/AppError.js";
import { MAX_CATEGORY_DEPTH } from "./categories.constants.js";

export default class CategoryService extends BaseService {
    constructor() {
        super(Category, {
            querySchema: listQuery(["name", "slug", "order", "level", "createdAt", "updatedAt"], {
                parentId: z.string().regex(/^[a-f0-9]{24}$/i).optional(),
                isFeatured: booleanParam.optional(),
                showInMenu: booleanParam.optional()
            }),
            searchFields: ["name", "description"],
            defaultSort: "order",
            softDelete: true
        });
    }

    /* ============================================================
        ANCESTOR BUILDING
    ============================================================ */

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

        const parent = await this.model.findById(newParentId).session(session);

        if (parent && parent.level >= MAX_CATEGORY_DEPTH) {
            throw new AppError(`Max depth ${MAX_CATEGORY_DEPTH} exceeded`, 400);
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

        const roots = await this.model.find({
            parentId: null,
            deletedAt: null,
            "status.isActive": true
        }).sort({ order: 1 });

        const tree = await Promise.all(
            roots.map(r => this.buildCategoryTree(r._id))
        );

        return this.success(tree);
    }

    async buildCategoryTree(id) {

        const category = await this.model.findOne({ _id: id, deletedAt: null })
            .select("_id name slug icon order");

        if (!category) return null;

        const children = await this.model.find({
            parentId: id,
            deletedAt: null,
            "status.isActive": true
        }).sort({ order: 1 });

        return {
            ...category.toObject(),
            children: await Promise.all(children.map(c => this.buildCategoryTree(c._id)))
        };
    }

    /* ============================================================
        BREADCRUMB
    ============================================================ */

    async getBreadcrumb(id) {
        const category = await this.model.findOne({ _id: id, deletedAt: null }).select("_id name slug ancestors");
        if (!category) throw new AppError("Category not found", 404);

        const breadcrumb = [
            ...category.ancestors,
            { _id: category._id, name: category.name, slug: category.slug }
        ];

        return this.success(breadcrumb);
    }

    /* ============================================================
        DESCENDANTS
    ============================================================ */

    async getAllDescendants(id) {
        const data = await this.model.find({ "ancestors._id": id, deletedAt: null });
        return this.success(data);
    }

    /* ============================================================
        PRODUCT COUNT
    ============================================================ */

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
        const data = await this.model.find({ parentId: null, deletedAt: null })
            .sort({ order: 1 });

        return this.success(data);
    }

    async getChildren(parentId) {
        const data = await this.model.find({ parentId, deletedAt: null })
            .sort({ order: 1 });
        return this.success(data);
    }
}

export const categoryService = new CategoryService();