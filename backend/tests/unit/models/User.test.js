import { describe, it, expect, beforeEach } from '@jest/globals';
import User from '../../../models/User.js';
import bcrypt from 'bcryptjs';

describe('User Model', () => {
  describe('User Creation', () => {
    it('should create a user with valid data', async () => {
      const userData = {
        fullName: 'John Doe',
        email: 'john.doe@example.com',
        phone: '+251911234567',
        password: 'SecurePass123!',
        role: 'customer'
      };

      const user = new User(userData);
      await user.save();

      expect(user._id).toBeDefined();
      expect(user.fullName).toBe(userData.fullName);
      expect(user.email).toBe(userData.email.toLowerCase());
      expect(user.role).toBe(userData.role);
      expect(user.isActive).toBe(true);
      expect(user.isVerified).toBe(false);
    });

    it('should hash password before saving', async () => {
      const password = 'MyPassword123!';
      const user = new User({
        fullName: 'Test User',
        email: 'test@example.com',
        phone: '+251911234567',
        password
      });

      await user.save();

      expect(user.password).not.toBe(password);
      expect(await bcrypt.compare(password, user.password)).toBe(true);
    });

    it('should require mandatory fields', async () => {
      const user = new User({});

      let error;
      try {
        await user.save();
      } catch (err) {
        error = err;
      }

      expect(error).toBeDefined();
      expect(error.errors.fullName).toBeDefined();
      expect(error.errors.email).toBeDefined();
      expect(error.errors.phone).toBeDefined();
      expect(error.errors.password).toBeDefined();
    });

    it('should validate email format', async () => {
      const user = new User({
        fullName: 'Test User',
        email: 'invalid-email',
        phone: '+251911234567',
        password: 'Password123!'
      });

      let error;
      try {
        await user.validate();
      } catch (err) {
        error = err;
      }

      expect(error).toBeDefined();
      expect(error.errors.email).toBeDefined();
    });

    it('should enforce unique email', async () => {
      const email = 'duplicate@example.com';

      // Create first user
      const user1 = new User({
        fullName: 'User 1',
        email,
        phone: '+251911234567',
        password: 'Password123!'
      });
      await user1.save();

      // Try to create second user with same email
      const user2 = new User({
        fullName: 'User 2',
        email,
        phone: '+251911234568',
        password: 'Password123!'
      });

      let error;
      try {
        await user2.save();
      } catch (err) {
        error = err;
      }

      expect(error).toBeDefined();
      expect(error.code).toBe(11000); // MongoDB duplicate key error
    });
  });

  describe('Password Methods', () => {
    let user;

    beforeEach(async () => {
      user = new User({
        fullName: 'Test User',
        email: 'test@example.com',
        phone: '+251911234567',
        password: 'OriginalPass123!'
      });
      await user.save();
    });

    it('should compare passwords correctly', async () => {
      expect(await user.comparePassword('OriginalPass123!')).toBe(true);
      expect(await user.comparePassword('WrongPassword')).toBe(false);
    });

    it('should update password changed timestamp', async () => {
      const oldTimestamp = user.security.passwordChangedAt;

      user.password = 'NewPassword123!';
      await user.save();

      expect(user.security.passwordChangedAt).not.toBe(oldTimestamp);
    });
  });

  describe('Authentication Methods', () => {
    let user;

    beforeEach(async () => {
      user = new User({
        fullName: 'Test User',
        email: 'test@example.com',
        phone: '+251911234567',
        password: 'TestPass123!',
        role: 'customer'
      });
      await user.save();
    });

    it('should generate valid JWT token', () => {
      const token = user.generateAuthToken();

      expect(token).toBeDefined();
      expect(typeof token).toBe('string');

      // Verify token structure (without verifying signature)
      const parts = token.split('.');
      expect(parts).toHaveLength(3);
    });

    it('should generate password reset token', () => {
      const resetToken = user.generatePasswordResetToken();

      expect(resetToken).toBeDefined();
      expect(user.security.passwordResetToken).toBeDefined();
      expect(user.security.passwordResetExpires).toBeDefined();
      expect(user.security.passwordResetExpires).toBeInstanceOf(Date);
    });

    it('should generate email verification token', () => {
      const verificationToken = user.generateEmailVerificationToken();

      expect(verificationToken).toBeDefined();
      expect(user.security.emailVerificationToken).toBeDefined();
      expect(user.security.emailVerificationExpires).toBeDefined();
    });
  });

  describe('Login Security', () => {
    let user;

    beforeEach(async () => {
      user = new User({
        fullName: 'Test User',
        email: 'test@example.com',
        phone: '+251911234567',
        password: 'TestPass123!'
      });
      await user.save();
    });

    it('should track login attempts', async () => {
      expect(user.security.loginAttempts).toBe(0);

      await user.incLoginAttempts();
      expect(user.security.loginAttempts).toBe(1);

      await user.incLoginAttempts();
      expect(user.security.loginAttempts).toBe(2);
    });

    it('should lock account after max attempts', async () => {
      // Simulate max attempts
      user.security.loginAttempts = 4;
      await user.incLoginAttempts();

      expect(user.security.loginAttempts).toBe(0); // Reset after lock
      expect(user.security.lockUntil).toBeDefined();
      expect(user.security.lockUntil).toBeInstanceOf(Date);
    });

    it('should reset login attempts', async () => {
      user.security.loginAttempts = 3;
      user.security.lockUntil = new Date(Date.now() + 3600000);

      await user.resetLoginAttempts();

      expect(user.security.loginAttempts).toBe(0);
      expect(user.security.lockUntil).toBeUndefined();
    });

    it('should check if account is locked', () => {
      user.security.lockUntil = new Date(Date.now() + 3600000);
      expect(user.isAccountLocked).toBe(true);

      user.security.lockUntil = new Date(Date.now() - 3600000);
      expect(user.isAccountLocked).toBe(false);
    });
  });

  describe('Profile Management', () => {
    let user;

    beforeEach(async () => {
      user = new User({
        fullName: 'Test User',
        email: 'test@example.com',
        phone: '+251911234567',
        password: 'TestPass123!'
      });
      await user.save();
    });

    it('should update profile information', async () => {
      const updateData = {
        fullName: 'Updated Name',
        phone: '+251911234568',
        updatedBy: user._id
      };

      await user.updateProfile(updateData);

      expect(user.fullName).toBe(updateData.fullName);
      expect(user.phone).toBe(updateData.phone);
      expect(user.metadata.updatedBy.toString()).toBe(user._id.toString());
    });

    it('should deactivate account', async () => {
      const reason = 'User requested deletion';

      await user.deactivate(reason);

      expect(user.isActive).toBe(false);
      expect(user.isSuspended).toBe(true);
      expect(user.suspensionReason).toBe(reason);
      expect(user.suspensionDate).toBeInstanceOf(Date);
    });

    it('should reactivate account', async () => {
      // First deactivate
      await user.deactivate('Test reason');

      // Then reactivate
      await user.reactivate(user._id);

      expect(user.isActive).toBe(true);
      expect(user.isSuspended).toBe(false);
      expect(user.suspensionReason).toBeUndefined();
    });
  });

  describe('Agent/Customer Relationships', () => {
    let agent, customer;

    beforeEach(async () => {
      agent = new User({
        fullName: 'Agent Smith',
        email: 'agent@example.com',
        phone: '+251911234567',
        password: 'AgentPass123!',
        role: 'agent'
      });

      customer = new User({
        fullName: 'Customer Doe',
        email: 'customer@example.com',
        phone: '+251911234568',
        password: 'CustomerPass123!',
        role: 'customer'
      });

      await agent.save();
      await customer.save();
    });

    it('should assign customer to agent', async () => {
      await agent.assignCustomer(customer._id, {
        commissionSplit: 0.8,
        notes: 'Primary customer'
      });

      expect(agent.relationships.assignedCustomers).toHaveLength(1);
      expect(agent.relationships.assignedCustomers[0].customer.toString()).toBe(customer._id.toString());
      expect(agent.relationships.assignedCustomers[0].commissionSplit).toBe(0.8);
    });

    it('should unassign customer from agent', async () => {
      await agent.assignCustomer(customer._id);

      expect(agent.relationships.assignedCustomers).toHaveLength(1);

      await agent.unassignCustomer(customer._id);

      const activeAssignments = agent.relationships.assignedCustomers.filter(
        assignment => assignment.isActive
      );
      expect(activeAssignments).toHaveLength(0);
    });

    it('should add communication record', async () => {
      const commData = {
        type: 'email',
        direction: 'outbound',
        subject: 'Policy Update',
        content: 'Your policy has been updated',
        agent: agent._id
      };

      await customer.addCommunication(commData);

      expect(customer.communicationHistory).toHaveLength(1);
      expect(customer.communicationHistory[0].type).toBe('email');
      expect(customer.communicationHistory[0].subject).toBe('Policy Update');
    });
  });

  describe('Permissions', () => {
    it('should check permissions for customer role', async () => {
      const customer = new User({
        fullName: 'Customer',
        email: 'customer@example.com',
        phone: '+251911234567',
        password: 'Pass123!',
        role: 'customer'
      });

      expect(customer.hasPermission('view_own_profile')).toBe(true);
      expect(customer.hasPermission('view_all_users')).toBe(false);
      expect(customer.hasPermission('*')).toBe(false);
    });

    it('should check permissions for admin role', async () => {
      const admin = new User({
        fullName: 'Admin',
        email: 'admin@example.com',
        phone: '+251911234567',
        password: 'Pass123!',
        role: 'admin'
      });

      expect(admin.hasPermission('view_own_profile')).toBe(true);
      expect(admin.hasPermission('view_all_users')).toBe(true);
      expect(admin.hasPermission('*')).toBe(true);
    });
  });

  describe('Virtual Properties', () => {
    it('should calculate user age', async () => {
      const birthDate = new Date();
      birthDate.setFullYear(birthDate.getFullYear() - 30);

      const user = new User({
        fullName: 'Test User',
        email: 'test@example.com',
        phone: '+251911234567',
        password: 'Pass123!',
        dateOfBirth: birthDate
      });

      expect(user.age).toBe(30);
    });

    it('should format full address', async () => {
      const user = new User({
        fullName: 'Test User',
        email: 'test@example.com',
        phone: '+251911234567',
        password: 'Pass123!',
        address: {
          street: '123 Main St',
          city: 'Addis Ababa',
          state: 'Addis Ababa',
          zipCode: '1000',
          country: 'Ethiopia'
        }
      });

      expect(user.fullAddress).toBe('123 Main St, Addis Ababa, Addis Ababa, 1000, Ethiopia');
    });

    it('should calculate days since last login', async () => {
      const lastLogin = new Date();
      lastLogin.setDate(lastLogin.getDate() - 5);

      const user = new User({
        fullName: 'Test User',
        email: 'test@example.com',
        phone: '+251911234567',
        password: 'Pass123!',
        lastLogin
      });

      expect(user.daysSinceLastLogin).toBe(5);
    });
  });

  describe('Data Export', () => {
    let user;

    beforeEach(async () => {
      user = new User({
        fullName: 'Export Test User',
        email: 'export@example.com',
        phone: '+251911234567',
        password: 'Pass123!',
        address: {
          street: '123 Export St',
          city: 'Addis Ababa',
          country: 'Ethiopia'
        },
        preferences: {
          language: 'en',
          notifications: {
            email: true,
            sms: false
          }
        }
      });
      await user.save();
    });

    it('should export basic user data', () => {
      const exported = user.exportData();

      expect(exported.basicInfo.fullName).toBe(user.fullName);
      expect(exported.basicInfo.email).toBe(user.email);
      expect(exported.basicInfo.role).toBe(user.role);
      expect(exported.address).toBeDefined();
      expect(exported.preferences).toBeDefined();
    });

    it('should export data with specific fields', () => {
      const exported = user.exportData(['address']);

      expect(exported.basicInfo).toBeDefined();
      expect(exported.address).toBeDefined();
      expect(exported.financialInfo).toBeUndefined();
    });
  });

  describe('GDPR Compliance', () => {
    let user;

    beforeEach(async () => {
      user = new User({
        fullName: 'GDPR Test User',
        email: 'gdpr@example.com',
        phone: '+251911234567',
        password: 'Pass123!',
        address: {
          street: '123 GDPR St',
          city: 'Addis Ababa'
        }
      });
      await user.save();
    });

    it('should anonymize user data', async () => {
      await user.anonymize();

      expect(user.fullName).toMatch(/^Anonymous User/);
      expect(user.email).toMatch(/^anonymous.*@deleted\.local$/);
      expect(user.phone).toBeNull();
      expect(user.address).toEqual({});
      expect(user.isActive).toBe(false);
      expect(user.isSuspended).toBe(true);
      expect(user.suspensionReason).toBe('Data anonymized for GDPR compliance');
    });
  });

  describe('Static Methods', () => {
    it('should find user by email', async () => {
      const user = await global.testUtils.createTestUser({
        email: 'findby@example.com'
      });

      const found = await User.findByEmail('findby@example.com');
      expect(found._id.toString()).toBe(user._id.toString());
    });

    it('should find user by phone', async () => {
      const user = await global.testUtils.createTestUser({
        phone: '+251911234999'
      });

      const found = await User.findByPhone('+251911234999');
      expect(found._id.toString()).toBe(user._id.toString());
    });

    it('should get user statistics', async () => {
      await global.testUtils.createTestUser({ isActive: true });
      await global.testUtils.createTestUser({ isActive: false });
      await global.testUtils.createTestUser({ isVerified: true });

      const stats = await User.getUserStats();

      expect(stats.totalUsers).toBe(3);
      expect(stats.activeUsers).toBe(2);
      expect(stats.verifiedUsers).toBe(1);
    });
  });
});