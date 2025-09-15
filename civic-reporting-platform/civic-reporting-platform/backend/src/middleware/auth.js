const jwt = require('jsonwebtoken');
const db = require('../config/database');
const { cache } = require('../config/redis');
const { AppError } = require('./errorHandler');
const logger = require('../utils/logger');

// Middleware to verify JWT tokens
const authenticateToken = async (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

    if (!token) {
      return next(new AppError('Access token is required', 401));
    }

    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Check if user exists and is active (use cache first)
    let user = await cache.get(`user:${decoded.userId}`);
    
    if (!user) {
      user = await db('users')
        .where('id', decoded.userId)
        .andWhere('status', 'active')
        .select(['id', 'email', 'first_name', 'last_name', 'role', 'status', 'last_login'])
        .first();

      if (!user) {
        return next(new AppError('User not found or inactive', 401));
      }

      // Cache user for 1 hour
      await cache.set(`user:${decoded.userId}`, user, 3600);
    }

    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return next(new AppError('Token has expired', 401));
    }
    if (error.name === 'JsonWebTokenError') {
      return next(new AppError('Invalid token', 401));
    }
    next(error);
  }
};

// Middleware to check if user has required role
const requireRole = (roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401));
    }

    const userRole = req.user.role;
    const allowedRoles = Array.isArray(roles) ? roles : [roles];

    if (!allowedRoles.includes(userRole)) {
      return next(new AppError('Insufficient permissions', 403));
    }

    next();
  };
};

// Middleware for admin-only routes
const requireAdmin = requireRole(['admin', 'super_admin']);

// Middleware for citizen or admin routes
const requireCitizenOrAdmin = requireRole(['citizen', 'admin', 'super_admin']);

// Optional authentication (sets req.user if token is valid, but doesn't fail if missing)
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (token) {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      
      let user = await cache.get(`user:${decoded.userId}`);
      
      if (!user) {
        user = await db('users')
          .where('id', decoded.userId)
          .andWhere('status', 'active')
          .select(['id', 'email', 'first_name', 'last_name', 'role', 'status'])
          .first();

        if (user) {
          await cache.set(`user:${decoded.userId}`, user, 3600);
        }
      }

      if (user) {
        req.user = user;
      }
    }

    next();
  } catch (error) {
    // For optional auth, we don't fail on token errors
    next();
  }
};

// Middleware to check if user can access specific report
const checkReportAccess = async (req, res, next) => {
  try {
    const reportId = req.params.id;
    const user = req.user;

    if (!user) {
      return next(new AppError('Authentication required', 401));
    }

    const report = await db('reports')
      .where('id', reportId)
      .first();

    if (!report) {
      return next(new AppError('Report not found', 404));
    }

    // Citizens can only access their own reports
    if (user.role === 'citizen' && report.reporter_id !== user.id) {
      return next(new AppError('Access denied - not your report', 403));
    }

    // Admins can access reports assigned to their department
    if (user.role === 'admin' && user.department_id && 
        report.assigned_department_id !== user.department_id) {
      return next(new AppError('Access denied - not assigned to your department', 403));
    }

    // Super admins can access all reports

    req.report = report;
    next();
  } catch (error) {
    next(error);
  }
};

// Rate limiting middleware
const rateLimit = (maxRequests = 100, windowMs = 15 * 60 * 1000) => {
  return async (req, res, next) => {
    try {
      const identifier = req.user?.id || req.ip;
      const key = `rate_limit:${identifier}`;
      
      const current = await cache.get(key) || 0;
      
      if (current >= maxRequests) {
        return next(new AppError(`Rate limit exceeded. Max ${maxRequests} requests per ${windowMs/1000} seconds`, 429));
      }
      
      await cache.set(key, current + 1, Math.ceil(windowMs / 1000));
      next();
    } catch (error) {
      // If rate limiting fails, allow the request to continue
      logger.error('Rate limiting error:', error);
      next();
    }
  };
};

// Validation middleware factory
const validateRequest = (schema) => {
  return (req, res, next) => {
    const { error } = schema.validate(req.body);
    if (error) {
      return next(new AppError(error.details[0].message, 400));
    }
    next();
  };
};

// Request logging middleware
const logRequest = (req, res, next) => {
  const start = Date.now();
  
  res.on('finish', () => {
    const duration = Date.now() - start;
    const userInfo = req.user ? `User: ${req.user.id} (${req.user.role})` : 'Anonymous';
    
    logger.info({
      method: req.method,
      url: req.originalUrl,
      status: res.statusCode,
      duration: `${duration}ms`,
      userAgent: req.get('User-Agent'),
      ip: req.ip,
      user: userInfo
    });
  });
  
  next();
};

// CORS middleware with dynamic origin
const corsHandler = (req, res, next) => {
  const allowedOrigins = process.env.CLIENT_URLS ? 
    process.env.CLIENT_URLS.split(',') : 
    ['http://localhost:3000', 'http://localhost:3001'];
  
  const origin = req.headers.origin;
  
  if (allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }
  
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  
  if (req.method === 'OPTIONS') {
    res.sendStatus(200);
  } else {
    next();
  }
};

// Security headers middleware
const securityHeaders = (req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  }
  
  next();
};

// File upload security middleware
const uploadSecurity = (req, res, next) => {
  if (req.file || req.files) {
    const files = req.files || [req.file];
    
    for (const file of files) {
      // Check file size (50MB limit)
      if (file.size > 50 * 1024 * 1024) {
        return next(new AppError('File too large. Maximum size is 50MB', 400));
      }
      
      // Check file type
      const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'video/mp4', 'video/quicktime'];
      if (!allowedTypes.includes(file.mimetype)) {
        return next(new AppError('Invalid file type. Only images and videos are allowed', 400));
      }
      
      // Sanitize filename
      file.originalname = file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_');
    }
  }
  
  next();
};

// API key validation for external services
const validateApiKey = (req, res, next) => {
  const apiKey = req.headers['x-api-key'];
  
  if (!apiKey || apiKey !== process.env.API_KEY) {
    return next(new AppError('Invalid API key', 401));
  }
  
  next();
};

module.exports = {
  authenticateToken,
  requireRole,
  requireAdmin,
  requireCitizenOrAdmin,
  optionalAuth,
  checkReportAccess,
  rateLimit,
  validateRequest,
  logRequest,
  corsHandler,
  securityHeaders,
  uploadSecurity,
  validateApiKey
};