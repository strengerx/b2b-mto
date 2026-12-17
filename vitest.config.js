import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        env: {
            MONGO_URI: 'mongodb://127.0.0.1:1/test',
            JWT_ACCESS_SECRET: 'unit-test-access-secret',
            JWT_REFRESH_SECRET: 'unit-test-refresh-secret'
        }
    }
});
