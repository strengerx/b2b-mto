import { AppError } from '../errors/AppError.js';
import { conflict, forbidden } from '../errors/httpErrors.js';
import { listQuery, sortFields } from './listQuery.js';

const invalid = message => new AppError(message, 422, null, { code: 'ERR_VALIDATION' });

export class BaseService {
    constructor(model, options = {}) {
        this.model = model;
        this.searchFields = options.searchFields ?? [];
        this.defaultSort = options.defaultSort ?? '-createdAt';
        this.softDelete = options.softDelete ?? false;
        this.defaultFilter = options.defaultFilter ?? {};
        this.querySchema = options.querySchema ?? listQuery(['createdAt', 'updatedAt']);
    }

    success(data, meta) {
        if (typeof data?.then === 'function') throw new TypeError('Unresolved service result');
        return { success: true, data, ...(meta && { meta }) };
    }

    // Join an existing transaction; only its owner may commit or retry it.
    inTransaction({ session } = {}, work) {
        if (!session) return this.model.db.transaction(work);
        if (!session.inTransaction()) return session.withTransaction(() => work(session));
        return work(session);
    }

    domainFilters() { return {}; }

    visibilityFilter() { return this.defaultFilter; }

    async visibleQuery(filter, includeDeleted, session) {
        if (includeDeleted) return filter;
        const visibility = await this.visibilityFilter(session);
        return Object.keys(visibility).length ? { $and: [filter, visibility] } : filter;
    }

    buildOptions(query = {}) {
        const parsed = this.querySchema.parse(query);
        const { page, limit } = parsed;
        return { parsed, page, limit, skip: (page - 1) * limit, sort: sortFields(parsed, this.defaultSort) };
    }

    buildFilter(parsed = {}, options = {}) {
        const { search, includeDeleted = false } = parsed;
        if (includeDeleted && !options.includeDeleted) throw forbidden('Insufficient permissions');
        const filter = {
            ...this.domainFilters(parsed),
            ...options.filter
        };
        if (this.softDelete && !includeDeleted) filter.deletedAt = null;
        if (search && this.searchFields.length) {
            const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            filter.$or = this.searchFields.map(field => ({
                [field]: { $regex: escaped, $options: 'i' }
            }));
        }

        return { filter, includeDeleted };
    }

    async findAll(query = {}, columns = [], options = {}) {
        if (Array.isArray(options)) options = { populate: options };
        const { parsed, page, limit, skip, sort } = this.buildOptions(query);
        const { filter: requested, includeDeleted } = this.buildFilter(parsed, options);
        const session = options.session ?? null;
        const filter = await this.visibleQuery(requested, includeDeleted, session);
        const rows = this.model.find(filter).session(session).sort(options.sort ?? sort).skip(skip).limit(limit);
        if (columns.length) rows.select(columns);
        for (const field of options.populate ?? []) rows.populate(field);
        // The driver does not support parallel operations in a transaction.
        const data = await rows;
        const total = await this.model.countDocuments(filter).session(session);
        const totalPages = Math.ceil(total / limit);
        return this.success(data, {
            total, page, limit, pages: totalPages, totalPages,
            hasNextPage: page < totalPages, hasPreviousPage: page > 1
        });
    }

    async findById(id, { includeDeleted = false, session = null } = {}) {
        const filter = { _id: id };
        if (this.softDelete && !includeDeleted) filter.deletedAt = null;
        const visible = await this.visibleQuery(filter, includeDeleted, session);
        return this.success(await this.model.findOne(visible).session(session));
    }

    async create(payload, { session } = {}) {
        return this.success(await new this.model(payload).save({ session }));
    }

    async updateById(id, payload, options) {
        return this.success(await this.updateAtomic(id, { $set: payload }, options));
    }

    async updateAtomic(id, update, { session = null } = {}) {
        const filter = { _id: id };
        if (this.softDelete) filter.deletedAt = null;
        const operators = Object.keys(update).some(key => key.startsWith('$')) ? update : { $set: update };
        for (const [operator, fields] of Object.entries(operators)) {
            if (!['$set', '$inc'].includes(operator) || !fields || typeof fields !== 'object' || Array.isArray(fields))
                throw invalid('Unsupported update');
            for (const key of Object.keys(fields)) {
                if (['_id', 'deletedAt'].includes(key.split('.')[0]) || key.startsWith('$'))
                    throw invalid('Protected update field');
                if (this.model.schema.pathType(key) === 'adhocOrUndefined') throw invalid('Unknown update field');
            }
        }
        // Mongoose skips $inc validators. Restrict counters and enforce bounds
        // in the same conditional write, including under concurrent decrements.
        for (const [field, delta] of Object.entries(operators.$inc ?? {})) {
            const path = this.model.schema.path(field);
            if (path?.instance !== 'Number' || !Number.isSafeInteger(delta))
                throw invalid('Invalid increment');
            const min = path.options.min ?? Number.MIN_SAFE_INTEGER;
            const max = path.options.max ?? Number.MAX_SAFE_INTEGER;
            filter[field] = { $gte: min - delta, $lte: max - delta };
        }
        const doc = await this.model.findOneAndUpdate(filter, operators, {
            session, runValidators: true, returnDocument: 'after'
        });
        if (!doc && operators.$inc && await this.model.exists({
            _id: id, ...(this.softDelete && { deletedAt: null })
        }).session(session)) throw invalid('Increment outside allowed range');
        return doc;
    }

    async transition(id, deleted, { session = null } = {}) {
        const doc = await this.model.findOneAndUpdate(
            { _id: id, deletedAt: deleted ? null : { $ne: null } },
            { $set: { deletedAt: deleted ? new Date() : null } },
            { session, runValidators: true, returnDocument: 'after' }
        );
        if (!doc && await this.model.exists({ _id: id }).session(session)) {
            throw conflict(deleted ? 'Record already deleted' : 'Record already active');
        }
        return doc;
    }

    async deleteById(id, options = {}) {
        const doc = this.softDelete ? await this.transition(id, true, options)
            : await this.model.findByIdAndDelete(id, { session: options.session });
        return this.success(doc);
    }

    async restoreById(id, options) {
        if (!this.softDelete) throw conflict('Restore is not supported');
        return this.success(await this.transition(id, false, options));
    }
}
