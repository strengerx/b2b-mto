import http from 'node:http';
import { once } from 'node:events';
import { ensureAccountIndexes } from './src/module/auth/account.actions.js';
import app from './src/app.js';
import { PORT, NODE_ENV } from './src/config/env.js';
import { connectDB } from './src/config/mongoose.js';
import { logger } from './src/config/logger.js';
import { shutdownHandler } from './src/shutdown.js';

try {
    await connectDB();
    await ensureAccountIndexes();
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
} catch {
    logger.error('server.startup_failed');
    process.exit(1);
}
