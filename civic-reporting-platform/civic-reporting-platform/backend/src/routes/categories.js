const express = require('express');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');

const router = express.Router();

// Get all categories
router.get('/', async (req, res, next) => {
  try {
    const categories = await db('categories')
      .leftJoin('departments', 'categories.default_department_id', 'departments.id')
      .where('categories.status', 'active')
      .select([
        'categories.id',
        'categories.name',
        'categories.description',
        'categories.icon',
        'categories.color',
        'categories.priority_level',
        'categories.estimated_resolution_hours',
        'departments.name as department_name'
      ])
      .orderBy('categories.name');

    res.json({
      success: true,
      data: {
        categories
      }
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;