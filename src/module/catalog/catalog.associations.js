import Category from '../categories/categories.model.js';
import Brand from '../brands/brands.model.js';
import { Product } from '../products/products.model.js';
import { activeCatalogRecord } from '../categories/categories.visibility.js';
import { MAX_CATEGORY_DEPTH } from '../categories/categories.constants.js';
import AppError from '../../shared/errors/AppError.js';

export const associations = [
    { entity: 'category', field: 'categoryId', model: Category },
    { entity: 'brand', field: 'brandId', model: Brand }
];

function unavailable(field) {
    throw new AppError('Missing or inactive product association: ' + field, 400, null,
        { code: 'PRODUCT_ASSOCIATION_UNAVAILABLE' });
}

// Validate the resulting product, including unchanged references. Walk only
// the bounded path to the root, not every category in the catalog.
export async function validateAssociations(product, session) {
    let id = product.categoryId;
    if (!id) unavailable('categoryId');
    for (let level = 0; id; level++) {
        if (level > MAX_CATEGORY_DEPTH) unavailable('categoryId');
        const category = await Category.findOne({ _id: id, ...activeCatalogRecord })
            .select('parentId').session(session).lean();
        if (!category) unavailable('categoryId');
        id = category.parentId;
    }
    if (product.brandId && !await Brand.exists({ _id: product.brandId, ...activeCatalogRecord }).session(session))
        unavailable('brandId');
}

// Called after persisting the product in the same transaction. Both deletion
// guards and reconciliation write these same documents, so stale writes retry.
export async function adjustCounts(previous, current, session) {
    for (const { field, model } of associations) {
        const from = previous?.[field];
        const to = current?.[field];
        if (String(from) === String(to)) continue;
        for (const [id, delta] of [[from, -1], [to, 1]]) {
            if (!id) continue;
            const target = { _id: id, ...(delta > 0 && activeCatalogRecord) };
            const result = await model.updateOne({
                ...target,
                'metrics.productCount': { $gte: delta > 0 ? 0 : 1, $lte: Number.MAX_SAFE_INTEGER - Math.max(delta, 0), $mod: [1, 0] }
            }, { $inc: { 'metrics.productCount': delta } }, { session });
            if (result.matchedCount) continue;

            // Legacy missing or invalid counters must not silently underflow.
            // Recount just this indexed reference, including the pending write.
            const count = await Product.countDocuments({ [field]: id, deletedAt: null }).session(session);
            const fixed = await model.updateOne(target, { $set: { 'metrics.productCount': count } },
                { session, runValidators: true });
            // Removing an orphan is allowed; assigning one never is.
            if (!fixed.matchedCount && delta > 0) unavailable(field);
        }
    }
}
