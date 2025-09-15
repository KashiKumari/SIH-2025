const express = require('express');
const multer = require('multer');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');
const { cache } = require('../config/redis');
const routingEngine = require('../services/routingEngine');
const { authenticateToken, requireAdmin, requireCitizenOrAdmin, checkReportAccess, uploadSecurity } = require('../middleware/auth');

const router = express.Router();

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, process.env.UPLOAD_PATH || './uploads/');
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB limit
    files: 5 // Maximum 5 files per request
  },
  fileFilter: function (req, file, cb) {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'video/mp4', 'video/quicktime'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new AppError('Invalid file type. Only images and videos are allowed.', 400), false);
    }
  }
});

// Generate unique report number
const generateReportNumber = async () => {
  const year = new Date().getFullYear();
  const month = String(new Date().getMonth() + 1).padStart(2, '0');
  
  // Get the last report number for this month
  const lastReport = await db('reports')
    .where('report_number', 'like', `${year}${month}%`)
    .orderBy('report_number', 'desc')
    .first();
  
  let sequence = 1;
  if (lastReport) {
    const lastSequence = parseInt(lastReport.report_number.slice(-4));
    sequence = lastSequence + 1;
  }
  
  return `${year}${month}${String(sequence).padStart(4, '0')}`;
};

// Create new report
router.post('/', authenticateToken, upload.array('media', 5), uploadSecurity, async (req, res, next) => {
  const trx = await db.transaction();
  
  try {
    const {
      title,
      description,
      categoryId,
      latitude,
      longitude,
      address,
      priority = 'medium',
      visibility = 'public',
      voiceTranscription
    } = req.body;
    
    // Validation
    if (!title || !description || !categoryId || !latitude || !longitude) {
      await trx.rollback();
      return next(new AppError('Please provide all required fields', 400));
    }
    
    const userId = req.user.id; // Set by auth middleware
    
    // Validate category exists and get department for routing
    const category = await trx('categories')
      .where('id', categoryId)
      .andWhere('status', 'active')
      .first();
    
    if (!category) {
      await trx.rollback();
      return next(new AppError('Invalid category', 400));
    }
    
    // Use smart routing to assign department
    const routingResult = await routingEngine.routeReport({
      categoryId,
      priority,
      latitude: parseFloat(latitude),
      longitude: parseFloat(longitude),
      address,
      description
    });

    // Generate unique report number
    const reportNumber = await generateReportNumber();
    
    // Create report with smart routing
    const [report] = await trx('reports').insert({
      report_number: reportNumber,
      reporter_id: userId,
      category_id: categoryId,
      assigned_department_id: routingResult.departmentId || category.default_department_id,
      title,
      description,
      latitude: parseFloat(latitude),
      longitude: parseFloat(longitude),
      address,
      priority,
      visibility,
      voice_transcription: voiceTranscription ? JSON.parse(voiceTranscription) : null,
      metadata: {
        routing: {
          confidence: routingResult.confidence,
          score: routingResult.score,
          reasons: routingResult.reasons,
          alternatives: routingResult.alternatives
        }
      }
    }).returning('*');
    
    // Handle file uploads
    if (req.files && req.files.length > 0) {
      const mediaPromises = req.files.map(async (file, index) => {
        return trx('report_media').insert({
          report_id: report.id,
          filename: file.filename,
          original_filename: file.originalname,
          file_path: file.path,
          media_type: file.mimetype.startsWith('image/') ? 'image' : 'video',
          mime_type: file.mimetype,
          file_size: file.size,
          is_primary: index === 0, // First file is primary
          status: 'ready'
        });
      });
      
      await Promise.all(mediaPromises);
    }
    
    await trx.commit();
    
    // Invalidate relevant caches
    await cache.del('reports:recent');
    await cache.del(`reports:user:${userId}`);
    
    // Get complete report data for response
    const completeReport = await db('reports')
      .join('users', 'reports.reporter_id', 'users.id')
      .join('categories', 'reports.category_id', 'categories.id')
      .leftJoin('departments', 'reports.assigned_department_id', 'departments.id')
      .leftJoin('report_media', 'reports.id', 'report_media.report_id')
      .where('reports.id', report.id)
      .select(
        'reports.*',
        'users.first_name as reporter_first_name',
        'users.last_name as reporter_last_name',
        'categories.name as category_name',
        'categories.color as category_color',
        'departments.name as department_name',
        db.raw('ARRAY_AGG(report_media.file_url) as media_urls')
      )
      .groupBy('reports.id', 'users.id', 'categories.id', 'departments.id')
      .first();
    
    // Emit real-time event for new report
    const io = req.app.get('io');
    if (io) {
      io.emit('new_report', {
        id: report.id,
        reportNumber: report.report_number,
        title: report.title,
        category: category.name,
        location: { latitude: report.latitude, longitude: report.longitude },
        priority: report.priority,
        submittedAt: report.submitted_at
      });
      
      // Notify assigned department
      if (category.default_department_id) {
        io.to(`department_${category.default_department_id}`).emit('department_new_report', completeReport);
      }
    }
    
    logger.info(`New report created: ${reportNumber} by user ${userId}`);
    
    res.status(201).json({
      success: true,
      message: 'Report submitted successfully',
      data: {
        report: {
          id: report.id,
          reportNumber: report.report_number,
          title: report.title,
          description: report.description,
          status: report.status,
          priority: report.priority,
          location: {
            latitude: report.latitude,
            longitude: report.longitude,
            address: report.address
          },
          submittedAt: report.submitted_at,
          category: category.name,
          departmentName: completeReport?.department_name
        }
      }
    });
  } catch (error) {
    await trx.rollback();
    next(error);
  }
});

// Get reports with filtering and pagination
router.get('/', requireCitizenOrAdmin, async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 20,
      status,
      priority,
      categoryId,
      departmentId,
      userId,
      search,
      sortBy = 'submitted_at',
      sortOrder = 'desc',
      lat,
      lng,
      radius // in kilometers
    } = req.query;
    
    const offset = (page - 1) * limit;
    
    // Build query
    let query = db('reports')
      .join('users', 'reports.reporter_id', 'users.id')
      .join('categories', 'reports.category_id', 'categories.id')
      .leftJoin('departments', 'reports.assigned_department_id', 'departments.id')
      .select(
        'reports.id',
        'reports.report_number',
        'reports.title',
        'reports.status',
        'reports.priority',
        'reports.latitude',
        'reports.longitude',
        'reports.address',
        'reports.submitted_at',
        'reports.upvotes',
        'reports.views',
        'users.first_name as reporter_first_name',
        'users.last_name as reporter_last_name',
        'categories.name as category_name',
        'categories.color as category_color',
        'categories.icon as category_icon',
        'departments.name as department_name'
      );
    
    // Apply filters
    if (status) {
      query = query.where('reports.status', status);
    }
    
    if (priority) {
      query = query.where('reports.priority', priority);
    }
    
    if (categoryId) {
      query = query.where('reports.category_id', categoryId);
    }
    
    if (departmentId) {
      query = query.where('reports.assigned_department_id', departmentId);
    }
    
    if (userId) {
      query = query.where('reports.reporter_id', userId);
    }
    
    if (search) {
      query = query.where(function() {
        this.where('reports.title', 'ilike', `%${search}%`)
            .orWhere('reports.description', 'ilike', `%${search}%`)
            .orWhere('reports.address', 'ilike', `%${search}%`);
      });
    }
    
    // Geographic filtering
    if (lat && lng && radius) {
      // Using Haversine formula for distance calculation
      query = query.whereRaw(`
        (6371 * acos(cos(radians(?)) * cos(radians(latitude)) * 
        cos(radians(longitude) - radians(?)) + sin(radians(?)) * 
        sin(radians(latitude)))) < ?
      `, [lat, lng, lat, radius]);
    }
    
    // Apply sorting
    const validSortFields = ['submitted_at', 'priority', 'status', 'upvotes', 'views'];
    if (validSortFields.includes(sortBy)) {
      query = query.orderBy(`reports.${sortBy}`, sortOrder);
    }
    
    // Get total count for pagination
    const countQuery = query.clone().clearSelect().count('reports.id as total');
    const [{ total }] = await countQuery;
    
    // Apply pagination
    const reports = await query.limit(limit).offset(offset);
    
    // Calculate pagination info
    const totalPages = Math.ceil(total / limit);
    const hasNextPage = page < totalPages;
    const hasPrevPage = page > 1;
    
    res.json({
      success: true,
      data: {
        reports,
        pagination: {
          currentPage: parseInt(page),
          totalPages,
          totalCount: parseInt(total),
          hasNextPage,
          hasPrevPage,
          limit: parseInt(limit)
        }
      }
    });
  } catch (error) {
    next(error);
  }
});

// Get single report by ID
router.get('/:id', authenticateToken, checkReportAccess, async (req, res, next) => {
  try {
    const { id } = req.params;
    
    // Increment view count
    await db('reports').where('id', id).increment('views', 1);
    
    // Get complete report data
    const report = await db('reports')
      .join('users', 'reports.reporter_id', 'users.id')
      .join('categories', 'reports.category_id', 'categories.id')
      .leftJoin('departments', 'reports.assigned_department_id', 'departments.id')
      .leftJoin('users as assigned_user', 'reports.assigned_to_user_id', 'assigned_user.id')
      .where('reports.id', id)
      .select(
        'reports.*',
        'users.first_name as reporter_first_name',
        'users.last_name as reporter_last_name',
        'users.email as reporter_email',
        'categories.name as category_name',
        'categories.color as category_color',
        'categories.icon as category_icon',
        'categories.estimated_resolution_hours',
        'departments.name as department_name',
        'departments.contact_email as department_email',
        'assigned_user.first_name as assigned_user_first_name',
        'assigned_user.last_name as assigned_user_last_name'
      )
      .first();
    
    if (!report) {
      return next(new AppError('Report not found', 404));
    }
    
    // Get associated media
    const media = await db('report_media')
      .where('report_id', id)
      .andWhere('status', 'ready')
      .select(['id', 'file_url', 'thumbnail_url', 'media_type', 'is_primary'])
      .orderBy('is_primary', 'desc');
    
    res.json({
      success: true,
      data: {
        report: {
          ...report,
          media
        }
      }
    });
  } catch (error) {
    next(error);
  }
});

// Update report status (admin only)
router.patch('/:id/status', authenticateToken, requireAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, assignedUserId, notes } = req.body;
    
    const validStatuses = ['submitted', 'acknowledged', 'in_progress', 'pending_review', 'resolved', 'closed', 'duplicate', 'invalid'];
    if (!validStatuses.includes(status)) {
      return next(new AppError('Invalid status', 400));
    }
    
    const updateData = {
      status,
      updated_at: db.fn.now()
    };
    
    // Set timestamp based on status
    if (status === 'acknowledged') {
      updateData.acknowledged_at = db.fn.now();
    } else if (status === 'in_progress') {
      updateData.in_progress_at = db.fn.now();
    } else if (status === 'resolved') {
      updateData.resolved_at = db.fn.now();
    } else if (status === 'closed') {
      updateData.closed_at = db.fn.now();
    }
    
    if (assignedUserId) {
      updateData.assigned_to_user_id = assignedUserId;
    }
    
    const [updatedReport] = await db('reports')
      .where('id', id)
      .update(updateData)
      .returning('*');
    
    if (!updatedReport) {
      return next(new AppError('Report not found', 404));
    }
    
    // Emit real-time update
    const io = req.app.get('io');
    if (io) {
      io.to(`citizen_${updatedReport.reporter_id}`).emit('report_status_updated', {
        reportId: id,
        status,
        updatedAt: updateData.updated_at
      });
    }
    
    logger.info(`Report ${id} status updated to ${status} by user ${req.user.id}`);
    
    res.json({
      success: true,
      message: 'Report status updated successfully',
      data: {
        report: updatedReport
      }
    });
  } catch (error) {
    next(error);
  }
});

// Upvote a report
router.post('/:id/upvote', authenticateToken, async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    
    // Check if user has already upvoted (would need separate table for tracking)
    // For now, just increment the counter
    const [updatedReport] = await db('reports')
      .where('id', id)
      .increment('upvotes', 1)
      .returning(['id', 'upvotes']);
    
    if (!updatedReport) {
      return next(new AppError('Report not found', 404));
    }
    
    res.json({
      success: true,
      message: 'Report upvoted successfully',
      data: {
        reportId: id,
        upvotes: updatedReport.upvotes
      }
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;