import { mkdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { NODE_ENV, MAIL_FROM, RESEND_API_KEY } from '../../config/env.js';
import { logger } from '../../config/logger.js';

// Test mail never reaches the network, even with credentials in the host environment.
export const outbox = [];
export const mailer = {
    async send(message) {
        if (NODE_ENV === 'test') return outbox.push(message);
        if (NODE_ENV === 'development' && !RESEND_API_KEY) {
            await mkdir('.local-mail', { recursive: true, mode: 0o700 });
            return writeFile('.local-mail/' + randomUUID() + '.json', JSON.stringify(message),
                { mode: 0o600, flag: 'wx' });
        }
        const response = await fetch('https://api.resend.com/emails', {
            method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
            headers: { Authorization: 'Bearer ' + RESEND_API_KEY, 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...message, from: MAIL_FROM })
        });
        if (!response.ok) throw new Error('Account email rejected');
    }
};

// Do not expose provider timing or failures to public recovery callers.
// Links can be requested again. Never log a recipient, a token or provider data.
export function deliver(message) {
    void mailer.send(message).catch(() => logger.warn('[MAIL] Account email delivery failed; retry available'));
}
