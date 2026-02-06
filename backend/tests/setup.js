import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import config from '../config/index.js';
import { jest } from '@jest/globals';

// Global test setup
let mongoServer;

// Setup before all tests
beforeAll(async () => {
  try {
    // Start in-memory MongoDB server
    mongoServer = await MongoMemoryServer.create();
    const mongoUri = mongoServer.getUri();

    // Connect to in-memory database
    await mongoose.connect(mongoUri, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });

    // Override config for testing
    process.env.NODE_ENV = 'test';
    process.env.MONGO_URI = mongoUri;
    process.env.JWT_SECRET = 'test_jwt_secret_for_testing_only';
    process.env.REDIS_URL = 'redis://localhost:6379'; // Use mock Redis

    console.log('✅ Test database connected');
  } catch (error) {
    console.error('❌ Failed to setup test database:', error);
    throw error;
  }
});

// Cleanup after each test
afterEach(async () => {
  try {
    // Clear all collections
    const collections = mongoose.connection.collections;
    for (const key in collections) {
      const collection = collections[key];
      await collection.deleteMany({});
    }
  } catch (error) {
    console.error('Error clearing collections:', error);
  }
});

// Cleanup after all tests
afterAll(async () => {
  try {
    // Close database connection
    await mongoose.connection.dropDatabase();
    await mongoose.connection.close();

    // Stop in-memory MongoDB server
    if (mongoServer) {
      await mongoServer.stop();
    }

    console.log('✅ Test database cleaned up');
  } catch (error) {
    console.error('Error cleaning up test database:', error);
  }
});

// Mock external services
jest.mock('../services/notificationService.js', () => ({
  default: {
    send: jest.fn().mockResolvedValue({ success: true }),
    sendBulk: jest.fn().mockResolvedValue({ successful: [], failed: [] }),
    sendEmail: jest.fn().mockResolvedValue(true),
    sendSMS: jest.fn().mockResolvedValue(true)
  }
}));

jest.mock('../services/paymentService.js', () => ({
  default: {
    initializePayment: jest.fn().mockResolvedValue({
      success: true,
      paymentId: 'test_payment_id',
      transactionId: 'PAY-20241212-123456789',
      amount: 1000,
      totalAmount: 1000
    }),
    processPayment: jest.fn().mockResolvedValue({
      success: true,
      status: 'completed'
    }),
    getPaymentStatus: jest.fn().mockResolvedValue({
      transactionId: 'PAY-20241212-123456789',
      status: 'completed',
      amount: 1000
    })
  }
}));

jest.mock('../services/documentService.js', () => ({
  default: {
    uploadFile: jest.fn().mockResolvedValue({
      success: true,
      fileId: 'test_file_id',
      url: '/uploads/test.jpg',
      filename: 'test.jpg'
    }),
    deleteFile: jest.fn().mockResolvedValue({ success: true }),
    generatePDF: jest.fn().mockResolvedValue(Buffer.from('PDF content'))
  }
}));

// Mock Redis
jest.mock('ioredis', () => {
  return jest.fn().mockImplementation(() => ({
    get: jest.fn(),
    set: jest.fn(),
    del: jest.fn(),
    keys: jest.fn(),
    on: jest.fn(),
    connect: jest.fn(),
    disconnect: jest.fn()
  }));
});

// Mock Cloudinary
jest.mock('cloudinary', () => ({
  v2: {
    config: jest.fn(),
    uploader: {
      upload: jest.fn().mockResolvedValue({
        public_id: 'test_public_id',
        secure_url: 'https://cloudinary.com/test.jpg'
      }),
      destroy: jest.fn().mockResolvedValue({ result: 'ok' })
    }
  }
}));

// Mock AWS SDK
jest.mock('aws-sdk', () => ({
  S3: jest.fn().mockImplementation(() => ({
    upload: jest.fn().mockReturnValue({
      promise: jest.fn().mockResolvedValue({
        Location: 'https://s3.amazonaws.com/bucket/test.jpg',
        Key: 'test.jpg'
      })
    }),
    deleteObject: jest.fn().mockReturnValue({
      promise: jest.fn().mockResolvedValue({})
    })
  })),
  config: {
    update: jest.fn()
  }
}));

// Global test utilities
global.testUtils = {
  // Create test user
  createTestUser: async (overrides = {}) => {
    const User = (await import('../models/User.js')).default;
    const testUser = {
      fullName: 'Test User',
      email: `test${Date.now()}@example.com`,
      phone: '+251911234567',
      password: 'TestPassword123!',
      role: 'customer',
      address: {
        street: '123 Test Street',
        city: 'Addis Ababa',
        country: 'Ethiopia'
      },
      ...overrides
    };

    const user = new User(testUser);
    await user.save();
    return user;
  },

  // Create test policy
  createTestPolicy: async (userId, overrides = {}) => {
    const Policy = (await import('../models/Policy.js')).default;
    const testPolicy = {
      policyNumber: `POL-TEST-${Date.now()}`,
      lineOfBusiness: 'motor',
      productName: 'Private Vehicle Comprehensive',
      customerId: userId,
      status: 'active',
      inceptionDate: new Date(),
      expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      sumInsured: 1000000,
      premiumBreakdown: {
        netPremium: 25000,
        grossPremium: 25000,
        vat: 3750,
        totalPayable: 28750
      },
      ...overrides
    };

    const policy = new Policy(testPolicy);
    await policy.save();
    return policy;
  },

  // Create test claim
  createTestClaim: async (policyId, userId, overrides = {}) => {
    const Claim = (await import('../models/Claim.js')).default;
    const testClaim = {
      claimNumber: `CLM-TEST-${Date.now()}`,
      policyId,
      customerId: userId,
      incidentDate: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), // 7 days ago
      incidentLocation: 'Addis Ababa, Ethiopia',
      incidentDescription: 'Test incident description',
      typeOfLoss: 'collision',
      estimatedLoss: 50000,
      status: 'submitted',
      ...overrides
    };

    const claim = new Claim(testClaim);
    await claim.save();
    return claim;
  },

  // Generate test JWT token
  generateTestToken: (userId = 'test_user_id', role = 'customer') => {
    const jwt = (await import('jsonwebtoken')).default;
    return jwt.sign(
      { userId, role, fullName: 'Test User' },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );
  },

  // Create test payment
  createTestPayment: async (policyId, userId, overrides = {}) => {
    const Payment = (await import('../models/Payment.js')).default;
    const testPayment = {
      transactionId: `PAY-TEST-${Date.now()}`,
      policyId,
      userId,
      amount: 25000,
      currency: 'ETB',
      paymentType: 'premium',
      status: 'completed',
      paymentDate: new Date(),
      description: 'Test payment',
      ...overrides
    };

    const payment = new Payment(testPayment);
    await payment.save();
    return payment;
  },

  // Mock request/response objects
  createMockReq: (overrides = {}) => ({
    user: { _id: 'test_user_id', role: 'customer' },
    body: {},
    query: {},
    params: {},
    headers: {},
    ip: '127.0.0.1',
    ...overrides
  }),

  createMockRes: () => {
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
      send: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      get: jest.fn().mockReturnThis(),
      cookie: jest.fn().mockReturnThis(),
      clearCookie: jest.fn().mockReturnThis(),
      redirect: jest.fn().mockReturnThis()
    };
    return res;
  },

  createMockNext: () => jest.fn()
};

// Custom Jest matchers
expect.extend({
  toBeValidObjectId(received) {
    const pass = /^[0-9a-fA-F]{24}$/.test(received);
    return {
      message: () => `expected ${received} to be a valid ObjectId`,
      pass
    };
  },

  toBeValidEmail(received) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const pass = emailRegex.test(received);
    return {
      message: () => `expected ${received} to be a valid email`,
      pass
    };
  },

  toBeValidPhone(received) {
    const phoneRegex = /^\+?[\d\s\-\(\)]+$/;
    const pass = phoneRegex.test(received);
    return {
      message: () => `expected ${received} to be a valid phone number`,
      pass
    };
  }
});

// Set longer timeout for integration tests
jest.setTimeout(30000);

// Suppress console logs during tests unless explicitly needed
const originalConsoleLog = console.log;
const originalConsoleError = console.error;
const originalConsoleWarn = console.warn;

beforeAll(() => {
  console.log = jest.fn();
  console.error = jest.fn();
  console.warn = jest.fn();
});

afterAll(() => {
  console.log = originalConsoleLog;
  console.error = originalConsoleError;
  console.warn = originalConsoleWarn;
});

// Export for use in tests
export { mongoServer };