import { confirmed, userSchema } from "../users/users.schema.js";
import { z } from "zod"

export const loginSchema = {
    body: z.strictObject({
        email: userSchema.body.shape.email,

        password: z
            .string()
            .min(8, "Password must be at least 8 characters")
            .max(128, "Password must be at most 128 characters")
            .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
            .regex(/[a-z]/, "Password must contain at least one lowercase letter")
            .regex(/[0-9]/, "Password must contain at least one number")
    })
}

const token = z.string().regex(/^[a-f0-9]{64}$/);
export const requestEmail = { body: userSchema.body.pick({ email: true }) };
export const resetPassword = { body: confirmed({ token }) };
export const verifyEmail = { body: z.strictObject({ token }) };
