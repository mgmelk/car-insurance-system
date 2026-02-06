// Staging environment configuration
export default {
  // Staging-specific overrides
  LOG_LEVEL: 'info',
  CACHE_ENABLED: true,
  RATE_LIMIT_ENABLED: true,

  // Staging database
  MONGO_URI: process.env.MONGO_URI,
  DB_NAME: 'tsehay_insurance_staging',

  // Staging Redis
  REDIS_URL: process.env.REDIS_URL,

  // Staging email
  SMTP_HOST: process.env.SMTP_HOST,
  SMTP_PORT: process.env.SMTP_PORT || 587,
  SMTP_USER: process.env.SMTP_USER,
  SMTP_PASS: process.env.SMTP_PASS,

  // Staging payment gateways
  TELEBIRR_APP_ID: process.env.TELEBIRR_APP_ID,
  TELEBIRR_APP_KEY: process.env.TELEBIRR_APP_KEY,
  TELEBIRR_MERCHANT_CODE: process.env.TELEBIRR_MERCHANT_CODE,

  CBE_MERCHANT_ID: process.env.CBE_MERCHANT_ID,
  CBE_API_KEY: process.env.CBE_API_KEY,

  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
  STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,

  // Staging storage
  STORAGE_TYPE: process.env.STORAGE_TYPE || 'cloudinary',
  UPLOAD_PATH: './uploads/staging',

  // Staging security
  BCRYPT_ROUNDS: 12,
  ENABLE_2FA: true,

  // Staging features
  ENABLE_AUDIT_LOG: true,
  ENABLE_NOTIFICATIONS: true,

  // Staging frontend
  FRONTEND_URL: process.env.FRONTEND_URL || 'https://staging.tsehayinsurance.com',
  CORS_ORIGINS: [
    'https://staging.tsehayinsurance.com',
    'https://admin-staging.tsehayinsurance.com'
  ],

  // Staging monitoring
  ENABLE_PERFORMANCE_MONITORING: true,
  ENABLE_ERROR_TRACKING: true,
  SENTRY_DSN: process.env.SENTRY_DSN,

  // Staging-specific settings
  DEBUG_MODE: false,
  SHOW_STACK_TRACES: false,
  ENABLE_SWAGGER: true,
  ENABLE_GRAPHQL_PLAYGROUND: false,
  MAINTENANCE_MODE: false
};