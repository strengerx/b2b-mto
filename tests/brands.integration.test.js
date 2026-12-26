import { beforeAll, beforeEach, expect, it } from 'vitest';
import request from 'supertest';
import { Types } from 'mongoose';
import app from '../src/app.js';
import { useDatabase } from './database.js';
import Brand from '../src/module/brands/brands.model.js';
import Category from '../src/module/categories/categories.model.js';
import { Product } from '../src/module/products/products.model.js';
import { productsService } from '../src/module/products/products.service.js';
import { brandsService } from '../src/module/brands/brands.service.js';
import { User } from '../src/module/users/users.model.js';
import { signAccessToken } from '../src/shared/security/jwt.js';

useDatabase(Brand, Category, Product, User);
const api = request(app);
const path = '/api/v1/brands';
let admin, auth, category;
beforeAll(async () => {
    admin = await User.create({ name: 'Admin', email: 'admin@example.test', role: 'ADMIN', password: 'Password123' });
    auth = { Authorization: 'Bearer ' + signAccessToken(admin) };
    category = await Category.create({ name: 'Tools', slug: 'tools' });
});
beforeEach(async () => {
    await Product.deleteMany({});
    await Brand.deleteMany({});
});
const create = (name, fields = {}) => Brand.create({ name, slug: name.toLowerCase(), ...fields });
const score = (id, value) => api.patch(path + '/' + id + '/popularity').set(auth).send({ score: value });
const names = async route => (await api.get(path + route).expect(200)).body.data.map(b => b.name);

it('BRD-01/02/03 persists bounded manual scoring and its actor, but never on unavailable brands', async () => {
    const brand = await create('Alpha');
    for (const value of [-1, 100.01, '10', null]) await score(brand.id, value).expect(422);
    await score('invalid', 10).expect(422);
    await score(new Types.ObjectId(), 10).expect(404);
    for (const value of [100, 0, 37.5]) {
        const { body } = await score(brand.id, value).expect(200);
        expect(body.data).toMatchObject({ slug: 'alpha', metrics: { popularityScore: value } });
        expect(body.data.updatedBy).toBeUndefined();
        const saved = await Brand.findById(brand.id);
        expect(saved.metrics.popularityScore).toBe(value);
        expect(saved.updatedBy).toEqual(admin._id);
    }
    await Brand.updateOne({ _id: brand.id }, { 'status.isActive': false });
    await score(brand.id, 30).expect(404);
    await Brand.updateOne({ _id: brand.id }, { 'status.isActive': true, deletedAt: new Date() });
    await score(brand.id, 30).expect(404);
    expect((await Brand.findById(brand.id)).metrics.popularityScore).toBe(37.5);
});

it('BRD-04 through BRD-12 maps filters, aliases and sorting to stored fields before pagination', async () => {
    await api.post(path).set(auth).send({ name: 'Alpha', slug: 'alpha', country: 'India',
        isFeatured: true, showInHomepage: false }).expect(201);
    await create('Beta', { country: 'India', isFeatured: true, status: { isVerified: true },
        metrics: { popularityScore: 90 } });
    await create('Gamma', { country: 'US', showInHomepage: false, metrics: { popularityScore: 50 } });
    expect(await names('?country=India&isFeatured=true&isVerified=false&showOnHomepage=false')).toEqual(['Alpha']);
    expect(await names('?showInHomepage=false&sortBy=name&sortOrder=asc')).toEqual(['Alpha', 'Gamma']);
    expect(await names('?sortBy=metrics.popularityScore&sortOrder=desc')).toEqual(['Beta', 'Gamma', 'Alpha']);
    expect(await names('?sortBy=popularityScore&sortOrder=desc&limit=2')).toEqual(['Beta', 'Gamma']);
    expect(await names('?sort=-popularityScore')).toEqual(['Beta', 'Gamma', 'Alpha']);
    await api.get(path + '?sortBy=unknown').expect(422);
    await api.get(path + '?showOnHomepage=true&showInHomepage=false').expect(422);
});

it('BRD-13/14/15 only counts successful public detail GETs and returns each post-increment value', async () => {
    const brand = await create('Factory');
    const target = path + '/' + brand.id;
    await api.get(path).expect(200);
    await api.get(path + '/search?q=Factory').expect(200);
    await api.get(target + '?includeDeleted=true').set(auth).expect(200);
    await api.head(target).expect(200);
    await api.get(target + '?unknown=true').expect(422);
    expect((await Brand.findById(brand.id)).metrics.totalViews).toBe(0);
    const reads = await Promise.all(Array.from({ length: 12 }, () => api.get(target).expect(200)));
    const totals = reads.map(r => r.body.data.metrics.totalViews).sort((a, b) => a - b);
    expect(totals).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
    const saved = await Brand.findById(brand.id);
    expect(saved.metrics.totalViews).toBe(12);
    expect(saved.updatedAt).toEqual(brand.updatedAt);
    await Brand.updateOne({ _id: brand.id }, { isActive: false });
    await api.get(target).expect(404);
    expect((await Brand.findById(brand.id)).metrics.totalViews).toBe(12);
});

it('BRD-16/17 checks actual product assignments, then supports reassignment, deletion and restoration', async () => {
    const brand = await create('Supplier');
    const target = path + '/' + brand.id;
    const product = await Product.create({ name: 'Hammer', sku: 'HAMMER', categoryId: category.id, brandId: brand.id });
    await api.delete(target).set(auth).expect(409);
    expect((await Brand.findById(brand.id)).deletedAt).toBeNull();
    await productsService.updateById(product.id, { brandId: null });
    await api.delete(target).set(auth).expect(200);
    await api.get(target).expect(404);
    await api.post(target + '/verify').set(auth).expect(404);
    await api.post(target + '/restore').set(auth).expect(200);
    await api.post(target + '/restore').set(auth).expect(409);
    await api.get(target).expect(200);
    expect((await Brand.findById(brand.id)).deletedAt).toBeNull();
});

it('BRD-16 prevents concurrent assignment and deletion from both succeeding', async () => {
    const brand = await create('Concurrent');
    const outcomes = await Promise.allSettled([
        brandsService.deleteById(brand.id),
        productsService.create({ name: 'Drill', sku: 'DRILL', categoryId: category.id, brandId: brand.id })
    ]);
    expect(outcomes.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    const deleted = (await Brand.findById(brand.id)).deletedAt !== null;
    expect(await Product.countDocuments({ brandId: brand.id })).toBe(deleted ? 0 : 1);
});

it('BRD-18 keeps fixed predicates, ranking, visibility and verification consistent', async () => {
    const common = { country: 'IN', isFeatured: true, labels: ['metal'], status: { isVerified: true } };
    const alpha = await create('Alpha', { ...common, metrics: { productCount: 3 } });
    await create('Beta', { country: 'US', labels: ['metal'], metrics: { productCount: 5 } });
    await create('Inactive', { ...common, status: { isActive: false, isVerified: true } });
    await create('Deleted', { ...common, deletedAt: new Date() });
    await Brand.collection.updateOne({ _id: alpha._id }, { $set: { updatedAt: new Date(0) } });
    expect(await names('/featured')).toEqual(['Alpha']);
    expect(await names('/verified')).toEqual(['Alpha']);
    expect(await names('/country/IN')).toEqual(['Alpha']);
    expect(await names('/top')).toEqual(['Beta', 'Alpha']);
    expect(await names('/search?q=metal&country=IN')).toEqual(['Alpha']);
    expect(await names('/search?search=metal&isFeatured=false')).toEqual(['Beta']);
    await api.get(path + '/' + alpha.id).expect(200);
    expect(await names('/trending')).toEqual(['Beta']);
    expect(await names('/featured?isFeatured=false')).toEqual([]);
    expect(await names('/verified?isVerified=false')).toEqual([]);
    expect(await names('/country/IN?country=US')).toEqual([]);
    for (const route of ['/top', '/trending', '/search?q=metal']) {
        await api.get(path + route + (route.includes('?') ? '&' : '?') + 'sortBy=name').expect(422);
    }
    await api.post(path + '/' + alpha.id + '/unverify').set(auth).expect(200);
    expect(await names('/verified')).toEqual([]);
    await api.post(path + '/' + alpha.id + '/verify').set(auth).expect(200);
    expect(await names('/verified')).toEqual(['Alpha']);
});

it('BRD-02 enforces score limits outside HTTP and rejects ordinary metric patches', async () => {
    const brand = await create('Protected');
    await expect(brandsService.updatePopularityScore(brand.id, 101)).rejects.toThrow();
    await expect(brandsService.updatePopularityScore('not-an-id', 10)).rejects.toThrow();
    await api.patch(path + '/' + brand.id).set(auth).send({ metrics: { popularityScore: 50 } }).expect(422);
    await api.patch(path + '/' + brand.id + '/popularity').set(auth)
        .send({ score: 20, updatedBy: admin.id }).expect(422);
    expect((await Brand.findById(brand.id)).metrics.popularityScore).toBe(0);
});

it('BRD-13 handles a missing view counter without overflowing an existing one', async () => {
    const brand = await create('Legacy');
    const target = path + '/' + brand.id;
    await Brand.collection.updateOne({ _id: brand._id }, { $unset: { 'metrics.totalViews': 1 } });
    expect((await api.get(target).expect(200)).body.data.metrics.totalViews).toBe(1);
    await Brand.updateOne({ _id: brand.id }, { 'metrics.totalViews': Number.MAX_SAFE_INTEGER });
    await api.get(target).expect(409);
    expect((await Brand.findById(brand.id)).metrics.totalViews).toBe(Number.MAX_SAFE_INTEGER);
});

it('BRD-16/17 ignores soft-deleted products and preserves inactive state during restore', async () => {
    const brand = await create('Archived', { status: { isActive: false } });
    await Product.create({ name: 'Saw', sku: 'SAW', categoryId: category.id, brandId: brand.id, deletedAt: new Date() });
    const target = path + '/' + brand.id;
    await api.delete(target).set(auth).expect(200);
    await api.post(target + '/restore').set(auth).expect(200);
    await api.get(target).expect(404);
    const { body } = await api.get(target + '?includeDeleted=true').set(auth).expect(200);
    expect(body.data.status.isActive).toBe(false);
    expect(body.data.metrics.totalViews).toBe(0);
});

it('BRD-09/18 respects specialty pagination and rejects ambiguous or unavailable controls', async () => {
    await create('One', { isFeatured: true, metrics: { productCount: 3 } });
    await create('Two', { isFeatured: true, metrics: { productCount: 8 } });
    await create('Hidden', { isActive: false, isFeatured: true, metrics: { productCount: 20 } });
    const { body } = await api.get(path + '/featured?sortBy=productCount&limit=1').expect(200);
    expect(body.data.map(b => b.name)).toEqual(['Two']);
    expect(body.meta).toMatchObject({ total: 2, totalPages: 2 });
    expect(await names('/top?isFeatured=true&page=2&limit=1')).toEqual(['One']);
    await api.get(path + '/search?q=One&search=Two').expect(422);
    for (const route of ['/top', '/trending', '/country/IN', '/featured', '/verified', '/search']) {
        await api.get(path + route + '?includeDeleted=true').set(auth).expect(422);
    }
});
