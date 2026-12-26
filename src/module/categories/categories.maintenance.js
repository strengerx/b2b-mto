import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import Category from './categories.model.js';
import { Product } from '../products/products.model.js';
import { MAX_CATEGORY_DEPTH } from './categories.constants.js';
import { active, crumb, hierarchy, key, lockHierarchy } from './categories.hierarchy.js';
import { conflict, notFound } from '../../shared/errors/httpErrors.js';

// Use raw BSON documents so Mongoose defaults cannot hide missing fields.
export async function inspect(session) {
    const rows = await Category.collection.find({}, { session }).toArray();
    const graph = hierarchy(rows);
    const grouped = await Product.aggregate([
        { $match: { deletedAt: null } },
        { $group: { _id: '$categoryId', count: { $sum: 1 } } }
    ]).session(session);
    const counts = new Map(grouped.map(row => [key(row._id), row.count]));
    const details = [];
    const changes = [];

    for (const row of rows) {
        if (row.deletedAt) continue;
        const categoryId = key(row._id);
        const flag = (code, expected, actual) => details.push({ categoryId, code, expected, actual });
        const { parents, error } = graph.trace(row.parentId, row._id);
        const expectedCount = counts.get(categoryId) ?? 0;
        const fields = {};
        if (row.metrics?.productCount !== expectedCount) {
            flag('PRODUCT_COUNT', expectedCount, row.metrics?.productCount);
            fields['metrics.productCount'] = expectedCount;
        }
        if (error) {
            flag(error);
            continue;
        }
        const expected = parents.map(crumb);
        const stored = Array.isArray(row.ancestors) ? row.ancestors : [];
        const ids = stored.map(a => key(a?._id));
        const wanted = expected.map(a => key(a._id));
        if (new Set(ids).size !== ids.length) flag('DUPLICATE_ANCESTOR');
        if (!Array.isArray(row.ancestors) || !isDeepStrictEqual(ids, wanted)) {
            const reordered = isDeepStrictEqual([...ids].sort(), [...wanted].sort());
            flag(reordered ? 'ANCESTOR_ORDER' : 'ANCESTOR_MISMATCH', wanted, ids);
            fields.ancestors = expected;
        }
        for (const item of stored) {
            const parent = graph.byId.get(key(item?._id));
            if (!parent) continue;
            if (parent.name !== item.name) {
                flag('STALE_NAME', parent.name, item.name);
                fields.ancestors = expected;
            }
            if (parent.slug !== item.slug) {
                flag('STALE_SLUG', parent.slug, item.slug);
                fields.ancestors = expected;
            }
        }
        if (row.level !== expected.length) {
            flag('INVALID_LEVEL', expected.length, row.level);
            fields.level = expected.length;
        }
        if (expected.length > MAX_CATEGORY_DEPTH) {
            flag('EXCESSIVE_DEPTH', MAX_CATEGORY_DEPTH, expected.length);
            continue;
        }
        if (active(row) && parents.some(parent => !active(parent))) {
            flag('INACTIVE_PARENT');
            continue;
        }
        if (Object.keys(fields).length) changes.push({ categoryId, fields });
    }
    for (const [categoryId, count] of counts) {
        const category = graph.byId.get(categoryId);
        if (!category || category.deletedAt) details.push({ categoryId, code: 'UNAVAILABLE_CATEGORY', count });
    }
    const report = {
        checked: rows.filter(row => !row.deletedAt).length,
        issues: details.length, valid: !details.length, details
    };
    return { report, changes, graph, counts };
}

const backups = () => Category.db.collection('category_repair_backups');

export function repair({ execute = false } = {}) {
    return Category.db.transaction(async session => {
        const { report, changes, graph, counts } = await inspect(session);
        if (execute !== true || !changes.length) return { report, changes };
        // A hierarchy write since inspection produces a write conflict and
        // retries the entire transaction, including the inspection.
        const { revision } = await lockHierarchy(session);
        const backupId = randomUUID();
        const originals = changes.map(change => graph.byId.get(change.categoryId));
        await Category.collection.bulkWrite(changes.map(({ fields }, index) => ({
            updateOne: { filter: { _id: originals[index]._id }, update: { $set: fields } }
        })), { session });
        const after = await inspect(session);
        await backups().insertMany(originals.map(before => ({
            backupId, revision, size: originals.length, before, after: after.graph.byId.get(key(before._id)),
            productCount: counts.get(key(before._id)) ?? 0
        })), { session });
        return { backupId, changes, report: after.report };
    });
}

export function rollback(backupId) {
    if (typeof backupId !== 'string' || !backupId) throw notFound('Backup ID required');
    return Category.db.transaction(async session => {
        const { revision } = await lockHierarchy(session);
        const records = await backups().find({ backupId }, { session }).toArray();
        if (!records.length) throw notFound('Backup not found');
        const { graph, counts } = await inspect(session);
        for (const record of records) {
            const id = key(record.before._id);
            if (records.length !== record.size || revision !== record.revision + 1 || !isDeepStrictEqual(graph.byId.get(id), record.after)
                || (counts.get(id) ?? 0) !== record.productCount)
                throw conflict('Catalog changed since repair; refusing to overwrite newer data');
        }
        await Category.collection.bulkWrite(records.map(({ before }) => ({
            replaceOne: { filter: { _id: before._id }, replacement: before }
        })), { session });
        return { backupId, restored: records.length, report: (await inspect(session)).report };
    });
}
