// Production environment configuration
export default {
  // Production-specific overrides
  LOG_LEVEL: 'warn',
  CACHE_ENABLED: true,
  RATE_LIMIT_ENABLED: true,

  // Production database
  MONGO_URI: process.env.MONGO_URI,
  DB_NAME: 'tsehay_insurance_prod',
  DB_POOL_SIZE: 20,

  // Production Redis
  REDIS_URL: process.env.REDIS_URL,

  // Production email
  SMTP_HOST: process.env.SMTP_HOST,
  SMTP_PORT: process.env.SMTP_PORT || 587,
  SMTP_USER: process.env.SMTP_USER,
  SMTP_PASS: process.env.SMTP_PASS,

  // Production payment gateways
  TELEBIRR_APP_ID: process.env.TELEBIRR_APP_ID,
  TELEBIRR_APP_KEY: process.env.TELEBIRR_APP_KEY,
  TELEBIRR_MERCHANT_CODE: process.env.TELEBIRR_MERCHANT_CODE,

  CBE_MERCHANT_ID: process.env.CBE_MERCHANT_ID,
  CBE_API_KEY: process.env.CBE_API_KEY,

  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
  STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,

  // Production storage
  STORAGE_TYPE: process.env.STORAGE_TYPE || 's3',
  UPLOAD_PATH: './uploads/prod',

  // Production security (strictest settings)
  BCRYPT_ROUNDS: 15,
  ENABLE_2FA: true,
  ENCRYPTION_KEY: process.env.ENCRYPTION_KEY,

  // Production features
  ENABLE_AUDIT_LOG: true,
  ENABLE_NOTIFICATIONS: true,

  // Production frontend
  FRONTEND_URL: process.env.FRONTEND_URL || 'https://tsehayinsurance.com',
  CORS_ORIGINS: [
    'https://tsehayinsurance.com',
    'https://www.tsehayinsurance.com',
    'https://admin.tsehayinsurance.com'
  ],

  // Production monitoring and alerting
  ENABLE_PERFORMANCE_MONITORING: true,
  ENABLE_ERROR_TRACKING: true,
  ENABLE_HEALTH_CHECKS: true,
  SENTRY_DSN: process.env.SENTRY_DSN,
  NEW_RELIC_LICENSE_KEY: process.env.NEW_RELIC_LICENSE_KEY,
  DATADOG_API_KEY: process.env.DATADOG_API_KEY,

  // Production-specific settings
  DEBUG_MODE: false,
  SHOW_STACK_TRACES: false,
  ENABLE_SWAGGER: false,
  ENABLE_GRAPHQL_PLAYGROUND: false,
  MAINTENANCE_MODE: false,

  // Production rate limiting (stricter)
  RATE_LIMIT_MAX: 50,
  RATE_LIMIT_WINDOW: 15 * 60 * 1000,

  // Production cache settings
  CACHE_TTL: 600, // 10 minutes

  // Production backup settings
  ENABLE_AUTOMATIC_BACKUPS: true,
  BACKUP_FREQUENCY: 'daily',
  BACKUP_RETENTION_DAYS: 30,

  // Production SSL/TLS settings
  FORCE_HTTPS: true,
  SSL_CERT_PATH: process.env.SSL_CERT_PATH,
  SSL_KEY_PATH: process.env.SSL_KEY_PATH,

  // Production cluster settings
  ENABLE_CLUSTERING: true,
  MAX_WORKERS: process.env.MAX_WORKERS || 'auto',

  // Production compliance
  ENABLE_GDPR_COMPLIANCE: true,
  ENABLE_DATA_ENCRYPTION: true,
  ENABLE_AUDIT_TRAILS: true,
  DATA_RETENTION_DAYS: 2555, // 7 years for financial data

  // Production CDN settings
  CDN_URL: process.env.CDN_URL,
  ENABLE_CDN: true,

  // Production email settings
  EMAIL_RATE_LIMIT: 100, // emails per hour
  SMS_RATE_LIMIT: 50, // SMS per hour

  // Production business rules
  MIN_POLICY_AMOUNT: 1000, // ETB
  MAX_POLICY_AMOUNT: 10000000, // ETB
  BUSINESS_HOURS_START: 8,
  BUSINESS_HOURS_END: 17,
  SUPPORT_TIMEZONE: 'Africa/Addis_Ababa'
};