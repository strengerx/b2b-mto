import { z } from "zod";
import { listQuery } from "../../shared/services/listQuery.js";
import { ROLES } from "./users.constants.js";
import { BaseService } from "../../shared/services/BaseService.js";
import { User } from "./users.model.js";
import { AppError } from "../../shared/errors/AppError.js";

export default class UserService extends BaseService {

    constructor() {
        super(User, {
            querySchema: listQuery(["name", "email", "role", "createdAt", "updatedAt"], {
                role: z.enum(Object.values(ROLES)).optional()
            }),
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

    /* ============================================================
        CHANGE PASSWORD ✅
        (Triggers mongoose pre-save hashing)
    ============================================================ */

    async changePassword(userId, newPassword, { session = null } = {}) {

        const user =
            await this.model.findOne({ _id: userId, deletedAt: null }).session(session);

        if (!user)
            return this.success(null);

        user.password = newPassword;

        user.$where = { deletedAt: null };
        await user.save({ session }); // triggers hashing middleware

        return this.success(user);
    }

    /* ============================================================
        ACTIVATE / DEACTIVATE USER
    ============================================================ */

    async setActiveStatus(userId, isActive, options) {

        const updated =
            await this.updateAtomic(
                userId,
                { isActive }, options
            );

        return this.success(updated);
    }

    /* ============================================================
        FIND USERS BY ROLE
    ============================================================ */

    async findByRole(role, query = {}, options) {

        return this.findAll({ ...query, role }, [], options);
    }

    /* ============================================================
        SAFE DELETE OVERRIDE
    ============================================================ */

    async deleteById(userId, options = {}) {

        const user =
            await this.model.findById(userId).session(options.session ?? null);

        if (!user)
            return this.success(null);

        // Example protection
        if (user.role === "super_admin") {
            throw new AppError(
                "Super admin cannot be deleted",
                403
            );
        }

        return super.deleteById(userId, options);
    }
}

export const userService = new UserService();