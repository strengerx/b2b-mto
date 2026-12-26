import { beforeEach, expect, it, vi } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { useDatabase } from './database.js';
import { User } from '../src/module/users/users.model.js';
import { RefreshToken } from '../src/module/auth/tokens/rft.model.js';
import { signAccessToken } from '../src/shared/security/jwt.js';
import { comparePassword } from '../src/shared/security/bcrypt.js';

useDatabase(User, RefreshToken);
const api = request(app);
const users = '/api/v1/users';
const auth = '/api/v1/auth';
const password = 'SamplePass123';
const replacement = { newPassword: 'NewPassword123', confirmPassword: 'NewPassword123' };
const bearer = user => ({ Authorization: 'Bearer ' + signAccessToken(user) });
const create = (name, role = 'CLIENT') => User.create({ name, role, email: name + '@example.test', password });
beforeEach(async () => {
    await User.deleteMany({});
    await RefreshToken.deleteMany({});
});
async function login(user) {
    const agent = request.agent(app);
    const { body } = await agent.post(auth + '/login').send({ email: user.email, password }).expect(200);
    const csrf = await agent.get('/api/v1/csrf-token').expect(200);
    return {
        headers: { Authorization: 'Bearer ' + body.data.accessToken },
        refresh: () => agent.post(auth + '/refresh').set('X-CSRF-Token', csrf.body.csrfToken)
    };
}

it('USR-04 through 09 / AUTH-08/09/14 validates account state transitions and invalidates both token types', async () => {
    const admin = bearer(await create('admin', 'ADMIN'));
    const user = await create('client');
    const url = users + '/' + user.id;
    const session = await login(user);
    for (const action of ['activate', 'deactivate']) {
        await api.patch(url + '/' + action).expect(401);
        await api.patch(url + '/' + action).set(session.headers).expect(403);
        await api.patch(url + '/' + action).set(admin).send({ isActive: true }).expect(422);
        await api.patch(users + '/bad/' + action).set(admin).expect(422);
    }
    await api.patch(url).set(admin).send({ role: 'SUPER_ADMIN' }).expect(422);
    await api.patch(url + '/deactivate').set(admin).expect(200);
    await api.patch(url + '/deactivate').set(admin).expect(409);
    await api.get(users + '/me').set(session.headers).expect(401);
    await api.post(auth + '/login').send({ email: user.email, password }).expect(401);
    await api.patch(url + '/activate').set(admin).expect(200);
    await session.refresh().expect(401);
    await api.get(users + '/me').set(session.headers).expect(401);
    const current = bearer(await User.findById(user.id));
    await api.patch(url).set(admin).send({ role: 'MANAGER' }).expect(200);
    await api.get(users + '/me').set(current).expect(401);
    await api.delete(url).set(admin).expect(200);
    await api.patch(url + '/activate').set(admin).expect(404);
    const restored = await api.post(url + '/restore').set(admin).expect(200);
    expect(restored.body.data.isActive).toBe(false);
    await api.patch(url + '/activate').set(admin).expect(200);
});

it('USR-10 prevents self-role changes and simultaneous removal of all eligible administrators', async () => {
    const first = await create('first', 'ADMIN');
    const self = users + '/' + first.id;
    await api.patch(self).set(bearer(first)).send({ role: 'CLIENT' }).expect(403);
    await api.delete(self).set(bearer(first)).expect(409);
    await api.patch(self + '/deactivate').set(bearer(first)).expect(409);
    await api.patch(users + '/me').set(bearer(first)).send({ email: 'pending@example.test' }).expect(409);
    const second = await create('second', 'ADMIN');
    const replies = await Promise.all([first, second].map(user =>
        api.delete(users + '/' + user.id).set(bearer(user))));
    expect(replies.map(r => r.status).sort()).toEqual([200, 409]);
    expect(await User.countDocuments({ deletedAt: null, isActive: true, role: 'ADMIN' })).toBe(1);
});

it('AUTH-01/02 requires confirmation and the current password, hashes once and ends sessions', async () => {
    const user = await create('change');
    const session = await login(user);
    const url = users + '/me/password';
    const change = body => api.patch(url).set(session.headers).send(body);
    await api.patch(url).expect(401);
    await change({ ...replacement, currentPassword: password, confirmPassword: 'WrongPass123' }).expect(422);
    await change({ ...replacement, currentPassword: 'WrongPass123' }).expect(401);
    await change({ ...replacement, currentPassword: password }).expect(200);
    await session.refresh().expect(401);
    await api.get(users + '/me').set(session.headers).expect(401);
    const saved = await User.findById(user.id).select('+password');
    expect(await comparePassword(replacement.newPassword, saved.password)).toBe(true);
    const { outbox } = await import('../src/module/auth/mail.js');
    expect(outbox.some(mail => mail.to === user.email && mail.subject.includes('password changed'))).toBe(true);
});

it('AUTH-03/04/05/12 expires links, resists replay and invalidates all old sessions after reset', async () => {
    const user = await create('reset');
    const session = await login(user);
    const forgot = email => api.post(auth + '/forgot-password').send({ email }).expect(200);
    const unknown = await forgot('unknown@example.test');
    const known = await forgot(user.email);
    expect(known.body.message).toBe(unknown.body.message);
    expect(known.body.data).toBeNull();
    const { outbox } = await import('../src/module/auth/mail.js');
    const token = () => outbox.at(-1).text.split('#').at(-1);
    const reset = value => api.post(auth + '/reset-password').send({ ...replacement, token: value });
    const expired = token();
    await User.db.collection('account_actions').updateMany({}, { $set: { expiresAt: new Date(0) } });
    await reset(expired).expect(400);
    await forgot(user.email);
    const valid = token();
    await api.post(auth + '/verify-email').send({ token: valid }).expect(400);
    const results = await Promise.all([reset(valid), reset(valid)]);
    expect(results.map(r => r.status).sort()).toEqual([200, 400]);
    await reset(valid).expect(400);
    await session.refresh().expect(401);
    await api.get(users + '/me').set(session.headers).expect(401);
    const saved = await User.findById(user.id).select('+password');
    expect(await comparePassword(replacement.newPassword, saved.password)).toBe(true);
});

it('AUTH-06/07/13 recovers from failed delivery and verifies pending registrations once', async () => {
    const email = 'pending@example.test';
    const { mailer, outbox } = await import('../src/module/auth/mail.js');
    const spy = vi.spyOn(mailer, 'send').mockRejectedValueOnce(new Error('delivery unavailable'));
    try {
        const registered = await api.post(users).send({ name: 'Pending', email, password }).expect(201);
        expect(registered.body.data.emailVerified).toBe(false);
        await api.post(auth + '/login').send({ email, password }).expect(401);
        const resend = () => api.post(auth + '/resend-verification').send({ email }).expect(200);
        await resend();
        const token = () => outbox.at(-1).text.split('#').at(-1);
        const verify = value => api.post(auth + '/verify-email').send({ token: value });
        const expired = token();
        await User.db.collection('account_actions').updateMany({}, { $set: { expiresAt: new Date(0) } });
        await verify(expired).expect(400);
        await resend();
        const valid = token();
        expect(JSON.stringify(await User.db.collection('account_actions').find().toArray())).not.toContain(valid);
        await verify(valid).expect(200);
        await verify(valid).expect(400);
        expect((await User.findOne({ email })).emailVerified).toBe(true);
    } finally { spy.mockRestore(); }
});

it('serves no-store confirmation pages and accepts the configured same-origin browser POST', async () => {
    const { outbox } = await import('../src/module/auth/mail.js');
    const { ensureAccountIndexes } = await import('../src/module/auth/account.actions.js');
    await ensureAccountIndexes();
    const indexes = await User.db.collection('account_actions').indexes();
    expect(indexes.some(index => index.key.expiresAt && index.expireAfterSeconds === 0)).toBe(true);
    const user = await create('editing');
    const old = bearer(user);
    await api.patch(users + '/me').set(old).send({ email: 'edited@example.test' }).expect(200);
    await api.get(users + '/me').set(old).expect(401);
    const url = new URL(outbox.at(-1).text.split(' ').at(-1));
    expect(url.searchParams.get('action')).toBe('verify');
    const page = await api.get(url.pathname + url.search).expect(200);
    expect(page.headers['cache-control']).toBe('no-store');
    expect(page.headers['referrer-policy']).toBe('no-referrer');
    expect(page.text).not.toContain(url.hash.slice(1));
    await api.get('/account/account.js').expect(200);
    await api.post(auth + '/verify-email').set('Origin', url.origin).send({ token: url.hash.slice(1) }).expect(200);
    await api.get(users + '/me').set(old).expect(401);
    expect((await User.findById(user.id)).emailVerified).toBe(true);
});

it('preserves legacy accounts and cancels outstanding recovery on role changes', async () => {
    const user = await create('legacy');
    await User.collection.updateOne({ _id: user._id }, { $unset: { sessionVersion: 1, emailVerified: 1 } });
    await api.get(users + '/me').set(bearer(user)).expect(200);
    const { outbox } = await import('../src/module/auth/mail.js');
    await api.post(auth + '/forgot-password').send({ email: user.email }).expect(200);
    const token = outbox.at(-1).text.split('#').at(-1);
    const admin = await create('manager', 'ADMIN');
    await api.patch(users + '/' + user.id).set(bearer(admin)).send({ role: 'STAFF' }).expect(200);
    await api.post(auth + '/reset-password').send({ token, ...replacement }).expect(400);
    await api.get(users + '/me').set(bearer(user)).expect(401);
});

it('rejects unexpected action fields and password input beyond the bcrypt byte limit', async () => {
    for (const route of ['forgot-password', 'resend-verification', 'verify-email', 'reset-password'])
        await api.post(auth + '/' + route).send({ email: 'person@example.test', extra: true }).expect(422);
    await api.post(users).send({ name: 'Long', email: 'long@example.test',
        password: 'Aa1' + 'x'.repeat(70) }).expect(422);
    await api.post(auth + '/reset-password').send({ token: 'a'.repeat(64), ...replacement,
        confirmPassword: 'NotMatching123' }).expect(422);
});
