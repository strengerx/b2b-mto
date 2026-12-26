import { expect, it, vi } from 'vitest';
import { useDatabase } from '../database.js';
import { User } from '../../src/module/users/users.model.js';
import { userService } from '../../src/module/users/users.service.js';
import Brand from '../../src/module/brands/brands.model.js';
import { brandsService } from '../../src/module/brands/brands.service.js';
import { verifyCredentials } from '../../src/module/auth/auth.service.js';
import { storeRefreshToken, rotateRefreshToken, revokeRefreshToken, revokeAllRefreshTokens } from '../../src/module/auth/tokens/rft.service.js';
import { checkCatalog } from '../../src/module/catalog/catalog.integrity.service.js';
import { reconcile } from '../../src/module/catalog/catalog.reconciliation.service.js';
import { Product } from '../../src/module/products/products.model.js';
import Category from '../../src/module/categories/categories.model.js';
import { categoryService } from '../../src/module/categories/categories.service.js';

useDatabase(User, Brand, Product, Category);
const password = 'Service123';
const identifier = 'member@example.test';

it('uses a stable compound index for the default public brand list', async () => {
    const indexes = await Brand.collection.indexes();
    expect(indexes.map(index => index.key)).toContainEqual({ deletedAt: 1, 'status.isActive': 1, order: 1, _id: 1 });
});

it('validates credential input and constraints before account lookup', async () => {
    for (const fields of [{ identifier: '' }, { identifier: 'a' }, { password: 'short' }, { constraints: { invalid: 'field' } }]) {
        await expect(verifyCredentials({ identifier, password, ...fields })).rejects.toMatchObject({ statusCode: 400 });
    }
    const user = await User.create({ name: 'Member', email: identifier, password });
    const found = await verifyCredentials({ identifier, password, constraints: { role: 'CLIENT' } });
    expect(found._id).toEqual(user._id);
    expect(found.password).toBeUndefined();
    expect((await userService.findByRole('CLIENT')).meta.total).toBe(1);
    expect((await userService.findByEmail(identifier.toUpperCase())).data.id).toBe(user.id);
    await userService.deleteById(user.id);
    expect((await userService.findByEmail(identifier)).data).toBeNull();
    expect((await userService.findByEmail(identifier, { includeDeleted: true })).data.id).toBe(user.id);
});

it('rejects incomplete refresh writes and tolerates missing or expired logout credentials', async () => {
    await expect(storeRefreshToken({})).rejects.toMatchObject({ statusCode: 500 });
    await expect(rotateRefreshToken({})).rejects.toMatchObject({ statusCode: 401 });
    await expect(revokeAllRefreshTokens()).resolves.toBeUndefined();
    await expect(revokeRefreshToken()).resolves.toBeUndefined();
    await expect(revokeRefreshToken('invalid')).resolves.toBeUndefined();
});

it('guards service-only filters, unsafe update operators and counters', async () => {
    await expect(brandsService.findAll({ includeDeleted: true })).rejects.toMatchObject({ statusCode: 403 });
    expect(() => brandsService.success(Promise.resolve(1))).toThrow('Unresolved');
    const { data } = await brandsService.create({ name: 'Sample', slug: 'sample' });
    for (const update of [{ $unset: { name: 1 } }, { $inc: { name: 1 } }, { $inc: { order: 0.5 } }])
        await expect(brandsService.updateAtomic(data.id, update)).rejects.toMatchObject({ statusCode: 422 });
    const session = await Brand.startSession();
    try {
        await brandsService.deleteById(data.id, { session });
        expect(session.inTransaction()).toBe(false);
    } finally { await session.endSession(); }
});

it('refuses incomplete or silently skipped catalog repairs', async () => {
    expect((await checkCatalog()).valid).toBe(true);
    const { data } = await categoryService.create({ name: 'Hardware', slug: 'hardware' });
    await categoryService.syncProductCount(data.id, 5);
    expect((await categoryService.getRootCategories()).data[0]._id).toEqual(data._id);
    const spy = vi.spyOn(Category, 'bulkWrite');
    try {
        spy.mockResolvedValueOnce({ matchedCount: 0 });
        await expect(reconcile({ execute: true })).rejects.toThrow('Incomplete catalog repair');
        spy.mockResolvedValueOnce({ matchedCount: 1 });
        await expect(reconcile({ execute: true })).rejects.toThrow('Catalog verification failed');
    } finally { spy.mockRestore(); }
    expect((await Category.findById(data.id)).metrics.productCount).toBe(5);
});
