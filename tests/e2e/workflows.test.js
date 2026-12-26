import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { beforeEach, expect, it } from 'vitest';
import request from 'supertest';
import app from '../../src/app.js';
import router from '../../src/routes.js';
import auth from '../../src/module/auth/auth.routes.js';
import users from '../../src/module/users/users.routes.js';
import categories from '../../src/module/categories/categories.routes.js';
import brands from '../../src/module/brands/brands.routes.js';
import products from '../../src/module/products/products.routes.js';
import spec, { requestSections } from '../../src/config/swagger.js';
import SwaggerParser from '@apidevtools/swagger-parser';
import Ajv from 'ajv/dist/2020.js';
import formats from 'ajv-formats';

const ajv = formats(new Ajv({ strict: false }));
const validators = new Map();
function check(schema, data, key) {
    if (!validators.has(schema)) validators.set(schema, ajv.compile({ ...schema, components: spec.components }));
    const validate = validators.get(schema);
    if (!validate(data)) throw new Error(key + ': ' + ajv.errorsText(validate.errors));
}
function operation(row) {
    return spec.paths[row.path.replace(/:(\w+)/g, '{$1}')][row.method.toLowerCase()];
}
import { User } from '../../src/module/users/users.model.js';
import { RefreshToken } from '../../src/module/auth/tokens/rft.model.js';
import { outbox } from '../../src/module/auth/mail.js';
import { signAccessToken } from '../../src/shared/security/jwt.js';
import Category from '../../src/module/categories/categories.model.js';
import Brand from '../../src/module/brands/brands.model.js';
import { Product } from '../../src/module/products/products.model.js';
import { reconcile } from '../../src/module/catalog/catalog.reconciliation.service.js';
import { useDatabase } from '../database.js';

const models = [User, RefreshToken, Product, Category, Brand];
useDatabase(...models);
const inventory = readFileSync(new URL('../../docs/stabilization/routes.md', import.meta.url), 'utf8')
    .split(/\r?\n/).filter(line => /^(GET|POST|PATCH|DELETE) /.test(line)).map(line => {
        const [method, path, access, schema, success, failures, workflow, openapi] = line.split(' | ');
        return { method, path, access, schema, success, failures, workflow, openapi, key: method + ' ' + path };
    });
const api = request(app);
const base = '/api/v1/';
const password = 'Workflow123';
let admin;
beforeEach(async () => {
    for (const model of models) await model.deleteMany({});
    outbox.length = 0;
    admin = await User.create({ name: 'Operator', role: 'ADMIN', email: 'admin@example.test', password });
});

it('DOC-003 imports the server without initializing browser storage', () => {
    const output = execFileSync(process.execPath, ['--input-type=module', '-e',
        "process.on('warning', warning => console.log(warning.message)); await import('./src/app.js');"],
    { encoding: 'utf8' });
    expect(output).not.toMatch(/localStorage/);
});

it('matches registered Express operations and OpenAPI status, including nested mounts', async () => {
    const mounted = router.stack.filter(layer => layer.handle.stack);
    expect(mounted).toHaveLength(5);
    expect(app.router.stack.some(layer => layer.handle === router && layer.match('/api/v1'))).toBe(true);
    const collect = (stack, prefix) => stack.filter(layer => layer.route).flatMap(({ route }) =>
        Object.keys(route.methods).map(method => method.toUpperCase() + ' ' + (prefix + route.path).replace(/(.)\/$/, '$1')));
    const actual = collect(app.router.stack, '').filter(key => !key.startsWith('GET /api-docs/'));
    for (const module of [auth, users, categories, brands, products]) {
        expect(mounted.some(layer => layer.handle === module.routes && layer.match(module.basePath))).toBe(true);
        actual.push(...collect(module.routes.stack, '/api/v1' + module.basePath));
    }
    expect(actual.sort()).toEqual(inventory.map(row => row.key).sort());
    const documented = Object.entries(spec.paths).flatMap(([path, methods]) =>
        Object.keys(methods).map(method => method.toUpperCase() + ' ' + path.replace(/\{(\w+)\}/g, ':$1')));
    expect(documented.sort()).toEqual(actual);
    const contract = (await api.get('/api-docs/openapi.json').expect(200)).body;
    expect(contract).toEqual(JSON.parse(JSON.stringify(spec)));
    await SwaggerParser.validate(contract);
    for (const row of inventory) {
        const op = operation(row);
        expect(row.openapi).toBe('present');
        expect(op.summary && op.description).toBeTruthy();
        const schemes = op.security.map(entry => Object.keys(entry).sort());
        const expected = { Admin: [['bearer']], Bearer: [['bearer']], Preview: [[], ['bearer']],
            Public: [], Cookie: [['csrf', 'refresh']], Link: [] };
        expect(schemes, row.key).toEqual(row.path.endsWith('/logout') ? [['csrf']] : expected[row.access]);
        for (const status of row.failures.split(',')) expect(op.responses[status], row.key).toBeDefined();
        expect(row.schema && row.failures && row.workflow).toMatch(/^(Account|Catalog)$/);
        const { body, params, query } = requestSections(row.schema);
        expect(Boolean(op.requestBody), row.key).toBe(Boolean(body));
        if (body) {
            const { schema, example } = op.requestBody.content['application/json'];
            check(schema, example, row.key);
            body.parse(example);
        }
        const values = location => Object.fromEntries(op.parameters.filter(p => p.in === location)
            .map(p => [p.name, p.example ?? p.schema.default]).filter(([, value]) => value !== undefined));
        params?.parse(values('path'));
        query?.parse(values('query'));
        for (const response of Object.values(op.responses)) {
            const resolved = response.$ref ? spec.components.responses[response.$ref.split('/').pop()] : response;
            const { schema, example } = resolved.content['application/json'];
            check(schema, example, row.key);
        }
    }
    for (const file of ['swagger-ui.css', 'swagger-ui-bundle.js', 'init.js'])
        await api.get('/api-docs/' + file).expect(200);
    await api.get('/api-docs/').expect(200).expect(/Swagger UI/);
    for (const asset of ['', 'account.js', 'account.css']) await api.get('/account/' + asset).expect(200);
});

it('denies anonymous and insufficiently privileged requests across the inventory', async () => {
    const client = await User.create({ name: 'Client', email: 'client@example.test', password });
    for (const { method, path, access } of inventory) {
        const url = path.replace(':id', client.id) + (access === 'Preview' ? '?includeDeleted=true' : '');
        const call = () => api[method.toLowerCase()](url);
        if (access === 'Cookie') await call().expect(403);
        if (access === 'Bearer') await call().expect(401);
        if (access === 'Admin' || access === 'Preview') {
            await call().expect(401);
            await call().set('Authorization', 'Bearer ' + signAccessToken(client)).expect(403);
        }
    }
});

it('rejects unexpected query keys before dispatch on every registered operation', async () => {
    const agent = request.agent(app);
    const csrf = (await agent.get(base + 'csrf-token').expect(200)).body.data.csrfToken;
    for (const { method, path, access, key } of inventory) {
        const url = path.replace(':id', admin.id).replace(':country', 'IN');
        const call = agent[method.toLowerCase()](url).query({ unexpected: 'value' });
        if (access === 'Cookie') call.set('X-CSRF-Token', csrf);
        if (access === 'Admin' || access === 'Bearer') call.set('Authorization', 'Bearer ' + signAccessToken(admin));
        const response = await call;
        expect(response.status, key).toBe(422);
        check(spec.components.responses[422].content['application/json'].schema, response.body, key);
        expect(response.body.error.code, key).toBe('ERR_VALIDATION');
    }
});

function workflow(name) {
    const pending = new Set(inventory.filter(row => row.workflow === name).map(row => row.key));
    const agent = request.agent(app);
    async function run(method, url, body, token, csrf) {
        const path = url.startsWith('/') ? url : base + url;
        const key = method + ' ' + path.split('?')[0].replace(/[a-f0-9]{24}/g, ':id').replace('/country/IN', '/country/:country');
        const row = inventory.find(item => item.key === key);
        expect(row, key).toBeDefined();
        const [code, shape] = row.success.split(':');
        const call = agent[method.toLowerCase()](path);
        if (token) call.set('Authorization', 'Bearer ' + token);
        if (csrf) call.set('X-CSRF-Token', csrf);
        if (body) call.send(body);
        const response = await call.expect(Number(code));
        check(operation(row).responses[code].content['application/json'].schema, response.body, key);
        expect(response.body.success, key).toBe(true);
        const { data, meta } = response.body;
        if (shape === 'null') expect(data).toBeNull();
        if (['page', 'array'].includes(shape)) expect(Array.isArray(data)).toBe(true);
        if (shape === 'page') expect(meta).toMatchObject({ total: expect.any(Number), page: 1 });
        if (['product', 'category', 'brand', 'user'].includes(shape) && url !== '/protected')
            expect(data._id).toBeTruthy();
        pending.delete(key);
        return data;
    }
    return { run, finish: () => expect([...pending]).toEqual([]) };
}

it('Account: registration through recovery, rotation, logout and administrative restoration', async () => {
    const { run, finish } = workflow('Account');
    const email = 'member@example.test';
    const link = () => outbox.at(-1).text.split('#').at(-1);
    await run('GET', '/');
    await run('GET', '/health/live');
    await run('GET', '/health/ready');
    const user = await run('POST', 'users', { name: 'Member', email, password });
    expect(user.emailVerified).toBe(false);
    await run('POST', 'auth/resend-verification', { email });
    await run('POST', 'auth/verify-email', { token: link() });
    const login = async (email, password) => (await run('POST', 'auth/login', { email, password })).accessToken;
    const initial = await login(email, password);
    expect((await run('GET', '/protected', null, initial)).user.id).toBe(user._id);
    await run('PATCH', 'users/me', { name: 'Customer' }, initial);
    expect((await run('GET', 'users/me', null, initial)).name).toBe('Customer');
    const change = newPassword => ({ newPassword, confirmPassword: newPassword });
    await run('PATCH', 'users/me/password', { currentPassword: password, ...change('Updated123') }, initial);
    await api.get('/protected').set('Authorization', 'Bearer ' + initial).expect(401);
    await run('POST', 'auth/forgot-password', { email });
    await run('POST', 'auth/reset-password', { token: link(), ...change('Recovered123') });
    await login(email, 'Recovered123');
    const csrf = (await run('GET', 'csrf-token')).csrfToken;
    expect((await run('POST', 'auth/refresh', null, null, csrf)).accessToken).toBeTruthy();
    await run('POST', 'auth/logout', null, null, csrf);
    const token = await login(admin.email, password);
    const target = 'users/' + user._id;
    expect(await run('GET', 'users', null, token)).toHaveLength(2);
    await run('PATCH', target, { role: 'STAFF' }, token);
    expect((await run('GET', target, null, token)).role).toBe('STAFF');
    await run('PATCH', target + '/deactivate', null, token);
    await run('PATCH', target + '/activate', null, token);
    await run('DELETE', target, null, token);
    expect((await run('POST', target + '/restore', null, token)).isActive).toBe(false);
    finish();
});

it('Catalog: authenticated publication, hierarchy edits, reassignment and clean reconciliation', async () => {
    const { run, finish } = workflow('Catalog');
    const { accessToken } = await run('POST', 'auth/login', { email: admin.email, password });
    const write = (method, path, body) => run(method, path, body, accessToken);
    const get = path => run('GET', path);
    for (const path of ['categories', 'brands', 'products']) expect(await get(path)).toEqual([]);
    const create = (path, slug, fields) => write('POST', path, { name: slug, slug, ...fields });
    const root = await create('categories', 'tools');
    const child = await create('categories', 'hand', { parentId: root._id });
    const other = await create('categories', 'shop', { parentId: root._id });
    const parent = 'categories/' + root._id;
    const leaf = 'categories/' + child._id;
    const brand = await create('brands', 'factory', { country: 'IN' });
    const target = 'brands/' + brand._id;
    await write('PATCH', target, { isFeatured: true });
    await write('POST', target + '/verify');
    await write('PATCH', target + '/popularity', { score: 42 });
    for (const suffix of ['featured', 'verified', 'top', 'trending', 'country/IN', 'search?q=factory'])
        expect((await get('brands/' + suffix))[0]._id).toBe(brand._id);
    await write('POST', target + '/unverify');
    const items = [];
    for (const sku of ['SMALL', 'LARGE']) items.push(await write('POST', 'products', {
        sku, name: 'Hammer ' + sku, categoryId: child._id, brandId: brand._id
    }));
    expect((await Category.findById(child._id)).metrics.productCount).toBe(2);
    expect((await Category.findById(root._id)).metrics.productCount).toBe(0);
    expect((await get(target)).metrics.productCount).toBe(2);
    await write('PATCH', parent, { name: 'Equipment' });
    expect((await get(leaf + '/breadcrumb'))[0].name).toBe('Equipment');
    await write('PATCH', leaf, { parentId: other._id });
    expect((await get(leaf)).parentId).toBe(other._id);
    expect(await get(parent + '/children')).toHaveLength(1);
    expect(await get(parent + '/descendants')).toHaveLength(2);
    expect(await get(leaf + '/children')).toEqual([]);
    expect(await get(leaf + '/descendants')).toEqual([]);
    expect((await get(parent + '/tree')).children[0].children[0]._id).toBe(child._id);
    expect(await get('categories/tree/full')).toHaveLength(1);
    await api.delete(base + target).set('Authorization', 'Bearer ' + accessToken).expect(409);
    const replacement = await create('brands', 'replacement');
    for (const item of items) {
        const url = 'products/' + item._id;
        expect(await get(url)).toMatchObject({ categoryId: child._id, brandId: brand._id });
        await write('PATCH', url, { brandId: replacement._id });
    }
    await write('DELETE', target);
    await api.get(base + target).expect(404);
    await write('POST', target + '/restore');
    await write('DELETE', target);
    const product = 'products/' + items[0]._id;
    await write('DELETE', product);
    await write('POST', product + '/restore');
    const spare = await create('categories', 'unused');
    await write('DELETE', 'categories/' + spare._id);
    expect(await run('GET', 'categories/admin/integrity-check', null, accessToken)).toMatchObject({ valid: true, issues: 0 });
    expect(await reconcile()).toMatchObject({ repaired: 0, report: { valid: true, orphans: [], mismatches: 0, productsChecked: 2 } });
    finish();
});

it('uses stable page boundaries and visibility totals across all four collections', async () => {
    const auth = { Authorization: 'Bearer ' + signAccessToken(admin) };
    const common = { createdAt: new Date(0), isActive: true, deletedAt: null };
    const fixtures = Array.from({ length: 5 }, (_, index) => ({
        ...common, name: 'Page ' + index, slug: 'page-' + index,
        status: { isActive: true }, deletedAt: index === 4 ? new Date() : null
    }));
    const cats = await Category.collection.insertMany(fixtures.map(row => ({ ...row, parentId: null })));
    const makers = await Brand.collection.insertMany(fixtures.map(row => ({ ...row })));
    await User.collection.insertMany(fixtures.map(({ name, createdAt, deletedAt }, i) => ({
        name, email: 'page' + i + '@example.test', createdAt, deletedAt, role: 'CLIENT', isActive: true
    })));
    await Product.collection.insertMany(fixtures.map(({ name, createdAt, deletedAt }, i) => ({
        name, sku: 'P' + i, createdAt, deletedAt, categoryId: cats.insertedIds[i],
        brandId: makers.insertedIds[i], isActive: true
    })));
    for (const resource of ['users', 'categories', 'brands', 'products']) {
        const read = (page, preview = false) => api.get(base + resource)
            .set(resource === 'users' || preview ? auth : {}).query({
                search: 'Page', sortBy: 'createdAt', sortOrder: 'asc', page, limit: 2, includeDeleted: preview
            }).expect(200);
        const first = (await read(1)).body;
        const next = (await read(2)).body;
        expect(first.meta).toMatchObject({ total: 4, totalPages: 2, hasNextPage: true });
        expect(next.meta).toMatchObject({ total: 4, hasNextPage: false, hasPreviousPage: true });
        expect([...first.data, ...next.data].map(row => row.name)).toEqual(fixtures.slice(0, 4).map(row => row.name));
        expect((await read(3)).body.data).toEqual([]);
        expect((await read(3, true)).body.meta.total).toBe(5);
    }
});
