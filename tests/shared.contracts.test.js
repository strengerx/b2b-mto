import { beforeAll, beforeEach, it, expect, vi } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import { useDatabase } from './database.js';
import express from 'express';
import errorHandler from '../src/shared/errors/errorHandler.js';
import { sendResponse } from '../src/shared/utils/response.js';
import app from '../src/app.js';
import Brand from '../src/module/brands/brands.model.js';
import { brandsService as brands } from '../src/module/brands/brands.service.js';
import { categoryService as categories } from '../src/module/categories/categories.service.js';
import { productsService as products } from '../src/module/products/products.service.js';
import { User } from '../src/module/users/users.model.js';
import { signAccessToken } from '../src/shared/security/jwt.js';

useDatabase(User, Brand, categories.model, products.model);
beforeAll(async () => {
    await User.insertMany([
        { _id: '507f1f77bcf86cd799439011', role: 'ADMIN', name: 'Admin', email: 'actor@example.test', password: 'unused' },
        { _id: '507f1f77bcf86cd799439012', role: 'CLIENT', name: 'Client', email: 'actor2@example.test', password: 'unused' }
    ]);
});
beforeEach(async () => {
    await Brand.deleteMany({});
    await categories.model.deleteMany({});
    await products.model.deleteMany({});
});

async function seedBrands() {
    await Brand.create(['Beta', 'Alpha', 'Other'].map((name, order) => ({
        name, slug: name.toLowerCase(), order, country: name === 'Other' ? 'US' : 'IN',
        isFeatured: true, status: { isVerified: true }, showInHomepage: false
    })));
}

const api = request(app);
const path = '/api/v1/brands';
const admin = 'Bearer ' + signAccessToken({ _id: '507f1f77bcf86cd799439011', role: 'ADMIN' });
const create = async slug => (await brands.create({ name: slug, slug })).data;

it('BASE-11 returns stable empty pagination and success fields', async () => {
    const { body } = await api.get(path).expect(200);
    expect(body).toMatchObject({ success: true, data: [], meta: {
        page: 1, limit: 20, total: 0, pages: 0, totalPages: 0, hasNextPage: false, hasPreviousPage: false
    } });
});

it('BASE-01..06 reads and conditionally changes state, with admin-only deleted lists', async () => {
    const { id } = await create('lifecycle');
    const target = path + '/' + id;
    await api.get(target).expect(200);
    await api.post(target + '/restore').set('Authorization', admin).expect(409);
    await api.delete(target).set('Authorization', admin).expect(200);
    await api.delete(target).set('Authorization', admin).expect(409);
    await api.get(target).expect(404);
    expect((await brands.updateById(id, { name: 'ignored' })).data).toBeNull();
    await api.get(path + '?includeDeleted=true').expect(401);
    const client = 'Bearer ' + signAccessToken({ _id: '507f1f77bcf86cd799439012', role: 'CLIENT' });
    await api.get(path + '?includeDeleted=true').set('Authorization', client).expect(403);
    const all = await api.get(path + '?includeDeleted=true').set('Authorization', admin).expect(200);
    expect(all.body.data.some(b => b._id === id)).toBe(true);
    await api.post(target + '/restore').set('Authorization', admin).expect(200);
    await api.delete(path + '/' + new mongoose.Types.ObjectId()).set('Authorization', admin).expect(404);
});

it('BASE-07 allows only one concurrent delete and one concurrent restore', async () => {
    const { id } = await create('concurrent');
    for (const action of ['deleteById', 'restoreById']) {
        const results = await Promise.allSettled([brands[action](id), brands[action](id)]);
        expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
        expect(results.find(r => r.status === 'rejected').reason.statusCode).toBe(409);
    }
});

it('BASE-08 validates atomic assignments, increments and state', async () => {
    const { id } = await create('atomic');
    await expect(brands.updateAtomic(id, { $set: { 'metrics.productCount': -1 } })).rejects.toThrow();
    await expect(brands.incrementProductCount(id, -1)).rejects.toThrow();
    await expect(brands.updateAtomic(id, { deletedAt: new Date() })).rejects.toMatchObject({ statusCode: 422 });
    await expect(brands.updateAtomic(id, { unknown: true })).rejects.toMatchObject({ statusCode: 422 });
    await brands.deleteById(id);
    expect(await brands.updateAtomic(id, { name: 'after deletion' })).toBeNull();
});

it.each(['page=0', 'page=1.5', 'limit=101', 'limit=-1', 'sortBy=password', 'sortOrder=up',
    'search=' + 'x'.repeat(151), 'customFilter=ignored'])('BASE-09/10 rejects %s', async query => {
    const response = await api.get('/api/v1/categories?' + query).expect(422);
    expect(response.body).toMatchObject({ success: false, error: {
        code: 'ERR_VALIDATION', requestId: response.headers['x-request-id'], message: expect.any(String)
    } });
    expect(response.body.error.requestId).toBeTruthy();
});

it('BASE-12 rolls back nested domain writes and sees uncommitted parents', async () => {
    await expect(mongoose.connection.transaction(async session => {
        const options = { session };
        const { data: parent } = await categories.create({ name: 'Root', slug: 'root' }, options);
        const { data: child } = await categories.create({ name: 'Child', slug: 'child', parentId: parent.id }, options);
        const { data: brand } = await brands.create({ name: 'Nested', slug: 'nested' }, options);
        const { data: product } = await products.create({
            name: 'Nested', sku: 'NESTED', categoryId: child.id, brandId: brand.id
        }, options);
        const list = await brands.findAll({ country: 'IN' }, [], options);
        expect(list.meta.total).toBe(0);
        expect((await brands.findAll({}, [], options)).meta.total).toBe(1);
        await products.updateById(product.id, { name: 'Updated product' }, options);
        expect((await products.findById(product.id, options)).data.name).toBe('Updated product');
        await products.deleteById(product.id, options);
        await products.restoreById(product.id, options);
        await categories.updateById(child.id, { name: 'Updated' }, options);
        expect((await categories.findById(child.id, options)).data.name).toBe('Updated');
        expect((await brands.findById(brand.id, options)).data.metrics.productCount).toBe(1);
        await products.deleteById(product.id, options);
        await categories.deleteWithCascade(parent.id, 'moveUp', options);
        expect((await categories.findById(child.id, options)).data.parentId).toBeNull();
        await brands.deleteById(brand.id, options);
        await brands.restoreById(brand.id, options);
        expect((await brands.incrementViews(brand.id, options)).metrics.totalViews).toBe(1);
        throw new Error('intentional rollback');
    })).rejects.toThrow('intentional rollback');
    expect(await Brand.exists({ slug: 'nested' })).toBeNull();
    expect(await categories.model.countDocuments()).toBe(0);
    expect(await products.model.countDocuments()).toBe(0);
});

it('BASE-13 / BRD-002 / BRD-003 combines filters and honors deterministic sort', async () => {
    await seedBrands();
    const query = { country: 'IN', isVerified: 'true', isFeatured: 'true', showInHomepage: 'false',
        sortBy: 'name', sortOrder: 'asc', limit: 1 };
    const first = await api.get(path).query(query).expect(200);
    expect(first.body.data.map(b => b.name)).toEqual(['Alpha']);
    expect(first.body.meta).toMatchObject({ total: 2, totalPages: 2, hasNextPage: true });
    const second = await api.get(path).query({ ...query, page: 2 }).expect(200);
    expect(second.body.data.map(b => b.name)).toEqual(['Beta']);
    expect(second.body.meta.hasPreviousPage).toBe(true);
});

it('BASE-14 resolves counter updates and rejects underflow', async () => {
    const { data } = await categories.create({ name: 'Counts', slug: 'counts' });
    const result = await categories.incrementProductCount(data.id);
    expect(result.data.metrics.productCount).toBe(1);
    expect((await categories.syncProductCount(data.id, 0)).data.metrics.productCount).toBe(0);
    await expect(categories.decrementProductCount(data.id)).rejects.toThrow();
});

it('BASE-15 returns a structured duplicate error and malformed JSON remains 400', async () => {
    await create('duplicate');
    const result = await api.post(path).set('Authorization', admin)
        .send({ name: 'Duplicate', slug: 'duplicate' }).expect(409);
    expect(result.body.error.code).toBe('ERR_DUPLICATE');
    await api.post(path).type('json').send('{').expect(400);
});

it('rejects nested unresolved data before serialization', () => {
    expect(() => sendResponse({ res: {}, data: [{ result: Promise.resolve(1) }] }))
        .toThrow('Unresolved response data');
});

it('preserves legacy sort and enforces the default descending order for sortBy', async () => {
    await seedBrands();
    const modern = await api.get(path).query({ country: 'IN', sortBy: 'name' }).expect(200);
    expect(modern.body.data.map(b => b.name)).toEqual(['Beta', 'Alpha']);
    const legacy = await api.get(path).query({ country: 'IN', sort: 'name' }).expect(200);
    expect(legacy.body.data.map(b => b.name)).toEqual(['Alpha', 'Beta']);
    await api.get(path).query({ sort: 'name', sortBy: 'name' }).expect(422);
    expect(brands.buildOptions({ sortBy: 'name' }).sort).toEqual({ name: -1, _id: -1 });
});

it('uses the shared envelope for root, CSRF, missing routes and authentication', async () => {
    const root = await api.get('/').expect(200);
    expect(root.body.success).toBe(true);
    const csrf = await api.get('/api/v1/csrf-token').expect(200);
    expect(csrf.body.data.csrfToken).toBe(csrf.body.csrfToken);
    const missing = await api.get('/api/v1/nonexistent').expect(404);
    expect(missing.body.error.code).toBe('ERR_NOT_FOUND');
    const auth = await api.get('/api/v1/users').expect(401);
    expect(auth.body.error.code).toBe('ERR_UNAUTHORIZED');
});

it('paginates brand text search and rejects invalid limits on specialty lists', async () => {
    await seedBrands();
    const result = await api.get(path + '/search?q=Alpha&limit=1').expect(200);
    expect(result.body.data.map(b => b.name)).toEqual(['Alpha']);
    expect(result.body.meta.total).toBe(1);
    for (const endpoint of ['search?q=Alpha&', 'verified?', 'top?', 'trending?', 'featured?']) {
        await api.get(path + '/' + endpoint + 'limit=0').expect(422);
    }
});

it('rejects repeat category deletion and hides deleted breadcrumb and subtree roots', async () => {
    const { data } = await categories.create({ name: 'Archived', slug: 'archived' });
    const url = '/api/v1/categories/' + data.id;
    await api.delete(url).set('Authorization', admin).expect(200);
    await api.delete(url).set('Authorization', admin).expect(409);
    await api.get(url + '/breadcrumb').expect(404);
    await api.get(url + '/tree').expect(404);
});

it('applies each brand flag independently, including false', async () => {
    await seedBrands();
    await create('ordinary');
    for (const query of [{ isVerified: 'false' }, { isFeatured: 'false' }, { showInHomepage: 'true' }]) {
        const result = await api.get(path).query(query).expect(200);
        expect(result.body.data.map(b => b.name)).toEqual(['ordinary']);
    }
});

it('validates user role filters and category filters against persisted records', async () => {
    const root = (await categories.create({ name: 'Primary', slug: 'primary' })).data;
    await categories.create({ name: 'Child', slug: 'child', parentId: root.id, isFeatured: true });
    const list = await api.get('/api/v1/categories').query({ parentId: root.id, isFeatured: true }).expect(200);
    expect(list.body.data.map(item => item.slug)).toEqual(['child']);
    const users = '/api/v1/users';
    await api.post(users).send({ name: 'Client', email: 'client@example.test', password: 'ExamplePass123' }).expect(201);
    const clients = await api.get(users).set('Authorization', admin).query({ role: 'CLIENT', search: 'client@example.test' }).expect(200);
    expect(clients.body.meta.total).toBe(1);
    const admins = await api.get(users).set('Authorization', admin).query({ role: 'ADMIN', search: 'client@example.test' }).expect(200);
    expect(admins.body.meta.total).toBe(0);
    await api.get(users).set('Authorization', admin).query({ role: 'invalid' }).expect(422);
});

it('distinguishes unavailable infrastructure from unexpected failures without disclosing internals', async () => {
    const server = express();
    server.get('/offline', () => { throw Object.assign(new Error('private'), { name: 'MongoNetworkError' }); });
    server.get('/unexpected', () => { throw new Error('private'); });
    server.use(errorHandler);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
        const offline = await request(server).get('/offline').expect(503);
        expect(offline.body.error.code).toBe('ERR_UNAVAILABLE');
        const unexpected = await request(server).get('/unexpected').expect(500);
        expect(unexpected.body.error.code).toBe('ERR_INTERNAL');
        expect(JSON.stringify([offline.body, unexpected.body])).not.toContain('private');
        expect(log).toHaveBeenCalled();
    } finally {
        log.mockRestore();
    }
});
