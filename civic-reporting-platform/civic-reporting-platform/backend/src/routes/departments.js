const express = require('express');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');

const router = express.Router();

// Get all departments
router.get('/', async (req, res, next) => {
  try {
    const departments = await db('departments')
      .where('status', 'active')
      .select(['id', 'name', 'description', 'contact_email', 'contact_phone', 'operating_hours'])
      .orderBy('name');

    res.json({
      success: true,
      data: {
        departments
      }
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;