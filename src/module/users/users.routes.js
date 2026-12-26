import { Router } from "express";
import * as users from "./users.controller.js";
import { authenticate } from "../../shared/middlewares/authenticate.js";
import authorize from "../../shared/middlewares/authorize.js";
import { deletedAccess } from "../../shared/middlewares/deletedAccess.js";
import { validate, resource, preview } from "../../shared/middlewares/validate.js";
import { userSchema, profileUpdate, adminUpdate, listUsers } from "./users.schema.js";
import { ROLES } from "./users.constants.js";

const router = Router();
const admin = [authenticate, authorize([ROLES.ADMIN])];

router
    .get("/", admin, validate(listUsers), deletedAccess, users.index)
    .post("/", validate(userSchema), users.store)
    .get("/me", authenticate, validate(), users.me)
    .patch("/me", authenticate, validate(profileUpdate), users.updateMe)
    .get("/:id", admin, validate(preview), deletedAccess, users.show)
    .patch("/:id", admin, validate({ ...resource, ...adminUpdate }), users.update)
    .delete("/:id", admin, validate(resource), users.destroy)
    .post("/:id/restore", admin, validate(resource), users.restore);

export default { basePath: "/users", routes: router };
