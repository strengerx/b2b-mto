import { afterEach, expect, it, vi } from 'vitest';

vi.mock('../src/config/env.js', () => ({
    NODE_ENV: 'production', LOG_LEVEL: 'warn', MAIL_FROM: 'accounts@example.test', RESEND_API_KEY: 'test-only'
}));
import { mailer, deliver } from '../src/module/auth/mail.js';
import { logger } from '../src/config/logger.js';

const message = { to: 'recipient@example.test', subject: 'Verify', text: 'test link' };
afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

it('sends the configured sender and plain text via the provider without following redirects', async () => {
    const send = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', send);
    await mailer.send(message);
    expect(send).toHaveBeenCalledWith('https://api.resend.com/emails', expect.objectContaining({
        method: 'POST', redirect: 'error', headers: { Authorization: 'Bearer test-only', 'Content-Type': 'application/json' }
    }));
    expect(JSON.parse(send.mock.calls[0][1].body)).toEqual({ ...message, from: 'accounts@example.test' });
});

it('reports rejected mail without logging the token, recipient or provider details', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 503 }));
    const warning = vi.spyOn(logger, 'warn').mockImplementation(() => {});
    deliver(message);
    await vi.waitFor(() => expect(warning).toHaveBeenCalledOnce());
    expect(JSON.stringify(warning.mock.calls)).not.toMatch(/recipient|test link|test-only/);
});
