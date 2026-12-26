import { Product } from '../products/products.model.js';
import { associations } from './catalog.associations.js';

// Include hidden products; only soft deletion removes an assignment.
// Group in MongoDB rather than transferring the entire product collection.
export function groupAssignments(field, session) {
    return Product.aggregate([
        { $match: { deletedAt: null } },
        { $group: { _id: '$' + field, count: { $sum: 1 }, exampleProductId: { $first: '$_id' } } }
    ]).session(session);
}

export async function inspectCatalog(session) {
    const report = {
        categoriesChecked: 0, brandsChecked: 0, productsChecked: 0,
        mismatches: 0, details: [], orphans: []
    };
    for (const { entity, model, field } of associations) {
        const groups = await groupAssignments(field, session);
        const counts = new Map(groups.map(group => [String(group._id), group]));
        // Lean reads preserve missing counters rather than supplying model defaults.
        const rows = await model.find().select('deletedAt metrics.productCount').session(session).lean();
        if (entity === 'category') {
            report.categoriesChecked = rows.length;
            report.productsChecked = groups.reduce((total, group) => total + group.count, 0);
        } else {
            report.brandsChecked = rows.length;
            counts.delete('null'); // unbranded products are valid
        }

        for (const row of rows) {
            const id = String(row._id);
            const group = counts.get(id);
            const actualCount = group?.count ?? 0;
            const storedCount = row.metrics?.productCount ?? null;
            if (storedCount !== actualCount) {
                report.details.push({
                    entity, id, storedCount, actualCount,
                    difference: Number.isFinite(storedCount) ? actualCount - storedCount : null
                });
            }
            if (group && row.deletedAt) report.orphans.push({
                entity, id, reason: 'deleted', count: group.count, exampleProductId: group.exampleProductId
            });
            counts.delete(id);
        }
        for (const group of counts.values()) report.orphans.push({
            entity, id: group._id, reason: 'missing', count: group.count, exampleProductId: group.exampleProductId
        });
    }
    report.mismatches = report.details.length;
    report.valid = !report.mismatches && !report.orphans.length;
    return report;
}

export function checkCatalog() {
    return Product.db.transaction(inspectCatalog, { readConcern: { level: 'snapshot' } });
}
