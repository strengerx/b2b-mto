import { beforeAll, expect, it, vi } from 'vitest';
import request from 'supertest';
import { useDatabase } from './database.js';
import app from '../src/app.js';
import { User } from '../src/module/users/users.model.js';
import { signAccessToken } from '../src/shared/security/jwt.js';
import Category from '../src/module/categories/categories.model.js';
import Brand from '../src/module/brands/brands.model.js';
import { Product } from '../src/module/products/products.model.js';

useDatabase(User, Category, Brand, Product);
const api = request(app);
const bearer = user => 'Bearer ' + signAccessToken(user);
const id = '507f1f77bcf86cd799439011';
let admin, client;
beforeAll(async () => {
    const people = await User.insertMany(['ADMIN', 'CLIENT'].map(role => ({
        role, name: role, email: role + '@example.test', password: 'unused'
    })));
    [admin, client] = people.map(bearer);
});

const privileged = [
    ['get', 'users'], ['get', 'users/' + id], ['patch', 'users/' + id],
    ['delete', 'users/' + id], ['post', 'users/' + id + '/restore'],
    ['get', 'categories/admin/integrity-check'],
    ['post', 'brands/' + id + '/verify'], ['post', 'brands/' + id + '/unverify'],
    ['patch', 'brands/' + id + '/popularity'],
    ...['brands', 'products', 'categories'].flatMap(resource => [
        ['post', resource], ['patch', resource + '/' + id], ['delete', resource + '/' + id],
        ['get', resource + '?includeDeleted=true'], ['get', resource + '/' + id + '?includeDeleted=true']
    ]),
    ['post', 'brands/' + id + '/restore'], ['post', 'products/' + id + '/restore']
];

it.each(privileged)('PERM-01/02/03 protects %s %s before dispatch', async (method, route) => {
    const call = () => api[method]('/api/v1/' + route);
    await call().expect(401);
    await call().set('Authorization', client).expect(403);
    // Admins reach validation or the handler. Do not run the unfinished
    // integrity and popularity services in this authorization matrix.
    const authorized = call().set('Authorization', admin);
    if (route.endsWith('integrity-check')) await authorized.query({ extra: true }).expect(422);
    else if (method === 'patch' || (method === 'post' && !route.includes('/')))
        await authorized.send({}).expect(422);
    else await authorized.expect(route.includes(id) ? 404 : 200);
});

it.each(['brands', 'categories', 'products', 'users'])('VAL-01/02/04 validates %s IDs and writes', async module => {
    const url = '/api/v1/' + module;
    await api.get(url + '/invalid').set('Authorization', admin).expect(422);
    for (const body of [{}, { createdAt: 'today' }, { deletedAt: null }]) {
        await api.patch(url + '/' + id).set('Authorization', admin).send(body).expect(422);
    }
    await api.delete(url + '/' + id).set('Authorization', admin).send({ extra: true }).expect(422);
});

it('VAL-03/04 rejects nested managed fields and explicit hierarchy values', async () => {
    const payload = { name: 'Managed', slug: 'managed' };
    for (const fields of [{ level: 1 }, { ancestors: [] }, { metrics: { productCount: 50 } }]) {
        await api.post('/api/v1/categories').set('Authorization', admin).send({ ...payload, ...fields }).expect(422);
    }
    const invalid = await api.post('/api/v1/brands').set('Authorization', admin)
        .send({ ...payload, status: { isVerified: true } }).expect(422);
    expect(invalid.body.errors).toHaveProperty('status');
    await api.post('/api/v1/users').send({ name: 'Test', email: 'new@example.test',
        password: 'ValidPass123', role: 'ADMIN' }).expect(422);
});

it('VAL-05/06/07 and PERM-03 preserve false and verified status across partial updates', async () => {
    const path = '/api/v1/brands';
    await api.get(path + '?isFeatured=maybe').expect(422);
    const created = await api.post(path).set('Authorization', admin).send({ name: 'Sample', slug: 'sample' }).expect(201);
    const target = path + '/' + created.body.data._id;
    await api.post(target + '/verify').set('Authorization', admin).expect(200);
    const changed = await api.patch(target).set('Authorization', admin)
        .send({ status: { isActive: false } }).expect(200);
    expect(changed.body.data.status).toMatchObject({ isActive: false, isVerified: true });
    await api.get(target).expect(404);
    await api.get(target + '?includeDeleted=true').set('Authorization', admin).expect(200);
    await api.get(path + '/search?q=Sample').expect(200).expect(r => expect(r.body.data).toEqual([]));
});

it('PERM-04 hides unavailable associations, subtrees and product records before counting', async () => {
    const root = await Category.create({ name: 'Parent', slug: 'parent' });
    const child = await Category.create({ name: 'Leaf', slug: 'leaf', parentId: root.id });
    const brand = await Brand.create({ name: 'Factory', slug: 'factory' });
    const product = await Product.create({ name: 'Item', sku: 'ITEM', categoryId: child.id, brandId: brand.id });
    const path = '/api/v1/products';
    const target = path + '/' + product.id;
    async function hidden() {
        await api.get(target).expect(404);
        const page = await api.get(path + '?search=Item&categoryId=' + child.id).expect(200);
        expect(page.body.meta.total).toBe(0);
        expect(page.body.data).toEqual([]);
        await api.get(target + '?includeDeleted=true').set('Authorization', admin).expect(200);
    }
    await api.get(target).expect(200);
    await Brand.updateOne({ _id: brand.id }, { 'status.isActive': false });
    await hidden();
    await Brand.updateOne({ _id: brand.id }, { 'status.isActive': true, deletedAt: new Date() });
    await hidden();
    await Product.updateOne({ _id: product.id }, { brandId: null });
    await api.get(target).expect(200);
    await Category.updateOne({ _id: root.id }, { 'status.isActive': false });
    await hidden();
    for (const suffix of ['', '/children', '/descendants', '/tree', '/breadcrumb']) {
        await api.get('/api/v1/categories/' + child.id + suffix).expect(404);
    }
    expect((await api.get('/api/v1/categories').expect(200)).body.meta.total).toBe(0);
    await Category.updateOne({ _id: root.id }, { 'status.isActive': true, deletedAt: new Date() });
    await hidden();
    await Category.updateOne({ _id: root.id }, { deletedAt: null });
    await Product.updateOne({ _id: product.id }, { isActive: false });
    await hidden();
    await Product.updateOne({ _id: product.id }, { isActive: true, deletedAt: new Date() });
    await hidden();
});

it('PERM-05 validates profile ownership and normalizes permitted fields', async () => {
    const path = '/api/v1/users/me';
    await api.patch(path).set('Authorization', client).send({ role: 'ADMIN', name: 'Ignored' }).expect(422);
    const response = await api.patch(path).set('Authorization', client)
        .send({ name: '  Customer  ', email: 'NewClient@Example.test' }).expect(200);
    expect(response.body.data).toMatchObject({ name: 'Customer', email: 'newclient@example.test', role: 'CLIENT' });
});

it('PERM-06 uses live account status and role even for previously issued tokens', async () => {
    const user = await User.create({ name: 'Temporary', role: 'ADMIN', email: 'temp@example.test', password: 'SamplePass123' });
    const token = bearer(user);
    const list = () => api.get('/api/v1/users').set('Authorization', token);
    await list().expect(200);
    await User.updateOne({ _id: user.id }, { role: 'MANAGER' });
    await list().expect(403);
    await User.updateOne({ _id: user.id }, { isActive: false });
    await list().expect(401);
    await User.updateOne({ _id: user.id }, { isActive: true, deletedAt: new Date() });
    await list().expect(401);
});

it('loads a visible tree once and resolves breadcrumbs from current parent links', async () => {
    const root = await Category.create({ name: 'Original', slug: 'original' });
    const child = await Category.create({ name: 'Child', slug: 'child', parentId: root.id });
    await Category.updateOne({ _id: root.id }, { name: 'Renamed' });
    const find = vi.spyOn(Category, 'find');
    try {
        const { body } = await api.get('/api/v1/categories/tree/full').expect(200);
        expect(find).toHaveBeenCalledTimes(1);
        expect(body.data).toContainEqual(expect.objectContaining({
            name: 'Renamed', children: [expect.objectContaining({ name: 'Child' })]
        }));
    } finally {
        find.mockRestore();
    }
    const { body } = await api.get('/api/v1/categories/' + child.id + '/breadcrumb').expect(200);
    expect(body.data.map(row => row.name)).toEqual(['Renamed', 'Child']);
});

it('rejects empty nested patches, non-web links and malformed popularity inputs', async () => {
    const patch = (path, body) => api.patch('/api/v1/' + path).set('Authorization', admin).send(body).expect(422);
    await patch('categories/' + id, { seo: {} });
    await patch('brands/' + id, { socialLinks: {} });
    await patch('brands/' + id, { socialLinks: { facebook: 'file:///private' } });
    await patch('brands/' + id + '/popularity', { score: -1 });
    await patch('brands/' + id + '/popularity', { score: '10' });
});

it('checks category depth in the service after validating parent ID syntax', async () => {
    const path = '/api/v1/categories';
    const create = (slug, parentId) => api.post(path).set('Authorization', admin)
        .send({ name: slug, slug, parentId });
    await create('bad-id', 'invalid').expect(422);
    await create('absent', id).expect(400);
    let parentId = null;
    for (const slug of ['level-zero', 'level-one', 'level-two', 'level-three']) {
        const { body } = await create(slug, parentId).expect(201);
        parentId = body.data._id;
    }
    await create('too-deep', parentId).expect(400);
});
