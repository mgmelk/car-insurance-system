import request from 'supertest';
import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import mongoose from 'mongoose';
import app from '../../server.js';
import User from '../../models/User.js';

describe('Authentication API Integration Tests', () => {
  let testUser;
  let agent;

  beforeEach(async () => {
    // Create test user
    testUser = await global.testUtils.createTestUser({
      email: `auth-test-${Date.now()}@example.com`,
      password: 'TestPass123!'
    });

    agent = request(app);
  });

  afterEach(async () => {
    // Clean up
    if (testUser) {
      await User.findByIdAndDelete(testUser._id);
    }
  });

  describe('POST /api/auth/register', () => {
    it('should register a new user successfully', async () => {
      const userData = {
        fullName: 'New Test User',
        email: `register-${Date.now()}@example.com`,
        phone: '+251911234570',
        password: 'RegisterPass123!',
        confirmPassword: 'RegisterPass123!',
        role: 'customer',
        address: {
          street: '123 Register St',
          city: 'Addis Ababa',
          country: 'Ethiopia'
        }
      };

      const response = await agent
        .post('/api/auth/register')
        .send(userData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.user).toBeDefined();
      expect(response.body.user.email).toBe(userData.email.toLowerCase());
      expect(response.body.user.fullName).toBe(userData.fullName);
      expect(response.body.token).toBeDefined();

      // Clean up created user
      await User.findByIdAndDelete(response.body.user._id);
    });

    it('should validate required fields', async () => {
      const response = await agent
        .post('/api/auth/register')
        .send({})
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(response.body.error.details).toBeDefined();
    });

    it('should prevent duplicate email registration', async () => {
      const userData = {
        fullName: 'Duplicate User',
        email: testUser.email,
        phone: '+251911234571',
        password: 'DuplicatePass123!',
        confirmPassword: 'DuplicatePass123!'
      };

      const response = await agent
        .post('/api/auth/register')
        .send(userData)
        .expect(409);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('DUPLICATE_ENTRY');
    });

    it('should validate password strength', async () => {
      const userData = {
        fullName: 'Weak Password User',
        email: `weak-${Date.now()}@example.com`,
        phone: '+251911234572',
        password: '123', // Too short and weak
        confirmPassword: '123'
      };

      const response = await agent
        .post('/api/auth/register')
        .send(userData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('should validate password confirmation', async () => {
      const userData = {
        fullName: 'Password Mismatch User',
        email: `mismatch-${Date.now()}@example.com`,
        phone: '+251911234573',
        password: 'Password123!',
        confirmPassword: 'DifferentPassword123!'
      };

      const response = await agent
        .post('/api/auth/register')
        .send(userData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.message).toContain('password');
    });
  });

  describe('POST /api/auth/login', () => {
    it('should login user with correct credentials', async () => {
      const loginData = {
        email: testUser.email,
        password: 'TestPass123!'
      };

      const response = await agent
        .post('/api/auth/login')
        .send(loginData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.user).toBeDefined();
      expect(response.body.user._id).toBe(testUser._id.toString());
      expect(response.body.token).toBeDefined();
      expect(response.body.refreshToken).toBeDefined();
    });

    it('should reject invalid credentials', async () => {
      const loginData = {
        email: testUser.email,
        password: 'WrongPassword123!'
      };

      const response = await agent
        .post('/api/auth/login')
        .send(loginData)
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('INVALID_CREDENTIALS');
    });

    it('should reject non-existent user', async () => {
      const loginData = {
        email: 'nonexistent@example.com',
        password: 'SomePassword123!'
      };

      const response = await agent
        .post('/api/auth/login')
        .send(loginData)
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('INVALID_CREDENTIALS');
    });

    it('should handle account lockout after failed attempts', async () => {
      // First, modify user to have failed attempts
      testUser.security.loginAttempts = 4;
      await testUser.save();

      const loginData = {
        email: testUser.email,
        password: 'WrongPassword123!'
      };

      // This should lock the account
      await agent
        .post('/api/auth/login')
        .send(loginData)
        .expect(401);

      // Verify account is locked
      const updatedUser = await User.findById(testUser._id);
      expect(updatedUser.security.lockUntil).toBeDefined();
    });

    it('should reject login for inactive accounts', async () => {
      // Deactivate user
      testUser.isActive = false;
      await testUser.save();

      const loginData = {
        email: testUser.email,
        password: 'TestPass123!'
      };

      const response = await agent
        .post('/api/auth/login')
        .send(loginData)
        .expect(403);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('ACCOUNT_INACTIVE');
    });
  });

  describe('POST /api/auth/logout', () => {
    it('should logout user successfully', async () => {
      // First login to get token
      const loginResponse = await agent
        .post('/api/auth/login')
        .send({
          email: testUser.email,
          password: 'TestPass123!'
        });

      const token = loginResponse.body.token;

      // Then logout
      const response = await agent
        .post('/api/auth/logout')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toContain('logged out');
    });

    it('should handle logout without authentication', async () => {
      const response = await agent
        .post('/api/auth/logout')
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('TOKEN_MISSING');
    });
  });

  describe('POST /api/auth/refresh-token', () => {
    it('should refresh access token with valid refresh token', async () => {
      // Login to get tokens
      const loginResponse = await agent
        .post('/api/auth/login')
        .send({
          email: testUser.email,
          password: 'TestPass123!'
        });

      const refreshToken = loginResponse.body.refreshToken;

      // Use refresh token to get new access token
      const response = await agent
        .post('/api/auth/refresh-token')
        .send({ refreshToken })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.token).toBeDefined();
      expect(response.body.token).not.toBe(loginResponse.body.token); // Should be different
    });

    it('should reject invalid refresh token', async () => {
      const response = await agent
        .post('/api/auth/refresh-token')
        .send({ refreshToken: 'invalid-refresh-token' })
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('INVALID_TOKEN');
    });
  });

  describe('POST /api/auth/forgot-password', () => {
    it('should send password reset email for valid user', async () => {
      const response = await agent
        .post('/api/auth/forgot-password')
        .send({ email: testUser.email })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toContain('reset');

      // Verify reset token was set
      const updatedUser = await User.findById(testUser._id);
      expect(updatedUser.security.passwordResetToken).toBeDefined();
      expect(updatedUser.security.passwordResetExpires).toBeDefined();
    });

    it('should handle non-existent email gracefully', async () => {
      const response = await agent
        .post('/api/auth/forgot-password')
        .send({ email: 'nonexistent@example.com' })
        .expect(200);

      // Should still return success to prevent email enumeration
      expect(response.body.success).toBe(true);
      expect(response.body.message).toContain('reset');
    });

    it('should validate email format', async () => {
      const response = await agent
        .post('/api/auth/forgot-password')
        .send({ email: 'invalid-email' })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('POST /api/auth/reset-password', () => {
    let resetToken;

    beforeEach(async () => {
      // Generate reset token for test user
      resetToken = testUser.generatePasswordResetToken();
      await testUser.save();
    });

    it('should reset password with valid token', async () => {
      const newPassword = 'NewSecurePass123!';

      const response = await agent
        .post('/api/auth/reset-password')
        .send({
          token: resetToken,
          password: newPassword,
          confirmPassword: newPassword
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toContain('reset');

      // Verify password was changed
      const updatedUser = await User.findById(testUser._id);
      expect(await updatedUser.comparePassword(newPassword)).toBe(true);
      expect(updatedUser.security.passwordResetToken).toBeUndefined();
    });

    it('should reject expired reset token', async () => {
      // Set token to expired
      testUser.security.passwordResetExpires = new Date(Date.now() - 1000);
      await testUser.save();

      const response = await agent
        .post('/api/auth/reset-password')
        .send({
          token: resetToken,
          password: 'NewPass123!',
          confirmPassword: 'NewPass123!'
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('EXPIRED_TOKEN');
    });

    it('should validate password strength', async () => {
      const response = await agent
        .post('/api/auth/reset-password')
        .send({
          token: resetToken,
          password: '123',
          confirmPassword: '123'
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('should validate password confirmation', async () => {
      const response = await agent
        .post('/api/auth/reset-password')
        .send({
          token: resetToken,
          password: 'NewPass123!',
          confirmPassword: 'DifferentPass123!'
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.message).toContain('password');
    });
  });

  describe('GET /api/auth/verify-email/:token', () => {
    let verificationToken;

    beforeEach(async () => {
      // Generate email verification token
      verificationToken = testUser.generateEmailVerificationToken();
      await testUser.save();
    });

    it('should verify email with valid token', async () => {
      const response = await agent
        .get(`/api/auth/verify-email/${verificationToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toContain('verified');

      // Verify user was updated
      const updatedUser = await User.findById(testUser._id);
      expect(updatedUser.isVerified).toBe(true);
      expect(updatedUser.security.emailVerificationToken).toBeUndefined();
    });

    it('should handle invalid verification token', async () => {
      const response = await agent
        .get('/api/auth/verify-email/invalid-token')
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('INVALID_TOKEN');
    });
  });

  describe('GET /api/auth/me', () => {
    it('should return current user profile', async () => {
      const token = global.testUtils.generateTestToken(testUser._id);

      const response = await agent
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.user._id).toBe(testUser._id.toString());
      expect(response.body.user.email).toBe(testUser.email);
      expect(response.body.user.password).toBeUndefined(); // Should not include password
    });

    it('should require authentication', async () => {
      const response = await agent
        .get('/api/auth/me')
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('TOKEN_MISSING');
    });
  });

  describe('PUT /api/auth/update-profile', () => {
    it('should update user profile', async () => {
      const token = global.testUtils.generateTestToken(testUser._id);

      const updateData = {
        fullName: 'Updated Test User',
        phone: '+251911234574',
        address: {
          street: '456 Updated St',
          city: 'Addis Ababa',
          country: 'Ethiopia'
        }
      };

      const response = await agent
        .put('/api/auth/update-profile')
        .set('Authorization', `Bearer ${token}`)
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.user.fullName).toBe(updateData.fullName);
      expect(response.body.user.phone).toBe(updateData.phone);
    });

    it('should validate update data', async () => {
      const token = global.testUtils.generateTestToken(testUser._id);

      const response = await agent
        .put('/api/auth/update-profile')
        .set('Authorization', `Bearer ${token}`)
        .send({ email: 'invalid-email' })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('Rate Limiting', () => {
    it('should enforce rate limits on auth endpoints', async () => {
      // Make multiple rapid requests to login endpoint
      const promises = [];
      for (let i = 0; i < 10; i++) {
        promises.push(
          agent
            .post('/api/auth/login')
            .send({
              email: 'nonexistent@example.com',
              password: 'wrongpassword'
            })
        );
      }

      const responses = await Promise.allSettled(promises);

      // At least one should be rate limited (429)
      const rateLimitedResponses = responses.filter(
        result => result.status === 'fulfilled' && result.value.status === 429
      );

      expect(rateLimitedResponses.length).toBeGreaterThan(0);
    });
  });

  describe('Security Headers', () => {
    it('should include security headers in responses', async () => {
      const response = await agent
        .get('/api/health')
        .expect(200);

      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['x-frame-options']).toBe('DENY');
      expect(response.headers['x-xss-protection']).toBe('1; mode=block');
      expect(response.headers['strict-transport-security']).toBeDefined();
    });
  });
});