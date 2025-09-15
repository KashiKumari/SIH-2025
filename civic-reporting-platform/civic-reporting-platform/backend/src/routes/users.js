const express = require('express');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');

const router = express.Router();

// Get users (admin only)
router.get('/', async (req, res, next) => {
  try {
    // This would need admin authentication middleware
    if (req.user?.role !== 'admin' && req.user?.role !== 'super_admin') {
      return next(new AppError('Insufficient permissions', 403));
    }

    const { page = 1, limit = 20, role, status } = req.query;
    const offset = (page - 1) * limit;

    let query = db('users')
      .select(['id', 'email', 'first_name', 'last_name', 'role', 'status', 'created_at', 'last_login']);

    if (role) {
      query = query.where('role', role);
    }

    if (status) {
      query = query.where('status', status);
    }

    const users = await query.limit(limit).offset(offset).orderBy('created_at', 'desc');

    res.json({
      success: true,
      data: {
        users
      }
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;