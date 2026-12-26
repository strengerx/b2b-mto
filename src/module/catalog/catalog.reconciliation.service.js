import { Product } from '../products/products.model.js';
import { associations } from './catalog.associations.js';
import { inspectCatalog } from './catalog.integrity.service.js';

// Every assignment transition writes the affected category/brand. A newer
// counter write conflicts with this snapshot and retries the entire inspection.
export function reconcile({ execute = false } = {}) {
    return Product.db.transaction(async session => {
        const report = await inspectCatalog(session);
        if (execute !== true || !report.mismatches) return { repaired: 0, report };

        for (const { model, entity } of associations) {
            const writes = report.details.filter(change => change.entity === entity).map(change => ({
                updateOne: {
                    filter: { _id: change.id },
                    update: { $set: { 'metrics.productCount': change.actualCount } },
                    timestamps: false
                }
            }));
            if (!writes.length) continue;
            const result = await model.bulkWrite(writes, { session, timestamps: false });
            if (result.matchedCount !== writes.length) throw new Error('Incomplete catalog repair');
        }
        const verified = await inspectCatalog(session);
        if (verified.mismatches) throw new Error('Catalog verification failed');
        return { repaired: report.mismatches, changes: report.details, report: verified };
    }, { readConcern: { level: 'snapshot' } });
}
