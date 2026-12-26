import { MAX_CATEGORY_DEPTH } from './categories.constants.js';
import { badRequest, conflict } from '../../shared/errors/httpErrors.js';
import Category from './categories.model.js';

export const key = id => String(id).toLowerCase();
export const active = row => row.isActive !== false && row.status?.isActive === true;
export const crumb = ({ _id, name, slug }) => ({ _id, name, slug });

// First write in every hierarchy transaction. Concurrent snapshots must
// conflict here and retry before deciding which nodes belong to a subtree.
export async function lockHierarchy(session) {
    const revisions = Category.db.collection('category_revisions');
    return revisions.findOneAndUpdate({ _id: 'hierarchy' }, { $inc: { revision: 1 } },
        { session, upsert: true, returnDocument: 'after', includeResultMetadata: false });
}

export function hierarchy(rows) {
    const byId = new Map(rows.map(row => [key(row._id), row]));
    const children = new Map();
    for (const row of rows) {
        if (row.deletedAt || !row.parentId) continue;
        const parent = key(row.parentId);
        if (!children.has(parent)) children.set(parent, []);
        children.get(parent).push(row);
    }

    // Follow actual edges, never cached levels or breadcrumb references.
    function trace(parentId, self) {
        const seen = new Set(self ? [key(self)] : []);
        const parents = [];
        while (parentId) {
            const id = key(parentId);
            if (seen.has(id)) return { error: 'CYCLE' };
            seen.add(id);
            const row = byId.get(id);
            if (!row) return { error: 'MISSING_PARENT' };
            if (row.deletedAt) return { error: 'DELETED_PARENT' };
            parents.push(row);
            parentId = row.parentId;
        }
        return { parents: parents.reverse() };
    }

    function path(parentId, self, requireActive = true) {
        const { parents, error } = trace(parentId, self);
        if (error) throw badRequest('Invalid category hierarchy: ' + error);
        if (requireActive && parents.some(row => !active(row))) throw badRequest('Inactive parent category');
        if (parents.length > MAX_CATEGORY_DEPTH) throw badRequest('Category too deep');
        return parents.map(crumb);
    }

    function subtree(root) {
        const nodes = [root];
        const seen = new Set();
        for (const node of nodes) {
            const id = key(node._id);
            if (seen.has(id)) throw conflict('Circular category hierarchy');
            seen.add(id);
            for (const child of children.get(id) ?? []) nodes.push(child);
        }
        return nodes;
    }
    return { byId, trace, path, subtree };
}

// Breadth-first order guarantees the new parent path is known before its
// children. Build and validate the entire plan before issuing the first write.
export function descendantWrites(nodes, rootPath, deletion) {
    const [root, ...descendants] = nodes;
    const paths = new Map([[key(root._id), deletion ? rootPath : [...rootPath, crumb(root)]]]);
    return descendants.map(row => {
        const ancestors = paths.get(key(row.parentId));
        if (ancestors.length > MAX_CATEGORY_DEPTH) throw badRequest('Subtree exceeds maximum depth');
        const fields = { ancestors, level: ancestors.length };
        if (deletion && key(row.parentId) === key(root._id)) fields.parentId = root.parentId ?? null;
        if (deletion === 'archive') fields['status.isActive'] = false;
        paths.set(key(row._id), [...ancestors, crumb(row)]);
        return { updateOne: { filter: { _id: row._id, deletedAt: null }, update: { $set: fields } } };
    });
}
