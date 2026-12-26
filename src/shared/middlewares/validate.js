import { z } from 'zod';
import { booleanParam } from '../services/listQuery.js';

const empty = z.strictObject({});
export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid resource identifier');
export const resource = { params: z.strictObject({ id: objectId }) };
export const preview = {
    ...resource,
    query: z.strictObject({ includeDeleted: booleanParam.optional() })
};

export const nonEmpty = schema => schema.refine(value => Object.keys(value).length > 0, {
    message: 'Provide at least one field'
});

// Unspecified request sections are empty, not unrestricted. Never overwrite
// Express 5's query getter or pass unparsed values through to controllers.
export const validate = ({ params = empty, query = empty, body = empty.optional() } = {}) =>
    (req, res, next) => {
        try {
            req.validated = {
                params: params.parse(req.params),
                query: query.parse(req.query),
                body: body.parse(req.body)
            };
            next();
        } catch (error) {
            next(error);
        }
    };
