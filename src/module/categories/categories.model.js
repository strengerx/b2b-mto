import { createModel } from "../../shared/db/baseModel.js";
import { softDeletePlugin } from "../../shared/db/plugins/softDelete.plugin.js";
import { Schema } from "mongoose";
import { MAX_CATEGORY_DEPTH } from "./categories.constants.js";
import { badRequest } from "../../shared/errors/httpErrors.js";

// Bounded fallback for document saves and single-record query writes.
// Walk real links so a stale cached level cannot override a valid path.
async function parentPath(model, id, parentId, session) {
    const seen = new Set([String(id).toLowerCase()]);
    const ancestors = [];
    while (parentId) {
        const key = String(parentId).toLowerCase();
        if (seen.has(key)) throw badRequest("Circular category relationship");
        seen.add(key);
        if (ancestors.length >= MAX_CATEGORY_DEPTH) throw badRequest("Category too deep");
        const parent = await model.findOne({
            _id: parentId, deletedAt: null, isActive: { $ne: false }, "status.isActive": true
        }).select("parentId name slug").session(session).lean();
        if (!parent) throw badRequest("Missing or inactive category parent");
        const { _id, name, slug } = parent;
        ancestors.unshift({ _id, name, slug });
        parentId = parent.parentId;
    }
    return ancestors;
}

const categorySchema = {
    // 🏷️ Basic Info
    name: { type: String, required: true, trim: true },
    slug: { type: String, unique: true, required: true, index: true, lowercase: true },
    description: { type: String, trim: true },

    // 🏷️ Simple Labels / Tags
    labels: {
        type: [String],
        default: []
    },

    // 🌳 Tree Structure
    parentId: {
        type: Schema.Types.ObjectId,
        ref: "Category",
        default: null,
        index: true,
        validate: {
            validator: async function (value) {
                if (!value) return true;
                if (this._id && value.equals(this._id)) return false; // Prevent self-reference
                const session = this.getOptions?.().session ?? this.$session?.() ?? null;
                const parent = await Category.exists({ _id: value, deletedAt: null }).session(session);
                return !!parent;
            },
            message: "Parent category does not exist or has been deleted"
        }
    },

    ancestors: [
        {
            _id: { type: Schema.Types.ObjectId, ref: "Category" },
            slug: String,
            name: String
        }
    ],

    level: {
        type: Number,
        default: 0,
        min: 0,
        max: MAX_CATEGORY_DEPTH,
        index: true
    },

    // 🎨 UI & Display
    icon: String,
    image: String,
    order: { type: Number, default: 0 },

    isFeatured: { type: Boolean, default: false, index: true },
    showInMenu: { type: Boolean, default: true, index: true },

    // 🔍 SEO
    seo: {
        title: String,
        description: String,
        keywords: {
            type: [String],
            default: []
        }
    },

    // 📊 Analytics
    metrics: {
        productCount: { type: Number, default: 0, min: 0 }
    },

    // ✅ Status
    status: {
        isActive: { type: Boolean, default: true, index: true }
    }
};

const Category = createModel({
    name: "Category",
    schemaDefinition: categorySchema,
    plugins: [softDeletePlugin],
    setup(schema) {
        // Compound indexes for tree queries
        schema.index({ parentId: 1, order: 1 });
        schema.index({ name: 1, parentId: 1 }, { unique: true });

        schema.pre("validate", async function () {
            if (!this.isNew && !this.isModified("parentId")) return;
            this.ancestors = await parentPath(this.constructor, this._id, this.parentId, this.$session());
            this.level = this.ancestors.length;
        });

        schema.pre("findOneAndUpdate", async function () {
            const update = this.getUpdate();
            const fields = update?.$set && "parentId" in update.$set ? update.$set : update;
            if (!fields || !("parentId" in fields)) return;
            const session = this.getOptions().session ?? null;
            const id = this.getFilter()._id ??
                (await this.model.findOne(this.getFilter()).select("_id").session(session))?._id;
            if (!id) return;
            fields.ancestors = await parentPath(this.model, id, fields.parentId, session);
            fields.level = fields.ancestors.length;
        });
    }
});

export default Category;
