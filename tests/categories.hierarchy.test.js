import { expect, it } from 'vitest';
import { useDatabase } from './database.js';
import Category from '../src/module/categories/categories.model.js';
import { categoryService } from '../src/module/categories/categories.service.js';

useDatabase(Category);

async function create(slug, parentId, name = slug) {
    const result = await categoryService.create({ name, slug, parentId });
    return result.data._id;
}

it('promotes children and rebuilds deeper breadcrumbs without touching sibling branches', async () => {
    const root = await create('root');
    const removed = await create('removed', root);
    const child = await create('child', removed);
    const leaf = await create('leaf', child);
    const sibling = await create('sibling', root);
    const before = await Category.findById(sibling).lean();

    await expect(categoryService.deleteWithCascade(removed, 'unknown')).rejects.toMatchObject({ statusCode: 400 });
    expect((await Category.findById(removed)).deletedAt).toBeNull();
    expect((await Category.findById(child)).parentId).toEqual(removed);

    await categoryService.deleteWithCascade(removed, 'moveUp');
    const promoted = await Category.findById(child);
    const descendant = await Category.findById(leaf);
    expect(promoted.parentId).toEqual(root);
    expect(promoted.ancestors.map(a => a._id)).toEqual([root]);
    expect(promoted.level).toBe(1);
    expect(descendant.parentId).toEqual(child);
    expect(descendant.ancestors.map(a => a._id)).toEqual([root, child]);
    expect(descendant.level).toBe(2);
    expect((await Category.findById(removed)).deletedAt).toBeInstanceOf(Date);
    expect(await Category.findById(sibling).lean()).toEqual(before);
});

it('rolls back deletion and reparenting on a sibling name conflict', async () => {
    const root = await create('conflict-root');
    const parent = await create('conflict-parent', root);
    await create('existing', root, 'Shared name');
    const child = await create('promoted', parent, 'Shared name');
    await expect(categoryService.deleteWithCascade(parent, 'moveUp')).rejects.toMatchObject({ code: 11000 });
    expect((await Category.findById(parent)).deletedAt).toBeNull();
    expect((await Category.findById(child)).parentId).toEqual(parent);
});

it('rejects query updates assigning a descendant as parent', async () => {
    const root = await create('guard-root');
    const child = await create('guard-child', root);
    await expect(Category.findByIdAndUpdate(root, { parentId: child })).rejects.toThrow(/circular/i);
});

it('allows query validation when assigning a valid parent', async () => {
    const root = await create('valid-root');
    const child = await create('valid-child');
    const result = await Category.findByIdAndUpdate(child, { parentId: root },
        { runValidators: true, returnDocument: 'after' });
    expect(result.parentId).toEqual(root);
    expect(result.level).toBe(1);
    expect(result.ancestors.map(a => a._id)).toEqual([root]);
});
