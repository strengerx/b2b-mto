import { beforeAll, afterAll, expect, it } from 'vitest';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../src/app.js';
import { categoryService } from '../src/module/categories/categories.service.js';
import { brandsService } from '../src/module/brands/brands.service.js';
import Brand from '../src/module/brands/brands.model.js';

let database;
const api = request(app);
beforeAll(async () => {
    database = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
    await mongoose.connect(database.getUri());
    await Brand.create([
        { name: 'Alpha', slug: 'alpha', country: 'IN', order: 2 },
        { name: 'Beta', slug: 'beta', country: 'US', order: 1 }
    ]);
}, 120000);

afterAll(async () => {
    try { await mongoose.disconnect(); }
    finally { await database?.stop(); }
});

it('preserves catalog list responses and route reachability', async () => {
    await api.get('/').expect(200);
    await api.get('/api/v1/csrf-token').expect(200);
    for (const path of ['brands', 'categories', 'products']) {
        const { body } = await api.get('/api/v1/' + path).expect(200);
        expect(body).toMatchObject({
            status: 'success', message: expect.any(String), code: null,
            data: expect.any(Array), errors: null,
            meta: { timestamp: expect.any(String), total: expect.any(Number), page: 1 }
        });
    }
});

it('CAT-001 implements the integrity checker', () => {
    expect(categoryService.checkIntegrity).toBeTypeOf('function');
});

it('BRD-001 implements popularity updates', () => {
    expect(brandsService.updatePopularityScore).toBeTypeOf('function');
});

it('BRD-002 filters brands by country', async () => {
    const { body } = await api.get('/api/v1/brands').query({ country: 'IN' }).expect(200);
    expect(body.data.map(b => b.name)).toEqual(['Alpha']);
});

it('BRD-003 sorts by the requested name rather than display order', async () => {
    const { body } = await api.get('/api/v1/brands').query({ sortBy: 'name' }).expect(200);
    expect(body.data.map(b => b.name)).toEqual(['Alpha', 'Beta']);
});

it('CAT-003 refreshes child breadcrumbs on parent rename', async () => {
    const { data: parent } = await categoryService.create({ name: 'Original', slug: 'original' });
    const { data: child } = await categoryService.create({
        name: 'Child', slug: 'child', parentId: parent._id
    });
    const updated = await categoryService.updateById(parent.id, { name: 'Renamed' });
    expect(updated.data.name).toBe('Renamed');
    const { body } = await api.get('/api/v1/categories/' + child.id + '/breadcrumb').expect(200);
    expect(body.data[0].name).toBe('Renamed');
});
