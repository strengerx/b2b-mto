import { randomUUID } from 'node:crypto';
import { beforeAll, inject } from 'vitest';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/mongoose.js';

// Return a disposer only after all indexes are ready. Vitest runs the returned
// beforeAll cleanup after failed tests; a failed setup needs its own cleanup.
export async function openTestDatabase(uri, models) {
    const name = 'test_' + randomUUID().replaceAll('-', '');
    const url = new URL(uri);
    url.pathname = '/' + name;
    async function close() {
        try {
            if (mongoose.connection.readyState === 1 && mongoose.connection.name === name)
                await mongoose.connection.dropDatabase();
        } finally {
            await mongoose.connection.close();
        }
    }
    try {
        await connectDB(url.href);
        for (const model of models) await model.init();
        return close;
    } catch (error) {
        await close();
        throw error;
    }
}

export function useDatabase(...models) {
    beforeAll(() => openTestDatabase(inject('testMongoUri'), models));
}
