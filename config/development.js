// Development environment configuration
export default {
  // Development-specific overrides
  LOG_LEVEL: 'debug',
  CACHE_ENABLED: false,
  RATE_LIMIT_ENABLED: false,

  // Development database (can be overridden by .env)
  MONGO_URI: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/tsehay_insurance_dev',

  // Development email (use Mailtrap or similar)
  SMTP_HOST: process.env.SMTP_HOST || 'smtp.mailtrap.io',
  SMTP_PORT: process.env.SMTP_PORT || 2525,
  SMTP_USER: process.env.SMTP_USER || '',
  SMTP_PASS: process.env.SMTP_PASS || '',

  // Development payment gateways (use test/sandbox accounts)
  TELEBIRR_APP_ID: process.env.TELEBIRR_APP_ID || 'dev_app_id',
  TELEBIRR_APP_KEY: process.env.TELEBIRR_APP_KEY || 'dev_app_key',
  TELEBIRR_MERCHANT_CODE: process.env.TELEBIRR_MERCHANT_CODE || 'dev_merchant',

  CBE_MERCHANT_ID: process.env.CBE_MERCHANT_ID || 'dev_merchant_id',
  CBE_API_KEY: process.env.CBE_API_KEY || 'dev_api_key',

  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY || 'sk_test_...',
  STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET || 'whsec_...',

  // Development storage
  STORAGE_TYPE: 'local',
  UPLOAD_PATH: './uploads/dev',

  // Development security (less strict)
  BCRYPT_ROUNDS: 8, // Faster hashing for development
  ENABLE_2FA: false,

  // Development features
  ENABLE_AUDIT_LOG: false, // Disable to reduce log noise
  ENABLE_NOTIFICATIONS: true,

  // Development frontend
  FRONTEND_URL: 'http://localhost:3000',
  CORS_ORIGINS: ['http://localhost:3000', 'http://127.0.0.1:3000', 'http://localhost:3001'],

  // Development-specific settings
  DEBUG_MODE: true,
  SHOW_STACK_TRACES: true,
  ENABLE_SWAGGER: true,
  ENABLE_GRAPHQL_PLAYGROUND: true
};