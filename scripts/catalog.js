import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { checkCatalog } from '../src/module/catalog/catalog.integrity.service.js';
import { reconcile } from '../src/module/catalog/catalog.reconciliation.service.js';

dotenv.config({ quiet: true });
const [command, mode, ...extra] = process.argv.slice(2);
const check = command === 'check' && mode === undefined;
const repair = command === 'reconcile' && ['--dry-run', '--execute'].includes(mode);
try {
    if (extra.length || !(check || repair))
        throw new Error('Use check, reconcile --dry-run or reconcile --execute');
    if (!process.env.MONGO_URI) throw new Error('MONGO_URI required');
    await mongoose.connect(process.env.MONGO_URI, { autoIndex: false, autoCreate: false });
    const result = check ? { report: await checkCatalog() } : await reconcile({ execute: mode === '--execute' });
    console.log(JSON.stringify(result, null, 2));
    if (!result.report.valid) process.exitCode = 2;
} catch (error) {
    console.error(error.message.replace(/mongodb(?:\+srv)?:\/\/\S+/gi, '[database URI]'));
    process.exitCode = 1;
} finally {
    await mongoose.disconnect();
}
