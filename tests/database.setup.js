import { MongoMemoryReplSet } from 'mongodb-memory-server';

// Start one process before the workers, not a competing mongod per suite.
export default async function setup({ provide }) {
    const replica = new MongoMemoryReplSet({
        instanceOpts: [{ launchTimeout: 60000 }],
        replSet: { count: 1, storageEngine: 'wiredTiger' }
    });
    try {
        await replica.start();
        provide('testMongoUri', replica.getUri());
    } catch (error) {
        await replica.stop();
        throw error;
    }
    return async () => {
        if (!await replica.stop()) throw new Error('Test replica set failed to stop');
    };
}
