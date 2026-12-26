import { deletedAccess } from "../../shared/middlewares/deletedAccess.js";
import { Router } from "express";
import { authenticate } from "../../shared/middlewares/authenticate.js";
import authorize from "../../shared/middlewares/authorize.js";
import { validate, resource, preview } from "../../shared/middlewares/validate.js";
import { ROLES } from "../users/users.constants.js";
import { createProduct, listProducts, restoreProduct, updateProduct } from "./products.schema.js";
import * as productsController from "./products.controller.js";

const router = Router();
const admin = [authenticate, authorize([ROLES.ADMIN])];

router
    .get("/", validate(listProducts), deletedAccess, productsController.index)
    .post("/", admin, validate(createProduct), productsController.store)
    .get("/:id", validate(preview), deletedAccess, productsController.show)
    .patch("/:id", admin, validate({ ...resource, ...updateProduct }), productsController.update)
    .delete("/:id", admin, validate(resource), productsController.destroy)
    .post("/:id/restore", admin, validate({ ...resource, ...restoreProduct }), productsController.restore);

export default { basePath: "/products", routes: router };
