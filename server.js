import http from 'node:http';
import { once } from 'node:events';
import { ensureAccountIndexes } from './src/module/auth/account.actions.js';
import app from './src/app.js';
import { PORT, NODE_ENV } from './src/config/env.js';
import { connectDB } from './src/config/mongoose.js';
import { logger } from './src/config/logger.js';
import { shutdownHandler } from './src/shutdown.js';

let stage = 'database';
try {
    await connectDB();
    stage = 'account_indexes';
    await ensureAccountIndexes();
    stage = 'listen';
    const server = http.createServer(app);
    const shutdown = shutdownHandler(server);
    server.listen(PORT);
    await once(server, 'listening');
    for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => shutdown(signal));
    for (const event of ['unhandledRejection', 'uncaughtException']) {
        process.on(event, () => {
            logger.error('server.fatal', { reason: event });
            shutdown(event, 1);
        });
    }
    logger.info('server.listening', { port: PORT, environment: NODE_ENV });
} catch (error) {
    // Driver messages can contain connection strings; log only known error codes.
    const code = ['EADDRINUSE', 'EACCES', 'EADDRNOTAVAIL', 'ECONNREFUSED'].includes(error?.code)
        || Number.isInteger(error?.code) ? error.code : 'UNKNOWN';
    logger.error('server.startup_failed', { stage, code, ...(stage === 'listen' && { port: PORT }) });
    process.exit(1);
}
