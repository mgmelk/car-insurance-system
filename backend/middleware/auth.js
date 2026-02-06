import jwt from "jsonwebtoken";
import User from "../models/User.js";
import crypto from "crypto";
import moment from "moment";
import { RateLimiterMemory } from "rate-limiter-flexible";

// Rate limiting configurations
const authRateLimiter = new RateLimiterMemory({
  keyPrefix: 'auth',
  points: 5, // Number of attempts
  duration: 60 * 15, // Per 15 minutes
  blockDuration: 60 * 60 * 2, // Block for 2 hours
});

const apiRateLimiter = new RateLimiterMemory({
  keyPrefix: 'api',
  points: 100, // Number of requests
  duration: 60 * 15, // Per 15 minutes
});

// Cache for user permissions and roles
const userPermissionCache = new Map();
const CACHE_TTL = 10 * 60 * 1000; // 10 minutes

/**
 * Enhanced Authentication Middleware
 * Supports multiple token types, device tracking, and security features
 */
export const authMiddleware = async (req, res, next) => {
  console.log(`[authMiddleware] Processing request for ${req.path}`);
  try {
    const token = extractToken(req);

    if (!token) {
      return res.status(401).json({
        success: false,
        error: { message: 'Authentication token missing', code: 'TOKEN_MISSING' }
      });
    }

    const decoded = verifyToken(token);
    if (!decoded) {
      return res.status(401).json({
        success: false,
        error: { message: 'Invalid or expired token', code: 'TOKEN_INVALID' }
      });
    }

    const user = await User.findById(decoded.id)
      .select('-password -security.passwordResetToken -security.emailVerificationToken -security.twoFactorSecret');

    if (!user) {
      return res.status(401).json({
        success: false,
        error: { message: 'User not found', code: 'USER_NOT_FOUND' }
      });
    }

    // Check account status
    if (user.isSuspended) {
      return res.status(403).json({
        success: false,
        error: {
          message: 'Account is suspended',
          reason: user.suspensionReason,
          code: 'ACCOUNT_SUSPENDED'
        }
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        error: {
          message: 'Account is deactivated',
          code: 'ACCOUNT_INACTIVE'
        }
      });
    }

    // Check for suspicious activity
    const suspiciousActivity = checkForSuspiciousActivity(req, user);
    if (suspiciousActivity) {
      logSuspiciousActivity(user._id, suspiciousActivity, req).catch(err =>
        console.error('[authMiddleware] Security logging failed:', err.message)
      );
    }

    req.user = user;
    req.token = {
      id: decoded.jti || 'no-jti',
      issuedAt: decoded.iat,
      expiresAt: decoded.exp,
      type: decoded.type || 'access'
    };

    next();

  } catch (error) {
    console.error('[authMiddleware] Authentication error:', error);
    return res.status(500).json({
      success: false,
      error: {
        message: 'Authentication service error',
        code: 'AUTH_SERVICE_ERROR'
      }
    });
  }
};

/**
 * Advanced Role-Based Access Control Middleware
 */
export const roleMiddleware = (allowedRoles = [], options = {}) => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: {
            message: 'Authentication required',
            code: 'AUTH_REQUIRED'
          }
        });
      }

      const userRole = req.user.role;
      const hasAccess = checkRoleAccess(userRole, allowedRoles, options);

      if (!hasAccess) {
        // Log unauthorized access attempt
        await logSecurityEvent(req.user._id, 'unauthorized_access', {
          attemptedRoles: allowedRoles,
          userRole,
          resource: req.originalUrl,
          method: req.method
        }, req);

        return res.status(403).json({
          success: false,
          error: {
            message: 'Access forbidden: Insufficient permissions',
            code: 'INSUFFICIENT_PERMISSIONS',
            requiredRoles: allowedRoles,
            userRole
          }
        });
      }

      // Attach permissions to request for later use
      req.permissions = await getUserPermissions(req.user._id);

      next();

    } catch (error) {
      console.error('Authorization error:', error);
      return res.status(500).json({
        success: false,
        error: {
          message: 'Authorization service error',
          code: 'AUTHZ_SERVICE_ERROR'
        }
      });
    }
  };
};

/**
 * Permission-Based Access Control Middleware
 */
export const permissionMiddleware = (requiredPermissions = []) => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: {
            message: 'Authentication required',
            code: 'AUTH_REQUIRED'
          }
        });
      }

      const userPermissions = await getUserPermissions(req.user._id);
      const hasAllPermissions = requiredPermissions.every(permission =>
        userPermissions.includes(permission)
      );

      if (!hasAllPermissions) {
        await logSecurityEvent(req.user._id, 'insufficient_permissions', {
          requiredPermissions,
          userPermissions,
          resource: req.originalUrl,
          method: req.method
        }, req);

        return res.status(403).json({
          success: false,
          error: {
            message: 'Access forbidden: Missing required permissions',
            code: 'MISSING_PERMISSIONS',
            requiredPermissions,
            userPermissions
          }
        });
      }

      next();

    } catch (error) {
      console.error('Permission check error:', error);
      return res.status(500).json({
        success: false,
        error: {
          message: 'Permission service error',
          code: 'PERMISSION_SERVICE_ERROR'
        }
      });
    }
  };
};

/**
 * Two-Factor Authentication Middleware
 */
export const twoFactorMiddleware = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: {
          message: 'Authentication required',
          code: 'AUTH_REQUIRED'
        }
      });
    }

    const user = req.user;

    // Check if 2FA is enabled for this user
    if (!user.security.twoFactorEnabled) {
      return next();
    }

    // Check if 2FA has been verified in this session
    const twoFactorVerified = req.session?.twoFactorVerified ||
      req.headers['x-2fa-verified'] === 'true';

    if (!twoFactorVerified) {
      return res.status(403).json({
        success: false,
        error: {
          message: 'Two-factor authentication required',
          code: 'TWO_FACTOR_REQUIRED',
          twoFactorMethod: user.security.twoFactorMethod
        }
      });
    }

    next();

  } catch (error) {
    console.error('2FA middleware error:', error);
    return res.status(500).json({
      success: false,
      error: {
        message: 'Two-factor authentication service error',
        code: 'TWO_FA_SERVICE_ERROR'
      }
    });
  }
};

/**
 * API Rate Limiting Middleware
 */
export const rateLimitMiddleware = (options = {}) => {
  const limiter = new RateLimiterMemory({
    keyPrefix: options.keyPrefix || 'api',
    points: options.points || 100,
    duration: options.duration || (60 * 15), // 15 minutes
    blockDuration: options.blockDuration || (60 * 60), // 1 hour
  });

  return async (req, res, next) => {
    try {
      const key = options.keyGenerator ? options.keyGenerator(req) : req.ip;
      await limiter.consume(key);
      next();
    } catch (rejRes) {
      const retryAfter = Math.ceil(rejRes.msBeforeNext / 1000);
      res.set('Retry-After', retryAfter);
      return res.status(429).json({
        success: false,
        error: {
          message: 'API rate limit exceeded',
          retryAfter,
          code: 'RATE_LIMIT_EXCEEDED'
        }
      });
    }
  };
};

/**
 * Request Validation Middleware
 */
export const validationMiddleware = (schema) => {
  return (req, res, next) => {
    try {
      const { error, value } = schema.validate(req.body, { abortEarly: false });

      if (error) {
        const errors = error.details.map(detail => ({
          field: detail.path.join('.'),
          message: detail.message,
          code: detail.type
        }));

        return res.status(400).json({
          success: false,
          error: {
            message: 'Validation failed',
            code: 'VALIDATION_ERROR',
            details: errors
          }
        });
      }

      req.validatedData = value;
      next();

    } catch (error) {
      console.error('Validation middleware error:', error);
      return res.status(500).json({
        success: false,
        error: {
          message: 'Validation service error',
          code: 'VALIDATION_SERVICE_ERROR'
        }
      });
    }
  };
};

/**
 * Audit Logging Middleware
 */
export const auditMiddleware = (options = {}) => {
  return async (req, res, next) => {
    const startTime = Date.now();

    // Store original response methods
    // TEMPORARILY DISABLED AUDIT LOGGING TO DEBUG
    /*
    const originalSend = res.send;
    const originalJson = res.json;

    // Override response methods to capture response data
    res.send = function (data) {
      res.responseData = data;
      return originalSend.call(this, data);
    };

    res.json = function (data) {
      try {
        res.responseData = JSON.stringify(data);
      } catch (err) {
        console.error('[AUTH] Error stringifying response:', err.message);
      }
      return originalJson.call(this, data);
    };

    // Log after response is sent
    res.on('finish', async () => {
      try {
        const duration = Date.now() - startTime;

        const auditLog = {
          timestamp: new Date(),
          userId: req.user?._id,
          userRole: req.user?.role,
          method: req.method,
          url: req.originalUrl,
          userAgent: req.get('User-Agent'),
          ipAddress: req.ip,
          statusCode: res.statusCode,
          duration,
          requestSize: JSON.stringify(req.body || {}).length,
          responseSize: res.responseData ? (typeof res.responseData === 'string' ? res.responseData.length : JSON.stringify(res.responseData).length) : 0,
          query: req.query,
          params: req.params,
          headers: {
            contentType: req.get('Content-Type'),
            accept: req.get('Accept'),
            origin: req.get('Origin')
          }
        };

        // Log to database if configured
        if (options.logToDatabase) {
          await logAuditEvent(auditLog);
        }

        // Log to console for development
        if (process.env.NODE_ENV === 'development') {
          console.log(`[AUDIT] ${req.method} ${req.originalUrl} - ${res.statusCode} (${duration}ms)`);
        }

      } catch (error) {
        console.error('Audit logging error:', error);
      }
    });
    */

    next();
  };
};

/**
 * Security Headers Middleware
 */
export const securityHeadersMiddleware = (req, res, next) => {
  // Set security headers
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'X-XSS-Protection': '1; mode=block',
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
    'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'",
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'geolocation=(), microphone=(), camera=()'
  });

  // Add request ID for tracking
  req.requestId = crypto.randomUUID();

  next();
};

/**
 * CORS Enhanced Middleware
 */
export const corsMiddleware = (options = {}) => {
  const allowedOrigins = options.allowedOrigins || ['http://localhost:3000'];
  const allowedMethods = options.allowedMethods || ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'];
  const allowedHeaders = options.allowedHeaders || ['Content-Type', 'Authorization', 'X-Requested-With'];
  const exposedHeaders = options.exposedHeaders || ['X-Total-Count', 'X-Request-ID'];

  return (req, res, next) => {
    const origin = req.headers.origin;

    // Check if origin is allowed
    if (allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
      res.set('Access-Control-Allow-Origin', origin || '*');
    }

    res.set({
      'Access-Control-Allow-Methods': allowedMethods.join(', '),
      'Access-Control-Allow-Headers': allowedHeaders.join(', '),
      'Access-Control-Expose-Headers': exposedHeaders.join(', '),
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Max-Age': '86400' // 24 hours
    });

    // Handle preflight requests
    if (req.method === 'OPTIONS') {
      return res.status(200).end();
    }

    next();
  };
};

/**
 * Device Tracking Middleware
 */
export const deviceTrackingMiddleware = async (req, res, next) => {
  try {
    if (!req.user) {
      return next();
    }

    const deviceInfo = {
      userAgent: req.get('User-Agent'),
      ip: req.ip,
      fingerprint: req.headers['x-device-fingerprint'],
      platform: req.headers['sec-ch-ua-platform']?.replace(/"/g, ''),
      mobile: /Mobile|Android|iPhone/i.test(req.get('User-Agent'))
    };

    // Store device information for security monitoring
    req.deviceInfo = deviceInfo;

    // Check for device changes (potential security risk)
    const loginHistory = req.user.loginHistory || [];
    const lastLogin = loginHistory.length > 0 ? loginHistory[loginHistory.length - 1] : null;
    if (lastLogin && (
      lastLogin.ip !== deviceInfo.ip ||
      !lastLogin.userAgent?.includes(deviceInfo.platform)
    )) {
      await logSecurityEvent(req.user._id, 'device_change', {
        previousDevice: {
          ip: lastLogin.ip,
          userAgent: lastLogin.userAgent
        },
        currentDevice: deviceInfo
      }, req);
    }

    next();

  } catch (error) {
    console.error('Device tracking error:', error);
    next(); // Don't fail the request due to tracking issues
  }
};

/**
 * Feature Flag Middleware
 */
export const featureFlagMiddleware = (featureName) => {
  return async (req, res, next) => {
    try {
      const isEnabled = await checkFeatureFlag(featureName, req.user);

      if (!isEnabled) {
        return res.status(403).json({
          success: false,
          error: {
            message: `Feature '${featureName}' is not available`,
            code: 'FEATURE_DISABLED'
          }
        });
      }

      req.featureFlags = req.featureFlags || {};
      req.featureFlags[featureName] = true;

      next();

    } catch (error) {
      console.error('Feature flag error:', error);
      return res.status(500).json({
        success: false,
        error: {
          message: 'Feature flag service error',
          code: 'FEATURE_FLAG_ERROR'
        }
      });
    }
  };
};

/**
 * Maintenance Mode Middleware
 */
export const maintenanceMiddleware = (req, res, next) => {
  const maintenanceMode = process.env.MAINTENANCE_MODE === 'true';

  if (maintenanceMode) {
    // Allow admins to access during maintenance
    if (req.user?.role === 'admin') {
      return next();
    }

    return res.status(503).json({
      success: false,
      error: {
        message: 'Service temporarily unavailable for maintenance',
        code: 'MAINTENANCE_MODE',
        estimatedTime: process.env.MAINTENANCE_END_TIME
      }
    });
  }

  next();
};

/**
 * API Versioning Middleware
 */
export const apiVersionMiddleware = (req, res, next) => {
  const version = req.headers['api-version'] ||
    req.headers['accept-version'] ||
    req.query.version ||
    'v1';

  // Validate version
  const supportedVersions = ['v1', 'v2'];
  if (!supportedVersions.includes(version)) {
    return res.status(400).json({
      success: false,
      error: {
        message: `API version '${version}' is not supported`,
        code: 'UNSUPPORTED_API_VERSION',
        supportedVersions
      }
    });
  }

  req.apiVersion = version;
  res.set('API-Version', version);

  next();
};

/**
 * Request ID Middleware
 */
export const requestIdMiddleware = (req, res, next) => {
  req.requestId = req.headers['x-request-id'] || crypto.randomUUID();
  res.set('X-Request-ID', req.requestId);
  next();
};

/**
 * Health Check Middleware (for load balancers)
 */
export const healthCheckMiddleware = (req, res) => {
  if (req.url === '/health' || req.url === '/api/health') {
    res.status(200).json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      version: process.env.npm_package_version || '1.0.0',
      environment: process.env.NODE_ENV || 'development'
    });
  } else {
    res.status(404).json({ error: 'Not found' });
  }
};

// Helper Functions

function extractToken(req) {
  // Check multiple sources for token
  return (
    req.headers.authorization?.split(' ')[1] ||
    req.headers['x-access-token'] ||
    req.query.token ||
    req.cookies?.accessToken ||
    req.headers['x-api-key']
  );
}

function verifyToken(token) {
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    return decoded;
  } catch (error) {
    console.error('Token verification error:', error.message);
    return null;
  }
}

function checkRoleAccess(userRole, allowedRoles, options = {}) {
  // Handle wildcard permissions
  if (allowedRoles.includes('*')) return true;

  // Check direct role match
  if (allowedRoles.includes(userRole)) return true;

  // Check hierarchical roles (admin > supervisor > manager > agent > customer)
  const roleHierarchy = {
    'customer': 1,
    'agent': 2,
    'claim_officer': 3,
    'underwriter': 4,
    'manager': 5,
    'supervisor': 6,
    'admin': 7
  };

  const userLevel = roleHierarchy[userRole] || 0;
  const requiredLevel = Math.max(...allowedRoles.map(role => roleHierarchy[role] || 0));

  return userLevel >= requiredLevel;
}

async function getUserPermissions(userId) {
  // Check cache first
  const cacheKey = `permissions_${userId}`;
  const cached = userPermissionCache.get(cacheKey);

  if (cached && (Date.now() - cached.timestamp) < CACHE_TTL) {
    return cached.permissions;
  }

  // Fetch from database
  const user = await User.findById(userId);
  if (!user) return [];

  const permissions = [];

  // Base permissions by role
  const rolePermissions = {
    customer: [
      'view_own_profile', 'edit_own_profile', 'view_own_policies',
      'view_own_claims', 'create_claim', 'view_own_payments'
    ],
    agent: [
      'view_assigned_customers', 'view_customer_policies', 'view_customer_claims',
      'create_policy', 'update_policy', 'create_claim', 'update_claim',
      'view_reports', 'manage_own_clients'
    ],
    claim_officer: [
      'view_all_claims', 'update_claim_status', 'process_claims',
      'view_claim_reports', 'view_customer_details', 'create_claim_notes'
    ],
    underwriter: [
      'review_policies', 'approve_policies', 'reject_policies',
      'view_underwriting_reports', 'set_premium_rates', 'view_risk_assessments'
    ],
    admin: ['*'],
    supervisor: [
      'view_team_performance', 'manage_team', 'approve_actions',
      'view_advanced_reports', 'manage_permissions', 'audit_actions'
    ],
    manager: [
      'view_department_performance', 'manage_department', 'strategic_planning',
      'budget_management', 'policy_approval', 'executive_reports'
    ]
  };

  permissions.push(...(rolePermissions[user.role] || []));

  // Cache the result
  userPermissionCache.set(cacheKey, {
    permissions,
    timestamp: Date.now()
  });

  return permissions;
}

function checkForSuspiciousActivity(req, user) {
  const currentIP = req.ip;
  const userAgent = req.get('User-Agent');

  // Check for unusual login patterns
  const recentLogins = (user.loginHistory || []).slice(-5); // Last 5 logins

  // Check for IP change
  const ipChanged = recentLogins.some(login => login.ip !== currentIP);

  // Check for unusual time of access
  const currentHour = new Date().getHours();
  const unusualTime = currentHour < 6 || currentHour > 22; // Outside 6 AM - 10 PM

  // Check for rapid successive logins
  const rapidLogins = recentLogins.length >= 3 &&
    recentLogins.every((login, index) =>
      index === 0 || (new Date(login.timestamp) - new Date(recentLogins[index - 1].timestamp)) < 300000 // 5 minutes
    );

  if (ipChanged || unusualTime || rapidLogins) {
    return {
      type: ipChanged ? 'ip_change' : unusualTime ? 'unusual_time' : 'rapid_logins',
      severity: ipChanged ? 'medium' : 'low',
      details: {
        currentIP,
        userAgent,
        currentHour
      }
    };
  }

  return null;
}

async function logAuthEvent(userId, eventType, req) {
  // Implementation would log to audit database
  console.log(`Auth event: ${eventType} for user ${userId} from ${req.ip}`);
}

async function logSecurityEvent(userId, eventType, details, req) {
  // Implementation would log security events
  console.log(`Security event: ${eventType} for user ${userId}`, details);
}

async function logSuspiciousActivity(userId, activity, req) {
  const user = await User.findById(userId);
  if (user) {
    await user.addSuspiciousActivity({
      type: activity.type,
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      location: activity.details,
      action: 'login_attempt'
    });
  }
}

async function logAuditEvent(auditLog) {
  // Implementation would save to audit collection
  console.log('Audit log:', auditLog);
}

async function checkFeatureFlag(featureName, user) {
  // Implementation would check feature flags from database or config
  const featureFlags = {
    'advanced_reporting': ['admin', 'supervisor', 'manager'],
    'bulk_operations': ['admin', 'supervisor'],
    'api_access': ['admin', 'agent', 'claim_officer']
  };

  const allowedRoles = featureFlags[featureName];
  return !allowedRoles || (user && allowedRoles.includes(user.role));
}

export {
  authMiddleware as authenticate,
  roleMiddleware as requireRole,
  permissionMiddleware as requirePermission,
  twoFactorMiddleware as requireTwoFactor,
  rateLimitMiddleware as rateLimit,
  validationMiddleware as validate,
  auditMiddleware as audit,
  securityHeadersMiddleware as securityHeaders,
  corsMiddleware as cors,
  deviceTrackingMiddleware as trackDevice,
  featureFlagMiddleware as requireFeature,
  maintenanceMiddleware as checkMaintenance,
  apiVersionMiddleware as apiVersion,
  requestIdMiddleware as requestId,
  healthCheckMiddleware as healthCheck
};
