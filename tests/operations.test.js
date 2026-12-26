import { productsService } from '../src/module/products/products.service.js';
import { it, expect, vi, inject } from 'vitest';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import request from 'supertest';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { useDatabase } from './database.js';
import { shutdownHandler } from '../src/shutdown.js';

useDatabase();

it('OPS-05/06/07 readiness recovers without restart', async () => {
    const db = mongoose.connection.db;
    const spy = vi.spyOn(db, 'admin').mockImplementationOnce(() => { throw new Error('private'); });
    try {
        await request(app).get('/health/ready').expect(503);
        await request(app).get('/health/live').expect(200);
        await request(app).get('/health/ready').expect(200);
    } finally { spy.mockRestore(); }
});

it('OPS-09 records correlated JSON without exception, URL, headers or payload', async () => {
    const failure = vi.spyOn(productsService, 'findAll').mockRejectedValueOnce(new Error('private'));
    const output = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
        await request(app).get('/api/v1/products').set('Origin', 'https://private.invalid').expect(403);
        const result = await request(app).get('/api/v1/products?search=private')
            .set('X-Test', 'private').expect(500);
        const lines = output.mock.calls.map(([line]) => JSON.parse(line));
        expect(lines).toContainEqual(expect.objectContaining({
            event: 'http.request', requestId: result.body.error.requestId, method: 'GET',
            status: 500, code: 'ERR_INTERNAL', durationMs: expect.any(Number), timestamp: expect.any(String)
        }));
        expect(JSON.stringify(lines)).not.toContain('private');
        expect(result.headers['x-request-id']).toBe(result.body.meta.requestId);
    } finally { failure.mockRestore(); output.mockRestore(); }
});

it('OPS-08 drains a pending request before disconnecting once', async () => {
    let finish;
    const received = new Promise(resolve => {
        finish = resolve;
    });
    const server = createServer((req, res) => finish(res)).listen(0, '127.0.0.1');
    await once(server, 'listening');
    const reply = fetch('http://127.0.0.1:' + server.address().port);
    const response = await received;
    const disconnect = vi.fn();
    const exit = vi.fn();
    const stop = shutdownHandler(server, { disconnect, exit });
    const done = stop('SIGINT');
    expect(stop('SIGTERM')).toBe(done);
    expect(server.listening).toBe(false);
    expect(disconnect).not.toHaveBeenCalled();
    response.end('complete');
    expect(await (await reply).text()).toBe('complete');
    await done;
    expect(disconnect).toHaveBeenCalledOnce();
    expect(exit).toHaveBeenCalledWith(0);
});

it('OPS-08 enforces a hard stop for a stalled drain', async () => {
    const server = { close: vi.fn(), closeAllConnections: vi.fn() };
    const code = await new Promise(exit => shutdownHandler(server, { exit, timeout: 10 })('SIGTERM'));
    expect(code).toBe(1);
    expect(server.closeAllConnections).toHaveBeenCalledOnce();
});

it('identifies a port conflict without logging credentials or driver messages', async () => {
    const occupied = createServer().listen(0);
    await once(occupied, 'listening');
    const port = occupied.address().port;
    const uri = new URL(inject('testMongoUri'));
    uri.pathname = '/' + mongoose.connection.name;
    const child = fork('server.js', [], { silent: true, execArgv: [],
        env: { ...process.env, PORT: String(port), MONGO_URI: uri.href } });
    let output = '';
    child.stderr.on('data', data => { output += data; });
    try {
        expect((await once(child, 'close'))[0]).toBe(1);
        expect(JSON.parse(output)).toMatchObject({
            event: 'server.startup_failed', stage: 'listen', code: 'EADDRINUSE', port
        });
        expect(output).not.toContain(uri.href);
    } finally {
        occupied.close();
        if (child.exitCode === null) child.kill();
    }
});

it('OPS-01/08 starts the real bootstrap, serves probes and exits cleanly', async () => {
    const socket = createServer().listen(0, '127.0.0.1');
    await once(socket, 'listening');
    const port = socket.address().port;
    await new Promise(resolve => socket.close(resolve));
    const uri = new URL(inject('testMongoUri'));
    uri.pathname = '/' + mongoose.connection.name;
    const child = fork('tests/fixtures/boot.mjs', [], { silent: true, execArgv: [],
        env: { ...process.env, PORT: String(port), MONGO_URI: uri.href, LOG_LEVEL: 'info' } });
    const exited = once(child, 'close');
    let output = '';
    child.stderr.on('data', data => { output += data; });
    child.stdout.on('data', data => { output += data; });
    try {
        await vi.waitFor(() => expect(output).toContain('server.listening'), { timeout: 30000 });
        const api = request('http://127.0.0.1:' + port);
        await api.get('/health/live').expect(200);
        await api.get('/health/ready').expect(200);
        await api.get('/api/v1/products/507f1f77bcf86cd799439011').expect(404);
        if (process.platform === 'win32') child.send('stop');
        else child.kill('SIGTERM');
        expect((await exited)[0]).toBe(0);
        expect(output).toContain('server.closed');
        expect(output).not.toContain('507f1f77bcf86cd799439011');
        expect(output).toContain('/products/:id');
    } finally {
        if (child.exitCode === null) child.kill();
    }
}, 45000);
