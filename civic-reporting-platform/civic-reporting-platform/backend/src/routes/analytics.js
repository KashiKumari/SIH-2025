const express = require('express');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { cache } = require('../config/redis');

const router = express.Router();

// Get dashboard analytics
router.get('/dashboard', async (req, res, next) => {
  try {
    // Cache key for analytics
    const cacheKey = 'analytics:dashboard';
    
    // Try to get from cache first
    let analytics = await cache.get(cacheKey);
    
    if (!analytics) {
      // Calculate analytics if not in cache
      const [
        totalReports,
        recentReports,
        statusCounts,
        priorityCounts,
        categoryCounts,
        departmentCounts,
        avgResolutionTime
      ] = await Promise.all([
        // Total reports
        db('reports').count('id as count').first(),
        
        // Reports in last 30 days
        db('reports')
          .where('submitted_at', '>=', db.raw("NOW() - INTERVAL '30 days'"))
          .count('id as count')
          .first(),
        
        // Status distribution
        db('reports')
          .select('status')
          .count('id as count')
          .groupBy('status'),
        
        // Priority distribution
        db('reports')
          .select('priority')
          .count('id as count')
          .groupBy('priority'),
        
        // Category distribution
        db('reports')
          .join('categories', 'reports.category_id', 'categories.id')
          .select('categories.name as category', 'categories.color')
          .count('reports.id as count')
          .groupBy('categories.id', 'categories.name', 'categories.color')
          .orderBy('count', 'desc')
          .limit(10),
        
        // Department distribution
        db('reports')
          .join('departments', 'reports.assigned_department_id', 'departments.id')
          .select('departments.name as department')
          .count('reports.id as count')
          .groupBy('departments.id', 'departments.name')
          .orderBy('count', 'desc')
          .limit(10),
        
        // Average resolution time
        db('reports')
          .whereNotNull('resolved_at')
          .select(db.raw('AVG(EXTRACT(EPOCH FROM (resolved_at - submitted_at))/3600) as avg_hours'))
          .first()
      ]);
      
      analytics = {
        overview: {
          totalReports: parseInt(totalReports.count),
          recentReports: parseInt(recentReports.count),
          avgResolutionHours: avgResolutionTime.avg_hours ? parseFloat(avgResolutionTime.avg_hours).toFixed(1) : null
        },
        distributions: {
          status: statusCounts,
          priority: priorityCounts,
          categories: categoryCounts,
          departments: departmentCounts
        }
      };
      
      // Cache for 15 minutes
      await cache.set(cacheKey, analytics, 900);
    }
    
    res.json({
      success: true,
      data: analytics
    });
  } catch (error) {
    next(error);
  }
});

// Get trending reports
router.get('/trending', async (req, res, next) => {
  try {
    const { limit = 10 } = req.query;
    
    const trendingReports = await db('reports')
      .join('categories', 'reports.category_id', 'categories.id')
      .select(
        'reports.id',
        'reports.report_number',
        'reports.title',
        'reports.upvotes',
        'reports.views',
        'reports.submitted_at',
        'categories.name as category_name',
        'categories.color as category_color'
      )
      .where('reports.submitted_at', '>=', db.raw("NOW() - INTERVAL '7 days'"))
      .orderBy([
        { column: 'upvotes', order: 'desc' },
        { column: 'views', order: 'desc' }
      ])
      .limit(limit);
    
    res.json({
      success: true,
      data: {
        reports: trendingReports
      }
    });
  } catch (error) {
    next(error);
  }
});

// Get performance metrics by department
router.get('/departments/performance', async (req, res, next) => {
  try {
    const performance = await db('departments')
      .leftJoin('reports', 'departments.id', 'reports.assigned_department_id')
      .select(
        'departments.name',
        db.raw('COUNT(reports.id) as total_reports'),
        db.raw('COUNT(CASE WHEN reports.status = \'resolved\' THEN 1 END) as resolved_reports'),
        db.raw('AVG(CASE WHEN reports.resolved_at IS NOT NULL THEN EXTRACT(EPOCH FROM (reports.resolved_at - reports.submitted_at))/3600 END) as avg_resolution_hours'),
        db.raw('COUNT(CASE WHEN reports.submitted_at >= NOW() - INTERVAL \'30 days\' THEN 1 END) as recent_reports')
      )
      .groupBy('departments.id', 'departments.name')
      .orderBy('total_reports', 'desc');
    
    res.json({
      success: true,
      data: {
        departments: performance
      }
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;