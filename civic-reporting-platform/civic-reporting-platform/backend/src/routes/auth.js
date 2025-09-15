const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');
const { cache } = require('../config/redis');

const router = express.Router();

// Validation middleware
const validateRegistration = (req, res, next) => {
  const { email, password, firstName, lastName } = req.body;
  
  if (!email || !password || !firstName || !lastName) {
    return next(new AppError('Please provide all required fields', 400));
  }
  
  if (password.length < 6) {
    return next(new AppError('Password must be at least 6 characters long', 400));
  }
  
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return next(new AppError('Please provide a valid email address', 400));
  }
  
  next();
};

// Generate JWT tokens
const generateTokens = (userId) => {
  const accessToken = jwt.sign(
    { userId },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRE || '7d' }
  );
  
  const refreshToken = jwt.sign(
    { userId },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRE || '30d' }
  );
  
  return { accessToken, refreshToken };
};

// Register new user
router.post('/register', validateRegistration, async (req, res, next) => {
  try {
    const { email, password, firstName, lastName, phone, role = 'citizen' } = req.body;
    
    // Check if user already exists
    const existingUser = await db('users').where('email', email).first();
    if (existingUser) {
      return next(new AppError('User with this email already exists', 409));
    }
    
    // Hash password
    const passwordHash = await bcrypt.hash(password, 12);
    
    // Create user
    const [user] = await db('users').insert({
      email: email.toLowerCase(),
      password_hash: passwordHash,
      first_name: firstName,
      last_name: lastName,
      phone,
      role,
      verification_token: uuidv4()
    }).returning(['id', 'email', 'first_name', 'last_name', 'role', 'status']);
    
    // Generate tokens
    const { accessToken, refreshToken } = generateTokens(user.id);
    
    logger.info(`New user registered: ${email}`);
    
    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      data: {
        user: {
          id: user.id,
          email: user.email,
          firstName: user.first_name,
          lastName: user.last_name,
          role: user.role,
          status: user.status
        },
        accessToken,
        refreshToken
      }
    });
  } catch (error) {
    next(error);
  }
});

// Login user
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    
    if (!email || !password) {
      return next(new AppError('Please provide email and password', 400));
    }
    
    // Find user and include password for verification
    const user = await db('users')
      .where('email', email.toLowerCase())
      .andWhere('status', 'active')
      .first();
    
    if (!user) {
      return next(new AppError('Invalid credentials', 401));
    }
    
    // Check password
    const isPasswordValid = await bcrypt.compare(password, user.password_hash);
    if (!isPasswordValid) {
      return next(new AppError('Invalid credentials', 401));
    }
    
    // Update last login
    await db('users').where('id', user.id).update({
      last_login: db.fn.now(),
      updated_at: db.fn.now()
    });
    
    // Generate tokens
    const { accessToken, refreshToken } = generateTokens(user.id);
    
    // Cache user data for faster access
    await cache.set(`user:${user.id}`, {
      id: user.id,
      email: user.email,
      firstName: user.first_name,
      lastName: user.last_name,
      role: user.role,
      status: user.status
    }, 3600); // Cache for 1 hour
    
    logger.info(`User logged in: ${email}`);
    
    res.json({
      success: true,
      message: 'Login successful',
      data: {
        user: {
          id: user.id,
          email: user.email,
          firstName: user.first_name,
          lastName: user.last_name,
          role: user.role,
          status: user.status,
          lastLogin: user.last_login
        },
        accessToken,
        refreshToken
      }
    });
  } catch (error) {
    next(error);
  }
});

// Refresh token
router.post('/refresh', async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    
    if (!refreshToken) {
      return next(new AppError('Refresh token is required', 400));
    }
    
    // Verify refresh token
    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    
    // Check if user still exists and is active
    const user = await db('users')
      .where('id', decoded.userId)
      .andWhere('status', 'active')
      .first();
    
    if (!user) {
      return next(new AppError('User not found or inactive', 404));
    }
    
    // Generate new tokens
    const { accessToken, refreshToken: newRefreshToken } = generateTokens(user.id);
    
    res.json({
      success: true,
      data: {
        accessToken,
        refreshToken: newRefreshToken
      }
    });
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return next(new AppError('Refresh token has expired', 401));
    }
    next(error);
  }
});

// Get current user profile
router.get('/profile', async (req, res, next) => {
  try {
    // This route would need authentication middleware
    // For now, we'll assume user ID comes from verified JWT
    const userId = req.user?.id; // This would be set by auth middleware
    
    if (!userId) {
      return next(new AppError('Authentication required', 401));
    }
    
    // Try to get user from cache first
    let user = await cache.get(`user:${userId}`);
    
    if (!user) {
      // If not in cache, get from database
      user = await db('users')
        .where('id', userId)
        .andWhere('status', 'active')
        .select(['id', 'email', 'first_name', 'last_name', 'phone', 'role', 'status', 'created_at', 'last_login'])
        .first();
      
      if (!user) {
        return next(new AppError('User not found', 404));
      }
      
      // Cache for future requests
      await cache.set(`user:${userId}`, user, 3600);
    }
    
    res.json({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email,
          firstName: user.first_name || user.firstName,
          lastName: user.last_name || user.lastName,
          phone: user.phone,
          role: user.role,
          status: user.status,
          createdAt: user.created_at || user.createdAt,
          lastLogin: user.last_login || user.lastLogin
        }
      }
    });
  } catch (error) {
    next(error);
  }
});

// Logout (invalidate token)
router.post('/logout', async (req, res, next) => {
  try {
    const userId = req.user?.id;
    
    if (userId) {
      // Clear user cache
      await cache.del(`user:${userId}`);
      logger.info(`User logged out: ${userId}`);
    }
    
    res.json({
      success: true,
      message: 'Logout successful'
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;