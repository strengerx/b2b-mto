import config from '../vitest.config.js';

// Run separately against the preserved baseline. These assertions must turn green as fixes land.
export default { test: { ...config.test, include: ['tests/phase-00.probe.js'] } };
