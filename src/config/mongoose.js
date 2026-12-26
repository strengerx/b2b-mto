import { logger } from './logger.js';
import mongoose from 'mongoose';
import { MONGO_URI, NODE_ENV, MONGO_POOL_SIZE } from './env.js';

mongoose.set('strictQuery', true);

export function assertTransactionSupport(hello) {
    const router = hello.msg === 'isdbgrid';
    if ((!hello.setName && !router) || !hello.isWritablePrimary ||
        !hello.logicalSessionTimeoutMinutes || !(hello.maxWireVersion >= (router ? 8 : 7))) {
        throw new Error('Transactions require a writable MongoDB replica set or sharded cluster with sessions');
    }
}

export const connectDB = async (uri = MONGO_URI) => {
    try {
        const conn = await mongoose.connect(uri, {
            autoIndex: NODE_ENV !== 'production',
            maxPoolSize: MONGO_POOL_SIZE,
            serverSelectionTimeoutMS: 5000,
            socketTimeoutMS: 45000,
        });

        assertTransactionSupport(await conn.connection.db.admin().command({ hello: 1 }));
        logger.info(`🟢 MongoDB connected: ${conn.connection.host}`);
        return conn;
    } catch (err) {
        await mongoose.disconnect();
        console.error('🔴 MongoDB connection failed:', err);
        throw err; // let server bootstrap handle crash
    }
};

mongoose.connection.on('disconnected', () => {
    logger.info('⚠ MongoDB disconnected');
});

mongoose.connection.on('reconnected', () => {
    logger.info('🟢 MongoDB reconnected');
});

mongoose.connection.on('error', (err) => {
    console.error('❌ MongoDB runtime error:', err);
});
