import { RateLimiterMemory } from "rate-limiter-flexible";

/**
 * General purpose rate limiting middleware
 */
export const rateLimit = (type = 'api', options = {}) => {
  // Simple rate limiter for basic functionality
  const limiter = new RateLimiterMemory({
    points: 1000, // Very high limit for testing
    duration: 60 * 60, // 1 hour
    blockDuration: 0, // No blocking
    keyPrefix: type
  });

  return async (req, res, next) => {
    try {
      await limiter.consume(req.ip);
      next();
    } catch (rejRes) {
      return res.status(429).json({
        success: false,
        error: {
          message: 'Rate limit exceeded',
          code: 'RATE_LIMIT_EXCEEDED'
        }
      });
    }
  };
};

/**
 * Brute force protection middleware
 */
export const bruteForceProtection = (options = {}) => {
  const limiter = new RateLimiterMemory({
    points: 100, // High limit for testing
    duration: 60 * 60, // 1 hour
    blockDuration: 0, // No blocking
    keyPrefix: 'brute_force'
  });

  return async (req, res, next) => {
    try {
      await limiter.consume(req.ip);
      next();
    } catch (rejRes) {
      return res.status(429).json({
        success: false,
        error: {
          message: 'Too many failed attempts',
          code: 'BRUTE_FORCE_DETECTED'
        }
      });
    }
  };
};

// Export convenience functions
export {
  rateLimit as default
};