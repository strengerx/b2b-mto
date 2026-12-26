import { expect, it } from 'vitest';
import { parseEnv } from '../src/config/env.js';
import mongoose from 'mongoose';
import { useDatabase } from './database.js';
import { assertTransactionSupport } from '../src/config/mongoose.js';

const valid = {
    MONGO_URI: 'mongodb://localhost:27017/catalog?replicaSet=rs0',
    JWT_ACCESS_SECRET: 'a'.repeat(32), JWT_REFRESH_SECRET: 'b'.repeat(32),
    CSRF_SECRET: 'c'.repeat(32)
};

it('ENV-01 rejects missing credentials without logging their values', () => {
    expect(() => parseEnv({ ...valid, JWT_ACCESS_SECRET: undefined })).toThrow(/JWT_ACCESS_SECRET/);
});

it.each([
    ['PORT', '0'], ['PORT', '65536'], ['MONGO_POOL_SIZE', 'abc'],
    ['ACCESS_TTL_SECONDS', '-1'], ['REFRESH_TTL_SECONDS', '0'], ['TRUST_PROXY_HOPS', 'true'],
    ['CORS_ALLOWED_ORIGINS', 'not json'], ['CORS_ALLOWED_ORIGINS', '["https://site.test/path"]'],
    ['MONGO_URI', 'http://example.test'], ['LOG_LEVEL', 'verbose'], ['COOKIE_SAME_SITE', 'none']
])('ENV-02 rejects invalid %s: %s', (key, value) => {
    expect(() => parseEnv({ ...valid, [key]: value })).toThrow(new RegExp(key));
});

it('ENV-03 parses trusted origins, port and production cookie defaults', () => {
    expect(parseEnv({ ...valid, NODE_ENV: 'production', PORT: '4000',
        PUBLIC_ORIGIN: 'https://api.example.test', MAIL_FROM: 'mail@example.test', RESEND_API_KEY: 'test-only',
        CORS_ALLOWED_ORIGINS: '["https://site.test"]' })).toMatchObject({
        PORT: 4000, COOKIE_SECURE: true, COOKIE_SAME_SITE: 'none',
        CORS_ALLOWED_ORIGINS: ['https://site.test']
    });
    expect(() => parseEnv({ ...valid, NODE_ENV: 'production', COOKIE_SECURE: 'false' }))
        .toThrow(/COOKIE_SECURE/);
});

it('ENV-05 refuses standalone MongoDB and accepts a transaction-capable router', () => {
    expect(() => assertTransactionSupport({ isWritablePrimary: true, maxWireVersion: 17 }))
        .toThrow(/replica set/);
    expect(() => assertTransactionSupport({ msg: 'isdbgrid', maxWireVersion: 17,
        logicalSessionTimeoutMinutes: 30, isWritablePrimary: true })).not.toThrow();
});

it('rejects short or shared secrets', () => {
    expect(() => parseEnv({ ...valid, CSRF_SECRET: 'short' })).toThrow(/CSRF_SECRET/);
    expect(() => parseEnv({ ...valid, JWT_REFRESH_SECRET: valid.JWT_ACCESS_SECRET })).toThrow(/distinct/);
});

useDatabase();

it('ENV-04 commits a transaction on the development connection path', async () => {
    const collection = await mongoose.connection.db.createCollection('transaction_check');
    await mongoose.connection.transaction(async session => {
        await collection.insertOne({ committed: true }, { session });
    });
    expect(await collection.countDocuments({ committed: true })).toBe(1);
});

it('requires production email settings and a trusted HTTPS origin', () => {
    const production = { ...valid, NODE_ENV: 'production' };
    expect(() => parseEnv(production)).toThrow(/RESEND_API_KEY/);
    expect(() => parseEnv({ ...production, RESEND_API_KEY: 'test-only', MAIL_FROM: 'mail@example.test',
        PUBLIC_ORIGIN: 'http://example.test' })).toThrow(/HTTPS/);
});
