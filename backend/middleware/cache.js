import NodeCache from "node-cache";
import Redis from "ioredis";
import crypto from "crypto";
import zlib from "zlib";

// Redis configuration
let redisClient;
try {
  if (process.env.REDIS_URL) {
    redisClient = new Redis(process.env.REDIS_URL);
    console.log('✅ Redis cache connected');
  } else {
    console.log('⚠️  Redis not configured, using in-memory cache');
  }
} catch (error) {
  console.warn('Redis connection failed, using in-memory cache');
}

// In-memory cache as fallback
const memoryCache = new NodeCache({
  stdTTL: 300, // 5 minutes default TTL
  checkperiod: 60, // Check for expired keys every 60 seconds
  useClones: false
});

// Cache configuration
const CACHE_CONFIG = {
  default: {
    ttl: 300, // 5 minutes
    compress: false
  },
  user: {
    ttl: 600, // 10 minutes
    compress: true
  },
  policy: {
    ttl: 1800, // 30 minutes
    compress: true
  },
  claim: {
    ttl: 900, // 15 minutes
    compress: true
  },
  report: {
    ttl: 3600, // 1 hour
    compress: true
  },
  static: {
    ttl: 86400, // 24 hours
    compress: true
  }
};

/**
 * Main caching interface
 */
class CacheManager {
  constructor() {
    this.client = redisClient || memoryCache;
    this.isRedis = !!redisClient;
  }

  async get(key) {
    try {
      const data = await this.client.get(key);
      if (!data) return null;

      // Decompress if needed
      if (this.isRedis && data.startsWith('compressed:')) {
        const compressedData = Buffer.from(data.substring(11), 'base64');
        return JSON.parse(zlib.gunzipSync(compressedData).toString());
      }

      return JSON.parse(data);
    } catch (error) {
      console.error('Cache get error:', error);
      return null;
    }
  }

  async set(key, value, ttl = null) {
    try {
      const serializedValue = JSON.stringify(value);

      if (this.isRedis) {
        const options = ttl ? { EX: ttl } : {};
        await this.client.set(key, serializedValue, options);
      } else {
        this.client.set(key, serializedValue, ttl || 300);
      }
    } catch (error) {
      console.error('Cache set error:', error);
    }
  }

  async setCompressed(key, value, ttl = null) {
    try {
      const serializedValue = JSON.stringify(value);
      const compressedData = zlib.gzipSync(serializedValue);
      const compressedString = `compressed:${compressedData.toString('base64')}`;

      if (this.isRedis) {
        const options = ttl ? { EX: ttl } : {};
        await this.client.set(key, compressedString, options);
      } else {
        this.client.set(key, compressedString, ttl || 300);
      }
    } catch (error) {
      console.error('Cache compressed set error:', error);
    }
  }

  async del(key) {
    try {
      if (this.isRedis) {
        await this.client.del(key);
      } else {
        this.client.del(key);
      }
    } catch (error) {
      console.error('Cache delete error:', error);
    }
  }

  async flush() {
    try {
      if (this.isRedis) {
        await this.client.flushall();
      } else {
        this.client.flushAll();
      }
    } catch (error) {
      console.error('Cache flush error:', error);
    }
  }

  async keys(pattern = '*') {
    try {
      if (this.isRedis) {
        return await this.client.keys(pattern);
      } else {
        return this.client.keys();
      }
    } catch (error) {
      console.error('Cache keys error:', error);
      return [];
    }
  }

  async getStats() {
    try {
      if (this.isRedis) {
        const info = await this.client.info();
        return {
          type: 'redis',
          connected: this.client.status === 'ready',
          info: info
        };
      } else {
        const stats = this.client.getStats();
        return {
          type: 'memory',
          keys: stats.keys,
          hits: stats.hits,
          misses: stats.misses,
          hitRate: stats.hits / (stats.hits + stats.misses) * 100
        };
      }
    } catch (error) {
      console.error('Cache stats error:', error);
      return { error: error.message };
    }
  }
}

// Global cache manager instance
const cacheManager = new CacheManager();

/**
 * HTTP response caching middleware
 */
export const cacheResponse = (options = {}) => {
  const config = {
    type: options.type || 'default',
    ttl: options.ttl || CACHE_CONFIG[options.type]?.ttl || 300,
    compress: options.compress || CACHE_CONFIG[options.type]?.compress || false,
    keyGenerator: options.keyGenerator || defaultKeyGenerator,
    condition: options.condition || (() => true),
    headers: options.headers || {}
  };

  return async (req, res, next) => {
    // Skip caching if condition fails
    if (!config.condition(req)) {
      return next();
    }

    const cacheKey = config.keyGenerator(req);

    try {
      // Check cache first
      const cachedResponse = await cacheManager.get(cacheKey);
      if (cachedResponse) {
        // Set cached headers
        res.set({
          'X-Cache-Status': 'HIT',
          'X-Cache-TTL': config.ttl,
          ...config.headers
        });

        // Return cached response
        return res.status(cachedResponse.statusCode).json(cachedResponse.data);
      }

      // Cache miss - intercept response
      const originalSend = res.send;
      const originalJson = res.json;

      res.send = function (data) {
        // Don't cache error responses by default
        if (res.statusCode >= 400 && !options.cacheErrors) {
          return originalSend.call(this, data);
        }

        const responseToCache = {
          statusCode: res.statusCode,
          data: typeof data === 'string' ? JSON.parse(data) : data,
          headers: res.getHeaders(),
          cachedAt: new Date().toISOString()
        };

        // Cache the response
        if (config.compress) {
          cacheManager.setCompressed(cacheKey, responseToCache, config.ttl);
        } else {
          cacheManager.set(cacheKey, responseToCache, config.ttl);
        }

        // Set cache headers
        res.set({
          'X-Cache-Status': 'MISS',
          'X-Cache-TTL': config.ttl,
          ...config.headers
        });

        return originalSend.call(this, data);
      };

      res.json = function (data) {
        return res.send(JSON.stringify(data));
      };

      next();

    } catch (error) {
      console.error('Response caching error:', error);
      next();
    }
  };
};

/**
 * Cache invalidation middleware
 */
export const invalidateCache = (patterns = []) => {
  return async (req, res, next) => {
    // Store patterns for post-request invalidation
    req.cacheInvalidationPatterns = patterns;
    res.on('finish', async () => {
      try {
        for (const pattern of patterns) {
          await invalidateByPattern(pattern);
        }
      } catch (error) {
        console.error('Cache invalidation error:', error);
      }
    });
    next();
  };
};

/**
 * Database query result caching
 */
export const cacheQuery = (options = {}) => {
  const config = {
    ttl: options.ttl || 300,
    keyPrefix: options.keyPrefix || 'query',
    compress: options.compress || false,
    condition: options.condition || (() => true)
  };

  return (queryFunction) => {
    return async (...args) => {
      if (!config.condition(...args)) {
        return queryFunction(...args);
      }

      const cacheKey = `${config.keyPrefix}:${generateQueryKey(args)}`;

      try {
        // Check cache
        const cachedResult = await cacheManager.get(cacheKey);
        if (cachedResult) {
          return cachedResult;
        }

        // Execute query
        const result = await queryFunction(...args);

        // Cache result
        if (config.compress) {
          await cacheManager.setCompressed(cacheKey, result, config.ttl);
        } else {
          await cacheManager.set(cacheKey, result, config.ttl);
        }

        return result;

      } catch (error) {
        console.error('Query caching error:', error);
        // Fallback to direct query execution
        return queryFunction(...args);
      }
    };
  };
};

/**
 * User session caching
 */
export const cacheUser = (ttl = 600) => {
  return async (req, res, next) => {
    console.log(`TRACE: cacheUser called for ${req.url}, req.user exists: ${!!req.user}`);
    if (!req.user) return next();

    const cacheKey = `user:${req.user._id}`;
    console.log(`TRACE: cacheUser setting cache for key: ${cacheKey}`);

    try {
      // Cache user data for faster subsequent requests
      await cacheManager.set(cacheKey, req.user, ttl);
      console.log(`TRACE: cacheUser set successful for key: ${cacheKey}`);
      next();
    } catch (error) {
      console.error('User caching error:', error);
      next();
    }
  };
};

/**
 * API response caching with ETags
 */
export const etagCache = (options = {}) => {
  return async (req, res, next) => {
    const cacheKey = `etag:${req.originalUrl}:${JSON.stringify(req.query)}`;

    try {
      const cachedData = await cacheManager.get(cacheKey);
      if (cachedData) {
        const clientETag = req.get('If-None-Match');
        const serverETag = cachedData.etag;

        if (clientETag === serverETag) {
          res.status(304).end();
          return;
        }

        res.set({
          'ETag': serverETag,
          'X-Cache-Status': 'HIT'
        });

        return res.status(cachedData.statusCode).json(cachedData.data);
      }

      // Intercept response for caching
      const originalJson = res.json;
      res.json = function (data) {
        const etag = generateETag(data);
        const responseData = {
          etag,
          statusCode: res.statusCode,
          data,
          timestamp: Date.now()
        };

        cacheManager.set(cacheKey, responseData, options.ttl || 300);

        res.set({
          'ETag': etag,
          'X-Cache-Status': 'MISS'
        });

        return originalJson.call(this, data);
      };

      next();

    } catch (error) {
      console.error('ETag caching error:', error);
      next();
    }
  };
};

/**
 * Multi-level caching strategy
 */
export const multiLevelCache = (levels = ['memory', 'redis']) => {
  return async (req, res, next) => {
    const cacheKey = `mlc:${req.originalUrl}`;

    try {
      // Try memory cache first (fastest)
      if (levels.includes('memory')) {
        const memoryData = memoryCache.get(cacheKey);
        if (memoryData) {
          res.set('X-Cache-Level', 'memory');
          return res.json(memoryData);
        }
      }

      // Try Redis cache
      if (levels.includes('redis') && redisClient) {
        const redisData = await cacheManager.get(cacheKey);
        if (redisData) {
          // Also store in memory for faster access next time
          memoryCache.set(cacheKey, redisData, 300);
          res.set('X-Cache-Level', 'redis');
          return res.json(redisData);
        }
      }

      // Cache miss - set up caching for response
      const originalJson = res.json;
      res.json = function (data) {
        // Store in all requested levels
        if (levels.includes('memory')) {
          memoryCache.set(cacheKey, data, 300);
        }
        if (levels.includes('redis') && redisClient) {
          cacheManager.set(cacheKey, data, 300);
        }

        res.set('X-Cache-Level', 'miss');
        return originalJson.call(this, data);
      };

      next();

    } catch (error) {
      console.error('Multi-level caching error:', error);
      next();
    }
  };
};

/**
 * Cache warming middleware
 */
export const cacheWarmer = (endpoints = []) => {
  return async (req, res, next) => {
    // After successful response, warm related caches
    res.on('finish', async () => {
      if (res.statusCode === 200) {
        try {
          for (const endpoint of endpoints) {
            // Make internal requests to warm caches
            await warmCache(endpoint);
          }
        } catch (error) {
          console.error('Cache warming error:', error);
        }
      }
    });
    next();
  };
};

/**
 * Cache analytics and monitoring
 */
export class CacheAnalytics {
  constructor() {
    this.stats = {
      hits: 0,
      misses: 0,
      sets: 0,
      deletes: 0,
      errors: 0
    };

    // Report every 5 minutes
    setInterval(() => this.report(), 5 * 60 * 1000);
  }

  recordHit() {
    this.stats.hits++;
  }

  recordMiss() {
    this.stats.misses++;
  }

  recordSet() {
    this.stats.sets++;
  }

  recordDelete() {
    this.stats.deletes++;
  }

  recordError() {
    this.stats.errors++;
  }

  getStats() {
    const total = this.stats.hits + this.stats.misses;
    return {
      ...this.stats,
      totalRequests: total,
      hitRate: total > 0 ? (this.stats.hits / total * 100).toFixed(2) : 0,
      missRate: total > 0 ? (this.stats.misses / total * 100).toFixed(2) : 0
    };
  }

  report() {
    const stats = this.getStats();
    console.log('Cache Analytics Report:', stats);

    // Reset counters
    this.stats = {
      hits: 0,
      misses: 0,
      sets: 0,
      deletes: 0,
      errors: 0
    };
  }
}

// Global analytics instance
export const cacheAnalytics = new CacheAnalytics();

/**
 * Cache management utilities
 */
export const cacheUtils = {
  // Get cache key for user
  getUserKey: (userId) => `user:${userId}`,

  // Get cache key for policy
  getPolicyKey: (policyId) => `policy:${policyId}`,

  // Get cache key for claim
  getClaimKey: (claimId) => `claim:${claimId}`,

  // Get cache key for report
  getReportKey: (reportId, params = {}) => `report:${reportId}:${JSON.stringify(params)}`,

  // Invalidate user-related caches
  invalidateUserCaches: async (userId) => {
    const patterns = [
      `user:${userId}`,
      `user:${userId}:*`,
      `policy:*customerId:${userId}*`,
      `claim:*customerId:${userId}*`
    ];

    for (const pattern of patterns) {
      await invalidateByPattern(pattern);
    }
  },

  // Invalidate policy-related caches
  invalidatePolicyCaches: async (policyId) => {
    const patterns = [
      `policy:${policyId}`,
      `policy:${policyId}:*`,
      `claim:*policyId:${policyId}*`
    ];

    for (const pattern of patterns) {
      await invalidateByPattern(pattern);
    }
  },

  // Clear all caches
  clearAllCaches: async () => {
    await cacheManager.flush();
    memoryCache.flushAll();
  },

  // Get cache statistics
  getCacheStats: async () => {
    const redisStats = await cacheManager.getStats();
    const memoryStats = memoryCache.getStats();

    return {
      redis: redisStats,
      memory: memoryStats,
      analytics: cacheAnalytics.getStats()
    };
  }
};

// Helper functions
function defaultKeyGenerator(req) {
  const key = `${req.method}:${req.originalUrl}`;
  if (Object.keys(req.query).length > 0) {
    return `${key}:${JSON.stringify(req.query)}`;
  }
  return key;
}

function generateQueryKey(args) {
  return crypto.createHash('md5')
    .update(JSON.stringify(args))
    .digest('hex');
}

function generateETag(data) {
  const hash = crypto.createHash('md5')
    .update(JSON.stringify(data))
    .digest('hex');
  return `"${hash}"`;
}

async function invalidateByPattern(pattern) {
  try {
    const keys = await cacheManager.keys(pattern);
    if (keys.length > 0) {
      if (cacheManager.isRedis) {
        await redisClient.del(...keys);
      } else {
        keys.forEach(key => memoryCache.del(key));
      }
    }
  } catch (error) {
    console.error('Pattern invalidation error:', error);
  }
}

async function warmCache(endpoint) {
  // This would make internal HTTP requests to warm caches
  // Implementation depends on your HTTP client setup
  console.log(`Warming cache for endpoint: ${endpoint}`);
}

// Export main cache manager
export { cacheManager };

// Export convenience middleware
export {
  cacheResponse as cache,
  invalidateCache as invalidate,
  cacheQuery as queryCache
};