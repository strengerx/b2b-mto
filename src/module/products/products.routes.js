import { deletedAccess } from "../../shared/middlewares/deletedAccess.js";
import { Router } from "express";
import { authenticate } from "../../shared/middlewares/authenticate.js";
import authorize from "../../shared/middlewares/authorize.js";
import { validate } from "../../shared/middlewares/validate.js";
import { ROLES } from "../users/users.constants.js";
import { createProduct, listProducts, updateProduct } from "./products.schema.js";
import * as productsController from "./products.controller.js";

const router = Router();
const admin = [authenticate, authorize([ROLES.ADMIN])];

router
    .get("/", deletedAccess, validate(listProducts), productsController.index)
    .post("/", admin, validate(createProduct), productsController.store)
    .get("/:id", productsController.show)
    .patch("/:id", admin, validate(updateProduct), productsController.update)
    .delete("/:id", admin, productsController.destroy)
    .post("/:id/restore", admin, productsController.restore);

export default { basePath: "/products", routes: router };
