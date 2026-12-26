import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { beforeEach, expect, inject, it, vi } from 'vitest';
import { Types } from 'mongoose';
import request from 'supertest';
import app from '../src/app.js';
import { useDatabase } from './database.js';
import Category from '../src/module/categories/categories.model.js';
import { categoryService as service } from '../src/module/categories/categories.service.js';
import { Product } from '../src/module/products/products.model.js';
import { User } from '../src/module/users/users.model.js';
import { signAccessToken } from '../src/shared/security/jwt.js';

useDatabase(Category, Product, User);
beforeEach(async () => {
    await Category.deleteMany({});
    await Product.deleteMany({});
});
const create = async (slug, parentId) => (await service.create({ slug, name: slug, parentId })).data;
const snapshot = () => Category.find().sort('_id').lean();
async function tree() {
    const root = await create('root');
    const child = await create('child', root.id);
    const leaf = await create('leaf', child.id);
    return { root, child, leaf };
}

it('CAT-01/02/03/04/05 checks parent links without trusting cached ancestry', async () => {
    const { root, child, leaf } = await tree();
    expect(root).toMatchObject({ level: 0, ancestors: [] });
    expect(child.ancestors.map(a => a.slug)).toEqual(['root']);
    await expect(create('missing', new Types.ObjectId())).rejects.toThrow();
    await Category.updateOne({ _id: leaf.id }, { ancestors: [] });
    for (const parentId of [root.id, leaf.id]) {
        await expect(service.updateById(root.id, { parentId })).rejects.toThrow();
    }
    await Category.updateOne({ _id: root.id }, { 'status.isActive': false });
    await expect(create('hidden', child.id)).rejects.toThrow();
});

it('CAT-06/07/08/09/10/11 validates the whole moved subtree and rebuilds stored paths', async () => {
    const { root, child, leaf } = await tree();
    const target = await create('target');
    const deep = await create('deep', target.id);
    const before = await snapshot();
    await expect(service.updateById(root.id, { parentId: deep.id })).rejects.toThrow();
    expect(await snapshot()).toEqual(before);
    await service.updateById(root.id, { parentId: target.id });
    await service.updateById(child.id, { name: 'Changed', slug: 'changed' });
    const moved = await Category.findById(leaf.id);
    expect(moved.level).toBe(3);
    expect(moved.ancestors.map(a => a.slug)).toEqual(['target', 'root', 'changed']);
    expect(moved.ancestors[2].name).toBe('Changed');
    await service.updateById(child.id, { parentId: null });
    expect(await Category.findById(leaf.id)).toMatchObject({ level: 1, ancestors: [{ slug: 'changed' }] });
    expect((await service.checkIntegrity()).valid).toBe(true);
});

it('CAT-12 rolls back a rename after descendant persistence fails', async () => {
    const { root } = await tree();
    const before = await snapshot();
    const spy = vi.spyOn(Category, 'bulkWrite').mockRejectedValueOnce(new Error('write failed'));
    try {
        await expect(service.updateById(root.id, { name: 'New' })).rejects.toThrow('write failed');
    } finally { spy.mockRestore(); }
    expect(await snapshot()).toEqual(before);
});

it('CAT-13/14 protects real product assignments regardless of cached counts', async () => {
    const { root, leaf } = await tree();
    const product = await Product.create({ name: 'Item', sku: 'item', categoryId: leaf.id });
    const before = await snapshot();
    for (const id of [root.id, leaf.id]) {
        for (const strategy of ['moveUp', 'archive']) {
            await expect(service.deleteWithCascade(id, strategy)).rejects.toMatchObject({ statusCode: 409 });
        }
    }
    expect(await snapshot()).toEqual(before);
    await Product.updateOne({ _id: product.id }, { deletedAt: new Date() });
    await expect(service.deleteById(root.id)).rejects.toMatchObject({ statusCode: 409 });
    await service.deleteWithCascade(root.id, 'archive');
    expect((await Category.findById(leaf.id)).status.isActive).toBe(false);
    expect((await service.checkIntegrity()).valid).toBe(true);
});

it('CAT-16 exposes an admin-only healthy report', async () => {
    await tree();
    const admin = await User.create({ name: 'Admin', email: 'admin@example.test', role: 'ADMIN', password: 'Password123' });
    const { body } = await request(app).get('/api/v1/categories/admin/integrity-check')
        .set('Authorization', 'Bearer ' + signAccessToken(admin)).expect(200);
    expect(body.data).toEqual({ checked: 3, valid: true, issues: 0, details: [] });
    const root = await Category.findOne({ slug: 'root' });
    const remove = () => request(app).delete('/api/v1/categories/' + root.id)
        .set('Authorization', 'Bearer ' + signAccessToken(admin));
    await remove().expect(409);
    await remove().query({ cascade: 'unknown' }).expect(422);
    await remove().query({ cascade: 'moveUp' }).expect(200);
    expect((await service.checkIntegrity()).valid).toBe(true);
});

it('CAT-17/20 flags broken relationships and leaves ambiguous records untouched', async () => {
    const { root, child, leaf } = await tree();
    await Category.updateOne({ _id: root.id }, { parentId: child.id });
    await Category.updateOne({ _id: leaf.id }, { parentId: new Types.ObjectId() });
    const before = await snapshot();
    const report = await service.checkIntegrity();
    expect(report.details.map(d => d.code)).toEqual(expect.arrayContaining(['CYCLE', 'MISSING_PARENT']));
    expect((await service.repair({ execute: true })).changes).toEqual([]);
    expect(await snapshot()).toEqual(before);
});

it('CAT-18 serializes opposing moves', async () => {
    const a = await create('alpha');
    const b = await create('beta');
    const moves = await Promise.allSettled([service.updateById(a.id, { parentId: b.id }),
        service.updateById(b.id, { parentId: a.id })]);
    expect(moves.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    expect((await service.checkIntegrity()).valid).toBe(true);
});

it('CAT-19 builds a 100-category tree with one find', async () => {
    const root = await create('root');
    await Category.insertMany(Array.from({ length: 99 }, (_, i) => ({
        name: 'child' + i, slug: 'slug' + i, parentId: root.id, order: 99 - i,
        ancestors: [{ _id: root._id, name: root.name, slug: root.slug }], level: 1
    })));
    const spy = vi.spyOn(Category, 'find');
    try {
        const { data } = await service.getFullTree();
        expect(data[0].children).toHaveLength(99);
        expect(data[0].children[0].order).toBe(1);
        expect(spy).toHaveBeenCalledTimes(1);
    } finally { spy.mockRestore(); }
});

it('CAT-17/20/21 plans, backs up, repairs, rechecks and rolls back derived fields', async () => {
    const { leaf } = await tree();
    const ancestors = leaf.ancestors.toObject().reverse();
    ancestors[0].name = 'Stale';
    ancestors[1].slug = 'wrong';
    await Category.updateOne({ _id: leaf.id }, { ancestors, level: 0, 'metrics.productCount': 42 });
    const before = await snapshot();
    const plan = await service.repair();
    expect(plan.changes).toHaveLength(1);
    expect(plan.report.details.map(d => d.code)).toEqual(expect.arrayContaining([
        'ANCESTOR_ORDER', 'STALE_NAME', 'STALE_SLUG', 'INVALID_LEVEL', 'PRODUCT_COUNT'
    ]));
    expect(await snapshot()).toEqual(before);
    const result = await service.repair({ execute: true });
    expect(result.report.valid).toBe(true);
    expect((await service.repair({ execute: true })).changes).toEqual([]);
    const restored = await service.rollbackRepair(result.backupId);
    expect(restored.report.valid).toBe(false);
    expect(await snapshot()).toEqual(before);
});

it('CAT-17 detects unavailable parents, duplicate references and excessive depth without auto-moving nodes', async () => {
    const { root, child, leaf } = await tree();
    const bottom = await create('bottom', leaf.id);
    const extra = await create('extra');
    await Category.updateOne({ _id: extra.id }, { parentId: bottom.id });
    await Category.updateOne({ _id: leaf.id }, { ancestors: [child.ancestors[0], child.ancestors[0]] });
    const codes = async () => (await service.checkIntegrity()).details.map(d => d.code);
    expect(await codes()).toEqual(expect.arrayContaining(['EXCESSIVE_DEPTH', 'DUPLICATE_ANCESTOR', 'ANCESTOR_MISMATCH']));
    await Category.updateOne({ _id: root.id }, { 'status.isActive': false });
    expect(await codes()).toContain('INACTIVE_PARENT');
    await Category.updateOne({ _id: root.id }, { deletedAt: new Date() });
    expect(await codes()).toContain('DELETED_PARENT');
    expect((await service.repair()).changes).toEqual([]);
});

it('CAT-15/22 protects derived data and only accepts safe counter values', async () => {
    const root = await create('root');
    await expect(service.updateById(root.id, { metrics: { productCount: 99 } })).rejects.toThrow();
    await expect(service.syncProductCount(root.id, 0.5)).rejects.toThrow();
    await expect(service.decrementProductCount(root.id, -1)).rejects.toThrow();
    expect((await service.incrementProductCount(root.id)).data.metrics.productCount).toBe(1);
    expect((await service.decrementProductCount(root.id)).data.metrics.productCount).toBe(0);
    await expect(service.decrementProductCount(root.id)).rejects.toThrow();
});

it('runs the maintenance CLI with explicit modes and refuses stale rollback', async () => {
    const url = new URL(inject('testMongoUri'));
    url.pathname = '/' + Category.db.name;
    async function run(args, expected) {
        const options = { env: { ...process.env, MONGO_URI: url.href }, windowsHide: true };
        const result = await promisify(execFile)(process.execPath, ['scripts/categories.js', ...args], options)
            .catch(error => error);
        expect(result.code ?? 0, result.stderr).toBe(expected);
        return result.stdout && JSON.parse(result.stdout);
    }
    const root = await create('root');
    await Category.updateOne({ _id: root.id }, { level: 2 });
    await run(['repair'], 1);
    await run(['repair', '--execute', '--dry-run'], 1);
    expect((await run(['check'], 2)).report.valid).toBe(false);
    expect((await run(['repair', '--dry-run'], 2)).changes).toHaveLength(1);
    expect((await Category.findById(root.id)).level).toBe(2);
    const first = await run(['repair', '--execute'], 0);
    expect((await run(['repair', '--rollback', first.backupId], 2)).restored).toBe(1);
    const second = await run(['repair', '--execute'], 0);
    await service.updateById(root.id, { name: 'Newer' });
    await run(['repair', '--rollback', second.backupId], 1);
    expect((await Category.findById(root.id)).name).toBe('Newer');
    expect((await run(['check'], 0)).report.valid).toBe(true);
}, 60000);

it('derives new paths from parent links even when cached parent levels are wrong', async () => {
    const root = await create('root');
    await Category.updateOne({ _id: root.id }, { level: 2 });
    const child = await create('child', root.id);
    expect(child.level).toBe(1);
    expect(child.ancestors.map(a => a.slug)).toEqual(['root']);
});
