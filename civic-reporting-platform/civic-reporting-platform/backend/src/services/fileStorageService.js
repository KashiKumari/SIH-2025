const fs = require('fs').promises;
const path = require('path');
const sharp = require('sharp');
const AWS = require('aws-sdk');
const logger = require('../utils/logger');
const db = require('../config/database');

class FileStorageService {
  constructor() {
    this.uploadPath = process.env.UPLOAD_PATH || './uploads';
    this.maxFileSize = 50 * 1024 * 1024; // 50MB
    this.allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'video/mp4', 'video/quicktime'];
    
    // Initialize AWS S3 if credentials provided
    this.useS3 = process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY;
    if (this.useS3) {
      this.s3 = new AWS.S3({
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
        region: process.env.AWS_REGION || 'us-east-1'
      });
      this.bucket = process.env.AWS_S3_BUCKET;
    }

    this.ensureUploadDirectory();
  }

  // Ensure upload directory exists
  async ensureUploadDirectory() {
    try {
      await fs.mkdir(this.uploadPath, { recursive: true });
      await fs.mkdir(path.join(this.uploadPath, 'thumbnails'), { recursive: true });
      await fs.mkdir(path.join(this.uploadPath, 'processed'), { recursive: true });
    } catch (error) {
      logger.error('Error creating upload directories:', error);
    }
  }

  // Validate file
  validateFile(file) {
    if (!file) {
      throw new Error('No file provided');
    }

    if (file.size > this.maxFileSize) {
      throw new Error(`File size exceeds limit of ${this.maxFileSize / 1024 / 1024}MB`);
    }

    if (!this.allowedTypes.includes(file.mimetype)) {
      throw new Error(`File type ${file.mimetype} not allowed`);
    }

    return true;
  }

  // Generate unique filename
  generateFileName(originalName, suffix = '') {
    const ext = path.extname(originalName);
    const name = path.basename(originalName, ext);
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 15);
    return `${name}_${timestamp}_${random}${suffix}${ext}`;
  }

  // Process image (resize, optimize, generate thumbnails)
  async processImage(inputPath, outputPath, options = {}) {
    try {
      const {
        width = 1920,
        height = 1080,
        quality = 85,
        format = 'jpeg'
      } = options;

      let pipeline = sharp(inputPath);

      // Get image metadata
      const metadata = await pipeline.metadata();

      // Resize if larger than max dimensions
      if (metadata.width > width || metadata.height > height) {
        pipeline = pipeline.resize(width, height, {
          fit: 'inside',
          withoutEnlargement: true
        });
      }

      // Optimize and save
      if (format === 'jpeg') {
        pipeline = pipeline.jpeg({ quality });
      } else if (format === 'png') {
        pipeline = pipeline.png({ quality });
      } else if (format === 'webp') {
        pipeline = pipeline.webp({ quality });
      }

      await pipeline.toFile(outputPath);

      return {
        width: metadata.width,
        height: metadata.height,
        format: metadata.format,
        size: (await fs.stat(outputPath)).size
      };
    } catch (error) {
      logger.error('Error processing image:', error);
      throw error;
    }
  }

  // Generate thumbnail
  async generateThumbnail(inputPath, outputPath, size = 300) {
    try {
      await sharp(inputPath)
        .resize(size, size, {
          fit: 'cover',
          position: 'center'
        })
        .jpeg({ quality: 75 })
        .toFile(outputPath);

      return outputPath;
    } catch (error) {
      logger.error('Error generating thumbnail:', error);
      throw error;
    }
  }

  // Upload to S3
  async uploadToS3(filePath, key, contentType) {
    if (!this.useS3) {
      throw new Error('S3 not configured');
    }

    try {
      const fileContent = await fs.readFile(filePath);

      const params = {
        Bucket: this.bucket,
        Key: key,
        Body: fileContent,
        ContentType: contentType,
        ACL: 'public-read'
      };

      const result = await this.s3.upload(params).promise();
      return result.Location;
    } catch (error) {
      logger.error('Error uploading to S3:', error);
      throw error;
    }
  }

  // Delete from S3
  async deleteFromS3(key) {
    if (!this.useS3) {
      return;
    }

    try {
      await this.s3.deleteObject({
        Bucket: this.bucket,
        Key: key
      }).promise();
    } catch (error) {
      logger.error('Error deleting from S3:', error);
    }
  }

  // Process and store file
  async processAndStore(file, reportId, isPrimary = false) {
    try {
      this.validateFile(file);

      const isImage = file.mimetype.startsWith('image/');
      const isVideo = file.mimetype.startsWith('video/');

      // Generate filenames
      const originalFileName = this.generateFileName(file.originalname);
      const processedFileName = this.generateFileName(file.originalname, '_processed');
      const thumbnailFileName = this.generateFileName(file.originalname, '_thumb');

      // File paths
      const originalPath = path.join(this.uploadPath, originalFileName);
      const processedPath = path.join(this.uploadPath, 'processed', processedFileName);
      const thumbnailPath = path.join(this.uploadPath, 'thumbnails', thumbnailFileName);

      // Save original file
      await fs.writeFile(originalPath, file.buffer);

      let processedData = {
        width: null,
        height: null,
        duration: null
      };

      let finalPath = originalPath;
      let thumbnailUrl = null;

      // Process based on file type
      if (isImage) {
        // Process image
        processedData = await this.processImage(originalPath, processedPath, {
          width: 1920,
          height: 1080,
          quality: 85
        });

        // Generate thumbnail
        await this.generateThumbnail(originalPath, thumbnailPath);
        finalPath = processedPath;
        thumbnailUrl = this.useS3 ? 
          await this.uploadToS3(thumbnailPath, `thumbnails/${thumbnailFileName}`, 'image/jpeg') :
          `/uploads/thumbnails/${thumbnailFileName}`;
      } else if (isVideo) {
        // For videos, we'll generate a thumbnail from first frame (requires ffmpeg)
        // For now, use a placeholder
        finalPath = originalPath;
      }

      // Upload to S3 if configured
      let fileUrl;
      if (this.useS3) {
        const s3Key = isImage ? `processed/${processedFileName}` : `files/${originalFileName}`;
        fileUrl = await this.uploadToS3(finalPath, s3Key, file.mimetype);
        
        // Clean up local files after S3 upload
        await fs.unlink(originalPath).catch(() => {});
        if (finalPath !== originalPath) {
          await fs.unlink(finalPath).catch(() => {});
        }
        await fs.unlink(thumbnailPath).catch(() => {});
      } else {
        fileUrl = `/uploads/${isImage ? `processed/${processedFileName}` : originalFileName}`;
      }

      // Save to database
      const [mediaRecord] = await db('report_media').insert({
        report_id: reportId,
        filename: isImage ? processedFileName : originalFileName,
        original_filename: file.originalname,
        file_path: finalPath,
        file_url: fileUrl,
        thumbnail_url: thumbnailUrl,
        media_type: isImage ? 'image' : 'video',
        mime_type: file.mimetype,
        file_size: (await fs.stat(finalPath)).size,
        width: processedData.width,
        height: processedData.height,
        duration: processedData.duration,
        is_primary: isPrimary,
        status: 'ready',
        metadata: {
          originalSize: file.size,
          processed: isImage,
          s3Upload: this.useS3
        }
      }).returning('*');

      logger.info(`File processed and stored: ${file.originalname} -> ${fileUrl}`);

      return {
        id: mediaRecord.id,
        filename: mediaRecord.filename,
        fileUrl: mediaRecord.file_url,
        thumbnailUrl: mediaRecord.thumbnail_url,
        mediaType: mediaRecord.media_type,
        size: mediaRecord.file_size,
        width: mediaRecord.width,
        height: mediaRecord.height,
        isPrimary: mediaRecord.is_primary
      };

    } catch (error) {
      logger.error('Error processing and storing file:', error);
      throw error;
    }
  }

  // Process multiple files
  async processMultipleFiles(files, reportId) {
    if (!files || files.length === 0) {
      return [];
    }

    const results = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const isPrimary = i === 0; // First file is primary

      try {
        const result = await this.processAndStore(file, reportId, isPrimary);
        results.push(result);
      } catch (error) {
        logger.error(`Error processing file ${file.originalname}:`, error);
        // Continue processing other files
        results.push({
          filename: file.originalname,
          error: error.message,
          status: 'failed'
        });
      }
    }

    return results;
  }

  // Delete file and its variants
  async deleteFile(mediaId) {
    try {
      const media = await db('report_media').where('id', mediaId).first();
      if (!media) {
        throw new Error('Media not found');
      }

      // Delete from S3 if applicable
      if (this.useS3 && media.file_url) {
        const s3Key = media.file_url.split('/').pop();
        await this.deleteFromS3(s3Key);

        if (media.thumbnail_url) {
          const thumbnailKey = media.thumbnail_url.split('/').pop();
          await this.deleteFromS3(`thumbnails/${thumbnailKey}`);
        }
      } else {
        // Delete local files
        try {
          await fs.unlink(media.file_path);
          if (media.thumbnail_url) {
            const thumbnailPath = path.join(this.uploadPath, 'thumbnails', path.basename(media.thumbnail_url));
            await fs.unlink(thumbnailPath);
          }
        } catch (error) {
          logger.warn('Error deleting local files:', error);
        }
      }

      // Delete from database
      await db('report_media').where('id', mediaId).del();

      logger.info(`File deleted: ${media.filename}`);
      return true;
    } catch (error) {
      logger.error('Error deleting file:', error);
      throw error;
    }
  }

  // Get file statistics
  async getStorageStats() {
    try {
      const stats = await db('report_media')
        .select([
          db.raw('COUNT(*) as total_files'),
          db.raw('SUM(file_size) as total_size'),
          db.raw('COUNT(CASE WHEN media_type = \'image\' THEN 1 END) as image_count'),
          db.raw('COUNT(CASE WHEN media_type = \'video\' THEN 1 END) as video_count'),
          db.raw('AVG(file_size) as avg_file_size')
        ])
        .first();

      return {
        totalFiles: parseInt(stats.total_files),
        totalSize: parseInt(stats.total_size || 0),
        imageCount: parseInt(stats.image_count || 0),
        videoCount: parseInt(stats.video_count || 0),
        avgFileSize: parseFloat(stats.avg_file_size || 0),
        totalSizeFormatted: this.formatBytes(parseInt(stats.total_size || 0)),
        avgFileSizeFormatted: this.formatBytes(parseFloat(stats.avg_file_size || 0))
      };
    } catch (error) {
      logger.error('Error getting storage stats:', error);
      return null;
    }
  }

  // Format bytes to human readable format
  formatBytes(bytes, decimals = 2) {
    if (bytes === 0) return '0 Bytes';

    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];

    const i = Math.floor(Math.log(bytes) / Math.log(k));

    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  }

  // Clean up old files (older than specified days)
  async cleanupOldFiles(daysOld = 90) {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysOld);

      const oldFiles = await db('report_media')
        .join('reports', 'report_media.report_id', 'reports.id')
        .where('reports.status', 'closed')
        .where('report_media.created_at', '<', cutoffDate)
        .select('report_media.*');

      let deletedCount = 0;
      for (const file of oldFiles) {
        try {
          await this.deleteFile(file.id);
          deletedCount++;
        } catch (error) {
          logger.error(`Error deleting old file ${file.id}:`, error);
        }
      }

      logger.info(`Cleaned up ${deletedCount} old files`);
      return { deletedCount, totalFound: oldFiles.length };
    } catch (error) {
      logger.error('Error cleaning up old files:', error);
      return { deletedCount: 0, totalFound: 0 };
    }
  }
}

// Create singleton instance
const fileStorageService = new FileStorageService();

// Cleanup old files daily
setInterval(() => {
  fileStorageService.cleanupOldFiles();
}, 24 * 60 * 60 * 1000); // 24 hours

module.exports = fileStorageService;