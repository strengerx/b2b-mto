import * as auth from '../module/auth/auth.schema.js';
import * as users from '../module/users/users.schema.js';
import * as brands from '../module/brands/brands.schema.js';
import * as categories from '../module/categories/categories.schema.js';
import * as products from '../module/products/products.schema.js';
import { resource, preview } from '../shared/middlewares/validate.js';
import operations from './operations.js';
import { errors, schemas, json, response } from './openapiResponses.js';

const sections = { empty: {}, resource, preview, ...auth, ...users, ...brands, ...categories, ...products };
export function requestSections(names) {
    return Object.assign({}, ...names.split('+').map(name => {
        if (!sections[name]) throw new Error('Unknown request schema: ' + name);
        return sections[name];
    }));
}

const policies = {
    Public: ['Public.', []],
    Link: ['Single-use, purpose-specific email token in JSON.', []],
    Cookie: ['Keep login cookies, then GET /api/v1/csrf-token and send X-CSRF-Token.', [{ refresh: [], csrf: [] }]],
    Bearer: ['Requires an eligible signed-in account.', [{ bearer: [] }]],
    Admin: ['Requires the current ADMIN role.', [{ bearer: [] }]],
    Preview: ['Public visible records only. includeDeleted=true requires an ADMIN bearer token.', [{}, { bearer: [] }]]
};

function input(schema) {
    const result = schema.toJSONSchema({ io: 'input' });
    delete result.$schema;
    return result;
}

function parameters({ params, query }, names) {
    const result = [];
    for (const [location, section] of [['path', params], ['query', query]]) {
        if (!section) continue;
        const { properties, required = [] } = input(section);
        for (let [name, schema] of Object.entries(properties)) {
            if (['rankedBrands', 'brandSearch'].includes(names) && name.startsWith('sort')) continue;
            if (name === 'includeDeleted' && ['brandSearch', 'publicBrands', 'rankedBrands', 'brandCountry'].includes(names))
                schema = { type: 'boolean', enum: [false] };
            if (name === 'id' || name.endsWith('Id')) schema.pattern = '^[a-fA-F0-9]{24}$';
            if (name === 'page' || name === 'limit')
                schema = { type: 'integer', minimum: 1, maximum: name === 'page' ? 1000000 : 100, default: schema.default };
            const example = name === 'country' ? 'IN' : '6b2f6e01b181d23028277f5b';
            result.push({ name, in: location, required: required.includes(name), schema,
                ...(location === 'path' && { example }) });
        }
    }
    return result;
}

const paths = {};
for (const [method, path, access, names, success, failures, summary, rule, example] of operations) {
    const [status, shape] = success.split(':');
    const [policy, security] = policies[access];
    const sections = requestSections(names);
    const responses = { [status]: response(path, shape, method) };
    const codes = new Set([...failures.split(','), '422', '500']);
    if (access === 'Admin' || access === 'Preview') codes.add('401').add('403');
    if (access === 'Bearer') codes.add('401');
    if (sections.body) codes.add('400').add('413');
    if (path.startsWith('/api/') || path === '/protected') codes.add('503');
    if (names.includes('BrandSchema') || (method === 'delete' && path.includes('/brands/'))
        || path.endsWith('/auth/refresh')) codes.add('429');
    for (const code of codes) responses[code] = { $ref: '#/components/responses/' + code };
    const operation = {
        tags: [path.split('/')[3] || 'System'], summary, security,
        operationId: method + path.replace(/[^a-zA-Z0-9]+(.)?/g, (_, letter) => letter?.toUpperCase() ?? ''),
        description: policy + ' ' + rule + (shape === 'page' && path.includes('/brands') ? ' Never combine homepage aliases.' : ''),
        parameters: parameters(sections, names), responses
    };
    if (path.endsWith('/auth/logout')) operation.security = [{ csrf: [] }];
    if (sections.body) {
        const schema = input(sections.body);
        for (const field of ['seo', 'socialLinks']) {
            if (schema.properties[field]) schema.properties[field].minProperties = 1;
        }
        if (method === 'patch') schema.minProperties = 1;
        operation.requestBody = { required: !sections.body.isOptional(), content: json(schema, example) };
    }
    (paths[path] ??= {})[method] = operation;
}

export default {
    openapi: '3.1.0',
    info: {
        title: 'B2B MTO API', version: '1.0.0',
        description: 'Use /api/v1. Send JSON up to 15 KB; unknown fields are rejected. Replace sample identifiers and credentials. New passwords need upper and lower case, a digit and 8 or more characters (maximum 72 UTF-8 bytes). For paged reads use sort or sortBy/sortOrder, never both. Use Authorize for bearer and CSRF values; the browser manages HttpOnly cookies.'
    },
    servers: [{ url: '/' }],
    paths,
    components: {
        securitySchemes: {
            bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
            refresh: { type: 'apiKey', in: 'cookie', name: 'refreshToken' },
            csrf: { type: 'apiKey', in: 'header', name: 'X-CSRF-Token' }
        },
        schemas, responses: errors
    }
};
