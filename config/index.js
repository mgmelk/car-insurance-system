import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables
dotenv.config();

// Environment validation schema
const configSchema = {
  // Server Configuration
  NODE_ENV: {
    type: 'string',
    default: 'development',
    enum: ['development', 'staging', 'production', 'test']
  },
  PORT: {
    type: 'number',
    default: 5000,
    min: 1000,
    max: 99999
  },

  // Database Configuration
  MONGO_URI: {
    type: 'string',
    required: true,
    pattern: /^mongodb(\+srv)?:\/\/.+$/
  },
  DB_NAME: {
    type: 'string',
    default: 'tsehay_insurance'
  },
  DB_POOL_SIZE: {
    type: 'number',
    default: 10,
    min: 1,
    max: 100
  },

  // Redis Configuration
  REDIS_URL: {
    type: 'string',
    required: false
  },
  REDIS_HOST: {
    type: 'string',
    default: 'localhost'
  },
  REDIS_PORT: {
    type: 'number',
    default: 6379
  },
  REDIS_PASSWORD: {
    type: 'string',
    required: false
  },

  // Authentication Configuration
  JWT_SECRET: {
    type: 'string',
    required: true,
    minLength: 32
  },
  JWT_EXPIRES_IN: {
    type: 'string',
    default: '7d',
    pattern: /^\d+[smhd]$/
  },
  JWT_REFRESH_SECRET: {
    type: 'string',
    required: false
  },
  JWT_REFRESH_EXPIRES_IN: {
    type: 'string',
    default: '30d'
  },

  // Email Configuration
  SMTP_HOST: {
    type: 'string',
    required: false
  },
  SMTP_PORT: {
    type: 'number',
    default: 587
  },
  SMTP_USER: {
    type: 'string',
    required: false
  },
  SMTP_PASS: {
    type: 'string',
    required: false
  },
  SMTP_FROM: {
    type: 'string',
    default: 'noreply@tsehayinsurance.com'
  },

  // Payment Gateway Configuration
  TELEBIRR_APP_ID: {
    type: 'string',
    required: false
  },
  TELEBIRR_APP_KEY: {
    type: 'string',
    required: false
  },
  TELEBIRR_MERCHANT_CODE: {
    type: 'string',
    required: false
  },

  CBE_MERCHANT_ID: {
    type: 'string',
    required: false
  },
  CBE_API_KEY: {
    type: 'string',
    required: false
  },

  STRIPE_SECRET_KEY: {
    type: 'string',
    required: false
  },
  STRIPE_WEBHOOK_SECRET: {
    type: 'string',
    required: false
  },

  // File Storage Configuration
  STORAGE_TYPE: {
    type: 'string',
    default: 'local',
    enum: ['local', 'cloudinary', 's3']
  },
  UPLOAD_PATH: {
    type: 'string',
    default: path.join(process.cwd(), 'uploads')
  },
  MAX_FILE_SIZE: {
    type: 'number',
    default: 10 * 1024 * 1024 // 10MB
  },

  // Cloudinary Configuration
  CLOUDINARY_CLOUD_NAME: {
    type: 'string',
    required: false
  },
  CLOUDINARY_API_KEY: {
    type: 'string',
    required: false
  },
  CLOUDINARY_API_SECRET: {
    type: 'string',
    required: false
  },

  // AWS S3 Configuration
  AWS_ACCESS_KEY_ID: {
    type: 'string',
    required: false
  },
  AWS_SECRET_ACCESS_KEY: {
    type: 'string',
    required: false
  },
  AWS_REGION: {
    type: 'string',
    default: 'us-east-1'
  },
  AWS_S3_BUCKET: {
    type: 'string',
    required: false
  },

  // Security Configuration
  BCRYPT_ROUNDS: {
    type: 'number',
    default: 12,
    min: 8,
    max: 20
  },
  ENCRYPTION_KEY: {
    type: 'string',
    required: false,
    minLength: 32
  },

  // Rate Limiting Configuration
  RATE_LIMIT_ENABLED: {
    type: 'boolean',
    default: true
  },
  RATE_LIMIT_WINDOW: {
    type: 'number',
    default: 15 * 60 * 1000 // 15 minutes
  },
  RATE_LIMIT_MAX: {
    type: 'number',
    default: 100
  },

  // Cache Configuration
  CACHE_ENABLED: {
    type: 'boolean',
    default: true
  },
  CACHE_TTL: {
    type: 'number',
    default: 300 // 5 minutes
  },

  // Logging Configuration
  LOG_LEVEL: {
    type: 'string',
    default: 'info',
    enum: ['error', 'warn', 'info', 'debug']
  },
  LOG_FILE: {
    type: 'string',
    default: 'logs/app.log'
  },

  // API Configuration
  API_PREFIX: {
    type: 'string',
    default: '/api'
  },
  API_VERSION: {
    type: 'string',
    default: 'v1'
  },

  // Frontend Configuration
  FRONTEND_URL: {
    type: 'string',
    default: 'http://localhost:3000'
  },
  CORS_ORIGINS: {
    type: 'array',
    default: ['http://localhost:3000', 'http://127.0.0.1:3000']
  },

  // Feature Flags
  ENABLE_2FA: {
    type: 'boolean',
    default: false
  },
  ENABLE_AUDIT_LOG: {
    type: 'boolean',
    default: true
  },
  ENABLE_NOTIFICATIONS: {
    type: 'boolean',
    default: true
  },

  // Business Configuration
  COMPANY_NAME: {
    type: 'string',
    default: 'Tsehay Insurance S.C.'
  },
  COMPANY_EMAIL: {
    type: 'string',
    default: 'info@tsehayinsurance.com'
  },
  COMPANY_PHONE: {
    type: 'string',
    default: '+251 911 234 567'
  },
  CURRENCY: {
    type: 'string',
    default: 'ETB'
  },
  TIMEZONE: {
    type: 'string',
    default: 'Africa/Addis_Ababa'
  }
};

/**
 * Configuration validator
 */
class ConfigValidator {
  static validate(config) {
    const errors = [];
    const validatedConfig = {};

    for (const [key, schema] of Object.entries(configSchema)) {
      const value = config[key] || process.env[key];
      const validatedValue = this.validateField(key, value, schema);

      if (validatedValue === undefined) {
        if (schema.required) {
          errors.push(`Required configuration '${key}' is missing`);
        } else {
          validatedConfig[key] = schema.default;
        }
      } else {
        validatedConfig[key] = validatedValue;
      }
    }

    if (errors.length > 0) {
      throw new Error(`Configuration validation failed:\n${errors.join('\n')}`);
    }

    return validatedConfig;
  }

  static validateField(key, value, schema) {
    // Handle undefined values
    if (value === undefined || value === '') {
      return schema.required ? undefined : schema.default;
    }

    // Convert string values to appropriate types
    let convertedValue = value;
    if (typeof value === 'string') {
      switch (schema.type) {
        case 'number':
          convertedValue = parseFloat(value);
          if (isNaN(convertedValue)) {
            throw new Error(`Configuration '${key}' must be a valid number`);
          }
          break;
        case 'boolean':
          convertedValue = ['true', '1', 'yes', 'on'].includes(value.toLowerCase());
          break;
        case 'array':
          try {
            convertedValue = JSON.parse(value);
            if (!Array.isArray(convertedValue)) {
              throw new Error();
            }
          } catch {
            convertedValue = value.split(',').map(item => item.trim());
          }
          break;
      }
    }

    // Type validation
    if (typeof convertedValue !== schema.type && !(schema.type === 'number' && typeof convertedValue === 'string' && !isNaN(parseFloat(convertedValue)))) {
      throw new Error(`Configuration '${key}' must be of type ${schema.type}`);
    }

    // Enum validation
    if (schema.enum && !schema.enum.includes(convertedValue)) {
      throw new Error(`Configuration '${key}' must be one of: ${schema.enum.join(', ')}`);
    }

    // Pattern validation
    if (schema.pattern && !schema.pattern.test(convertedValue)) {
      throw new Error(`Configuration '${key}' does not match required pattern`);
    }

    // Range validation for numbers
    if (schema.type === 'number') {
      if (schema.min !== undefined && convertedValue < schema.min) {
        throw new Error(`Configuration '${key}' must be at least ${schema.min}`);
      }
      if (schema.max !== undefined && convertedValue > schema.max) {
        throw new Error(`Configuration '${key}' must be at most ${schema.max}`);
      }
    }

    // String length validation
    if (schema.type === 'string') {
      if (schema.minLength && convertedValue.length < schema.minLength) {
        throw new Error(`Configuration '${key}' must be at least ${schema.minLength} characters long`);
      }
      if (schema.maxLength && convertedValue.length > schema.maxLength) {
        throw new Error(`Configuration '${key}' must be at most ${schema.maxLength} characters long`);
      }
    }

    return convertedValue;
  }
}

/**
 * Configuration manager
 */
class ConfigManager {
  constructor() {
    this.config = {};
    this.loadConfig();
  }

  loadConfig() {
    try {
      // Load from .env file if it exists
      const envPath = path.join(process.cwd(), '.env');
      if (fs.existsSync(envPath)) {
        dotenv.config({ path: envPath });
      }

      // Load environment-specific config
      const nodeEnv = process.env.NODE_ENV || 'development';
      const envConfigPath = path.join(process.cwd(), `config/${nodeEnv}.js`);
      let envConfig = {};

      if (fs.existsSync(envConfigPath)) {
        envConfig = (await import(envConfigPath)).default;
      }

      // Merge configurations
      const rawConfig = { ...process.env, ...envConfig };

      // Validate and set configuration
      this.config = ConfigValidator.validate(rawConfig);

      // Set additional computed values
      this.setComputedValues();

      console.log(`✅ Configuration loaded for ${nodeEnv} environment`);

    } catch (error) {
      console.error('❌ Configuration loading failed:', error.message);
      throw error;
    }
  }

  setComputedValues() {
    // Database URL
    if (!this.config.MONGO_URI) {
      this.config.MONGO_URI = `mongodb://127.0.0.1:27017/${this.config.DB_NAME}`;
    }

    // Redis URL
    if (!this.config.REDIS_URL && this.config.REDIS_HOST) {
      const auth = this.config.REDIS_PASSWORD ? `:${this.config.REDIS_PASSWORD}@` : '';
      this.config.REDIS_URL = `redis://${auth}${this.config.REDIS_HOST}:${this.config.REDIS_PORT}`;
    }

    // Upload directories
    this.config.UPLOAD_DIRS = {
      documents: path.join(this.config.UPLOAD_PATH, 'documents'),
      images: path.join(this.config.UPLOAD_PATH, 'images'),
      temp: path.join(this.config.UPLOAD_PATH, 'temp'),
      policies: path.join(this.config.UPLOAD_PATH, 'policies'),
      claims: path.join(this.config.UPLOAD_PATH, 'claims')
    };

    // Ensure upload directories exist
    Object.values(this.config.UPLOAD_DIRS).forEach(dir => {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    });
  }

  get(key) {
    return this.config[key];
  }

  getAll() {
    return { ...this.config };
  }

  set(key, value) {
    // Validate the new value
    const schema = configSchema[key];
    if (schema) {
      const validatedValue = ConfigValidator.validateField(key, value, schema);
      this.config[key] = validatedValue;
    } else {
      this.config[key] = value;
    }
  }

  isProduction() {
    return this.config.NODE_ENV === 'production';
  }

  isDevelopment() {
    return this.config.NODE_ENV === 'development';
  }

  isTest() {
    return this.config.NODE_ENV === 'test';
  }

  // Environment-specific getters
  get database() {
    return {
      uri: this.config.MONGO_URI,
      name: this.config.DB_NAME,
      poolSize: this.config.DB_POOL_SIZE
    };
  }

  get redis() {
    return {
      url: this.config.REDIS_URL,
      host: this.config.REDIS_HOST,
      port: this.config.REDIS_PORT,
      password: this.config.REDIS_PASSWORD
    };
  }

  get jwt() {
    return {
      secret: this.config.JWT_SECRET,
      expiresIn: this.config.JWT_EXPIRES_IN,
      refreshSecret: this.config.JWT_REFRESH_SECRET,
      refreshExpiresIn: this.config.JWT_REFRESH_EXPIRES_IN
    };
  }

  get email() {
    return {
      host: this.config.SMTP_HOST,
      port: this.config.SMTP_PORT,
      user: this.config.SMTP_USER,
      pass: this.config.SMTP_PASS,
      from: this.config.SMTP_FROM
    };
  }

  get storage() {
    return {
      type: this.config.STORAGE_TYPE,
      uploadPath: this.config.UPLOAD_PATH,
      maxFileSize: this.config.MAX_FILE_SIZE,
      uploadDirs: this.config.UPLOAD_DIRS
    };
  }

  get security() {
    return {
      bcryptRounds: this.config.BCRYPT_ROUNDS,
      encryptionKey: this.config.ENCRYPTION_KEY,
      enable2FA: this.config.ENABLE_2FA,
      enableAuditLog: this.config.ENABLE_AUDIT_LOG
    };
  }

  get rateLimit() {
    return {
      enabled: this.config.RATE_LIMIT_ENABLED,
      window: this.config.RATE_LIMIT_WINDOW,
      max: this.config.RATE_LIMIT_MAX
    };
  }

  get cache() {
    return {
      enabled: this.config.CACHE_ENABLED,
      ttl: this.config.CACHE_TTL
    };
  }

  get api() {
    return {
      prefix: this.config.API_PREFIX,
      version: this.config.API_VERSION
    };
  }

  get company() {
    return {
      name: this.config.COMPANY_NAME,
      email: this.config.COMPANY_EMAIL,
      phone: this.config.COMPANY_PHONE,
      currency: this.config.CURRENCY,
      timezone: this.config.TIMEZONE
    };
  }
}

// Create singleton instance
const configManager = new ConfigManager();

// Export the configuration manager
export default configManager;

// Export convenience functions
export const config = configManager.getAll();
export const getConfig = (key) => configManager.get(key);
export const setConfig = (key, value) => configManager.set(key, value);
export const isProduction = () => configManager.isProduction();
export const isDevelopment = () => configManager.isDevelopment();
export const isTest = () => configManager.isTest();