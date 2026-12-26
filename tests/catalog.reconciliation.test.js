import { reconcile } from '../src/module/catalog/catalog.reconciliation.service.js';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { beforeEach, expect, inject, it, vi } from 'vitest';
import { Types } from 'mongoose';
import { useDatabase } from './database.js';
import Category from '../src/module/categories/categories.model.js';
import Brand from '../src/module/brands/brands.model.js';
import { Product } from '../src/module/products/products.model.js';
import { productsService } from '../src/module/products/products.service.js';

useDatabase(Product, Category, Brand);
let category, brand, item;
beforeEach(async () => {
    await Product.deleteMany({});
    await Category.deleteMany({});
    await Brand.deleteMany({});
    category = await Category.create({ name: 'Tools', slug: 'tools' });
    brand = await Brand.create({ name: 'Maker', slug: 'maker' });
    item = { sku: 'A', name: 'Hinge', categoryId: category.id, brandId: brand.id };
});
const snapshot = async () => Promise.all([Category.find().lean(), Brand.find().lean(), Product.find().lean()]);

it('PRD-21/22/23/24 detects drift, counts direct non-deleted assignments and repairs idempotently', async () => {
    await Product.create([item, { ...item, sku: 'B', brandId: null, isActive: false },
        { ...item, sku: 'C', deletedAt: new Date() }]);
    await Category.collection.updateOne({ _id: category._id }, { $set: { 'metrics.productCount': -3 } });
    await Brand.collection.updateOne({ _id: brand._id }, { $unset: { 'metrics.productCount': 1 } });
    const before = await snapshot();
    const dry = await reconcile();
    expect(dry.report).toMatchObject({ categoriesChecked: 1, brandsChecked: 1, productsChecked: 2,
        mismatches: 2, valid: false, orphans: [] });
    expect(dry.report.details).toEqual(expect.arrayContaining([
        expect.objectContaining({ entity: 'category', storedCount: -3, actualCount: 2, difference: 5 }),
        expect.objectContaining({ entity: 'brand', actualCount: 1 })
    ]));
    expect(await snapshot()).toEqual(before);
    const result = await reconcile({ execute: true });
    expect(result.repaired).toBe(2);
    expect(result.report.valid).toBe(true);
    expect((await Category.findById(category.id)).metrics.productCount).toBe(2);
    expect((await Brand.findById(brand.id)).metrics.productCount).toBe(1);
    const after = await snapshot();
    expect((await reconcile({ execute: true })).repaired).toBe(0);
    expect(await snapshot()).toEqual(after);
});

it('reports missing and deleted targets without silently changing product assignments', async () => {
    await Product.create({ ...item, categoryId: new Types.ObjectId() });
    await Brand.updateOne({ _id: brand.id }, { deletedAt: new Date() });
    const before = await Product.find().lean();
    const { report } = await reconcile({ execute: true });
    expect(report.valid).toBe(false);
    expect(report.orphans).toEqual(expect.arrayContaining([
        expect.objectContaining({ entity: 'category', reason: 'missing' }),
        expect.objectContaining({ entity: 'brand', reason: 'deleted' })
    ]));
    expect(await Product.find().lean()).toEqual(before);
});

it('retries reconciliation if a legitimate product write commits after inspection', async () => {
    await Category.updateOne({ _id: category.id }, { 'metrics.productCount': 9 });
    const write = Category.bulkWrite.bind(Category);
    const spy = vi.spyOn(Category, 'bulkWrite').mockImplementationOnce(async (...args) => {
        await productsService.create(item);
        return write(...args);
    });
    try {
        const { report } = await reconcile({ execute: true });
        expect(report.valid).toBe(true);
        expect(await Product.countDocuments()).toBe(1);
        expect((await Category.findById(category.id)).metrics.productCount).toBe(1);
        expect((await Brand.findById(brand.id)).metrics.productCount).toBe(1);
    } finally { spy.mockRestore(); }
});

it('aborts category corrections when brand repair fails', async () => {
    await Product.create(item);
    const before = await snapshot();
    const spy = vi.spyOn(Brand, 'bulkWrite').mockRejectedValueOnce(new Error('brand write failed'));
    try { await expect(reconcile({ execute: true })).rejects.toThrow('brand write failed'); }
    finally { spy.mockRestore(); }
    expect(await snapshot()).toEqual(before);
});

it('requires explicit CLI execution and verifies repaired counts in a fresh process', async () => {
    const url = new URL(inject('testMongoUri'));
    url.pathname = '/' + Category.db.name;
    async function run(args, expected) {
        const options = { env: { ...process.env, MONGO_URI: url.href }, windowsHide: true };
        const result = await promisify(execFile)(process.execPath, ['scripts/catalog.js', ...args], options)
            .catch(error => error);
        expect(result.code ?? 0, result.stderr).toBe(expected);
        return result.stdout && JSON.parse(result.stdout);
    }
    await Product.create(item);
    const before = await snapshot();
    await run(['reconcile'], 1);
    await run(['reconcile', '--execute', '--dry-run'], 1);
    expect((await run(['check'], 2)).report.mismatches).toBe(2);
    expect((await run(['reconcile', '--dry-run'], 2)).repaired).toBe(0);
    expect(await snapshot()).toEqual(before);
    expect((await run(['reconcile', '--execute'], 0)).repaired).toBe(2);
    expect((await run(['check'], 0)).report.valid).toBe(true);
}, 60000);
