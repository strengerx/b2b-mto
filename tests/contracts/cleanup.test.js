import { expect, inject, it } from 'vitest';
import mongoose from 'mongoose';
import { openTestDatabase } from '../database.js';

it('drops only the disposable database after a failed setup or test body', async () => {
    const uri = inject('testMongoUri');
    const observer = await mongoose.createConnection(uri).asPromise();
    const names = [];
    async function seed() {
        names.push(mongoose.connection.name);
        await mongoose.connection.collection('fixture').insertOne({ test: true });
    }
    try {
        await expect(openTestDatabase(uri, [{ async init() {
            await seed();
            throw new Error('index setup failed');
        } }])).rejects.toThrow('index setup failed');
        const dispose = await openTestDatabase(uri, [{ init: seed }]);
        await expect((async () => {
            try { throw new Error('test failed'); }
            finally { await dispose(); }
        })()).rejects.toThrow('test failed');
        expect(new Set(names).size).toBe(2);
        const databases = await observer.db.admin().listDatabases();
        expect(databases.databases.filter(db => names.includes(db.name))).toEqual([]);
        expect(mongoose.connection.readyState).toBe(0);
    } finally { await observer.close(); }
});
