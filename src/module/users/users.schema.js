import { ROLES } from "./users.constants.js";
import { listQuery } from "../../shared/services/listQuery.js";
import { nonEmpty } from "../../shared/middlewares/validate.js";
import { z } from "zod"

export const userSchema = {
    body: z.strictObject({
        name: z
            .string()
            .trim()
            .min(2, "Name must be at least 2 characters")
            .max(50, "Name must be at most 50 characters"),

        email: z
            .string()
            .trim()
            .email("Invalid email format")
            .max(255)
            .toLowerCase(),

        password: z
            .string()
            .min(8, "Password must be at least 8 characters")
            .max(128, "Password must be at most 128 characters")
            .refine(value => Buffer.byteLength(value) <= 72, "Password exceeds 72 UTF-8 bytes")
            .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
            .regex(/[a-z]/, "Password must contain at least one lowercase letter")
            .regex(/[0-9]/, "Password must contain at least one number")
    })
}

const role = z.enum(Object.values(ROLES));
const profile = userSchema.body.pick({ name: true, email: true }).partial();
export const profileUpdate = { body: nonEmpty(profile) };
export const adminUpdate = { body: nonEmpty(profile.extend({ role: role.optional() })) };
export const listUsers = {
    query: listQuery(["name", "email", "role", "createdAt", "updatedAt"], { role: role.optional() })
};

export const passwordFields = {
    newPassword: userSchema.body.shape.password,
    confirmPassword: z.string().max(128)
};
export const confirmed = fields => z.strictObject({ ...fields, ...passwordFields })
    .refine(body => body.newPassword === body.confirmPassword, {
        path: ["confirmPassword"], message: "Passwords do not match"
    });
export const passwordChange = {
    body: confirmed({ currentPassword: z.string().min(1).max(128) })
};
