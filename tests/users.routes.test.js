import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';

// ═══════════════════════════════════════════════════════════════
// Mock Setup
// ═══════════════════════════════════════════════════════════════

// Mock the userService
vi.mock('../src/module/users/users.service.js', () => ({
    userService: {
        findAll: vi.fn(),
        create: vi.fn(),
        findById: vi.fn(),
        updateById: vi.fn(),
        deleteById: vi.fn(),
        restoreById: vi.fn()
    }
}));

import users from '../src/module/users/users.routes.js';
import { userService } from '../src/module/users/users.service.js';
import { USER_FIELDS } from '../src/module/users/users.constants.js';
import errorHandler from '../src/shared/errors/errorHandler.js';
vi.mock('../src/module/auth/auth.service.js', () => ({
    findEligibleAccount: async ({ _id }) => ({ role: _id === '507f1f77bcf86cd799439011' ? 'ADMIN' : 'CLIENT' })
}));

import { signAccessToken } from '../src/shared/security/jwt.js';

const adminAuthorization = 'Bearer ' + signAccessToken({ _id: '507f1f77bcf86cd799439011', role: 'ADMIN' });
const clientAuthorization = 'Bearer ' + signAccessToken({ _id: '507f1f77bcf86cd799439012', role: 'CLIENT' });
const app = express();
app.use(express.json());
app.use(users.basePath, users.routes);
app.use(errorHandler);

describe('Users Routes', () => {
    beforeEach(() => vi.resetAllMocks());
    // ═══════════════════════════════════════════════════════════════
    // INDEX ROUTE - GET /users
    // ═══════════════════════════════════════════════════════════════
    describe('GET /users - List all users', () => {
        it('should require authentication', async () => {
            const response = await request(app)
                .get('/users')
                .expect(401);

            expect(response.body.message).toBe('Authentication required');
        });

        it('should return users for authenticated requests', async () => {
            const mockUsers = [
                { _id: '1', name: 'User 1', email: 'user1@example.com', role: 'CLIENT' }
            ];

            userService.findAll.mockResolvedValue({
                data: mockUsers,
                meta: { total: 1, page: 1, limit: 10, pages: 1 }
            });

            const response = await request(app)
                .get('/users')
                .set('Authorization', adminAuthorization)
                .expect(200);

            expect(response.body.status).toBe('success');
        });

        it('should support pagination query parameters', async () => {
            userService.findAll.mockResolvedValue({
                data: [],
                meta: { total: 0, page: 2, limit: 5, pages: 0 }
            });

            await request(app)
                .get('/users?page=2&limit=5')
                .set('Authorization', adminAuthorization)
                .expect(200);

            expect(userService.findAll).toHaveBeenCalledWith({ page: 2, limit: 5, includeDeleted: false }, USER_FIELDS.public, { includeDeleted: undefined });
        });

        it('should support search query', async () => {
            userService.findAll.mockResolvedValue({
                data: [],
                meta: { total: 0, page: 1, limit: 10, pages: 0 }
            });

            await request(app)
                .get('/users?search=john')
                .set('Authorization', adminAuthorization)
                .expect(200);

            expect(userService.findAll).toHaveBeenCalledWith({ search: 'john', page: 1, limit: 20, includeDeleted: false }, USER_FIELDS.public, { includeDeleted: undefined });
        });

        it('should deny the account directory to clients', async () => {
            userService.findAll.mockResolvedValue({
                data: [],
                meta: { total: 0, page: 1, limit: 10, pages: 0 }
            });

            // Test with client token
            await request(app)
                .get('/users')
                .set('Authorization', clientAuthorization)
                .expect(403);

            expect(userService.findAll).not.toHaveBeenCalled();
        });
    });

    // ═══════════════════════════════════════════════════════════════
    // STORE ROUTE - POST /users
    // ═══════════════════════════════════════════════════════════════
    describe('POST /users - Create new user', () => {
        it('should create user with valid data', async () => {
            const userData = {
                name: 'John Doe',
                email: 'john@example.com',
                password: 'SecurePass123'
            };

            const mockUser = {
                _id: '1',
                name: 'John Doe',
                email: 'john@example.com',
                role: 'CLIENT',
                toObject: () => ({ name: 'John Doe', email: 'john@example.com' })
            };

            userService.create.mockResolvedValue({ data: mockUser });

            const response = await request(app)
                .post('/users')
                .send(userData)
                .expect(201);

            expect(response.body.status).toBe('success');
            expect(userService.create).toHaveBeenCalledWith(userData);
        });

        it('should not require authentication for registration', async () => {
            const userData = {
                name: 'Jane Doe',
                email: 'jane@example.com',
                password: 'SecurePass456'
            };

            const mockUser = {
                _id: '2',
                name: 'Jane Doe',
                email: 'jane@example.com',
                role: 'CLIENT',
                toObject: () => ({ name: 'Jane Doe', email: 'jane@example.com' })
            };

            userService.create.mockResolvedValue({ data: mockUser });

            const response = await request(app)
                .post('/users')
                .send(userData)
                .expect(201);

            expect(response.body.status).toBe('success');
        });

        it('should return 422 for missing name', async () => {
            const response = await request(app)
                .post('/users')
                .send({
                    email: 'john@example.com',
                    password: 'SecurePass123'
                })
                .expect(422);

            expect(response.body.errors).toHaveProperty('name');
        });

        it('should return 422 for invalid email', async () => {
            const response = await request(app)
                .post('/users')
                .send({
                    name: 'John Doe',
                    email: 'not-an-email',
                    password: 'SecurePass123'
                })
                .expect(422);

            expect(response.body.errors).toHaveProperty('email');
        });

        it('should return 422 for weak password', async () => {
            const response = await request(app)
                .post('/users')
                .send({
                    name: 'John Doe',
                    email: 'john@example.com',
                    password: 'weak'
                })
                .expect(422);

            expect(response.body.errors).toHaveProperty('password');
        });

        it('should return 422 for name too short', async () => {
            const response = await request(app)
                .post('/users')
                .send({
                    name: 'A',
                    email: 'john@example.com',
                    password: 'SecurePass123'
                })
                .expect(422);

            expect(response.body.errors).toHaveProperty('name');
        });

        it('should exclude password from response', async () => {
            const userData = {
                name: 'John Doe',
                email: 'john@example.com',
                password: 'SecurePass123'
            };

            const mockUser = {
                _id: '1',
                name: 'John Doe',
                email: 'john@example.com',
                password: 'hashed_password', // Should not be in response
                role: 'CLIENT',
                toObject: () => ({ name: 'John Doe', email: 'john@example.com' })
            };

            userService.create.mockResolvedValue({ data: mockUser });

            const response = await request(app)
                .post('/users')
                .send(userData)
                .expect(201);

            expect(response.body.data).not.toHaveProperty('password');
        });
    });

    // ═══════════════════════════════════════════════════════════════
    // ME ROUTE - GET /users/me
    // ═══════════════════════════════════════════════════════════════
    describe('GET /users/me - Get current user', () => {
        it('should require authentication', async () => {
            const response = await request(app)
                .get('/users/me')
                .expect(401);

            expect(response.body.message).toBe('Authentication required');
        });

        it('should return current user profile', async () => {
            const mockUser = {
                _id: '507f1f77bcf86cd799439011',
                name: 'Admin User',
                email: 'admin@example.com',
                role: 'ADMIN',
                toObject: () => ({
                    name: 'Admin User',
                    email: 'admin@example.com',
                    role: 'ADMIN'
                })
            };

            userService.findById.mockResolvedValue({ data: mockUser });

            const response = await request(app)
                .get('/users/me')
                .set('Authorization', adminAuthorization)
                .expect(200);

            expect(response.body.status).toBe('success');
            expect(userService.findById).toHaveBeenCalledWith('507f1f77bcf86cd799439011');
        });

        it('should return 404 for non-existent user', async () => {
            userService.findById.mockResolvedValue({ data: null });

            const response = await request(app)
                .get('/users/me')
                .set('Authorization', adminAuthorization)
                .expect(404);

            expect(response.body.data).toBeNull();
        });

        it('should work for different user roles', async () => {
            const mockClientUser = {
                _id: '507f1f77bcf86cd799439012',
                name: 'Client User',
                email: 'client@example.com',
                role: 'CLIENT',
                toObject: () => ({
                    name: 'Client User',
                    email: 'client@example.com',
                    role: 'CLIENT'
                })
            };

            userService.findById.mockResolvedValue({ data: mockClientUser });

            const response = await request(app)
                .get('/users/me')
                .set('Authorization', clientAuthorization)
                .expect(200);

            expect(response.body.status).toBe('success');
        });
    });

    // ═══════════════════════════════════════════════════════════════
    // UPDATE ME ROUTE - PATCH /users/me
    // ═══════════════════════════════════════════════════════════════
    describe('PATCH /users/me - Update current user', () => {
        it('should require authentication', async () => {
            const response = await request(app)
                .patch('/users/me')
                .send({ name: 'New Name' })
                .expect(401);

            expect(response.body.message).toBe('Authentication required');
        });

        it('should update user profile', async () => {
            const updateData = { name: 'Updated Name' };

            const mockUser = {
                _id: '507f1f77bcf86cd799439012',
                name: 'Updated Name',
                email: 'client@example.com',
                role: 'CLIENT',
                toObject: () => ({
                    name: 'Updated Name',
                    email: 'client@example.com',
                    role: 'CLIENT'
                })
            };

            userService.updateById.mockResolvedValue({ data: mockUser });

            const response = await request(app)
                .patch('/users/me')
                .set('Authorization', clientAuthorization)
                .send(updateData)
                .expect(200);

            expect(response.body.status).toBe('success');
            expect(userService.updateById).toHaveBeenCalledWith('507f1f77bcf86cd799439012', updateData);
        });

        it('should return 404 when user not found', async () => {
            userService.updateById.mockResolvedValue({ data: null });

            const response = await request(app)
                .patch('/users/me')
                .set('Authorization', clientAuthorization)
                .send({ name: 'New Name' })
                .expect(404);

            expect(response.body.data).toBeNull();
        });
    });

    // ═══════════════════════════════════════════════════════════════
    // SHOW ROUTE - GET /users/:id (ADMIN ONLY)
    // ═══════════════════════════════════════════════════════════════
    describe('GET /users/:id - Get user by ID', () => {
        it('should require authentication', async () => {
            const response = await request(app)
                .get('/users/user-123')
                .expect(401);

            expect(response.body.message).toBe('Authentication required');
        });

        it('should require ADMIN role', async () => {
            const response = await request(app)
                .get('/users/user-123')
                .set('Authorization', clientAuthorization)
                .expect(403);

            expect(response.body.message).toBe('Insufficient permissions');
        });

        it('should return user for admin', async () => {
            const mockUser = {
                _id: '507f1f77bcf86cd799439013',
                name: 'Some User',
                email: 'user@example.com',
                role: 'CLIENT',
                toObject: () => ({
                    name: 'Some User',
                    email: 'user@example.com',
                    role: 'CLIENT'
                })
            };

            userService.findById.mockResolvedValue({ data: mockUser });

            const response = await request(app)
                .get('/users/507f1f77bcf86cd799439013')
                .set('Authorization', adminAuthorization)
                .expect(200);

            expect(response.body.status).toBe('success');
            expect(userService.findById).toHaveBeenCalledWith('507f1f77bcf86cd799439013', { includeDeleted: undefined });
        });

        it('should return 404 for non-existent user', async () => {
            userService.findById.mockResolvedValue({ data: null });

            const response = await request(app)
                .get('/users/507f1f77bcf86cd799439014')
                .set('Authorization', adminAuthorization)
                .expect(404);

            expect(response.body.data).toBeNull();
        });
    });

    // ═══════════════════════════════════════════════════════════════
    // UPDATE ROUTE - PATCH /users/:id (ADMIN ONLY)
    // ═══════════════════════════════════════════════════════════════
    describe('PATCH /users/:id - Update user by ID', () => {
        it('should require ADMIN role', async () => {
            const response = await request(app)
                .patch('/users/user-123')
                .set('Authorization', clientAuthorization)
                .send({ role: 'ADMIN' })
                .expect(403);

            expect(response.body.message).toBe('Insufficient permissions');
        });

        it('should update user for admin', async () => {
            const updateData = { role: 'MANAGER', name: 'Updated' };

            const mockUser = {
                _id: '507f1f77bcf86cd799439013',
                name: 'Updated',
                email: 'user@example.com',
                role: 'MANAGER',
                toObject: () => ({
                    name: 'Updated',
                    email: 'user@example.com',
                    role: 'MANAGER'
                })
            };

            userService.updateById.mockResolvedValue({ data: mockUser });

            const response = await request(app)
                .patch('/users/507f1f77bcf86cd799439013')
                .set('Authorization', adminAuthorization)
                .send(updateData)
                .expect(200);

            expect(response.body.status).toBe('success');
            expect(userService.updateById).toHaveBeenCalledWith('507f1f77bcf86cd799439013', updateData);
        });

        it('should return 404 for non-existent user', async () => {
            userService.updateById.mockResolvedValue({ data: null });

            const response = await request(app)
                .patch('/users/507f1f77bcf86cd799439014')
                .set('Authorization', adminAuthorization)
                .send({ name: 'Name' })
                .expect(404);

            expect(response.body.data).toBeNull();
        });
    });

    // ═══════════════════════════════════════════════════════════════
    // DELETE ROUTE - DELETE /users/:id (ADMIN ONLY)
    // ═══════════════════════════════════════════════════════════════
    describe('DELETE /users/:id - Delete user', () => {
        it('should require ADMIN role', async () => {
            const response = await request(app)
                .delete('/users/user-123')
                .set('Authorization', clientAuthorization)
                .expect(403);

            expect(response.body.message).toBe('Insufficient permissions');
        });

        it('should delete user for admin', async () => {
            userService.deleteById.mockResolvedValue({ data: { _id: '507f1f77bcf86cd799439013', deletedAt: new Date() } });

            const response = await request(app)
                .delete('/users/507f1f77bcf86cd799439013')
                .set('Authorization', adminAuthorization)
                .expect(200);

            expect(response.body.status).toBe('success');
            expect(userService.deleteById).toHaveBeenCalledWith('507f1f77bcf86cd799439013');
        });

        it('should handle soft delete timestamp', async () => {
            const deletedUser = {
                _id: '507f1f77bcf86cd799439013',
                deletedAt: new Date('2024-01-15T10:00:00Z')
            };

            userService.deleteById.mockResolvedValue({ data: { data: deletedUser } });

            await request(app)
                .delete('/users/507f1f77bcf86cd799439013')
                .set('Authorization', adminAuthorization)
                .expect(200);

            expect(userService.deleteById).toHaveBeenCalledWith('507f1f77bcf86cd799439013');
        });
    });

    // ═══════════════════════════════════════════════════════════════
    // RESTORE ROUTE - POST /users/:id/restore (ADMIN ONLY)
    // ═══════════════════════════════════════════════════════════════
    describe('POST /users/:id/restore - Restore user', () => {
        it('should require ADMIN role', async () => {
            const response = await request(app)
                .post('/users/user-123/restore')
                .set('Authorization', clientAuthorization)
                .expect(403);

            expect(response.body.message).toBe('Insufficient permissions');
        });

        it('should restore deleted user for admin', async () => {
            const mockRestoredUser = {
                _id: '507f1f77bcf86cd799439013',
                name: 'User',
                email: 'user@example.com',
                deletedAt: null,
                toObject: () => ({
                    name: 'User',
                    email: 'user@example.com',
                    role: 'CLIENT'
                })
            };

            userService.restoreById.mockResolvedValue({ data: mockRestoredUser });

            const response = await request(app)
                .post('/users/507f1f77bcf86cd799439013/restore')
                .set('Authorization', adminAuthorization)
                .expect(200);

            expect(response.body.status).toBe('success');
            expect(userService.restoreById).toHaveBeenCalledWith('507f1f77bcf86cd799439013');
        });

        it('should return 404 if user not found or already active', async () => {
            userService.restoreById.mockResolvedValue({ data: null });

            const response = await request(app)
                .post('/users/507f1f77bcf86cd799439014/restore')
                .set('Authorization', adminAuthorization)
                .expect(404);

            expect(response.body.data).toBeNull();
        });
    });

    // ═══════════════════════════════════════════════════════════════
    // AUTHENTICATION SCENARIOS
    // ═══════════════════════════════════════════════════════════════
    describe('Authentication scenarios', () => {
        it('should reject request with no authorization header', async () => {
            const response = await request(app)
                .get('/users')
                .expect(401);

            expect(response.body.message).toBe('Authentication required');
        });

        it('should reject request without Bearer prefix', async () => {
            const response = await request(app)
                .get('/users')
                .set('Authorization', 'Basic user:pass')
                .expect(401);

            expect(response.body.message).toBe('Authentication required');
        });

        it('should reject invalid token', async () => {
            const response = await request(app)
                .get('/users')
                .set('Authorization', 'Bearer invalid-token')
                .expect(401);

            expect(response.body.message).toBe('Invalid or expired authentication token');
        });

        it('should accept valid admin token', async () => {
            userService.findAll.mockResolvedValue({
                data: [],
                meta: { total: 0, page: 1, limit: 10, pages: 0 }
            });

            const response = await request(app)
                .get('/users')
                .set('Authorization', adminAuthorization)
                .expect(200);

            expect(response.body.status).toBe('success');
        });
    });

    // ═══════════════════════════════════════════════════════════════
    // AUTHORIZATION SCENARIOS
    // ═══════════════════════════════════════════════════════════════
    describe('Authorization scenarios', () => {
        it('should allow admin to access admin endpoints', async () => {
            userService.findById.mockResolvedValue({ data: { _id: 'user-1', name: 'User', email: 'user@example.com', role: 'CLIENT' } });

            const response = await request(app)
                .get('/users/507f1f77bcf86cd799439015')
                .set('Authorization', adminAuthorization)
                .expect(200);

            expect(response.body.status).toBe('success');
        });

        it('should deny client access to admin endpoints', async () => {
            const response = await request(app)
                .get('/users/507f1f77bcf86cd799439015')
                .set('Authorization', clientAuthorization)
                .expect(403);

            expect(response.body.message).toBe('Insufficient permissions');
        });

        it('should allow client to access their own profile', async () => {
            userService.findById.mockResolvedValue({ data: { _id: '507f1f77bcf86cd799439012', name: 'Client', email: 'client@example.com', role: 'CLIENT' } });

            const response = await request(app)
                .get('/users/me')
                .set('Authorization', clientAuthorization)
                .expect(200);

            expect(response.body.status).toBe('success');
        });
    });

    // ═══════════════════════════════════════════════════════════════
    // VALIDATION SCENARIOS
    // ═══════════════════════════════════════════════════════════════
    describe('Validation scenarios', () => {
        it('should validate email format on user creation', async () => {
            const response = await request(app)
                .post('/users')
                .send({
                    name: 'John Doe',
                    email: 'invalid.email', // Missing @
                    password: 'SecurePass123'
                })
                .expect(422);

            expect(response.body.errors).toHaveProperty('email');
        });

        it('should validate password complexity', async () => {
            const response = await request(app)
                .post('/users')
                .send({
                    name: 'John Doe',
                    email: 'john@example.com',
                    password: 'onlysmall' // No uppercase or number
                })
                .expect(422);

            expect(response.body.errors).toHaveProperty('password');
        });

        it('should validate name length', async () => {
            const response = await request(app)
                .post('/users')
                .send({
                    name: 'A', // Too short
                    email: 'john@example.com',
                    password: 'SecurePass123'
                })
                .expect(422);

            expect(response.body.errors).toHaveProperty('name');
        });

        it('should accept valid user data', async () => {
            const mockUser = {
                _id: '1',
                toObject: () => ({ name: 'John Doe', email: 'john@example.com' })
            };

            userService.create.mockResolvedValue({ data: mockUser });

            const response = await request(app)
                .post('/users')
                .send({
                    name: 'John Doe',
                    email: 'john@example.com',
                    password: 'SecurePass123'
                })
                .expect(201);

            expect(response.body.status).toBe('success');
        });
    });
});
