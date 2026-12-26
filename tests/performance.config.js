import config from '../vitest.config.js';

export default { test: { ...config.test, disableConsoleIntercept: true, include: ['tests/performance/*.benchmarks.js'], testTimeout: 180000 } };
