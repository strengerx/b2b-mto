import { expect, inject, it } from 'vitest';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import mongoose from 'mongoose';
import request from 'supertest';
import { openTestDatabase } from './database.js';
import app from '../src/app.js';
import { User } from '../src/module/users/users.model.js';
import Category from '../src/module/categories/categories.model.js';
import Brand from '../src/module/brands/brands.model.js';
import { Product } from '../src/module/products/products.model.js';
import { productsService } from '../src/module/products/products.service.js';
import { categoryService } from '../src/module/categories/categories.service.js';
import { reconcile } from '../src/module/catalog/catalog.reconciliation.service.js';
import { signAccessToken } from '../src/shared/security/jwt.js';

// Quiescent synthetic data only. Do not use a single BSON document for production backups.
it('OPS-10/11 restores a disk backup to a fresh database and verifies reads and integrity', async () => {
    const models = [User, Category, Brand, Product];
    const uri = inject('testMongoUri');
    const dir = await mkdtemp(join(tmpdir(), 'catalog-recovery-'));
    const file = join(dir, 'fixture.bson');
    const { BSON } = mongoose.mongo;
    let close;
    try {
        close = await openTestDatabase(uri, models);
        const source = mongoose.connection.name;
        const user = await User.create({ name: 'Recovery', email: 'restore@example.test', password: 'Fixture123' });
        const category = await Category.create({ name: 'Tools', slug: 'tools' });
        const brand = await Brand.create({ name: 'Workshop', slug: 'workshop' });
        const { data: product } = await productsService.create({
            name: 'Hammer', sku: 'HAMMER', categoryId: category.id, brandId: brand.id
        });
        const rows = {};
        const db = mongoose.connection.db;
        for (const { name } of await db.listCollections().toArray())
            rows[name] = await db.collection(name).find().toArray();
        await writeFile(file, BSON.serialize(rows), { mode: 0o600 });
        await close();
        close = null;

        const start = performance.now();
        close = await openTestDatabase(uri, []);
        expect(mongoose.connection.name).not.toBe(source);
        const restored = mongoose.connection.db;
        const backup = BSON.deserialize(await readFile(file));
        for (const [name, docs] of Object.entries(backup)) {
            await restored.createCollection(name);
            if (docs.length) await restored.collection(name).insertMany(docs);
            expect(await restored.collection(name).countDocuments()).toBe(rows[name].length);
        }
        for (const model of models) {
            await model.createIndexes();
            expect((await model.diffIndexes()).toCreate).toEqual([]);
        }
        const restoreMs = Math.round(performance.now() - start);
        expect(await categoryService.checkIntegrity()).toMatchObject({ valid: true, issues: 0 });
        expect(await reconcile()).toMatchObject({ repaired: 0, report: { valid: true, mismatches: 0, orphans: [] } });
        const me = await request(app).get('/api/v1/users/me').set('Authorization', 'Bearer ' + signAccessToken(user)).expect(200);
        expect(me.body.data._id).toBe(user.id);
        const result = await request(app).get('/api/v1/products/' + product._id).expect(200);
        expect(result.body.data.sku).toBe('HAMMER');
        console.info(JSON.stringify({ restoreMs, collections: Object.keys(backup).length }));
    } finally {
        await close?.();
        await rm(file, { force: true });
        await rm(dir, { recursive: true });
    }
}, 60000);
