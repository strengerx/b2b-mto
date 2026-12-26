import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFileSync } from 'node:fs';
import { expect, inject, it } from 'vitest';
import mongoose from 'mongoose';
import { useDatabase } from '../database.js';
import Category from '../../src/module/categories/categories.model.js';

useDatabase(Category);
const { scripts } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url)));
const run = promisify(execFile);

it('DOC-06 runs documented checks, previews, corrections and category rollback', async () => {
    const uri = new URL(inject('testMongoUri'));
    uri.pathname = '/' + mongoose.connection.name;
    async function cli(expected, name, ...args) {
        const [node, ...entry] = scripts[name].split(' ');
        expect(node).toBe('node');
        const result = await run(process.execPath, [...entry, ...args], {
            env: { ...process.env, MONGO_URI: uri.href }
        }).catch(error => error);
        expect(result.code ?? 0, name + ': ' + result.stderr).toBe(expected);
        return JSON.parse(result.stdout);
    }
    await Category.collection.insertOne({
        name: 'Hardware', slug: 'hardware', status: { isActive: true }, parentId: null,
        ancestors: [], level: 2, metrics: { productCount: 3 }
    });
    await cli(2, 'catalog:check');
    await cli(2, 'catalog:reconcile', '--dry-run');
    await cli(0, 'catalog:reconcile', '--execute');
    await cli(0, 'catalog:check');
    await cli(2, 'categories:check');
    await cli(2, 'categories:repair', '--dry-run');
    const { backupId } = await cli(0, 'categories:repair', '--execute');
    await cli(0, 'categories:check');
    const reverted = await cli(2, 'categories:repair', '--rollback', backupId);
    expect(reverted.restored).toBe(1);
    expect((await Category.collection.findOne({})).level).toBe(2);
}, 60000);
