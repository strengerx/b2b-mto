const text = { type: 'string' };
const integer = { type: 'integer' };
const flag = { type: 'boolean' };
const nil = { type: 'null' };
const object = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, required });
const list = items => ({ type: 'array', items });
const id = '6b2f6e01b181d23028277f5b';
const brandId = '6b2f6e01b181d23028277f5d';
const fields = { _id: text, name: text };
const category = object({ ...fields, slug: text, parentId: { type: ['string', 'null'] }, order: integer,
    children: list({ $ref: '#/components/schemas/Category' }) }, ['_id', 'name']);
export const schemas = {
    Category: category,
    Brand: object({ ...fields, slug: text, status: object({ isActive: flag, isVerified: flag }, []),
        metrics: object({ totalViews: integer, productCount: integer, popularityScore: { type: 'number' } }, []) }, ['_id', 'name']),
    Product: object({ ...fields, sku: text, categoryId: text, brandId: { type: ['string', 'null'] },
        fulfillment: text, unit: text, price: { anyOf: [nil, object({ currency: text, amountMinor: integer })] } },
    ['_id', 'name', 'sku', 'categoryId']),
    User: object({ ...fields, role: text, email: text, isActive: flag, emailVerified: flag }, ['_id', 'name', 'role', 'email'])
};
const examples = {
    User: { _id: id, name: 'Member', email: 'member@example.test', role: 'CLIENT', isActive: true, emailVerified: false },
    Category: { _id: id, name: 'tools', slug: 'tools', parentId: null, order: 0 },
    Product: { _id: '6b2f6e01b181d23028277f5e', name: 'Hammer SMALL', sku: 'SMALL', categoryId: id, brandId,
        fulfillment: 'made_to_order', unit: 'piece', price: null },
    Brand: { _id: brandId, name: 'factory', slug: 'factory', country: 'IN', isFeatured: true,
        status: { isActive: true, isVerified: true }, metrics: { totalViews: 1, productCount: 2, popularityScore: 42 } }
};
const meta = { requestId: '4d95dc6c-9adc-48f6-9dea-8526613f321f', timestamp: '2026-01-01T00:00:00.000Z' };
const metadata = { requestId: text, timestamp: { type: 'string', format: 'date-time' } };
const pagination = { page: integer, limit: integer, total: integer, pages: integer, totalPages: integer,
    hasNextPage: flag, hasPreviousPage: flag };
const page = { page: 1, limit: 20, total: 1, pages: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false };

function payload(path, shape, method) {
    if (path === '/' || shape === 'null') return [nil, null];
    if (shape === 'health') {
        const status = path.endsWith('ready') ? 'ready' : 'ok';
        return [object({ status: { const: status } }), { status }];
    }
    if (path === '/protected') return [object({ user: object({ id: text, role: text }) }), { user: { id, role: 'CLIENT' } }];
    if (shape === 'report') return [object({ checked: integer, valid: flag, issues: integer, details: list({}) }),
        { checked: 3, valid: true, issues: 0, details: [] }];
    if (shape.endsWith('Token')) return [object({ [shape]: text }), { [shape]: 'example-' + shape }];
    const resource = { users: 'User', brands: 'Brand', products: 'Product', categories: 'Category' }[path.split('/')[3]];
    const schema = { $ref: '#/components/schemas/' + resource };
    let item = structuredClone(examples[resource]);
    if (path.endsWith('/breadcrumb')) item = { _id: id, name: 'tools', slug: 'tools' };
    if (path.endsWith('/tree') || path.endsWith('/tree/full')) item.children = [];
    if (resource === 'User') {
        if (/\/(restore|deactivate)$/.test(path)) item.isActive = false;
        if (method === 'patch' && path.endsWith('/{id}')) item.role = 'STAFF';
        if (method === 'patch' && path.endsWith('/me')) item.name = 'Customer';
    }
    if (resource === 'Brand' && method === 'post' && path.endsWith('/brands')) {
        item.isFeatured = false;
        item.status.isVerified = false;
        item.metrics = { totalViews: 0, productCount: 0, popularityScore: 0 };
    }
    if (resource === 'Brand' && path.endsWith('verify'))
        item = { _id: brandId, name: item.name, status: { isVerified: !path.endsWith('/unverify') } };
    if (resource === 'Product' && path.endsWith('/restore')) item.brandId = null;
    if (resource === 'Product' && method === 'patch') item.brandId = '6b2f6e01b181d23028277f60';
    if (resource === 'Category' && method === 'patch') item.name = 'Equipment';
    return ['page', 'array'].includes(shape) ? [list(schema), [item]] : [schema, item];
}

export const json = (schema, example) => ({ 'application/json': { schema, example } });

export function response(path, shape, method) {
    const [data, example] = payload(path, shape, method);
    const paged = shape === 'page';
    const csrf = shape === 'csrfToken';
    return { description: 'Successful operation', content: json(object({
        success: { const: true }, status: text, message: text, code: nil, errors: nil, data,
        meta: object({ ...metadata, ...(paged && pagination) }), ...(csrf && { csrfToken: text })
    }), {
        success: true, status: 'success', message: 'Success', code: null, errors: null, data: example,
        meta: { ...meta, ...(paged && page) }, ...(csrf && example)
    }) };
}

const failures = {
    400: ['Bad request or invalid association', 'ERR_BAD_REQUEST'], 401: ['Authentication required or invalid', 'ERR_UNAUTHORIZED'],
    403: ['Permission or CSRF check failed', 'ERR_FORBIDDEN'], 404: ['Resource not found or hidden', 'ERR_NOT_FOUND'],
    409: ['Duplicate or lifecycle conflict', 'ERR_CONFLICT'], 413: ['Request body too large', 'ERR_REQUEST'],
    422: ['Validation error', 'ERR_VALIDATION'], 429: ['Rate limit exceeded', 'ERR_TOO_MANY_REQUESTS'],
    500: ['Internal error', 'ERR_INTERNAL'], 503: ['Service unavailable', 'ERR_UNAVAILABLE']
};
export const errors = Object.fromEntries(Object.entries(failures).map(([status, [message, code]]) =>
    [status, { description: message, content: json(object({
        success: { const: false }, status: text, message: text, code: text, data: nil, errors: {},
        error: object({ code: text, message: text, requestId: text }), meta: object(metadata)
    }), { success: false, status: Number(status) >= 500 ? 'error' : 'fail', message, code, data: null, errors: null,
        error: { code, message, requestId: meta.requestId }, meta }) }]));
