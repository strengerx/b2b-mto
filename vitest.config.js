import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        globalSetup: ['./tests/database.setup.js'],
        maxWorkers: 2,
        coverage: {
            provider: 'v8', reportOnFailure: true,
            include: ['src/**/*.js'],
            reporter: ['text', 'json-summary', 'json'],
            thresholds: {
                statements: 85, branches: 80,
                'src/**/*.service.js': { statements: 90, perFile: true },
                'src/shared/services/BaseService.js': { statements: 90 },
                'src/module/**/*.{actions,associations,hierarchy,maintenance,visibility}.js': {
                    statements: 90, perFile: true
                }
            }
        },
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
