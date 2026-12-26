import { Router } from "express";
import user from "./module/users/users.routes.js";
import auth from "./module/auth/auth.routes.js";
import category from "./module/categories/categories.routes.js";
import products from "./module/products/products.routes.js";
import brands from "./module/brands/brands.routes.js";

const router = Router();

// Preserve only static mount names when errors unwind nested Express routers.
for (const module of [auth, user, category, products, brands]) {
    router.use(module.basePath, (req, res, next) => {
        res.locals.mount = '/api/v1' + module.basePath;
        next();
    }, module.routes);
}

export default router;