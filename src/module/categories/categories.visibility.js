import Category from './categories.model.js';
import { MAX_CATEGORY_DEPTH } from './categories.constants.js';
import { notFound } from '../../shared/errors/httpErrors.js';

export const activeCatalogRecord = {
    deletedAt: null, isActive: { $ne: false }, 'status.isActive': true
};

// Follow actual parent links. A stale ancestors array must never make a
// detached, archived or cyclic branch publicly reachable.
export async function visibleCategories(session = null, fields = '') {
    const rows = await Category.find(activeCatalogRecord)
        .select('_id parentId ' + fields).sort({ order: 1, _id: 1 }).session(session).lean();
    const children = new Map();
    for (const row of rows) {
        const parent = String(row.parentId ?? '');
        if (!children.has(parent)) children.set(parent, []);
        children.get(parent).push(row);
    }
    const visible = new Map();
    function visit(parent, level) {
        if (level > MAX_CATEGORY_DEPTH) return [];
        return (children.get(parent) ?? []).map(row => {
            const key = String(row._id);
            visible.set(key, row);
            row.children = visit(key, level + 1);
            return row;
        });
    }
    const roots = visit('', 0);
    function get(id) {
        const row = visible.get(String(id).toLowerCase());
        if (!row) throw notFound('Category not found');
        return row;
    }
    return { roots, get, ids: [...visible.keys()] };
}
