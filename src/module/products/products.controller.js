import catchAsync from "../../shared/utils/catchAsync.js";
import { created, success } from "../../shared/responses/apiResponse.js";
import { notFound } from "../../shared/errors/httpErrors.js";
import { productsService } from "./products.service.js";

export const index = catchAsync(async (req, res) => {
    const { data, meta } = await productsService.findAll(req.validated.query, [], { includeDeleted: res.locals?.includeDeleted });
    return success(res, data, "Products retrieved", 200, meta);
});

export const store = catchAsync(async (req, res) => {
    const { data } = await productsService.create(req.validated.body);
    return created(res, data, "Product created");
});

export const show = catchAsync(async (req, res) => {
    const { data } = await productsService.findById(req.validated.params.id, { includeDeleted: res.locals?.includeDeleted });
    if (!data) throw notFound("Product not found");
    return success(res, data, "Product retrieved");
});

export const update = catchAsync(async (req, res) => {
    const { data } = await productsService.updateById(req.validated.params.id, req.validated.body);
    if (!data) throw notFound("Product not found");
    return success(res, data, "Product updated");
});

export const destroy = catchAsync(async (req, res) => {
    const { data } = await productsService.deleteById(req.validated.params.id);
    if (!data) throw notFound("Product not found");
    return success(res, null, "Product deleted");
});

export const restore = catchAsync(async (req, res) => {
    const { data } = await productsService.restoreById(req.validated.params.id, { associations: req.validated.body });
    if (!data) throw notFound("Deleted product not found");
    return success(res, data, "Product restored");
});
