import { z } from 'zod';

export const booleanParam = z.union([z.boolean(), z.enum(['true', 'false'])])
    .transform(value => value === true || value === 'true');
const integer = max => z.union([z.number(), z.string().regex(/^[1-9]\d*$/)])
    .pipe(z.coerce.number().int().positive().max(max));

export function listQuery(fields, filters = {}) {
    return z.strictObject({
        page: integer(1000000).default(1),
        limit: integer(100).default(20),
        search: z.string().trim().max(150).optional(),
        sortBy: z.enum(fields).optional(),
        sortOrder: z.enum(['asc', 'desc']).optional(),
        // Keep the original signed sort syntax for existing clients.
        sort: z.enum(fields.flatMap(field => [field, '-' + field])).optional(),
        includeDeleted: booleanParam.default(false),
        ...filters
    }).refine(q => !q.sort || (!q.sortBy && !q.sortOrder), {
        message: 'Use sort or sortBy/sortOrder, not both', path: ['sort']
    });
}

export function sortFields({ sort, sortBy, sortOrder }, fallback) {
    const key = sort || fallback;
    const field = sortBy ?? key.replace(/^-/, '');
    const descending = sortOrder ? sortOrder === 'desc' : Boolean(sortBy) || key.startsWith('-');
    const direction = descending ? -1 : 1;
    return { [field]: direction, _id: direction };
}
