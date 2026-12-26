import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        globalSetup: ['./tests/database.setup.js'],
        minWorkers: 1,
        maxWorkers: 2,
        hookTimeout: 60000,
        testTimeout: 30000,
        teardownTimeout: 30000,
        env: {
            NODE_ENV: 'test',
            LOG_LEVEL: 'error',
            CSRF_SECRET: 'test-csrf-secret-not-for-production',
            MONGO_URI: 'mongodb://127.0.0.1:1/test',
            JWT_ACCESS_SECRET: 'unit-test-access-secret-not-for-production',
            JWT_REFRESH_SECRET: 'unit-test-refresh-secret-not-for-production'
        }
    }
});
