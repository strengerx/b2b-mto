import { beforeAll, it, expect } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { useDatabase } from './database.js';
import Category from '../src/module/categories/categories.model.js';
import Brand from '../src/module/brands/brands.model.js';
import app from '../src/app.js';
import { User } from '../src/module/users/users.model.js';
import { signAccessToken } from '../src/shared/security/jwt.js';
import { Product } from '../src/module/products/products.model.js';

useDatabase(User, Product);
beforeAll(async () => {
    await User.insertMany([
        { _id: '507f1f77bcf86cd799439011', role: 'ADMIN', name: 'Admin', email: 'actor@example.test', password: 'unused' },
        { _id: '507f1f77bcf86cd799439012', role: 'CLIENT', name: 'Client', email: 'actor2@example.test', password: 'unused' }
    ]);
});

it('validates catalog writes, persists changes, and hides deleted products from public reads', async () => {
    const api = request(app);
    const path = '/api/v1/products';
    const admin = 'Bearer ' + signAccessToken({ _id: '507f1f77bcf86cd799439011', role: 'ADMIN' });
    const client = 'Bearer ' + signAccessToken({ _id: '507f1f77bcf86cd799439012', role: 'CLIENT' });
    const category = await Category.create({ name: 'Hardware', slug: 'hardware' });
    const nextCategory = await Category.create({ name: 'Fittings', slug: 'fittings' });
    const brand = await Brand.create({ name: 'Foundry', slug: 'foundry' });
    const item = {
        sku: ' part-01 ', name: ' Brass hinge ', categoryId: category.id, brandId: brand.id,
        minimumOrderQuantity: 50, unit: 'pair', leadTimeDays: 14,
        price: { amountMinor: 3500, currency: 'inr' },
        specifications: [{ name: 'Finish', value: 'Brushed' }],
        images: ['https://example.test/hinge.jpg']
    };

    await api.post(path).send(item).expect(401);
    await api.post(path).set('Authorization', client).send(item).expect(403);
    await api.post(path).set('Authorization', admin).send({ sku: 'missing-name' }).expect(422);
    const result = await api.post(path).set('Authorization', admin).send(item).expect(201);
    expect(result.body.data).toMatchObject({ sku: 'PART-01', name: 'Brass hinge' });
    await api.post(path).set('Authorization', admin).send(item).expect(409);
    expect((await Category.findById(category.id)).metrics.productCount).toBe(1);
    expect((await Brand.findById(brand.id)).metrics.productCount).toBe(1);
    expect(result.body.data.price).toEqual({ amountMinor: 3500, currency: 'INR' });

    const target = path + '/' + result.body.data._id;
    const list = await api.get(path).query({ search: 'part-01', limit: 1 }).expect(200);
    expect(list.body.data.map(p => p._id)).toEqual([result.body.data._id]);
    expect(list.body.meta.total).toBe(1);
    await api.patch(target).set('Authorization', client).send({ name: 'New' }).expect(403);
    await api.patch(target).set('Authorization', admin)
        .send({ categoryId: nextCategory.id, brandId: new mongoose.Types.ObjectId() }).expect(400);
    expect((await Category.findById(category.id)).metrics.productCount).toBe(1);
    expect((await Category.findById(nextCategory.id)).metrics.productCount).toBe(0);
    await api.patch(target).set('Authorization', admin)
        .send({ description: 'Polished', categoryId: nextCategory.id, brandId: null }).expect(200);
    expect((await Brand.findById(brand.id)).metrics.productCount).toBe(0);
    expect((await api.get(path).query({ categoryId: category.id }).expect(200)).body.data).toEqual([]);
    expect((await api.get(path).query({ categoryId: nextCategory.id }).expect(200)).body.meta.total).toBe(1);
    expect((await api.get(target).expect(200)).body.data.description).toBe('Polished');
    await api.delete(target).set('Authorization', client).expect(403);
    await api.delete(target).set('Authorization', admin).expect(200);
    await api.get(target).expect(404);
    expect((await api.get(path).expect(200)).body.data).toEqual([]);
    expect((await Product.findById(result.body.data._id)).deletedAt).toBeInstanceOf(Date);
    expect((await Category.findById(nextCategory.id)).metrics.productCount).toBe(0);
    await api.post(target + '/restore').set('Authorization', client).expect(403);
    await api.post(target + '/restore').set('Authorization', admin).expect(200);
    await api.post(target + '/restore').set('Authorization', admin).expect(409);
    await api.get(target).expect(200);
    expect((await Category.findById(nextCategory.id)).metrics.productCount).toBe(1);
});
