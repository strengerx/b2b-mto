import { randomUUID } from 'node:crypto';
import { beforeAll, afterAll, inject } from 'vitest';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/mongoose.js';

export function useDatabase(...models) {
    const name = 'test_' + randomUUID().replaceAll('-', '');
    beforeAll(async () => {
        const url = new URL(inject('testMongoUri'));
        url.pathname = '/' + name;
        await connectDB(url.href);
        for (const model of models) await model.init();
    });
    afterAll(async () => {
        try {
            if (mongoose.connection.readyState === 1 && mongoose.connection.name === name)
                await mongoose.connection.dropDatabase();
        } finally {
            await mongoose.disconnect();
        }
    });
}
