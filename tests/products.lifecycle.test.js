import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import request from 'supertest';
import { Types } from 'mongoose';
import { useDatabase } from './database.js';
import app from '../src/app.js';
import { User } from '../src/module/users/users.model.js';
import { signAccessToken } from '../src/shared/security/jwt.js';
import Category from '../src/module/categories/categories.model.js';
import Brand from '../src/module/brands/brands.model.js';
import { categoryService } from '../src/module/categories/categories.service.js';
import { brandsService } from '../src/module/brands/brands.service.js';
import { Product } from '../src/module/products/products.model.js';
import { productsService as products } from '../src/module/products/products.service.js';

useDatabase(Product, Category, Brand, User);
const api = request(app);
const path = '/api/v1/products';
let a, b, x, y, item, auth;
beforeAll(async () => {
    const admin = await User.create({ name: 'Admin', email: 'admin@example.test', password: 'Password123', role: 'ADMIN' });
    auth = { Authorization: 'Bearer ' + signAccessToken(admin) };
});
beforeEach(async () => {
    await Product.deleteMany({});
    await Category.deleteMany({});
    await Brand.deleteMany({});
    [a, b] = await Category.create([{ name: 'Alpha', slug: 'alpha' }, { name: 'Beta', slug: 'beta' }]);
    [x, y] = await Brand.create([{ name: 'Xray', slug: 'xray' }, { name: 'Yarn', slug: 'yarn' }]);
    item = { name: 'Hammer', sku: 'HAMMER', categoryId: a.id, brandId: x.id };
});
async function counts(...expected) {
    const rows = await Promise.all([a, b, x, y].map(row => row.constructor.findById(row.id)));
    expect(rows.map(row => row.metrics.productCount)).toEqual(expected);
}

it('PRD-01/08/09/10 tracks only direct, changed assignments', async () => {
    const { data } = await products.create(item);
    await counts(1, 0, 1, 0);
    const before = await Category.findById(a.id).lean();
    await products.updateById(data.id, { name: 'Changed', categoryId: a.id });
    expect(await Category.findById(a.id).lean()).toEqual(before);
    await products.updateById(data.id, { categoryId: b.id });
    await counts(0, 1, 1, 0);
    await products.updateById(data.id, { brandId: y.id });
    await counts(0, 1, 0, 1);
    await products.updateById(data.id, { categoryId: a.id, brandId: x.id });
    await counts(1, 0, 1, 0);
    await products.updateById(data.id, { brandId: null });
    await counts(1, 0, 0, 0);
});

it('PRD-03/04/05 checks the entire category path, deleted brands and unchanged associations', async () => {
    const { data } = await products.create(item);
    await Category.updateOne({ _id: b.id }, { parentId: a.id });
    await Category.updateOne({ _id: a.id }, { 'status.isActive': false });
    await expect(products.create({ ...item, sku: 'NEW', categoryId: b.id })).rejects.toMatchObject({ statusCode: 400 });
    await expect(products.updateById(data.id, { name: 'Hidden' })).rejects.toThrow();
    await Category.updateOne({ _id: a.id }, { 'status.isActive': true, deletedAt: new Date() });
    await Brand.updateOne({ _id: y.id }, { deletedAt: new Date() });
    for (const categoryId of [new Types.ObjectId(), a.id, b.id]) {
        await api.post(path).set(auth).send({ ...item, sku: 'NEW', categoryId }).expect(400);
    }
    await Category.updateOne({ _id: a.id }, { deletedAt: null });
    await api.post(path).set(auth).send({ ...item, sku: 'NEW', brandId: y.id }).expect(400);
    await counts(1, 0, 1, 0);
});

it('PRD-06/07 rejects negative, fractional, unsafe and discounted prices', async () => {
    for (const amountMinor of [-1, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
        const price = { amountMinor, currency: 'INR' };
        await api.post(path).set(auth).send({ ...item, price }).expect(422);
        await expect(products.create({ ...item, price })).rejects.toThrow();
    }
    await api.post(path).set(auth).send({ ...item, price: { amountMinor: 100, currency: 'INR', discount: 101 } }).expect(422);
    await counts(0, 0, 0, 0);
});

it('PRD-02/15 reserves deleted SKUs and allows admin reassignment only during successful restore', async () => {
    const { data } = await products.create(item);
    await products.deleteById(data.id);
    await api.post(path).set(auth).send({ ...item, sku: ' hammer ' }).expect(409);
    await categoryService.deleteById(a.id);
    await brandsService.deleteById(x.id);
    const url = path + '/' + data.id + '/restore';
    const failed = await api.post(url).set(auth).expect(400);
    expect(failed.body.error.code).toBe('PRODUCT_ASSOCIATION_UNAVAILABLE');
    await api.post(url).set(auth).send({ categoryId: b.id }).expect(400);
    await api.post(url).set(auth).send({ categoryId: b.id, sku: 'BYPASS' }).expect(422);
    expect((await Product.findById(data.id)).deletedAt).toBeInstanceOf(Date);
    await counts(0, 0, 0, 0);
    const restored = await api.post(url).set(auth).send({ categoryId: b.id, brandId: null }).expect(200);
    expect(restored.body.data).toMatchObject({ categoryId: b.id, brandId: null, sku: item.sku });
    await counts(0, 1, 0, 0);
});

it('PRD-16/17 rolls back insertion and earlier counter writes if the brand update fails', async () => {
    let inserted = false;
    const spy = vi.spyOn(Brand, 'updateOne').mockImplementationOnce(async (filter, update, options) => {
        inserted = Boolean(await Product.exists({ sku: item.sku }).session(options.session));
        throw new Error('counter failed');
    });
    try { await expect(products.create(item)).rejects.toThrow('counter failed'); }
    finally { spy.mockRestore(); }
    expect(inserted).toBe(true);
    expect(await Product.countDocuments()).toBe(0);
    await counts(0, 0, 0, 0);
});

it('PRD-18 serializes 20 concurrent creations without duplicate increments', async () => {
    await Promise.all(Array.from({ length: 20 }, (_, i) => products.create({ ...item, sku: 'TOOL-' + i })));
    expect(await Product.countDocuments()).toBe(20);
    await counts(20, 0, 20, 0);
}, 60000);

it('PRD-11 through 14/19/20 applies concurrent duplicate, delete and restore once each', async () => {
    const create = () => api.post(path).set(auth).send(item);
    const responses = await Promise.all([create(), create()]);
    expect(responses.map(r => r.status).sort()).toEqual([201, 409]);
    const id = responses.find(r => r.status === 201).body.data._id;
    for (const operation of ['deleteById', 'restoreById']) {
        const results = await Promise.allSettled([products[operation](id), products[operation](id)]);
        expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
        expect(results.find(r => r.status === 'rejected').reason.statusCode).toBe(409);
        const count = operation === 'deleteById' ? 0 : 1;
        await counts(count, 0, count, 0);
    }
});

it('PRD-25 excludes concurrent category deletion and assignment', async () => {
    const outcomes = await Promise.allSettled([products.create(item), categoryService.deleteById(a.id)]);
    expect(outcomes.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    const count = (await Category.findById(a.id)).deletedAt ? 0 : 1;
    expect(await Product.countDocuments()).toBe(count);
    await counts(count, 0, count, 0);
});

it('PRD-25 preserves old assignments if brand deletion wins a reassignment race', async () => {
    const { data } = await products.create(item);
    const outcomes = await Promise.allSettled([products.updateById(data.id, { brandId: y.id }), brandsService.deleteById(y.id)]);
    expect(outcomes.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    const deleted = (await Brand.findById(y.id)).deletedAt;
    expect((await Product.findById(data.id)).brandId).toEqual(deleted ? x._id : y._id);
    await counts(1, 0, deleted ? 1 : 0, deleted ? 0 : 1);
});

it('rolls back reassignment and all preceding deltas on a destination counter failure', async () => {
    const { data } = await products.create(item);
    const original = Brand.updateOne.bind(Brand);
    const spy = vi.spyOn(Brand, 'updateOne').mockImplementation((filter, ...args) => {
        if (String(filter._id) === y.id) throw new Error('destination failed');
        return original(filter, ...args);
    });
    try {
        await expect(products.updateById(data.id, { categoryId: b.id, brandId: y.id }))
            .rejects.toThrow('destination failed');
    } finally { spy.mockRestore(); }
    const saved = await Product.findById(data.id);
    expect(saved.categoryId).toEqual(a._id);
    expect(saved.brandId).toEqual(x._id);
    await counts(1, 0, 1, 0);
});

it('recounts missing and underflowing counters from the post-transition population', async () => {
    const { data } = await products.create(item);
    await products.create({ ...item, sku: 'SECOND' });
    await Category.updateOne({ _id: a.id }, { 'metrics.productCount': 0 });
    await Brand.collection.updateOne({ _id: x._id }, { $unset: { 'metrics.productCount': 1 } });
    await products.deleteById(data.id);
    await counts(1, 0, 1, 0);
    await products.restoreById(data.id, { associations: { brandId: y.id, categoryId: b.id } });
    await counts(1, 1, 1, 1);
});

it('denies inactive brands at creation and restoration without changing counters', async () => {
    const { data } = await products.create(item);
    await products.deleteById(data.id);
    await Brand.updateOne({ _id: x.id }, { 'status.isActive': false });
    await expect(products.create({ ...item, sku: 'NEXT' })).rejects.toMatchObject({ code: 'PRODUCT_ASSOCIATION_UNAVAILABLE' });
    await expect(products.restoreById(data.id)).rejects.toMatchObject({ code: 'PRODUCT_ASSOCIATION_UNAVAILABLE' });
    await counts(0, 0, 0, 0);
    expect((await Product.findById(data.id)).deletedAt).toBeInstanceOf(Date);
});
