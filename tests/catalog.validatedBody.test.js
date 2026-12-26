import { afterEach, expect, it, vi } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { brandsService } from '../src/module/brands/brands.service.js';
import { categoryService } from '../src/module/categories/categories.service.js';
vi.mock('../src/module/auth/auth.service.js', () => ({
    findEligibleAccount: async ({ _id }) => ({ role: _id === '507f1f77bcf86cd799439011' ? 'ADMIN' : 'CLIENT' })
}));

import { signAccessToken } from '../src/shared/security/jwt.js';

afterEach(() => vi.restoreAllMocks());

it.each([['brands', brandsService], ['categories', categoryService]])(
    '%s sends parsed create and update fields to the service',
    async (resource, service) => {
        const auth = 'Bearer ' + signAccessToken({ _id: '507f1f77bcf86cd799439011', role: 'ADMIN' });
        const path = '/api/v1/' + resource;
        const id = '507f1f77bcf86cd799439011';
        const create = vi.spyOn(service, 'create').mockResolvedValue({ data: { _id: id } });
        const update = vi.spyOn(service, 'updateById').mockResolvedValue({ data: { _id: id } });

        await request(app).post(path).set('Authorization', auth)
            .send({ name: '  Sample  ', slug: 'sample' }).expect(201);
        expect(create).toHaveBeenCalledWith({ name: 'Sample', slug: 'sample' });

        await request(app).patch(path + '/' + id).set('Authorization', auth)
            .send({ labels: ['  Updated  '] }).expect(200);
        expect(update).toHaveBeenCalledWith(id, { labels: ['Updated'] });
    }
);
