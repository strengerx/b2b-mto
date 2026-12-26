import mongoose from 'mongoose';
import { logger } from './config/logger.js';

export function shutdownHandler(server, { timeout = 10000, exit = process.exit, disconnect = () => mongoose.disconnect() } = {}) {
    let closing;
    return function shutdown(reason, code = 0) {
        if (closing) return closing;
        closing = (async () => {
            server.draining = true;
            logger.info('server.draining', { reason });
            const deadline = setTimeout(() => {
                logger.error('server.shutdown_timeout');
                server.closeAllConnections();
                exit(1);
            }, timeout);
            try {
                await new Promise((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
                await disconnect();
                logger.info('server.closed');
            } catch {
                logger.error('server.shutdown_failed');
                code = 1;
            } finally {
                clearTimeout(deadline);
            }
            exit(code);
        })();
        return closing;
    };
}
