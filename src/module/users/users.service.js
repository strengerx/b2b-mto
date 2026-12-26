import { ROLES } from "./users.constants.js";
import { comparePassword } from "../../shared/security/bcrypt.js";
import { conflict, unauthorized } from "../../shared/errors/httpErrors.js";
import { requestAction, invalidateSessions, notifyPasswordChange } from "../auth/account.actions.js";
import { listUsers, adminUpdate, userSchema } from "./users.schema.js";
import { BaseService } from "../../shared/services/BaseService.js";
import { User } from "./users.model.js";

export default class UserService extends BaseService {

    constructor() {
        super(User, {
            querySchema: listUsers.query,
            searchFields: ["name", "email"],
            softDelete: true,
            defaultSort: "-createdAt"
        });
    }

    /* ============================================================
        FIND BY EMAIL (LOGIN)
    ============================================================ */

    domainFilters({ role }) {
        return role ? { role } : {};
    }

    async findByEmail(email, options = {}) {

        const filter = {
            email: email.toLowerCase()
        };

        if (this.softDelete && !options.includeDeleted) {
            filter.deletedAt = null;
        }

        const user =
            await this.model.findOne(filter).session(options.session ?? null);

        return this.success(user);
    }

    async create(fields) {
        const result = await super.create({ ...userSchema.body.parse(fields), role: ROLES.CLIENT, emailVerified: false });
        await requestAction(result.data.email, "verify");
        return result;
    }

    async changePassword(id, { currentPassword, newPassword }) {
        const email = await User.db.transaction(async session => {
            const user = await User.findOne({ _id: id, deletedAt: null, isActive: { $ne: false },
                emailVerified: { $ne: false } }).select("+password").session(session);
            if (!user || !await comparePassword(currentPassword, user.password))
                throw unauthorized("Incorrect current password");
            user.password = newPassword;
            await invalidateSessions(user, session);
            await user.save({ session });
            return user.email;
        });
        notifyPasswordChange(email);
    }

    // Serialize decisions about the last eligible admin, not just individual
    // account writes. Two administrators could otherwise remove each other.
    async modify(id, changes, operation = "update") {
        const result = await User.db.transaction(async session => {
            await User.db.collection("account_revisions").updateOne({ _id: "admins" },
                { $inc: { revision: 1 } }, { session, upsert: true });
            const user = await User.findById(id).session(session);
            if (!user) return { data: null };
            if (operation === "restore") {
                if (!user.deletedAt) throw conflict("Record already active");
            } else if (user.deletedAt) {
                if (operation === "delete") throw conflict("Record already deleted");
                return { data: null };
            }
            if (changes.isActive !== undefined && operation === "update" && user.isActive === changes.isActive)
                throw conflict("Account already in requested state");
            const wasAdmin = user.role === ROLES.ADMIN && user.isActive && user.emailVerified && !user.deletedAt;
            user.set(changes);
            const emailChanged = user.isModified("email");
            if (emailChanged) user.emailVerified = false;
            if (wasAdmin && (user.role !== ROLES.ADMIN || !user.isActive || !user.emailVerified || user.deletedAt)) {
                const other = await User.exists({ _id: { $ne: user._id }, role: ROLES.ADMIN,
                    isActive: { $ne: false }, deletedAt: null, emailVerified: { $ne: false } }).session(session);
                if (!other) throw conflict("Cannot remove the last eligible administrator");
            }
            if (emailChanged || user.isModified("role") || user.isModified("isActive") || operation !== "update")
                await invalidateSessions(user, session);
            await user.save({ session });
            return { data: user, verify: !user.emailVerified && user.isActive && (emailChanged || changes.isActive === true) };
        });
        if (result.verify) await requestAction(result.data.email, "verify");
        return this.success(result.data);
    }

    updateById(id, fields) {
        const validated = adminUpdate.body.parse(fields);
        if (validated.name && !validated.email && !validated.role)
            return super.updateById(id, validated);
        return this.modify(id, validated);
    }
    setActiveStatus(id, isActive) { return this.modify(id, { isActive }); }
    deleteById(id) { return this.modify(id, { deletedAt: new Date(), isActive: false }, "delete"); }
    restoreById(id) { return this.modify(id, { deletedAt: null, isActive: false }, "restore"); }

    findByRole(role, query = {}, options) {
        return this.findAll({ ...query, role }, [], options);
    }
}

export const userService = new UserService();
