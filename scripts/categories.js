import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { categoryService } from '../src/module/categories/categories.service.js';

dotenv.config({ quiet: true });
const [command, mode, backupId, ...extra] = process.argv.slice(2);
const check = command === 'check' && mode === undefined;
const repair = command === 'repair' && ['--dry-run', '--execute'].includes(mode) && !backupId;
const rollback = command === 'repair' && mode === '--rollback' && Boolean(backupId);
try {
    if (extra.length || !(check || repair || rollback))
        throw new Error('Use check, repair --dry-run, repair --execute or repair --rollback <backup-id>');
    if (!process.env.MONGO_URI) throw new Error('MONGO_URI required');
    await mongoose.connect(process.env.MONGO_URI, { autoIndex: false, autoCreate: false });
    let result;
    if (check) result = { report: await categoryService.checkIntegrity() };
    else if (rollback) result = await categoryService.rollbackRepair(backupId);
    else result = await categoryService.repair({ execute: mode === '--execute' });
    console.log(JSON.stringify(result, null, 2));
    if (!result.report.valid) process.exitCode = 2;
} catch (error) {
    console.error(error.message.replace(/mongodb(?:\+srv)?:\/\/\S+/gi, '[database URI]'));
    process.exitCode = 1;
} finally {
    await mongoose.disconnect();
}
