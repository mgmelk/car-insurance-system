import crypto from "crypto";
import helmet from "helmet";
import express from "express";
import rateLimit from "express-rate-limit";
import slowDown from "express-slow-down";
import hpp from "hpp";
import mongoSanitize from "express-mongo-sanitize";
import xss from "xss-clean";
import cors from "cors";
import compression from "compression";

// Security event types
const SECURITY_EVENTS = {
  SQL_INJECTION_ATTEMPT: 'sql_injection_attempt',
  XSS_ATTEMPT: 'xss_attempt',
  CSRF_ATTEMPT: 'csrf_attempt',
  BRUTE_FORCE_ATTEMPT: 'brute_force_attempt',
  SUSPICIOUS_REQUEST: 'suspicious_request',
  MALICIOUS_FILE_UPLOAD: 'malicious_file_upload',
  UNAUTHORIZED_ACCESS: 'unauthorized_access',
  SUSPICIOUS_IP: 'suspicious_ip',
  DATA_EXPOSURE_ATTEMPT: 'data_exposure_attempt'
};

/**
 * Enhanced Helmet configuration for security headers
 */
export const securityHeaders = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'", "https://api.stripe.com", "wss:", "ws:"],
      frameSrc: ["'none'"],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: [],
    },
  },
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true
  },
  noSniff: true,
  xssFilter: true,
  referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  permissionsPolicy: {
    features: {
      geolocation: ["'none'"],
      microphone: ["'none'"],
      camera: ["'none'"],
      payment: ["'self'"],
      usb: ["'none'"]
    }
  }
});

/**
 * Request sanitization middleware
 */
export const sanitizeRequest = [
  // Data sanitization against NoSQL injection
  // mongoSanitize({
  //   replaceWith: '_'
  // }),

  // Data sanitization against XSS
  // xss(),

  // Prevent HTTP Parameter Pollution
  // hpp({
  //   whitelist: [
  //     'sort', 'fields', 'limit', 'page', // API features
  //     'duration', 'difficulty' // Application specific
  //   ]
  // }),

  // Remove undefined and null values from request body
  // (req, res, next) => {
  //   if (req.body && typeof req.body === 'object') {
  //     req.body = removeEmptyValues(req.body);
  //   }
  //   // if (req.query && typeof req.query === 'object') {
  //   //     req.query = removeEmptyValues(req.query);
  //   // }
  //   next();
  // }
];

/**
 * SQL Injection detection middleware
 */
export const sqlInjectionProtection = (req, res, next) => {
  const sqlPatterns = [
    /(\b(union|select|insert|update|delete|drop|create|alter|exec|execute)\b)/i,
    /('|(\\x27)|(\\x2D\\x2D)|(\\%27)|(\\%2D\\%2D))/i,
    /(<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>)/gi,
    /(\b(or|and)\b\s+\d+\s*=\s*\d+)/i,
    /(\bscript\b)/i
  ];

  const checkValue = (value, path = '') => {
    if (typeof value === 'string') {
      for (const pattern of sqlPatterns) {
        if (pattern.test(value)) {
          logSecurityEvent(SECURITY_EVENTS.SQL_INJECTION_ATTEMPT, {
            value,
            path,
            ip: req.ip,
            userAgent: req.get('User-Agent'),
            url: req.originalUrl
          });
          return true;
        }
      }
    } else if (typeof value === 'object' && value !== null) {
      for (const [key, val] of Object.entries(value)) {
        if (checkValue(val, `${path}.${key}`)) {
          return true;
        }
      }
    }
    return false;
  };

  // Check request body, query, and params
  if (checkValue(req.body) || checkValue(req.query) || checkValue(req.params)) {
    return res.status(400).json({
      success: false,
      error: {
        message: 'Malicious request detected',
        code: 'MALICIOUS_REQUEST'
      }
    });
  }

  next();
};

/**
 * File upload security middleware
 */
export const fileUploadSecurity = (options = {}) => {
  const config = {
    maxFileSize: options.maxFileSize || 5 * 1024 * 1024, // 5MB
    allowedTypes: options.allowedTypes || ['image/jpeg', 'image/png', 'image/gif', 'application/pdf'],
    allowedExtensions: options.allowedExtensions || ['.jpg', '.jpeg', '.png', '.gif', '.pdf'],
    scanForMalware: options.scanForMalware || false,
    ...options
  };

  return (req, res, next) => {
    if (!req.files && !req.file) return next();

    const files = req.files || [req.file];
    const filesArray = Array.isArray(files) ? files : Object.values(files).flat();

    for (const file of filesArray) {
      // Check file size
      if (file.size > config.maxFileSize) {
        logSecurityEvent(SECURITY_EVENTS.MALICIOUS_FILE_UPLOAD, {
          filename: file.name,
          size: file.size,
          maxSize: config.maxFileSize,
          ip: req.ip
        });
        return res.status(400).json({
          success: false,
          error: {
            message: `File size exceeds limit of ${config.maxFileSize / (1024 * 1024)}MB`,
            code: 'FILE_TOO_LARGE'
          }
        });
      }

      // Check MIME type
      if (!config.allowedTypes.includes(file.mimetype)) {
        logSecurityEvent(SECURITY_EVENTS.MALICIOUS_FILE_UPLOAD, {
          filename: file.name,
          mimetype: file.mimetype,
          allowedTypes: config.allowedTypes,
          ip: req.ip
        });
        return res.status(400).json({
          success: false,
          error: {
            message: 'File type not allowed',
            code: 'INVALID_FILE_TYPE'
          }
        });
      }

      // Check file extension
      const extension = file.originalname.toLowerCase().substring(file.originalname.lastIndexOf('.'));
      if (!config.allowedExtensions.includes(extension)) {
        logSecurityEvent(SECURITY_EVENTS.MALICIOUS_FILE_UPLOAD, {
          filename: file.name,
          extension,
          allowedExtensions: config.allowedExtensions,
          ip: req.ip
        });
        return res.status(400).json({
          success: false,
          error: {
            message: 'File extension not allowed',
            code: 'INVALID_FILE_EXTENSION'
          }
        });
      }

      // Basic malware scanning (filename patterns)
      const maliciousPatterns = [
        /\.(exe|bat|cmd|com|pif|scr|vb|vbs|js|jar|ps1|sh)$/i,
        /<script/i,
        /javascript:/i,
        /vbscript:/i
      ];

      for (const pattern of maliciousPatterns) {
        if (pattern.test(file.originalname)) {
          logSecurityEvent(SECURITY_EVENTS.MALICIOUS_FILE_UPLOAD, {
            filename: file.name,
            pattern: pattern.toString(),
            ip: req.ip
          });
          return res.status(400).json({
            success: false,
            error: {
              message: 'Potentially malicious file detected',
              code: 'MALICIOUS_FILE'
            }
          });
        }
      }

      // Scan file content for basic patterns (if enabled)
      if (config.scanForMalware && file.buffer) {
        const content = file.buffer.toString('utf8', 0, 1000); // First 1000 chars
        if (/<script/i.test(content) || /javascript:/i.test(content)) {
          logSecurityEvent(SECURITY_EVENTS.MALICIOUS_FILE_UPLOAD, {
            filename: file.name,
            contentPattern: 'script_tags',
            ip: req.ip
          });
          return res.status(400).json({
            success: false,
            error: {
              message: 'File contains potentially malicious content',
              code: 'MALICIOUS_CONTENT'
            }
          });
        }
      }
    }

    next();
  };
};

/**
 * CSRF protection middleware
 */
export const csrfProtection = (options = {}) => {
  const tokens = new Map();
  const tokenExpiry = options.expiry || 60 * 60 * 1000; // 1 hour

  return [
    // Generate CSRF token
    (req, res, next) => {
      const token = crypto.randomBytes(32).toString('hex');
      const tokenKey = `${req.session?.id || req.ip}:${Date.now()}`;

      tokens.set(tokenKey, {
        token,
        expires: Date.now() + tokenExpiry
      });

      // Clean expired tokens
      for (const [key, value] of tokens.entries()) {
        if (value.expires < Date.now()) {
          tokens.delete(key);
        }
      }

      res.locals.csrfToken = token;
      req.csrfToken = token;
      next();
    },

    // Validate CSRF token
    (req, res, next) => {
      if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
        return next();
      }

      const token = req.body._csrf || req.headers['x-csrf-token'] || req.headers['csrf-token'];

      if (!token) {
        logSecurityEvent(SECURITY_EVENTS.CSRF_ATTEMPT, {
          method: req.method,
          url: req.originalUrl,
          ip: req.ip
        });
        return res.status(403).json({
          success: false,
          error: {
            message: 'CSRF token missing',
            code: 'CSRF_TOKEN_MISSING'
          }
        });
      }

      // Find and validate token
      let tokenValid = false;
      for (const [key, value] of tokens.entries()) {
        if (value.token === token && value.expires > Date.now()) {
          tokens.delete(key); // Use once
          tokenValid = true;
          break;
        }
      }

      if (!tokenValid) {
        logSecurityEvent(SECURITY_EVENTS.CSRF_ATTEMPT, {
          token,
          method: req.method,
          url: req.originalUrl,
          ip: req.ip
        });
        return res.status(403).json({
          success: false,
          error: {
            message: 'Invalid or expired CSRF token',
            code: 'INVALID_CSRF_TOKEN'
          }
        });
      }

      next();
    }
  ];
};

/**
 * Suspicious activity detection
 */
export const suspiciousActivityDetection = (req, res, next) => {
  const checks = [
    // Check for unusual user agents
    {
      condition: () => {
        const ua = req.get('User-Agent');
        return !ua || ua.length < 10 || /bot|crawl|spider|scanner/i.test(ua);
      },
      event: SECURITY_EVENTS.SUSPICIOUS_REQUEST,
      details: { reason: 'unusual_user_agent' }
    },

    // Check for rapid requests from same IP
    {
      condition: () => {
        // This would typically use a rate limiter or session tracking
        return false; // Placeholder
      },
      event: SECURITY_EVENTS.BRUTE_FORCE_ATTEMPT,
      details: { reason: 'rapid_requests' }
    },

    // Check for suspicious headers
    {
      condition: () => {
        const suspiciousHeaders = ['x-forwarded-for', 'x-real-ip'];
        return suspiciousHeaders.some(header => req.get(header) && req.get(header).includes(','));
      },
      event: SECURITY_EVENTS.SUSPICIOUS_REQUEST,
      details: { reason: 'suspicious_headers' }
    },

    // Check for data exposure attempts
    {
      condition: () => {
        const url = req.originalUrl.toLowerCase();
        return url.includes('/admin') && !req.user?.role === 'admin';
      },
      event: SECURITY_EVENTS.DATA_EXPOSURE_ATTEMPT,
      details: { reason: 'admin_endpoint_access' }
    }
  ];

  for (const check of checks) {
    if (check.condition()) {
      logSecurityEvent(check.event, {
        ...check.details,
        ip: req.ip,
        url: req.originalUrl,
        method: req.method,
        userAgent: req.get('User-Agent'),
        userId: req.user?.id
      });

      // For critical security events, block the request
      if ([SECURITY_EVENTS.BRUTE_FORCE_ATTEMPT, SECURITY_EVENTS.DATA_EXPOSURE_ATTEMPT].includes(check.event)) {
        return res.status(403).json({
          success: false,
          error: {
            message: 'Suspicious activity detected',
            code: 'SUSPICIOUS_ACTIVITY'
          }
        });
      }
    }
  }

  next();
};

/**
 * API key authentication middleware
 */
export const apiKeyAuth = (req, res, next) => {
  const apiKey = req.headers['x-api-key'] || req.query.api_key;

  if (!apiKey) {
    return res.status(401).json({
      success: false,
      error: {
        message: 'API key required',
        code: 'API_KEY_MISSING'
      }
    });
  }

  // Validate API key (this would check against database)
  if (!isValidApiKey(apiKey)) {
    logSecurityEvent(SECURITY_EVENTS.UNAUTHORIZED_ACCESS, {
      apiKey: apiKey.substring(0, 8) + '...', // Partial key for logging
      ip: req.ip,
      url: req.originalUrl
    });
    return res.status(401).json({
      success: false,
      error: {
        message: 'Invalid API key',
        code: 'INVALID_API_KEY'
      }
    });
  }

  req.apiKey = apiKey;
  next();
};

/**
 * Request encryption/decryption middleware
 */
export const requestEncryption = (options = {}) => {
  const algorithm = options.algorithm || 'aes-256-gcm';
  const key = crypto.scryptSync(options.secret || process.env.ENCRYPTION_KEY || 'default_secret', 'salt', 32);
  const ivLength = options.ivLength || 16;

  return [
    // Decrypt incoming encrypted requests
    (req, res, next) => {
      if (!req.headers['x-encrypted']) return next();

      try {
        const encryptedData = req.body.encrypted;
        if (!encryptedData) throw new Error('No encrypted data');

        const decipher = crypto.createDecipher(algorithm, key);
        let decrypted = decipher.update(encryptedData, 'hex', 'utf8');
        decrypted += decipher.final('utf8');

        req.body = JSON.parse(decrypted);
        next();
      } catch (error) {
        return res.status(400).json({
          success: false,
          error: {
            message: 'Failed to decrypt request',
            code: 'DECRYPTION_FAILED'
          }
        });
      }
    },

    // Encrypt outgoing responses
    (req, res, next) => {
      if (!req.headers['x-encrypted-response']) return next();

      const originalJson = res.json;
      res.json = function(data) {
        try {
          const cipher = crypto.createCipher(algorithm, key);
          let encrypted = cipher.update(JSON.stringify(data), 'utf8', 'hex');
          encrypted += cipher.final('hex');

          res.set('X-Encrypted-Response', 'true');
          return originalJson.call(this, { encrypted });
        } catch (error) {
          return originalJson.call(this, {
            success: false,
            error: { message: 'Encryption failed', code: 'ENCRYPTION_FAILED' }
          });
        }
      };

      next();
    }
  ];
};

/**
 * Security audit logging
 */
export const securityAudit = (req, res, next) => {
  const startTime = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - startTime;

    // Log security-relevant requests
    if (res.statusCode >= 400 || req.method !== 'GET') {
      logSecurityEvent('api_request', {
        method: req.method,
        url: req.originalUrl,
        statusCode: res.statusCode,
        duration,
        ip: req.ip,
        userAgent: req.get('User-Agent'),
        userId: req.user?.id,
        userRole: req.user?.role,
        requestSize: JSON.stringify(req.body || {}).length,
        responseSize: res.get('Content-Length') || 0
      });
    }
  });

  next();
};

/**
 * DDoS protection middleware
 */
export const ddosProtection = [
  // Basic rate limiting
  rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // limit each IP to 100 requests per windowMs
    message: {
      success: false,
      error: {
        message: 'Too many requests from this IP, please try again later.',
        code: 'TOO_MANY_REQUESTS'
      }
    },
    standardHeaders: true,
    legacyHeaders: false,
  }),

  // Speed limiting for abusive clients
  slowDown({
    windowMs: 15 * 60 * 1000, // 15 minutes
    delayAfter: 50, // allow 50 requests per windowMs without delay
    delayMs: () => 500, // add 500ms delay per request after delayAfter
  })
];

/**
 * Content compression middleware
 */
export const compressionSecurity = compression({
  level: 6, // Balance between speed and compression
  threshold: 1024, // Only compress responses over 1KB
  filter: (req, res) => {
    // Don't compress if client doesn't support it
    if (!req.headers['accept-encoding']) return false;

    // Don't compress for HEAD requests
    if (req.method === 'HEAD') return false;

    // Use default filter
    return compression.filter(req, res);
  }
});

/**
 * Security monitoring and alerting
 */
export class SecurityMonitor {
  constructor() {
    this.events = [];
    this.alerts = new Map();
    this.maxEvents = 1000;

    // Process alerts every minute
    setInterval(() => this.processAlerts(), 60 * 1000);
  }

  logEvent(eventType, details) {
    this.events.push({
      type: eventType,
      details,
      timestamp: new Date()
    });

    // Keep only recent events
    if (this.events.length > this.maxEvents) {
      this.events = this.events.slice(-this.maxEvents);
    }

    // Check for alert conditions
    this.checkAlertConditions(eventType, details);
  }

  checkAlertConditions(eventType, details) {
    const alertRules = {
      [SECURITY_EVENTS.SQL_INJECTION_ATTEMPT]: { threshold: 3, window: 5 * 60 * 1000 },
      [SECURITY_EVENTS.BRUTE_FORCE_ATTEMPT]: { threshold: 5, window: 15 * 60 * 1000 },
      [SECURITY_EVENTS.UNAUTHORIZED_ACCESS]: { threshold: 10, window: 10 * 60 * 1000 }
    };

    const rule = alertRules[eventType];
    if (!rule) return;

    const now = Date.now();
    const windowStart = now - rule.window;

    const recentEvents = this.events.filter(
      event => event.type === eventType &&
               event.timestamp.getTime() > windowStart &&
               event.details.ip === details.ip
    );

    if (recentEvents.length >= rule.threshold) {
      this.triggerAlert(eventType, details, recentEvents.length);
    }
  }

  triggerAlert(eventType, details, count) {
    const alertKey = `${eventType}:${details.ip}`;
    if (this.alerts.has(alertKey)) return; // Already alerted

    this.alerts.set(alertKey, {
      eventType,
      details,
      count,
      timestamp: new Date()
    });

    console.error(`🚨 SECURITY ALERT: ${eventType.toUpperCase()}`, {
      count,
      ip: details.ip,
      details,
      timestamp: new Date()
    });

    // Here you would send alerts to administrators, log to external systems, etc.
  }

  processAlerts() {
    const now = Date.now();
    const expiryTime = 30 * 60 * 1000; // 30 minutes

    // Remove expired alerts
    for (const [key, alert] of this.alerts.entries()) {
      if (now - alert.timestamp.getTime() > expiryTime) {
        this.alerts.delete(key);
      }
    }
  }

  getStats() {
    const stats = {};
    for (const event of this.events) {
      stats[event.type] = (stats[event.type] || 0) + 1;
    }
    return {
      totalEvents: this.events.length,
      eventCounts: stats,
      activeAlerts: this.alerts.size
    };
  }
}

// Global security monitor
export const securityMonitor = new SecurityMonitor();

// Helper functions
function removeEmptyValues(obj) {
  const cleaned = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== null && value !== undefined && value !== '') {
      if (typeof value === 'object' && !Array.isArray(value)) {
        cleaned[key] = removeEmptyValues(value);
      } else {
        cleaned[key] = value;
      }
    }
  }
  return cleaned;
}

function logSecurityEvent(eventType, details) {
  securityMonitor.logEvent(eventType, details);

  // Log to console for development
  console.warn(`[SECURITY] ${eventType}:`, details);
}

function isValidApiKey(apiKey) {
  // This would validate against database
  // For now, just check if it exists
  return apiKey && apiKey.length > 10;
}

// Export security middleware stack
export const securityMiddleware = [
  securityHeaders,
  // ...sanitizeRequest, // Temporarily disabled - causing JSON parsing issues
  sqlInjectionProtection,
  suspiciousActivityDetection,
  securityAudit
];

export {
  securityHeaders as helmet,
  compressionSecurity as compression
};