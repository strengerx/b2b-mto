import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../src/app.js';
import { User } from '../src/module/users/users.model.js';
import { RefreshToken } from '../src/module/auth/tokens/rft.model.js';
import { rotateRefreshToken } from '../src/module/auth/tokens/rft.service.js';

describe('Cookie sessions', () => {
    let database;
    const auth = '/api/v1/auth';
    const password = 'SessionTest123';

    beforeAll(async () => {
        database = await MongoMemoryServer.create({ instance: { storageEngine: 'wiredTiger' } });
        await mongoose.connect(database.getUri());
        await RefreshToken.init();
    }, 120000);

    afterAll(async () => {
        try { await mongoose.disconnect(); }
        finally { await database?.stop(); }
    });

    async function session(email) {
        const user = await User.create({ email, password, name: 'Test user' });
        const agent = request.agent(app);
        await agent.post(auth + '/login').send({ email, password }).expect(200);
        const { body } = await agent.get('/api/v1/csrf-token').expect(200);
        return { user, agent, token: body.csrfToken };
    }

    it('requires CSRF on refresh and logout and permits both with the issued token', async () => {
        const { agent, token } = await session('csrf@example.test');
        for (const path of ['/refresh', '/logout']) {
            await agent.post(auth + path).expect(403);
            await agent.post(auth + path).set('X-CSRF-Token', 'invalid').expect(403);
        }
        await agent.post(auth + '/refresh').set('X-CSRF-Token', token).expect(200);
        await agent.post(auth + '/logout').set('X-CSRF-Token', token).expect(200);
        await agent.post(auth + '/refresh').set('X-CSRF-Token', token).expect(401);
    });

    it('does not issue sessions to a soft-deleted account', async () => {
        const { user, agent, token } = await session('deleted@example.test');
        await User.updateOne({ _id: user._id }, { deletedAt: new Date() });
        await agent.post(auth + '/login').send({ email: user.email, password }).expect(401);
        await agent.post(auth + '/refresh').set('X-CSRF-Token', token).expect(401);
    });

    it('permits at most one concurrent rotation and preserves the reuse-revocation policy', async () => {
        const { user, agent, token } = await session('rotation@example.test');
        const responses = await Promise.all([1, 2].map(() =>
            agent.post(auth + '/refresh').set('X-CSRF-Token', token)
        ));
        expect(responses.map(response => response.status).sort()).toEqual([200, 401]);
        expect(await RefreshToken.countDocuments({ userId: user._id, revokedAt: null })).toBe(0);
    });

    it('preserves the current token if its replacement cannot be written', async () => {
        const userId = new mongoose.Types.ObjectId();
        const expiresAt = new Date(Date.now() + 60000);
        await RefreshToken.create(['current', 'taken'].map(jti => ({ userId, jti, expiresAt })));
        await expect(rotateRefreshToken({ userId, oldJti: 'current', newJti: 'taken', expiresAt }))
            .rejects.toMatchObject({ code: 11000 });
        const rotated = await rotateRefreshToken({ userId, oldJti: 'current', newJti: 'next', expiresAt });
        expect(rotated.jti).toBe('next');
    });
});
