import { writeFileSync } from 'node:fs';
import os from 'node:os';
import { it, expect } from 'vitest';
import request from 'supertest';
import { Types } from 'mongoose';
import { useDatabase } from '../database.js';
import app from '../../src/app.js';
import { User } from '../../src/module/users/users.model.js';
import Category from '../../src/module/categories/categories.model.js';
import Brand from '../../src/module/brands/brands.model.js';
import { Product } from '../../src/module/products/products.model.js';
import { RefreshToken } from '../../src/module/auth/tokens/rft.model.js';
import { signAccessToken } from '../../src/shared/security/jwt.js';
import { productsService } from '../../src/module/products/products.service.js';
import { brandsService } from '../../src/module/brands/brands.service.js';
import { checkCatalog } from '../../src/module/catalog/catalog.integrity.service.js';

useDatabase(User, Category, Brand, Product, RefreshToken);
const api = request(app);
const measurements = [];
const record = (...values) => measurements.push(values.join(' '));
const rows = (n, data) => Array.from({ length: n }, (_, i) => ({
    _id: new Types.ObjectId(), isActive: true, deletedAt: null, createdAt: new Date(), updatedAt: new Date(), ...data(i)
}));

async function seed() {
    // Raw inserts keep password hashing and category hooks outside the timed workload.
    const users = rows(1000, i => ({ name: 'User ' + i, role: i ? 'CLIENT' : 'ADMIN',
        email: i + '@example.test', password: 'not-a-login', emailVerified: true }));
    await User.collection.insertMany(users);
    await RefreshToken.collection.insertMany(rows(1000, i => ({
        userId: users[i]._id, jti: 'fixture-' + i, revokedAt: null, expiresAt: new Date(Date.now() + (i - 100) * 60000)
    })));
    const categories = rows(500, i => ({ name: 'Category ' + i, slug: 'category-' + i, order: i,
        parentId: null, ancestors: [], level: 0, status: { isActive: true }, metrics: { productCount: 20 } }));
    for (const [i, child] of categories.entries()) {
        if (i < 20) continue;
        const { _id, name, slug } = categories[i % 20];
        Object.assign(child, { parentId: _id, ancestors: [{ _id, name, slug }], level: 1 });
    }
    await Category.collection.insertMany(categories);
    const brands = rows(200, i => ({ name: 'Brand ' + i, slug: 'brand-' + i, order: i,
        country: i % 2 ? 'IN' : 'US', isFeatured: i % 5 === 0, labels: ['group' + i % 20],
        status: { isActive: true, isVerified: true }, metrics: { productCount: 50, totalViews: 0, popularityScore: i % 100 } }));
    await Brand.collection.insertMany(brands);
    const products = rows(10000, i => ({ name: 'Product ' + i, sku: 'SKU-' + i, categoryId: categories[i % 500]._id,
        brandId: brands[i % 200]._id, price: { amountMinor: 3500 + i, currency: 'INR' }, fulfillment: 'made_to_order' }));
    await Product.collection.insertMany(products);
    return { users, categories, brands, products };
}

async function plan(label, query) {
    const { executionStats: stats, queryPlanner } = await query.explain('executionStats');
    const indexes = new Set();
    function walk(node) {
        if (!node || typeof node !== 'object') return;
        if (node.indexName) indexes.add(node.indexName);
        for (const child of Object.values(node)) walk(child);
    }
    walk(queryPlanner.winningPlan);
    if (label === 'brandList') expect(stats.totalDocsExamined).toBeLessThanOrEqual(20);
    record('PLAN', label, [...indexes].join('+') || 'COLLSCAN', stats.nReturned,
        stats.totalDocsExamined, stats.totalKeysExamined);
}

it('measures warmed HTTP p95s and records query plans on a disposable replica', async () => {
    const { users, categories, brands, products } = await seed();
    const { version } = await Product.db.db.admin().command({ buildInfo: 1 });
    record('HOST', process.version, version, os.platform(), os.release(), os.cpus()[0].model,
        os.cpus().length, Math.round(os.totalmem() / 2 ** 30));
    const visible = await productsService.visibleQuery({ deletedAt: null }, false, null);
    const publicBrands = await brandsService.visibleQuery({ deletedAt: null }, false, null);
    await plan('parent', Category.find({ parentId: categories[0]._id, deletedAt: null }).sort({ order: 1 }));
    await plan('ancestor', Category.find({ 'ancestors._id': categories[0]._id }));
    await plan('slug', Category.find({ slug: 'category-42' }));
    await plan('brandList', Brand.find(publicBrands).sort({ order: 1, _id: 1 }).limit(20));
    await plan('brandText', Brand.find({ ...publicBrands, $text: { $search: 'group1' } }));
    await plan('productList', Product.find(visible).sort({ _id: -1 }).limit(20));
    await plan('productTotal', Product.find(visible).select('_id'));
    await plan('sku', Product.find({ sku: 'SKU-500' }));
    await plan('byCategory', Product.find({ categoryId: categories[0]._id, deletedAt: null }));
    await plan('byBrand', Product.find({ brandId: brands[0]._id, deletedAt: null }));
    await plan('email', User.find({ email: '123@example.test' }));
    await plan('expiry', RefreshToken.find({ expiresAt: { $lt: new Date() } }));

    const auth = 'Bearer ' + signAccessToken(users[0]);
    const base = '/api/v1/';
    const targets = [
        ['products', 300, () => api.get(base + 'products').expect(200)],
        ['brands', 250, () => api.get(base + 'brands').expect(200)],
        ['detail', 200, i => api.get(base + 'products/' + products[i * 197]._id).expect(200)],
        ['tree', 500, () => api.get(base + 'categories/tree/full').expect(200)],
        ['create', 750, i => api.post(base + 'products').set('Authorization', auth).send({
            name: 'New part', sku: 'NEW-' + i, categoryId: categories[i]._id, brandId: brands[i]._id
        }).expect(201)]
    ];
    for (const [name, target, run] of targets) {
        const times = [];
        for (let i = 0; i < 45; i++) {
            const start = performance.now();
            const { body } = await run(i);
            if (i >= 5) times.push(performance.now() - start);
            expect(body.success).toBe(true);
            if (name === 'tree') expect(body.data.flatMap(root => [root, ...root.children])).toHaveLength(500);
            if (name === 'products' || name === 'brands') expect(body.data).toHaveLength(20);
        }
        times.sort((a, b) => a - b);
        const p95 = times[Math.ceil(times.length * 0.95) - 1];
        record('LATENCY', name, times[19].toFixed(2), p95.toFixed(2), times.at(-1).toFixed(2));
        expect.soft(p95).toBeLessThan(target);
    }
    writeFileSync('catalog-performance.log', measurements.join('\n') + '\n');
    process.stdout.write(measurements.join('\n') + '\n');
    expect(await checkCatalog()).toMatchObject({ valid: true, productsChecked: 10045 });
});
