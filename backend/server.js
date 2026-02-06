import express from "express";
import mongoose from "mongoose";
import dotenv from "dotenv";

dotenv.config();

import { createServer } from "http";
import { Server } from "socket.io";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";
import cluster from "cluster";
import os from "os";

// Global server instance for graceful shutdown
let httpServer = null;

// Import comprehensive middleware
import {
  securityMiddleware,
  compressionSecurity,
  ddosProtection
} from "./middleware/security.js";

import {
  rateLimit,
  bruteForceProtection
} from "./middleware/rateLimiter.js";

import {
  cache,
  invalidate,
  cacheUser,
  multiLevelCache
} from "./middleware/cache.js";

import {
  authMiddleware as authenticate,
  roleMiddleware as requireRole,
  permissionMiddleware as requirePermission,
  twoFactorMiddleware as requireTwoFactor,
  auditMiddleware as audit,
  deviceTrackingMiddleware,
  featureFlagMiddleware,
  maintenanceMiddleware,
  corsMiddleware
} from "./middleware/auth.js";

// Routes imports (will be expanded)
console.log('🚀 Starting server - rate limiting disabled for testing');
import authRoutes from "./routes/auth.js";
import User from "./models/User.js";
import jwt from "jsonwebtoken";

const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET || "fallback_secret_do_not_use_in_prod", {
    expiresIn: "30d",
  });
};
import userRoutes from "./routes/users.js";
import policyRoutes from "./routes/policies.js";
import claimRoutes from "./routes/claims.js";
import paymentRoutes from "./routes/payments.js";
import agentRoutes from "./routes/agents.js";
import adminRoutes from "./routes/admin.js";
import notificationRoutes from "./routes/notifications.js";
import documentRoutes from "./routes/documents.js";
import reportRoutes from "./routes/reports.js";
import dashboardRoutes from "./routes/dashboard.js";
import analyticsRoutes from "./routes/analytics.js";
import newsletterRoutes from "./routes/newsletter.js";
import marketingRoutes from "./routes/marketing.js";
import leadsRoutes from "./routes/leads.js";
import loyaltyRoutes from "./routes/loyalty.js";
import financialRoutes from "./routes/financials.js";

// Load environment variables
// (Already loaded at top)

// Get __dirname equivalent in ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Configuration
const config = {
  port: process.env.PORT || 5000,
  mongoUri: process.env.MONGO_URI || "mongodb://127.0.0.1:27017/tsehayInsurance",
  nodeEnv: process.env.NODE_ENV || "development",
  frontendUrl: process.env.FRONTEND_URL || "http://localhost:3000",
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  redisUrl: process.env.REDIS_URL,
  enableClustering: process.env.ENABLE_CLUSTERING === "true",
  maxWorkers: process.env.MAX_WORKERS || os.cpus().length,
  rateLimitEnabled: process.env.RATE_LIMIT_ENABLED !== "false",
  cacheEnabled: process.env.CACHE_ENABLED !== "false",
  securityEnabled: process.env.SECURITY_ENABLED !== "false"
};

// Validate critical configuration
if (!config.jwtSecret) {
  console.error("❌ JWT_SECRET is required");
  process.exit(1);
}

// Create Express application
const createApp = () => {
  const app = express();

  // Trust proxy for accurate IP detection
  app.set('trust proxy', 1);

  // Health check endpoint (placed early to avoid middleware blocking)
  app.get("/api/health", (req, res) => {
    res.status(200).json({ status: "ok", timestamp: new Date() });
  });

  // Root endpoint
  app.get("/", (req, res) => {
    res.send("<h1>Tsehay Insurance API is Running</h1>");
  });

  // Ensure uploads directory exists
  const uploadDir = path.join(__dirname, "uploads");
  const uploadSubdirs = ["policies", "claims", "documents", "reports", "temp"];

  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }

  uploadSubdirs.forEach(subdir => {
    const subDirPath = path.join(uploadDir, subdir);
    if (!fs.existsSync(subDirPath)) {
      fs.mkdirSync(subDirPath, { recursive: true });
    }
  });

  // Body parsing with security (MUST be before security middleware)
  app.use(express.json({ limit: "10mb" }));

  // Debug middleware to log parsed body after JSON parsing
  app.use((req, res, next) => {
    const start = Date.now();
    const requestId = Math.random().toString(36).substring(7);
    req.requestId = requestId;

    console.log(`[REQ] ${requestId} - ${req.method} ${req.url}`);

    // Log to file for deep debugging
    const logInfo = `[${new Date().toISOString()}] [REQ] ${requestId} - ${req.method} ${req.originalUrl}\nHeaders: ${JSON.stringify(req.headers)}\nBody: ${JSON.stringify(req.body)}\n`;
    try { fs.appendFileSync(path.join(__dirname, "runtime_errors.log"), logInfo); } catch (e) { }

    res.on('finish', () => {
      const duration = Date.now() - start;
      console.log(`[RES] ${requestId} - ${res.statusCode} (${duration}ms)`);
      try { fs.appendFileSync(path.join(__dirname, "runtime_errors.log"), `[RES] ${requestId} - ${res.statusCode} (${duration}ms)\n\n`); } catch (e) { }
    });

    next();
  });

  // Override any existing rate limiting for testing
  app.use((req, res, next) => {
    // Remove any rate limiting headers that might exist
    res.removeHeader('X-RateLimit-Limit');
    res.removeHeader('X-RateLimit-Remaining');
    res.removeHeader('X-RateLimit-Reset');
    res.removeHeader('Retry-After');
    next();
  });
  app.use(express.urlencoded({ extended: true, limit: "10mb" }));

  // Simple test route to check if server is working
  app.post("/api/simple-test", (req, res) => {
    console.log("Simple test route hit");
    console.log("Headers:", req.headers);
    res.json({ message: "Server is working", received: true });
  });

  // Force error test route
  app.get("/api/force-error", (req, res) => {
    throw new Error("DEBUG: Forced error to check logging");
  });

  // Test route without any middleware - placed immediately after body parsing
  app.post("/api/test-register", async (req, res) => {
    try {
      console.log("Raw body received:", req.body);
      console.log("Raw body type:", typeof req.body);
      console.log("Raw body keys:", Object.keys(req.body || {}));

      const { fullName, email, password, phone, role, address } = req.body;
      const userExists = await User.findOne({ email });
      if (userExists) {
        return res.status(400).json({ message: "User already exists" });
      }

      const user = await User.create({
        fullName,
        email,
        password,
        phone,
        role: role || "customer",
        address
      });

      res.status(201).json({
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        token: generateToken(user._id),
      });
    } catch (error) {
      console.error("Test register error:", error);
      res.status(500).json({ message: "Server error", error: error.message });
    }
  });

  // Global middleware stack (after body parsing)
  if (config.securityEnabled) {
    // Security middleware (order matters!)
    app.use(securityMiddleware);
    app.use(compressionSecurity);
    app.use(ddosProtection);
  }

  // CORS configuration
  app.use(corsMiddleware({
    allowedOrigins: [config.frontendUrl, "http://localhost:3000", "http://127.0.0.1:3000"],
    allowedMethods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With", "X-API-Key", "X-CSRF-Token"],
    exposedHeaders: ["X-Total-Count", "X-Request-ID", "X-RateLimit-Limit", "X-RateLimit-Remaining"]
  }));

  // Static files with caching
  app.use("/uploads", express.static(path.join(__dirname, "uploads"), {
    maxAge: config.nodeEnv === "production" ? "1d" : 0,
    etag: true,
    lastModified: true
  }));

  // Basic rate limiting for testing
  app.use("/api/auth", rateLimit("auth"));
  app.use("/api", rateLimit("api"));

  // Caching middleware
  if (config.cacheEnabled) {
    // Disabled: cacheUser runs before auth middleware and breaks authentication
    // app.use(cacheUser());
    // app.use("/api/policies", cache({ type: "policy", ttl: 1800 }));
    app.use("/api/reports", multiLevelCache(["memory", "redis"]));
  }

  // Maintenance mode check
  app.use(maintenanceMiddleware);

  // Device tracking
  app.use(deviceTrackingMiddleware);

  // Audit logging
  app.use(audit({
    logToDatabase: config.nodeEnv === "production"
  }));

  // API Routes with role-based access control
  app.use("/api/auth", authRoutes);

  // Protected routes (Routers handle internal auth)
  app.use("/api/users", userRoutes);
  app.use("/api/policies", policyRoutes);
  app.use("/api/claims", claimRoutes);
  app.use("/api/payments", paymentRoutes);
  app.use("/api/agents", agentRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/notifications", notificationRoutes);
  app.use("/api/documents", documentRoutes);
  app.use("/api/reports", reportRoutes);
  app.use("/api/dashboard", dashboardRoutes);
  app.use("/api/analytics", analyticsRoutes);
  app.use("/api/newsletter", newsletterRoutes);
  app.use("/api/marketing", marketingRoutes);
  app.use("/api/leads", leadsRoutes);
  app.use("/api/loyalty", loyaltyRoutes);
  app.use("/api/financials", financialRoutes);

  // Feature-flagged routes
  app.use("/api/advanced-analytics", authenticate, requireRole(["admin"]),
    featureFlagMiddleware("advanced_analytics")
  );

  // API documentation
  app.get("/api/docs", (req, res) => {
    res.json({
      message: "API Documentation",
      version: "1.0.0",
      endpoints: {
        auth: "/api/auth",
        users: "/api/users",
        policies: "/api/policies",
        claims: "/api/claims",
        payments: "/api/payments",
        agents: "/api/agents",
        admin: "/api/admin"
      }
    });
  });

  // Cache management endpoints (admin only)
  app.post("/api/admin/cache/clear", authenticate, requireRole(["admin"]), async (req, res) => {
    try {
      const { cacheUtils } = await import("./middleware/cache.js");
      await cacheUtils.clearAllCaches();
      res.json({ success: true, message: "All caches cleared" });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Security monitoring endpoints
  app.get("/api/admin/security/stats", authenticate, requireRole(["admin"]), async (req, res) => {
    try {
      // In ESM, dynamic import is used
      const { securityMonitor } = await import("./middleware/security.js");
      res.json(securityMonitor.getStats());
    } catch (e) {
      res.status(500).json({ message: "Security monitor stats unavailable" });
    }
  });

  // Global error handling middleware
  app.use((err, req, res, next) => {
    const errorLog = `[${new Date().toISOString()}] [ERROR] ${req.requestId || 'unknown'} - ${err.message}\nStack: ${err.stack}\nURL: ${req.originalUrl}\nMethod: ${req.method}\n\n`;
    try {
      fs.appendFileSync(path.join(__dirname, "runtime_errors.log"), errorLog);
    } catch (fsErr) {
      console.error('Failed to write to runtime_errors.log:', fsErr.message);
    }

    console.error(`[ERROR] ${req.requestId || 'unknown'} - ${err.message}`, {
      url: req.originalUrl,
      method: req.method,
      ip: req.ip,
      userId: req.user?.id,
      stack: config.nodeEnv === "development" ? err.stack : undefined
    });

    // Determine error type and status code
    let statusCode = err.statusCode || err.status || 500;
    let message = err.message || "Internal Server Error";
    let code = err.code || "INTERNAL_ERROR";

    // Handle specific error types
    if (err.name === "ValidationError") {
      statusCode = 400;
      message = "Validation failed";
      code = "VALIDATION_ERROR";
    } else if (err.name === "CastError") {
      statusCode = 400;
      message = "Invalid data format";
      code = "INVALID_DATA";
    } else if (err.code === 11000) {
      statusCode = 409;
      message = "Duplicate entry";
      code = "DUPLICATE_ENTRY";
    } else if (err.name === "JsonWebTokenError") {
      statusCode = 401;
      message = "Invalid token";
      code = "INVALID_TOKEN";
    } else if (err.name === "TokenExpiredError") {
      statusCode = 401;
      message = "Token expired";
      code = "TOKEN_EXPIRED";
    }

    // Log security events
    if (statusCode === 401 || statusCode === 403) {
      // Optional: Dynamic import or global logger
      console.warn(`[SECURITY] Unauthorized access attempt: ${req.ip} - ${req.originalUrl}`);
    }

    res.status(statusCode).json({
      success: false,
      error: {
        message,
        code,
        requestId: req.requestId,
        stack: err.stack, // ALWAYS RETURN STACK DURING DEBUGGING
        details: err.details
      }
    });
  });

  // 404 handler
  app.use((req, res) => {
    console.warn(`[404] ${req.requestId || 'unknown'} - ${req.method} ${req.originalUrl}`);

    res.status(404).json({
      success: false,
      error: {
        message: "Endpoint not found",
        code: "NOT_FOUND",
        requestId: req.requestId
      }
    });
  });

  return app;
};

// Database connection with retry logic
const connectDatabase = async (retries = 5) => {
  for (let i = 0; i < retries; i++) {
    try {
      await mongoose.connect(config.mongoUri, {
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 5000,
        socketTimeoutMS: 45000,
      });

      console.log("✅ MongoDB Connected Successfully");

      // Set up database event handlers
      mongoose.connection.on('error', (err) => {
        console.error('MongoDB connection error:', err);
      });

      mongoose.connection.on('disconnected', () => {
        console.log('MongoDB disconnected');
      });

      mongoose.connection.on('reconnected', () => {
        console.log('MongoDB reconnected');
      });

      return;
    } catch (error) {
      console.error(`❌ MongoDB Connection Attempt ${i + 1}/${retries} Failed:`, error.message);
      if (i === retries - 1) throw error;
      await new Promise(resolve => setTimeout(resolve, 2000 * (i + 1)));
    }
  }
};

// Socket.IO setup with enhanced features
const setupSocketIO = (httpServer) => {
  const io = new Server(httpServer, {
    cors: {
      origin: config.frontendUrl,
      credentials: true,
      methods: ["GET", "POST"]
    },
    transports: ['websocket', 'polling'],
    pingTimeout: 60000,
    pingInterval: 25000
  });

  // Socket.IO middleware
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token || socket.handshake.query.token;

      if (token) {
        const jwt = (await import("jsonwebtoken")).default;
        const decoded = jwt.verify(token, config.jwtSecret);
        socket.userId = decoded.id;
        socket.userRole = decoded.role;
      }

      next();
    } catch (error) {
      next(new Error('Authentication error'));
    }
  });

  // Socket event handlers
  io.on("connection", (socket) => {
    console.log(`🔌 Client connected: ${socket.id} (User: ${socket.userId || 'anonymous'})`);

    // Join user-specific room
    if (socket.userId) {
      socket.join(`user_${socket.userId}`);
      socket.join(`role_${socket.userRole}`);
    }

    // Real-time event handlers
    socket.on("join-room", (roomId) => {
      socket.join(roomId);
      console.log(`User ${socket.userId} joined room: ${roomId}`);
    });

    socket.on("leave-room", (roomId) => {
      socket.leave(roomId);
      console.log(`User ${socket.userId} left room: ${roomId}`);
    });

    socket.on("notification-read", (notificationId) => {
      // Handle notification read event
      socket.to(`user_${socket.userId}`).emit("notification-updated", {
        notificationId,
        status: "read"
      });
    });

    socket.on("typing", (data) => {
      socket.to(data.roomId).emit("user-typing", {
        userId: socket.userId,
        username: data.username
      });
    });

    socket.on("stop-typing", (data) => {
      socket.to(data.roomId).emit("user-stop-typing", {
        userId: socket.userId
      });
    });

    socket.on("disconnect", (reason) => {
      console.log(`🔌 Client disconnected: ${socket.id} (Reason: ${reason})`);
    });

    // Error handling
    socket.on("error", (error) => {
      console.error(`Socket error for ${socket.id}:`, error);
    });
  });

  return io;
};

// Graceful shutdown handler
const gracefulShutdown = (signal) => {
  console.log(`\n🛑 Received ${signal}. Starting graceful shutdown...`);

  // Close HTTP server
  if (httpServer) {
    httpServer.close(() => {
      console.log('HTTP server closed');
    });
  }

  // Close database connection
  mongoose.connection.close().then(() => {
    console.log('Database connection closed');
    process.exit(0);
  }).catch((error) => {
    console.error('Error closing database connection:', error);
    process.exit(1);
  });

  // Force close after 10 seconds
  setTimeout(() => {
    console.error('Forced shutdown after timeout');
    process.exit(1);
  }, 10000);
};

// Start server (with clustering support)
const startServer = async () => {
  try {
    // Connect to database
    await connectDatabase();

    if (config.enableClustering && cluster.isPrimary && os.cpus().length > 1) {
      console.log(`🚀 Starting cluster with ${Math.min(config.maxWorkers, os.cpus().length)} workers`);

      // Fork workers
      for (let i = 0; i < Math.min(config.maxWorkers, os.cpus().length); i++) {
        cluster.fork();
      }

      // Handle worker events
      cluster.on('exit', (worker, code, signal) => {
        console.log(`Worker ${worker.process.pid} died with code ${code} and signal ${signal}`);
        console.log('Starting a new worker');
        cluster.fork();
      });

      cluster.on('online', (worker) => {
        console.log(`Worker ${worker.process.pid} is online`);
      });

    } else {
      // Single process mode
      const app = createApp();
      httpServer = createServer(app);
      const io = setupSocketIO(httpServer);

      // Store io instance globally
      app.set("io", io);

      // Start HTTP server
      httpServer.listen(config.port, () => {
        console.log(`🚀 Server running on port ${config.port}`);
        console.log(`📊 Environment: ${config.nodeEnv}`);
        console.log(`🔒 Security: ${config.securityEnabled ? 'enabled' : 'disabled'}`);
        console.log(`⚡ Caching: ${config.cacheEnabled ? 'enabled' : 'disabled'}`);
        console.log(`🔥 Rate Limiting: ${config.rateLimitEnabled ? 'enabled' : 'disabled'}`);
        console.log(`🌐 Frontend URL: ${config.frontendUrl}`);

        // Initialize scheduled notification jobs
        try {
          const jobPath = path.join(__dirname, 'services', 'ScheduledJobsService.js');
          import(`file://${jobPath}`)
            .then(module => {
              const ScheduledJobsService = module.default;
              if (ScheduledJobsService && typeof ScheduledJobsService.initializeJobs === 'function') {
                ScheduledJobsService.initializeJobs();
              }
            })
            .catch(err => {
              console.error('⚠️ Failed to load or initialize ScheduledJobsService:', err.message);
            });
        } catch (error) {
          console.error('⚠️ Failed to initialize scheduled jobs:', error.message);
        }
      });

      // Graceful shutdown handlers
      process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
      process.on('SIGINT', () => gracefulShutdown('SIGINT'));

      // Handle uncaught exceptions
      process.on('uncaughtException', (error) => {
        console.error('Uncaught Exception:', error);
        gracefulShutdown('UNCAUGHT_EXCEPTION');
      });

      process.on('unhandledRejection', (reason, promise) => {
        console.error('Unhandled Rejection at:', promise, 'reason:', reason);
        gracefulShutdown('UNHANDLED_REJECTION');
      });
    }

  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
};

// Start the application
startServer();

export default createApp;